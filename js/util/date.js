/* ============================================================
   util/date.js — date helpers for RealTimeOrders (pure)
   ============================================================ */

/** Quick-filter label → [start, end] Date range. */
export function getDateRange(filter) {
  const today = new Date();
  const start = new Date(today);
  const end = new Date(today);

  switch (filter) {
    case "오늘":
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      break;
    case "어제":
      start.setDate(start.getDate() - 1); start.setHours(0, 0, 0, 0);
      end.setDate(end.getDate() - 1); end.setHours(23, 59, 59, 999);
      break;
    case "내일":
      start.setDate(start.getDate() + 1); start.setHours(0, 0, 0, 0);
      end.setDate(end.getDate() + 1); end.setHours(23, 59, 59, 999);
      break;
    case "이번 달":
      start.setDate(1); start.setHours(0, 0, 0, 0);
      end.setMonth(end.getMonth() + 1, 0); end.setHours(23, 59, 59, 999);
      break;
    case "지난 달":
      start.setMonth(start.getMonth() - 1, 1); start.setHours(0, 0, 0, 0);
      end.setDate(0); end.setHours(23, 59, 59, 999);
      break;
    default:
      start.setDate(1); start.setHours(0, 0, 0, 0);
      end.setMonth(end.getMonth() + 1, 0); end.setHours(23, 59, 59, 999);
  }
  return [start, end];
}

/** "2026/04/08 14:30" → Date */
export function parseOrderDate(str) {
  const [datePart, timePart] = str.split(" ");
  const [y, m, d] = datePart.split("/").map(Number);
  const [hh, mm] = (timePart ?? "00:00").split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

/** Date → "YYYY-MM-DD" */
export function formatDateLabel(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ── 목데이터 날짜 생성기 ────────────────────────────────────
   목데이터의 날짜를 절대값으로 박아두면 시간이 흐르면서 기본 필터('이번 달')에
   걸리는 행이 하나도 없어져 표가 영구히 빈 화면이 된다. 기준 시각(base)을 주고
   상대 생성한다 — base 는 admin-mock 의 DATA_NOW 를 쓸 것(화면 간 '오늘'이
   어긋나면 같은 주문이 서로 다른 날로 보인다).

   ⚠ getDateRange 는 호출 시점의 new Date() 를 쓴다 — 탭을 자정 너머로 열어두면
     '오늘' 필터와 데이터가 하루 어긋날 수 있다(새로고침하면 다시 맞는다). */
export function mockDates(base) {
  const pad2 = (n) => String(n).padStart(2, "0");
  /** 오늘 기준 n일 이동 */
  const dayOff = (n) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
  return {
    /** Date + "HH:mm" → "YYYY/MM/DD HH:mm" — parseOrderDate 와 같은 포맷. */
    at: (d, time) => `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${time}`,
    dayOff,
    /** n일 전 — 달 경계는 넘어가게 둔다. 1일로 클램프하면 월초에 과거 건이
     *  전부 '오늘/어제'로 쏠려 부자연스럽다. '이번 달'은 오늘·내일 건이 채운다. */
    daysAgo: (n) => dayOff(-n),
    /** 지난 달 n일 — 말일 길이(28~31)와 무관하도록 28 이하만 쓸 것. */
    lastMonth: (day) => new Date(base.getFullYear(), base.getMonth() - 1, day),
    /** 이번 달 n일 — 오늘보다 뒤일 수도 있다(월초에 보면 미래). 28 이하만 쓸 것. */
    thisMonth: (day) => new Date(base.getFullYear(), base.getMonth(), day),
  };
}

/* ── 배송 가능 시간 규정 ────────────────────────────────────
   09:00 ~ 18:30. 주문 4단계(order.js)와 관리자 주문 모달의 배송일시 피커가
   같은 규칙을 써야 한다 — 한쪽만 고치면 포털에서 받은 시각을 관리자가 못 고른다. */
export const BIZ = { openH: 9, closeH: 18, closeM: 30 };
const p2 = (n) => String(n).padStart(2, "0");
export const hourOptions = () =>
  Array.from({ length: BIZ.closeH - BIZ.openH + 1 }, (_, i) => p2(BIZ.openH + i));
/** 마감 시각(18시)에는 30분까지만 — 18:40 은 영업시간 밖이다. */
export const minOptions = (hour) =>
  (+hour === BIZ.closeH ? ["00", "10", "20", "30"] : ["00", "10", "20", "30", "40", "50"]);
/** 시를 바꿔 분이 범위를 벗어나면 마지막 유효값으로 당긴다(18시 + 50분 → 30분). */
export const clampMin = (hour, min) => {
  const opts = minOptions(hour);
  return opts.includes(min) ? min : opts[opts.length - 1];
};

/* ── 즉시배송 슬롯(2026-12-03 시안 O-3 · 포털 order.js 에서 옮겼다) ─────────
   포털 주문 2단계와 관리자 등록 창(B2B · B2C)의 '즉시배송' 버튼이 **같은 규칙**을 쓴다 — 한 곳에서 판정한다.
   모두 지금 시각을 인자로 받는 순수 함수다(시험 tools/test-deliver-slot.mjs).
   시간대: beforeOpen 00:00~09:00 · biz 09:00~18:30(18:30:00 정각까지 biz) · afterClose 18:30 뒤.
   목표: 영업시간 접수는 접수 + IMM_HOURS 시간(30분 단위 반올림 · 마감 18:30 을 넘으면 18:30),
         영업 전 접수는 오늘 IMM_NEXT, 마감 뒤 접수는 다음 날 IMM_NEXT. 문장에 숫자를 손으로 적지 말 것. */
export const IMM_HOURS = 4;
export const IMM_NEXT = { h: 12, m: 30 };
/** 지금 시각의 시간대 — "beforeOpen" | "biz" | "afterClose". */
export const immPhase = (now) => {
  const t = now.getHours() * 60 + now.getMinutes();
  if (t < BIZ.openH * 60) return "beforeOpen";
  if (t <= BIZ.closeH * 60 + BIZ.closeM) return "biz";
  return "afterClose";
};
/** 영업시간 접수의 목표 시각(Date): now + IMM_HOURS 시간 → 분 30분 단위 반올림 → 18:30 을 넘으면 18:30. */
export const immBizSlot = (now) => {
  const d = new Date(now.getTime() + IMM_HOURS * 36e5);
  d.setMinutes(Math.round(d.getMinutes() / 30) * 30, 0, 0); // 60분이면 자동으로 다음 시로 넘어감
  const closeT = BIZ.closeH * 60 + BIZ.closeM;
  if (d.getHours() * 60 + d.getMinutes() > closeT) { d.setHours(BIZ.closeH); d.setMinutes(BIZ.closeM); }
  return d;
};
/** 버튼이 채울 값 → { phase, date: "YYYY-MM-DD", time: "HH:mm", value: "YYYY-MM-DDTHH:mm" }. */
export const immSlot = (now) => {
  const phase = immPhase(now);
  let d;
  if (phase === "biz") d = immBizSlot(now);
  else {
    d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (phase === "afterClose" ? 1 : 0), IMM_NEXT.h, IMM_NEXT.m);
  }
  const date = formatDateLabel(d);
  const time = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  return { phase, date, time, value: `${date}T${time}` };
};
/* ── 배송일시 값의 세 갈래(2026-12-03 시안 O-3 · '시각 미입력') ─────────
   저장되는 값은 늘 "YYYY-MM-DDTHH:mm" 이다. 날짜만 있는 "YYYY-MM-DD"(T 없음)는 **등록 창 작업본에서만** 산다
   (문자 자동작성이 시각을 못 읽었거나 피커에서 날짜만 골랐을 때) — 필수 판정 DELIVER_AT_OK(order-fields.js)가 걸러 저장되지 않는다. */
export const DELIVER_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** "full"(날짜 + 시각) | "date"(날짜만) | "empty"(빈 값 · 읽을 수 없는 값). */
export const deliverAtState = (v) => {
  const s = String(v || "");
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return "full";
  if (DELIVER_DATE_ONLY.test(s)) return "date";
  return "empty";
};
/** 날짜만 있는 값의 표시 낱말 — 피커 트리거의 꼬리표 · 등록 창 글이 함께 쓴다. */
export const NO_TIME_WORD = "시각 미입력";
/** 피커가 날짜만 있을 때 '완료' 를 잠그며 말하는 글(시안 O03-picker). */
export const NEED_TIME_TEXT = "시와 분을 선택하면 완료할 수 있습니다.";

/** 버튼 이름 — 마감 뒤만 '익일 빠른배송'. 인자는 시간대 낱말이나 Date. */
export const immLabel = (phaseOrNow) =>
  ((phaseOrNow instanceof Date ? immPhase(phaseOrNow) : phaseOrNow) === "afterClose" ? "익일 빠른배송" : "즉시배송");

/* ── 주문 목록 행 색 톤 ──────────────────────────────────────
   세 주문 화면(#/admin/b2c · #/admin/orders · #/app/orders)이 **한 함수**를 쓴다.
   화면마다 따로 계산하면 같은 주문이 화면마다 다른 색으로 보인다.

   ⚠️ 레코드에 배송모드 필드가 없다. 주문 퍼널의 '즉시배송/날짜지정'(order.js
      state.deliv)은 피커를 자동으로 채워 줄 뿐인 **화면용 임시값**이라 제출
      시점엔 둘이 구별되지 않는다 → 당일/예약은 **배송요청일과 오늘을 비교해
      파생**한다. 서버 전환 때 모드를 필드로 둘지는 열린 질문(→ backend-spec 10장).

   ⚠️ 달력일 비교는 **문자열로** 한다. Date 로 만들어 비교하면 자정 경계·타임존에서
      하루가 밀린다. 세 포맷(대시/슬래시/T)이 앞 10자리는 모두 YYYY?MM?DD 라
      구분자만 통일하면 사전순 비교가 곧 날짜 비교다. */

/** 세 포맷 어느 것이든 → "YYYY-MM-DD" (빈 값이면 ""). */
export const dayKey = (s) => String(s || "").replace(/\//g, "-").replace("T", " ").slice(0, 10);

/** 오늘의 dayKey. getDateRange 와 같이 **호출 시점** new Date() 를 쓴다 —
    목데이터의 DATA_NOW 는 모듈 로드 시각에 고정이라, 탭을 자정 너머로 열어두면
    하루 어긋난다(새로고침하면 맞는다). 이미 있는 성질이라 여기만 다르게 가지 않는다. */
export const todayKey = () => formatDateLabel(new Date());

/** 주문 목록 행에 붙일 톤 클래스.
      취소            → ordrow--void   (연회색)
      배송완료        → ""             (흰색 = 기본)
      접수대기        → ordrow--wait   (연노랑, 배송일 무관)
      주문접수 + 당일 → ordrow--today  (연핑크) — 배송일이 오늘이거나 **이미 지난** 건.
                        지연은 가장 급한 건이라 '지금 처리할 것' 덩어리에 넣는다.
      주문접수 + 예약 → ordrow--booked (연파랑)
    배송일을 못 읽으면 색을 칠하지 않는다(틀린 색보다 무색이 낫다). */
export function orderRowTone(status, deliverAt) {
  if (status === "취소") return "ordrow--void";
  if (status === "배송완료") return "";
  if (status === "접수대기") return "ordrow--wait";
  if (status !== "주문접수") return "";
  const d = dayKey(deliverAt);
  if (!d) return "";
  return d <= todayKey() ? "ordrow--today" : "ordrow--booked";
}

/* 목록 정렬 우선순위 = **행 색 순서**다(노랑 → 핑크 → 파랑 → 흰색 → 회색).
   색과 순서가 따로 놀면 "노란 줄이 위"라는 눈의 기대가 깨지므로,
   랭크를 따로 적지 않고 orderRowTone() 의 결과에서 그대로 끌어온다. */
const TONE_ORDER = ["ordrow--wait", "ordrow--today", "ordrow--booked", "", "ordrow--void"];

/** 주문 하나의 정렬 순위(작을수록 위). 같은 순위끼리는 **원래 순서를 유지**한다
    (Array.sort 는 안정 정렬 — 기존 최신순 배열이 색 안에서 그대로 살아 있다). */
export const orderToneRank = (status, deliverAt) => {
  const i = TONE_ORDER.indexOf(orderRowTone(status, deliverAt));
  return i < 0 ? TONE_ORDER.indexOf("") : i;
};

/** filtered() 결과에 바로 꽂는 비교자. `rows.sort(byToneRank((o) => o.deliverAt))` */
export const byToneRank = (dateOf) => (a, b) =>
  orderToneRank(a.status, dateOf(a)) - orderToneRank(b.status, dateOf(b));
