/**
 * 실루연 × 페이앱 공용 서버 도우미 (Cloudflare Pages Functions `_lib`)
 * ------------------------------------------------------------------
 * · `functions/_lib/` 은 밑줄로 시작해 Pages 라우터가 라우트로 만들지 않는다.
 *   (URL 로 접근할 수 없는 것은 아니므로 시크릿·비밀값을 여기 적지 않는다. 항상 env.* 로만 읽는다.)
 * · 시크릿/키 값은 절대 로그·응답·KV에 남기지 않는다. (KV에는 주문 정보만)
 */

export const PAYAPP_ENDPOINT = 'https://api.payapp.kr/oapi/v2';

/* ---------------- 응답 도우미 ---------------- */

export function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

/** 웹훅 응답 전용 — 페이앱은 HTTP 200 + 본문 `SUCCESS` 일 때만 성공으로 본다. 리다이렉트 금지. */
export function plainText(body, status) {
  return new Response(body, {
    status: status || 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

/* ---------------- 암호 도우미 (Web Crypto) ---------------- */

export async function sha256Hex(input) {
  const bytes = new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 길이가 달라도 같은 시간이 걸리도록 비교 (문자열 상수 시간 비교) */
export function safeEqual(a, b) {
  const sa = String(a == null ? '' : a);
  const sb = String(b == null ? '' : b);
  let diff = sa.length ^ sb.length;
  const n = Math.max(sa.length, sb.length);
  for (let i = 0; i < n; i++) diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  return diff === 0;
}

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmacSha256(secret, message) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(String(message)));
  return new Uint8Array(sig);
}

/** 열람 잠금 해제 토큰(서명) — `orderId.서명` 형식. ORDER_HMAC_SECRET 없이는 만들 수 없다. */
export async function makeUnlockToken(orderId, secret) {
  const sig = await hmacSha256(secret, 'sly-unlock:' + orderId);
  return orderId + '.' + b64url(sig);
}

export async function verifyUnlockToken(token, orderId, secret) {
  if (typeof token !== 'string' || !secret) return false;
  const expected = await makeUnlockToken(orderId, secret);
  return safeEqual(token, expected);
}

/* ---------------- 시간·요청 도우미 ---------------- */

/** 페이앱 requestdate 형식: KST 기준 14자리 yyyymmddhhiiss */
export function kstStamp(nowMs) {
  const d = new Date(nowMs + 9 * 3600 * 1000);
  const p = (n, w) => String(n).padStart(w || 2, '0');
  return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds());
}

/** 페이앱 API 해시: sha256(userid + requestdate + requestkey) */
export function apiHash(userid, requestdate, requestkey) {
  return sha256Hex(String(userid) + String(requestdate) + String(requestkey));
}

/** 휴대폰번호 정규화: 숫자만 남기고 01[016789] 9~10자리만 허용. 아니면 빈 문자열. */
export function normalizePhone(input) {
  const digits = String(input == null ? '' : input).replace(/[^0-9]/g, '');
  return /^01[016789]\d{7,8}$/.test(digits) ? digits : '';
}

/** 텍스트 폼/JSON 본문을 평범한 객체로 */
export async function readBody(request) {
  const ct = String(request.headers.get('Content-Type') || '').toLowerCase();
  const raw = await request.text();
  if (!raw) return {};
  if (ct.indexOf('application/json') >= 0) {
    try { return JSON.parse(raw) || {}; } catch (e) { return null; }
  }
  const out = {};
  const sp = new URLSearchParams(raw);
  for (const [k, v] of sp.entries()) out[k] = v;
  return out;
}

/* ---------------- 페이앱 API 호출 ---------------- */

/**
 * POST https://api.payapp.kr/oapi/v2 (application/x-www-form-urlencoded)
 * 응답: `state=1&...` 형태의 URL-encoded 문자열 → 객체로 변환해 돌려준다.
 * 실패(네트워크·타임아웃)면 { state:'0', errorCode:'99999', errorMessage:'...' }.
 */
export async function payappPost(params) {
  const body = new URLSearchParams();
  for (const k of Object.keys(params)) {
    if (params[k] !== undefined && params[k] !== null) body.append(k, String(params[k]));
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(PAYAPP_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=utf-8' },
      body: body.toString(),
      signal: ctrl.signal
    });
    const text = await res.text();
    const out = {};
    const sp = new URLSearchParams(text);
    for (const [k, v] of sp.entries()) out[k] = v;
    if (!('state' in out)) {
      return { state: '0', errorCode: '99999', errorMessage: 'unexpected_response_http_' + res.status };
    }
    return out;
  } catch (e) {
    return { state: '0', errorCode: '99999', errorMessage: 'network_error' };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------- 주문 저장소 (KV `PAYAPP_ORDERS`) ---------------- */

export const ORDER_PREFIX = 'order:';

export function ordersKv(env) {
  return env && env.PAYAPP_ORDERS && typeof env.PAYAPP_ORDERS.get === 'function' ? env.PAYAPP_ORDERS : null;
}

export async function getOrder(kv, orderId) {
  try {
    const o = await kv.get(ORDER_PREFIX + orderId, 'json');
    return o && typeof o === 'object' ? o : null;
  } catch (e) {
    return null;
  }
}

export async function putOrder(kv, order) {
  await kv.put(ORDER_PREFIX + order.orderId, JSON.stringify(order));
}

/* 결제 상태(pay_state) → 내부 주문 상태 */
export const PAY_STATE_MAP = {
  1: 'REQUESTED',
  4: 'PAID',
  8: 'CANCELED',
  32: 'CANCELED',
  9: 'REFUNDED',
  64: 'REFUNDED',
  10: 'VBANK_WAIT',
  70: 'PARTIAL',
  71: 'PARTIAL'
};

/* 이 상태값은 "더 이상 앞으로 나아가지 않는다" — 지연 도착한 이전 단계 통보를 무시하는 데 쓴다 */
export const STATUS_RANK = {
  PENDING: 0,
  REQUESTED: 1,
  VBANK_WAIT: 1,
  PAID: 2,
  PARTIAL: 3,
  CANCELED: 4,
  REFUNDED: 4
};

/** PAY_STATE_MAP 에 실제로 정의된 상태값인지 (프로토타입 키 차단) */
export function isPayState(v) {
  return Object.prototype.hasOwnProperty.call(PAY_STATE_MAP, String(v));
}

export function siteOrigin(env) {
  const raw = (env && env.PAYAPP_ORIGIN) ? String(env.PAYAPP_ORIGIN) : 'https://silluyeon.pages.dev';
  return raw.replace(/\/+$/, '');
}

/** 오늘(nowMs) 기준 주문 유효기간(ms) — 페이앱 관리자 결제 유효기간 +7일과 맞춘다 */
export const ORDER_TTL_MS = 7 * 24 * 3600 * 1000;
