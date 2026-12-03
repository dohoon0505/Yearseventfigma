/* ============================================================
   test-portal-orders.mjs — 포털 '실시간 주문내역' 판정(js/data/portal-orders.js · 시안 L-2) 회귀 테스트
   실행:  node tools/test-portal-orders.mjs   (의존성 없음 · 저장소 없음 · 실패하면 exit 1)

   다루는 것:
     ① 기간 범위 — 오늘 · 어제 · 내일 · 이번 달 · 지난 달 · 모르는 값 · 해 넘김(1월의 지난 달 · 12월 31일의 내일)
     ② 주문번호 꼴 — 영문 · 숫자 · 하이픈 · 숫자 3자 · 공백 · 한글 거부
     ③ 거르기 — 상태 · 기간 · 찾기(주문번호 · 받는 분 · 주소 · 대소문자 · 앞뒤 공백) · 주문번호로 찾으면 기간 밖도(상태는 그대로) ·
        이름 · 주소로 찾으면 기간을 따른다 · 배송요청일시가 없는 주문
     ④ 상태별 건수 — 기간만 따른다
     ⑤ 기본 조건 판정
     ⑥ 주문 담당자 — id 로 찾음(이름 · 직위 / 직위 없음) · 지운 담당자 → requesterName · 시드 ordererName · 빈 값 '-'
     ⑦ 배송요청일시 글 — 같은 해 · 다른 해 · 틀린 값
     ⑧ 취소 줄 금액 — 수수료 있음 · 0원 · 취소 아님 · 상세 '(청구되지 않음)'
     ⑨ 거래처용 처리 이력 — 다섯 줄만 · 꼬리 떼기 · 옛 배송완료 글 · keys 셈 · 0이면 뺌 · 저장값 불변 · 시각 꼴
     ⑩ 접수 뒤 수정 — keys 합집합 · 옛 줄(건수 없음) · 섞임 · 보이지 않는 칸만이면 null · 가장 최근 시각 ·
        건수 = 꼬리표가 붙는 줄 수(받는 분 이름 · 번호는 한 줄) · 주문 담당자는 그 줄이 ordererName 을 보여 줄 때만(이력 줄도 같은 계산)
     ⑪ 배송완료 시각 — 첫 배송완료 줄 · 없음
     ⑫ 청구 글 — 수수료 있음 · 0원 · 명세서 발행 뒤 취소(둘째 줄 — 배송완료였던 주문만) · 배송 전 취소 · 발행 전 달 · NONE ·
        발행보다 먼저 취소 · 같은 달 · 해가 다름
   ============================================================ */
process.env.TZ = "Asia/Seoul";
const R = new URL("../js/", import.meta.url).href;
const P = await import(R + "data/portal-orders.js");

let pass = 0, fail = 0;
const ok = (cond, name, extra = "") => {
  if (cond) pass += 1;
  else { fail += 1; console.log(`  ✗ ${name}${extra ? " — " + extra : ""}`); }
};
const eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `got ${JSON.stringify(a)} · want ${JSON.stringify(b)}`);

const NOW = new Date(2026, 11, 3, 10, 0); // 2026-12-03 10:00
const ord = (o) => ({ id: o.orderNo, status: "주문접수", amount: 50000, recipientName: "", address: "", history: [], ...o });

/* ① 기간 범위 */
console.log("① 기간 범위");
eq(P.periodRangeOf("오늘", NOW), ["2026-12-03", "2026-12-03"], "오늘");
eq(P.periodRangeOf("어제", NOW), ["2026-12-02", "2026-12-02"], "어제");
eq(P.periodRangeOf("내일", NOW), ["2026-12-04", "2026-12-04"], "내일");
eq(P.periodRangeOf("이번 달", NOW), ["2026-12-01", "2026-12-31"], "이번 달");
eq(P.periodRangeOf("지난 달", NOW), ["2026-11-01", "2026-11-30"], "지난 달");
eq(P.periodRangeOf("???", NOW), ["2026-12-01", "2026-12-31"], "모르는 값은 이번 달");
eq(P.periodRangeOf("지난 달", new Date(2027, 0, 5)), ["2026-12-01", "2026-12-31"], "1월의 지난 달은 지난해 12월");
eq(P.periodRangeOf("내일", new Date(2026, 11, 31, 23, 0)), ["2027-01-01", "2027-01-01"], "12월 31일의 내일");
eq(P.periodRangeOf("어제", new Date(2026, 2, 1)), ["2026-02-28", "2026-02-28"], "3월 1일의 어제");

/* ② 주문번호 꼴 */
console.log("② 주문번호 꼴");
ok(P.isOrderNoQuery("B2B-0045"), "B2B-0045");
ok(P.isOrderNoQuery(" b2b-0045 "), "앞뒤 공백 · 소문자");
ok(P.isOrderNoQuery("0045"), "숫자 넷");
ok(P.isOrderNoQuery("123"), "숫자 셋");
ok(!P.isOrderNoQuery("45"), "숫자 둘은 아님");
ok(!P.isOrderNoQuery("B2B-"), "숫자 하나는 아님");
ok(!P.isOrderNoQuery("B2B 0045"), "가운데 공백은 아님");
ok(!P.isOrderNoQuery("고 김123"), "한글 섞임은 아님");
ok(!P.isOrderNoQuery(""), "빈 글자");

/* ③ 거르기 */
console.log("③ 거르기");
const LIST = [
  ord({ orderNo: "B2B-0001", status: "접수대기", deliverAt: "2026-12-05T13:00", recipientName: "고 이예시", address: "서울 예시구 예시로 12 예시병원" }),
  ord({ orderNo: "B2B-0002", status: "주문접수", deliverAt: "2026-12-03T15:00", recipientName: "고 박예시", address: "경기 예시시 예시로 5" }),
  ord({ orderNo: "B2B-0003", status: "배송완료", deliverAt: "2026-11-20T10:00", recipientName: "유가족 일동", address: "서울 예시구 예시로 99" }),
  ord({ orderNo: "B2B-0004", status: "취소", deliverAt: "2026-12-10T10:00", recipientName: "혼주 최예시", address: "부산 예시구" }),
  ord({ orderNo: "B2B-26019001", status: "접수대기", deliverAt: "2027-01-08T11:00", recipientName: "고 정예시", address: "서울 예시구 예시로 12 예시병원" }),
  ord({ orderNo: "B2B-0006", status: "주문접수", deliverAt: "", recipientName: "날짜 없음", address: "" }),
];
const ids = (l) => l.map((o) => o.orderNo);
eq(ids(P.filterPortalOrders(LIST, {}, NOW)), ["B2B-0001", "B2B-0002", "B2B-0004"], "기본(이번 달 · 전체)");
eq(ids(P.filterPortalOrders(LIST, { status: "취소" }, NOW)), ["B2B-0004"], "취소만");
eq(ids(P.filterPortalOrders(LIST, { period: "지난 달" }, NOW)), ["B2B-0003"], "지난 달");
eq(ids(P.filterPortalOrders(LIST, { period: "오늘" }, NOW)), ["B2B-0002"], "오늘");
eq(ids(P.filterPortalOrders(LIST, { q: "B2B-0002" }, NOW)), ["B2B-0002"], "주문번호로 찾기");
eq(ids(P.filterPortalOrders(LIST, { q: "b2b-0002" }, NOW)), ["B2B-0002"], "소문자로도");
eq(ids(P.filterPortalOrders(LIST, { q: "26019001" }, NOW)), ["B2B-26019001"], "다음 달 배송 주문을 주문번호로 — 기간 밖도");
eq(ids(P.filterPortalOrders(LIST, { q: "B2B-0003" }, NOW)), ["B2B-0003"], "지난달 주문도 주문번호로");
eq(ids(P.filterPortalOrders(LIST, { q: "B2B-0003", status: "주문접수" }, NOW)), [], "주문번호로 찾아도 상태 버튼은 적용");
eq(ids(P.filterPortalOrders(LIST, { q: "B2B-000" }, NOW)), ["B2B-0001", "B2B-0002", "B2B-0003", "B2B-0004", "B2B-0006"], "주문번호 일부(숫자 셋) — 기간 밖 · 날짜 없는 주문도");
eq(ids(P.filterPortalOrders(LIST, { q: "예시병원" }, NOW)), ["B2B-0001"], "주소로 찾으면 기간을 따른다");
eq(ids(P.filterPortalOrders(LIST, { q: " 고 박 " }, NOW)), ["B2B-0002"], "받는 분 · 앞뒤 공백");
eq(ids(P.filterPortalOrders(LIST, { q: "B2B-9999" }, NOW)), [], "없는 주문번호");
eq(ids(P.filterPortalOrders(LIST, { q: "유가족" }, NOW)), [], "이름으로는 기간 밖을 넣지 않음");
ok(P.filterPortalOrders(LIST, {}, NOW).every((o) => LIST.includes(o)), "레코드를 그대로 돌려줌");

/* ④ 건수 */
console.log("④ 건수");
eq(P.statusCountsOf(LIST, "이번 달", NOW), { all: 3, 접수대기: 1, 주문접수: 1, 배송완료: 0, 취소: 1 }, "이번 달");
eq(P.statusCountsOf(LIST, "지난 달", NOW), { all: 1, 접수대기: 0, 주문접수: 0, 배송완료: 1, 취소: 0 }, "지난 달");
eq(P.statusCountsOf([], "이번 달", NOW), { all: 0, 접수대기: 0, 주문접수: 0, 배송완료: 0, 취소: 0 }, "빈 목록");

/* ⑤ 기본 조건 */
console.log("⑤ 기본 조건");
ok(P.isDefaultFilter({ status: "all", period: "이번 달", q: "" }), "기본");
ok(P.isDefaultFilter({ status: "all", period: "이번 달", q: "  " }), "공백뿐인 글자도 기본");
ok(!P.isDefaultFilter({ status: "취소", period: "이번 달", q: "" }), "상태");
ok(!P.isDefaultFilter({ status: "all", period: "오늘", q: "" }), "기간");
ok(!P.isDefaultFilter({ status: "all", period: "이번 달", q: "x" }), "글자");

/* ⑥ 주문 담당자 */
console.log("⑥ 주문 담당자");
const CT = [{ id: "ct1", name: "가나다", role: "비서" }, { id: "ct2", name: "라마바", role: "" }];
eq(P.requesterLabelOf({ requesterId: "ct1", requesterName: "옛이름" }, CT), "가나다 · 비서", "id 로 찾으면 이름 · 직위");
eq(P.requesterLabelOf({ requesterId: "ct2" }, CT), "라마바", "직위 없으면 이름만");
eq(P.requesterLabelOf({ requesterId: "ct9", requesterName: "지운사람" }, CT), "지운사람", "지운 담당자 → requesterName");
eq(P.requesterLabelOf({ requesterId: "", requesterName: "직접입력", ordererName: "발송인" }, CT), "직접입력", "직접 입력 요청자");
eq(P.requesterLabelOf({ ordererName: "총무팀" }, CT), "총무팀", "시드 ordererName");
eq(P.requesterLabelOf({}, CT), "-", "빈 값");
eq(P.requesterLabelOf({ requesterName: "  " }), "-", "공백뿐");

/* ⑦ 배송요청일시 글 */
console.log("⑦ 배송요청일시 글");
eq(P.whenTextOf({ deliverAt: "2026-12-03T15:00" }, NOW), "12월 3일 15:00", "같은 해");
eq(P.whenTextOf({ deliverAt: "2027-01-08T09:05" }, NOW), "2027년 1월 8일 09:05", "다른 해");
eq(P.whenTextOf({ deliverAt: "" }, NOW), "", "빈 값");

/* ⑧ 취소 줄 금액 */
console.log("⑧ 취소 줄 금액");
eq(P.cancelAmountOf({ status: "취소", amount: 100000, cancelFee: 10000 }),
  { amount: 100000, fee: 10000, amountText: "100,000원", feeText: "수수료 10,000원", srText: "원래 주문금액 100,000원, 청구되지 않음. 취소 수수료 10,000원" }, "수수료 있음");
eq(P.cancelAmountOf({ status: "취소", amount: 50000 }).feeText, "수수료 0원", "0원 취소");
eq(P.cancelAmountOf({ status: "주문접수", amount: 50000 }), null, "취소 아님");
eq(P.amountTextOf({ status: "취소", amount: 100000 }), "100,000원(청구되지 않음)", "상세 — 취소");
eq(P.amountTextOf({ status: "배송완료", amount: 0 }), "0원", "상세 — 0원");

/* ⑨ 거래처용 처리 이력 */
console.log("⑨ 거래처용 처리 이력");
const H = [
  { type: "created", label: "주문 접수 · 포털", at: "2026-12-01 09:10" },
  { type: "manager", label: "담당자 김총무 지정", at: "2026-12-01 09:12" },
  { type: "status", label: "주문접수로 변경", at: "2026-12-01 09:30" },
  { type: "status", label: "주문접수 알림 · 요청자", at: "2026-12-01 09:30" },
  { type: "edit", label: "주문 정보 수정 3건", at: "2026-12-01 10:00", keys: ["ribbonPhrase", "memo", "recipientPhone"] },
  { type: "edit", label: "주문 정보 수정 2건", at: "2026-12-01 10:05", keys: ["memo", "image"] },
  { type: "edit", label: "주문 정보 수정 1건", at: "2026-12-01 10:10" },
  { type: "edit", label: "배송일시 변경 · 09-28 13:00 → 10-24 13:00 · 9월(동의를 마친 달)에서 옮김", at: "2026-12-01 10:11" },
  { type: "edit", label: "명세서 발행 뒤 금액 수정 · 50,000원 → 60,000원", at: "2026-12-01 10:12" },
  { type: "region", label: "지역 규칙 알림을 보고 저장 · 배송 불가(전남 신안)", at: "2026-12-01 10:13" },
  { type: "delivered", label: "배송완료로 변경", at: "2026-12-02 12:58" },
  { type: "delivered", label: "배송완료 알림 · 3명", at: "2026-12-02 12:58" },
  { type: "edit", label: "정산에 넣지 않음 · 11월", at: "2026-12-02 12:58" },
];
const HO = { history: H };
const snap = JSON.stringify(H);
eq(P.clientHistoryOf(HO).map((x) => x.label),
  ["주문 접수", "주문접수로 변경", "주문 정보 수정 2건", "주문 정보 수정", "배송완료로 변경"], "다섯 가지 줄만 · keys 셈 · 옛 줄 · 0이면 뺌");
eq(P.clientHistoryOf(HO).map((x) => x.kind), ["created", "status", "edit", "edit", "delivered"], "kind");
ok(JSON.stringify(H) === snap, "저장값을 바꾸지 않음");
eq(P.clientHistoryOf({ history: [
  { type: "created", label: "주문 접수 · 한빛과학(주)", at: "2026-12-01 09:10" },
  { type: "delivered", label: "배송완료 · 알림톡 발송", at: "2026-12-02 12:58" },
] }).map((x) => x.label), ["주문 접수", "배송완료로 변경"], "회사명 꼬리 · 옛 배송완료 글");
eq(P.clientHistoryOf({ history: [{ type: "cancel", label: "주문취소 · 고객 단순 변심 · 수수료 10,000원", at: "2026-12-01 15:20" }] })[0].label,
  "주문취소 · 고객 단순 변심", "취소 — 수수료 꼬리를 뗀다");
eq(P.clientHistoryOf({ history: [{ type: "cancel", label: "주문취소", at: "2026-12-01 15:20" }] })[0].label, "주문취소", "취소 — 사유 없음");
eq(P.clientHistoryOf({ history: [{ type: "cancel", label: "주문취소 · 행사 일정 · 장소 변경", at: "2026-12-01 15:20" }] })[0].label,
  "주문취소 · 행사 일정 · 장소 변경", "사유 안의 ' · ' 는 지킨다");
eq(P.clientHistoryOf({}), [], "이력 없음");
eq(P.histTimeText("2026-12-01 09:10"), "12.01 09:10", "시각 꼴");
eq(P.histTimeText("2026/12/01 09:10"), "12.01 09:10", "슬래시 꼴도");
eq(P.histTimeText(""), "", "빈 시각");

/* ⑩ 접수 뒤 수정 */
console.log("⑩ 접수 뒤 수정");
const keyed = { history: [
  { type: "edit", label: "주문 정보 수정 2건", at: "2026-12-01 10:00", keys: ["ribbonPhrase", "memo"] },
  { type: "edit", label: "주문 정보 수정 2건", at: "2026-12-01 14:20", keys: ["ribbonPhrase", "recipientPhone"] },
  { type: "edit", label: "주문 정보 수정 1건", at: "2026-12-02 09:00", keys: ["receiver"] },
] };
const e1 = P.editedOf(keyed, NOW);
eq(e1 && e1.count, 2, "서로 다른 거래처 칸 수");
eq(e1 && e1.keys, ["ribbonPhrase", "recipientPhone"], "꼬리표 칸");
eq(e1 && e1.fields, ["리본 문구", "받는 분"], "줄 이름");
eq(e1 && e1.lastAt, "2026-12-01 14:20", "가장 최근 — 보이지 않는 칸만 바뀐 줄은 세지 않는다");
eq(e1 && e1.text, "접수 뒤 주문 정보가 2건 수정되었습니다(12월 1일 14:20). 위 내용이 지금 값입니다.", "안내 문장");
eq(P.editedOf({ history: [{ type: "edit", label: "주문 정보 수정 2건", at: "2026-12-01 10:00", keys: ["memo", "image", "receiver"] }] }, NOW), null, "보이지 않는 칸만이면 null");
eq(P.editedOf({ history: [] }, NOW), null, "수정 없음");
const leg = P.editedOf({ history: [{ type: "edit", label: "주문 정보 수정 3건", at: "2025-12-30 11:00" }] }, NOW);
eq(leg && leg.count, null, "옛 줄은 건수 없음");
eq(leg && leg.text, "접수 뒤 주문 정보가 수정되었습니다(2025년 12월 30일 11:00). 위 내용이 지금 값입니다.", "옛 줄 문장 · 해가 다름");
eq(leg && leg.keys, [], "옛 줄은 꼬리표 없음");
const mix = P.editedOf({ history: [
  { type: "edit", label: "주문 정보 수정 1건", at: "2026-12-01 09:00" },
  { type: "edit", label: "주문 정보 수정 1건", at: "2026-12-01 10:00", keys: ["address"] },
] }, NOW);
ok(mix && mix.count === null && mix.keys[0] === "address", "섞이면 건수 없이 · 꼬리표는 keys 줄 것");
eq(P.editedOf({ history: [{ type: "edit", label: "배송일시 변경 · …", at: "2026-12-01 09:00" }] }, NOW), null, "정산 내부 edit 줄은 세지 않음");
/* 주문 담당자 · 건수 — 거래처가 보는 줄로 센다(editedOf 와 clientHistoryOf 가 같은 계산). */
const CTS = [{ id: "ct1", name: "가상담당", role: "비서" }];
const oneEdit = (keys, extra = {}) => ({ ...extra, history: [{ type: "edit", label: `주문 정보 수정 ${keys.length}건`, at: "2026-12-01 10:00", keys }] });
const ga = oneEdit(["ordererName"], { requesterId: "ct1", ordererName: "가상 요청자" });
eq(P.editedOf(ga, NOW, CTS), null, "(가) 담당자가 보이는 주문의 ordererName 만 수정 → 표시 없음");
eq(P.clientHistoryOf(ga, CTS), [], "(가) 이력 줄 없음");
const gaMix = oneEdit(["ordererName", "address"], { requesterId: "ct1", ordererName: "가상 요청자" });
eq(P.editedOf(gaMix, NOW, CTS) && P.editedOf(gaMix, NOW, CTS).keys, ["address"], "(가) 섞이면 ordererName 은 꼬리표에서 빠짐");
eq(P.clientHistoryOf(gaMix, CTS).map((x) => x.label), ["주문 정보 수정 1건"], "(가) 섞이면 이력 1건");
const na = oneEdit(["ordererName"], { requesterId: "ct9", ordererName: "가상 요청자" });
eq(P.editedOf(na, NOW, CTS) && P.editedOf(na, NOW, CTS).count, 1, "(나) 담당자를 못 찾아 ordererName 이 보이는 주문 → 1건");
eq(P.editedOf(na, NOW, CTS) && P.editedOf(na, NOW, CTS).fields, ["주문 담당자"], "(나) 주문 담당자 꼬리표");
eq(P.clientHistoryOf(na, CTS).map((x) => x.label), ["주문 정보 수정 1건"], "(나) 이력 1건");
eq(P.editedOf(oneEdit(["ordererName"], { requesterName: "직접 입력한 요청자", ordererName: "x" }), NOW, CTS), null,
  "requesterName 이 보이는 주문의 ordererName 수정도 세지 않음");
eq(P.editedOf(oneEdit(["ordererName"], { ordererName: "x" }), NOW) && P.editedOf(oneEdit(["ordererName"], { ordererName: "x" }), NOW).count, 1,
  "담당자 목록을 넘기지 않으면 requesterLabelOf 기본값처럼(ordererName 이 보임)");
const da = oneEdit(["recipientName", "recipientPhone"]);
eq(P.editedOf(da, NOW) && P.editedOf(da, NOW).count, 1, "(다) 받는 분 이름 + 번호 → 1건");
eq(P.editedOf(da, NOW) && P.editedOf(da, NOW).fields, ["받는 분"], "(다) 꼬리표 한 줄");
ok(/1건 수정되었습니다/.test(P.editedOf(da, NOW).text), "(다) 안내 문장 1건");
eq(P.clientHistoryOf(da).map((x) => x.label), ["주문 정보 수정 1건"], "(다) 이력 1건");
const ra = oneEdit(["recipientName", "address"]);
eq(P.editedOf(ra, NOW) && P.editedOf(ra, NOW).count, 2, "(라) 받는 분 이름 + 배송지 → 2건");
eq(P.clientHistoryOf(ra).map((x) => x.label), ["주문 정보 수정 2건"], "(라) 이력 2건");
const ma = { requesterId: "ct1", history: [{ type: "edit", label: "주문 정보 수정 2건", at: "2026-12-01 10:00" }] };
eq(P.editedOf(ma, NOW, CTS) && P.editedOf(ma, NOW, CTS).count, null, "(마) keys 없는 옛 줄 — 건수 없음 그대로");
eq(P.clientHistoryOf(ma, CTS).map((x) => x.label), ["주문 정보 수정"], "(마) 옛 줄 이력 글 그대로");

/* ⑪ 배송완료 시각 */
console.log("⑪ 배송완료 시각");
eq(P.deliveredAtOf(HO), "2026-12-02 12:58", "배송완료로 변경 줄");
eq(P.deliveredAtOf({ history: [{ type: "delivered", label: "배송완료 · 알림톡 발송", at: "2026-11-20 10:30" }, { type: "delivered", label: "배송완료로 변경", at: "2026-11-21 10:30" }] }), "2026-11-20 10:30", "첫 줄");
eq(P.deliveredAtOf({ history: [{ type: "delivered", label: "배송완료 알림 · 받을 사람 없음", at: "2026-11-20 10:30" }] }), "", "알림 줄은 아님");
eq(P.deliveredAtOf({}), "", "없음");

/* ⑫ 청구 글 */
console.log("⑫ 청구 글");
const c1 = { status: "취소", cancelFee: 10000, deliverAt: "2026-10-03T13:30", canceledAt: "2026-10-03 15:20", history: [] };
eq(P.cancelBillingOf(c1, { status: "SCHEDULED", issueAt: new Date(2026, 10, 1, 10) }, NOW), { text: "2026년 10월 정산에 포함", note: "", ym: "2026-10" }, "c1 같은 달 취소");
eq(P.cancelBillingOf({ ...c1, cancelFee: 0 }, null, NOW), { text: "청구 없음", note: "", ym: "" }, "c3 0원");
/* 둘째 줄은 배송완료였던 주문만 — c2 는 9월에 배송완료된 뒤 10월에 취소한 주문. */
const c2 = { status: "취소", cancelFee: 10000, deliverAt: "2026-09-25T13:30", canceledAt: "2026-10-05 11:00",
  history: [{ type: "delivered", label: "배송완료로 변경", at: "2026-09-25 14:00" }] };
eq(P.cancelBillingOf({ ...c2, history: [] }, { status: "AWAITING_AGREEMENT", issueAt: new Date(2026, 9, 2, 10) }, NOW).note, "",
  "배송 전 취소 — 그 명세서에 든 적이 없어 둘째 줄 없음");
eq(P.cancelBillingOf({ ...c2, history: [] }, { status: "AWAITING_AGREEMENT", issueAt: new Date(2026, 9, 2, 10) }, NOW).text,
  "2026년 10월 정산에 포함", "배송 전 취소 — 청구 글은 그대로");
eq(P.cancelBillingOf(c2, { status: "AWAITING_AGREEMENT", issueAt: new Date(2026, 9, 2, 10) }, NOW),
  { text: "2026년 10월 정산에 포함", note: "9월 명세서가 발행된 뒤 10월 5일에 취소한 주문입니다.", ym: "2026-10" }, "c2 명세서 발행 뒤 취소");
eq(P.cancelBillingOf(c2, { status: "PAID", issueAt: new Date(2026, 9, 2, 10) }, NOW).note !== "", true, "입금까지 끝난 달도");
eq(P.cancelBillingOf(c2, { status: "SCHEDULED", issueAt: new Date(2026, 9, 2, 10) }, NOW).note, "", "발행 전 달은 둘째 줄 없음");
eq(P.cancelBillingOf(c2, { status: "NONE", issueAt: new Date(2026, 9, 2, 10) }, NOW).note, "", "거래 없음 달은 둘째 줄 없음");
eq(P.cancelBillingOf(c2, { status: "AWAITING_AGREEMENT", issueAt: new Date(2026, 9, 15, 10) }, NOW).note, "", "발행보다 먼저 취소");
eq(P.cancelBillingOf(c2, null, NOW).note, "", "달 상태를 모름");
eq(P.cancelBillingOf({ ...c2, deliverAt: "2026-11-20T10:00" }, { status: "SCHEDULED", issueAt: new Date(2026, 11, 1, 10) }, NOW).note, "", "배송일이 취소 뒤 달(미리 취소)");
eq(P.cancelBillingOf({ ...c2, canceledAt: "", history: [{ type: "cancel", label: "주문취소", at: "2026-10-06 09:00" }] }, null, NOW).text,
  "2026년 10월 정산에 포함", "canceledAt 없는 옛 저장본 — 이력 cancel 줄");
eq(P.cancelBillingOf({ status: "취소", cancelFee: 5000, deliverAt: "2025-12-20T10:00", canceledAt: "2026-01-05 10:00", history: [{ type: "delivered", label: "배송완료로 변경", at: "2025-12-20 11:00" }] },
  { status: "ISSUED", issueAt: new Date(2026, 0, 2, 10) }, NOW).note, "12월 명세서가 발행된 뒤 1월 5일에 취소한 주문입니다.", "해 넘김 — 같은 해면 연도 없음");
eq(P.cancelBillingOf({ status: "취소", cancelFee: 5000, deliverAt: "2025-11-20T10:00", canceledAt: "2025-12-05 10:00", history: [{ type: "delivered", label: "배송완료로 변경", at: "2025-11-20 11:00" }] },
  { status: "ISSUED", issueAt: new Date(2025, 11, 2, 10) }, NOW).note, "11월 명세서가 발행된 뒤 2025년 12월 5일에 취소한 주문입니다.", "지난해 취소는 연도");
eq(P.cancelMonthsOf(c2), { deliverYm: "2026-09", cancelYm: "2026-10", canceledAt: "2026-10-05 11:00" }, "두 달");

console.log(`\n${fail ? "실패" : "통과"} — ${pass} 통과 · ${fail} 실패`);
if (fail) process.exit(1);
