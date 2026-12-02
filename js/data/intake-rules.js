/* ============================================================
   intake-rules.js — 배송지(주소) 지역 규칙 단일 엔진.

   구 시스템 '지역별 반입 리스트(503)' 25건과 기존 배송비 할증 13건을 한 목록에
   합쳤다. 성격이 다른 세 가지를 type 으로 구분한다.

     blocked   … 배송 불가 지역 (주문 차단)
     allowlist … 그 지역·장소에서 **이 상품만** 반입 가능 (선택지 제한)
     surcharge … 도서·산간 추가 배송비 (금액 가산)

   ⚠️ 평가 순서가 곧 정책이다(약관 제21조 ② · 명세 5.6) — ① blocked → ② 장소를 정한 allowlist → ③ 지역 전체
      allowlist → ④ surcharge. 밀양은 두 줄이 경쟁한다(지역 전체: 쌀화환만 / 밀양농협: 3종). 장소 규칙을 먼저 보지
      않으면 밀양농협 주문이 전부 반려된다. **같은 단계 안은 목록의 배열 순서(= 등록 순서)의 첫 줄 하나**다.
      끈 규칙(`enabled === false`)은 판정에서 빠진다 — 같은 단계의 다음 규칙이 대신 걸린다.

   ⚠️ 상품 조건은 **포함 비교**다(접두사가 아니다). 구 시스템은 "근조 오브제"처럼 묶어서 적었고 신규 카탈로그는
      "근조오브제(1단형)"처럼 규격이 나뉘어 있다. allow 에는 규격을 뺀 글자를 넣고 matchesProduct 로 비교한다
      (띄어쓰기를 빼고 상품 이름에 들어 있으면 맞는다). 주소 비교는 띄어쓰기를 지우지 않는다('중앙U병원' · '중앙 U병원').

   목록은 여기 없다 — 시드는 data/region-rule-seed.js(옮겨 온 실데이터 · 코드에서 임의로 바꾸지 않는다)이고, 운영 중 수정은
   관리자 '지역별 반입설정' 화면이 store `regionRules` 에 저장한다. 이 엔진은 import 0(시드 파일 하나 — 그것도 import 0)이라
   store 를 부를 수 없어서, **store 가 '지금 목록' 을 출처로 등록한다**(`setRegionRuleSource` — site-info · legal-doc 의 수법).
   store 를 거치지 않고 이 엔진만 불러 쓰면 시드로 판정한다. 저장 전 작업본은 순수 함수 `evaluateRules(rules, address)` 로.
   ============================================================ */
import { REGION_RULE_SEED } from "./region-rule-seed.js";

/** 옛 이름 호환 — 시드 38건(얼린 배열). ⚠️ '지금 목록' 이 아니다: 화면이 고친 규칙은 store.regionRules() 로 읽는다. */
export const REGION_RULES = REGION_RULE_SEED;

let source = () => REGION_RULE_SEED;
/** 판정 출처 등록 — `fn()` 이 지금 규칙 목록(등록 순서 배열)을 돌려준다. store 가 모듈 맨 위에서 한 번 부른다.
 *  함수가 아닌 값을 넘기면 시드로 돌아간다(시험 · 되돌리기). */
export function setRegionRuleSource(fn) {
  source = typeof fn === "function" ? fn : () => REGION_RULE_SEED;
}
/** 지금 출처의 목록(읽기 전용으로 쓸 것 — 고치려면 store.regionRules() 사본을). 출처가 배열이 아닌 값을 주면 빈 목록. */
export function currentRegionRules() {
  const list = source();
  return Array.isArray(list) ? list : [];
}

/** 판정 단계 — 1 배송 불가 · 2 장소를 정한 상품 제한 · 3 지역 전체 상품 제한 · 4 추가 배송비(모르는 종류는 0). */
export const RULE_STAGE = Object.freeze({ BLOCKED: 1, PLACE: 2, AREA: 3, SURCHARGE: 4 });
const isPlaceRule = (r) => Array.isArray(r.placeKw) && r.placeKw.length > 0;
export function stageOf(r) {
  if (!r) return 0;
  if (r.type === "blocked") return RULE_STAGE.BLOCKED;
  if (r.type === "allowlist") return isPlaceRule(r) ? RULE_STAGE.PLACE : RULE_STAGE.AREA;
  if (r.type === "surcharge") return RULE_STAGE.SURCHARGE;
  return 0;
}

/* kw 규칙: 주소에 sidoKw 중 하나 && regionKw 중 하나가 있어야 맞는다. placeKw 가 있으면 그것까지.
   ⚠️ **빈 목록은 '조건 없음'** 이다 — 시도 별칭 · 시군구가 비면 전국에 걸린다(그래서 저장 검사가 빈 값을 막는다). */
const has = (addr, list) => !list || list.length === 0 || list.some((k) => addr.includes(k));
/** 주소 글자에 이 규칙이 맞는가(사용 여부는 보지 않는다). */
export function matchesRule(address, r) {
  const a = String(address ?? "");
  return !!r && has(a, r.sidoKw) && has(a, r.regionKw) && has(a, r.placeKw);
}
/** 판정에 들어가는 규칙인가 — 끈 규칙만 뺀다(`enabled` 칸이 없는 옛 모양은 켠 것으로 읽는다). */
const isOn = (r) => !!r && r.enabled !== false;

/** 카탈로그 상품명이 allow 목록에 해당하는가(띄어쓰기를 뺀 포함 비교). allow 가 비면 제한 없음. */
export function matchesProduct(allow, productName) {
  if (!allow || allow.length === 0) return true;
  const n = String(productName || "").replace(/\s/g, "");
  return allow.some((a) => n.includes(String(a).replace(/\s/g, "")));
}

/** 가려진 규칙의 이유 — 화면 '적용된 규칙' 목록과 경고의 재료.
 *  BLOCKED  배송 불가 규칙이 먼저 막아 그 뒤 단계를 보지 않았다
 *  PLACE    장소를 정한 상품 제한 규칙이 먼저라 지역 전체 상품 제한 규칙이 적용되지 않았다(밀양농협 ↔ 밀양 — 정상 관계)
 *  EARLIER  같은 단계에서 먼저 등록한 규칙 하나만 적용된다
 *  OFF      주소에 맞지만 사용 안 함이라 판정에서 빠졌다 */
export const SHADOW_REASON = Object.freeze({ BLOCKED: "blocked", PLACE: "place", EARLIER: "earlier", OFF: "off" });

const copyRule = (r) => (r ? {
  ...r,
  sidoKw: [...(r.sidoKw || [])], regionKw: [...(r.regionKw || [])], placeKw: [...(r.placeKw || [])], allow: [...(r.allow || [])],
} : null);

/**
 * 규칙 목록 하나로 주소 한 건을 판정한다(순수 — 저장 전 작업본도 이것으로).
 * @param {object[]} rules  등록 순서 배열(끈 규칙 · 모르는 종류는 판정에서 빠진다)
 * @returns {{
 *   blocked:boolean, notice:string, fee:number, region:string, allowOnly:string[],   // ← 옛 다섯 칸(값은 예전과 같다)
 *   ruleIds:string[],            // 적용된 규칙 번호(단계 순 — 배송 불가면 그 하나 · 아니면 상품 제한 · 추가 배송비 · 명세 6.5)
 *   applied:{stage:number,id:string,rule:object}[],   // 단계별로 적용된 규칙(사본)
 *   blockRule:object|null, allowRule:object|null, feeRule:object|null,              // 적용된 규칙(사본) — 단계 2 · 3 은 allowRule 하나
 *   allowRegion:string,          // 상품 제한 규칙의 지역(regionKw[0]) — region 은 추가 배송비가 있으면 그 지역으로 덮인다(명세 Q47 ②)
 *   shadowed:{id:string,stage:number,reason:string,by:string|null,rule:object}[]   // 주소에 맞았지만 적용되지 않은 규칙과 이유(등록 순서)
 * }}
 */
export function evaluateRules(rules, address) {
  const out = {
    blocked: false, notice: "", fee: 0, region: "", allowOnly: [],
    ruleIds: [], applied: [], blockRule: null, allowRule: null, feeRule: null, allowRegion: "", shadowed: [],
  };
  if (!address) return out;
  const a = String(address);
  const list = Array.isArray(rules) ? rules : [];
  const hits = list.filter((r) => stageOf(r) > 0 && matchesRule(a, r));
  const on = hits.filter(isOn);
  const first = (stage) => on.find((r) => stageOf(r) === stage) || null;

  const blocked = first(RULE_STAGE.BLOCKED);
  const place = blocked ? null : first(RULE_STAGE.PLACE);
  const allow = blocked ? null : place || first(RULE_STAGE.AREA);
  const fee = blocked ? null : first(RULE_STAGE.SURCHARGE);
  const winners = [blocked, allow, fee].filter(Boolean);

  hits.forEach((r) => {
    if (winners.includes(r)) return;
    const stage = stageOf(r);
    let reason; let by = null;
    if (!isOn(r)) reason = SHADOW_REASON.OFF;
    else if (blocked) { reason = stage === RULE_STAGE.BLOCKED ? SHADOW_REASON.EARLIER : SHADOW_REASON.BLOCKED; by = blocked.id ?? null; }
    else if (stage === RULE_STAGE.AREA && place) { reason = SHADOW_REASON.PLACE; by = place.id ?? null; }
    else { reason = SHADOW_REASON.EARLIER; by = (stage === RULE_STAGE.SURCHARGE ? fee : allow)?.id ?? null; }
    out.shadowed.push({ id: r.id ?? null, stage, reason, by, rule: copyRule(r) });
  });

  if (blocked) {
    out.blocked = true;
    out.notice = blocked.notice;
    out.region = blocked.regionKw[0];
    out.blockRule = copyRule(blocked);
    out.applied.push({ stage: RULE_STAGE.BLOCKED, id: blocked.id ?? null, rule: out.blockRule });
  } else {
    // 장소를 정한 규칙이 지역 전체 규칙을 이긴다(밀양농협 ↔ 밀양).
    if (allow) {
      out.allowOnly = allow.allow; out.notice = allow.notice; out.region = allow.regionKw[0];
      out.allowRegion = allow.regionKw[0];
      out.allowRule = copyRule(allow);
      out.applied.push({ stage: stageOf(allow), id: allow.id ?? null, rule: out.allowRule });
    }
    if (fee) {
      out.fee = fee.fee; out.region = fee.region;
      out.feeRule = copyRule(fee);
      out.applied.push({ stage: RULE_STAGE.SURCHARGE, id: fee.id ?? null, rule: out.feeRule });
    }
  }
  out.ruleIds = out.applied.map((x) => x.id).filter((id) => id != null);
  return out;
}

/**
 * 주소 한 건에 대한 최종 판정 — **지금 출처**(store 가 등록한 목록 · 등록 전이면 시드)로.
 * 옛 다섯 칸 { blocked, notice, fee, region, allowOnly } 의 값은 예전과 같고 evaluateRules 의 칸이 함께 실린다.
 */
export function evaluateAddress(address) {
  return evaluateRules(currentRegionRules(), address);
}

/* ── 결과 문장(거래처에게 보이는 글) ───────────────────────────────
   포털 주문 2단계 안내와 관리자 '주소로 미리 확인' 이 같은 글을 쓰게 한 곳에 둔다(손으로 두 곳에 적지 않는다). */
/** 금액 글자("70,000원") — order.js `won` 과 같은 꼴. */
export const wonText = (n) => Number(n).toLocaleString("ko-KR") + "원";
/** 배송 불가 안내 뒤에 붙는 말. */
export const BLOCKED_TAIL = " 다른 배송지를 입력해 주세요.";
/** 배송 불가 문장 — 규칙의 안내 문구 + BLOCKED_TAIL. */
export const blockedSentence = (notice) => String(notice ?? "") + BLOCKED_TAIL;
/** 추가 배송비 문장 — '{지역 표시명} 지역은 추가 배송비 +{금액}이 적용됩니다.' */
export const surchargeSentence = (region, fee) => `${region} 지역은 추가 배송비 +${wonText(fee)}이 적용됩니다.`;
/**
 * 판정 결과 → 거래처에게 보일 문장들(순서대로). 배송 불가면 그 한 문장, 아니면 상품 제한 안내 · 추가 배송비 문장.
 * @param result     evaluateRules / evaluateAddress 의 결과
 * @param surcharge  추가 배송비 줄에 쓸 { fee, region } — 기본은 규칙 그대로(result). 포털은 거래처 설정을 반영한 값
 *                   (store.surchargeOf — '추가 배송비를 주문 금액에 더하지 않음' 거래처는 fee 0 이라 그 줄이 없다)을 넘긴다.
 */
export function regionSentences(result, surcharge = result) {
  if (!result) return [];
  if (result.blocked) return [blockedSentence(result.notice)];
  const lines = [];
  if (result.allowOnly && result.allowOnly.length) lines.push(result.notice);
  if (surcharge && surcharge.fee > 0) lines.push(surchargeSentence(surcharge.region, surcharge.fee));
  return lines;
}
