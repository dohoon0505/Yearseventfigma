/* ============================================================
   region-alert.js — 주문 창의 지역 규칙 알림 · 금액 구성 글 · 다시 채움 판정 · 처리 이력 글(시안 O-11 · 운영자 답 R3 ② · R4 ①).

   관리자 주문 창 셋(B2B 등록 2단계 · B2B 상세 · B2C 등록 · 상세)이 **이것 하나**를 부른다 — 판정 · 글을 창마다 복제하지 않는다.
   관리자 창은 배송 불가 · 상품 제한에 걸려도 **막지 않고 알린다**(포털만 막는다 · 명세 3.2 · 4.3). 그래서 여기 결과를
   필수 판정 · 막는 이유 · 푸터 글에 넣지 말 것.

   순수 함수다 — import 는 엔진(intake-rules.js) 하나(store 를 부르지 않는다 · 시험이 store 없이 부른다).
   ⚠️ 엔진은 고치지 않는다(황금값 시험). 엔진 결과에 없는 것 — 주소에 실제로 든 장소 · 시군구 낱말, 고른 상품이 허용 상품인지 — 은
      여기서 규칙 사본으로 계산한다(엔진 has 와 같은 포함 비교 · 띄어쓰기를 지우지 않는다).
   ⚠️ 옛 칸 `result.region` 을 쓰지 않는다 — 상품 제한 + 추가 배송비면 추가 배송비 지역으로 덮인다(allowRule 을 본다).
   ============================================================ */
import { evaluateAddress, evaluateRules, matchesProduct, stageOf, wonText } from "./intake-rules.js";

/* 알림 종류(kind) — "block" 배송 불가 · "notAllowed" 허용 상품 아님 · "allowed" 허용 상품 · "pre" 상품 고르기 전.
   추가 배송비만 걸린 주소는 알림이 없다(주문금액 칸 오른쪽 글 '+ 추가 배송비 …' 가 말한다 — 2026-12-11 운영자 결정 W8). */
/** 꼬리표 낱말(시안) — 종류는 색만이 아니라 이 낱말 + 아이콘으로도 갈린다. 배송완료 · 취소 주문은 '기록'. */
export const REGION_ALERT_TAG = Object.freeze({ block: "배송 불가", notAllowed: "허용 상품 아님", allowed: "허용 상품", pre: "상품 선택 전", record: "기록" });
/** 꼬리표 아이콘(js/icons.js 이름). */
export const REGION_ALERT_ICON = Object.freeze({ block: "x", notAllowed: "alert-triangle", allowed: "check", pre: "info", record: "info" });
/** 기록으로만 보이는 주문 상태. */
const RECORD_STATUS = ["배송완료", "취소"];

const str = (v) => String(v ?? "");
const firstIn = (addr, list) => (Array.isArray(list) ? list.find((k) => k && addr.includes(k)) : undefined);

/**
 * 규칙이 걸린 '곳' 글 두 꼴.
 * - where(화면): 시·도와 시군구 글자가 같으면 `{시·도} {장소}`('부산 영락공원'), 다르면 `{시·도} {시군구}[ · {장소}]`('경남 밀양 · 밀양농협' · '전남 완도').
 * - whereLog(처리 이력): ' · ' 대신 띄어쓰기('경남 밀양 밀양농협') — 이력 화면이 ' · ' 로 마디를 나눈다(order-screen historyBody).
 * 시군구 · 장소는 규칙의 첫 값이 아니라 **주소에 실제로 들어 있는 글자**다(r16 은 장소 일곱 · r23 은 시군구 둘).
 */
export function regionPlaceOf(rule, address) {
  if (!rule) return { where: "", whereLog: "", sido: "", region: "", place: "" };
  const a = str(address);
  const sido = str(rule.sido);
  let region = str(firstIn(a, rule.regionKw) ?? (Array.isArray(rule.regionKw) ? rule.regionKw[0] : ""));
  if (region === sido) region = "";
  const place = str(firstIn(a, rule.placeKw) ?? "");
  const where = region
    ? [sido, region].filter(Boolean).join(" ") + (place ? ` · ${place}` : "")
    : [sido, place].filter(Boolean).join(" ");
  const whereLog = [sido, region, place].filter(Boolean).join(" ");
  return { where, whereLog, sido, region, place };
}

/**
 * 주소 · 상품 → 직원 알림 하나(없으면 null). 판정 순서는 엔진 그대로(배송 불가면 그 뒤를 보지 않는다 · 장소 규칙이 지역 규칙을 이긴다).
 * @param {object} o
 * @param {string} o.address
 * @param {string} [o.product]   고른 카탈로그 상품 이름(없으면 '상품 고르기 전')
 * @param {string} [o.status]    주문 상태 — '배송완료' · '취소' 면 record(회색 '기록' 상자)
 * @param {object} [o.result]    evaluateRules/evaluateAddress 결과를 이미 들고 있으면(다시 판정하지 않는다)
 * @param {object[]} [o.rules]   규칙 목록을 직접 줄 때(저장 전 작업본 · 시험) — 없으면 지금 출처(store 가 등록한 목록)
 * @returns {null | {
 *   kind:"block"|"notAllowed"|"allowed"|"pre", record:boolean, tone:string,
 *   ruleId:string|null, stage:number, where:string, whereLog:string,
 *   allow:string[], allowText:string, product:string, allowed:boolean|null,
 *   notice:string, caution:boolean, needsLog:boolean, logText:string, key:string
 * }}
 *  - tone: 상자 모양 — record 면 "record", 아니면 kind
 *  - caution: 배송 불가 · 허용 상품 아님(놓치면 안 되는 쪽 — 2px 테두리 · 굵은 첫 줄 · 셋째 줄)
 *  - needsLog: caution 이고 record 가 아닐 때(이대로 등록 · 저장하면 처리 이력 한 줄)
 *  - logText: 이력 줄의 뒤 조각('배송 불가(전남 신안)' / '상품 제한(부산 영락공원) · 3단화환(기본형) 허용 상품 아님')
 *  - key: 알림을 가르는 지문(종류 · 규칙 번호 · '{곳}'(이력용 글 whereLog — 시·도 · 주소에 든 시군구 · 장소) · 상품) — 같은 사실이면 같다
 *    (번지만 바뀌면 같다). 시군구 글자가 둘인 규칙(r23 정읍 · 남원)도 '{곳}' 이 다르면 다르다(이력 글과 지문이 같은 사실을 가리킨다).
 */
export function regionAlertOf({ address, product = "", status = "", result = null, rules = null } = {}) {
  const a = str(address);
  if (!a.trim()) return null;
  const r = result || (Array.isArray(rules) ? evaluateRules(rules, a) : evaluateAddress(a));
  const rule = r.blockRule || r.allowRule;
  if (!rule) return null;
  const prod = str(product).trim();
  const record = RECORD_STATUS.includes(str(status));
  const { where, whereLog } = regionPlaceOf(rule, a);
  const id = rule.id ?? null;
  const at = `${id}@${whereLog}`; // 지문의 '어느 규칙 · 어느 곳' 한 벌(배송 불가 · 상품 제한 같은 꼴)
  const notice = str(rule.notice);
  if (r.blockRule) {
    return {
      kind: "block", record, tone: record ? "record" : "block", ruleId: id, stage: stageOf(rule),
      where, whereLog, allow: [], allowText: "", product: prod, allowed: null, notice,
      caution: true, needsLog: !record, logText: `배송 불가(${whereLog})`, key: `block:${at}`,
    };
  }
  const allow = Array.isArray(rule.allow) ? [...rule.allow] : [];
  const allowed = prod ? matchesProduct(allow, prod) : null;
  const kind = !prod ? "pre" : allowed ? "allowed" : "notAllowed";
  const caution = kind === "notAllowed";
  return {
    kind, record, tone: record ? "record" : kind, ruleId: id, stage: stageOf(rule),
    where, whereLog, allow, allowText: allow.join(" · "), product: prod, allowed, notice,
    caution, needsLog: caution && !record,
    logText: caution ? `상품 제한(${whereLog}) · ${prod} 허용 상품 아님` : "",
    key: `${kind}:${at}:${prod}`,
  };
}

/* ── 처리 이력 · 알림 확인 기록(regionAck) ─────────────────────────
   주문 레코드의 새 칸 `regionAck = { at, how: "create" | "save", key }` — 알림(배송 불가 · 허용 상품 아님)을 보고 등록 · 저장한 사실.
   이력 줄(type "region")과 **같은 쓰기**로 남긴다(B2B 는 b2bUpsert 한 번 · B2C 는 b2cUpsert 의 rec 에). 시드 주문에는 없다.
   상세의 셋째 줄이 이것으로 '알림을 보고 …한 주문입니다' 와 '알림 없이 접수된 주문입니다' 를 가른다. */

/** 이력 줄 글 — '지역 규칙 알림을 보고 {등록|저장} · {logText}'. 사람 이름 · 주소는 넣지 않는다(처리 이력 규칙 P2). */
export function regionLogLabel(alert, how) {
  if (!alert || !alert.logText) return "";
  return `지역 규칙 알림을 보고 ${how === "save" ? "저장" : "등록"} · ${alert.logText}`;
}

/** 배송지나 상품이 저장본과 달라졌는가(앞뒤 공백은 보지 않는다). */
export function regionInputsChanged(stored, next) {
  if (!stored) return true;
  const t = (v) => str(v).trim();
  return t(stored.address) !== t(next && next.address) || t(stored.product) !== t(next && next.product);
}

/**
 * 이 등록 · 저장이 남길 이력 줄과 레코드에 쓸 regionAck.
 * @param {object} o
 * @param {"create"|"save"} o.mode
 * @param {object|null} o.stored   저장본(등록이면 null)
 * @param {object} o.next          쓸 레코드(작업본)
 * @param {object|null} o.alert    regionAlertOf(next) — 없으면 여기서 판정한다(next.address · product · status)
 * @param {string} [o.at]          "YYYY-MM-DD HH:mm"(이력 줄과 같은 시각)
 * @returns {{ line:string, ack:object|null }}  line 이 ""이면 줄을 남기지 않는다 · ack 는 next.regionAck 에 그대로 쓴다
 * 규칙: 등록 = 주의 알림이면 늘 한 줄. 저장 = 배송지 · 상품을 바꿨고 주의 알림이고 저장본의 확인 기록(key)과 다를 때만 한 줄.
 *       배송지 · 상품을 바꾸지 않은 저장 · 배송완료 · 취소 주문은 확인 기록을 그대로 둔다. 바꿨는데 주의 알림이 없어졌으면 비운다(null).
 */
export function regionSaveOf({ mode = "save", stored = null, next, alert = undefined, at = "" } = {}) {
  const al = alert === undefined ? regionAlertOf({ address: next && next.address, product: next && next.product, status: next && next.status }) : alert;
  const keep = (stored && stored.regionAck) || null;
  if (mode === "create") {
    if (al && al.needsLog) return { line: regionLogLabel(al, "create"), ack: { at, how: "create", key: al.key } };
    return { line: "", ack: null };
  }
  if (!regionInputsChanged(stored, next)) return { line: "", ack: keep };
  if (al && al.record) return { line: "", ack: keep };
  if (al && al.needsLog) {
    if (keep && keep.key === al.key) return { line: "", ack: keep };
    return { line: regionLogLabel(al, "save"), ack: { at, how: "save", key: al.key } };
  }
  return { line: "", ack: null };
}

/* ── 알림 상자의 글(세 줄) ───────────────────────────────────── */
const NOT_BLOCKED = { create: "등록은 제한하지 않습니다. 이대로 등록하면 처리 이력에 기록됩니다.", save: "저장은 제한하지 않습니다. 이대로 저장하면 처리 이력에 기록됩니다." };
const ACKED = { create: "알림을 보고 등록한 주문입니다.", save: "알림을 보고 저장한 주문입니다." };
const RECORD_LINE = { 배송완료: "배송완료 주문이라 기록으로만 표시됩니다.", 취소: "취소된 주문이라 기록으로만 표시됩니다." };
const noAckLine = (b2c) => `알림 없이 접수된 주문입니다. 배송 전에 ${b2c ? "주문자" : "거래처"}와 확인해 주세요.`;

/**
 * 상자에 그릴 글 · 모양.
 * @param {object} o
 * @param {object|null} o.alert         regionAlertOf(작업본)
 * @param {"create"|"detail"} o.mode    창 종류 — 등록 창 / 상세 창
 * @param {object|null} [o.stored]      상세: 저장본(배송지 · 상품 · regionAck)
 * @param {object} [o.next]             상세: 작업본(배송지 · 상품 · 상태)
 * @param {boolean} [o.b2c]             B2C 창이면 true('…주문자와 확인해 주세요')
 * @returns {null | { tone, tag, icon, head, notice, status, key }}
 *  - head  첫 줄(꼭 있다) · notice 둘째 줄('거래처에게 보이는 안내 · ‘…’' — 주의 상자 · 상품 고르기 전 상자 · 기록 상자에만(허용 상품 상자에는 없다),
 *    안내 문구가 비면 "") ·
 *    status 셋째 줄(주의 · 기록 상자에만 · 아니면 "")
 *  - key   글 지문 — live 칸의 data-k 로 쓴다(글이 바뀔 때만 다시 쓴다)
 * '고른 상품' / '이 주문의 상품': 등록 창 · 상세에서 이 창의 수정으로 새로 걸렸을 때 '고른 상품', 저장된 상태를 말할 때(상세를 연 순간 ·
 * 기록 · 알림을 보고 등록 · 저장한 뒤) '이 주문의 상품'.
 */
export function regionAlertText({ alert, mode = "create", stored = null, next = null, b2c = false } = {}) {
  if (!alert) return null;
  let saved = false, status = "";
  if (mode === "detail") {
    if (alert.record) {
      saved = true;
      status = RECORD_LINE[str(next && next.status)] || RECORD_LINE.배송완료;
    } else if (alert.caution) {
      const d = regionSaveOf({ mode: "save", stored, next: next || {}, alert });
      if (d.line) status = NOT_BLOCKED.save;
      else { saved = true; status = d.ack && d.ack.key === alert.key ? ACKED[d.ack.how === "save" ? "save" : "create"] : noAckLine(b2c); }
    } else {
      saved = !regionInputsChanged(stored, next || {});
    }
  } else if (alert.caution) {
    status = NOT_BLOCKED.create;
  }
  const subj = saved ? "이 주문의 상품" : "선택한 상품";
  let head;
  if (alert.kind === "block") head = `배송 불가 지역입니다(${alert.where}). 거래처 포털에서는 이 주소로 주문할 수 없습니다.`;
  else {
    const lead = `상품 제한 규칙 적용 지역입니다(${alert.where}). 반입 가능 상품: ${alert.allowText}.`;
    head = alert.kind === "pre" ? lead
      : alert.kind === "allowed" ? `${lead} ${subj}은 허용 상품입니다.`
      : `${lead} ${subj}(${alert.product})은 허용 상품이 아닙니다.`;
  }
  // 둘째 줄은 주의 쪽 둘 · 상품 고르기 전 · 기록 상자에(시안 O11-b2b-busan-pre) — 허용 상품 상자에는 없다(시안 O11-b2b-miln)
  const showNotice = alert.caution || alert.record || alert.kind === "pre";
  const notice = showNotice && alert.notice ? `거래처에 표시되는 안내 · ‘${alert.notice}’` : "";
  const tone = alert.tone;
  const tag = REGION_ALERT_TAG[alert.record ? "record" : alert.kind];
  const icon = REGION_ALERT_ICON[alert.record ? "record" : alert.kind];
  return { tone, tag, icon, head, notice, status, key: [tone, head, notice, status].join("|") };
}

/* ── 주문금액 칸 오른쪽 글 · 바로 아래 한 줄(2026-12-11 운영자 결정 W8) ────────────────────────────
   예전 '단가 기준' 줄(라벨 + 구성 글 '기준단가 / 계약단가 / 정가 N원[ + 추가 배송비 …] 적용')은 걷었다 — 되살리지 말 것.
   - 오른쪽 글(side): 추가 배송비가 금액에 더해질 때만 '+ 추가 배송비 20,000원(서귀포시)'. '더하지 않음' 거래처는 fee 0 이라 서지 않는다.
   - 아래 한 줄(text · refill): 받을 수 없는 글자 · (상세) 잠겨 반영하지 못한 추가 배송비 · 자동 금액과 다름 · 다시 채움 — 그때만 선다. */
/** 원인 낱말 → 다시 채움 문장 앞머리. */
const refillLead = (cause) => (cause === "배송지" ? "배송지가 변경되어 금액을 다시 계산했습니다"
  : cause === "상품선택" ? "상품을 선택해 금액을 자동 입력했습니다" : "상품이 변경되어 금액을 다시 계산했습니다");
const trimDot = (s) => str(s).trim().replace(/[.。]\s*$/, "");

/**
 * 주문금액 칸의 오른쪽 글과 바로 아래 한 줄 — 네 창(B2B 등록 · B2B 상세 · B2C 등록 · B2C 상세) 공용.
 * @param {object} o
 * @param {"create"|"detail"} [o.mode]
 * @param {string} o.product          고른 상품(없으면 오른쪽 글 · 아래 줄 모두 없다)
 * @param {number} o.unit             적용 단가(B2B: store.appliedPrice · B2C: 정가) — 자동 금액 = unit + 더하는 추가 배송비
 * @param {object} [o.sur]            store.surchargeOf 결과 { fee, region, … } — B2C 는 거래처 null 로 부른 값
 * @param {number} o.amount           지금 금액(작업본)
 * @param {string} [o.bad]            금액 칸 글자를 받을 수 없음: "" | "bad" | "empty" | "over"
 * @param {object} [o.over]           다시 채움 { from, to, cause: "상품"|"배송지"|"상품선택" } — regionRefillOf 가 만든 값
 * @param {boolean} [o.touched]       상세: 이 창에서 직원이 금액 칸을 손댔는가(그러면 '직접 입력한 금액이라 …')
 * @param {object} [o.lock]           상세: 금액이 잠겨 배송지 변경의 추가 배송비를 반영하지 못했다 { reason, fee, region } | null
 * @param {boolean} [o.locked]        상세: 금액 칸이 잠긴 주문(정산 잠금 · 탈퇴한 거래처) — 오른쪽 글을 두지 않는다(잠금 이유가 그 자리의 주인)
 * @param {boolean} [o.shown]         상세: '자동 금액과 다름' 을 말해도 되는가(detailNoteShown — 지역 규칙에 걸린 주소 · 다시 채움 · 잠금).
 *                                    등록 창은 늘 true.
 * @returns {{ side:string, text:string, tone:""|"warn"|"bad"|"note", sub:string, refill:null|{ text:string, restore:string } }}
 *  - text "" = 아래 줄에 말할 것이 없다(refill 만 있을 수 있다) · tone "note" = 호박 면 문장(잠금) · "warn" = 호박 글자(직접 입력한 금액) ·
 *    "bad" = 빨강(받을 수 없는 금액) · 상세를 연 그대로의 '접수된 금액이 …' 는 보통 글자 ""
 *  - refill: 다시 채움 한 줄(문장 + 되돌리기 버튼 글) — 등록 창은 '직접 입력한 X원', 상세는 'X원'
 */
export function amountNoteOf({
  mode = "create", product = "", unit = 0, sur = null,
  amount = 0, bad = "", over = null, touched = false, lock = null, locked = false, shown = true,
} = {}) {
  const empty = { side: "", text: "", tone: "", sub: "", refill: null };
  if (!product) return empty;
  const s = sur || {};
  const fee = Number(s.fee) > 0 ? Number(s.fee) : 0;
  const auto = (Number(unit) || 0) + fee;
  const side = fee && !locked ? `+ 추가 배송비 ${wonText(fee)}(${str(s.region)})` : "";
  const R = (text, tone = "", sub = "") => ({ side, text, tone, sub, refill: null });

  if (bad === "bad") return R("숫자만 입력할 수 있습니다. 금액에 사용할 수 없는 글자가 있습니다", "bad", `자동 금액 ${wonText(auto)}`);
  if (bad === "empty") return R("주문금액이 입력되지 않았습니다", "bad", `자동 금액 ${wonText(auto)}`);
  if (bad === "over") return R("주문금액은 1,000만원까지 입력할 수 있습니다", "bad");

  if (mode === "detail" && lock) {
    return R(Number(lock.fee) > 0
      ? `${trimDot(lock.reason)}. 변경한 배송지의 추가 배송비 ${wonText(lock.fee)}(${str(lock.region)})은 금액에 합산하지 않았습니다.`
      : `${trimDot(lock.reason)}. 배송지를 변경했지만 금액은 변경되지 않습니다.`, "note");
  }

  const cur = Number(amount) || 0;
  let out = R("");
  if (cur !== auto && (mode !== "detail" || shown)) {
    // 상세를 연 그대로의 '접수된 금액이 …' 는 보통 글자(협의 금액인 시드 주문이 열자마자 경고색을 보이지 않게) ·
    // 이 창이나 등록 창에서 직원이 입력한 '직접 입력한 금액이라 …' 만 호박 글자
    const received = mode === "detail" && !touched;
    out = received ? R(`접수된 금액이 자동 금액(${wonText(auto)})과 상이`) : R(`직접 입력한 금액이라 자동 금액(${wonText(auto)})과 상이`, "warn");
  }
  if (over && Number(over.from) !== Number(over.to)) {
    const direct = mode === "detail" ? "" : "직접 입력한 ";
    out.refill = {
      text: `${refillLead(over.cause)}(${direct}${wonText(over.from)} → ${wonText(over.to)})`,
      restore: `${direct}${wonText(over.from)}으로 복원`,
    };
  }
  return out;
}

/* ── 다시 채움 판정 ─────────────────────────────────────────── */
/**
 * 배송지를 바꿨을 때 금액을 다시 채워야 하는가 — 추가 배송비 지문이 달라졌는지.
 * 등록 창은 **금액에 더하는 값**(fee)이 달라졌을 때(지금 위저드 cRefill 조건 그대로 — 더하지 않음 거래처는 늘 0 이라 다시 채우지 않는다),
 * 상세는 **그 주소의 규칙 배송비**(ruleFee · ruleRegion)가 달라졌을 때('더하지 않음' 거래처도 — 켜기 전 금액이 단가만 남게).
 * 같은 범위 안의 주소 수정은 false.
 */
export function surchargeChanged(prevSur, nextSur, mode = "create") {
  const p = prevSur || {}, n = nextSur || {};
  if (mode === "detail") return (Number(p.ruleFee) || 0) !== (Number(n.ruleFee) || 0) || str(p.ruleRegion) !== str(n.ruleRegion);
  return (Number(p.fee) || 0) !== (Number(n.fee) || 0);
}

/**
 * 상세: 배송지를 바꿔 규칙 배송비가 달라졌을 때(surchargeChanged 'detail') 실제로 다시 채워도 되는가.
 * '더하지 않음' 거래처는 지금 금액이 '단가 + 바꾸기 전 주소의 규칙 배송비'(켜기 전에 접수된 금액)일 때만 — 그때 단가로 다시 채운다.
 * 그 밖(단가 그대로 · 거래 조건으로 따로 정한 금액)은 등록 창처럼 다시 채우지 않는다. 그 밖의 거래처는 늘 true.
 * ⚠️ surchargeOf 의 excluded 는 그 주소에 규칙 배송비가 있을 때만 true 라, 거래처 설정은 두 주소 가운데 하나라도 excluded 인지로 본다
 *    (규칙 배송비가 있는 곳 → 없는 곳으로 옮기면 바뀐 뒤 쪽은 false 다).
 */
export function addressRefillAllowed({ prevSur = null, nextSur = null, amount = 0, unit = 0 } = {}) {
  if (!((prevSur && prevSur.excluded) || (nextSur && nextSur.excluded))) return true;
  return (Number(amount) || 0) === (Number(unit) || 0) + (Number(prevSur && prevSur.ruleFee) || 0);
}

/**
 * 다시 채운 뒤의 금액과 덮인 값 표시(over).
 * @param {object} o
 * @param {"create"|"detail"} o.mode
 * @param {number} o.cur        바꾸기 직전 금액(작업본)
 * @param {number} o.to         새 자동 금액
 * @param {number} [o.prevAuto] 등록 창: 바꾸기 전의 자동 금액(상품을 고르기 전이면 0)
 * @param {object} [o.over]     지금 덮인 값 표시({ from, to, cause } | null)
 * @param {string} o.cause      "상품" | "배송지"
 * @param {boolean} [o.hadProduct]  바꾸기 전에 상품이 있었는가(등록 창 — 처음 고름이면 cause "상품선택")
 * @returns {{ amount:number, over:object|null }}
 * 등록 창(예전 admin-orders cRefill 그대로): 직원이 고쳐 둔 금액(바꾸기 전 금액 ≠ 그때의 자동 금액)을 덮을 때만 over.
 * 상세: 금액이 실제로 달라지면 늘 over(덮이는 값이 저장된 금액이라도 — 시안). 둘 다 한 번 더 덮이면 처음 값을 이어 간다.
 */
export function regionRefillOf({ mode = "create", cur = 0, to = 0, prevAuto = 0, over = null, cause = "상품", hadProduct = true } = {}) {
  const c = Number(cur) || 0, t = Number(to) || 0;
  const keep = over && c === Number(over.to) ? Number(over.from) : null;
  const why = !hadProduct && cause === "상품" ? "상품선택" : cause;
  if (mode === "detail") {
    const from = keep !== null ? keep : c;
    return { amount: t, over: from !== t ? { from, to: t, cause: why } : null };
  }
  const manual = c !== (Number(prevAuto) || 0) && keep === null;
  const next = manual ? (c !== t ? { from: c, to: t, cause: why } : null) : keep !== null && keep !== t ? { from: keep, to: t, cause: why } : null;
  return { amount: t, over: next };
}

/**
 * 상세 창의 금액 아래 한 줄이 '자동 금액과 다름' 을 말해도 되는가(예전 '단가 기준' 줄이 서던 조건 그대로 — 2026-12-11 W8).
 * ⓐ 지금 배송지가 지역 규칙에 걸린다(알림이 있거나 그 주소에 추가 배송비 규칙이 있다) ⓑ 이 창에서 금액을 다시 채웠다 ⓒ 금액이 잠겨 다시 채우지 못했다.
 * 규칙에 걸리지 않는 주소의 주문을 그냥 열었을 때는 아무것도 서지 않는다(예전과 한 픽셀도 다르지 않게 — 협의 금액인 시드 주문이 많다).
 */
export function detailNoteShown({ alert = null, sur = null, over = null, lock = null } = {}) {
  return !!alert || Number(sur && sur.ruleFee) > 0 || Number(sur && sur.fee) > 0 || !!(over && Number(over.from) !== Number(over.to)) || !!(lock && lock.reason);
}
