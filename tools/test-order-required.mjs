/* ============================================================
   test-order-required.mjs — 주문의 '비울 수 없는 칸' 판정과 이유 글(js/data/order-required.js · 시안 O-02 · O-04 · 명세 4.3 · 6.4) 회귀 시험
   실행:  node tools/test-order-required.mjs   (의존성 없음 · 실패하면 exit 1)

   다루는 것:
     ① 칸 목록 — B2B 여섯 · B2C 여덟(순서 = 화면의 칸 차례) · B2B 에 '주문 요청자' · 거래처가 없다
     ② 빈 칸 — 빈 글 · 공백뿐인 글 · null · undefined 는 빈 칸 · 값이 있으면 통과
     ③ 배송일시 — 날짜와 시각 모두여야 통과 · 날짜만이면 '배송 시각' · 비었으면 '배송일시'
     ④ B2C 주문자 연락처 — 비면 empty · 글자는 있는데 번호가 아니면 phone · 맞는 번호면 통과(B2B 는 이 칸을 보지 않는다)
     ⑤ 이유 글 — '필수 N건: …'(칸 이름 순서) · 번호 꼴 · 주문자 연락처의 까닭 · 빈 칸이 없으면 빈 글
     ⑥ 시드 주문 — B2B · B2C 시드에는 비울 수 없는 칸이 빈 주문이 없다(열자마자 저장이 잠기는 주문이 없다)
     ⑦ B2C 배송완료 알림 — 주문자 번호가 맞을 때만 발송 요청(notified) · 이력 두 줄 · b2cSetStatus 가 같은 규칙으로 쓴다 · 토스트 글
     ⑧ 화면 글 규칙 — 이유 글 · 토스트에 문장을 잇는 '—' 가 없다
   ============================================================ */
process.env.TZ = "Asia/Seoul";
const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
globalThis.localStorage = mem();
globalThis.sessionStorage = mem();

const R = new URL("../js/", import.meta.url).href;
const { store } = await import(R + "store.js");
const Q = await import(R + "data/order-required.js");
const { b2bList } = await import(R + "data/b2b-mock.js");
const B2C = await import(R + "data/b2c-mock.js");
store.hydrate();

let pass = 0, fail = 0;
const bad = [];
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; bad.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`); }
};

const FULL_B2B = {
  product: "3단화환(기본형)", deliverAt: "2026-12-05T11:00", address: "서울특별시 예시구 예시로 12 예시병원 장례식장 3호실",
  recipientName: "故 하예시", ribbonPhrase: "근조(謹弔)", ribbonSender: "예시상사(주) 임직원 일동", ordererName: "", clientId: "",
};
const FULL_B2C = { ...FULL_B2B, ordererName: "홍예시", ordererPhone: "010-0000-3003", product: "근조바구니", ribbonSender: "홍예시" };
const keys = (g) => g.map((x) => x.k);
const whys = (g) => g.map((x) => `${x.k}:${x.why}`);

/* ① 칸 목록 */
eq("① B2B 칸", Q.requiredKeysOf("B2B"), ["product", "deliverAt", "address", "recipientName", "ribbonPhrase", "ribbonSender"]);
eq("① B2C 칸", Q.requiredKeysOf("B2C"), ["ordererName", "ordererPhone", "product", "deliverAt", "address", "recipientName", "ribbonPhrase", "ribbonSender"]);
eq("① B2B 에 주문 요청자 · 거래처 없음", Q.requiredKeysOf("B2B").some((k) => k === "ordererName" || k === "clientId"), false);
eq("① 모르는 종류는 빈 목록", Q.requiredKeysOf("X"), []);
eq("① 칸 이름(B2C)", Q.REQUIRED_FIELDS.B2C.map(([, l]) => l), ["주문자", "주문자 연락처", "주문상품", "배송일시", "배송지", "받는분", "리본문구", "보내는분"]);
eq("① 주문이 없으면 빈 배열", Q.requiredGapsOf(null, "B2B"), []);

/* ② 빈 칸 */
eq("② B2B 다 찬 주문", Q.requiredGapsOf(FULL_B2B, "B2B"), []);
eq("② B2C 다 찬 주문", Q.requiredGapsOf(FULL_B2C, "B2C"), []);
for (const [name, v] of [["빈 글", ""], ["공백뿐", "   "], ["탭 · 줄바꿈", "\t\n "], ["null", null], ["undefined", undefined]]) {
  eq(`② 리본문구 ${name} = 빈 칸`, whys(Q.requiredGapsOf({ ...FULL_B2B, ribbonPhrase: v }, "B2B")), ["ribbonPhrase:empty"]);
}
eq("② 값 앞뒤 공백은 통과", Q.requiredGapsOf({ ...FULL_B2B, ribbonPhrase: "  근조  " }, "B2B"), []);
eq("② 여러 칸 — 화면 순서", keys(Q.requiredGapsOf({ ...FULL_B2B, ribbonSender: "", recipientName: " ", address: "" }, "B2B")), ["address", "recipientName", "ribbonSender"]);
eq("② B2B 는 주문 요청자가 비어도 통과", Q.requiredGapsOf({ ...FULL_B2B, ordererName: "" }, "B2B"), []);
eq("② 주문상품 비움", whys(Q.requiredGapsOf({ ...FULL_B2B, product: "" }, "B2B")), ["product:empty"]);
eq("② 받는분 연락처 · 요청사항은 선택", Q.requiredGapsOf({ ...FULL_B2C, recipientPhone: "", request: "" }, "B2C"), []);

/* ③ 배송일시 */
eq("③ 날짜와 시각", Q.requiredGapsOf({ ...FULL_B2B, deliverAt: "2026-12-05T09:00" }, "B2B"), []);
eq("③ 날짜만 = 배송 시각", Q.requiredGapsOf({ ...FULL_B2B, deliverAt: "2026-12-05" }, "B2B"), [{ k: "deliverAt", label: "배송 시각", why: "notime" }]);
eq("③ 빈 값 = 배송일시", Q.requiredGapsOf({ ...FULL_B2B, deliverAt: "" }, "B2B"), [{ k: "deliverAt", label: "배송일시", why: "empty" }]);
eq("③ 꼴이 틀린 값 = 배송일시", whys(Q.requiredGapsOf({ ...FULL_B2B, deliverAt: "내일 오후" }, "B2B")), ["deliverAt:empty"]);
eq("③ B2C 도 같은 판정", whys(Q.requiredGapsOf({ ...FULL_B2C, deliverAt: "2026-12-05" }, "B2C")), ["deliverAt:notime"]);

/* ④ B2C 주문자 연락처 */
eq("④ 빈 번호", whys(Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "" }, "B2C")), ["ordererPhone:empty"]);
eq("④ 적다 만 번호", whys(Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "010-0000-30" }, "B2C")), ["ordererPhone:phone"]);
eq("④ 글자뿐", whys(Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "모름" }, "B2C")), ["ordererPhone:phone"]);
eq("④ 맞는 번호(11자리)", Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "010-0000-3003" }, "B2C"), []);
eq("④ 맞는 번호(지역 번호 10자리)", Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "02-0000-3003" }, "B2C"), []);
eq("④ B2B 는 주문자 연락처를 보지 않는다", Q.requiredGapsOf({ ...FULL_B2B, ordererPhone: "1" }, "B2B"), []);
eq("④ 주문자 비움 + 번호 꼴", whys(Q.requiredGapsOf({ ...FULL_B2C, ordererName: " ", ordererPhone: "010" }, "B2C")), ["ordererName:empty", "ordererPhone:phone"]);

/* ⑤ 이유 글 */
const line = (o, kind) => Q.requiredLineOf(Q.requiredGapsOf(o, kind));
eq("⑤ 빈 칸 없음", line(FULL_B2B, "B2B"), { head: "", tail: "" });
eq("⑤ 빈 칸 없음 한 줄 글", Q.requiredText([]), "");
eq("⑤ 리본문구 하나", line({ ...FULL_B2B, ribbonPhrase: "" }, "B2B"), { head: "필수 1건: 리본문구", tail: "" });
eq("⑤ 받는분 · 보내는분", line({ ...FULL_B2B, recipientName: "", ribbonSender: "" }, "B2B"), { head: "필수 2건: 받는분 · 보내는분", tail: "" });
eq("⑤ 날짜만", line({ ...FULL_B2B, deliverAt: "2026-12-05" }, "B2B").head, "필수 1건: 배송 시각");
eq("⑤ 주문자 연락처 비움 — 까닭까지", Q.requiredText(Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "" }, "B2C")),
  "필수 1건: 주문자 연락처. 주문자 연락처는 배송완료 알림을 수신하는 번호입니다.");
eq("⑤ 주문자 연락처 · 보내는분", Q.requiredText(Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "", ribbonSender: "" }, "B2C")),
  "필수 2건: 주문자 연락처 · 보내는분. 주문자 연락처는 배송완료 알림을 수신하는 번호입니다.");
eq("⑤ 번호 꼴 틀림", line({ ...FULL_B2C, ordererPhone: "010-0000-30" }, "B2C"), {
  head: "필수 1건: 주문자 연락처 · 번호 형식이 올바르지 않습니다",
  tail: ". 010-0000-0000 처럼 입력해 주세요. 배송완료 알림을 수신하는 번호입니다.",
});
eq("⑤ 번호 꼴 + 다른 빈 칸", line({ ...FULL_B2C, ordererPhone: "010", ribbonSender: "" }, "B2C").head, "필수 2건: 주문자 연락처 · 보내는분 · 번호 형식이 올바르지 않습니다");
eq("⑤ 여덟 칸 모두", line({}, "B2C").head, "필수 8건: 주문자 · 주문자 연락처 · 주문상품 · 배송일시 · 배송지 · 받는분 · 리본문구 · 보내는분");
eq("⑤ 자리표시 · 꼬리표 낱말", [Q.MISSING_PLACEHOLDER, Q.EDITED_TAG, Q.PHONE_BAD_TAG], ["미입력 · 필수", "수정함", "형식 오류"]);

/* ⑥ 시드 주문 */
const b2b = b2bList(), b2c = B2C.b2cList();
eq("⑥ B2B 시드가 있다", b2b.length > 100, true);
eq("⑥ B2B 시드에 빈 필수 칸 없음", b2b.filter((o) => Q.requiredGapsOf(o, "B2B").length).map((o) => o.orderNo), []);
eq("⑥ B2C 시드에 빈 필수 칸 없음", b2c.filter((o) => Q.requiredGapsOf(o, "B2C").length).map((o) => o.orderNo), []);

/* ⑦ B2C 배송완료 알림 */
eq("⑦ 번호 있음 = 발송 요청", Q.b2cNotifyOk(FULL_B2C), true);
eq("⑦ 번호 없음", Q.b2cNotifyOk({ ...FULL_B2C, ordererPhone: "" }), false);
eq("⑦ 번호 꼴 틀림", Q.b2cNotifyOk({ ...FULL_B2C, ordererPhone: "010-0000" }), false);
eq("⑦ 주문 없음", Q.b2cNotifyOk(null), false);
eq("⑦ 이력 글", [Q.DELIVERED_LINE, Q.b2cNotifyLine(FULL_B2C), Q.b2cNotifyLine({ ...FULL_B2C, ordererPhone: "" })],
  ["배송완료로 변경", "배송완료 알림 · 주문자", "배송완료 알림 · 수신자 없음"]);
eq("⑦ 이력에 사람 이름 없음", [Q.b2cNotifyLine(FULL_B2C)].some((t) => t.includes("홍예시")), false);
eq("⑦ 토스트 — 번호 있음", Q.deliveredToast(true), "배송완료로 변경했습니다. 배송완료 알림 발송을 요청했습니다.");
eq("⑦ 토스트 — 받을 사람 없음", Q.deliveredToast(false), "배송완료로 변경했습니다. 수신자가 없어 배송완료 알림은 발송되지 않습니다.");
{
  // b2cSetStatus — 주문접수 주문을 배송완료로: 번호가 있으면 notified true + 두 줄
  const mk = (over) => B2C.b2cUpsert({ ...FULL_B2C, id: B2C.b2cNewId(), orderNo: B2C.b2cNextOrderNo(), receivedAt: "2026-12-03 09:00", status: "주문접수",
    channelId: "ch3", payStatus: "입금 대기", amount: 50000, image: "", receiver: "", memo: "", notified: false, cancelFee: 0, cancelReason: "", manager: "", ...over });
  const a = mk({});
  B2C.b2cSetStatus(a.id, "배송완료");
  const la = B2C.b2cList().find((o) => o.id === a.id);
  eq("⑦ 스테퍼 — 번호 있음 notified", [la.status, la.notified], ["배송완료", true]);
  eq("⑦ 스테퍼 — 번호 있음 이력 두 줄", la.history.slice(-2).map((h) => `${h.type}|${h.label}`), ["delivered|배송완료로 변경", "delivered|배송완료 알림 · 주문자"]);
  const b = mk({ ordererPhone: "" });
  B2C.b2cSetStatus(b.id, "배송완료");
  const lb = B2C.b2cList().find((o) => o.id === b.id);
  eq("⑦ 스테퍼 — 번호 없음 notified", [lb.status, lb.notified], ["배송완료", false]);
  eq("⑦ 스테퍼 — 번호 없음 이력 두 줄", lb.history.slice(-2).map((h) => h.label), ["배송완료로 변경", "배송완료 알림 · 수신자 없음"]);
  // 다른 상태 전환은 예전 그대로
  const c = mk({ status: "접수대기" });
  B2C.b2cSetStatus(c.id, "주문접수");
  eq("⑦ 주문접수 전환은 한 줄", B2C.b2cList().find((o) => o.id === c.id).history.slice(-1).map((h) => h.label), ["주문접수로 변경"]);
  // 같은 상태로는 쓰지 않는다
  const n = la.history.length;
  B2C.b2cSetStatus(a.id, "배송완료");
  eq("⑦ 같은 상태면 이력을 쌓지 않는다", la.history.length, n);
  // 시드의 옛 줄은 그대로
  const old = b2c.find((o) => (o.history || []).some((h) => h.label === "배송완료 · 알림톡 발송"));
  eq("⑦ 시드의 옛 줄 '배송완료 · 알림톡 발송' 은 고치지 않았다", !!old, true);
}

/* ⑧ 화면 글 규칙 */
const texts = [
  Q.requiredText(Q.requiredGapsOf({}, "B2C")), Q.requiredText(Q.requiredGapsOf({ ...FULL_B2C, ordererPhone: "01" }, "B2C")),
  Q.deliveredToast(true), Q.deliveredToast(false), Q.ORDERER_PHONE_WHY, Q.PHONE_SHAPE_TEXT, Q.PHONE_SHAPE_HELP, Q.MISSING_PLACEHOLDER,
  Q.b2cNotifyLine(FULL_B2C), Q.b2cNotifyLine({}),
];
eq("⑧ 글에 '—' 없음", texts.filter((t) => t.includes("—")), []);
eq("⑧ '발송됩니다' 로 단정하지 않는다(번호 있음)", /발송됩니다|발송했습니다/.test(Q.deliveredToast(true)), false);
eq("⑧ 검사 자체 확인('—' 를 잡는다)", ["가 — 나"].filter((t) => t.includes("—")).length, 1);

console.log(`order-required: ${pass} passed, ${fail} failed`);
if (fail) { console.error(bad.join("\n")); process.exit(1); }
