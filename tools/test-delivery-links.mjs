/* ============================================================
   test-delivery-links.mjs — 공개 배송완료 리포트의 데이터 대역(js/data/delivery-links.js · 시안 L-01 · 명세 6.4) 회귀 시험
   실행:  node tools/test-delivery-links.mjs   (의존성 없음 · 실패하면 exit 1)

   저장소는 메모리 대역이다. 다루는 것:
     ① 토큰 왕복 — 배송완료 B2B · B2C 주문의 토큰이 200 과 명세 6.4 의 8칸을 돌려준다(칸 이름 · 값)
     ② 응답에 상품명 · 전화번호가 없다(칸 이름에도 값에도 — 약관 제23조 ③ · 처리방침 제15조 ② · 명세 6.4)
     ③ 404 — 빈 토큰 · 없는 토큰 · 배송 전 주문 · 취소 주문(원인을 가르지 않는다)
     ④ 완료 시각 = 처리 이력의 첫 배송완료 줄 · 만료 = +60일 경계(정각까지 200 · 그 뒤 404)
     ⑤ 토큰 꼴 — 영문 대문자 · 숫자 10자 · 주문번호 · id 글자가 비치지 않음 · 주문마다 다름 · 같은 주문은 늘 같음
     ⑥ 열람 권한 = 토큰 — 로그인 · 거래처 구분 없이 어느 거래처 주문이든 토큰만 맞으면 열림
     ⑦ 사진 — 현장사진 없으면 데모 사진(delivery/sample.png) · dataUrl 은 그대로 · 이상한 주소(javascript:)는 빈 값
     ⑧ 갈고리 setDeliverySource — 느린 응답 · 404 흉내 · throw(일시적 오류) · 되돌리기
   ============================================================ */
process.env.TZ = "Asia/Seoul";
const mem = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
globalThis.localStorage = mem();
globalThis.sessionStorage = mem();
globalThis.location = { href: "http://localhost:8011/delivery/?t=X", search: "?t=X" };

const R = new URL("../js/", import.meta.url).href;
const { store } = await import(R + "store.js");
const DL = await import(R + "data/delivery-links.js");
const { b2bList } = await import(R + "data/b2b-mock.js");
const { b2cList } = await import(R + "data/b2c-mock.js");
const { getRole } = await import(R + "session.js");
store.hydrate();

let pass = 0, fail = 0;
const bad = [];
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; bad.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`); }
};
const KEYS = ["orderNo", "recipientName", "address", "ribbonSender", "deliveredAt", "receiver", "photoUrl", "expiresAt"];
const NOW = new Date();
const parseAt = (s) => { const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null; };
const firstDelivered = (o) => parseAt((o.history || []).find((h) => h.type === "delivered").at);
const fresh = (list) => list.filter((o) => o.status === "배송완료" && firstDelivered(o) && NOW - firstDelivered(o) < 50 * 86400000);

const b2b = fresh(b2bList());
const b2c = fresh(b2cList());
eq("시드에 최근 배송완료 B2B 가 있다", b2b.length > 0, true);
eq("시드에 최근 배송완료 B2C 가 있다", b2c.length > 0, true);

// ① 토큰 왕복
for (const o of [b2b[0], b2c[0]]) {
  const t = DL.deliveryTokenOf(o);
  const r = await DL.loadDelivery(t);
  eq(`① ${o.orderNo} 200`, r.status, 200);
  eq(`① ${o.orderNo} 칸 이름 8개`, Object.keys(r.data), KEYS);
  eq(`① ${o.orderNo} 주문번호`, r.data.orderNo, o.orderNo);
  eq(`① ${o.orderNo} 받는 분`, r.data.recipientName, o.recipientName);
  eq(`① ${o.orderNo} 배송지`, r.data.address, o.address);
  eq(`① ${o.orderNo} 보내는 분`, r.data.ribbonSender, o.ribbonSender);
  eq(`① ${o.orderNo} 인수자`, r.data.receiver, o.receiver);
  // ② 상품명 · 전화번호 없음
  const s = JSON.stringify(r.data);
  eq(`② ${o.orderNo} 상품명 없음`, s.includes(o.product), false);
  eq(`② ${o.orderNo} 받는 분 번호 없음`, !!o.recipientPhone && s.includes(o.recipientPhone), false);
  eq(`② ${o.orderNo} 전화 · 상품 칸 없음`, Object.keys(r.data).some((k) => /phone|product|tel/i.test(k)), false);
  // ④ 완료 시각 = 첫 delivered 줄
  eq(`④ ${o.orderNo} 완료 시각`, new Date(r.data.deliveredAt).getTime(), firstDelivered(o).getTime());
  eq(`④ ${o.orderNo} 만료 = +60일`, new Date(r.data.expiresAt).getTime() - new Date(r.data.deliveredAt).getTime(), 60 * 86400000);
}
eq("① 모든 B2B 에 전화 칸 없음(전수)", (await Promise.all(b2b.map((o) => DL.loadDelivery(DL.deliveryTokenOf(o))))).every((r) => r.status === 200 && !JSON.stringify(r.data).includes("010-")), true);

// ③ 404
eq("③ 빈 토큰", (await DL.loadDelivery("")).status, 404);
eq("③ 공백 토큰", (await DL.loadDelivery("   ")).status, 404);
eq("③ null 토큰", (await DL.loadDelivery(null)).status, 404);
eq("③ 없는 토큰", (await DL.loadDelivery("ZZZZZZZZZZ")).status, 404);
const notDone = b2bList().find((o) => o.status === "접수대기");
eq("③ 배송 전 주문", (await DL.loadDelivery(DL.deliveryTokenOf(notDone))).status, 404);
const canceled = b2bList().find((o) => o.status === "취소");
eq("③ 취소 주문", (await DL.loadDelivery(DL.deliveryTokenOf(canceled))).status, 404);
const canceledC = b2cList().find((o) => o.status === "취소");
eq("③ 취소 B2C", (await DL.loadDelivery(DL.deliveryTokenOf(canceledC))).status, 404);
eq("③ 404 는 data 칸이 없다", "data" in (await DL.loadDelivery("ZZZZZZZZZZ")), false);

// ④ 60일 경계
{
  const o = b2b[0];
  const t = DL.deliveryTokenOf(o);
  const exp = firstDelivered(o).getTime() + 60 * 86400000;
  eq("④ 만료 정각은 열림", (await DL.loadDelivery(t, new Date(exp))).status, 200);
  eq("④ 만료 1분 뒤는 404", (await DL.loadDelivery(t, new Date(exp + 60000))).status, 404);
  eq("④ 완료 직후 열림", (await DL.loadDelivery(t, firstDelivered(o))).status, 200);
  const old = b2bList().find((x) => x.status === "배송완료" && firstDelivered(x) && NOW - firstDelivered(x) > 61 * 86400000);
  eq("④ 시드에 60일 지난 배송완료가 있다", !!old, true);
  if (old) eq("④ 60일 지난 주문은 404", (await DL.loadDelivery(DL.deliveryTokenOf(old))).status, 404);
}

// ⑤ 토큰 꼴
{
  const all = [...b2bList(), ...b2cList()];
  const toks = all.map((o) => DL.deliveryTokenOf(o));
  eq("⑤ 모두 10자 영문 대문자 · 숫자", toks.every((t) => /^[A-Z0-9]{10}$/.test(t)), true);
  eq("⑤ 주문마다 다름", new Set(toks).size, toks.length);
  eq("⑤ 같은 주문은 같은 토큰", DL.deliveryTokenOf(all[3]), DL.deliveryTokenOf({ ...all[3] }));
  eq("⑤ 주문번호가 비치지 않음(하이픈 뺀 번호 전체)", all.some((o, i) => toks[i].includes(String(o.orderNo).replace(/-/g, "").toUpperCase())), false);
  eq("⑤ 빈 주문은 빈 토큰", DL.deliveryTokenOf(null), "");
}

// ⑥ 열람 권한 = 토큰(거래처가 서로 다른 두 주문 · 세션 없음)
{
  const a = b2b.find((o) => o.clientId === "C001") || b2b[0];
  const b = b2b.find((o) => o.clientId !== a.clientId);
  eq("⑥ 세션 없음", getRole(), null);
  eq("⑥ 거래처 A 주문", (await DL.loadDelivery(DL.deliveryTokenOf(a))).status, 200);
  eq("⑥ 거래처 B 주문", (await DL.loadDelivery(DL.deliveryTokenOf(b))).status, 200);
}

// ⑦ 사진
{
  const o = b2c[0];
  const t = DL.deliveryTokenOf(o);
  const keep = o.image;
  o.image = "";
  eq("⑦ 사진 없으면 데모 사진", (await DL.loadDelivery(t)).data.photoUrl.endsWith("/delivery/sample.png"), true);
  o.image = "data:image/jpeg;base64,AAAA";
  eq("⑦ dataUrl 그대로", (await DL.loadDelivery(t)).data.photoUrl, "data:image/jpeg;base64,AAAA");
  o.image = "javascript:alert(1)";
  eq("⑦ javascript: 는 빈 값", (await DL.loadDelivery(t)).data.photoUrl, "");
  o.image = keep;
}

// ⑧ 갈고리
{
  const t = DL.deliveryTokenOf(b2b[0]);
  DL.setDeliverySource((tk, demo) => new Promise((res) => setTimeout(() => res(demo(tk)), 50)));
  const t0 = Date.now();
  const r = await DL.loadDelivery(t);
  eq("⑧ 느린 응답도 같은 값", [r.status, Date.now() - t0 >= 45], [200, true]);
  DL.setDeliverySource(() => ({ status: 404 }));
  eq("⑧ 404 흉내", (await DL.loadDelivery(t)).status, 404);
  DL.setDeliverySource(() => { throw new Error("network"); });
  let threw = false;
  try { await DL.loadDelivery(t); } catch { threw = true; }
  eq("⑧ throw 는 거부로", threw, true);
  DL.setDeliverySource(null);
  eq("⑧ 되돌리면 데모 판정", (await DL.loadDelivery(t)).status, 200);
}

console.log(`test-delivery-links: ${pass} 통과 · ${fail} 실패`);
if (fail) { bad.forEach((b) => console.log("  ✗ " + b)); process.exit(1); }
