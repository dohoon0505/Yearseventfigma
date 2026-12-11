/* ============================================================
   delivery-fees.js — 배송지(주소)별 추가 배송비 **금액**.

   ⚠️ 요율 테이블은 여기에 없다. 구 시스템 '지역별 반입 리스트(503)'를
      이관하면서 배송비 할증·배송불가·반입 제한을 한 엔진으로 합쳤다 →
      js/data/intake-rules.js 가 단일 소스다(판정 · 배송 불가 · 상품 제한은 그쪽을 직접 쓴다).

   이 파일은 **금액**만 돌려준다 — 그리고 거래처마다 다른 한 가지(시안 A-12 · 2026-12-02 운영자 답 R6 ①):
   거래처 레코드의 `excludeSurcharge`(추가 배송비를 주문 금액에 더하지 않음)가 켜져 있으면 금액에 더하는 값은 0 이다.
   지역 규칙 자체는 거래처를 가리지 않는 한 벌이고 배송 불가 · 상품 제한은 그대로 적용된다(intake-rules 는 거래처를 모른다).
   호출부는 store.surchargeOf / store.autoAmount 를 쓴다(관리자 B2B 등록 위저드 · 포털 주문 퍼널 — 명세 4.3).
   ============================================================ */
import { evaluateAddress } from "./intake-rules.js";

/** 이 거래처 · 이 주소의 추가 배송비.
 *  client 는 거래처 레코드(또는 null — 거래처 없이 규칙만 볼 때).
 *  → { fee: 금액에 더할 값, region: 그 값의 지역(더할 값이 없으면 ""), ruleFee · ruleRegion: 규칙상 추가 배송비와 지역,
 *      excluded: 규칙상 있는데 거래처 설정으로 뺐는가 }
 *  ruleFee · ruleRegion · excluded 는 상세 창의 다시 채움 판정에 쓴다(data/region-alert.js surchargeChanged · addressRefillAllowed — 시안 O-11).
 *  예전 '단가 기준' 줄의 '이 거래처는 추가 배송비를 주문 금액에 더하지 않습니다' 문장은 2026-12-11 운영자 결정 W8 로 걷었다. */
export function surchargeFor(client, address) {
  const r = evaluateAddress(String(address || ""));
  const ruleFee = r.fee > 0 ? r.fee : 0;
  const excluded = !!(client && client.excludeSurcharge) && ruleFee > 0;
  const ruleRegion = ruleFee ? r.region : "";
  return { fee: excluded ? 0 : ruleFee, region: excluded ? "" : ruleRegion, ruleFee, ruleRegion, excluded };
}

/** 주소 → { fee, region }. 거래처를 모르는 옛 계약(규칙 그대로) — 해당 없으면 { fee: 0, region: "" }. */
export function deliveryFeeFor(address) {
  const { fee, region } = surchargeFor(null, address);
  return { fee, region };
}
