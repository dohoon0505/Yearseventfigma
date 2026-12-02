/* ============================================================
   test-b2c-channels.mjs — B2C 주문경로 목록(시안 X-4 'B2C 유입설정' · 명세 5.6a · 6.4 '주문경로 목록' · 4.8) 회귀 테스트
   실행:  node tools/test-b2c-channels.mjs   (의존성 없음 · 실패하면 exit 1)

   저장소는 메모리 대역이다(setItem 을 일부러 실패시켜 '저장 공간 부족' 도 본다). 다루는 것:
     ① 시드 여섯(이름 · 설명 · 순서 · 사용 · 매출 채널 없음) · 시드 주문이 번호로 가리킴 · 처리 이력 첫 줄
     ② 검사 — 이름 필수 · 공백뿐 · 20자 · 같은 이름(앞뒤 공백) · 자기 이름 · 설명 30자 · 매출 채널 '일반' · 글자 수(띄어쓰기 · 이모지 1)
     ③ 추가(맨 끝 · 새 번호) · 수정 · 끄기 · 켜기 · 등록 창 목록(사용인 것만 순서대로)
     ④ 순서 — 위 · 아래 · 끝에서 그대로 · 임의 위치 · 통째로(빠짐없이 한 번씩)
     ⑤ 삭제 — 주문에 쓰인 것은 거부(취소한 주문도 센다) · 0건은 삭제 · 지운 번호를 다시 쓰지 않음
     ⑥ 이름 수정 → 지난 주문의 표시 이름은 새 이름 · 처리 이력 첫 줄은 접수 때 글자
     ⑦ 저장 실패 — 되돌리고 STORAGE_FULL(추가 · 수정 · 순서 · 삭제)
     ⑧ 대시보드 — 통합 = B2C + B2B('일반') + 채널들 · 이어 붙이면 B2C 에서 빠지고 채널에 더해지며 통합은 그대로 · 채널 노출 · 도넛 탭 나누기
     ⑨ 저장본 읽기(hydrate) — 깨진 줄 버림 · 빈 배열은 빈 목록 · 매출 채널 '일반'/모르는 값 → null · 같은 이름 · 칸 없는 옛 저장본은 시드
   ============================================================ */
process.env.TZ = "Asia/Seoul";
let failSet = false;
const mem = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (failSet) throw new Error("QuotaExceededError"); m.set(k, String(v)); },
    removeItem: (k) => m.delete(k),
    _m: m,
  };
};
globalThis.localStorage = mem();
globalThis.sessionStorage = mem();

const R = new URL("../js/", import.meta.url).href;
const { store, STORAGE_FULL } = await import(R + "store.js");
const B2C = await import(R + "data/b2c-mock.js");
const CH = await import(R + "data/b2c-channels.js");
const SALES = await import(R + "data/b2c-sales.js");
const SEED = await import(R + "data/b2c-channel-seed.js");
const { CLIENT_CHANNELS, channelOf } = await import(R + "data/admin-mock.js");
const { b2bList } = await import(R + "data/b2b-mock.js");

let pass = 0, fail = 0;
const bad = [];
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; bad.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`); }
};
const ERR = CH.B2C_CHANNEL_ERR;
const names = () => CH.b2cChannelList().map((c) => c.name);
const ids = () => CH.b2cChannelList().map((c) => c.id);
const order = (id) => B2C.b2cList().find((o) => o.id === id);

/* ── ① 시드 ─────────────────────────────────────────────── */
const SEED_NAMES = ["네이버 스토어", "카카오톡 채널", "전화 주문", "자사몰", "인스타그램 DM", "거래처 직접"];
eq("① 시드 여섯 이름 · 순서", names(), SEED_NAMES);
eq("① 시드 번호", ids(), ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6"]);
eq("① 시드 설명(예전 B2C_CHANNEL_META 글)", CH.b2cChannelList().map((c) => c.description),
  ["스마트스토어 주문 유입", "상담 후 수동 접수", "유선 상담 · 계좌 입금", "직접 결제 · PG 정산", "DM 상담 · 송금 확인", "거래처가 직접 접수"]);
eq("① 시드 모두 사용 · 매출 채널 없음", CH.b2cChannelList().every((c) => c.enabled === true && c.salesChannel === null), true);
eq("① order 는 1부터", CH.b2cChannelList().map((c) => c.order), [1, 2, 3, 4, 5, 6]);
eq("① 개수 줄", CH.b2cChannelSummary(), { total: 6, enabled: 6 });
eq("① 시드 주문은 번호로 가리킨다(이름 칸 없음)", B2C.b2cList().map((o) => [o.channelId, "channel" in o]),
  [["ch1", false], ["ch2", false], ["ch3", false], ["ch4", false], ["ch5", false], ["ch6", false]]);
eq("① 번호 → 지금 이름", B2C.b2cList().map((o) => CH.b2cChannelName(o.channelId)), SEED_NAMES);
eq("① 처리 이력 첫 줄", order("b1").history[0].label, "주문 접수 · 네이버 스토어");
eq("① 예전 B2C_CHANNELS · B2C_CHANNEL_META 는 없다", ["B2C_CHANNELS" in B2C, "B2C_CHANNEL_META" in B2C], [false, false]);
eq("① 주문 수(취소 b5 포함)", CH.b2cChannelOrderCounts(), { ch1: 1, ch2: 1, ch3: 1, ch4: 1, ch5: 1, ch6: 1 });
eq("① 없는 번호의 이름은 빈 글자", [CH.b2cChannelName("ch99"), CH.b2cChannelName(""), CH.b2cChannelById("ch99")], ["", "", null]);
eq("① 매출 채널 후보 = '일반' 이 아닌 거래처 매출 채널", CH.salesChannelOptions(), CLIENT_CHANNELS.filter((c) => c !== "일반"));
eq("① 시드 파일은 얼려 있다", Object.isFrozen(SEED.B2C_CHANNEL_SEED) && Object.isFrozen(SEED.B2C_CHANNEL_SEED[0]), true);

/* ── ② 검사 ─────────────────────────────────────────────── */
const kinds = (r) => r.errors.map((e) => `${e.field}:${e.kind}:${e.code}`);
eq("② 빈 이름", kinds(CH.b2cChannelCheck({ name: "" })), [`name:required:${ERR.NAME_INVALID}`]);
eq("② 공백뿐", kinds(CH.b2cChannelCheck({ name: "   " })), [`name:required:${ERR.NAME_INVALID}`]);
eq("② 20자는 받는다", CH.b2cChannelCheck({ name: "가".repeat(20) }).ok, true);
eq("② 21자 거부", kinds(CH.b2cChannelCheck({ name: "가".repeat(21) })), [`name:tooLong:${ERR.NAME_INVALID}`]);
eq("② 띄어쓰기도 한 글자", CH.b2cChannelCheck({ name: "가 나" }).nameLen, 3);
eq("② 이모지 하나는 1", SEED.charLen("꽃🌸"), 2);
eq("② 앞뒤 공백은 덜고 센다", (({ name, nameLen }) => ({ name, nameLen }))(CH.b2cChannelCheck({ name: "  자사몰2  " })), { name: "자사몰2", nameLen: 4 });
eq("② 같은 이름(앞뒤 공백)", kinds(CH.b2cChannelCheck({ name: " 자사몰 " })), [`name:taken:${ERR.NAME_TAKEN}`]);
eq("② 자기 이름은 통과", CH.b2cChannelCheck({ name: "자사몰" }, { exceptId: "ch4" }).ok, true);
eq("② 다른 줄의 이름은 수정에서도 거부", kinds(CH.b2cChannelCheck({ name: "자사몰" }, { exceptId: "ch1" })), [`name:taken:${ERR.NAME_TAKEN}`]);
eq("② 설명 30자는 받는다", CH.b2cChannelCheck({ name: "새 경로", description: "가".repeat(30) }).ok, true);
eq("② 설명 31자 거부", kinds(CH.b2cChannelCheck({ name: "새 경로", description: "가".repeat(31) })), [`description:tooLong:${ERR.DESCRIPTION_INVALID}`]);
eq("② 매출 채널 '일반' 거부", kinds(CH.b2cChannelCheck({ name: "새 경로", salesChannel: "일반" })), [`salesChannel:invalid:${ERR.SALES_CHANNEL_INVALID}`]);
eq("② 매출 채널 모르는 값 거부", CH.b2cChannelCheck({ name: "새 경로", salesChannel: "없는채널" }).ok, false);
eq("② 매출 채널 '고이' · null 은 받는다", [CH.b2cChannelCheck({ name: "새 경로", salesChannel: "고이" }).ok, CH.b2cChannelCheck({ name: "새 경로", salesChannel: null }).ok], [true, true]);
eq("② 여러 오류는 위 칸부터", kinds(CH.b2cChannelCheck({ name: "", description: "가".repeat(31), salesChannel: "일반" })),
  [`name:required:${ERR.NAME_INVALID}`, `description:tooLong:${ERR.DESCRIPTION_INVALID}`, `salesChannel:invalid:${ERR.SALES_CHANNEL_INVALID}`]);

/* ── ③ 추가 · 수정 · 끄기 ───────────────────────────────── */
const addBad = CH.b2cChannelAdd({ name: "전화 주문" });
eq("③ 같은 이름 추가 거부", [addBad.ok, addBad.error, CH.b2cChannelList().length], [false, ERR.NAME_TAKEN, 6]);
const a = CH.b2cChannelAdd({ name: "  예시몰A ", description: " 예시 설명 " });
eq("③ 추가 성공 · 맨 끝 · 새 번호 ch7 · 공백 덜어 저장", [a.ok, a.channel.id, a.channel.name, a.channel.description, a.channel.order, a.channel.enabled, a.channel.salesChannel],
  [true, "ch7", "예시몰A", "예시 설명", 7, true, null]);
eq("③ 목록 맨 끝", names().at(-1), "예시몰A");
const b = CH.b2cChannelAdd({ name: "예시 부고장", enabled: false, salesChannel: "고이" });
eq("③ 꺼진 채 · 매출 채널을 달고 추가", [b.channel.id, b.channel.enabled, b.channel.salesChannel], ["ch8", false, "고이"]);
eq("③ 등록 창 목록 = 사용인 것만 순서대로", CH.b2cChannelList({ enabled: true }).map((c) => c.id), ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7"]);
eq("③ 끈 것만", CH.b2cChannelList({ enabled: false }).map((c) => c.id), ["ch8"]);
const u = CH.b2cChannelUpdate("ch7", { description: "바뀐 설명", salesChannel: "고이" });
eq("③ 수정 — 준 칸만", [u.ok, u.channel.name, u.channel.description, u.channel.salesChannel], [true, "예시몰A", "바뀐 설명", "고이"]);
eq("③ 수정 — 매출 채널 비우기", CH.b2cChannelUpdate("ch7", { salesChannel: null }).channel.salesChannel, null);
eq("③ 수정 — 같은 이름 거부", CH.b2cChannelUpdate("ch7", { name: "자사몰" }).error, ERR.NAME_TAKEN);
eq("③ 수정 — 없는 번호", CH.b2cChannelUpdate("ch99", { name: "x" }).error, ERR.NOT_FOUND);
eq("③ 끄기", [CH.b2cChannelSetEnabled("ch3", false).channel.enabled, CH.b2cChannelSummary()], [false, { total: 8, enabled: 6 }]);
eq("③ 끈 주문경로도 지난 주문 이름은 보인다", CH.b2cChannelName(order("b3").channelId), "전화 주문");
eq("③ 등록 창에서 빠진다", CH.b2cChannelList({ enabled: true }).some((c) => c.id === "ch3"), false);
eq("③ 다시 켜면 그 자리", [CH.b2cChannelSetEnabled("ch3", true).ok, CH.b2cChannelList({ enabled: true }).map((c) => c.id).indexOf("ch3")], [true, 2]);
eq("③ 매출 채널 변경 영향", CH.b2cSalesChannelImpact("ch1", "고이"), { from: null, to: "고이", orders: 1, changed: true });
eq("③ 매출 채널 그대로면 changed false · 0건도 돌려준다", CH.b2cSalesChannelImpact("ch7", null), { from: null, to: null, orders: 0, changed: false });

/* ── ④ 순서 ─────────────────────────────────────────────── */
eq("④ 아래로", [CH.b2cChannelMove("ch1", 1).moved, ids().slice(0, 3)], [true, ["ch2", "ch1", "ch3"]]);
eq("④ 위로", [CH.b2cChannelMove("ch1", -1).moved, ids().slice(0, 2)], [true, ["ch1", "ch2"]]);
eq("④ 맨 위에서 위로는 그대로", [CH.b2cChannelMove("ch1", -1).moved, ids()[0]], [false, "ch1"]);
eq("④ 맨 아래에서 아래로는 그대로", CH.b2cChannelMove("ch8", 1).moved, false);
const mt = CH.b2cChannelMoveTo("ch8", 0);
eq("④ 임의 위치(맨 위로)", [mt.moved, mt.index, ids()[0]], [true, 0, "ch8"]);
eq("④ 범위 밖은 끝으로 당긴다", [CH.b2cChannelMoveTo("ch8", 99).index, ids().at(-1)], [7, "ch8"]);
eq("④ 순서가 등록 창 카드 순서", CH.b2cChannelList({ enabled: true }).map((c) => c.id)[0], "ch1");
eq("④ 통째로 — 빠지면 거부", CH.b2cChannelReorder(["ch1", "ch2"]).error, ERR.ORDER_INVALID);
eq("④ 통째로 — 겹치면 거부", CH.b2cChannelReorder(["ch1", "ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7"]).error, ERR.ORDER_INVALID);
const rev = ids().slice().reverse();
eq("④ 통째로 — 뒤집기", [CH.b2cChannelReorder(rev).ok, ids()], [true, rev]);
CH.b2cChannelReorder(["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7", "ch8"]);
eq("④ 순서 저장됨(저장본)", JSON.parse(localStorage.getItem("yeop.store.v5")).b2cChannels.map((c) => c.id), ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6", "ch7", "ch8"]);
eq("④ 저장본에는 order 칸이 없다", "order" in JSON.parse(localStorage.getItem("yeop.store.v5")).b2cChannels[0], false);

/* ── ⑤ 삭제 ─────────────────────────────────────────────── */
const r1 = CH.b2cChannelRemove("ch1");
eq("⑤ 주문에 쓰인 것은 거부", [r1.ok, r1.error, r1.orders, CH.b2cChannelRemovable("ch1")], [false, ERR.IN_USE, 1, false]);
eq("⑤ 취소한 주문(b5 · ch5)도 센다", [order("b5").status, CH.b2cChannelRemove("ch5").error], ["취소", ERR.IN_USE]);
eq("⑤ 0건은 삭제", [CH.b2cChannelRemovable("ch7"), CH.b2cChannelRemove("ch7").ok, ids().includes("ch7")], [true, true, false]);
eq("⑤ 없는 번호", CH.b2cChannelRemove("ch7").error, ERR.NOT_FOUND);
eq("⑤ 지운 번호를 다시 쓰지 않는다", CH.b2cChannelAdd({ name: "새 경로" }).channel.id, "ch9");
eq("⑤ 저장본의 마지막 번호", JSON.parse(localStorage.getItem("yeop.store.v5")).b2cChannelSeq, 9);
// 새 주문경로로 주문을 받으면 삭제할 수 없다
B2C.b2cUpsert({ ...order("b2"), id: "t-new", orderNo: "B2C-T-1", channelId: "ch9", history: [] });
eq("⑤ 새 주문이 생기면 삭제 거부", [CH.b2cChannelOrderCount("ch9"), CH.b2cChannelRemove("ch9").error], [1, ERR.IN_USE]);
B2C.b2cRemove("t-new");
eq("⑤ 주문을 지우면 다시 삭제 가능", CH.b2cChannelRemove("ch9").ok, true);

/* ── ⑥ 이름 수정 ────────────────────────────────────────── */
eq("⑥ 이름 수정", CH.b2cChannelUpdate("ch1", { name: "네이버 쇼핑" }).channel.name, "네이버 쇼핑");
eq("⑥ 지난 주문은 새 이름", CH.b2cChannelName(order("b1").channelId), "네이버 쇼핑");
eq("⑥ 처리 이력 첫 줄은 접수 때 글자 그대로", order("b1").history[0].label, "주문 접수 · 네이버 스토어");
eq("⑥ 옛 이름은 이제 비어 있다(다른 줄이 쓸 수 있다)", CH.b2cChannelCheck({ name: "네이버 스토어" }).ok, true);
CH.b2cChannelUpdate("ch1", { name: "네이버 스토어" });

/* ── ⑦ 저장 실패 ────────────────────────────────────────── */
const before = JSON.stringify(CH.b2cChannelList());
const savedBefore = localStorage.getItem("yeop.store.v5");
failSet = true;
const fAdd = CH.b2cChannelAdd({ name: "실패 경로" });
const fUpd = CH.b2cChannelUpdate("ch2", { name: "실패 이름" });
const fOff = CH.b2cChannelSetEnabled("ch2", false);
const fMov = CH.b2cChannelMove("ch2", 1);
const fDel = CH.b2cChannelRemove("ch8");
failSet = false;
eq("⑦ 저장 실패 — 다섯 쓰기 모두 STORAGE_FULL", [fAdd, fUpd, fOff, fMov, fDel].map((r) => [r.ok, r.error]),
  [[false, STORAGE_FULL], [false, STORAGE_FULL], [false, STORAGE_FULL], [false, STORAGE_FULL], [false, STORAGE_FULL]]);
eq("⑦ 목록은 그대로(되돌림)", JSON.stringify(CH.b2cChannelList()), before);
eq("⑦ 저장본도 그대로", localStorage.getItem("yeop.store.v5"), savedBefore);
eq("⑦ store 함수도 false", (() => { failSet = true; const r = store.setB2cChannels((p) => p.slice(1)); failSet = false; return [r, CH.b2cChannelList().length]; })(), [false, 7]);

/* ── ⑧ 대시보드 ─────────────────────────────────────────── */
const clients = store.get().clients;
const chOfB2b = (o) => channelOf(clients.find((c) => c.id === o.clientId));
const live = (o) => o.status !== "취소";
const b2cAll = B2C.b2cList().filter(live);
const b2bAll = b2bList().filter(live).filter((o) => String(o.date || "").startsWith(String(new Date().getFullYear()))); // 양은 상관없다 — 같은 묶음으로 비교
const sumChannels = (k, chs) => chs.reduce((s, ch) => s + k.channel(ch).amount, 0);
const allChs = (k) => [...new Set(["일반", ...CLIENT_CHANNELS, ...k.channels()])];
const check = (label, routes) => {
  const k = SALES.kpiMonthOf({ b2cOrders: b2cAll, b2bOrders: b2bAll, routes, channelOfB2b: chOfB2b });
  eq(`⑧ ${label} — 통합 금액 = B2C + 채널들(일반 포함)`, k.total.amount, k.b2c.amount + sumChannels(k, allChs(k)));
  eq(`⑧ ${label} — 통합 건수 = B2C + 채널들`, k.total.count, k.b2c.count + allChs(k).reduce((s, ch) => s + k.channel(ch).count, 0));
  return k;
};
const plain = CH.b2cChannelList().map((c) => ({ ...c, salesChannel: null }));
const k0 = check("이어진 주문경로 없음", plain);
eq("⑧ 이어진 것이 없으면 B2C = B2C 전부", [k0.b2c.count, k0.b2c.amount], [b2cAll.length, b2cAll.reduce((s, o) => s + o.amount, 0)]);
const linked = plain.map((c) => (c.id === "ch2" ? { ...c, salesChannel: "고이" } : c));
const k1 = check("ch2 를 고이에 이음", linked);
const ch2Amt = b2cAll.filter((o) => o.channelId === "ch2").reduce((s, o) => s + o.amount, 0);
eq("⑧ 이으면 B2C 에서 빠진다", [k0.b2c.amount - k1.b2c.amount, k0.b2c.count - k1.b2c.count], [ch2Amt, 1]);
eq("⑧ 이으면 고이에 더해진다", [k1.channel("고이").amount - k0.channel("고이").amount, k1.channel("고이").count - k0.channel("고이").count], [ch2Amt, 1]);
eq("⑧ 통합은 그대로", [k1.total.amount, k1.total.count], [k0.total.amount, k0.total.count]);
eq("⑧ B2B('일반') 카드는 그대로", k1.channel("일반"), k0.channel("일반"));
eq("⑧ 끈 주문경로라도 이어진 채널로 센다", SALES.kpiMonthOf({ b2cOrders: b2cAll, routes: linked.map((c) => (c.id === "ch2" ? { ...c, enabled: false } : c)) }).channel("고이").count, 1);
eq("⑧ 채널 노출 — 거래처에 고이가 없고 이어진 주문경로도 없으면 숨김", SALES.activeSalesChannels(CLIENT_CHANNELS, ["일반"], plain), []);
eq("⑧ 채널 노출 — 이어진 주문경로만 있어도 보인다", SALES.activeSalesChannels(CLIENT_CHANNELS, ["일반"], linked), ["고이"]);
eq("⑧ 채널 노출 — 거래처가 있으면 보인다(예전 그대로)", SALES.activeSalesChannels(CLIENT_CHANNELS, clients.map(channelOf), plain), ["고이"]);
eq("⑧ 채널 노출 — '일반' 은 카드가 아니다", SALES.activeSalesChannels(CLIENT_CHANNELS, ["일반"], [{ id: "x", salesChannel: "일반" }]), []);
// 도넛 탭 — B2B · B2C · 채널들이 B2C 주문을 빠짐없이 한 번씩 나눈다(전체 = 합)
const tabs = ["b2b", "b2c", ...CLIENT_CHANNELS.filter((c) => c !== "일반").map((c) => `ch:${c}`)];
const counts = (routes) => tabs.map((t) => B2C.b2cList().filter(SALES.mixB2cKeep(t, routes)).length);
const totalAll = B2C.b2cList().filter(SALES.mixB2cKeep("all", linked)).length;
eq("⑧ 도넛 — 이어진 것 없음: B2C 탭이 전부", counts(plain), [0, B2C.b2cList().length, ...tabs.slice(2).map(() => 0)]);
eq("⑧ 도넛 — 나눈 합 = 전체", counts(linked).reduce((a, b) => a + b, 0), totalAll);
eq("⑧ 도넛 — ch2 는 고이 탭", [B2C.b2cList().filter(SALES.mixB2cKeep("ch:고이", linked)).map((o) => o.channelId), B2C.b2cList().filter(SALES.mixB2cKeep("b2c", linked)).some((o) => o.channelId === "ch2")],
  [["ch2"], false]);
eq("⑧ 지금 목록으로 판정(b2cSalesChannelOf)", (() => {
  CH.b2cChannelUpdate("ch2", { salesChannel: "고이" });
  const r = CH.b2cSalesChannelOf(order("b2"));
  CH.b2cChannelUpdate("ch2", { salesChannel: null });
  return [r, CH.b2cSalesChannelOf(order("b2"))];
})(), ["고이", null]);

/* ── ⑨ 저장본 읽기 ──────────────────────────────────────── */
const put = (b2cChannels, extra = {}) => {
  const raw = JSON.parse(localStorage.getItem("yeop.store.v5"));
  if (b2cChannels === undefined) delete raw.b2cChannels; else raw.b2cChannels = b2cChannels;
  Object.assign(raw, extra);
  localStorage.setItem("yeop.store.v5", JSON.stringify(raw));
  store.hydrate();
};
put([
  { id: "ch1", name: " 네이버 스토어 ", description: "설명", enabled: true, salesChannel: "일반" },
  { id: "ch2", name: "네이버 스토어", description: "", enabled: true, salesChannel: null },   // 같은 이름 → 버림
  { id: "ch1", name: "다른 이름", description: "", enabled: true, salesChannel: null },        // 같은 번호 → 버림
  { id: "x3", name: "번호가 틀림" },                                                            // 번호 꼴 → 버림
  { id: "ch4", name: "", enabled: true },                                                       // 빈 이름 → 버림
  { id: "ch5", name: "가".repeat(21) },                                                         // 21자 → 버림
  { id: "ch6", name: "설명이 김", description: "가".repeat(31), enabled: "yes", salesChannel: "모름" },
  null, "줄 아님",
  { id: "ch12", name: "고이 연결", salesChannel: "고이", enabled: false },
]);
eq("⑨ 깨진 줄 버림 · 남은 줄 정리", CH.b2cChannelList().map((c) => [c.id, c.name, c.description, c.enabled, c.salesChannel]), [
  ["ch1", "네이버 스토어", "설명", true, null],
  ["ch6", "설명이 김", "", true, null],
  ["ch12", "고이 연결", "", false, "고이"],
]);
eq("⑨ 새 번호는 저장된 최댓값 뒤", CH.b2cChannelAdd({ name: "다음" }).channel.id, "ch13");
put([]);
eq("⑨ 빈 배열은 빈 목록 그대로", [CH.b2cChannelList().length, CH.b2cChannelSummary()], [0, { total: 0, enabled: 0 }]);
eq("⑨ 빈 목록 — 지난 주문 이름은 빈 글자(화면이 '경로 미상')", CH.b2cChannelName(order("b1").channelId), "");
put(undefined);
eq("⑨ 칸 없는 옛 저장본은 시드", names(), SEED_NAMES);
put("배열 아님");
eq("⑨ 배열이 아니면 시드", ids(), ["ch1", "ch2", "ch3", "ch4", "ch5", "ch6"]);
put(undefined, { b2cChannelSeq: 40 });
eq("⑨ 마지막 번호(b2cChannelSeq)를 이어 간다", CH.b2cChannelAdd({ name: "또 다음" }).channel.id, "ch41");

console.log(`b2c-channels: ${pass} passed, ${fail} failed`);
if (fail) { bad.forEach((l) => console.log("  ✗ " + l)); process.exit(1); }
