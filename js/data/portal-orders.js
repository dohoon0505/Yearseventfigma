/* ============================================================
   portal-orders.js — 포털 '실시간 주문내역' 의 판정 (DOM 없음 · 순수 함수).
   시안 L-2(2026-12-03 이식) — 목록(js/pages/orders.js)과 읽기 전용 상세 창이 **이것만** 부른다.

   import 는 규칙 모듈 둘뿐이다(settlement-rules — 날짜 꼴 · billing-entries — 취소 시각). 둘 다 import 0 이라 이 모듈도
   store · b2b-mock 을 모른다: 담당자 목록 · 정산 상태처럼 저장소에서 오는 값은 **호출부가 인자로 넘긴다**
   (`tools/test-portal-orders.mjs` 가 가짜 값으로 시험한다).

   ── 들어 있는 것 ──
   · 주문 담당자 값 `requesterLabelOf` — 거래처 쪽 사람(시안 · 결정 카드 W2 첫 보기 · 약관 제2조 ① 제5호 '주문 담당자')
   · 기간 · 상태 · 찾는 글자 거르기 `filterPortalOrders` · 상태별 건수 `statusCountsOf`(건수는 기간만 따른다 — 시안 find · zero)
   · 주문번호로 찾으면 기간과 관계없이 찾는다 `isOrderNoQuery` — 카카오톡에 온 다음 달 배송 주문을 놓치지 않게(시안 L02-pin 을
     만들지 않는 대신 · 브리프 6절)
   · 취소 줄 금액 글 `cancelAmountOf`
   · (상세 창이 쓸 것) 거래처용 처리 이력 `clientHistoryOf` · 접수 뒤 수정 판정 `editedOf` · 청구 글 `cancelBillingOf` ·
     배송완료 시각 `deliveredAtOf`
   ⚠️ 처리 이력의 **저장값은 바꾸지 않는다** — 거래처에게 보일 줄과 글은 화면에서만 고른다(옛 저장본 · 시드도 같은 함수로).
   ============================================================ */
import { fmtKoShortTimeY, fmtKoShortY, parseAt } from "./settlement-rules.js";
import { canceledAtOf, normAt } from "./billing-entries.js";

const pad = (n) => String(n).padStart(2, "0");
const won = (n) => `${Number(n || 0).toLocaleString("ko-KR")}원`;
const dayKeyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/* ── 상태 · 기간 ─────────────────────────────────────────── */
/** 상태 버튼 다섯(차례 그대로 화면에 선다). `all` 은 '전체'. */
export const PORTAL_STATUSES = ["접수대기", "주문접수", "배송완료", "취소"];
/** 기간 빠른 선택 다섯 — 기본 '이번 달'(배송요청일 기준). */
export const PORTAL_PERIODS = ["오늘", "어제", "내일", "이번 달", "지난 달"];
export const DEFAULT_PERIOD = "이번 달";

/** 기간 → [첫날 'YYYY-MM-DD', 끝날 'YYYY-MM-DD'](양 끝 포함). 모르는 값은 '이번 달'. util/date.js getDateRange 와 같은 범위이되 `now` 를 받는다. */
export function periodRangeOf(period, now = new Date()) {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const day = (dd) => dayKeyOf(new Date(y, m, dd));
  switch (period) {
    case "오늘": return [day(d), day(d)];
    case "어제": return [day(d - 1), day(d - 1)];
    case "내일": return [day(d + 1), day(d + 1)];
    case "지난 달": return [dayKeyOf(new Date(y, m - 1, 1)), dayKeyOf(new Date(y, m, 0))];
    default: return [dayKeyOf(new Date(y, m, 1)), dayKeyOf(new Date(y, m + 1, 0))];
  }
}
/** 주문의 배송요청일 'YYYY-MM-DD'(배송요청일시가 없거나 모양이 틀리면 ""). */
export const deliverDayOf = (o) => normAt(o && o.deliverAt).slice(0, 10);
export const inPeriod = (o, period, now = new Date()) => {
  const k = deliverDayOf(o);
  if (!k) return false;
  const [a, b] = periodRangeOf(period, now);
  return k >= a && k <= b;
};

/* ── 찾기 ────────────────────────────────────────────────── */
const norm = (s) => String(s || "").trim().toLowerCase();
/** 찾는 글자가 **주문번호 꼴**인가 — 공백 없는 영문 · 숫자 · 하이픈뿐이고 숫자가 3자 이상(브리프 6절). 'B2B-0045' · '0045' · 'b2b-26129'. */
export function isOrderNoQuery(q) {
  const s = String(q || "").trim();
  return /^[A-Za-z0-9-]+$/.test(s) && (s.match(/\d/g) || []).length >= 3;
}
/** 찾는 글자가 주문번호 · 받는 분 · 배송지 가운데 하나에 들어 있는가(대소문자 · 앞뒤 공백 무시). 빈 글자면 참. */
export function matchesQuery(o, q) {
  const s = norm(q);
  if (!s) return true;
  return [o.orderNo, o.recipientName, o.address].some((v) => norm(v).includes(s));
}
/** 주문번호로 찾혀 **기간 밖이어도** 넣는 주문인가 — 찾는 글자가 주문번호 꼴이고 그 주문번호의 일부일 때. */
export const pinnedByOrderNo = (o, q) => isOrderNoQuery(q) && norm(o.orderNo).includes(norm(q));

/**
 * 화면에 보일 주문 — 기간(배송요청일) · 상태 · 찾는 글자. 정렬은 하지 않는다(화면이 관리자 목록과 같은 `byToneRank` 로 한다).
 * 주문번호로 찾으면(`pinnedByOrderNo`) 기간을 보지 않는다 — 상태 버튼은 그대로 적용된다. 이름 · 주소로 찾을 때는 기간을 따른다.
 * @param {object[]} orders 로그인한 거래처의 B2B 주문 레코드
 * @param {{ status?: string, period?: string, q?: string }} f  status 'all' | PORTAL_STATUSES
 */
export function filterPortalOrders(orders, { status = "all", period = DEFAULT_PERIOD, q = "" } = {}, now = new Date()) {
  return (orders || []).filter((o) => {
    if (status !== "all" && o.status !== status) return false;
    if (!inPeriod(o, period, now) && !pinnedByOrderNo(o, q)) return false;
    return matchesQuery(o, q);
  });
}
/** 상태 버튼의 건수 — **기간만** 따른다(찾는 글자 · 고른 상태와 무관 · 시안 find · cancel). `{ all, 접수대기, 주문접수, 배송완료, 취소 }` */
export function statusCountsOf(orders, period = DEFAULT_PERIOD, now = new Date()) {
  const out = { all: 0 };
  PORTAL_STATUSES.forEach((s) => { out[s] = 0; });
  (orders || []).forEach((o) => {
    if (!inPeriod(o, period, now)) return;
    out.all += 1;
    if (o.status in out) out[o.status] += 1;
  });
  return out;
}
/** 찾는 조건이 모두 기본값인가(상태 전체 · 기간 이번 달 · 찾는 글자 없음) — 0건 카드의 '찾는 조건 지우기' 를 감춘다. */
export const isDefaultFilter = ({ status = "all", period = DEFAULT_PERIOD, q = "" } = {}) =>
  status === "all" && period === DEFAULT_PERIOD && !String(q || "").trim();

/* ── 칸 값 ───────────────────────────────────────────────── */
/**
 * 주문 담당자(거래처 쪽 사람) — 목록과 상세가 같은 함수.
 * `requesterId` 로 지금 담당자 저장공간에서 찾으면 '이름 · 직위'(포털 4단계 드롭다운과 같은 꼴) → 못 찾으면 `requesterName` →
 * 없으면 `ordererName`(시드 · 관리자 등록 주문 — 부서 이름만 든 값도 그대로) → 없으면 '-'.
 * @param {object} o 주문 레코드
 * @param {{ id: string, name: string, role?: string }[]} contacts 그 거래처의 지금 담당자
 */
export function requesterLabelOf(o, contacts = []) {
  const id = o && o.requesterId;
  const c = id ? (contacts || []).find((x) => x && x.id === id) : null;
  if (c && String(c.name || "").trim()) {
    const role = String(c.role || "").trim();
    return role ? `${c.name.trim()} · ${role}` : c.name.trim();
  }
  const name = String((o && (o.requesterName || o.ordererName)) || "").trim();
  return name || "-";
}
/** 배송요청일시 화면 글 '12월 3일 15:00'(해가 다르면 연도 · 모양이 틀리면 ""). */
export function whenTextOf(o, now = new Date()) {
  const d = parseAt(normAt(o && o.deliverAt));
  return d ? fmtKoShortTimeY(d, now) : "";
}
/**
 * 취소 줄의 주문금액 칸 — 윗줄 원래 금액(지운 선) · 아랫줄 '수수료 N원'(0원이면 '수수료 0원') · 화면낭독기용 한 줄.
 * 취소가 아닌 주문은 null.
 */
export function cancelAmountOf(o) {
  if (!o || o.status !== "취소") return null;
  const amount = Number(o.amount) || 0;
  const fee = Number(o.cancelFee) || 0;
  return {
    amount, fee,
    amountText: won(amount),
    feeText: `수수료 ${won(fee)}`,
    srText: `원래 주문금액 ${won(amount)}, 청구되지 않음. 취소 수수료 ${won(fee)}`,
  };
}
/** 상세 창 '주문금액' 줄 — 취소 주문은 꼬리 '(청구되지 않음)'. */
export const amountTextOf = (o) => `${won(o && o.amount)}${o && o.status === "취소" ? "(청구되지 않음)" : ""}`;

/* ── 처리 이력 (상세 창) ─────────────────────────────────── */
/** 거래처가 보는 칸 — 관리자 저장이 이력 줄에 남기는 바뀐 칸 목록 `keys` 가운데 이것만 센다(처리 메모 · 사진 · 인수자는 빠진다).
 *  값 = 상세 창 줄 이름(받는 분 이름 · 번호는 한 줄). */
export const CLIENT_FIELDS = {
  product: "상품",
  amount: "주문금액",
  address: "배송지",
  recipientName: "받는 분",
  recipientPhone: "받는 분",
  deliverAt: "배송요청일시",
  ribbonPhrase: "리본 문구",
  ribbonSender: "보내는 분",
  ordererName: "주문 담당자",
  request: "요청사항",
};
const isEditLine = (h) => !!h && h.type === "edit" && /^주문 정보 수정/.test(String(h.label || ""));
/** 주문 담당자 줄이 지금 `ordererName` 을 보여 주는가 — `requesterLabelOf` 가 담당자 · `requesterName` 을 찾지 못해 내려갈 때만
 *  (포털 접수 주문은 requesterId 의 담당자 이름이 보여, 관리자가 '주문 요청자' 칸만 고쳐도 보이는 값이 그대로였다 — 그 수정은 세지 않는다). */
function showsOrdererName(o, contacts) {
  const id = o && o.requesterId;
  const c = id ? (contacts || []).find((x) => x && x.id === id) : null;
  if (c && String(c.name || "").trim()) return false;
  return !(o && o.requesterName);
}
/** 줄의 거래처가 보는 칸 키(없는 옛 줄은 null). 주문 담당자(`ordererName`)는 그 줄이 실제로 그 값을 보여 줄 때만. */
const visibleKeysOf = (h, o, contacts) => (Array.isArray(h.keys)
  ? h.keys.filter((k) => k in CLIENT_FIELDS && (k !== "ordererName" || showsOrdererName(o, contacts)))
  : null);
/** 건수 = 꼬리표가 붙는 줄 수(받는 분 이름 · 번호는 한 줄 — 예전엔 키 수라 '2건' 인데 꼬리표는 한 줄이었다). */
const fieldCountOf = (keys) => new Set(keys.map((k) => CLIENT_FIELDS[k])).size;
const DELIVERED_LABELS = ["배송완료로 변경", "배송완료 · 알림톡 발송"];
const isDeliveredLine = (h) => !!h && (h.type === "delivered" || h.type === "status") && DELIVERED_LABELS.includes(String(h.label || ""));

/**
 * 거래처에게 보일 처리 이력 — 다섯 가지 줄만(브리프 6절 · 시안 L02-d-*):
 *   '주문 접수'(꼬리 ' · 포털' · ' · {회사명}' 을 뗀다) · '주문접수로 변경' · '주문 정보 수정 N건'(N = 거래처가 보는 칸 수 · `keys` 가 없는
 *   옛 줄은 '주문 정보 수정' · 0이면 줄째 뺀다) · '배송완료로 변경'(옛 글 '배송완료 · 알림톡 발송' 도) · '주문취소 · {사유}'(수수료 꼬리를 뗀다).
 * 직원 이름이 든 줄(담당자 지정) · 알림 줄 · 지역 규칙 줄 · 정산 내부 줄(금액 변경 기록 · 배송일시 옮김 · 정산에 넣지 않음)은 뺀다.
 * N 은 그 줄에서 꼬리표가 붙는 줄 수다(`editedOf` 와 같은 계산 — 주문 담당자는 그 줄이 `ordererName` 을 보여 줄 때만 센다).
 * @param {{ id: string, name: string, role?: string }[]} contacts 그 거래처의 지금 담당자(`requesterLabelOf` 와 같은 재료)
 * @returns {{ kind: 'created'|'status'|'edit'|'delivered'|'cancel', label: string, at: string }[]} 시간순(저장 차례 그대로)
 */
export function clientHistoryOf(o, contacts = []) {
  const out = [];
  ((o && o.history) || []).forEach((h) => {
    if (!h) return;
    const label = String(h.label || "");
    const at = normAt(h.at);
    if (h.type === "created") out.push({ kind: "created", label: "주문 접수", at });
    else if (isDeliveredLine(h)) out.push({ kind: "delivered", label: "배송완료로 변경", at });
    else if (h.type === "status" && label === "주문접수로 변경") out.push({ kind: "status", label, at });
    else if (isEditLine(h)) {
      const keys = visibleKeysOf(h, o, contacts);
      if (keys === null) out.push({ kind: "edit", label: "주문 정보 수정", at });
      else if (keys.length) out.push({ kind: "edit", label: `주문 정보 수정 ${fieldCountOf(keys)}건`, at });
    } else if (h.type === "cancel") {
      const rest = label.replace(/^주문취소/, "").replace(/ · 수수료 [\d,]+원$/, "").replace(/^ · /, "").trim();
      out.push({ kind: "cancel", label: rest ? `주문취소 · ${rest}` : "주문취소", at });
    }
  });
  return out;
}
/** 이력 상자의 시각 꼴 'MM.DD HH:mm'(관리자 처리 이력과 같은 꼴 · 모양이 틀리면 ""). */
export function histTimeText(at) {
  const m = /^\d{4}-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(normAt(at));
  return m ? `${m[1]}.${m[2]} ${m[3]}:${m[4]}` : "";
}

/**
 * 접수 뒤 수정 판정 — 관리자 저장이 남긴 '주문 정보 수정' 줄에서.
 * @param {{ id: string, name: string, role?: string }[]} contacts 그 거래처의 지금 담당자(`requesterLabelOf` 와 같은 재료 — 주문 담당자 줄이
 *   `ordererName` 을 보여 줄 때만 그 칸의 수정을 센다 · `clientHistoryOf` 와 같은 계산)
 * @returns {null | { count: number|null, keys: string[], fields: string[], lastAt: string, text: string }}
 *   count = 꼬리표가 붙는 줄 수(= fields 길이 · 받는 분 이름 · 번호는 한 줄) · `keys` 가 없는 옛 줄이 하나라도 있으면 null(건수를 말하지 않는다).
 *   keys = 꼬리표를 달 칸 키(옛 줄만 있으면 빈 배열) · fields = 그 칸의 줄 이름(겹치면 한 번).
 *   lastAt = 가장 최근 수정 시각 'YYYY-MM-DD HH:mm' · text = 안내 상자 문장.
 *   거래처가 보는 칸이 하나도 바뀌지 않았으면(처리 메모 · 사진 · 인수자만 바뀐 저장) null.
 */
export function editedOf(o, now = new Date(), contacts = []) {
  const keys = new Set();
  let legacy = false, lastAt = "";
  ((o && o.history) || []).forEach((h) => {
    if (!isEditLine(h)) return;
    const vk = visibleKeysOf(h, o, contacts);
    if (vk === null) legacy = true;
    else if (!vk.length) return;
    else vk.forEach((k) => keys.add(k));
    const at = normAt(h.at);
    if (at > lastAt) lastAt = at;
  });
  if (!legacy && !keys.size) return null;
  const d = parseAt(lastAt);
  const when = d ? `(${fmtKoShortTimeY(d, now)})` : "";
  const list = [...keys];
  const fields = [...new Set(list.map((k) => CLIENT_FIELDS[k]))];
  const count = legacy ? null : fields.length;
  const text = count == null
    ? `접수 뒤 주문 정보가 수정되었습니다${when}. 위 내용이 지금 값입니다.`
    : `접수 뒤 주문 정보가 ${count}건 수정되었습니다${when}. 위 내용이 지금 값입니다.`;
  return { count, keys: list, fields, lastAt, text };
}

/** 배송완료 시각 — 처리 이력의 **첫** 배송완료 줄 'YYYY-MM-DD HH:mm'(없으면 ""). 레코드에 배송완료 시각 칸이 없다(명세 5.3 delivered_at 이 서버 정본). */
export function deliveredAtOf(o) {
  const h = ((o && o.history) || []).find(isDeliveredLine);
  return h ? normAt(h.at) : "";
}

/* ── 청구 글 (상세 창 취소 상자) ─────────────────────────── */
/** 취소 주문이 정산에서 갖는 두 달 — 배송일의 달(명세서에 들었을지 모르는 달) · 취소한 달(수수료가 붙는 달). */
export function cancelMonthsOf(o) {
  return { deliverYm: deliverDayOf(o).slice(0, 7), cancelYm: canceledAtOf(o).slice(0, 7), canceledAt: canceledAtOf(o) };
}
/**
 * 취소 상자의 '청구' 줄.
 *   · 수수료 > 0 이고 취소 시각이 있으면 '{YYYY}년 {M}월 정산에 포함'(취소한 달 — 약관 제26조 ② · billing-entries 와 같은 규칙)
 *   · 그 밖은 '청구 없음'
 *   · 둘째 줄 '{M}월 명세서가 발행된 뒤 {M월 D일}에 취소한 주문입니다.' 는 수수료가 붙고 · **그 주문이 배송완료였고**(`deliveredAtOf` —
 *     배송 전 주문은 그 명세서에 든 적이 없다 · D2 배송완료 주문만 정산) · 배송일의 달 < 취소한 달 · 그 달의 명세서가
 *     실제로 있고(정산 상태가 발행 전 SCHEDULED · 거래 없음 NONE 이 아님) · 그 발행 시각 ≤ 취소 시각일 때만.
 * @param {object} o 주문
 * @param {null | { status: string, issueAt: Date }} deliverMonth 배송일의 달 정산 상태(호출부가 util/settlement `settlementOf` 로 넘긴다)
 * @returns {{ text: string, note: string, ym: string }}
 */
export function cancelBillingOf(o, deliverMonth = null, now = new Date()) {
  const fee = Number(o && o.cancelFee) || 0;
  const { deliverYm, cancelYm, canceledAt } = cancelMonthsOf(o);
  if (!(fee > 0) || !cancelYm) return { text: "청구 없음", note: "", ym: "" };
  const [cy, cm] = cancelYm.split("-").map(Number);
  const text = `${cy}년 ${cm}월 정산에 포함`;
  let note = "";
  const ms = deliverMonth;
  const cAt = parseAt(canceledAt);
  /* 배송완료였던 주문만 — 배송 전 취소에 '명세서가 발행된 뒤' 를 붙이면 그 명세서에 들었던 것처럼 읽혔다. */
  if (deliveredAtOf(o) && deliverYm && deliverYm < cancelYm && ms && ms.status !== "SCHEDULED" && ms.status !== "NONE"
    && ms.issueAt instanceof Date && cAt && ms.issueAt.getTime() <= cAt.getTime()) {
    note = `${Number(deliverYm.slice(5, 7))}월 명세서가 발행된 뒤 ${fmtKoShortY(cAt, now)}에 취소한 주문입니다.`;
  }
  return { text, note, ym: cancelYm };
}
