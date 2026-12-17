/* ============================================================
   test-settlement-rules.mjs — 정산 규칙 회귀 테스트
   실행:  node tools/test-settlement-rules.mjs   (의존성 없음 · 실패하면 exit 1)

   발행일·동의 마감·자동 동의·작성일자·정산기한은 청구와 세무의 근거다. 규칙을 고치면
   이 파일을 먼저 돌릴 것. 시계(now)는 전부 못박혀 있다 — 규칙 모듈이 `new Date()` 를
   스스로 부르지 않기 때문에 가능하다.
   ============================================================ */
import {
  invoiceDayOf, invoiceDayFor, invoiceDayEffectiveFrom, deadlineDayOf, splitPeriod, periodOf,
  periodLabel, shiftPeriod, periodEnd, issueDate, agreeDeadline, dueDate, docDate,
  fmtAt, parseAt, fmtKo, fmtDot, fmtMd, fmtMdHm, agreementState,
  INVOICE_DAYS, MIN_CONSENT_DAYS, consentWindowHours, invoiceDayRangeLabel, DEADLINE_HOUR,
  editLockAt, overdueAt, isEditLocked, isPastOverdue, LOCK_REASON, HOLD_LABEL, HOLD_CODES,
  editLockDayOf, noticeState,
} from "../js/data/settlement-rules.js";
import * as RULES from "../js/data/settlement-rules.js";
import { TERMS_DOC, TERMS_VERSION, TERMS_SUMMARY, TERMS_PAST, TERMS_NOTE, SETTLEMENT_ARTICLE_TITLE } from "../js/data/terms.js";
import { PRIVACY_POLICY_DOC, PRIVACY_LABELS } from "../js/data/privacy-policy.js";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PRIVACY, PRIVACY_VERSION } from "../js/data/privacy.js";

let pass = 0, fail = 0;
const bad = [];
const eq = (name, got, want) => {
  const g = got instanceof Date ? fmtAt(got) : got;
  const w = want instanceof Date ? fmtAt(want) : want;
  if (g === w) pass++; else { fail++; bad.push(`${name}: want ${JSON.stringify(w)} got ${JSON.stringify(g)}`); }
};
const throws = (name, fn) => { try { fn(); fail++; bad.push(`${name}: expected throw`); } catch { pass++; } };
const D = (y, m1, d, h = 0, mi = 0, ms = 0) => new Date(y, m1 - 1, d, h, mi, 0, ms);
const fmtYmdSafe = (d) => (d ? fmtAt(d).slice(0, 10) : null);

/* ── 발급일 정규화 ── */
eq("invoiceDayOf 15", invoiceDayOf({ invoiceDay: "15" }), 15);
eq("invoiceDayOf 0 → 1", invoiceDayOf({ invoiceDay: "0" }), 1);
eq("invoiceDayOf 29 → 1", invoiceDayOf({ invoiceDay: "29" }), 1);
eq("invoiceDayOf empty → 1", invoiceDayOf({ invoiceDay: "" }), 1);
eq("invoiceDayOf undefined → 1", invoiceDayOf(undefined), 1);
eq("deadlineDayOf 1", deadlineDayOf(1), 10);
eq("deadlineDayOf 10", deadlineDayOf(10), 10);
eq("deadlineDayOf 11", deadlineDayOf(11), 28);
eq("deadlineDayOf 28", deadlineDayOf(28), 28);

/* ── 고를 수 있는 발급일 (2026-09-25 결정 — 동의 기간 3일 이상) ──
   10·28일은 발급 10:00 과 마감 13:00 이 같은 날이라 3시간뿐이었다. 선택지만 좁히고 계산은 1~28 을 그대로 받는다. */
eq("동의 기간 1일 = 219h", consentWindowHours(1), 219);
eq("동의 기간 7일 = 75h", consentWindowHours(7), 75);
eq("동의 기간 8일 = 51h", consentWindowHours(8), 51);
eq("동의 기간 10일 = 3h", consentWindowHours(10), 3);
eq("동의 기간 11일 = 411h", consentWindowHours(11), 411);
eq("동의 기간 25일 = 75h", consentWindowHours(25), 75);
eq("동의 기간 28일 = 3h", consentWindowHours(28), 3);
eq("선택지 = 1~7 · 11~25", INVOICE_DAYS.join(","), "1,2,3,4,5,6,7,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25");
eq("선택지는 문자열(드롭다운 엄격 비교)", INVOICE_DAYS.every((d) => typeof d === "string"), true);
eq("선택지 전부 하한 이상", INVOICE_DAYS.every((d) => consentWindowHours(d) >= MIN_CONSENT_DAYS * 24), true);
eq("선택지 범위 문구", invoiceDayRangeLabel(), "1~7일·11~25일");
eq("제한 전 값(9일)도 계산은 그대로", invoiceDayOf({ invoiceDay: "9" }), 9);
eq("제한 전 값(28일)의 마감", deadlineDayOf(invoiceDayOf({ invoiceDay: "28" })), 28);

/* ── 기간 ── */
eq("splitPeriod", JSON.stringify(splitPeriod("2026-08")), JSON.stringify({ y: 2026, m1: 8 }));
throws("splitPeriod 2026-8 throws", () => splitPeriod("2026-8"));
throws("splitPeriod label throws", () => splitPeriod("2026년 08월"));
eq("periodOf", periodOf(D(2026, 9, 17)), "2026-09");
eq("periodLabel", periodLabel("2026-08"), "2026년 08월");
eq("shiftPeriod -1 across year", shiftPeriod("2026-01", -1), "2025-12");
eq("shiftPeriod +5", shiftPeriod("2026-08", 5), "2027-01");
eq("periodEnd 2026-08", fmtAt(periodEnd("2026-08")), "2026-08-31 00:00");
eq("periodEnd 2026-02 (평년)", fmtAt(periodEnd("2026-02")), "2026-02-28 00:00");
eq("periodEnd 2028-02 (윤년)", fmtAt(periodEnd("2028-02")), "2028-02-29 00:00");

/* ── 발행·마감·작성일자 (귀속 2026-08) ── */
eq("issue day1", issueDate("2026-08", 1), D(2026, 9, 1, 10));
eq("issue day10", issueDate("2026-08", 10), D(2026, 9, 10, 10));
eq("issue day11", issueDate("2026-08", 11), D(2026, 9, 11, 10));
eq("issue day15", issueDate("2026-08", 15), D(2026, 9, 15, 10));
eq("issue day28", issueDate("2026-08", 28), D(2026, 9, 28, 10));
eq("deadline day1", agreeDeadline("2026-08", 1), D(2026, 9, 10, 13));
eq("deadline day10", agreeDeadline("2026-08", 10), D(2026, 9, 10, 13));
eq("deadline day11", agreeDeadline("2026-08", 11), D(2026, 9, 28, 13));
eq("deadline day15", agreeDeadline("2026-08", 15), D(2026, 9, 28, 13));
eq("deadline day28", agreeDeadline("2026-08", 28), D(2026, 9, 28, 13));
eq("due 2026-08", fmtAt(dueDate("2026-08")), "2026-09-30 00:00");
eq("due 2026-12 → 2027-01-31", fmtAt(dueDate("2026-12")), "2027-01-31 00:00");
eq("issue 2026-12 day5 → 2027-01-05", issueDate("2026-12", 5), D(2027, 1, 5, 10));
eq("deadline 2026-12 day5 → 2027-01-10", agreeDeadline("2026-12", 5), D(2027, 1, 10, 13));
eq("docDate early (agreed 9/3)", docDate("2026-08", 1, "2026-09-03 09:12"), D(2026, 8, 31));
eq("docDate early (auto)", docDate("2026-08", 10, D(2026, 9, 10, 13)), D(2026, 8, 31));
eq("docDate early (not agreed yet → still 말일)", docDate("2026-08", 3, null), D(2026, 8, 31));
eq("docDate late (agreed 9/17 14:32)", docDate("2026-08", 15, "2026-09-17 14:32"), D(2026, 9, 17));
eq("docDate late (auto 9/28 13:00)", docDate("2026-08", 15, D(2026, 9, 28, 13)), D(2026, 9, 28));
eq("docDate late (not agreed) → null", docDate("2026-08", 15, null), null);

/* ── 불변식: 1~28 전부 deadline >= issue, 발급일이 곧 마감일이면 세 시간 창 ── */
for (let day = 1; day <= 28; day++) {
  const i = issueDate("2026-08", day), dl = agreeDeadline("2026-08", day);
  eq(`deadline >= issue (day ${day})`, dl.getTime() >= i.getTime(), true);
}
eq("day10: 3h manual window", agreeDeadline("2026-08", 10) - issueDate("2026-08", 10), 3 * 3600 * 1000);
eq("day28: 3h manual window", agreeDeadline("2026-08", 28) - issueDate("2026-08", 28), 3 * 3600 * 1000);

/* ── 포맷 왕복 ── */
eq("fmtAt<->parseAt", fmtAt(parseAt("2026-09-17 14:32")), "2026-09-17 14:32");
eq("parseAt bad → null", parseAt("2026/09/17 14:32"), null);
eq("fmtKo", fmtKo(D(2026, 9, 5)), "2026년 09월 05일");
eq("fmtDot", fmtDot(D(2026, 9, 5)), "2026. 09. 05");
eq("fmtMd", fmtMd(D(2026, 9, 5)), "09-05");
eq("fmtMdHm", fmtMdHm(D(2026, 10, 1, 10)), "10-01 10:00");

/* ── agreementState — 시계를 못박는다 ── */
const st = (invoiceDay, now, manualAt = null) => agreementState({ period: "2026-08", invoiceDay, manualAt, now });
const pick = (s) => ({ issued: s.issued, open: s.open, mode: s.mode, at: s.at && fmtAt(s.at), doc: s.docDate && fmtAt(s.docDate) });
const J = (o) => JSON.stringify(o);

// 발급일 1 (early) — 발행 9/1 10:00 · 마감 9/10 13:00
eq("early: issue-1ms", J(pick(st(1, D(2026, 9, 1, 9, 59, 999)))), J({ issued: false, open: false, mode: null, at: null, doc: "2026-08-31 00:00" }));
eq("early: at issue", J(pick(st(1, D(2026, 9, 1, 10)))), J({ issued: true, open: true, mode: null, at: null, doc: "2026-08-31 00:00" }));
eq("early: at deadline (정각은 열림)", J(pick(st(1, D(2026, 9, 10, 13)))), J({ issued: true, open: true, mode: null, at: null, doc: "2026-08-31 00:00" }));
eq("early: deadline+1ms → auto", J(pick(st(1, D(2026, 9, 10, 13, 0, 1)))), J({ issued: true, open: false, mode: "auto", at: "2026-09-10 13:00", doc: "2026-08-31 00:00" }));
eq("early: manual wins after deadline", J(pick(st(1, D(2026, 9, 17, 12), "2026-09-03 09:12"))), J({ issued: true, open: false, mode: "manual", at: "2026-09-03 09:12", doc: "2026-08-31 00:00" }));

// 발급일 15 (late) — 발행 9/15 10:00 · 마감 9/28 13:00 (온누리헬스 데모)
eq("late: 9/17 open", J(pick(st(15, D(2026, 9, 17, 12)))), J({ issued: true, open: true, mode: null, at: null, doc: null }));
eq("late: 9/14 not issued", J(pick(st(15, D(2026, 9, 14, 12)))), J({ issued: false, open: false, mode: null, at: null, doc: null }));
eq("late: manual 9/17 → doc 9/17", J(pick(st(15, D(2026, 9, 17, 15), "2026-09-17 14:32"))), J({ issued: true, open: false, mode: "manual", at: "2026-09-17 14:32", doc: "2026-09-17 00:00" }));
eq("late: auto → doc 9/28", J(pick(st(15, D(2026, 9, 28, 13, 0, 1)))), J({ issued: true, open: false, mode: "auto", at: "2026-09-28 13:00", doc: "2026-09-28 00:00" }));
eq("late: manual record still wins after deadline", J(pick(st(15, D(2026, 10, 3), "2026-09-20 10:00"))), J({ issued: true, open: false, mode: "manual", at: "2026-09-20 10:00", doc: "2026-09-20 00:00" }));

// 발급일 10·28 — 발행일 = 마감일
eq("day10: 10:00~13:00 open", J(pick(st(10, D(2026, 9, 10, 11)))), J({ issued: true, open: true, mode: null, at: null, doc: "2026-08-31 00:00" }));
eq("day28: 09:59 not issued", st(28, D(2026, 9, 28, 9, 59)).issued, false);
eq("day28: 13:01 auto", st(28, D(2026, 9, 28, 13, 1)).mode, "auto");
eq("group early", st(10, D(2026, 9, 17)).group, "early");
eq("group late", st(11, D(2026, 9, 17)).group, "late");
eq("dueDate on state", fmtAt(st(15, D(2026, 9, 17)).dueDate), "2026-09-30 00:00");
throws("agreementState without now throws", () => agreementState({ period: "2026-08", invoiceDay: 1 }));
throws("agreementState bad period throws", () => agreementState({ period: "2026-8", invoiceDay: 1, now: D(2026, 9, 17) }));


/* ── 발급일 변경은 **다음 달 발급분부터** (2026-09-17 사용자 결정) ──
   이력이 없으면 지금 값이 전 기간 값이고, 이력이 있으면 그 귀속월에 유효했던 값을 쓴다.
   이게 깨지면 관리자가 발급일을 바꾸는 순간 과거 6개월의 동의·작성일자가 소급해 바뀐다. */
eq("effectiveFrom = 변경한 달의 귀속분", invoiceDayEffectiveFrom(D(2026, 9, 17, 15)), "2026-09");
const noLog = { invoiceDay: "15" };
eq("이력 없음 → 전 기간 현재값", invoiceDayFor(noLog, "2026-03"), 15);
eq("이력 없음 → 미래도 현재값", invoiceDayFor(noLog, "2027-01"), 15);
eq("client 없음 → 1", invoiceDayFor(undefined, "2026-08"), 1);
// 2026-09 에 15일 → 1일 로 변경: 귀속 2026-09 부터 1일, 그 이전은 15일
const changed = { invoiceDay: "1", invoiceDayLog: [{ from: "2026-09", day: "1", prev: "15", at: "2026-09-17 15:30" }] };
eq("변경 전 귀속월은 옛 값", invoiceDayFor(changed, "2026-08"), 15);
eq("변경 전 먼 과거도 옛 값", invoiceDayFor(changed, "2026-01"), 15);
eq("적용 시작 귀속월부터 새 값", invoiceDayFor(changed, "2026-09"), 1);
eq("이후 귀속월도 새 값", invoiceDayFor(changed, "2026-12"), 1);
// 두 번 바뀐 거래처: 2026-05 에 1→10, 2026-09 에 10→28
const twice = { invoiceDay: "28", invoiceDayLog: [
  { from: "2026-05", day: "10", prev: "1", at: "2026-05-02 09:00" },
  { from: "2026-09", day: "28", prev: "10", at: "2026-09-17 15:30" },
] };
eq("2구간 이력: 첫 변경 이전", invoiceDayFor(twice, "2026-04"), 1);
eq("2구간 이력: 중간 구간", invoiceDayFor(twice, "2026-08"), 10);
eq("2구간 이력: 마지막 구간", invoiceDayFor(twice, "2026-09"), 28);
eq("이력 순서가 뒤섞여도 같은 답", invoiceDayFor({ invoiceDay: "28", invoiceDayLog: [twice.invoiceDayLog[1], twice.invoiceDayLog[0]] }, "2026-08"), 10);
eq("이력값이 범위 밖이면 1로 클램프", invoiceDayFor({ invoiceDay: "5", invoiceDayLog: [{ from: "2026-09", day: "99", prev: "0" }] }, "2026-09"), 1);
eq("prev 가 범위 밖이면 1로 클램프", invoiceDayFor({ invoiceDay: "5", invoiceDayLog: [{ from: "2026-09", day: "5", prev: "" }] }, "2026-08"), 1);
throws("invoiceDayFor 도 기간 모양을 검증한다", () => invoiceDayFor(noLog, "2026-8"));

/* 소급 방지의 본론 — 발급일을 바꿔도 과거 달의 동의 상태·작성일자가 그대로여야 한다.
   (실측으로 잡은 세 사례: 수동 동의 작성일자가 09-17 → 08-31 로 밀림 / 자동 동의 시각이 07-10 → 07-28 로
    이동 / 자동 동의분이 '동의대기' 로 되돌아가 포털에 동의 버튼이 다시 뜸) */
const stFor = (client, ym, now, manual = null) =>
  agreementState({ period: ym, invoiceDay: invoiceDayFor(client, ym), manualAt: manual, now });
const before = { invoiceDay: "15" };
const after = { invoiceDay: "1", invoiceDayLog: [{ from: "2026-09", day: "1", prev: "15", at: "2026-09-17 15:30" }] };
const NOW2 = D(2026, 9, 17, 16);
eq("사례1 수동 동의 작성일자 불변", fmtAt(stFor(after, "2026-08", NOW2, "2026-09-17 14:32").docDate), fmtAt(stFor(before, "2026-08", NOW2, "2026-09-17 14:32").docDate));
eq("사례1 작성일자 = 동의한 날", fmtYmdSafe(stFor(after, "2026-08", NOW2, "2026-09-17 14:32").docDate), "2026-09-17");
const auto0 = { invoiceDay: "1" };
const auto1 = { invoiceDay: "15", invoiceDayLog: [{ from: "2026-09", day: "15", prev: "1", at: "2026-09-17 15:30" }] };
eq("사례2 자동 동의 시각 불변", fmtAt(stFor(auto1, "2026-06", NOW2).at), fmtAt(stFor(auto0, "2026-06", NOW2).at));
eq("사례3 자동 동의가 동의대기로 안 돌아간다", stFor(auto1, "2026-08", NOW2).mode, "auto");
eq("사례3 작성일자도 그대로", fmtYmdSafe(stFor(auto1, "2026-08", NOW2).docDate), "2026-08-31");
eq("변경 이후 귀속월은 새 발급일로", fmtAt(stFor(auto1, "2026-09", D(2026, 10, 20)).issueDate), "2026-10-15 10:00");

/* ── 약관 동의 전에는 자동 동의하지 않는다 (2026-09-29 법무 답 · 명세 3.4) ── */
const stT = (termsAt, now, manual = null) => agreementState({ period: "2026-08", invoiceDay: "1", manualAt: manual, termsAt, now });
const AFTER = D(2026, 9, 12); // 마감(2026-09-10 13:00) 이틀 뒤
eq("약관: termsAt 미지정(순수 규칙)이면 기존대로 자동", stT(undefined, AFTER).mode, "auto");
eq("약관: 마감 전에 동의했으면 자동", stT("2026-09-01 09:00", AFTER).mode, "auto");
eq("약관: 마감 정각에 동의했어도 자동", stT("2026-09-10 13:00", AFTER).mode, "auto");
eq("약관: 동의 기록 없음 → 자동 아님", stT(null, AFTER).mode, null);
eq("약관: 동의 기록 없음 → 수동 동의를 기다리며 열림", stT(null, AFTER).open, true);
eq("약관: 동의 기록 없음 → termsHold", stT(null, AFTER).termsHold, true);
eq("약관: 마감 뒤에 동의 → 그 달은 자동 아님", stT("2026-09-11 09:00", AFTER).mode, null);
eq("약관: 마감 전이면 termsHold 아님", stT(null, D(2026, 9, 5)).termsHold, false);
eq("약관: 수동 기록은 약관과 무관하게 이긴다", stT(null, AFTER, "2026-09-11 10:00").mode, "manual");
eq("약관: 자동 동의 작성일자는 그대로(1일 → 말일)", fmtYmdSafe(stT("2026-09-01 09:00", AFTER).docDate), "2026-08-31");

/* ── 수정 마감 · 기한 초과 (2026-10-15 결정 — 정정 체계 폐지 · 명세 3.4 · 6.6) ── */
eq("수정 마감: 9월분 1일 그룹 → 10-09 10:00", editLockAt("2026-09", "1"), D(2026, 10, 9, 10));
eq("수정 마감: 9월분 7일 그룹 → 10-09 10:00", editLockAt("2026-09", "7"), D(2026, 10, 9, 10));
eq("수정 마감: 9월분 15일 그룹 → 10-27 10:00", editLockAt("2026-09", "15"), D(2026, 10, 27, 10));
eq("수정 마감: 12월분 1일 그룹 → 다음 해 01-09 10:00", editLockAt("2026-12", "1"), D(2027, 1, 9, 10));
eq("수정 마감: 1월분 15일 그룹 → 02-27 10:00", editLockAt("2027-01", "15"), D(2027, 2, 27, 10));
/* 수정 마감의 날(포털 정산 절차 2번 카드 '수정 마감 N일 10:00') — editLockAt 과 같은 규칙이어야 한다 */
eq("수정 마감 날: 1일 그룹 → 9", editLockDayOf("1"), 9);
eq("수정 마감 날: 15일 그룹 → 27", editLockDayOf("15"), 27);
for (const d of INVOICE_DAYS) eq(`수정 마감 날 = editLockAt 의 날: ${d}일`, editLockDayOf(d), editLockAt("2026-09", d).getDate());
eq("수정 마감 정각 1ms 전은 열림", isEditLocked("2026-09", "1", D(2026, 10, 9, 9, 59, 999)), false);
eq("수정 마감 정각부터 잠김", isEditLocked("2026-09", "1", D(2026, 10, 9, 10)), true);
eq("기한 초과: 9월분 → 11-01 10:00", overdueAt("2026-09"), D(2026, 11, 1, 10));
eq("기한 초과: 8월분 → 10-01 10:00", overdueAt("2026-08"), D(2026, 10, 1, 10));
eq("기한 초과: 12월분 → 다음 해 02-01 10:00", overdueAt("2026-12"), D(2027, 2, 1, 10));
eq("기한 초과: 1월분(정산기한 2월 말) → 03-01 10:00", overdueAt("2027-01"), D(2027, 3, 1, 10));
eq("기한 초과 정각 1ms 전은 아직", isPastOverdue("2026-09", D(2026, 11, 1, 9, 59, 999)), false);
eq("기한 초과 정각부터", isPastOverdue("2026-09", D(2026, 11, 1, 10)), true);
eq("잠긴 이유 3종은 모두 '배송일이 경과한 월' 로 시작", Object.values(LOCK_REASON).every((s) => s.startsWith("배송일이 경과한 월 · ")), true);
eq("잠긴 이유: 수정 마감", LOCK_REASON.editLock, "배송일이 경과한 월 · 수정 마감(마감 안내 시각)이 경과했습니다. 금액 조정은 동의 후 수정계산서로 합니다");
eq("자동 동의를 막는 이유는 약관 하나(고지 미도달은 2026-10-23 결정 D1 · 정지 중 마감은 10-22 결정 A 로 없앴다)", HOLD_CODES.join(","), "TERMS_NOT_AGREED");
eq("보류 낱말: 약관", HOLD_LABEL.TERMS_NOT_AGREED, "약관 동의 전 · 자동 동의 미적용");
eq("보류 낱말: 고지 미도달은 없다(2026-10-23 결정 D1)", "NOTICE_UNDELIVERED" in HOLD_LABEL, false);

/* ── 자동 동의를 막는 것은 약관 동의 전 하나뿐(2026-10-23 운영자 결정 D1 — 잠정 '고지 미도달 보류'(Q19)를 걷어 냈다).
      옛 저장본·옛 호출이 hold 코드('NOTICE_UNDELIVERED' · 'CLIENT_SUSPENDED')를 실어 와도 읽지 않는다 ── */
const stH = (hold, now, manual = null, termsAt = "2026-01-01 09:00") =>
  agreementState({ period: "2026-08", invoiceDay: "1", manualAt: manual, termsAt, hold, now });
eq("옛 hold 고지 미도달 → 무시 · 마감에 자동 동의", stH("NOTICE_UNDELIVERED", AFTER).mode, "auto");
eq("옛 hold 고지 미도달 → 자동 동의라 열림 아님", stH("NOTICE_UNDELIVERED", AFTER).open, false);
eq("옛 hold 고지 미도달 → 이유 없음", stH("NOTICE_UNDELIVERED", AFTER).autoAgreeHold, null);
eq("옛 hold 고지 미도달 · 마감 전 → 열림(동의 대기)", [stH("NOTICE_UNDELIVERED", D(2026, 9, 5)).open, stH("NOTICE_UNDELIVERED", D(2026, 9, 5)).autoAgreeHold].join(","), "true,");
eq("수동 기록이 이긴다", stH("NOTICE_UNDELIVERED", AFTER, "2026-09-11 10:00").mode, "manual");
eq("수동 동의면 이유 없음", stH("NOTICE_UNDELIVERED", AFTER, "2026-09-11 10:00").autoAgreeHold, null);
eq("약관 동의 전 → 자동 아님 · 이유 = 약관", [stH(null, AFTER, null, null).mode, stH(null, AFTER, null, null).autoAgreeHold].join(","), ",TERMS_NOT_AGREED");
eq("약관 동의 전 → 열림(수동 동의 대기)", stH(null, AFTER, null, null).open, true);
eq("termsHold 는 약관 동의 전일 때만", [stH(null, AFTER, null, null).termsHold, stH("NOTICE_UNDELIVERED", AFTER).termsHold].join(","), "true,false");
eq("모르는 값은 무시(자동)", stH("WHATEVER", AFTER).mode, "auto");
eq("없으면 자동 · 이유 null", stH(null, AFTER).autoAgreeHold, null);
/* 옛 저장본·옛 호출이 '정지 중 마감' 코드를 실어 와도 보류로 치지 않는다 — 그 달은 평소처럼 마감에 자동 동의된다(2026-10-22 결정 A) */
eq("옛 CLIENT_SUSPENDED 는 무시 → 마감에 자동 동의", [stH("CLIENT_SUSPENDED", AFTER).mode, stH("CLIENT_SUSPENDED", AFTER).autoAgreeHold, stH("CLIENT_SUSPENDED", AFTER).heldAtDeadline].join(","), "auto,,");

/* ── 마감 때 자동 동의를 막던 이유(heldAtDeadline — 약관 동의 전 하나) — autoAgreeHold 와 같은 판정이되 **마감 뒤 직접 동의해도
      남는다**(관리자 진행 기록의 '마감 · 자동 동의 안 함' 줄 · 명세 6.6 · 10.4 Q34). 마감(2026-09-10 13:00) 전이거나,
      마감 전(정각 포함)에 직접 동의했거나, 자동 동의된 달은 null. ── */
const HELD_DL = D(2026, 9, 10, 13);
eq("마감 때 보류: 약관 동의 전 · 동의 전 → 남는다", stH(null, AFTER, null, null).heldAtDeadline, "TERMS_NOT_AGREED");
eq("마감 때 보류: 옛 hold 고지 미도달은 남기지 않는다(자동 동의)", stH("NOTICE_UNDELIVERED", AFTER).heldAtDeadline, null);
eq("마감 때 보류: 옛 hold 고지 미도달 · 마감 뒤 직접 동의 → 없음", stH("NOTICE_UNDELIVERED", AFTER, "2026-09-11 10:00").heldAtDeadline, null);
eq("마감 때 보류: 마감 뒤 직접 동의면 지금 보류는 없다", stH(null, AFTER, "2026-09-11 10:00", "2026-09-11 09:59").autoAgreeHold, null);
eq("마감 때 보류: 마감 1분 뒤 약관+직접 동의 → 남는다", stH(null, AFTER, "2026-09-10 13:01", "2026-09-10 13:01").heldAtDeadline, "TERMS_NOT_AGREED");
eq("마감 때 보류: 마감 정각 직접 동의 → 없음(정각은 아직 열림)", stH(null, AFTER, HELD_DL, null).heldAtDeadline, null);
eq("마감 때 보류: 마감 전 직접 동의 → 없음(약관 동의 전이어도)", stH(null, AFTER, "2026-09-03 10:00", null).heldAtDeadline, null);
eq("마감 때 보류: 마감 정각(now)은 아직 없음", stH(null, HELD_DL, null, null).heldAtDeadline, null);
eq("마감 때 보류: 마감 1ms 뒤부터", stH(null, D(2026, 9, 10, 13, 0, 1), null, null).heldAtDeadline, "TERMS_NOT_AGREED");
eq("마감 때 보류: 보류 없음 → 자동 동의 · 없음", stH(null, AFTER).heldAtDeadline, null);
eq("마감 때 보류: 보류 없음 → 자동 동의(mode)", stH(null, AFTER).mode, "auto");
eq("마감 때 보류: 약관 동의 전 · 마감 뒤 약관+직접 동의 → 약관", stH(null, AFTER, "2026-09-11 10:00", "2026-09-11 09:59").heldAtDeadline, "TERMS_NOT_AGREED");
eq("마감 때 보류: 옛 hold 를 실어 와도 약관 판정만", stH("NOTICE_UNDELIVERED", AFTER, "2026-09-11 10:00", "2026-09-11 09:59").heldAtDeadline, "TERMS_NOT_AGREED");
eq("마감 때 보류: 약관 기록 없음 · 동의 전 → 약관", stH(null, AFTER, null, null).heldAtDeadline, "TERMS_NOT_AGREED");
eq("마감 때 보류: 약관을 마감 정각에 동의 → 약관 보류 아님(자동)", stH(null, AFTER, null, HELD_DL).heldAtDeadline, null);
eq("마감 때 보류: 순수 규칙 계산(termsAt 없음) · 옛 hold 고지 미도달 → 없음 · 자동",
  [agreementState({ period: "2026-08", invoiceDay: "1", hold: "NOTICE_UNDELIVERED", now: AFTER }).heldAtDeadline,
   agreementState({ period: "2026-08", invoiceDay: "1", hold: "NOTICE_UNDELIVERED", now: AFTER }).mode].join(","), ",auto");
eq("마감 때 보류: 순수 규칙 계산 · 보류 없음 → 없음", agreementState({ period: "2026-08", invoiceDay: "1", now: AFTER }).heldAtDeadline, null);
eq("마감 때 보류: hold 에 약관 코드를 넣어도 보류로 치지 않는다", stH("TERMS_NOT_AGREED", AFTER).heldAtDeadline, null);
eq("마감 때 보류: 모르는 값 → 없음", stH("WHATEVER", AFTER).heldAtDeadline, null);
eq("마감 때 보류: 11~28 그룹(15일 · 마감 09-28 13:00) 마감 뒤 약관+직접 동의 → 남는다",
  agreementState({ period: "2026-08", invoiceDay: "15", manualAt: "2026-09-29 09:00", termsAt: "2026-09-29 08:00", now: D(2026, 9, 30) }).heldAtDeadline, "TERMS_NOT_AGREED");
eq("마감 때 보류: 11~28 그룹 마감 전 직접 동의 → 없음",
  agreementState({ period: "2026-08", invoiceDay: "15", manualAt: "2026-09-28 12:59", termsAt: null, now: D(2026, 9, 30) }).heldAtDeadline, null);

/* ── '정지' 장치는 없다(2026-10-22 운영자 결정 A — '정지' 를 없애고 '탈퇴' 를 둔다). 2026-10-19 에 넣은 상태 이력 판정(statusAt ·
      statusLineTime · SUSPENDED)이 규칙 모듈에 되살아나면 지난 달 보류가 다시 상태 이력에서 나온다 ── */
eq("정지 장치 없음 — statusAt · statusLineTime · SUSPENDED 를 내보내지 않는다",
  ["statusAt", "statusLineTime", "SUSPENDED"].filter((k) => k in RULES).join(","), "");

/* ── 정산 안내 도달(noticeState) — T3 · T4 가 닿았는지의 **기록**(명세 9.4). 자동 동의에는 끼지 않는다(2026-10-23 운영자 결정 D1 —
   마감 당일 다시 보내기와 고지 미도달 보류를 걷어 냈다 · 실패 기록만).
   귀속 2026-08 · 발급일 1일: 발급 09-01 10:00 · 수정 마감(T4) 09-09 10:00 · 마감 09-10 13:00 ── */
eq("다시 보내기 시각 함수(noticeResendAt)는 없다(2026-10-23 결정 D1)", "noticeResendAt" in RULES, false);
const NS = (o) => noticeState({ period: "2026-08", invoiceDay: "1", ...o });
const why = (n) => [n.t3.why, n.t4 && n.t4.why];
eq("안내: 평소 — 모두 닿음", JSON.stringify(why(NS({}))), JSON.stringify([null, null]));
eq("안내: 반환에 다시 보내기 · 보류 칸이 없다(발송 실패 기록이 있어도)",
  ["resend", "resendAt", "hold"].filter((k) => k in NS({ undelivered: true })).join(","), "");
eq("안내: 시각 = 발급 · 수정 마감 · 마감", [NS({}).t3.at, NS({}).t4.at, NS({}).deadline].map(fmtAt).join(","),
  "2026-09-01 10:00,2026-09-09 10:00,2026-09-10 13:00");
eq("안내: 발송 실패 기록 — T4 닿지 않음(UNDELIVERED) 만 기록한다",
  JSON.stringify(why(NS({ undelivered: true }))), JSON.stringify([null, "UNDELIVERED"]));
eq("안내: 발송 실패 · T4 는 보내지 못한 것으로 남는다(sent false)", NS({ undelivered: true }).t4.sent, false);
eq("안내: 수정 마감 전에 직접 동의 — T4 없음(발송 실패 기록이 있어도)",
  JSON.stringify(why(NS({ undelivered: true, manualAt: "2026-09-08 11:00" }))), JSON.stringify([null, null]));
eq("안내: 수정 마감 정각에 동의 — T4 는 그 달에 있다(진행 기록과 같은 경계)", NS({ manualAt: "2026-09-09 10:00" }).t4 !== null, true);
eq("안내: 발송 실패 · 수정 마감 뒤 직접 동의 — T4 닿지 않음은 남는다",
  JSON.stringify(why(NS({ undelivered: true, manualAt: "2026-09-09 16:00" }))), JSON.stringify([null, "UNDELIVERED"]));
eq("안내: 연락처만 없음(실패 기록 없음) — T3 · T4 수신자 없음",
  JSON.stringify(why(NS({ reach: false }))), JSON.stringify(["NO_RECIPIENT", "NO_RECIPIENT"]));
eq("안내: 연락처 없음 + 발송 실패 기록 — 발송 실패가 먼저",
  JSON.stringify(why(NS({ reach: false, undelivered: true }))), JSON.stringify(["NO_RECIPIENT", "UNDELIVERED"]));
/* 옛 호출이 거래처(정지 상태 · 상태 이력)를 실어 와도 안내 판정은 바뀌지 않는다 — 정지 중 T3·T4 빼기 · 정지 중 마감은 없다 */
eq("안내: 옛 client 인자(정지 · 상태 이력)는 무시 — 평소대로",
  JSON.stringify(why(NS({ client: { status: "정지", statusLog: [{ at: "2026-08-20 10:00", from: "활성", to: "정지" }] } }))), JSON.stringify([null, null]));
eq("안내: 반환에 '정지 중 마감' 칸이 없다", "suspendedAtDeadline" in NS({}), false);
{
  const n = noticeState({ period: "2026-08", invoiceDay: "15", undelivered: true });
  eq("안내: 11~28 그룹(15일) — 수정 마감 09-27 10:00 에 닿지 않음(기록만)",
    JSON.stringify([fmtAt(n.t4.at), n.t4.why]), JSON.stringify(["2026-09-27 10:00", "UNDELIVERED"]));
}
/* T4 가 닿지 않은 달도 마감에 자동 동의한다 — 약관 동의 전만 막고 · 직접 동의가 이긴다(2026-10-23 결정 D1) */
{
  const st = agreementState({ period: "2026-08", invoiceDay: "1", termsAt: "2026-01-01 09:00", hold: "NOTICE_UNDELIVERED", now: D(2026, 9, 12) });
  eq("안내 → 동의: T4 가 닿지 않은 달(옛 hold 코드) → 마감에 자동 동의", [st.mode, st.autoAgreeHold, st.heldAtDeadline].join(","), "auto,,");
  const st2 = agreementState({ period: "2026-08", invoiceDay: "1", termsAt: "2026-01-01 09:00", hold: "NOTICE_UNDELIVERED", manualAt: "2026-09-12 09:00", now: D(2026, 9, 12, 10) });
  eq("안내 → 동의: 마감 뒤 직접 동의 기록 — 수동 · 마감 때 보류 없음", [st2.mode, st2.autoAgreeHold, st2.heldAtDeadline].join(","), "manual,,");
  const st3 = agreementState({ period: "2026-08", invoiceDay: "1", termsAt: null, hold: "NOTICE_UNDELIVERED", now: D(2026, 9, 12) });
  eq("안내 → 동의: 약관 동의 전 → 약관 보류", st3.autoAgreeHold, "TERMS_NOT_AGREED");
  const st4 = agreementState({ period: "2026-08", invoiceDay: "1", termsAt: "2026-01-01 09:00", now: D(2026, 9, 12) });
  eq("안내 → 동의: 평소 → 마감에 자동 동의", [st4.mode, st4.autoAgreeHold].join(","), "auto,");
}

/* ── 약관 본문이 규칙과 같은 숫자를 말하는지 (terms.js 는 판이 매겨진 고정 문장이라 파생하지 않는다) ──
   2026-11-12 사용자 결정(K-03 이식 · 계획 E-22 앞당김): 약관이 정산 조항 한 조에서 **전문**(TERMS_DOC — docs/legal/tos-draft-v0.3.md 에서
   tools/build-legal.mjs 가 만든다)이 됐다. 정산 조항은 조 번호가 아니라 **조 제목**으로 찾는다(SETTLEMENT_ARTICLE_TITLE). */
const settleArt = TERMS_DOC.articles.find((a) => a.title === SETTLEMENT_ARTICLE_TITLE);
const clause = (settleArt ? settleArt.paras : []).map((p) => p.text);
const clause2 = clause[1] || "";
const early = INVOICE_DAYS.filter((d) => deadlineDayOf(d) === 10);
const late = INVOICE_DAYS.filter((d) => deadlineDayOf(d) !== 10);
eq("약관 전문: 정산 조항을 조 제목으로 찾는다", settleArt ? settleArt.title : null, "거래명세서 및 계산서 발급 동의");
eq("약관 전문: 정산 조항은 제28조(명세·알림이 부르는 번호 — V3 조 번호 그대로)", settleArt ? settleArt.no : null, 28);
eq("약관 ②: 이른 무리 범위", clause2.includes(`${early[0]}일~${early[early.length - 1]}일인 경우 발급월 10일`), true);
eq("약관 ②: 늦은 무리 범위", clause2.includes(`${late[0]}일~${late[late.length - 1]}일인 경우 발급월 28일`), true);
eq("약관 ②: 최소 동의 기간", clause2.includes(`${MIN_CONSENT_DAYS}일 이상`), true);
eq("약관 ②: 마감 시각", clause2.includes(`13:00`) && DEADLINE_HOUR === 13, true);
eq("약관 ⑤: 무리 범위가 ②와 같다", (clause[4] || "").includes(`${early[0]}일~${early[early.length - 1]}일`) && (clause[4] || "").includes(`${late[0]}일~${late[late.length - 1]}일`), true);
eq("약관 ⑥: '수정할 수 없다' 가 남아 있지 않다", /취소·수정할 수 없/.test(clause[5] || ""), false);
/* 2026-10-23 운영자 결정 D4 — ①에 미발급 단서 · ②④에서 '이의' 절차를 빼고 오류 알림·고친 금액. ③⑤⑥항은 그대로 */
eq("약관 전문: 판을 올렸다(게시한 날 — 2026-12-17 제목 · 이름 정비 · 뜻 같음 · 모든 거래처가 다음 로그인 때 다시 동의 · 그 앞 판 2026-12-15 는 본문 용어 정비)", TERMS_VERSION, "2026-12-17");
eq("약관 D4: 항 수·번호는 그대로(6항 — '④항(자동 동의)' 로 부른다)", settleArt ? settleArt.paras.map((p) => p.n).join("") : "", "①②③④⑤⑥");
eq("약관 D4 ①: 거래 없는 달·0원 거래만 있는 달은 발급하지 않는다(결정 B 와 같은 말)",
  (clause[0] || "").endsWith("다만 전월에 거래가 없거나 금액이 0원인 거래만 있는 경우에는 거래명세서를 발급하지 않는다."), true);
/* '이의' 는 **낱말** 단위로 본다 — 낱말 속 글자('사이의' 등)는 걸리지 않게, 낱말이 '이의' 로 시작하는지(이의 · 이의를 · 이의신청)만 본다(계획 E-22). */
const termsTexts = [
  ...TERMS_DOC.chapters.map((c) => c.title),
  ...TERMS_DOC.articles.flatMap((a) => [a.title, ...a.paras.flatMap((p) => [p.text, ...p.items.map((it) => it.text)])]),
  ...TERMS_DOC.buchik,
  ...TERMS_SUMMARY.flatMap((s) => [s.title, s.text]),
];
const IUI_WORD = /(^|[^가-힣])이의/;
eq("약관 D4: '이의' 라는 낱말이 전문 · 요약 어디에도 없다", termsTexts.filter((t) => IUI_WORD.test(t)).length, 0);
eq("약관 D4: 낱말 검사가 '이의' 를 잡는다(검사 자체 확인)", ["이의를 제기", "(이의신청)", "동의 또는 이의의"].every((t) => IUI_WORD.test(t)), true);
eq("약관 D4: 낱말 속 글자는 잡지 않는다(검사 자체 확인 — '사이의')", IUI_WORD.test("회사와 거래처 사이의 분쟁"), false);
eq("약관 D4 ②: 동의만 요구한다('동의하여야 한다')", clause2.includes("계산서 발급에 동의하여야 한다."), true);
eq("약관 D4 ②: 다르면 기한 전에 통지하고 회사가 확인한 후 수정한다(2026-12-15 용어 정비 — 예전 '알려야 하며 … 확인한 뒤 명세서를 고친다')",
  clause2.includes("명세서 내용이 사실과 다르면 이 기한 전에 회사에 통지하여야 하며, 회사는 확인한 후 명세서를 수정한다."), true);
eq("약관 D4 ④: 동의의 의사표시가 없으면 · 수정한 경우 수정한 금액으로(2026-12-15 용어 정비 — 예전 '고친 경우 고친 금액')",
  clause[3], "제2항 기한까지 동의의 의사표시가 없는 경우, 거래처는 해당 명세서 금액(제2항에 따라 수정한 경우 수정한 금액)으로 계산서 발급에 동의한 것으로 본다.");
eq("약관 D4 ③: 기한 전일 별도 고지(2026-12-17 알림 이름 정비로 낱말만 '전날' → '전일' — '익일' 의 짝 · 그 밖은 그대로)", clause[2], "회사는 제2항 기한 전일 담당자에게 기한과 미응답 시 처리 내용을 별도로 고지한다.");

/* ── 약관 전문의 짜임 · 중요 내용(2026-11-12 K-03) ──
   조 40개(제19조 · 제33조는 '(삭제)' — V3 번호를 당기지 않는다) · 장 7개 · 부칙 시행일 2026-10-31(V1 — 판과 다르다) ·
   굵게 보일 중요 항 ①~⑦ 은 동의 창 요약 ①~⑦ 과 **같은 조**를 가리킨다(번호가 어긋나면 요약이 다른 조를 '중요 ③' 이라 부른다). */
eq("약관 전문: 조 40개 · 장 7개", `${TERMS_DOC.articles.length}·${TERMS_DOC.chapters.length}`, "40·7");
eq("약관 전문: 조 번호가 1~40 빠짐없이", TERMS_DOC.articles.map((a) => a.no).join(","), Array.from({ length: 40 }, (_, i) => i + 1).join(","));
eq("약관 전문: '(삭제)' 조는 제19조 · 제33조(자리만 · 항 없음)", TERMS_DOC.articles.filter((a) => a.deleted).map((a) => `${a.no}:${a.paras.length}`).join(","), "19:0,33:0");
eq("약관 전문: 부칙 시행일(V1)", TERMS_DOC.effective, "2026-10-31");
eq("약관 전문: 장이 조를 빈틈없이 나눈다", TERMS_DOC.chapters.every((c, i) => c.from === (i ? TERMS_DOC.chapters[i - 1].to + 1 : 1)) && TERMS_DOC.chapters[TERMS_DOC.chapters.length - 1].to === 40, true);
const impAt = (n) => TERMS_DOC.articles.flatMap((a) => a.paras.filter((p) => p.imp === n).map((p) => `${a.no}${p.n}`)).join("·");
eq("약관 중요: ①~⑦ 자리(머리 '화면에서 굵게 보일 중요 내용' 순서)", [1, 2, 3, 4, 5, 6, 7].map(impAt).join(" | "), "28④ | 29⑪ | 29② | 27② | 26① | 14②·14③ | 34④·34⑤");
eq("약관 요약: 일곱 가지 · 번호 ①~⑦", TERMS_SUMMARY.map((s) => s.n).join(""), "①②③④⑤⑥⑦");
eq("약관 요약: n번째 요약은 '중요 n' 이 붙은 조를 가리킨다(괄호 속 조·항까지)", TERMS_SUMMARY.every((s, i) => {
  const at = impAt(i + 1).split("·");
  const ref = s.ref.replace(/제(\d+)조 /, "").split("·").map((h) => `${s.art}${"①②③④⑤⑥⑦⑧⑨⑩⑪⑫"[Number(h.replace(/\D/g, "")) - 1]}`);
  return at.every((x) => x.startsWith(String(s.art))) && ref.join("·") === at.join("·");
}), true);
/* 앱 데이터가 md(정본)와 같은지 — tools/build-legal.mjs --check(다시 쓰지 않고 비교만) */
let built = "";
try { built = execFileSync(process.execPath, [fileURLToPath(new URL("./build-legal.mjs", import.meta.url)), "--check"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { built = `FAIL ${e.stderr || e.message}`; }
eq("약관·처리방침 앱 데이터 = docs/legal md(build-legal --check)", built.startsWith("FAIL"), false);
/* 처리방침 — 동의서 문안을 글자 그대로 옮긴 네 곳(privacy.js 머리 주석 · 처리방침 머리 주석 — 한쪽을 고치면 함께) */
const ppArt = (no) => PRIVACY_POLICY_DOC.articles.find((a) => a.no === no);
const dashes = (no, n) => ((ppArt(no) || { paras: [] }).paras.find((p) => p.n === n) || { items: [] }).items.filter((it) => it.k === "dash").map((it) => it.text).join(" / ");
const pvLines = (t) => (PRIVACY.items.find((x) => x.t === t) || { lines: [] }).lines.join(" / ");
eq("처리방침: 조 20개 · 시행일(V1)", `${PRIVACY_POLICY_DOC.articles.length}·${PRIVACY_POLICY_DOC.effective}`, "20·2026-10-31");
/* 2026-11-28 동의서 머리말을 표준 이름으로 바꿨다(계획 D11). 같은 날 2차 손질로 처리방침 조 순서를 작성지침 · 참고 처리방침의 순서로 다시 짜고
   (옛 제4조 → 제1조 · 옛 제7조 → 제5조 · 옛 제10조 → 제8조 등 — privacy-draft-v0.3.md 머리 기록) 동의서 항목도 「개인정보 보호법」 제15조 제2항의
   순서와 이름으로 바꿨다. 처리방침은 동의서를 번호가 아니라 항목 이름으로 부른다('동의서의 '보유·이용 기간'' 꼴). */
eq("처리방침 제1조 ① = 동의서 '수집·이용 목적'", dashes(1, "①"), pvLines("수집·이용 목적"));
eq("처리방침 제2조 ① = 동의서 '수집 항목'", dashes(2, "①"), pvLines("수집 항목"));
eq("처리방침 제5조 ② = 동의서 '보유·이용 기간'", dashes(5, "②"), pvLines("보유·이용 기간"));
eq("처리방침 제8조 ① = 동의서 '개인정보 처리 위탁'", dashes(8, "①"), pvLines("개인정보 처리 위탁"));
eq("처리방침: 동의서 인용 네 곳이 비어 있지 않다(대조가 빈 글끼리 같다고 하지 않게 — 검사 자체 확인)",
  [[1, "①"], [2, "①"], [5, "②"], [8, "①"]].every(([no, n]) => dashes(no, n).length > 0), true);
eq("처리방침 제4조 ②: 세 칸 표(구분 · 처리 항목 · 법적 근거 — 2026-11-28 재구성 · colon 꼴)", (() => { const p = ppArt(4).paras.find((x) => x.n === "②"); return p && p.table ? `${p.table.head.join("·")}:${p.table.rows.length}` : null; })(), "구분·처리 항목·법적 근거:14");
eq("처리방침: 동의서를 부르는 항목 이름이 동의서에 있다(제4조 ① · ③ · 제5조 ② · 제8조 ① · ⑦ · 제10조 ⑧ · 제20조 ③ — 이름으로 부른다)",
  (() => { const names = [...JSON.stringify(PRIVACY_POLICY_DOC.articles).matchAll(/동의서의 '([^']+)'/g)].map((m) => m[1]); return names.length >= 7 && names.every((t) => PRIVACY.items.some((x) => x.t === t)); })(), true);
eq("약관·처리방침: 실제 회사 값 없음 — 회사 정보는 자리표시 그대로(화면이 사이트 정보 칸 값으로 채운다)",
  JSON.stringify([TERMS_DOC, PRIVACY_POLICY_DOC]).includes("[회사 정보 — 게시본에서 채움: 상호]"), true);

/* ── 개인정보 수집·이용 동의서(2026-10-23 운영자 결정 D6 — 약관과 따로 · 문안은 운영자 확정 낱말 그대로) ──
   2026-11-11 판(V8 — 새 동의서 문안 확정 · B3 협력 화원 · B4 동의서에 없던 정보 · P2 주문을 낸 사람 이름 5년 · P4 보관 기간). 기대 문장은
   처리방침 v0.3 제2조 ① · 제4조 ① · 제7조 ② · 제10조 ① 과 명세 8.5 인용문 그대로다(' / ' = 줄 나눔). 4번·6번은 예전 판 그대로.
   (2026-11-28 처리방침 재구성 뒤 번호는 제2조 ① · 제1조 ① · 제5조 ② · 제8조 ①.)
   2026-11-15 판(본문 글 손질 — 화면 글 규칙 · 뜻 같음): 비밀번호 '알아볼 수 없게 바꿔 저장' → '변환해 저장' 한 낱말.
   2026-11-28 판(사용자 지시 카피 전면 점검 — 계획 D11 · 뜻 같음): 머리말 여섯을 표준 이름으로(개인정보 보호법 제15조 제2항의 네 고지 이름과
   맞는다) · 줄 글을 표준 업무 · 법률 낱말로. 항목 순서 · 숫자 · 기간 · 대상 · 업체는 한 글자도 그대로다(아래 '숫자 · 업체가 그대로' 가 지킨다).
   2026-11-15 문안은 명세 8.5 '이전 판' 에 글자 그대로 있다.
   2026-11-28 같은 날 2차 손질(판 그대로 — 게시 전 같은 날 다시 손봄): 항목 순서와 이름을 「개인정보 보호법」 제15조 제2항의 순서와 이름으로
   (수집·이용 목적 · 수집 항목 · 보유·이용 기간 · 동의를 거부할 권리 및 동의 거부에 따른 불이익 · 개인정보 처리 위탁 · 타인의 개인정보 입력 시
   유의사항) · 줄 글을 참고 처리방침 다섯 곳의 꼴로. 뜻은 같다 — 아래 2026-11-15 판 대조가 항목 이름 짝(옛 → 새)과 줄 짝으로 지킨다. */
const pv = (t) => (PRIVACY.items.find((x) => x.t === t) || { lines: [] }).lines;
eq("개인정보: 판을 올렸다(2026-12-15 본문 용어 정비 · 다섯 줄 · 뜻 같음 · 모든 거래처가 다음 로그인 때 다시 동의)", PRIVACY_VERSION, "2026-12-15");
eq("개인정보 D6: 제목", PRIVACY.title, "개인정보 수집·이용 동의");
eq("개인정보 D11: 여섯 항목 · 순서(「개인정보 보호법」 제15조 제2항의 순서 · 표준 이름 — 2026-11-28 2차)", PRIVACY.items.map((x) => x.t).join("|"), "수집·이용 목적|수집 항목|보유·이용 기간|동의를 거부할 권리 및 동의 거부에 따른 불이익|개인정보 처리 위탁|타인의 개인정보 입력 시 유의사항");
eq("개인정보 D11: 머리말에 개인정보 보호법 제15조 제2항의 네 고지 이름(목적 · 항목 · 기간 · 거부)이 들어 있다",
  ["목적", "항목", "기간", "거부"].every((w) => PRIVACY.items.slice(0, 4).some((x) => x.t.includes(w))), true);
eq("개인정보 D6: 줄마다 글자가 있다", PRIVACY.items.every((x) => x.lines.length > 0 && x.lines.every((l) => typeof l === "string" && l.trim() === l && l.length > 0)), true);
eq("개인정보 V8/B4/D11: 수집 항목 — 계정 · 사업자 정보 · 발송인 프로필 · 주문 내용 · 배송 확인 · 처리 기록까지 일곱 줄",
  pv("수집 항목").join(" / "),
  "서비스 가입: 접속 아이디, 비밀번호(일방향 암호화하여 저장), 정산·회계 담당자의 성명·부서·직위·연락처, 대표자명, 계산서 수신 이메일 / 사업자 정보: 회사명, 사업자등록번호, 사업장 주소, 계정 구분, 사업자등록증 사본 / 담당자 저장공간: 담당자의 성명·연락처·부서 / 발송인 프로필: 성명, 직위, 고정문구, 배송완료 알림 수신 연락처 / 주문: 받는 분·보내는 분·주문 요청자·배송완료 알림 추가 수신자의 성명·연락처, 주문 신청자의 성명, 배송지, 리본 문구, 요청사항 / 배송완료 확인: 인수자 성명, 현장 사진 / 서비스 이용 과정에서 자동으로 생성되는 정보: 로그인·처리 기록(IP 주소 포함), 알림 발송 기록");
eq("개인정보 V8/B3/B4/D11: 수집·이용 목적 — 가입 심사 · 협력 화원 · 배송 확인 · 보안과 처리 기록을 더한 여섯 줄",
  pv("수집·이용 목적").join(" / "),
  "서비스 가입 심사 및 계정 관리 / 주문 접수 및 상품 배송(협력 화원에 대한 제작·배송 위탁 포함) / 배송완료 확인(현장 사진·인수자) / 주문·배송·정산 관련 알림 발송(알림톡·문자메시지) / 거래명세서·계산서 발급 및 문의 응대 / 보안 유지 및 처리 기록 관리");
eq("개인정보 D7/P2/P4/D11: 보유·이용 기간 — 주문 기록(주문 신청자 성명 포함) 5년 · 알림 기록 5년 · 주문의 다른 이름 1년 · 저장공간·프로필 · 아이디·사업자 정보 · 반려 신청서 6개월 · 현장 사진 1년 · 처리 기록",
  pv("보유·이용 기간").join(" / "),
  "주문 기록(받는 분의 성명·연락처 및 주문 신청자의 성명 포함): 주문 종료일(배송 완료일 또는 주문 취소일)부터 5년 / 알림 발송 기록: 발송일부터 5년 / 주문에 기록된 보내는 분·담당자·직접 입력한 주문 요청자·추가 수신자: 주문 종료일부터 1년 / 담당자 저장공간·발송인 프로필: 거래처가 삭제할 때까지(탈퇴 시에는 탈퇴일부터 5년) / 접속 아이디·사업자 정보(사업자등록증 포함): 탈퇴일부터 5년(접속 아이디는 재사용을 방지하기 위하여 계속 보관) / 반려된 후 재신청하지 않은 가입 신청서(사업자등록증 포함): 반려일부터 6개월 / 현장 사진: 배송 완료일부터 1년 / 로그인·처리 기록: 금액과 관련된 처리 기록은 5년, 그 밖의 기록은 1년");
eq("개인정보 V8/B3/D11: 개인정보 처리 위탁 — 바로빌 · 알리고 · 협력 화원(줄 글 그대로)", pv("개인정보 처리 위탁").join(" / "), "계산서 발급 대행: 바로빌 / 알림톡·문자메시지 발송 대행: 알리고 / 상품 제작 및 배송: 배송 지역별 협력 화원(꽃집)");
eq("개인정보 D11: 동의를 거부할 권리 및 동의 거부에 따른 불이익", pv("동의를 거부할 권리 및 동의 거부에 따른 불이익").join(" / "), "거래처는 개인정보 수집·이용에 대한 동의를 거부할 권리가 있습니다. 다만, 동의를 거부하는 경우에는 가입과 주문을 할 수 없습니다.");
eq("개인정보 D11: 타인의 개인정보 입력 시 유의사항", pv("타인의 개인정보 입력 시 유의사항").join(" / "), "받는 분·추가 수신자 등 타인의 성명·연락처를 입력하는 경우에는 해당 정보주체에게 배송 알림이 발송된다는 사실을 사전에 고지해 주시기 바랍니다.");
/* 2026-12-15 본문 용어 정비(수정안 191곳 가운데 동의서 5곳 — 뜻 같음): 2026-11-28 문안(명세 8.5 '이전 판' 그대로)과 다섯 줄만 낱말이 다르다.
   그 다섯 줄도 숫자 · 기간 단위 · 업체 이름은 같다(아래 2026-11-15 판 대조와 같은 pvFacts) · 나머지 줄은 한 글자도 그대로다. */
const PV_1128_CHANGED = [
  ["수집 항목", 0, "서비스 가입: 접속 아이디, 비밀번호(일방향 암호화하여 저장), 정산·회계 담당자의 성명·부서·직위·연락처, 대표자명, 계산서를 받을 이메일"],
  ["수집 항목", 3, "발송인 프로필: 성명, 직위, 고정문구, 배송완료 알림을 받을 연락처"],
  ["수집 항목", 4, "주문: 받는 분·보내는 분·주문 요청자·배송완료 알림 추가 수신자의 성명·연락처, 주문을 신청한 사람의 성명, 배송지, 리본 문구, 요청사항"],
  ["보유·이용 기간", 0, "주문 기록(받는 분의 성명·연락처 및 주문을 신청한 사람의 성명 포함): 주문 종료일(배송 완료일 또는 주문 취소일)부터 5년"],
  ["타인의 개인정보 입력 시 유의사항", 0, "받는 분·추가 수신자 등 타인의 성명·연락처를 입력하는 경우에는 해당 정보주체에게 배송 알림이 발송된다는 사실을 미리 알려 주시기 바랍니다."],
];
const PV_1215_WORDS = [["계산서 수신 이메일", "계산서를 받을 이메일"], ["알림 수신 연락처", "알림을 받을 연락처"], ["주문 신청자의", "주문을 신청한 사람의"], ["사전에 고지해", "미리 알려"]];
const pvBack = (line) => PV_1215_WORDS.reduce((t, [now, was]) => t.split(now).join(was), line || "");
/* 줄에서 뜻을 정하는 조각(숫자 · 기간 단위 · 업체 이름 · 'IP 주소' · '사업자등록증')만 뽑는다 — 아래 2026-11-15 판 대조도 이 함수를 쓴다 */
const pvFacts = (line) => (line.match(/\d+(?:년|개월|일|시간|분|자|명)?|바로빌|알리고|협력 화원\(꽃집\)|IP 주소|사업자등록증/g) || []).join(",");
eq("개인정보 2026-12-15: 2026-11-28 문안과 다섯 줄만 다르다 — 네 낱말을 되돌리면 그 문안 그대로(뜻 같음)",
  PV_1128_CHANGED.map(([t, i, was]) => (pv(t)[i] !== was && pvBack(pv(t)[i]) === was)).join(","), "true,true,true,true,true");
eq("개인정보 2026-12-15: 바뀐 다섯 줄의 숫자 · 기간 단위 · 업체 이름이 2026-11-28 문안과 같다",
  PV_1128_CHANGED.map(([t, i]) => pvFacts(pv(t)[i] || "?")).join(" / "), PV_1128_CHANGED.map(([, , was]) => pvFacts(was)).join(" / "));
eq("개인정보 2026-12-15: 그 밖의 줄에는 네 낱말(새 꼴)이 없다(다섯 줄 밖은 그대로 — 검사 자체 확인)",
  PRIVACY.items.flatMap((x) => x.lines.map((l, i) => [x.t, i, l])).filter(([t, i, l]) => pvBack(l) !== l && !PV_1128_CHANGED.some(([ct, ci]) => ct === t && ci === i)).length, 0);
/* 2026-11-28 손질이 뜻을 바꾸지 않았는지 — 2026-11-15 판(명세 8.5 '이전 판' 그대로)과 항목마다 줄 수 · 숫자 · 기간 단위 · 업체 이름이 같다 */
const PRIVACY_2026_11_15 = [
  ["가입: 접속 아이디, 비밀번호(알아볼 수 없게 변환해 저장), 정산·회계 담당자 성함·부서·직위·연락처, 대표자명, 계산서 받을 이메일", "사업자 정보: 회사명, 사업자등록번호, 사업장 주소, 계정 구분, 사업자등록증 사본", "담당자 저장공간: 담당자 성함·연락처·부서", "발송인 프로필: 성함, 직위, 고정문구, 배송완료 알림 받을 번호", "주문: 받는 분·보내는 분·주문 요청자·배송완료 알림 추가 수신자의 이름·연락처, 주문을 낸 사람 이름, 배송지, 리본 문구, 요청사항", "배송 확인: 인수자 이름, 현장 사진", "서비스를 쓰는 동안 생기는 기록: 로그인·처리 기록과 IP 주소, 알림 발송 기록"],
  ["가입 심사와 계정 관리", "주문 접수와 배송(협력 화원에 제작·배송을 맡기는 일 포함)", "배송 확인(현장 사진·인수자)", "주문·배송·정산 알림(알림톡·문자)", "거래명세서·계산서 발급, 문의 응대", "보안과 처리 기록"],
  ["주문 기록(받는 분·주문을 낸 사람 이름 포함): 주문이 끝난 날부터 5년", "알림 발송 기록: 보낸 날부터 5년", "주문에 남긴 보내는 분·담당자·직접 적은 요청자·추가 수신자: 주문이 끝난 날부터 1년", "담당자 저장공간·발송인 프로필: 거래처가 지울 때까지, 탈퇴하면 탈퇴한 날부터 5년", "접속 아이디·사업자 정보(사업자등록증 포함): 탈퇴한 날부터 5년(아이디는 다시 쓰지 못하게 계속 남김)", "반려되고 다시 신청하지 않은 가입 신청서(사업자등록증 포함): 반려한 날부터 6개월", "현장 사진: 배송을 마친 날부터 1년", "로그인·처리 기록: 금액이 걸린 처리는 5년, 그 밖은 1년"],
  ["동의하지 않을 수 있지만, 그러면 가입과 주문을 할 수 없습니다."],
  ["계산서 발급 대행: 바로빌", "알림톡·문자 발송 대행: 알리고", "상품 제작과 배송: 배송 지역별 협력 화원(꽃집)"],
  ["받는 분·추가 수신자처럼 다른 사람의 이름·연락처를 적을 때는, 그 사람에게 배송 알림이 간다는 사실을 미리 알려 주세요."],
];
/* 2026-11-15 판의 여섯 항목(위 배열 — 그때 순서)을 2026-11-28 첫 손질의 이름으로 부른다(같은 순서). 2차 손질(같은 날)은 항목 순서와 이름을 바꿨으므로
   대조는 자리가 아니라 짝으로 한다 — 짝은 2차 손질 원고(consent.json map)의 [옛 이름, 옛 줄, 새 이름, 새 줄] 그대로다. */
const PV_OLD_NAMES = ["수집 항목","수집·이용 목적","보유·이용 기간","동의를 거부할 권리와 불이익","처리 위탁","다른 사람의 개인정보"];
const PV_1115 = Object.fromEntries(PV_OLD_NAMES.map((t, i) => [t, PRIVACY_2026_11_15[i]]));
const PV_LINE_MAP = [
  ["수집·이용 목적", 0, "수집·이용 목적", 0],
  ["수집·이용 목적", 1, "수집·이용 목적", 1],
  ["수집·이용 목적", 2, "수집·이용 목적", 2],
  ["수집·이용 목적", 3, "수집·이용 목적", 3],
  ["수집·이용 목적", 4, "수집·이용 목적", 4],
  ["수집·이용 목적", 5, "수집·이용 목적", 5],
  ["수집 항목", 0, "수집 항목", 0],
  ["수집 항목", 1, "수집 항목", 1],
  ["수집 항목", 2, "수집 항목", 2],
  ["수집 항목", 3, "수집 항목", 3],
  ["수집 항목", 4, "수집 항목", 4],
  ["수집 항목", 5, "수집 항목", 5],
  ["수집 항목", 6, "수집 항목", 6],
  ["보유·이용 기간", 0, "보유·이용 기간", 0],
  ["보유·이용 기간", 1, "보유·이용 기간", 1],
  ["보유·이용 기간", 2, "보유·이용 기간", 2],
  ["보유·이용 기간", 3, "보유·이용 기간", 3],
  ["보유·이용 기간", 4, "보유·이용 기간", 4],
  ["보유·이용 기간", 5, "보유·이용 기간", 5],
  ["보유·이용 기간", 6, "보유·이용 기간", 6],
  ["보유·이용 기간", 7, "보유·이용 기간", 7],
  ["동의를 거부할 권리와 불이익", 0, "동의를 거부할 권리 및 동의 거부에 따른 불이익", 0],
  ["처리 위탁", 0, "개인정보 처리 위탁", 0],
  ["처리 위탁", 1, "개인정보 처리 위탁", 1],
  ["처리 위탁", 2, "개인정보 처리 위탁", 2],
  ["다른 사람의 개인정보", 0, "타인의 개인정보 입력 시 유의사항", 0],
];
const pvNew = (t, i) => ((PRIVACY.items.find((x) => x.t === t) || { lines: [] }).lines[i]);
eq("개인정보 D11: 짝이 빠짐없다(옛 줄 · 새 줄이 모두 한 번씩 — 검사 자체 확인)",
  [PV_LINE_MAP.length, new Set(PV_LINE_MAP.map(([o, i]) => `${o}#${i}`)).size, new Set(PV_LINE_MAP.map(([, , n, j]) => `${n}#${j}`)).size].join(","),
  [PRIVACY_2026_11_15.flat().length, PRIVACY_2026_11_15.flat().length, PRIVACY.items.flatMap((x) => x.lines).length].join(","));
eq("개인정보 D11: 2026-11-15 판과 항목 수 · 항목마다 줄 수가 같다(짝으로 — 옛 항목의 줄이 모두 새 항목 하나로 간다)",
  PV_OLD_NAMES.map((t) => { const to = PV_LINE_MAP.filter(([o]) => o === t); return `${PV_1115[t].length}:${new Set(to.map(([, , n]) => n)).size}:${(PRIVACY.items.find((x) => x.t === to[0][2]) || { lines: [] }).lines.length}`; }).join(","),
  PV_OLD_NAMES.map((t) => `${PV_1115[t].length}:1:${PV_1115[t].length}`).join(","));
eq("개인정보 D11: 2026-11-15 판과 줄마다 숫자 · 기간 단위 · 업체 이름 · 'IP 주소' · '사업자등록증' 이 같다(뜻 같음 — 짝으로 대조)",
  PV_LINE_MAP.map(([, , n, j]) => pvFacts(pvNew(n, j) || "?")).join(" / "), PV_LINE_MAP.map(([o, i]) => pvFacts(PV_1115[o][i])).join(" / "));
eq("개인정보 D11: 줄 글이 실제로 바뀌었다(위 대조가 같은 글끼리 맞다고 하지 않게 — 검사 자체 확인)",
  PRIVACY.items.flatMap((x) => x.lines).join("/") !== PRIVACY_2026_11_15.flat().join("/"), true);

/* ── 법률 글의 화면 글 규칙(2026-11-15 사용자 지시 '약관 본문도 같은 규칙으로' — CLAUDE.md '화면 글 규칙') ──
   화면에 보이는 글(약관 전문 · 처리방침 전문 · 개인정보 동의서 · 동의 창 요약)에 문장을 잇는 '—' 가 없고 '배송한 달' · '바뀌다' 꼴이 없다.
   예외: 대괄호 표지('[서버 계획 — 출시 때 확인]' · '[회사 정보 — 게시본에서 채움: 상호]' 등 — 게시 전에 지우거나 채우는 내부 표지이고
   legal-doc.js 가 회사 정보 표지 글자를 그대로 찾는다)는 걷어 내고 본다. 처리방침 표(예전 제5조 ② dash 꼴 — 2026-11-28 재구성 뒤 제4조 ② 는 colon 꼴)의 칸 구분은 build-legal 이 세 칸으로
   나눠 글에 남지 않으므로 표 칸 글자도 그대로 본다(2026-11-28 표로 옮긴 딸린 줄 · 표 뒤 줄도 본다). 지난 판(TERMS_PAST — 2026-11-30 · 2026-11-28 · 2026-11-15 · 2026-11-12 판)은
   그때 글을 얼린 사본이라 보지 않는다.
   알림톡 템플릿 본문(명세 9.4)은 이 규칙 밖이다. */
const legalTexts = (doc) => [
  ...(doc.chapters || []).map((c) => c.title),
  ...(doc.preface || []),
  ...doc.articles.flatMap((a) => [a.title, ...a.paras.flatMap((p) => [
    p.text, ...p.items.map((it) => it.text), ...(p.table ? [...p.table.head, ...p.table.rows.flat()] : []),
    /* 2026-11-28 표로 옮긴 딸린 줄(table.notes)과 표 뒤 줄(after)도 화면에 보인다 */
    ...(p.table && p.table.notes ? Object.values(p.table.notes).flat() : []), ...(p.after || []).map((it) => it.text),
  ])]),
  ...doc.buchik,
];
const shownLegal = [
  ...legalTexts(TERMS_DOC),
  ...legalTexts(PRIVACY_POLICY_DOC),
  PRIVACY.title, ...PRIVACY.items.flatMap((x) => [x.t, ...x.lines]),
  ...TERMS_SUMMARY.flatMap((s) => [s.title, s.text, s.ref]),
];
const unmark = (t) => { let s = t, prev; do { prev = s; s = s.replace(/\[[^[\]]*\]/g, ""); } while (s !== prev); return s; };
const EM_DASH = /[—―]/;
const offenders = (test) => shownLegal.filter(test).map((t) => t.slice(0, 48)).join(" | ");
eq("화면 글 규칙: 법률 글에 문장을 잇는 '—' 가 없다(대괄호 표지는 걷고 본다)", offenders((t) => EM_DASH.test(unmark(t))), "");
eq("화면 글 규칙: 표지를 걷는 검사가 맞다(검사 자체 확인)",
  [unmark("[서버 계획 — 출시 때 확인] 글"), unmark("[운영자가 정할 것: 업체 이름](국내 업체)"), unmark("[서버 계획 — 출시 때 확인: [가] 나]")].join("|"), " 글|(국내 업체)|");
eq("화면 글 규칙: 표지 밖의 '—' 는 잡는다(검사 자체 확인)", EM_DASH.test(unmark("[서버 계획] 가 — 나")), true);
eq("화면 글 규칙: '배송한 달' 이 없다(→ '배송완료 기준 달')", offenders((t) => t.includes("배송한 달")), "");
eq("화면 글 규칙: '바뀌다' 꼴이 없다(→ '변경되다')", offenders((t) => /바뀌|바뀐|바뀔|바뀝|바뀜/.test(t)), "");
eq("화면 글 규칙: 표 칸 글자에 '—' 가 없다(처리방침 제4조 ② — 검사가 칸 글자를 본다)",
  (() => { const p = ppArt(4).paras.find((x) => x.n === "②"); return p && p.table ? [...p.table.head, ...p.table.rows.flat()].some((c) => EM_DASH.test(c)) : null; })(), false);
/* 2026-12-15(같은 날 — 사용자 '네, 맞춰 고치기'): 약관이 인용하는 포털 화면 낱말을 지금 화면 글에 맞췄다. 예전 ''배송완료 기준 달'' · ''정산 달'' →
   ''배송완료 기준''(거래명세서 화면의 연도 옆 글자 · 동의 창 '귀속 · 배송완료 기준'). 인용은 화면에 실제로 있는 글자여야 한다 — 화면 코드를 함께 본다. */
const quoteArt = (no) => JSON.stringify(TERMS_DOC.articles.find((a) => a.no === no) || {});
eq("약관의 화면 낱말 인용: 제2조 9호 '포털 화면에서는 '배송완료 기준'으로 표시한다' · 제27조 ① '(포털 화면의 '배송완료 기준')'",
  [quoteArt(2).includes("포털 화면에서는 '배송완료 기준'으로 표시한다."), quoteArt(27).includes("귀속월(포털 화면의 '배송완료 기준')의 정산에 포함된다.")].join(","), "true,true");
eq("약관의 화면 낱말 인용: 옛 인용 '배송완료 기준 달' · '정산 달' 이 전문 · 요약 어디에도 없다", termsTexts.filter((t) => /배송완료 기준 달|정산 달/.test(t)).length, 0);
const INVOICE_PAGE = readFileSync(fileURLToPath(new URL("../js/pages/invoice.js", import.meta.url)), "utf8");
eq("약관의 화면 낱말 인용: 인용한 글자 '배송완료 기준' 이 포털 거래명세서 화면 코드에 있다(화면 글을 바꾸면 약관 인용도 함께)",
  [INVOICE_PAGE.includes("<span>배송완료 기준</span>"), INVOICE_PAGE.includes("귀속 · 배송완료 기준")].join(","), "true,true");
eq("약관의 화면 낱말 인용: 2026-12-01 판에는 옛 인용이 그대로 있다(얼린 사본 — 검사 자체 확인)",
  JSON.stringify((TERMS_PAST.find((p) => p.ver === "2026-12-01") || { doc: {} }).doc).includes("'배송완료 기준 달' 또는 '정산 달'이라고도 한다"), true);
/* 2026-12-15 본문 용어 정비 — 정의어 '닫힌 달' → '종결된 월'(제2조 ① 제19호 · 제17조 ③ 제3호 · 제27조 ③ 제1호 · 제2호) · '거래명세서를 발급하지 않는 달' → '… 월'
   (제2조 ① 제12호 · 제19호). 정의어는 쓰는 곳을 함께 바꿔야 한다 — 옛 꼴이 하나라도 남으면 정의 없는 낱말이 된다. 화면 낱말 인용도 같은 날 '배송완료 기준' 으로 맞췄다(위). */
const artJson = (no) => JSON.stringify(TERMS_DOC.articles.find((a) => a.no === no) || {});
eq("용어 정비: 정의어 '종결된 월' 이 정의(제2조)와 쓰는 곳(제17조 · 제27조)에 있다", [2, 17, 27].map((no) => artJson(no).includes("종결된 월")).join(","), "true,true,true");
eq("용어 정비: 옛 정의어 '닫힌 달' · '발급하지 않는 달' 이 보이는 법률 글 어디에도 없다", offenders((t) => /닫힌 달|발급하지 않는 달/.test(t)), "");
/* 2026-12-17 제목 · 이름 정비 — 정의어 '거래명세서를 발급하지 않는 월' → '거래명세서 미발급 월'(제2조 ① 제12호 정의 · 제19호가 쓴다). 정의어는 정의와 쓰는 곳을 함께. */
eq("이름 정비: 정의어 '거래명세서 미발급 월' 이 제2조에 두 번(제12호 정의 · 제19호) 있고 옛 정의어가 보이는 법률 글 어디에도 없다",
  [artJson(2).split("'거래명세서 미발급 월'").length - 1, artJson(2).includes("'거래명세서 미발급 월'이란"), offenders((t) => t.includes("발급하지 않는 월'"))].join(","), "2,true,");
/* '달' 을 '월' 로 — 낱말 '달' 이 남았는지 본다(화면 낱말 인용 ''배송완료 기준 달'' · ''정산 달'' 도 같은 날 걷어 예외가 없다).
   낱말 첫 글자가 '달' 인 것만 잡는다(앞 글자가 한글이 아님 — '전달' 은 걸리지 않는다) · '달리 · 달라 · 달성 · 달하다 · 달력' 같은 다른 낱말은 뺀다. */
const DAL_WORD = /(^|[^가-힣])달(?![리라성하한할력러려])/;
eq("용어 정비: 낱말 '달' 이 약관 · 처리방침 · 동의서 · 요약에 없다(→ '월' · 예외 없음)", offenders((t) => DAL_WORD.test(t)), "");
eq("용어 정비: 낱말 검사가 '달' 을 잡고 낱말 속 글자는 잡지 않는다(검사 자체 확인)",
  [DAL_WORD.test("그 달에도 적용한다"), DAL_WORD.test("다음 달 정산"), DAL_WORD.test("포털 화면의 '배송완료 기준 달'"), DAL_WORD.test("정보를 전달한다"), DAL_WORD.test("이와 달리 정한다"), DAL_WORD.test("포털 화면의 '배송완료 기준'")].join(","), "true,true,true,false,false,false");

/* ── 약관 지난 판(js/data/terms-past.js — 판이 오를 때마다 그때 글을 얼렸다 · 최근 판이 앞) ──
   2026-11-15 본문 글 손질로 2026-11-12 판을, 2026-11-28 조 제목 · 낱말 손질(카피 전면 점검 — 뜻 같음)로 2026-11-15 판을,
   2026-11-30 운영자 답(제29조 ④ 둘째 마디 삭제 · 제38조 ② '다를 수 있다' — 뜻이 바뀌는 개정)으로 2026-11-28 판을,
   2026-12-01 운영자 답(제17조 ④ 주문 접수 불가 안내를 알림톡 발송에서 전화 안내로 · 제12조 ④ · 제24조 ① 제3호 — 뜻이 바뀌는 개정)으로 2026-11-30 판을,
   2026-12-15 본문 용어 정비(사용자 규칙 'B2B 실무용 톤앤매너' · 수정안 191곳 적용 — 뜻 같음 · 제28조 ② ④ ⑥ 의 낱말 포함)로 2026-12-01 판을,
   2026-12-17 제목 · 이름 정비(사용자 지적 — 낱말만 바꿔 끼워 풀어 쓴 꼴이 남은 제목 · 정의어 · 항목명을 간결한 명사구로 · 뜻 같음)로 2026-12-15 판을 얼렸다.
   거래처의 동의 기록(termsVersion)이 가리키는 글을 읽는 화면 '이전 약관 보기' 에서 그대로 볼 수 있어야 한다. 가장 오래된 판이 '최초 약관' 이다. */
const ymdNext = (iso) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(y, m - 1, d + 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const EMPTY_PAST = { doc: { articles: [], chapters: [], buchik: [] } };
const pastOf = (ver) => TERMS_PAST.find((p) => p.ver === ver) || EMPTY_PAST;
const past1215 = pastOf("2026-12-15");
const past1201 = pastOf("2026-12-01");
const past1130 = pastOf("2026-11-30");
const past1128 = pastOf("2026-11-28");
const past1115 = pastOf("2026-11-15");
const past1112 = pastOf("2026-11-12");
eq("약관 지난 판: 2026-12-15 판 · 2026-12-01 판 · 2026-11-30 판 · 2026-11-28 판 · 2026-11-15 판 · 2026-11-12 판 여섯(최근 판이 앞) · 적용 기간",
  TERMS_PAST.map((p) => `${p.ver}:${p.from}~${p.to}`).join(","), "2026-12-15:2026-12-15~2026-12-16,2026-12-01:2026-12-01~2026-12-14,2026-11-30:2026-11-30~2026-11-30,2026-11-28:2026-11-28~2026-11-29,2026-11-15:2026-11-15~2026-11-27,2026-11-12:2026-11-12~2026-11-14");
eq("약관 지난 판: 지금 판은 2026-12-17 부터(맨 앞 지난 판 2026-12-15 가 2026-12-16 까지 · 빈 날 없이 잇는다)",
  `${TERMS_VERSION}:${ymdNext((TERMS_PAST[0] || {}).to || "2000-01-01")}`, "2026-12-17:2026-12-17");
eq("약관 지난 판: 본문이 비어 있지 않다(판마다 조 40 · 장 7 · 부칙 2 · 시행일)",
  TERMS_PAST.map((p) => `${p.doc.articles.length}·${p.doc.chapters.length}·${p.doc.buchik.length}·${p.doc.effective}`).join(","), "40·7·2·2026-10-31,40·7·2·2026-10-31,40·7·2·2026-10-31,40·7·2·2026-10-31,40·7·2·2026-10-31,40·7·2·2026-10-31");
eq("약관 지난 판: 판마다 다음 판의 전날까지 적용(빈 날이 없다 — 맨 앞 판은 지금 판의 전날까지)",
  TERMS_PAST.every((p, i) => p.from === p.ver && ymdNext(p.to || "2000-01-01") === (i === 0 ? TERMS_VERSION : TERMS_PAST[i - 1].ver)), true);
eq("약관 지난 판: 가장 오래된 판(맨 끝 — 화면의 '최초 약관')이 2026-11-12 판이다", (TERMS_PAST[TERMS_PAST.length - 1] || {}).ver, "2026-11-12");
eq("약관 지난 판: 2026-11-12 판은 그때 글을 얼린 사본이다(2026-11-15 손질 전 '배송한 달')",
  past1112.doc !== TERMS_DOC && JSON.stringify(past1112.doc).includes("배송한 달") && !JSON.stringify(TERMS_DOC).includes("배송한 달"), true);
eq("약관 지난 판: 2026-11-15 판은 지금 본문이 아니다(2026-11-28 손질 전 옛 제목 '이용계약이 맺어지는 때' · 지금 본문에는 '맺어' 가 없다)",
  past1115.doc !== TERMS_DOC && JSON.stringify(past1115.doc).includes("이용계약이 맺어지는 때") && !JSON.stringify(TERMS_DOC).includes("맺어"), true);
eq("약관 지난 판: 2026-11-15 판에는 '배송한 달' 이 없다(그 판의 손질 결과 그대로 얼렸다)", JSON.stringify(past1115.doc).includes("배송한 달"), false);
/* 2026-12-15 본문 용어 정비가 처음으로 정산 조항(제28조)의 낱말을 바꿨다(사용자 '191곳 적용' — ② ④ ⑥ · 수정안 L082~L085).
   지난 판 다섯(2026-12-01 판까지)의 제28조는 서로 같고, 지금 판은 ② ④ ⑥ 만 다르며 그 세 항도 숫자 · 시각 · 항 번호는 같다. */
const settleOf = (doc) => doc.articles.find((a) => a.title === SETTLEMENT_ARTICLE_TITLE);
const settle1201 = settleOf(past1201.doc) || { paras: [] };
const upTo1201 = TERMS_PAST.filter((p) => p.ver <= "2026-12-01");
eq("약관 지난 판: 2026-12-01 판까지의 손질 · 개정은 정산 조항(제28조)을 건드리지 않았다(2026-12-01 판까지 다섯 판의 제28조가 같다)",
  upTo1201.length === 5 && upTo1201.every((p) => JSON.stringify(settleOf(p.doc)) === JSON.stringify(settle1201)) && settle1201.paras.length === 6, true);
eq("약관 제28조: 2026-12-17 정비는 ③ 의 한 낱말만 바꿨다(2026-12-15 판과 ③ 만 다르고 '기한 전일' 을 '기한 전날' 로 되돌리면 글자 그대로)",
  [(settleArt ? settleArt.paras : []).filter((p, i) => JSON.stringify(p) !== JSON.stringify((settleOf(past1215.doc) || { paras: [] }).paras[i])).map((p) => p.n).join(""),
    JSON.stringify(settleArt).split("제2항 기한 전일").join("제2항 기한 전날") === JSON.stringify(settleOf(past1215.doc)), TERMS_PAST.length].join(","), "③,true,6");
eq("약관 제28조: 지금 판은 2026-12-01 판과 ② ③ ④ ⑥ 만 다르다(① ⑤ 는 글자 그대로 — ② ④ ⑥ 은 2026-12-15 용어 정비 · ③ 은 2026-12-17 '전일')",
  (settleArt ? settleArt.paras : []).filter((p, i) => JSON.stringify(p) !== JSON.stringify(settle1201.paras[i])).map((p) => p.n).join(""), "②③④⑥");
const numsOf = (t) => (t.match(/\d+(?::\d+)?/g) || []).join(",");
eq("약관 제28조: 여섯 항의 숫자 · 시각이 2026-12-01 판과 같다(발급일 범위 · 마감 · 최소 3일 · 항 번호 인용 — 뜻 같음)",
  (settleArt ? settleArt.paras : []).map((p) => numsOf(p.text)).join(" / "), settle1201.paras.map((p) => numsOf(p.text)).join(" / "));
eq("약관 제28조: 바뀐 낱말 여덟을 되돌리면 2026-12-01 판 글자 그대로다(② 통지하여야 · 후 · 수정한다 · 확보되도록 · 선택한다 · ③ 전일 · ④ 수정한 · ⑥ 익월)",
  (() => {
    const back = { "②": [["회사에 통지하여야 하며", "회사에 알려야 하며"], ["확인한 후 명세서를 수정한다", "확인한 뒤 명세서를 고친다"], ["3일 이상이 확보되도록", "3일 이상이 남도록"], ["거래처가 선택한다", "거래처가 정한다"]],
      "③": [["제2항 기한 전일", "제2항 기한 전날"]], "④": [["수정한 경우 수정한 금액", "고친 경우 고친 금액"]], "⑥": [["익월 정산에 반영한다", "다음 달 정산에 반영한다"]] };
    return (settleArt ? settleArt.paras : []).every((p, i) => (back[p.n] || []).reduce((t, [now, was]) => t.split(now).join(was), p.text) === settle1201.paras[i].text);
  })(), true);
/* 2026-11-28 판은 커밋 028f4b31 의, 2026-11-30 판은 커밋 638e3b85 의 js/data/terms.js '@generated' 칸(TERMS_DOC)을 한 글자도 고치지 않고 얼린 것이다 —
   그 칸을 JSON 으로 만든 sha256 을 적어 둔다(얼린 뒤 손으로 고치면 이 값이 달라진다). 2026-11-28 판과 2026-11-30 판은 2026-11-30 에 고친 두 항
   (제29조 ④ · 제38조 ②)만, 2026-11-30 판과 지금 판은 2026-12-01 에 고친 세 곳(제12조 ④ · 제17조 ④ · 제24조 ① 제3호)만 다르다. */
const sha = (o) => createHash("sha256").update(JSON.stringify(o)).digest("hex");
eq("약관 지난 판: 2026-11-28 판 본문 = 커밋 028f4b31 의 TERMS_DOC 그대로(sha256)", sha(past1128.doc), "a145bfc1b90db0c1f82a3b5ab7a4c79ea28deda2e72fde3c14c35007d0c4aea2");
eq("약관 지난 판: 2026-11-30 판 본문 = 커밋 638e3b85 의 TERMS_DOC 그대로(sha256)", sha(past1130.doc), "5cd7f1372371c4bd1b3c84fbe8d166f826120270717cef083dd90b462537e5eb");
eq("약관 지난 판: 2026-12-01 판 본문 = 커밋 dd1ff3ed 의 TERMS_DOC 그대로(sha256)", sha(past1201.doc), "b079e5ecf0c34eddae43d4fe1df2e9f9afffca53ba33c61de0fd4dce33856f52");
eq("약관 지난 판: 2026-12-15 판 본문 = 커밋 a0f1dcbc 의 TERMS_DOC 그대로(sha256)", sha(past1215.doc), "8e6922a4b971efc06d84928483d77abf6c536403ff07d35f87b6eac9b29facf6");
eq("약관 지난 판: 얼린 판은 지금 본문과 다른 사본이다(sha256 이 다르다 — 위 대조가 지금 본문끼리 맞다고 하지 않게 · 검사 자체 확인)",
  [sha(past1215.doc) !== sha(TERMS_DOC), past1215.doc !== TERMS_DOC, sha(past1201.doc) !== sha(past1215.doc), sha(past1128.doc) !== sha(past1130.doc), sha(past1130.doc) !== sha(past1201.doc)].join(","), "true,true,true,true,true");
const paraDiff = (a, b) => a.articles.flatMap((x) => { const y = b.articles.find((z) => z.no === x.no) || { paras: [] };
  return x.paras.filter((pp, i) => JSON.stringify(pp) !== JSON.stringify(y.paras[i])).map((pp) => `${x.no}${pp.n}`).concat(JSON.stringify({ ...x, paras: 0 }) === JSON.stringify({ ...y, paras: 0 }) && x.paras.length === (y.paras || []).length ? [] : [`${x.no}조`]); });
const sameFrame = (a, b) => JSON.stringify([a.chapters, a.buchik, a.effective]) === JSON.stringify([b.chapters, b.buchik, b.effective]);
eq("약관 지난 판: 2026-11-28 판과 2026-11-30 판은 제29조 ④ · 제38조 ② 만 다르다(장 · 부칙 · 시행일은 같다)",
  `${paraDiff(past1128.doc, past1130.doc).join("·")}|${sameFrame(past1128.doc, past1130.doc)}`, "29④·38②|true");
eq("약관 지난 판: 2026-11-30 판과 2026-12-01 판은 제12조 ④ · 제17조 ④ · 제24조 ① 만 다르다(2026-12-01 의도한 세 곳 · 장 · 부칙 · 시행일은 같다)",
  `${paraDiff(past1130.doc, past1201.doc).join("·")}|${sameFrame(past1130.doc, past1201.doc)}`, "12④·17④·24①|true");
eq("약관 지난 판: 차이 검사가 다른 항을 잡는다(검사 자체 확인 — 같은 본문끼리는 비고 · 2026-11-28 판과 2026-12-01 판은 다섯 곳)",
  `${paraDiff(TERMS_DOC, TERMS_DOC).length}|${paraDiff(past1128.doc, past1201.doc).join("·")}`, "0|12④·17④·24①·29④·38②");
/* 2026-12-15 본문 용어 정비(뜻 같음) — 2026-12-01 판과 2026-12-15 판(얼린 사본 — 2026-12-17 부터는 지금 판이 아니다): 장 · 부칙 · 시행일이 같고 · 조 제목은 제37조만 다르고 · 항 · 호 짜임(항 번호 · 중요 번호 ·
   호 종류와 번호)이 조마다 같고 · 바뀐 항은 78개이며 · 숫자가 달라진 항은 한글 수를 숫자로 적은 네 항뿐이다(한 달 → 1개월 · 한 명도 → 1명도 · 한 번 → 1회 · 한 번만 → 1회만). */
const frameOf = (a) => a.paras.map((p) => `${p.n}${p.imp}:${p.items.map((it) => it.k + (it.n || "")).join("")}`).join("|");
const paraText = (p) => [p.text, ...p.items.map((it) => it.text)].join(" ");
const artOf = (doc) => (no) => doc.articles.find((a) => a.no === no) || { title: "", paras: [] };
const art1215 = artOf(past1215.doc);
const curArt = artOf(TERMS_DOC);
eq("용어 정비(2026-12-15 판): 2026-12-01 판과 장 · 부칙 · 시행일이 같다", sameFrame(past1201.doc, past1215.doc), true);
eq("용어 정비: 조 제목은 제37조만 다르다('다른 사람의 정보' → '타인의 정보')",
  past1201.doc.articles.filter((a) => a.title !== art1215(a.no).title).map((a) => `${a.no}:${a.title}→${art1215(a.no).title}`).join(","), "37:다른 사람의 정보→타인의 정보");
eq("용어 정비: 조마다 항 · 호 짜임(항 번호 · 중요 번호 · 호 종류와 번호)이 2026-12-01 판과 같다",
  past1201.doc.articles.filter((a) => frameOf(a) !== frameOf(art1215(a.no))).map((a) => a.no).join(","), "");
eq("용어 정비: 글자가 바뀐 항은 79개(수정안 78 + 같은 날 화면 낱말 인용을 맞춘 제27조 ① · 조 제목만 바뀐 제37조는 '37조' 로 따로 센다)",
  paraDiff(past1201.doc, past1215.doc).filter((x) => !x.endsWith("조")).length + "|" + paraDiff(past1201.doc, past1215.doc).filter((x) => x.endsWith("조")).join("·") + "|" + paraDiff(past1201.doc, past1215.doc).includes("27①"), "79|37조|true");
eq("용어 정비: 숫자가 달라진 항은 한글 수를 숫자로 적은 네 항뿐이다(제3조 ② 1개월 · 제16조 ③ 1명 · 제23조 ② 1회 · 제24조 ② 1회 — 그 밖의 숫자 · 기한 · 금액은 그대로)",
  past1201.doc.articles.flatMap((a) => a.paras.map((p, i) => [`${a.no}${p.n}`, (paraText(p).match(/\d+/g) || []).join(","), (paraText(art1215(a.no).paras[i] || { text: "", items: [] }).match(/\d+/g) || []).join(",")]))
    .filter(([, was, now]) => was !== now).map(([at, was, now]) => `${at}:${was}→${now}`).join(" | "),
  "3②:→1 | 16③:→1 | 23②:38→1,38 | 24②:→1");
eq("용어 정비: 그 네 항의 한글 수(2026-12-01 판 '한 달' · '한 명도' · '한 번' · '한 번만' → 2026-12-15 판 '1개월' · '1명도' · '1회' · '1회만')",
  [[3, "②", "한 달", "1개월"], [16, "③", "한 명도", "1명도"], [23, "②", "한 번", "1회"], [24, "②", "한 번만", "1회만"]]
    .map(([no, n, was, now]) => {
      const textOf = (doc) => (((doc.articles.find((a) => a.no === no) || { paras: [] }).paras.find((p) => p.n === n)) || { text: "" }).text;
      return textOf(past1201.doc).includes(was) && textOf(past1215.doc).includes(now) && !textOf(past1215.doc).includes(was);
    }).join(","), "true,true,true,true");
/* ── 2026-12-17 제목 · 이름 정비(사용자 지적 '안내가 도달하지 않은 월의 자동 동의 => 자동 동의 안내 미도달 / 수정 마감 후에 통지한 오류의 처리 =>
   동의 마감된 후 발생한 문제 / 기타 등등') ── 2026-12-15 정비는 낱말만 바꿔 끼워 풀어 쓴 꼴(관형절 · '의' 사슬)의 제목 · 이름이 남았다.
   제목 · 정의어 · 항목명을 간결한 명사구로 고쳤다(뜻 같음). 2026-12-15 판과 지금 판: 장 · 부칙 · 시행일 · 조마다 항 · 호 짜임 · 모든 항의 숫자가 같고,
   조 제목은 제25조 · 제38조만, 글자가 바뀐 항은 아홉뿐이다. */
eq("이름 정비: 2026-12-15 판과 장 · 부칙 · 시행일이 같다", sameFrame(past1215.doc, TERMS_DOC), true);
eq("이름 정비: 조 제목은 제25조 · 제38조만 다르다",
  past1215.doc.articles.filter((a) => a.title !== curArt(a.no).title).map((a) => `${a.no}:${a.title}→${curArt(a.no).title}`).join(","),
  "25:접수한 주문의 수정 및 취소→주문의 수정 및 취소,38:로그인 없이 열람할 수 있는 링크→비로그인 열람 링크");
eq("이름 정비: 조마다 항 · 호 짜임(항 번호 · 중요 번호 · 호 종류와 번호)이 2026-12-15 판과 같다",
  past1215.doc.articles.filter((a) => frameOf(a) !== frameOf(curArt(a.no))).map((a) => a.no).join(","), "");
eq("이름 정비: 글자가 바뀐 항은 열셋(제목 · 항목명 아홉: 제2조 ① · 제4조 ③ · 제11조 ② · 제16조 ④ · 제17조 ③ · 제21조 ① ② ③ · 제23조 ④ + 알림 이름 · '전일' 넷: 제12조 ③ · 제24조 ① · 제28조 ③ · 제31조 ③) · 조 제목 둘",
  paraDiff(past1215.doc, TERMS_DOC).join("·"), "2①·4③·11②·12③·16④·17③·21①·21②·21③·23④·24①·25조·28③·31③·38조");
eq("이름 정비: 숫자가 달라진 항이 없다(기한 · 금액 · 조 번호 인용 그대로 — 뜻 같음)",
  past1215.doc.articles.flatMap((a) => a.paras.map((p, i) => [`${a.no}${p.n}`, (paraText(p).match(/\d+/g) || []).join(","), (paraText(curArt(a.no).paras[i] || { text: "", items: [] }).match(/\d+/g) || []).join(",")]))
    .filter(([, was, now]) => was !== now).map(([at]) => at).join(" | "), "");
const para43 = ((curArt(4).paras.find((p) => p.n === "③")) || { text: "" }).text;
eq("이름 정비: 요약 제목 일곱(② ③ ④ ⑦ 을 간결한 명사구로)", TERMS_SUMMARY.map((x) => x.title).join("|"),
  "자동 동의|안내 미도달 시 자동 동의|수정 마감 후 오류 처리|정산 대상 주문|취소 수수료|탈퇴 조건|회사의 책임 범위");
eq("이름 정비: 요약 제목 = 약관 제4조 ③ 이 부르는 이름(제목 + 괄호 속 조 · 항이 그 항에 글자 그대로 있다)",
  TERMS_SUMMARY.map((x) => para43.includes(`${x.title}(${x.ref})`)).join(","), "true,true,true,true,true,true,true");
eq("이름 정비: 요약의 글(text)은 ② '동의 마감 전일 안내' · ③ '(동의 마감 전일 10:00)' 두 낱말만 2026-12-15 판 때와 다르다(되돌리면 일곱 글의 sha256 이 같다)",
  [sha(TERMS_SUMMARY.map((x) => [x.n, x.ref, x.art, x.text.split("동의 마감 전일 안내가").join("동의 마감 전날 안내가").split("(동의 마감 전일 10:00)").join("(동의 마감 전날 10:00)")])),
    TERMS_SUMMARY.filter((x) => x.text.includes("전일")).map((x) => x.n).join("")].join("|"), "7dac8129668385212ece5051562fb6b7f4b7d3555d7da394ba10732daa71d2ae|②③");
/* 제목 · 이름은 풀어 쓴 꼴(관형절 '…하지 않은' · '…한 …의' · '…지는' · 조사 '…에' · '후에')로 쓰지 않는다 */
const LOOSE_NAME = /(않은|않는|없는|있는|지는|된 |한 |에 |에서의|후에)/;
eq("이름 정비: 요약 제목에 풀어 쓴 꼴이 없다", TERMS_SUMMARY.filter((x) => LOOSE_NAME.test(x.title + " ")).map((x) => x.n).join(""), "");
eq("이름 정비: 풀어 쓴 꼴 검사가 옛 제목 넷을 잡는다(검사 자체 확인)",
  ["안내가 도달하지 않은 월의 자동 동의", "수정 마감 후에 통지한 오류의 처리", "배송완료된 주문만 정산에 포함", "회사가 책임지는 범위", "정산 대상 주문"].map((t) => LOOSE_NAME.test(t + " ")).join(","), "true,true,true,true,false");
eq("이름 정비: 요약 ② 제목이 다른 알림의 이름 '자동 동의 안내' 와 겹치지 않는다(자동 동의가 된 뒤 보내는 알림 — 제12조 ③ · 제29조 ⑨)",
  [TERMS_SUMMARY[1].title.includes("자동 동의 안내"), JSON.stringify(curArt(29)).includes("자동 동의 안내를 발송하여")].join(","), "false,true");
eq("이름 정비: 요약 ③ 제목이 '수정 마감' 을 말한다(조항은 수정 마감 후 · 동의 마감 전에 통지한 오류 — '동의 마감 후' 가 아니다)",
  [TERMS_SUMMARY[2].title.includes("수정 마감 후"), TERMS_SUMMARY[2].text.includes("수정 마감(동의 마감 전일 10:00) 후 동의 마감 전에 명세서의 오류를 통지한 경우")].join(","), "true,true");
eq("이름 정비: 제21조 ① 항목명 셋 · 제17조 ③ 제1호가 같은 이름을 쓰고 옛 이름이 약관 어디에도 없다",
  [["배송 불가 지역: ", "반입 상품 제한 장소·지역: ", "추가 배송비 부과 지역: "].every((t) => JSON.stringify(curArt(21)).includes(t)),
    JSON.stringify(curArt(17)).includes("제21조에 따른 배송 불가 지역의 주문"),
    termsTexts.filter((t) => /배송할 수 없는 지역|반입할 수 있는 상품이 정해진|추가 배송비가 부과되는 지역/.test(t)).length].join(","), "true,true,0");
eq("이름 정비: 2026-12-15 판에는 옛 이름이 그대로 있다(얼린 사본 — 검사 자체 확인)",
  [JSON.stringify(past1215.doc).includes("안내가 도달하지 않은 월의 자동 동의(제29조 제11항)"), JSON.stringify(past1215.doc).includes("'거래명세서를 발급하지 않는 월'이란"), art1215(38).title].join(","),
  "true,true,로그인 없이 열람할 수 있는 링크");
eq("이름 정비: 처리방침도 같은 이름 '비로그인 열람 링크' 를 쓴다(머리말 · 제1조 ② · 제11조 ② · 제15조 제목) · 옛 이름이 보이는 법률 글 어디에도 없다",
  [PRIVACY_POLICY_DOC.preface.some((t) => t.includes("비로그인 열람 링크(제15조)의 열람자")), JSON.stringify(ppArt(1)).includes("비로그인 열람 링크(제15조)"),
    JSON.stringify(ppArt(11)).includes("링크 보호: 비로그인 열람 링크는"), (ppArt(15) || {}).title, offenders((t) => t.includes("로그인 없이 열람할 수 있는 링크"))].join(","),
  "true,true,true,비로그인 열람 링크,");
eq("이름 정비: 처리방침 항목명(제3조 ① ② · 제15조 ①)과 제4조 ② 표의 구분 칸을 간결한 명사구로",
  [["담당자 정보 복사: ", "자동 수집: ", "회사 직접 등록 거래처: ", "전화·카카오톡 접수 주문서: "].every((t) => JSON.stringify(ppArt(3)).includes(t)),
    ["해당 월 정산 대상 주문(배송완료 주문): ", "해당 월 취소 수수료 내역: "].every((t) => JSON.stringify(ppArt(15)).includes(t)),
    (((ppArt(4).paras.find((x) => x.n === "②") || {}).table || { rows: [] }).rows.map((r) => r[0]).filter((c) => ["개인사업자 거래처의 대표자", "법인 거래처의 대표자", "회사 직접 등록 거래처의 정산·회계 담당자(최초 로그인·동의 전)", "금액 반환 대상 거래처(개인사업자인 경우 그 사업자 본인)", "법령상 보존 기록", "가입 신청자 본인(가입 시 입력한 담당자로서 최초의 정산·회계 담당자)"].includes(c)).length)].join(","),
  "true,true,6");
eq("이름 정비: 동의서는 손대지 않았다(판 2026-12-15 그대로 — 처리방침이 동의서와 글자를 맞춘 줄도 그대로)", PRIVACY_VERSION, "2026-12-15");
/* 같은 날 사용자 '알림 이름도 바꾸기' — '입금 기한 지남 안내' → '입금 기한 경과 안내' · '동의 마감 전날 안내'(관리자 화면 '마감 하루 전 안내') → '동의 마감 전일 안내'.
   이름과 낱말을 맞추려고 시간 낱말 '전날' 도 '전일' 로('익일' 의 짝 — 제2조 ① 제18호 · 제28조 ③ · 요약 ③). 약관 · 처리방침 · 관리자 화면이 같은 이름을 쓴다.
   알림톡 템플릿(명세 9.4)의 이름 · 본문은 손대지 않았다. 판은 2026-12-17 그대로다(같은 날 다시 손봄). */
eq("알림 이름: 약관 제12조 ③ · 제24조 ① · 제31조 ③ 이 '입금 기한 경과 안내', 제12조 ③ · 제24조 ① 이 '동의 마감 전일 안내' 를 쓴다",
  [[12, 24, 31].map((no) => JSON.stringify(curArt(no)).includes("입금 기한 경과 안내")).join(""), [12, 24].map((no) => JSON.stringify(curArt(no)).includes("동의 마감 전일 안내")).join(""),
    JSON.stringify(curArt(2)).includes("'수정 마감'이란 동의 마감 전일 10:00를 말하며")].join(","), "truetruetrue,truetrue,true");
eq("알림 이름: 옛 이름('입금 기한 지남 안내' · '동의 마감 전날 안내' · '마감 하루 전 안내')과 낱말 '전날' 이 보이는 법률 글 어디에도 없다",
  offenders((t) => /입금 기한 지남 안내|마감 전날 안내|마감 하루 전 안내|전날/.test(t)), "");
const SCREEN_SRC = ["../js/pages/admin-settlement.js", "../js/util/settle-dialogs.js", "../js/pages/admin-orders.js"].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8"));
eq("알림 이름: 관리자 화면(정산회계 진행 기록 · 발급 처리 · 입금 확인 창 · 주문 상세 확인 창)이 약관과 같은 이름을 쓴다(옛 이름 없음)",
  [SCREEN_SRC[0].includes("동의 마감 전일 안내가 도달하지 않았습니다"), SCREEN_SRC[0].includes("입금 기한 경과 안내 발송"), SCREEN_SRC[1].includes("입금 기한 경과 안내"), SCREEN_SRC[2].includes("동의 마감 전일 안내가 최종 금액으로 발송됩니다"),
    SCREEN_SRC.some((t) => /입금 기한 지남 안내|마감 하루 전 안내|마감 전날 안내/.test(t))].join(","), "true,true,true,true,false");
eq("알림 이름: 2026-12-15 판에는 옛 이름 · '전날' 이 그대로 있다(얼린 사본 — 검사 자체 확인)",
  [JSON.stringify(art1215(12)).includes("동의 마감 전날 안내(제28조 제3항의 안내)"), JSON.stringify(art1215(31)).includes("입금 기한 지남 안내를 발송한다"), JSON.stringify(art1215(28)).includes("제2항 기한 전날")].join(","), "true,true,true");
eq("약관 지난 판: 판 목록의 '바뀐 점' 글이 있다(지금 판 TERMS_NOTE · 지난 판 note — 운영자 확인 전 초안)",
  [TERMS_NOTE, ...TERMS_PAST.map((p) => p.note)].every((t) => typeof t === "string" && t.length > 0), true);

/* ── 2026-11-28 카피 전면 점검(사용자 지시 '처음 만든 판 > 최초 약관 / 개인정보를 모으는 방법 > 개인정보 수집 방법') ──
   조 제목은 표준 명사구(괄호 없음 — 화면이 '제N조(제목)' 꼴로 그린다) · 두 글이 서로 부르는 조 이름이 맞는다 · 처리방침의 목록 넷은 표로 그린다. */
eq("처리방침 제3조 제목(사용자 지시)", (ppArt(3) || {}).title, "개인정보 수집 방법");
eq("처리방침 부칙: '처음 만든 판' 이 없고 '최초 개인정보 처리방침' 이 있다(사용자 지시 — 처리방침은 약관이 아니다 · D8)",
  [PRIVACY_POLICY_DOC.buchik.some((l) => l.includes("처음 만든 판")), PRIVACY_POLICY_DOC.buchik.some((l) => l.includes("최초 개인정보 처리방침"))].join(","), "false,true");
eq("법률 글: 옛 판 낱말('처음 만든 판' · '처음 게시한 판' · '이 글을 게시한 날' · '모으는 방법')이 보이는 글에 없다",
  offenders((t) => /처음 만든 판|처음 게시한 판|이 글을 게시한 날|모으는 방법/.test(t)), "");
const cite37 = /개인정보 처리방침 제8조\(([^)]+)\)/.exec(JSON.stringify(TERMS_DOC.articles.find((a) => a.no === 37) || {}));
eq("약관 제37조 ③ 이 부르는 '처리방침 제8조(…)' 이름 = 처리방침 제8조 실제 제목(D14 짝 · 2026-11-28 재구성 — 옛 제10조)", cite37 ? cite37[1] : null, (ppArt(8) || {}).title);
eq("약관 제37조 ③ 이 부르는 처리방침 조 이름(검사 자체 확인 — 짝이 빈 값끼리 맞지 않게)", (ppArt(8) || {}).title, "개인정보 처리 위탁");
eq("약관 제37조 ③ 이 옛 번호 '처리방침 제10조' 를 부르지 않는다", JSON.stringify(TERMS_DOC).includes("개인정보 처리방침 제10조"), false);
eq("약관 제38조 제목 = 처리방침 제15조 제목(D15 짝 · 2026-11-28 재구성 — 옛 제12조)", (TERMS_DOC.articles.find((a) => a.no === 38) || {}).title, (ppArt(15) || {}).title);
eq("약관 제38조 제목(D15 · 2026-12-17 이름 정비 — 예전 '로그인 없이 열람할 수 있는 링크')", (TERMS_DOC.articles.find((a) => a.no === 38) || {}).title, "비로그인 열람 링크");
eq("처리방침 제19조 제목(D13 — 표준 이름 · 2026-11-28 2차 — 작성지침 · 참고 처리방침의 붙여 쓴 꼴)", (ppArt(19) || {}).title, "정보주체의 권익침해에 대한 구제방법");
eq("조 제목에 괄호가 없다(화면 '제N조(제목)' 꼴에서 겹치지 않게 — 지운 조 '(삭제)' 는 빼고 · D3)",
  [...TERMS_DOC.articles, ...PRIVACY_POLICY_DOC.articles].filter((a) => !a.deleted && /[()]/.test(a.title)).map((a) => `${a.no}${a.title}`).join(" | "), "");
eq("약관 장 이름(표준 명사구 · '(제' 를 넣지 않는다)", TERMS_DOC.chapters.map((c) => c.title).join("|"), "총칙|이용계약 및 계정|주문 및 배송|정산|책임|개인정보 보호 및 열람 링크|분쟁 해결");
eq("처리방침 머리말: '개인 고객' 을 정의한다 · 법률 글 어디에도 '개인 손님' 이 없다(D16 · 2026-11-28 재구성 — 옛 제1조 ① 이 머리말로 갔다)",
  [PRIVACY_POLICY_DOC.preface.some((t) => t.includes("(이하 '개인 고객'이라 합니다)")), offenders((t) => t.includes("개인 손님"))].join(","), "true,");
/* 딸린 줄(md 의 들여 쓴 '  · ' — 데이터 { k: "sub" }) — 약관 · 지난 판에는 없고, 처리방침의 딸린 줄은 모두 표의 보충 행(table.notes)으로 갔다 */
const subCount = (doc) => doc.articles.reduce((n, a) => n + a.paras.reduce((m, p) => m + [...p.items, ...(p.after || [])].filter((it) => it.k === "sub").length, 0), 0);
eq("딸린 줄: 약관 · 지난 판 여섯의 목록에 sub 가 없다", [TERMS_DOC, ...TERMS_PAST.map((p) => p.doc)].map(subCount).join(","), "0,0,0,0,0,0,0");
eq("딸린 줄: 처리방침의 목록에 남은 sub 가 없다(모두 표 notes)", subCount(PRIVACY_POLICY_DOC), 0);
/* 표 다섯(C-4 — 2026-11-28 재구성 뒤 번호: 제4조 ② 처리 근거 · 제14조 ② 알림 · 제5조 ③ ④ 보유 기간 · 제8조 ② 위탁)의 행 · 보충 행이
   md(정본)의 '- ' 줄 · '  · ' 줄과 같은 수다(build-legal 을 따로 센다) */
const PP_MD = readFileSync(fileURLToPath(new URL("../docs/legal/privacy-draft-v0.3.md", import.meta.url)), "utf8").split(/\r?\n/);
const mdParaLines = (no, n) => {
  const at = PP_MD.findIndex((l) => l.startsWith(`## 제${no}조 `));
  if (at < 0) return [];
  const end = PP_MD.findIndex((l, i) => i > at && l.startsWith("## "));
  const sec = PP_MD.slice(at + 1, end < 0 ? undefined : end);
  const s = sec.findIndex((l) => l.startsWith(`${n} `));
  if (s < 0) return [];
  const e = sec.findIndex((l, i) => i > s && l.trim() === "");
  return sec.slice(s, e < 0 ? undefined : e);
};
const mdTableCount = (no, n) => {
  const ls = mdParaLines(no, n);
  const h = ls.findIndex((l) => l.startsWith("("));
  const after = h < 0 ? [] : ls.slice(h + 1);
  return `${after.filter((l) => l.startsWith("- ")).length}행·${after.filter((l) => l.startsWith("  · ")).length}줄`;
};
const dataTableCount = (no, n) => {
  const p = (ppArt(no) || { paras: [] }).paras.find((x) => x.n === n);
  return p && p.table ? `${p.table.rows.length}행·${Object.values(p.table.notes || {}).flat().length}줄` : "표 아님";
};
const TABLE4 = [[4, "②"], [14, "②"], [5, "③"], [5, "④"], [8, "②"]];
eq("표 다섯: 행 수 · 보충 행 수 = md 의 '- ' 줄 · '  · ' 줄 수", TABLE4.map(([no, n]) => dataTableCount(no, n)).join(","), TABLE4.map(([no, n]) => mdTableCount(no, n)).join(","));
eq("표 다섯: 행 수 · 보충 행 수(지금 md — 검사 자체 확인)", TABLE4.map(([no, n]) => dataTableCount(no, n)).join(","), "14행·0줄,6행·2줄,11행·3줄,6행·0줄,3행·1줄");
eq("표 다섯: 머리 칸(md 머리 줄 '(가: 나 / 다)')",
  TABLE4.map(([no, n]) => ((ppArt(no) || { paras: [] }).paras.find((x) => x.n === n) || {}).table).map((t) => (t ? t.head.join("·") : "-")).join(","),
  "구분·처리 항목·법적 근거,알림·수신자·발송 내용,항목·이용 목적·보유 기간,항목·이용 목적·보유 기간,수탁자·위탁 업무·전달하는 정보");
eq("표 다섯: 행마다 세 칸 · 칸 폭 셋의 합 100",
  TABLE4.every(([no, n]) => { const t = ppArt(no).paras.find((x) => x.n === n).table; return t.rows.every((r) => r.length === 3) && t.cols.length === 3 && t.cols.reduce((a, b) => a + b, 0) === 100; }), true);
/* 처리방침 '주요 개인정보 처리 표시'(C-2 — 운영자 확인 전 초안) — 칸이 가리키는 조가 있고 · 위탁 업체는 제8조 ① 에 있는 이름이고 · '없음' 단정이 없다(G1) */
eq("표시 칸: 여섯 칸 · 칸마다 가리키는 조가 처리방침에 있다", `${PRIVACY_LABELS.length}:${PRIVACY_LABELS.every((x) => !!ppArt(x.art))}`, "6:true");
eq("표시 칸: 위탁 업체 이름이 제8조 ① 동의서 인용 줄에 있다",
  (PRIVACY_LABELS.find((x) => x.key === "entrust") || { text: "" }).text.split(", ").every((v) => v && dashes(8, "①").includes(v)), true);
eq("표시 칸: 칸마다 가리키는 조(2026-11-28 재구성 뒤 번호)", PRIVACY_LABELS.map((x) => `${x.key}:${x.art}`).join(","), "items:2,purpose:1,period:5,entrust:8,sensitive:13,contact:18");
eq("표시 칸: '없음' 단정이 없다(제3자 제공 · 국외 이전 칸을 두지 않는다 — G1)", PRIVACY_LABELS.filter((x) => /없음/.test(`${x.label}${x.text}`)).length, 0);
eq("표시 칸: 민감정보 '처리하지 않음' 은 제13조 ① 문장에 있다",
  /처리하지 않/.test(JSON.stringify((ppArt(13) || { paras: [] }).paras.find((p) => p.n === "①") || {})) && (PRIVACY_LABELS.find((x) => x.key === "sensitive") || {}).text === "처리하지 않음", true);

/* ── 2026-11-30 운영자 답(채팅 · 아티팩트 '올해의경조사 알림 체계' 검수) ──
   ① 약관 제29조 ④ — T4(동의 마감 전날 안내)의 두 번째 문안(처음 안내 금액 줄)을 없애 둘째 마디 '제28조 제3항의 안내에도 처음 안내한 금액을
      함께 기재한다' 를 지웠다(첫 마디 — 포털에 발급 당시 금액 · 현재 금액 · 수정일 — 는 그대로).
   ② 약관 제38조 ② — 주문 요청자 성명(거래명세서 '발송인' 칸)은 리본의 보내는 분과 '다를 수 있다'(예전 '다르다').
   ③ 처리방침 제5조 ⑦ — 알림 발송 기록은 법에 따라 보존하는 기록이다(예전엔 '회사가 정한 기간' 이라 해 제10조 ⑥ 과 어긋났다).
      받는 분 성명·연락처를 주문 기록과 함께 두는 5년만 '회사가 정한 기간' 이다. 같은 목록(제4조 ② 표 · 제6조 ④ · 제10조 ⑥)도 맞췄다.
   ④ 처리방침 머리말 — 직원 알림톡 T13 · T14 를 폐기해 '주문 배정 및 배송완료 알림만 받는 현장 담당자' 는 사실이 아니다. */
const tosPara = (doc, no, n) => (((doc.articles.find((a) => a.no === no) || { paras: [] }).paras.find((p) => p.n === n)) || { text: "" }).text;
eq("약관 제29조 ④: '처음 안내한 금액' 이 없다(T4 두 번째 문안 로직 제거 — 2026-11-30)", tosPara(TERMS_DOC, 29, "④").includes("처음 안내한 금액"), false);
eq("약관 제29조 ④: 첫 마디만 남았다(포털에 발급 당시 금액 · 현재 금액 · 수정일)", tosPara(TERMS_DOC, 29, "④"),
  "회사는 거래명세서가 발급된 후 금액이 변경된 월에 대하여 포털에 발급 당시 금액, 현재 금액 및 수정일을 함께 표시한다.");
eq("약관: 전문 · 요약 어디에도 '처음 안내한 금액' 이 없다", termsTexts.filter((t) => t.includes("처음 안내한 금액")).length, 0);
eq("약관 제29조 ④: 검사가 옛 글을 잡는다(검사 자체 확인 — 2026-11-28 판에는 있다)", tosPara(past1128.doc, 29, "④").includes("처음 안내한 금액"), true);
eq("약관 제38조 ②: 주문 요청자 성명과 리본의 보내는 분은 '상이할 수 있다'(2026-11-30 운영자 답 '다를 수 있다' · 2026-12-15 용어 정비로 낱말만 '상이할' — 단정 '다르다 · 상이하다' 가 아니다)",
  [tosPara(TERMS_DOC, 38, "②").includes("리본의 보내는 분과 상이할 수 있다."), /보내는 분과 (다르다|상이하다)/.test(tosPara(TERMS_DOC, 38, "②")), tosPara(past1201.doc, 38, "②").includes("리본의 보내는 분과 다를 수 있다.")].join(","), "true,false,true");
eq("약관 제38조 ②: 검사가 옛 글을 잡는다(검사 자체 확인 — 2026-11-28 판은 '다르다')", /보내는 분과 다르다/.test(tosPara(past1128.doc, 38, "②")), true);
/* 처리방침 제5조 ⑦ — '회사가 정한 기간' 이라 말하는 문장에 '알림 발송 기록' 이 없다 */
const companyPeriodNamesNotif = (t) => t.split(/(?<=\.)\s+/).some((sen) => sen.includes("회사가 정한 기간") && sen.includes("알림 발송 기록"));
const pp57 = ((ppArt(5) || { paras: [] }).paras.find((p) => p.n === "⑦") || { text: "" }).text;
eq("처리방침 제5조 ⑦: 알림 발송 기록을 '회사가 정한 기간' 이라 하지 않는다(법에 따라 보존하는 기록 — 2026-11-30)", companyPeriodNamesNotif(pp57), false);
eq("처리방침 제5조 ⑦: 주문 기록과 알림 발송 기록을 두 법에 맞추어 5년 · 받는 분 성명·연락처의 5년만 회사가 정한 기간",
  [pp57.includes("주문 기록과 알림 발송 기록을 5년간 보유합니다"), /받는 분의 성명·연락처를 주문 기록과 함께 보유하는 기간\(5년\)은 법령에서 정한 기간이 아니라 회사가 정한 기간입니다/.test(pp57)].join(","), "true,true");
eq("처리방침 제5조 ⑦: 검사가 옛 글을 잡는다(검사 자체 확인)",
  companyPeriodNamesNotif("다만, 받는 분의 성명·연락처를 주문 기록과 함께 보유하는 기간(5년)과 알림 발송 기록의 보유 기간(5년)은 법령에서 정한 기간이 아니라 회사가 정한 기간입니다(동의서의 '보유·이용 기간')."), true);
eq("처리방침: 법령에 따라 보존하는 기록 목록(제4조 ② 표 · 제6조 ④ · 제10조 ⑥ 첫 줄 · 끝 줄)에 알림 발송 기록이 있다(제5조 ⑦ 과 같은 말)",
  (() => {
    const t4 = ((ppArt(4).paras.find((x) => x.n === "②") || {}).table || { rows: [] }).rows.find((r) => r[0] === "법령상 보존 기록");
    const p64 = (ppArt(6).paras.find((x) => x.n === "④") || { text: "" }).text;
    const p106 = (ppArt(10).paras.find((x) => x.n === "⑥") || { items: [] }).items.map((it) => it.text);
    return [!!t4 && t4[1].includes("알림 발송 기록"), /\(계산서·거래명세서·금액 기록·알림 발송 기록\)/.test(p64),
      p106.some((x) => x.startsWith("법령상 보존 기록의 삭제 요구") && x.includes("금액 기록·알림 발송 기록")),
      p106.some((x) => x.includes("법령에 따라 보존하는 기록(계산서·알림 발송 기록)"))].join(",");
  })(), "true,true,true,true");
eq("처리방침 머리말: '주문 배정 및 배송완료 알림만' 이 없다(직원 알림톡 T13 · T14 폐기 — 2026-11-30)",
  [PRIVACY_POLICY_DOC.preface.some((t) => t.includes("주문 배정 및 배송완료 알림만")), PRIVACY_POLICY_DOC.preface.some((t) => t.includes("회사 직원(로그인 계정이 없는 현장 담당자를 포함합니다)"))].join(","), "false,true");


/* ── 2026-12-01 운영자 답(채팅 — '주문 접수 불가 > 유선으로 화원사에 안내하고 취소하는 형태임' · 이어진 답: 전화를 받는 쪽은 그 주문의 주문 요청자) ──
   주문 접수 불가 안내 알림톡(명세 T16)을 두지 않는다. 회사가 '접수대기' 주문을 받지 않거나 취소하면 직원이 주문 요청자에게 전화로 사유와
   취소 수수료를 알리고 취소한다(뜻이 바뀌는 개정 — 약관 판 2026-12-01 · 2026-11-30 판을 얼렸다).
   ① 약관 제17조 ④ '그 사유와 취소 수수료를 기재한 주문 접수 불가 안내를 발송한다' → '전화로 그 사유와 취소 수수료를 안내한다'
   ② 제12조 ④ 알림톡 수신을 해제해도 주문 요청자가 받는 알림에서 뺌
   ③ 제24조 ① 제3호는 '(삭제)' 로 자리만 남김(제37조 ② 가 배송완료 알림을 '제24조 제1항 제4호' 로 부른다 — 지우면 호가 당겨진다 · 제19조 · 제33조 '(삭제)' 와 같은 꼴)
   ④ 처리방침 제14조 ② 알림 표에서 그 행 삭제 · ③ 에서 뺌 · 제5조 ③ 표 '주문에 별도로 기록된 성명·연락처' 의 이용 목적 '주문 접수 불가 시 전화 안내'
   동의서(privacy.js)에는 이 알림 이름이 없어 고치지 않았다(PRIVACY_VERSION 그대로). */
const p174 = tosPara(TERMS_DOC, 17, "④");
eq("약관 제17조 ④: 주문 요청자에게 전화로 사유와 취소 수수료를 안내한다(2026-12-01)", p174,
  "회사가 '접수대기' 상태의 주문을 접수하지 않거나 취소하는 경우에는 주문 요청자에게 전화로 그 사유와 취소 수수료를 안내한다.");
const declinedSent = (t) => /주문 접수 불가 안내를 발송/.test(t) || /기재한 주문 접수 불가 안내/.test(t);
eq("약관 제17조 ④: '기재한 주문 접수 불가 안내를 발송한다' 가 없다", declinedSent(p174), false);
eq("약관 제17조 ④: 검사가 옛 글을 잡는다(검사 자체 확인 — 2026-11-30 판은 '기재한 … 안내를 발송한다' · '전화' 없음)",
  [declinedSent(tosPara(past1130.doc, 17, "④")), tosPara(past1130.doc, 17, "④").includes("전화")].join(","), "true,false");
eq("약관 전문: '주문 접수 불가 안내' 를 '발송' 하는 문장이 전문 · 요약 어디에도 없다", termsTexts.filter(declinedSent).length, 0);
eq("약관 제12조 ④: 알림톡 수신을 해제한 주문 요청자가 받는 알림에 '주문 접수 불가 안내' 가 없다(전화라 수신 설정과 관계없다)",
  tosPara(TERMS_DOC, 12, "④").includes("주문 접수 불가 안내"), false);
eq("약관 제12조 ④: 검사가 옛 글을 잡는다(검사 자체 확인 — 2026-11-30 판)", tosPara(past1130.doc, 12, "④").includes("주문 접수 불가 안내"), true);
const items241 = ((TERMS_DOC.articles.find((a) => a.no === 24) || { paras: [] }).paras.find((p) => p.n === "①") || { items: [] }).items;
const ho241 = (n) => (items241.find((it) => it.n === String(n)) || { text: "" }).text;
eq("약관 제24조 ①: 호는 여섯 그대로(제3호를 지우지 않아 뒤 호 번호가 당겨지지 않는다)", items241.map((it) => it.n).join(""), "123456");
eq("약관 제24조 ① 제3호: 주문 접수 불가 안내는 '(삭제)' — 알림톡 목록에서 빠지고 자리만 남는다(전화 안내는 제17조 제4항)", ho241(3), "(삭제)");
eq("약관 제24조 ① 제3호: 검사가 옛 글을 잡는다(검사 자체 확인 — 2026-11-30 판 제3호는 주문 접수 불가 안내였다)",
  (((past1130.doc.articles.find((a) => a.no === 24) || { paras: [] }).paras.find((p) => p.n === "①") || { items: [] }).items.find((it) => it.n === "3") || { text: "" }).text.startsWith("주문 접수 불가 안내("), true);
eq("약관 제37조 ② 가 부르는 '제24조 제1항 제4호' 는 여전히 배송완료 알림이다(호 번호를 지킨 까닭)",
  [tosPara(TERMS_DOC, 37, "②").includes("제24조 제1항 제4호에 따라 배송완료 알림을 수신하는 자"), ho241(4).startsWith("배송완료 알림(")].join(","), "true,true");
eq("약관 전문: '주문 접수 불가 안내' 라는 이름이 전문 · 요약 어디에도 없다(알림톡을 두지 않는다 — 전화 안내는 제17조 제4항)",
  termsTexts.filter((t) => t.includes("주문 접수 불가 안내")).length, 0);
const ppTbl = (no, n) => ((((ppArt(no) || { paras: [] }).paras.find((p) => p.n === n)) || {}).table) || { rows: [] };
const declinedRow = (rows) => rows.some((r) => /^주문 접수 불가/.test(r[0]));
eq("처리방침 제14조 ②: 알림 표에 '주문 접수 불가 안내' 행이 없다(알림톡을 두지 않는다 — 2026-12-01)", declinedRow(ppTbl(14, "②").rows), false);
eq("처리방침 제14조 ②: 행 검사가 그 행을 잡는다(검사 자체 확인)",
  declinedRow([["주문 접수 알림", "주문 요청자", "주문번호"], ["주문 접수 불가 안내: '접수대기' …", "주문 요청자", "사유"]]), true);
eq("처리방침 제14조 ②: 남은 알림 행 여섯(주문 접수 알림 · 주문 취소 안내 · 배송완료 둘 · 정산 안내 · 가입 안내)",
  ppTbl(14, "②").rows.map((r) => r[0]).join(" | "),
  "주문 접수 알림 | 주문 취소 안내 | 배송완료 알림(거래처 주문) | 배송완료 알림(개인 고객 주문) | 거래명세서 발급 안내, 동의 마감 전일 안내, 자동 동의 안내, 계산서 발급 안내, 입금 기한 3일 전 안내, 입금 기한 경과 안내 | 가입 승인 안내, 가입 반려 안내");
eq("처리방침 제14조 ③: 수신을 해제한 주문 요청자가 받는 알림에 '주문 접수 불가' 가 없다",
  ((ppArt(14) || { paras: [] }).paras.find((p) => p.n === "③") || { text: "주문 접수 불가" }).text.includes("주문 접수 불가"), false);
const ordCopyRow = ppTbl(5, "③").rows.find((r) => r[0] === "주문에 별도로 기록된 성명·연락처") || ["", "", ""];
eq("처리방침 제5조 ③: '주문에 별도로 기록된 성명·연락처' 의 이용 목적 = 알림 셋 발송 · 주문 접수 불가 시 전화 안내 · 기간 그대로(2026-12-01)",
  `${ordCopyRow[1]} / ${ordCopyRow[2]}`, "주문 접수 알림, 주문 취소 안내, 배송완료 알림 발송, 주문 접수 불가 시 전화 안내 / 주문 종료일부터 1년");
eq("처리방침: '주문 접수 불가 안내' 라는 알림 이름이 보이는 글 어디에도 없다(머리말 · 조 · 표 칸 · 보충 행 · 표시 칸)",
  [...legalTexts(PRIVACY_POLICY_DOC), ...PRIVACY_LABELS.map((x) => x.text)].filter((t) => t.includes("주문 접수 불가 안내")).length, 0);
eq("개인정보 동의서: '접수 불가' 가 없다(2026-12-01 에 고치지 않았다 — '주문 접수 및 상품 배송' 목적이 전화를 덮는다 · 판은 2026-12-15 용어 정비로 올랐다)",
  [JSON.stringify(PRIVACY).includes("접수 불가"), PRIVACY_VERSION].join(","), "false,2026-12-15");

console.log(`settlement-rules: ${pass} passed, ${fail} failed`);
if (fail) { bad.forEach((b) => console.log("  x " + b)); process.exit(1); }
