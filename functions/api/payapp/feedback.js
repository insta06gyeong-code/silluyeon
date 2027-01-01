/**
 * Cloudflare Pages Function — POST /api/payapp/feedback
 * ------------------------------------------------------------------
 * 페이앱 웹노티(feedbackurl) 수신. 페이앱 서버가 직접 호출한다.
 *
 * 규칙(공식 문서 04-webhook.md)
 *   · 요청: application/x-www-form-urlencoded, 응답: HTTP 200 + 본문 `SUCCESS` (리다이렉트 금지)
 *   · `SUCCESS` 가 아니면 checkretry=y 일 때 최대 10회 재호출된다.
 *   · 같은 통보가 여러 번 올 수 있으므로 `mul_no` + `pay_state` 로 멱등 처리한다.
 *
 * 검증(전부 통과해야만 반영):
 *   1) userid == env.PAYAPP_USERID
 *   2) linkkey == env.PAYAPP_LINKKEY, linkval == env.PAYAPP_LINKVAL   (상수 시간 비교)
 *   3) hash == sha256(userid + responsedate + requestkey)             (requestkey = env.PAYAPP_REQUESTKEY)
 *   4) var1(orderId) 로 KV 주문을 찾고, mul_no 가 주문의 mul_no 와 같으며, price 가 주문에 저장된 금액과 같다.
 *
 * pay_state 매핑: 4=PAID, 8/32=CANCELED, 9/64=REFUNDED, 10=VBANK_WAIT, 70/71=PARTIAL, 1=REQUESTED
 * 상태는 앞으로만 간다(지연 도착한 이전 단계 통보는 기록만 하고 무시).
 * 시크릿은 env.PAYAPP_* 에서만 읽고 응답·기록에 남기지 않는다.
 */

import { ORDER_RE } from '../../_lib/pricing.js';
import {
  plainText, sha256Hex, safeEqual, readBody,
  ordersKv, getOrder, putOrder, PAY_STATE_MAP, STATUS_RANK, isPayState
} from '../../_lib/payapp.js';

const MAX_EVENTS = 20;

export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return plainText('FAIL', 405);
  }
  return onRequestPost(context);
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const kv = ordersKv(env);
  if (!kv || !env || !env.PAYAPP_USERID || !env.PAYAPP_LINKKEY || !env.PAYAPP_LINKVAL || !env.PAYAPP_REQUESTKEY) {
    // 설정 전: 아무 것도 기록하지 않는다.
    return plainText('FAIL', 503);
  }

  let data;
  try {
    data = await readBody(request);
  } catch (e) {
    data = null;
  }
  if (!data || typeof data !== 'object') return plainText('FAIL', 400);

  const userid = String(data.userid || '');
  const linkkey = String(data.linkkey || '');
  const linkval = String(data.linkval || '');
  const responsedate = String(data.responsedate || '');
  const hash = String(data.hash || '').toLowerCase();
  const mulNo = String(data.mul_no || '');
  const payState = String(data.pay_state || '');
  const orderId = String(data.var1 || '');
  const price = Number(data.price);

  /* 1) 인증값 대조 */
  if (!safeEqual(userid, env.PAYAPP_USERID)) return plainText('FAIL', 200);
  if (!safeEqual(linkkey, env.PAYAPP_LINKKEY)) return plainText('FAIL', 200);
  if (!safeEqual(linkval, env.PAYAPP_LINKVAL)) return plainText('FAIL', 200);

  if (!/^\d{14}$/.test(responsedate) || !/^[0-9a-f]{64}$/.test(hash)) return plainText('FAIL', 200);
  const expectedHash = await sha256Hex(String(env.PAYAPP_USERID) + responsedate + String(env.PAYAPP_REQUESTKEY));
  if (!safeEqual(hash, expectedHash)) return plainText('FAIL', 200);

  /* 2) 주문 대조 */
  if (!ORDER_RE.test(orderId) || !mulNo || !Number.isInteger(price) || !/^\d{1,2}$/.test(payState) || !isPayState(payState)) {
    return plainText('FAIL', 200);
  }
  const order = await getOrder(kv, orderId);
  if (!order) return plainText('FAIL', 200);
  if (order.mul_no && String(order.mul_no) !== mulNo) return plainText('FAIL', 200);
  if (Number(order.amount) !== price) return plainText('FAIL', 200);
  if (!order.mul_no) order.mul_no = mulNo; // 주문 저장 뒤 응답을 잃었을 때를 대비

  /* 3) 멱등 처리 — 같은 mul_no + pay_state 는 한 번만 반영 */
  const events = Array.isArray(order.events) ? order.events.slice() : [];
  const evtKey = payState + ':' + mulNo;
  if (events.indexOf(evtKey) >= 0) {
    return plainText('SUCCESS', 200);
  }

  /* 4) 상태 반영 (앞으로만) */
  const nextStatus = PAY_STATE_MAP[payState];
  const curRank = STATUS_RANK[order.status] == null ? 0 : STATUS_RANK[order.status];
  const nextRank = STATUS_RANK[nextStatus] == null ? 0 : STATUS_RANK[nextStatus];

  order.payType = String(data.pay_type || order.payType || '');
  order.updatedAt = Date.now();

  if (nextRank > curRank) {
    order.status = nextStatus;
    order.payState = payState;
    if (nextStatus === 'PAID') {
      order.paidAt = Date.now();
      order.payDate = String(data.pay_date || '');
      order.receiptUrl = String(data.csturl || '');
    }
    if (nextStatus === 'PARTIAL') {
      order.cancelPrice = price;
      order.cancelDate = String(data.canceldate || '');
    }
    if (nextStatus === 'REFUNDED' || nextStatus === 'CANCELED') {
      order.closedAt = Date.now();
      order.cancelDate = String(data.canceldate || '');
    }
  } else if (!order.payState) {
    order.payState = payState;
  }

  events.push(evtKey);
  order.events = events.slice(-MAX_EVENTS);
  try {
    await putOrder(kv, order);
  } catch (e) {
    // 저장 실패 → SUCCESS 를 주지 않아 페이앱이 다시 호출한다.
    return plainText('FAIL', 500);
  }

  return plainText('SUCCESS', 200);
}
