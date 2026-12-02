/* ============================================================
   portal-products.js — 포털 '경조상품 주문' 이 파는 상품의 정의 · import 0.

   포털 주문 퍼널 1단계는 경조화환 가운데 이름에 '3단화환' 이 든 상품만 보여 준다(기본형 · 고급형 · 특대형 — 근조 · 축하 겸용).
   지역 규칙의 '포털에서 주문할 수 없는 규칙' 경고(허용 상품이 이 목록에 하나도 맞지 않음)도 같은 정의를 써야 해서 페이지
   (pages/order.js — 예전 `occProducts`)에서 꺼냈다. 카탈로그(store ALL_PRODUCTS)는 store 에 있어 인자로 받는다(store 를 부르면
   이 파일을 import 0 으로 둘 수 없다).
   ============================================================ */

/** 포털이 파는 상품의 카탈로그 분류. */
export const PORTAL_PRODUCT_CATEGORY = "경조화환";
/** 포털이 파는 상품 이름에 들어 있는 글자. */
export const PORTAL_PRODUCT_WORD = "3단화환";

/** 이 카탈로그 상품을 포털에서 파는가. `category` 는 퍼널의 경조사 분류(지금은 근조 · 축하 모두 경조화환). */
export function isPortalProduct(p, category = PORTAL_PRODUCT_CATEGORY) {
  return !!p && p.category === category && String(p.product || "").includes(PORTAL_PRODUCT_WORD);
}

/** 카탈로그에서 포털이 파는 상품(카탈로그 순서 그대로 · 레코드 그대로). */
export function portalProductsOf(catalog, category = PORTAL_PRODUCT_CATEGORY) {
  return (Array.isArray(catalog) ? catalog : []).filter((p) => isPortalProduct(p, category));
}
