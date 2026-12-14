/* ============================================================
   region-rules.js — 지역 규칙 목록의 읽기 · 검사 · 쓰기(시안 X-3 '지역별 반입설정' · 명세 5.6 · 6.5).
   화면(지역별 반입설정 · 그 작은 창)은 **이 모듈만** 부른다 — store.regionRules/setRegionRules 를 직접 부르지 말 것
   (검사 · 경고 · 수정 기록이 여기 있다 · b2c-channels.js 와 같은 약속).

   규칙 한 줄(읽을 때 모양 — region-rule-seed.js 머리 주석의 칸 + 아래 셋):
     { id, type, sido, sidoKw, regionKw, placeKw, allow, notice, fee, region, enabled, updatedBy, updatedAt,
       seq(1부터 — 배열 순서 = 등록 순서 · 저장하지 않는다), stage(1~4 — 엔진 stageOf), label(ruleLabel) }
   판정 순서(정책): 배송 불가 → 장소를 정한 상품 제한 → 지역 전체 상품 제한 → 추가 배송비 · 같은 단계 안은 등록 순서(먼저 등록한 하나).
   새 규칙은 맨 끝 · 수정은 자리를 지킨다(종류를 바꿔도) · 순서 바꾸기는 없다. 끈 규칙은 판정에서만 빠진다(개수에는 센다).

   쓰기 함수는 모두 결과 객체를 돌려준다: 성공 `{ ok: true, rule?, changed? }` · 실패 `{ ok: false, error, errors? }`.
     error = REGION_RULE_ERR 의 값 하나 또는 store STORAGE_FULL(저장 공간 — store 가 목록을 되돌렸다 · 화면은 창을 닫지 않는다).
   쓰기마다 그 규칙의 마지막 수정(updatedBy = util/actor currentActor() · updatedAt "YYYY-MM-DD HH:mm")을 남긴다(켜고 끄기도 · 명세 8.4).
   ============================================================ */
import { store, STORAGE_FULL, newRegionRuleId, ALL_PRODUCTS } from "../store.js";
import { evaluateRules, currentRegionRules, stageOf, regionSentences, blockedSentence, surchargeSentence, wonText, SHADOW_REASON, RULE_STAGE } from "./intake-rules.js";
import { SIDO_LIST, SIDO_FORMS } from "./region-rule-seed.js";
import { portalProductsOf, PORTAL_PRODUCT_CATEGORY, PORTAL_PRODUCT_WORD } from "./portal-products.js";
import { charLen } from "./b2c-channel-seed.js";
import { WITHDRAWN } from "./admin-mock.js";
import { districtEntries } from "./kr-districts.js";
import { currentActor } from "../util/actor.js";
import {
  ruleLabel, STAGE_NAME, firstMore, ruleWarnings, warningText, impactOf, allowMatchOf, KEY_PROBES,
} from "./region-rule-check.js";

export { STORAGE_FULL, ruleLabel, STAGE_NAME, firstMore, warningText, SHADOW_REASON, RULE_STAGE, SIDO_LIST, KEY_PROBES };

/** 오류 코드 — 명세 6.5 `400 REGION_RULE_INVALID`(칸은 errors[].field) · 없는 번호는 데모가 지은 낱말. */
export const REGION_RULE_ERR = Object.freeze({
  INVALID: "REGION_RULE_INVALID",
  NOT_FOUND: "REGION_RULE_NOT_FOUND",
});
/** 종류 낱말(창의 종류 고르기 세 칸). */
export const RULE_TYPES = Object.freeze(["blocked", "allowlist", "surcharge"]);
export const TYPE_WORD = Object.freeze({ blocked: "배송 불가", allowlist: "상품 제한 규칙", surcharge: "추가 배송비" });
/** 단계 묶음 머리의 설명(시안 X03-base 글 그대로). */
export const STAGE_DESC = Object.freeze({
  1: "해당하면 바로 주문을 제한하고 아래 규칙은 확인하지 않습니다.",
  2: "3번보다 우선 적용됩니다. 2번과 3번 중 하나만 적용됩니다.",
  3: "장소를 정한 규칙에 해당하지 않는 주소에만 적용됩니다.",
  4: "2번 · 3번과 함께 적용될 수 있습니다. 주문 금액에 합산합니다.",
});
/** 글자 수 한도(데모값 — 명세 '개발 확인'): 안내 문구 60자(시안 n/60) · 지역 표시명 20자 · 칩 한 값 20자. 칩 개수는 두지 않는다. */
export const NOTICE_MAX = 60;
export const REGION_NAME_MAX = 20;
export const KEYWORD_MAX = 20;
/** 금액 상한(원) — 명세 5.6 fee 1~10,000,000. */
export const FEE_MAX = 10000000;
export { charLen };

/* ── 시각 ─────────────────────────────────────────────── */
const pad = (n) => String(n).padStart(2, "0");
const fmtAt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/* ── 읽기 ─────────────────────────────────────────────── */

const decorate = (r, i) => ({ ...r, seq: i + 1, stage: stageOf(r), label: ruleLabel(r) });
const squash = (s) => String(s ?? "").replace(/\s/g, "");

/** 지금 목록 전부(등록 순서 · 줄마다 사본 + seq · stage · label). */
export function regionRuleAll() {
  return store.regionRules().map(decorate);
}
/** 찾기 조건으로 거른 목록(등록 순서 그대로 — 거르기는 적용 순서를 바꾸지 않는다).
 *  type: "blocked"|"allowlist"|"surcharge"(상품 제한은 2 · 3단계 둘) · sido: 17개 짧은 이름 · q: 시군구 · 장소 글자(부분 일치 · 띄어쓰기 무시) ·
 *  enabled: true(사용) | false(사용 안 함) | 그 밖(전체). */
export function regionRuleList({ type = "", sido = "", q = "", enabled = null } = {}) {
  const word = squash(q);
  return regionRuleAll().filter((r) => (!type || r.type === type)
    && (!sido || r.sido === sido)
    && (enabled === true ? r.enabled !== false : enabled === false ? r.enabled === false : true)
    && (!word || [...r.regionKw, ...r.placeKw].some((k) => squash(k).includes(word))));
}
/** 종류 칩 숫자 — 종류를 뺀 다른 조건(시·도 · 글자 · 사용 여부)으로 거른 결과 기준. → { all, blocked, allowlist, surcharge } */
export function regionRuleCounts({ sido = "", q = "", enabled = null } = {}) {
  const list = regionRuleList({ sido, q, enabled });
  const n = (t) => list.filter((r) => r.type === t).length;
  return { all: list.length, blocked: n("blocked"), allowlist: n("allowlist"), surcharge: n("surcharge") };
}
/** 단계 넷으로 묶음 — [{ stage, name, desc, count, rules }](늘 넷 · 빈 묶음은 화면이 감춘다). list 를 안 주면 전체. */
export function regionRuleStages(list = regionRuleAll()) {
  return [1, 2, 3, 4].map((stage) => {
    const rules = list.filter((r) => (r.stage ?? stageOf(r)) === stage);
    return { stage, name: STAGE_NAME[stage], desc: STAGE_DESC[stage], count: rules.length, rules };
  });
}
/** 번호로 한 줄(없으면 null). */
export function regionRuleById(id) {
  return regionRuleAll().find((r) => r.id === id) || null;
}
/** 개수 — { total, enabled, off, byType: { blocked, allowlist, surcharge } }(끈 규칙도 total · byType 에 센다). */
export function regionRuleSummary() {
  const all = store.regionRules();
  const n = (t) => all.filter((r) => r.type === t).length;
  const enabled = all.filter((r) => r.enabled !== false).length;
  return { total: all.length, enabled, off: all.length - enabled, byType: { blocked: n("blocked"), allowlist: n("allowlist"), surcharge: n("surcharge") } };
}
/** 시·도 · 시군구 글 — '전남 신안' · '경남 창원 · 마산'(목록 칸). */
export const ruleWhere = (r) => [r.sido, (r.regionKw || []).join(" · ")].filter(Boolean).join(" ");
/** 줄을 부르는 짧은 이름 — '전남 신안' · '경남 밀양 밀양농협'(시군구 · 장소는 첫 값 · 스위치 · '수정' 버튼 이름). */
export const ruleShortName = (r) => [r.sido, (r.regionKw || [])[0], (r.placeKw || [])[0]].filter(Boolean).join(" ");
/** 목록 '거래처에게 보이는 안내 문구' 칸 — 배송 불가 · 상품 제한은 안내 문구 그대로, 추가 배송비는 지은 문장(포털이 붙이는 꼬리는 없다). */
export function ruleNoticeText(r) {
  if (!r) return "";
  if (r.type === "surcharge") return Number.isFinite(r.fee) && r.fee > 0 && r.region ? surchargeSentence(r.region, r.fee) : "";
  return r.notice || "";
}
/** 거래처에게 그대로 보이는 문장(창의 미리보기 카드 · 저장 전 확인) — 배송 불가는 꼬리 ' 다른 배송지를 입력해 주세요.' 까지. 채울 칸이 비면 "". */
export function ruleResultSentence(r) {
  if (!r) return "";
  if (r.type === "blocked") return r.notice ? blockedSentence(r.notice) : "";
  return ruleNoticeText(r);
}
/** 마지막 수정 — { by, at, text }. text = '수정한 적 없음' | '{이름} · {MM-DD HH:mm}'. */
export function ruleLastEdit(r) {
  const by = r && r.updatedBy ? r.updatedBy : null;
  const at = r && r.updatedAt ? r.updatedAt : null;
  if (!at) return { by: null, at: null, text: "수정한 적 없음" };
  const name = by && by.name ? by.name : "처리자 기록 없음";
  return { by, at, text: `${name} · ${at.slice(5, 16)}` };
}
/** 장소 규칙에 먼저 적용되는 지역 전체 규칙의 관계 — 지역 전체 상품 제한 A 에 대해, 같은 주소에 걸릴 수 있는 켠 장소 규칙들(그쪽이 먼저 적용).
 *  목록 '밀양농협은 2번 규칙이 먼저 적용' 줄 · 수정 창 '다른 규칙과의 관계: 정상' 띠의 재료. A 가 지역 전체 규칙이 아니면 []. */
export function placeRulesBefore(idOrRule) {
  const all = regionRuleAll();
  const A = typeof idOrRule === "string" ? all.find((r) => r.id === idOrRule) : idOrRule;
  if (!A || stageOf(A) !== RULE_STAGE.AREA) return [];
  const meet = (X, Y) => X.some((x) => Y.some((y) => x.includes(y) || y.includes(x)));
  return all.filter((P) => P.stage === RULE_STAGE.PLACE && P.enabled !== false && P.id !== A.id
    && meet(P.sidoKw, A.sidoKw) && meet(P.regionKw, A.regionKw));
}

/** 추가 배송비를 주문 금액에 더하지 않는 거래처 — 탈퇴 · 목록에서 감춘 거래처는 뺀다(새 주문이 없다). → { count, clients: [{ id, name }] } */
export function surchargeExcluded() {
  const list = (store.get().clients || []).filter((c) => c && c.excludeSurcharge && c.status !== WITHDRAWN && !c.hiddenAt);
  return { count: list.length, clients: list.map((c) => ({ id: c.id, name: c.companyName })) };
}

/* ── 상품 ─────────────────────────────────────────────── */
const catalog = () => ALL_PRODUCTS.map((p) => ({ product: p.product, category: p.category }));
/** 포털이 파는 상품 이름(3단화환 3종). */
export const portalProductNames = () => portalProductsOf(ALL_PRODUCTS).map((p) => p.product);
/** 허용상품 글자 하나에 맞는 카탈로그 상품 — { word, products, count, outside, wide, none }.
 *  none = 0개(저장을 막는다) · wide = 4개 넘게 맞거나 경조화환 밖까지(경고만). */
export function allowMatch(word) {
  const m = allowMatchOf(word, catalog(), PORTAL_PRODUCT_CATEGORY);
  return { ...m, none: m.count === 0 };
}

/* ── 금액 ─────────────────────────────────────────────── */
/**
 * 금액 칸 원문 → { ok, n, why }. 받는 값: 숫자 · 쉼표 · 공백만 · 첫 글자 1~9 · 1~10,000,000 정수(시안 err-fee-cases).
 * 그 밖의 글자('원' 포함)는 **지우지 않고 거부**한다(why "format"). why: "empty"(빈 칸) · "format"('1만원' · '10000.5' · '0' · '007' · '-1') ·
 * "over"(상한 넘음 — '20000000'). 칸을 떠날 때 받은 값은 '10,000' 꼴로 다시 쓰는 것은 화면 몫.
 */
export function parseFee(raw) {
  const t = String(raw ?? "").trim();
  if (!t) return { ok: false, n: 0, why: "empty" };
  if (!/^[1-9][0-9,\s]*$/.test(t)) return { ok: false, n: 0, why: "format" };
  const digits = t.replace(/[,\s]/g, "");
  if (digits.length > 9) return { ok: false, n: 0, why: "over" };
  const n = Number(digits);
  if (!Number.isSafeInteger(n) || n < 1) return { ok: false, n: 0, why: "format" };
  if (n > FEE_MAX) return { ok: false, n: 0, why: "over" };
  return { ok: true, n, why: "" };
}
/** 금액 칸에 다시 쓸 글자 — 10000 → "10,000". */
export const feeText = (n) => Number(n).toLocaleString("ko-KR");

/* ── 검사 ─────────────────────────────────────────────── */
const listOf = (v) => {
  const out = [];
  (Array.isArray(v) ? v : []).forEach((x) => {
    const s = String(x ?? "").trim();
    if (s && !out.includes(s)) out.push(s); // 같은 글자만 같은 값 — 안쪽 띄어쓰기는 지킨다('중앙U병원' ≠ '중앙 U병원')
  });
  return out;
};
/**
 * 작업본을 저장할 모양으로 정리한다 — 목록 칸은 앞뒤 공백을 덜고 빈 값 · 같은 값을 뺀다 · **종류 밖 칸은 비운다**(장소는 상품 제한만 ·
 * 허용상품 · 안내 문구 · 금액 · 지역 표시명은 각 종류만) · 금액은 숫자(받을 수 없으면 null) · sido 는 다듬은 글자 · enabled 기본 true.
 */
export function normalizeRuleDraft(d = {}) {
  const type = RULE_TYPES.includes(d.type) ? d.type : "";
  let fee = null;
  if (type === "surcharge") {
    if (typeof d.fee === "number") fee = Number.isInteger(d.fee) && d.fee >= 1 && d.fee <= FEE_MAX ? d.fee : null;
    else { const p = parseFee(d.fee); fee = p.ok ? p.n : null; }
  }
  return {
    type,
    sido: String(d.sido ?? "").trim(),
    sidoKw: listOf(d.sidoKw),
    regionKw: listOf(d.regionKw),
    placeKw: type === "allowlist" ? listOf(d.placeKw) : [],
    allow: type === "allowlist" ? listOf(d.allow) : [],
    notice: type === "blocked" || type === "allowlist" ? String(d.notice ?? "").trim() : "",
    fee,
    region: type === "surcharge" ? String(d.region ?? "").trim() : "",
    enabled: d.enabled === undefined ? true : !!d.enabled,
  };
}

/* 오류 글(시안 · design-X03-forms 3.3 · 6절에서 고친 글). text = 칸 아래 줄 · footer = 푸터 한 줄(막는 이유 하나). */
const PAIR_FOOTER = "시도 별칭과 시군구를 각각 1개 이상 입력해 주세요.";
const FEE_FOOTER = "금액을 수정하면 저장 전 확인으로 진행할 수 있습니다.";
const FIELD_WORD = { sidoKw: "시도 별칭은", regionKw: "시군구는", placeKw: "장소는", allow: "허용상품은" };
const err = (field, kind, text, footer = text, more = {}) => ({ field, code: REGION_RULE_ERR.INVALID, kind, text, footer, ...more });

/**
 * 작업본 검사 + 경고 + 미리보기 재료(창이 입력마다 부른다 — 쓰지 않는다).
 * @param draft  { type, sido, sidoKw[], regionKw[], placeKw[], allow[], notice, fee(숫자 또는 칸 원문), region, enabled }
 * @param opts   { exceptId: 수정하는 규칙 id(추가면 null) }
 * @returns {{
 *   ok, errors: [{ field, code, kind, text, footer, words?, why? }],   // 위 칸부터 · 푸터는 errors[0].footer
 *   footer: string,                                                    // 막는 이유 하나("" = 막지 않음)
 *   rule,                                                              // 저장할 모양(normalizeRuleDraft)
 *   fee: { ok, n, why },                                               // 금액 칸 판정(추가 배송비가 아니면 ok:true · n:null)
 *   matches: [{ word, products, count, outside, wide, none }],          // 허용상품 칩마다(상품 제한일 때만)
 *   lengths: { notice, region },                                       // 글자 수(n/60 · 지역 표시명)
 *   warnings: { list, boxes, field },                                  // region-rule-check ruleWarnings(경고 — 막지 않는다)
 *   sentence: string,                                                  // 거래처에게 그대로 보이는 문장("" = 아직 채울 칸이 남음)
 *   changed: boolean,                                                  // (수정) 저장된 값과 다른가 — 추가면 true
 * }}
 */
export function regionRuleCheck(draft = {}, { exceptId = null } = {}) {
  const rule = normalizeRuleDraft(draft);
  const errors = [];
  const feeRes = rule.type === "surcharge"
    ? (typeof draft.fee === "number" ? (rule.fee == null ? { ok: false, n: 0, why: draft.fee > FEE_MAX ? "over" : "format" } : { ok: true, n: rule.fee, why: "" }) : parseFee(draft.fee))
    : { ok: true, n: null, why: "" };
  const matches = rule.type === "allowlist" ? rule.allow.map(allowMatch) : [];

  if (!rule.type) errors.push(err("type", "required", "규칙 종류를 먼저 선택해 주세요."));
  if (rule.type) {
    if (!rule.sidoKw.length) errors.push(err("sidoKw", "required", "시도 별칭을 1개 이상 입력해 주세요. 입력하지 않으면 전국 주소에 적용됩니다.", PAIR_FOOTER));
    if (!rule.regionKw.length) errors.push(err("regionKw", "required", "시군구를 1개 이상 입력해 주세요. 입력하지 않으면 이 시·도의 모든 주소에 적용됩니다.", PAIR_FOOTER));
    ["sidoKw", "regionKw", "placeKw", "allow"].forEach((f) => {
      const long = rule[f].filter((w) => charLen(w) > KEYWORD_MAX);
      if (long.length) errors.push(err(f, "tooLong", `${FIELD_WORD[f]} 1개당 ${KEYWORD_MAX}자까지 입력할 수 있습니다.`, undefined, { words: long, max: KEYWORD_MAX }));
    });
    if (!rule.sido) errors.push(err("sido", "required", "시·도를 선택해 주세요."));
    else if (!SIDO_LIST.includes(rule.sido)) errors.push(err("sido", "invalid", "시·도를 선택해 주세요."));
    if (rule.type === "allowlist") {
      if (!rule.allow.length) errors.push(err("allow", "required", "허용상품을 1개 이상 입력해 주세요."));
      const none = matches.filter((m) => m.none).map((m) => m.word);
      if (none.length) errors.push(err("allow", "noMatch", "이 글자가 포함된 상품이 없습니다. 상품 이름을 확인해 주세요.", "일치하는 상품이 없는 허용상품을 수정해 주세요.", { words: none }));
    }
    if (rule.type === "surcharge") {
      if (!feeRes.ok) {
        const text = feeRes.why === "empty" ? "금액을 입력해 주세요."
          : feeRes.why === "over" ? "금액은 1,000만원을 넘을 수 없습니다."
            : "금액은 숫자로만 입력해 주세요(예: 10,000). 0원과 0으로 시작하는 수는 입력할 수 없습니다.";
        errors.push(err("fee", feeRes.why === "empty" ? "required" : feeRes.why === "over" ? "tooBig" : "invalid", text,
          feeRes.why === "empty" ? text : FEE_FOOTER, { why: feeRes.why }));
      }
      if (!rule.region) errors.push(err("region", "required", "지역 표시명을 입력해 주세요."));
      else if (charLen(rule.region) > REGION_NAME_MAX) errors.push(err("region", "tooLong", `지역 표시명은 ${REGION_NAME_MAX}자까지 입력할 수 있습니다.`, undefined, { max: REGION_NAME_MAX }));
    }
    if (rule.type === "blocked" || rule.type === "allowlist") {
      if (!rule.notice) errors.push(err("notice", "required", "안내 문구를 입력해 주세요. 입력한 문구가 거래처 화면에 표시됩니다."));
      else if (charLen(rule.notice) > NOTICE_MAX) errors.push(err("notice", "tooLong", `안내 문구는 ${NOTICE_MAX}자까지 입력할 수 있습니다.`, undefined, { max: NOTICE_MAX }));
    }
  }
  // 푸터 차례(design-X03-forms 3.3): 종류 → 시도 별칭 · 시군구 → 시·도 → 칩 한 값 길이 → 허용상품 → 금액 → 지역 표시명 → 안내 문구
  const ORDER = { type: 0, sidoKw: 1, regionKw: 1, sido: 2, placeKw: 3, allow: 4, fee: 5, region: 6, notice: 7 };
  errors.sort((a, b) => ORDER[a.field] - ORDER[b.field]); // 안정 정렬 — 같은 자리는 넣은 순서

  const cur = exceptId ? store.regionRules().find((r) => r.id === exceptId) || null : null;
  const warnings = rule.type ? ruleWarnings(checkCtx(), { ...rule, sido: rule.sido }, { id: exceptId, mode: exceptId ? "edit" : "add" }) : { list: [], boxes: [], field: { sidoKw: [], regionKw: [], allow: [] } };
  delete warnings.working;
  return {
    ok: errors.length === 0, errors, footer: errors.length ? errors[0].footer : "",
    rule, fee: feeRes, matches,
    lengths: { notice: charLen(rule.notice), region: charLen(rule.region) },
    warnings,
    /* 문장을 지을 재료가 없을 때만 비운다(빈 안내 문구 · 빈 지역 표시명 · 받을 수 없는 금액) — 글자 수만 넘친 칸은
       그 글자 그대로 문장을 보인다(시안 add-*-long · 예전엔 '칸을 채우면 …' 빈 상태 글로 바뀌었다) */
    sentence: errors.some((e) => e.field === "fee" || (["notice", "region"].includes(e.field) && e.kind === "required")) ? "" : ruleResultSentence(rule),
    changed: cur ? !sameRule(cur, rule) : true,
  };
}
const RULE_KEYS = ["type", "sido", "sidoKw", "regionKw", "placeKw", "allow", "notice", "fee", "region", "enabled"];
const sameRule = (a, b) => RULE_KEYS.every((k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null));

/** 경고 판정의 재료(지금 저장된 목록 · 엔진 · 카탈로그 · 포털 상품 · 표기 · 시군구 표). */
function checkCtx(rules = store.regionRules()) {
  return {
    rules, evaluate: evaluateRules, catalog: catalog(), portalNames: portalProductNames(), portalCategory: PORTAL_PRODUCT_CATEGORY,
    sidoForms: SIDO_FORMS, entries: districtEntries(),
  };
}
/** 경고 하나의 화면 글(포털 낱말을 채운다) — region-rule-check warningText. */
export const ruleWarningText = (w) => warningText(w, { portalWord: PORTAL_PRODUCT_WORD });

/* ── 저장 전 확인 · 끄기 · 켜기 · 삭제 확인 창의 재료 ──────────── */

/**
 * 저장 전 확인 창의 재료(추가 · 수정 창의 '저장 전 확인').
 * → { isNew, head, typeWord, where, feeChange: { from, to, delta, dir: "up"|"down"|"same", pill } | null, sentence,
 *     excluded(추가 배송비일 때만 surchargeExcluded() · 아니면 null), warnings(boxes), impact, ok, footer }
 *   head = '새 규칙 · 추가 배송비 · 전남 완도군 · 10,000원' / '변경 내용 · …'(= '{새 규칙 | 변경 내용} · {ruleLabel}')
 *   feeChange.pill = '+10,000원 오름' | '−5,000원 내림'(같으면 null · 새 추가 배송비 규칙이면 from null)
 */
export function regionRuleConfirm(id, draft) {
  const chk = regionRuleCheck(draft, { exceptId: id || null });
  const rule = chk.rule;
  const cur = id ? store.regionRules().find((r) => r.id === id) || null : null;
  const where = [rule.sido, rule.type === "surcharge" ? rule.region || firstMore(rule.regionKw) : firstMore(rule.regionKw)].filter(Boolean).join(" ");
  const typeWord = TYPE_WORD[rule.type] || "";
  let feeChange = null;
  if (rule.type === "surcharge" && rule.fee != null) {
    const from = cur && cur.type === "surcharge" ? cur.fee : null;
    const delta = from == null ? null : rule.fee - from;
    const dir = delta == null ? "new" : delta > 0 ? "up" : delta < 0 ? "down" : "same";
    const pill = dir === "up" ? `+${wonText(delta)} 인상` : dir === "down" ? `−${wonText(-delta)} 인하` : null;
    feeChange = { from, to: rule.fee, delta, dir, pill };
  }
  const before = store.regionRules();
  const after = id ? before.map((r) => (r.id === id ? { ...r, ...rule } : r)) : [...before, { ...rule, id: "__draft" }];
  return {
    /* 머리는 다른 창(삭제 확인 · 경고 · 줄 이름)과 같은 ruleLabel 로 부른다 — 예전 '{종류} · {시·도} {지역 표시명}' 은
       지역 표시명에 시·도를 넣으면 '강원 강원 고성' 처럼 겹쳤다 */
    isNew: !cur, head: `${cur ? "변경 내용" : "신규 규칙"} · ${ruleLabel(rule)}`, typeWord, where,
    feeChange, sentence: chk.sentence,
    excluded: rule.type === "surcharge" ? surchargeExcluded() : null,
    warnings: chk.warnings.boxes, impact: impactOf(before, after, evaluateRules),
    ok: chk.ok, footer: chk.footer, changed: chk.changed,
  };
}
/** 사용 끄기 · 켜기 확인 창의 재료 — { rule(+label), on, warnings(boxes · 켜기 = 겹침 · 가림 · 끄기 = 장소 규칙 결과 변화), impact }. */
export function regionRuleToggleInfo(id, on) {
  const rules = store.regionRules();
  const cur = rules.find((r) => r.id === id);
  if (!cur) return null;
  const draft = { ...cur, enabled: !!on };
  const w = ruleWarnings(checkCtx(rules), draft, { id, mode: on ? "on" : "off" });
  return { rule: regionRuleById(id), on: !!on, warnings: w.boxes, impact: impactOf(rules, w.working, evaluateRules) };
}
/** 삭제 확인 창의 재료 — { rule(+label), warnings(장소 규칙 결과 변화), impact }. 늘 지울 수 있다. */
export function regionRuleRemoveInfo(id) {
  const rules = store.regionRules();
  if (!rules.some((r) => r.id === id)) return null;
  const w = ruleWarnings(checkCtx(rules), null, { id, mode: "remove" });
  return { rule: regionRuleById(id), warnings: w.boxes, impact: impactOf(rules, w.working, evaluateRules) };
}

/* ── 주소 미리 확인 ───────────────────────────────────── */

/** 저장 전 목록 — draft 가 있으면 exceptId 자리를 바꾸고(없으면 맨 끝에 '__draft') · removeId 는 빼고 · toggle { id, enabled } 는 그 줄만. */
export function workingRules({ draft = null, exceptId = null, removeId = null, toggle = null } = {}) {
  let list = store.regionRules();
  if (draft) {
    const rule = { ...normalizeRuleDraft(draft), id: exceptId || "__draft" };
    list = exceptId && list.some((r) => r.id === exceptId) ? list.map((r) => (r.id === exceptId ? { ...r, ...rule } : r)) : [...list, rule];
  }
  if (removeId) list = list.filter((r) => r.id !== removeId);
  if (toggle && toggle.id) list = list.map((r) => (r.id === toggle.id ? { ...r, enabled: !!toggle.enabled } : r));
  return list;
}
const SHADOW_TEXT = Object.freeze({
  [SHADOW_REASON.PLACE]: "장소를 정한 규칙이 우선하여 적용되지 않음",
  [SHADOW_REASON.EARLIER]: "동일 단계에서 먼저 등록한 규칙이 우선하여 적용되지 않음",
  [SHADOW_REASON.BLOCKED]: "배송 불가 규칙이 우선하여 적용되지 않음",
  [SHADOW_REASON.OFF]: "미사용 상태라 현재 적용되지 않음",
});
/**
 * 주소 한 줄의 판정(시안 pv-* 6종) — 지금 저장된 규칙으로, 또는 저장 전 작업본으로(opts 는 workingRules 와 같다).
 * → { empty: true }(빈 주소) | {
 *     address, blocked, allowOnly, fee, region, notice,
 *     status: "none"|"block"|"place"|"area"|"both"|"fee",   // 시안 장 이름(pv-none · block · place · area · both · fee)
 *     sentences: string[],          // 거래처에게 보일 문장(포털 2단계와 같은 조합 · 거래처별 추가 배송비 설정은 반영하지 않는다)
 *     applied: [{ stage, id, label, rule }],                  // 적용된 규칙(단계 순 · '규칙 열기' 는 id 로)
 *     shadowed: [{ id, stage, reason, by, label, text, rule }],  // 같은 주소에 맞았지만 적용되지 않은 규칙(끈 규칙은 includeOff 일 때만)
 *     ruleIds }
 */
export function regionRulePreview(address, opts = {}) {
  const a = String(address ?? "").trim();
  if (!a) return { empty: true };
  const rules = opts.draft || opts.removeId || opts.toggle ? workingRules(opts) : currentRegionRules();
  const r = evaluateRules(rules, a);
  const status = r.blocked ? "block" : r.allowRule && r.feeRule ? "both" : r.allowRule ? (stageOf(r.allowRule) === RULE_STAGE.PLACE ? "place" : "area") : r.feeRule ? "fee" : "none";
  return {
    address: a, blocked: r.blocked, allowOnly: [...r.allowOnly], fee: r.fee, region: r.region, notice: r.notice, status,
    sentences: regionSentences(r),
    applied: r.applied.map((x) => ({ stage: x.stage, id: x.id, label: ruleLabel(x.rule), rule: x.rule })),
    shadowed: r.shadowed.filter((x) => opts.includeOff || x.reason !== SHADOW_REASON.OFF)
      .map((x) => ({ ...x, label: ruleLabel(x.rule), text: SHADOW_TEXT[x.reason] || "" })),
    ruleIds: [...r.ruleIds],
  };
}

/* ── 쓰기 ─────────────────────────────────────────────── */

const fail = (error, more = {}) => ({ ok: false, error, ...more });
const write = (next) => (store.setRegionRules(next) ? null : fail(STORAGE_FULL));
const stamp = (now) => ({ updatedBy: currentActor(), updatedAt: fmtAt(now instanceof Date ? now : new Date()) });

/** 추가 — **맨 끝**에 붙인다(같은 단계의 마지막 · 새 번호 rN — 지운 번호는 다시 쓰지 않는다). → { ok: true, rule } | { ok: false, error, errors } */
export function regionRuleAdd(draft = {}, { now } = {}) {
  const chk = regionRuleCheck(draft);
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  const rule = { id: newRegionRuleId(), ...chk.rule, ...stamp(now) };
  const bad = write((prev) => [...prev, rule]);
  if (bad) return bad;
  return { ok: true, rule: regionRuleById(rule.id) };
}
/** 수정 — 자리를 지킨다(종류를 바꿔도 · 그러면 새 단계 안에서도 처음 등록한 자리). draft 에 없는 칸은 지금 값.
 *  값이 하나도 바뀌지 않으면 쓰지 않고 성공(changed: false · 수정 기록도 그대로). → { ok: true, rule, changed } | { ok: false, error, errors? } */
export function regionRuleUpdate(id, draft = {}, { now } = {}) {
  const cur = store.regionRules().find((r) => r.id === id);
  if (!cur) return fail(REGION_RULE_ERR.NOT_FOUND);
  const chk = regionRuleCheck({ ...cur, ...draft }, { exceptId: id });
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  if (!chk.changed) return { ok: true, rule: regionRuleById(id), changed: false };
  const next = { id, ...chk.rule, ...stamp(now) };
  const bad = write((prev) => prev.map((r) => (r.id === id ? next : r)));
  if (bad) return bad;
  return { ok: true, rule: regionRuleById(id), changed: true };
}
/** 사용 켜기 / 끄기(확인 창을 지나 바로 저장). 값이 그대로면 쓰지 않고 성공. → { ok: true, rule, changed } | { ok: false, error } */
export function regionRuleSetEnabled(id, on, { now } = {}) {
  const cur = store.regionRules().find((r) => r.id === id);
  if (!cur) return fail(REGION_RULE_ERR.NOT_FOUND);
  if ((cur.enabled !== false) === !!on) return { ok: true, rule: regionRuleById(id), changed: false };
  const st = stamp(now);
  const bad = write((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !!on, ...st } : r)));
  if (bad) return bad;
  return { ok: true, rule: regionRuleById(id), changed: true };
}
/** 삭제 — 되돌릴 수 없다 · 늘 지울 수 있다(주문은 규칙 번호를 갖지 않는다) · 지운 번호는 다시 쓰지 않는다. → { ok: true } | { ok: false, error } */
export function regionRuleRemove(id) {
  const cur = store.regionRules().find((r) => r.id === id);
  if (!cur) return fail(REGION_RULE_ERR.NOT_FOUND);
  const bad = write((prev) => prev.filter((r) => r.id !== id));
  if (bad) return bad;
  return { ok: true };
}
