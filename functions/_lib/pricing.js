/**
 * 실루연 — 서버 가격 단일 기준 (Cloudflare Pages Functions 공용)
 * ------------------------------------------------------------------
 * · 프런트 표시 가격은 `pricing.json`, 서버 결제 금액은 이 파일의 상수가 기준이다.
 *   두 곳은 반드시 같은 값이어야 한다 (tools/payapp_check.py 가 대조한다).
 * · 지금은 SALE_END_ISO 전까지 SALE_PRICE(14,900원), 그 뒤에는 REGULAR_PRICE(24,900원).
 *   마감 후 프런트가 14,900원으로 조작해 보내도 서버가 priceAt(Date.now())로 다시 정한
 *   금액만 페이앱에 넘기고, 웹훅에서는 "주문에 저장된 금액"과 대조한다.
 * · 타이머 리셋·연장은 없다: 값은 배포 시점에 고정된 상수이고 서버 시각(Date.now())으로만 판단한다.
 * · 시크릿 키는 이 파일에 없다. 모든 키는 Cloudflare Pages 환경변수(env.PAYAPP_*)에서만 읽는다.
 */

export const SALE_ENABLED = true;
export const SALE_PRICE = 14900;
export const REGULAR_PRICE = 24900;
export const SALE_END_ISO = '2027-01-31T23:59:59+09:00'; // 고정 마감 시각 (KST)
export const SALE_END_MS = Date.parse(SALE_END_ISO);

/** 현재 시각 기준 서버 가격 — 마감 전에는 오픈 특가, 마감 후에는 정가 */
export function priceAt(nowMs) {
  const saleOn = SALE_ENABLED === true && Number.isFinite(SALE_END_MS) && nowMs < SALE_END_MS && SALE_PRICE < REGULAR_PRICE;
  return saleOn ? SALE_PRICE : REGULAR_PRICE;
}

/** 주문번호 형식: SLY-YYYYMMDD-XXXXXX (프런트 makeOrderId() 와 동일) */
export const ORDER_RE = /^SLY-\d{8}-[A-Z0-9]{6}$/;

/** 페이앱 goodname — 고정 상품명. URL·개인정보를 넣지 않는다. */
export const GOODNAME = '실루연 — 실끝에 서 있는 사람';

/** 페이앱 var2 — 매출 구분용 고정값 */
export const ORDER_VAR2 = 'SILLUYEON_REPORT';

/** 사이트 기본 주소 (feedbackurl·returnurl 기준). 실제 배포 도메인이 다르면 env.PAYAPP_ORIGIN 으로 덮어쓴다. */
export const DEFAULT_SITE_ORIGIN = 'https://silluyeon.pages.dev';
