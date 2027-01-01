/**
 * Cloudflare Pages Function — GET /api/payapp/status?orderId=SLY-...
 * ------------------------------------------------------------------
 * 구매자가 결제 페이지에서 `?paid=<orderId>` 로 돌아왔을 때, 서버(KV)에 저장된
 * 주문 상태만 알려 준다. 프런트는 이 응답이 PAID 일 때만 잠금을 해제한다.
 * (페이앱 웹훅이 아직 도착하지 않았을 수 있으므로 프런트는 몇 초 간격으로 몇 번만 다시 묻는다.)
 *
 * · PAID 이면 서명된 열람 토큰을 HttpOnly·Secure·SameSite=Lax 쿠키 `sly_unlock` 로 심는다.
 *   토큰 = orderId + '.' + base64url(HMAC-SHA256(ORDER_HMAC_SECRET, 'sly-unlock:' + orderId))
 * · 응답에는 전화번호 등 개인정보를 담지 않는다.
 * 환경변수: PAYAPP_ORDERS(KV), ORDER_HMAC_SECRET
 */

import { ORDER_RE } from '../../_lib/pricing.js';
import { json, ordersKv, getOrder, makeUnlockToken } from '../../_lib/payapp.js';

export async function onRequest(context) {
  if (context.request.method !== 'GET') {
    return json({ ok: false, error: 'method_not_allowed' }, 405);
  }
  return onRequestGet(context);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const kv = ordersKv(env);
  if (!kv) return json({ ok: false, error: 'server_not_configured' }, 503);

  const url = new URL(request.url);
  const orderId = url.searchParams.get('orderId') || '';
  if (!ORDER_RE.test(orderId)) return json({ ok: false, error: 'invalid_order_id' }, 400);

  const order = await getOrder(kv, orderId);
  if (!order) return json({ ok: false, error: 'order_not_found' }, 404);

  const status = String(order.status || 'PENDING');
  const paid = status === 'PAID' || status === 'PARTIAL';
  const headers = {};
  let unlocked = false;

  if (paid && env && env.ORDER_HMAC_SECRET) {
    const token = await makeUnlockToken(orderId, env.ORDER_HMAC_SECRET);
    headers['Set-Cookie'] = 'sly_unlock=' + token + '; Max-Age=86400; Path=/; HttpOnly; Secure; SameSite=Lax';
    unlocked = true;
  }

  return new Response(JSON.stringify({
    ok: true,
    orderId,
    status,
    amount: Number(order.amount) || 0,
    paid,
    unlocked
  }), {
    status: 200,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }, headers)
  });
}
