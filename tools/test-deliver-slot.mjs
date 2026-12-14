/* ============================================================
   test-deliver-slot.mjs — 즉시배송 슬롯 · 날짜만 있는 배송일시(2026-12-03 시안 O-3)
   실행:  node tools/test-deliver-slot.mjs   (의존성 없음 · 실패하면 exit 1)

   ① immSlot / immPhase / immLabel — 포털 2단계와 관리자 등록 창 즉시배송 버튼이 같은 규칙을 쓴다(util/date.js 한 곳).
      약관 제20조 ① 제2호: 영업시간 접수 = 접수 + 4시간(30분 단위 · 늦어도 18:30) · 영업 전 = 당일 12:30 · 18:30 뒤 = 다음 날 12:30.
      18:30:00 정각은 아직 영업 중이다(18:30 → 22:30 → 18:30 으로 당김).
   ② applyOrderText — 시각을 못 읽으면 09:00 을 넣지 않고 날짜만(M33 '추측 금지'), 같은 날의 기존 시각은 지우지 않는다.
   ③ deliverAtState · DELIVER_AT_OK · DELIVER_DATE_OK — 날짜만 값은 필수(배송 시각)에 걸리고 정산 달 판정에는 쓰인다.
   시각은 모두 로컬 시계(new Date(y, m, d, h, mi))로 만든다 — 시험이 도는 컴퓨터의 시간대와 무관하다.
   ============================================================ */
import { immSlot, immPhase, immLabel, immBizSlot, IMM_HOURS, IMM_NEXT, BIZ, deliverAtState, DELIVER_DATE_ONLY, NO_TIME_WORD, NEED_TIME_TEXT } from "../js/util/date.js";
import { applyOrderText } from "../js/data/order-text.js";
import { DELIVER_AT_OK, DELIVER_DATE_OK } from "../js/util/order-fields.js";

let pass = 0, fail = 0;
const ok = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) pass++;
  else { fail++; console.log(`✗ ${name}\n    기대 ${w}\n    실제 ${g}`); }
};
const at = (mo, d, h, mi = 0, y = 2026) => new Date(y, mo - 1, d, h, mi);

/* ── ① 슬롯 ─────────────────────────────────────────── */
ok("상수 IMM_HOURS", IMM_HOURS, 4);
ok("상수 IMM_NEXT", IMM_NEXT, { h: 12, m: 30 });
ok("BIZ 그대로", BIZ, { openH: 9, closeH: 18, closeM: 30 });

const S = (now) => { const s = immSlot(now); return `${s.phase} ${s.value}`; };
ok("10:20 → 오늘 14:30", S(at(12, 3, 10, 20)), "biz 2026-12-03T14:30");
ok("15:10 → 18:30 으로 당김", S(at(12, 3, 15, 10)), "biz 2026-12-03T18:30");
ok("08:10 영업 전 → 오늘 12:30", S(at(12, 3, 8, 10)), "beforeOpen 2026-12-03T12:30");
ok("00:10 영업 전 → 오늘 12:30", S(at(12, 3, 0, 10)), "beforeOpen 2026-12-03T12:30");
ok("08:59 영업 전", S(at(12, 3, 8, 59)), "beforeOpen 2026-12-03T12:30");
ok("09:00 정각 영업 → 13:00", S(at(12, 3, 9, 0)), "biz 2026-12-03T13:00");
ok("10:44 → 14:30(30분 반올림 내림)", S(at(12, 3, 10, 44)), "biz 2026-12-03T14:30");
ok("10:45 → 15:00(반올림 올림)", S(at(12, 3, 10, 45)), "biz 2026-12-03T15:00");
ok("10:15 → 14:30(15분은 올림)", S(at(12, 3, 10, 15)), "biz 2026-12-03T14:30");
ok("14:14 → 18:00", S(at(12, 3, 14, 14)), "biz 2026-12-03T18:00");
ok("14:15 → 18:30", S(at(12, 3, 14, 15)), "biz 2026-12-03T18:30");
ok("14:45 → 19:00 → 18:30", S(at(12, 3, 14, 45)), "biz 2026-12-03T18:30");
ok("18:30 정각은 영업 중 → 18:30", S(at(12, 3, 18, 30)), "biz 2026-12-03T18:30");
ok("18:31 → 내일 12:30", S(at(12, 3, 18, 31)), "afterClose 2026-12-04T12:30");
ok("23:59 → 내일 12:30", S(at(12, 3, 23, 59)), "afterClose 2026-12-04T12:30");
ok("말일 18:40 → 다음 달 1일", S(at(11, 30, 18, 40)), "afterClose 2026-12-01T12:30");
ok("12월 31일 19:40 → 다음 해 1월 1일", S(at(12, 31, 19, 40)), "afterClose 2027-01-01T12:30");
ok("immSlot 칸 나눔", (({ date, time }) => [date, time])(immSlot(at(12, 3, 10, 20))), ["2026-12-03", "14:30"]);
ok("immBizSlot 은 Date", immBizSlot(at(12, 3, 10, 20)).getHours(), 14);
ok("immBizSlot 이 now 를 바꾸지 않음", (() => { const n = at(12, 3, 10, 20); immBizSlot(n); return n.getHours(); })(), 10);

ok("이름 08:10 즉시배송", immLabel(at(12, 3, 8, 10)), "즉시배송");
ok("이름 18:30 정각 즉시배송", immLabel(at(12, 3, 18, 30)), "즉시배송");
ok("이름 18:31 익일 빠른배송", immLabel(at(12, 3, 18, 31)), "익일 빠른배송");
ok("이름 23:59 익일 빠른배송", immLabel(at(12, 3, 23, 59)), "익일 빠른배송");
ok("이름 00:00 즉시배송", immLabel(at(12, 4, 0, 0)), "즉시배송");
ok("이름 — 시간대 낱말로도", [immLabel("biz"), immLabel("beforeOpen"), immLabel("afterClose")], ["즉시배송", "즉시배송", "익일 빠른배송"]);
ok("immPhase 경계", [at(12, 3, 8, 59), at(12, 3, 9, 0), at(12, 3, 18, 30), at(12, 3, 18, 31)].map(immPhase), ["beforeOpen", "biz", "biz", "afterClose"]);

/* ── ② applyOrderText ────────────────────────────────── */
const R = (o) => ({ got: ["date"], ...o });
{
  const d = { deliverAt: "" };
  applyOrderText(d, R({ date: "2026-12-05", time: "14:00" }));
  ok("시각 있음 → 날짜T시각", d.deliverAt, "2026-12-05T14:00");
}
{
  const d = { deliverAt: "" };
  applyOrderText(d, R({ date: "2026-12-05", time: null, note: "배송 희망: 2026-12-05 오전 중" }));
  ok("시각 없음 → 날짜만(09:00 넣지 않음)", d.deliverAt, "2026-12-05");
  ok("시각 없음 → 요청사항에 원문 줄", d.request, "배송 희망: 2026-12-05 오전 중");
}
{
  const d = { deliverAt: "2026-12-05T15:30" };
  applyOrderText(d, R({ date: "2026-12-05", time: "" }));
  ok("같은 날의 기존 시각은 지키기", d.deliverAt, "2026-12-05T15:30");
}
{
  const d = { deliverAt: "2026-12-06T15:30" };
  applyOrderText(d, R({ date: "2026-12-05", time: "" }));
  ok("다른 날이면 날짜만", d.deliverAt, "2026-12-05");
}
{
  const d = { deliverAt: "2026-12-05T15:30" };
  applyOrderText(d, R({ date: "2026-12-05", time: "10:00" }));
  ok("시각을 읽었으면 덮기", d.deliverAt, "2026-12-05T10:00");
}
{
  const d = { deliverAt: "2026-12-05T15:30" };
  applyOrderText(d, R({ date: "", time: "" }));
  ok("날짜를 못 읽었으면 그대로", d.deliverAt, "2026-12-05T15:30");
}
{
  const d = { deliverAt: "2026-12-05" };
  applyOrderText(d, R({ date: "2026-12-05", time: null }));
  ok("날짜만 → 같은 날 날짜만 그대로", d.deliverAt, "2026-12-05");
}
{
  const d = { request: "먼저 적은 메모" };
  applyOrderText(d, R({ date: "2026-12-05", time: null, note: "배송 희망: 2026-12-05 (시각 미기재)" }));
  ok("deliverAt 칸이 없던 작업본", d.deliverAt, "2026-12-05");
  ok("요청사항은 이어 붙임", d.request, "먼저 적은 메모\n배송 희망: 2026-12-05 (시각 미기재)");
}

/* ── ③ 값 갈래와 필수 판정 ──────────────────────────────── */
ok("state full", deliverAtState("2026-12-05T14:30"), "full");
ok("state date", deliverAtState("2026-12-05"), "date");
ok("state empty", [deliverAtState(""), deliverAtState(null), deliverAtState(undefined), deliverAtState("2026-12"), deliverAtState("2026-12-05T")], ["empty", "empty", "empty", "empty", "empty"]);
ok("DELIVER_DATE_ONLY", [DELIVER_DATE_ONLY.test("2026-12-05"), DELIVER_DATE_ONLY.test("2026-12-05T14:30")], [true, false]);
ok("필수 DELIVER_AT_OK — 날짜만은 아님", [DELIVER_AT_OK.test("2026-12-05"), DELIVER_AT_OK.test("2026-12-05T14:30"), DELIVER_AT_OK.test("")], [false, true, false]);
ok("DELIVER_DATE_OK — 날짜만도 달 판정", [DELIVER_DATE_OK.test("2026-12-05"), DELIVER_DATE_OK.test("2026-12-05T14:30"), DELIVER_DATE_OK.test(""), DELIVER_DATE_OK.test("2026-12-05T")], [true, true, false, false]);
ok("낱말", [NO_TIME_WORD, NEED_TIME_TEXT], ["시각 미입력", "시와 분을 선택하면 완료할 수 있습니다."]);

console.log(`\n통과 ${pass} · 실패 ${fail}`);
if (fail) process.exit(1);
