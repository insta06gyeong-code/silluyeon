/**
 * Cloudflare Pages Function — POST /api/payapp/request
 * ------------------------------------------------------------------
 * 실루연 본편 결제를 페이앱(payapp)에 "결제 요청"하고 결제 페이지 URL을 돌려준다.
 *
 * 입력(JSON): { orderId, phone, method }
 *   · orderId : SLY-YYYYMMDD-XXXXXX (프런트 makeOrderId())
 *   · phone   : 구매자 휴대폰번호 (페이앱 recvphone 필수값). smsuse=n 이라 문자는 가지 않는다.
 *   · method  : 'card' | 'naverpay'  (개인판매자 사용 가능 수단)
 *               ※ 카카오페이·토스페이·스마일페이는 사업자 회원만 사용 가능 → 지금은 거절한다.
 *               ※ 2027-01-04 개인사업자 전환 후 4종을 쓰려면 ALLOWED_PAYTYPES 에 'kakaopay','tosspay' 를 더한다.
 *
 * 금액은 절대 클라이언트 값을 쓰지 않는다. 서버 `priceAt(Date.now())` 로만 정한다.
 * 시크릿은 전부 Cloudflare Pages 환경변수에서만 읽는다(하드코딩 0건):
 *   PAYAPP_USERID, PAYAPP_REQUESTKEY, PAYAPP_LINKKEY(취소·검증용), PAYAPP_ORDERS(KV)
 *   (선택) PAYAPP_ORIGIN — 사이트 주소가 silluyeon.pages.dev 가 아닐 때
 * 아직 시크릿·KV가 없으면 503 server_not_configured 만 돌려주고 아무 것도 하지 않는다.
 */

import { priceAt, ORDER_RE, GOODNAME, ORDER_VAR2 } from '../../_lib/pricing.js';
import {
  json, sha256Hex, kstStamp, normalizePhone, readBody, payappPost,
  ordersKv, getOrder, putOrder, siteOrigin, ORDER_TTL_MS
} from '../../_lib/payapp.js';

/** 개인판매자(현재 계정 상태)에서 쓸 수 있는 결제수단 → 페이앱 openpaytype */
const PAYTYPE_BY_METHOD = {
  card: 'card',
  naverpay: 'naverpay',
  kakaopay: 'kakaopay', // 사업자 전환 후 사용
  tosspay: 'tosspay'    // 사업자 전환 후 사용
};
/** 지금 이 가맹점(개인판매자 silluyeon)에서 실제로 허용할 결제수단 */
const ALLOWED_PAYTYPES = ['card', 'naverpay'];

export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return json({ ok: false, error: 'method_not_allowed' }, 405);
  }
  return onRequestPost(context);
}

export async function onRequestPost(context) {
  const { request, env } = context;

  /* 1) CORS/출처 — 같은 사이트에서 온 요청만 */
  const origin = siteOrigin(env);
  const reqOrigin = request.headers.get('Origin');
  if (reqOrigin && reqOrigin !== origin) {
    return json({ ok: false, error: 'forbidden_origin' }, 403);
  }

  /* 2) 설정 확인 — 시크릿·KV 없으면 아무 것도 하지 않는다 */
  const kv = ordersKv(env);
  if (!kv || !env || !env.PAYAPP_USERID || !env.PAYAPP_REQUESTKEY) {
    return json({ ok: false, error: 'server_not_configured' }, 503);
  }

  /* 3) 입력 검증 */
  let body;
  try {
    body = await readBody(request);
  } catch (e) {
    body = null;
  }
  if (!body || typeof body !== 'object') {
    return json({ ok: false, error: 'invalid_json' }, 400);
  }

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const phone = normalizePhone(body.phone);
  const method = typeof body.method === 'string' ? body.method.trim().toLowerCase() : '';
  const paytype = PAYTYPE_BY_METHOD[method];

  if (!ORDER_RE.test(orderId)) {
    return json({ ok: false, error: 'invalid_order_id' }, 400);
  }
  if (!phone) {
    return json({ ok: false, error: 'invalid_phone' }, 400);
  }
  if (!paytype || ALLOWED_PAYTYPES.indexOf(paytype) < 0) {
    return json({ ok: false, error: 'unsupported_method', allowed: ALLOWED_PAYTYPES }, 400);
  }

  /* 4) 금액 — 서버 시각 기준으로만 결정 (클라이언트 amount 무시) */
  const now = Date.now();
  const amount = priceAt(now);

  /* 5) 같은 주문번호가 이미 있으면 다시 만들지 않는다 (중복 결제 방지) */
  const existing = await getOrder(kv, orderId);
  if (existing) {
    if (existing.status === 'PAID' || existing.status === 'PARTIAL') {
      return json({ ok: false, error: 'already_paid' }, 409);
    }
    if (existing.status === 'PENDING' || existing.status === 'REQUESTED') {
      return json({ ok: false, error: 'order_in_progress' }, 409);
    }
    return json({ ok: false, error: 'order_exists' }, 409);
  }

  /* 6) 주문을 먼저 PENDING 으로 저장 → 결제 요청 (응답을 잃어도 웹훅은 이 주문으로 검증된다) */
  const order = {
    orderId,
    amount,
    method,
    paytype,
    phone,
    status: 'PENDING',
    createdAt: now,
    updatedAt: now,
    expiresAt: now + ORDER_TTL_MS,
    mul_no: '',
    payurl: '',
    events: []
  };
  await putOrder(kv, order);

  const requestdate = kstStamp(now);
  const hash = await sha256Hex(String(env.PAYAPP_USERID) + requestdate + String(env.PAYAPP_REQUESTKEY));
  const params = {
    cmd: 'payrequest',
    userid: env.PAYAPP_USERID,
    requestdate,
    hash,
    goodname: GOODNAME,
    price: String(amount),          // 원 단위 정수, 쉼표 금지
    recvphone: phone,
    feedbackurl: origin + '/api/payapp/feedback',
    returnurl: origin + '/?paid=' + encodeURIComponent(orderId),
    var1: orderId,
    var2: ORDER_VAR2,
    smsuse: 'n',                    // 결제요청 문자 발송 안 함
    reqaddr: '0',
    checkretry: 'y',                // 웹훅 응답이 SUCCESS 가 아니면 최대 10회 재시도
    skip_cstpage: 'y',              // 매출전표 없이 returnurl 로 복귀
    openpaytype: paytype
  };

  const res = await payappPost(params);

  if (res.state !== '1' || !res.payurl) {
    order.status = 'FAILED';
    order.updatedAt = Date.now();
    order.failCode = String(res.errorCode || '');
    order.failMessage = String(res.errorMessage || '').slice(0, 120);
    await putOrder(kv, order);
    return json({ ok: false, error: 'payapp_request_failed', code: order.failCode }, 502);
  }

  /* 7) 결제 페이지 URL 은 페이앱 도메인만 허용 */
  let payurl;
  try {
    payurl = new URL(res.payurl);
  } catch (e) {
    payurl = null;
  }
  if (!payurl || payurl.protocol !== 'https:' || !/(^|\.)payapp\.kr$/.test(payurl.hostname)) {
    order.status = 'FAILED';
    order.updatedAt = Date.now();
    order.failCode = 'bad_payurl';
    await putOrder(kv, order);
    return json({ ok: false, error: 'payapp_request_failed', code: 'bad_payurl' }, 502);
  }

  order.mul_no = String(res.mul_no || '');
  order.payurl = payurl.toString();
  order.status = 'REQUESTED';
  order.updatedAt = Date.now();
  await putOrder(kv, order);

  return json({ ok: true, orderId, amount, payurl: order.payurl }, 200);
}
