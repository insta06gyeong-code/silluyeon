/**
 * Cloudflare Pages Function — POST /api/payapp/cancel  (관리자 전용)
 * ------------------------------------------------------------------
 * 대표만 호출하는 결제 취소·환불 창구. 브라우저(프런트)는 이 경로를 부르지 않는다.
 *
 * 보호: 헤더 `X-Admin-Token`(또는 `Authorization: Bearer <token>`) == env.PAYAPP_ADMIN_TOKEN
 *       (상수 시간 비교). 토큰이 설정되지 않았으면 503.
 *
 * 입력(JSON): { orderId, memo, amount? }
 *   · amount 없음/전액 → 전체 취소
 *   · amount < 주문금액  → 부분 취소 (partcancel=1, cancelprice=amount)
 *
 * 동작:
 *   1) KV 주문 확인 — PAID/PARTIAL 만 취소 가능. 이미 CANCELED/REFUNDED 면 409.
 *   2) 정산 전이면 cmd=paycancel, 정산 후면 cmd=paycancelreq.
 *      기본은 paycancel 로 호출하고, 페이앱이 "취소 불가(정산 완료)" 80010/80020 을 주면
 *      같은 금액으로 paycancelreq 를 한 번 더 호출한다(둘 중 하나만 실제로 처리된다).
 *   3) 최종 상태 확정은 웹훅(pay_state=9/64)이 한다. 여기서는 cancelRequestedAt 만 기록한다.
 *   4) 응답에는 linkkey·hash 등 키 값을 담지 않는다.
 *
 * 환경변수: PAYAPP_USERID, PAYAPP_LINKKEY, PAYAPP_REQUESTKEY, PAYAPP_ADMIN_TOKEN, PAYAPP_ORDERS(KV)
 */

import { ORDER_RE } from '../../_lib/pricing.js';
import {
  json, safeEqual, kstStamp, sha256Hex, readBody, payappPost,
  ordersKv, getOrder, putOrder
} from '../../_lib/payapp.js';

const SETTLED_ERROR_CODES = ['80010', '80020'];

export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return json({ ok: false, error: 'method_not_allowed' }, 405);
  }
  return onRequestPost(context);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = ordersKv(env);

  if (!kv || !env || !env.PAYAPP_USERID || !env.PAYAPP_LINKKEY || !env.PAYAPP_REQUESTKEY || !env.PAYAPP_ADMIN_TOKEN) {
    return json({ ok: false, error: 'server_not_configured' }, 503);
  }

  /* 관리자 토큰 확인 */
  const auth = request.headers.get('Authorization') || '';
  const token = request.headers.get('X-Admin-Token') || (auth.indexOf('Bearer ') === 0 ? auth.slice(7) : '');
  if (!token || !safeEqual(token, env.PAYAPP_ADMIN_TOKEN)) {
    return json({ ok: false, error: 'unauthorized' }, 401);
  }

  let body;
  try {
    body = await readBody(request);
  } catch (e) {
    body = null;
  }
  if (!body || typeof body !== 'object') return json({ ok: false, error: 'invalid_json' }, 400);

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const memo = (typeof body.memo === 'string' ? body.memo : '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 90) || '대표 요청에 의한 결제취소';
  if (!ORDER_RE.test(orderId)) return json({ ok: false, error: 'invalid_order_id' }, 400);

  const order = await getOrder(kv, orderId);
  if (!order) return json({ ok: false, error: 'order_not_found' }, 404);
  if (!order.mul_no) return json({ ok: false, error: 'no_payapp_order' }, 409);
  if (order.status !== 'PAID' && order.status !== 'PARTIAL') {
    return json({ ok: false, error: 'not_cancelable', status: order.status }, 409);
  }

  const total = Number(order.amount) || 0;
  let cancelAmount = total;
  if (body.amount !== undefined && body.amount !== null && body.amount !== '') {
    const a = Number(body.amount);
    if (!Number.isInteger(a) || a <= 0 || a > total) return json({ ok: false, error: 'invalid_amount' }, 400);
    cancelAmount = a;
  }
  const partial = cancelAmount < total;

  async function call(cmd) {
    const requestdate = kstStamp(Date.now());
    const hash = await sha256Hex(String(env.PAYAPP_USERID) + requestdate + String(env.PAYAPP_REQUESTKEY));
    const params = {
      cmd,
      userid: env.PAYAPP_USERID,
      linkkey: env.PAYAPP_LINKKEY,
      requestdate,
      hash,
      mul_no: String(order.mul_no),
      cancelmemo: memo,
      partcancel: partial ? '1' : '0'
    };
    if (partial) params.cancelprice = String(cancelAmount);
    return payappPost(params);
  }

  let cmd = 'paycancel';
  let res = await call(cmd);
  if (res.state !== '1' && SETTLED_ERROR_CODES.indexOf(String(res.errorCode || '')) >= 0) {
    cmd = 'paycancelreq';
    res = await call(cmd);
  }

  if (res.state !== '1') {
    return json({
      ok: false,
      error: 'payapp_cancel_failed',
      cmd,
      code: String(res.errorCode || ''),
      message: String(res.errorMessage || '').slice(0, 120)
    }, 502);
  }

  order.cancelRequestedAt = Date.now();
  order.cancelRequestedCmd = cmd;
  order.cancelRequestedAmount = cancelAmount;
  order.updatedAt = Date.now();
  await putOrder(kv, order);

  const out = { ok: true, orderId, amount: cancelAmount, partial, cmd, status: order.status };
  if (cmd === 'paycancelreq') {
    out.paybackprice = res.paybackprice ? Number(res.paybackprice) : undefined;
  }
  return json(out, 200);
}
