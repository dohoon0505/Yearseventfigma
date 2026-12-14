/* ============================================================
   test-partners.mjs — 커스텀 제휴기업 공통 구역의 자료 층(시안 X-5 · 명세 4.9 · 5.11 · 6.11) 회귀 테스트
   실행:  node tools/test-partners.mjs   (의존성 없음 · 실패하면 exit 1)

   저장소는 메모리 대역이다(setItem 을 일부러 실패시켜 '저장 공간 부족' 도 본다). 다루는 것:
     ① 시드 — 기업 둘(메뉴 순서) · 첫 줄은 계정 · 계약 · 다른 점 0 · 고이 = C007 · 주소 · 주소에서 기업 고르기
     ② 잇기 — 활성 · 승인대기 · 반려는 이음 · 탈퇴 · 감춤 거부 · 다른 기업 것 거부(takenBy) · 같은 기업 다시 · 없는 id · 맨 끝 · 이은 사람
     ③ 후보 찾기 — 이름 · 아이디 · 대소문자 · 탈퇴 · 감춤 · 이미 딸린 계정 제외 · 다른 기업 것은 잠긴 줄 · 순서 · 빈 검색어
     ④ 끊기 — 기록은 그대로 · 마지막 · 0개 허용 · 딸리지 않은 계정 · 끊기 전 판정
     ⑤ 이은 뒤 탈퇴 · 감춤이 되어도 딸린 채 보이고 안내 한 줄 · 가는 길 잠금이 바뀜
     ⑥ 거래처 삭제 — 딸린 계정에서 걷힘(저장본까지) · 저장소에 없는 거래처 id 는 읽을 때 거름
     ⑦ 계약 검사 — 이름 빔 · 공백뿐 · 50/51자 · 시작 · 끝 빔 · 날짜 꼴 · 순서 · 같은 날 · 윤일 · 메모 200/201 · 오류 글
     ⑧ 계약 상태 — 시작 전 · 진행 중 · 곧 끝남 경계(31 · 30 · 0일) · 다음 날 끝남 · 짧은 계약 · 자정 앞뒤 · 셋째 줄 글 · 정렬
     ⑨ 계약 쓰기 — 추가 · 수정(값 그대로면 기록 안 바뀜) · 삭제 · 없는 id · 지운 번호를 다시 쓰지 않음(다시 읽은 뒤에도)
     ⑩ 다른 점 — 검사(이름 · 주소 규칙 · 메모) · 쓰기 · 수정 기록 글
     ⑪ 읽기 값 — 거래 조건(줄바꿈) · 빈 값 · 정가와 다른 단가 수(정가와 같은 값은 0) · 추가 배송비 · 계정마다 다름 · 계정 구분 표기
     ⑫ 이어진 주문경로 — 고이 nochan · 이으면 나옴 · 사용 끈 것도 · 일반 계정만이면 없음
     ⑬ 저장 실패 — 잇기 · 끊기 · 계약 · 다른 점 모두 되돌리고 STORAGE_FULL
     ⑭ 저장본 읽기 — 옛 저장본 시드 · 깨진 줄 버림 · 모르는 기업 버림 · 두 기업에 같은 계정 → 앞 기업 · 주소 꼴 틀린 줄은 주소만 비움
     ⑮ 실제 이름 지킴 — 이 파일 · partners.js 에 제휴기업 첫 줄 이름 글자가 없음(값은 시드에서만 읽고 글자를 출력하지 않는다)
   ============================================================ */
process.env.TZ = "Asia/Seoul";
import { readFileSync } from "node:fs";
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
const origWarn = console.warn;
let warned = [];
console.warn = (...a) => { warned.push(a.join(" ")); };

const R = new URL("../js/", import.meta.url).href;
const { store, STORAGE_FULL, ALL_PRODUCTS, priceNum, productKey } = await import(R + "store.js");
const SEED = await import(R + "data/partner-seed.js");
const P = await import(R + "data/partners.js");
const CH = await import(R + "data/b2c-channels.js");
const { b2bList } = await import(R + "data/b2b-mock.js");
const { DATA_NOW } = await import(R + "data/admin-mock.js");
const { periodOf, shiftPeriod } = await import(R + "data/settlement-rules.js");

let pass = 0, fail = 0;
const bad = [];
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; bad.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`); }
};
const E = P.PARTNER_ERR;
const P1 = "p1", P2 = "p2";
const FIRST_NAME = SEED.PARTNER_SEED[0].name; // 글자로 비교 · 출력하지 않는다(⑮)
const view = (pid, now) => P.partnerView(pid, now);
const accIds = (pid) => view(pid).accounts.map((a) => a.id);
const client = (id) => store.get().clients.find((c) => c.id === id);
const setClient = (id, patch) => store.setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
sessionStorage.setItem("yeop.session.v1", "admin"); // 이은 사람 · 수정한 사람 = 최고관리자(시스템)

/* ── ① 시드 ─────────────────────────────────────────────── */
eq("① 기업 id · 메뉴 순서", P.partnerList().map((p) => p.id), ["p1", "p2"]);
eq("① 첫 줄 이름은 시드에서", P.partnerList()[0].name === FIRST_NAME && P.partnerName(P1) === FIRST_NAME && view(P1).name === FIRST_NAME, true);
eq("① 둘째 줄 이름", P.partnerList()[1].name, "고이");
eq("① 주소", P.partnerList().map((p) => p.hash), ["#/admin/partner/p1", "#/admin/partner/p2"]);
eq("① 주소에서 기업", ["#/admin/partner/p1", "#/admin/partner/p2", "#/admin/partner/p3", "#/admin/partner/p1/x", "#/admin/partner/", "", null].map(P.partnerIdOfHash),
  ["p1", "p2", null, null, null, null, null]);
eq("① 첫 줄 — 계정 · 계약 · 다른 점 0", [view(P1).accounts.length, view(P1).contracts.length, view(P1).notes.length, view(P1).channels.length], [0, 0, 0, 0]);
eq("① 고이 — C007 하나 · 계약 · 다른 점 0", [accIds(P2), view(P2).contracts.length, view(P2).notes.length], [["C007"], 0, 0]);
eq("① 시드 이은 기록 없음", [view(P2).accounts[0].linkedAt, view(P2).accounts[0].linkedBy], [null, null]);
eq("① 모르는 기업 → null", [view("p9"), view("")], [null, null]);
eq("① 정산 보기 달 = DATA_NOW 지난달", view(P2).settlementYm, shiftPeriod(periodOf(DATA_NOW), -1));
eq("① 그 계정의 기업", [P.partnerOfClient("C007"), P.partnerOfClient("C001")], [{ id: "p2", name: "고이" }, null]);

/* ── ② 잇기 ─────────────────────────────────────────────── */
const T0 = new Date(2026, 11, 2, 14, 20);
let r = P.partnerLink(P1, "C001", T0);
eq("② 활성 계정 잇기", [r.ok, r.account && r.account.id, accIds(P1)], [true, "C001", ["C001"]]);
eq("② 이은 때 · 사람", [r.account.linkedAt, r.account.linkedBy && r.account.linkedBy.name, r.account.linkedBy && r.account.linkedBy.dept], ["2026-12-02 14:20", "최고관리자", "시스템"]);
setClient("C002", { status: "승인대기" });
setClient("C003", { status: "반려" });
eq("② 승인대기 잇기", P.partnerLink(P1, "C002", T0).ok, true);
eq("② 반려 잇기", P.partnerLink(P1, "C003", T0).ok, true);
eq("② 맨 끝에 붙음(이은 순서)", accIds(P1), ["C001", "C002", "C003"]);
eq("② 탈퇴(C028) 거부", P.partnerLink(P1, "C028", T0), { ok: false, error: E.CLIENT_UNAVAILABLE });
store.hideClient("C028", T0);
setClient("C026", {});
store.hideClient("C026", T0); // 감춤만(탈퇴 아님 — 데이터 오류 대비)
eq("② 감춤 거부", P.partnerLink(P1, "C026", T0), { ok: false, error: E.CLIENT_UNAVAILABLE });
eq("② 다른 기업에 딸린 계정 거부 + 어디", P.partnerLink(P1, "C007", T0), { ok: false, error: E.CLIENT_TAKEN, takenBy: { id: "p2", name: "고이" } });
eq("② 고이 쪽에서 첫 줄 계정 — takenBy id", (() => { const x = P.partnerLink(P2, "C001", T0); return [x.error, x.takenBy.id, x.takenBy.name === FIRST_NAME]; })(), [E.CLIENT_TAKEN, "p1", true]);
eq("② 같은 기업 다시", P.partnerLink(P1, "C001", T0), { ok: false, error: E.CLIENT_LINKED });
eq("② 없는 거래처", P.partnerLink(P1, "C999", T0), { ok: false, error: E.CLIENT_NOT_FOUND });
eq("② 모르는 기업", P.partnerLink("p9", "C004", T0), { ok: false, error: E.NOT_FOUND });
eq("② 실패해도 그대로", accIds(P1), ["C001", "C002", "C003"]);

/* ── ③ 후보 찾기 ─────────────────────────────────────────── */
const cand = (pid, q) => P.partnerLinkCandidates(pid, q);
eq("③ 빈 검색어는 찾지 않음", [cand(P1, "  ").empty, cand(P1, "").rows.length], [true, 0]);
eq("③ 아이디로 · 대소문자 무시", cand(P2, "HANBIT").rows.map((x) => [x.id, x.locked, x.takenBy && x.takenBy.id]), [["C027", false, null], ["C001", true, "p1"]].sort((a, b) => (a[1] - b[1])));
eq("③ 잠긴 줄 이유 글(고이)", cand(P1, "goimemorial").rows.map((x) => [x.id, x.locked, x.why]),
  [["C007", true, "이미 다른 제휴기업(고이)에 연결된 계정입니다. 커스텀 제휴기업의 해당 기업 화면에서 먼저 연결을 해제해야 연결할 수 있습니다."]]);
eq("③ 이미 이 기업에 딸린 계정은 뺌", cand(P1, "hanbit").rows.map((x) => x.id), ["C027"]);
eq("③ 탈퇴 · 감춤은 뺌", [cand(P1, "haemaru").rows.length, cand(P1, client("C026").accountId).rows.length], [0, 0]);
eq("③ 회사명 부분 일치 · 상태 · 색", (() => { const x = cand(P2, "한빛").rows.find((y) => y.id === "C027"); return [x.status, x.statusTone, x.department, x.label]; })(),
  ["활성", "success", client("C027").department, `${client("C027").companyName} ${client("C027").department}`]);
eq("③ 승인대기 후보의 색", cand(P2, client("C002").accountId).rows.map((x) => [x.id, x.statusTone, x.locked]), [["C002", "warn", true]]);
eq("③ 순서 — 이을 수 있는 줄(가나다) → 잠긴 줄", (() => {
  const rows = cand(P2, "(주)").rows;
  const open = rows.filter((x) => !x.locked).map((x) => x.companyName);
  const firstLocked = rows.findIndex((x) => x.locked);
  return [open.join("|") === [...open].sort((a, b) => a.localeCompare(b, "ko")).join("|"), firstLocked === -1 || rows.slice(firstLocked).every((x) => x.locked)];
})(), [true, true]);
eq("③ 0건 · 결과 수 글", [P.linkZeroText("가나다"), P.linkCountText(3)], ["‘가나다’ 검색 결과가 없습니다. 이름이나 아이디를 다시 확인해 주세요.", "검색 결과 3건입니다."]);

/* ── ④ 끊기 ─────────────────────────────────────────────── */
const ordersBefore = b2bList().filter((o) => o.clientId === "C003").length;
eq("④ 끊기 전 판정 — 보통", P.partnerUnlinkInfo(P1, "C003"), { linked: true, last: false, inUse: false });
eq("④ 끊기", P.partnerUnlink(P1, "C003"), { ok: true, last: false, remaining: 2 });
eq("④ 기록은 그대로(주문 수)", b2bList().filter((o) => o.clientId === "C003").length, ordersBefore);
eq("④ 딸리지 않은 계정", P.partnerUnlink(P1, "C003"), { ok: false, error: E.CLIENT_NOT_FOUND });
eq("④ 모르는 기업", P.partnerUnlink("p9", "C001"), { ok: false, error: E.NOT_FOUND });
eq("④ 고이의 마지막 계정 — 판정", P.partnerUnlinkInfo(P2, "C007"), { linked: true, last: true, inUse: false });
eq("④ 마지막도 끊음 → 0개", [P.partnerUnlink(P2, "C007"), accIds(P2), view(P2).channels], [{ ok: true, last: true, remaining: 0 }, [], []]);
eq("④ 끊은 계정은 다시 이을 수 있음", [P.partnerLink(P2, "C007", T0).ok, accIds(P2)], [true, ["C007"]]);
eq("④ 딸리지 않은 계정 판정", P.partnerUnlinkInfo(P2, "C001"), { linked: false, last: false, inUse: false });
eq("④ 쓰는 중 훅은 지금 늘 false", P.partnerClientInUse(P1, "C001"), false);

/* ── ⑤ 이은 뒤 탈퇴 · 감춤 ───────────────────────────────── */
const acc = (pid, id) => view(pid).accounts.find((a) => a.id === id);
eq("⑤ 승인대기 · 반려 안내", [acc(P1, "C002").noteKind, acc(P1, "C002").noteText], ["pending", "승인 전이라 이 계정으로는 주문이 접수되지 않습니다."]);
P.partnerLink(P1, "C003", T0);
eq("⑤ 반려 안내 · 색", [acc(P1, "C003").noteKind, acc(P1, "C003").statusTone, acc(P1, "C003").noteText], ["rejected", "gray", "반려된 계정이라 주문이 접수되지 않습니다."]);
setClient("C003", { status: "탈퇴", withdrawnAt: "2026-11-30 15:00" });
eq("⑤ 이은 뒤 탈퇴 — 딸린 채 · 안내 · 날짜 · 잠금 없음", (() => { const a = acc(P1, "C003"); return [!!a, a.withdrawn, a.noteKind, a.withdrawnDay, a.statusTone, a.lockInfo, a.lockPricing, a.termsPending]; })(),
  [true, true, "withdrawn", "2026-11-30", "danger", false, false, false]);
eq("⑤ 탈퇴 안내 글", acc(P1, "C003").noteText, "탈퇴한 계정입니다. 지난 주문 · 정산 기록은 조회할 수 있습니다.");
store.hideClient("C003", T0);
eq("⑤ 감춤 — 안내가 이긴다 · 거래처 정보 · 단가 잠금", (() => { const a = acc(P1, "C003"); return [a.hidden, a.noteKind, a.lockInfo, a.lockPricing, a.lockWhy]; })(),
  [true, "hidden", true, true, "목록 미노출 처리된 계정이라 거래처 정보와 단가를 열 수 없습니다."]);
setClient("C004", { termsAgreedAt: null, termsFirstAgreedAt: null });
P.partnerLink(P1, "C004", T0);
eq("⑤ 활성 + 약관 동의 전", [acc(P1, "C004").termsPending, acc(P1, "C004").noteKind, acc(P1, "C004").noteText], [true, "terms", "약관 동의 전이라 정산이 자동 동의되지 않습니다."]);
eq("⑤ 보통 활성 — 안내 없음", [acc(P1, "C001").noteKind, acc(P1, "C001").noteText, acc(P1, "C001").statusTone], [null, "", "success"]);

/* ── ⑥ 거래처 삭제 ───────────────────────────────────────── */
const rawPartners = () => JSON.parse(localStorage.getItem("yeop.store.v5")).partners;
eq("⑥ 삭제 전 저장본에 있음", rawPartners().p1.clients.some((c) => c.id === "C004"), true);
store.removeClient("C004");
eq("⑥ 삭제 → 화면 · 저장본에서 걷힘", [accIds(P1).includes("C004"), rawPartners().p1.clients.some((c) => c.id === "C004")], [false, false]);
eq("⑥ 감추기는 걷지 않음", accIds(P1).includes("C003"), true);
store.setPartners((p) => ({ ...p, p1: { ...p.p1, clients: [...p.p1.clients, { id: "C404", at: null, by: null }] } }));
eq("⑥ 저장소에 없는 id 는 읽을 때 거름", [accIds(P1).includes("C404"), store.partners().p1.clients.some((c) => c.id === "C404")], [false, true]);
eq("⑥ 없는 id 는 마지막 계정 판정에서 빠짐", (() => {
  store.setPartners((p) => ({ ...p, p2: { ...p.p2, clients: [{ id: "C007", at: null, by: null }, { id: "C405", at: null, by: null }] } }));
  return P.partnerUnlinkInfo(P2, "C007").last;
})(), true);
store.setPartners((p) => ({ ...p, p1: { ...p.p1, clients: p.p1.clients.filter((c) => c.id !== "C404") }, p2: { ...p.p2, clients: [{ id: "C007", at: null, by: null }] } }));

/* ── ⑦ 계약 검사 ─────────────────────────────────────────── */
const kinds = (x) => x.errors.map((e) => `${e.field}:${e.kind}:${e.code}`);
const okC = { name: "2026 단체 공급", startsOn: "2026-03-01", endsOn: "2027-02-28", memo: "" };
eq("⑦ 정상", P.partnerContractCheck(okC).ok, true);
eq("⑦ 이름 빔 · 공백뿐", [kinds(P.partnerContractCheck({ ...okC, name: "" })), kinds(P.partnerContractCheck({ ...okC, name: "   " }))],
  [[`name:required:${E.CONTRACT_INVALID}`], [`name:required:${E.CONTRACT_INVALID}`]]);
eq("⑦ 50자 받음 · 51자 거부", [P.partnerContractCheck({ ...okC, name: "가".repeat(50) }).ok, kinds(P.partnerContractCheck({ ...okC, name: "가".repeat(51) }))],
  [true, [`name:tooLong:${E.CONTRACT_INVALID}`]]);
eq("⑦ 시작 · 끝 빔", kinds(P.partnerContractCheck({ ...okC, startsOn: "", endsOn: " " })), [`startsOn:required:${E.CONTRACT_INVALID}`, `endsOn:required:${E.CONTRACT_INVALID}`]);
eq("⑦ 셋 다 빔(빈 추가 창)", kinds(P.partnerContractCheck({})).map((k) => k.split(":")[0]), ["name", "startsOn", "endsOn"]);
eq("⑦ 날짜 꼴 — 2월 30일 · 한 자리 달", [kinds(P.partnerContractCheck({ ...okC, startsOn: "2026-02-30" })), kinds(P.partnerContractCheck({ ...okC, endsOn: "2027-2-1" }))],
  [[`startsOn:date:${E.CONTRACT_DATE_INVALID}`], [`endsOn:date:${E.CONTRACT_DATE_INVALID}`]]);
eq("⑦ 끝 < 시작 → 끝나는 날 칸", kinds(P.partnerContractCheck({ ...okC, endsOn: "2026-02-28" })), [`endsOn:order:${E.CONTRACT_DATE_INVALID}`]);
eq("⑦ 시작이 틀리면 순서는 보지 않음", kinds(P.partnerContractCheck({ ...okC, startsOn: "2026-13-01", endsOn: "2026-01-01" })), [`startsOn:date:${E.CONTRACT_DATE_INVALID}`]);
eq("⑦ 같은 날 받음 · 윤일 받음", [P.partnerContractCheck({ ...okC, startsOn: "2026-05-01", endsOn: "2026-05-01" }).ok, P.partnerContractCheck({ ...okC, endsOn: "2028-02-29" }).ok], [true, true]);
eq("⑦ 메모 200 받음 · 201 거부", [P.partnerContractCheck({ ...okC, memo: "가".repeat(200) }).ok, kinds(P.partnerContractCheck({ ...okC, memo: "가".repeat(201) }))],
  [true, [`memo:tooLong:${E.CONTRACT_INVALID}`]]);
eq("⑦ 앞뒤 공백 덜기 · 글자 수", (({ value, nameLen }) => [value.name, value.memo, nameLen])(P.partnerContractCheck({ ...okC, name: "  가 나  ", memo: " 메모 " })), ["가 나", "메모", 3]);
eq("⑦ 오류 글", [
  { field: "name", kind: "required" }, { field: "startsOn", kind: "required" }, { field: "endsOn", kind: "required" },
  { field: "name", kind: "tooLong", max: 50 }, { field: "memo", kind: "tooLong", max: 200 }, { field: "endsOn", kind: "order" },
].map((e) => P.partnerErrorText(e)), [
  "계약 이름을 입력해 주세요.", "시작일을 입력해 주세요.", "종료일을 입력해 주세요.",
  "계약 이름은 50자까지 입력할 수 있습니다.", "메모는 200자까지 입력할 수 있습니다.", "종료일은 시작일보다 앞설 수 없습니다.",
]);
eq("⑦ 빈 칸 푸터 글", [["name", "startsOn", "endsOn"], ["endsOn"], ["name", "endsOn"], ["startsOn", "endsOn"], ["endsOn", "name"], []].map(P.contractMissingText), [
  "계약 이름과 시작일, 종료일을 입력해 주세요.", "종료일을 입력해 주세요.", "계약 이름과 종료일을 입력해 주세요.",
  "시작일과 종료일을 입력해 주세요.", "계약 이름과 종료일을 입력해 주세요.", "",
]);

/* ── ⑧ 계약 상태 ─────────────────────────────────────────── */
const st = (s, e, today) => { const x = P.contractStateOf({ startsOn: s, endsOn: e }, today); return [x.state, x.daysLeft]; };
eq("⑧ 시작 전", st("2027-03-01", "2028-02-29", "2026-12-02"), ["before", 454]);
eq("⑧ 진행 중", st("2026-03-01", "2027-02-28", "2026-12-02"), ["active", 88]);
eq("⑧ 31일 → 진행 중 · 30일 → 곧 끝남", [st("2026-01-01", "2027-01-02", "2026-12-02"), st("2026-01-01", "2027-01-01", "2026-12-02")], [["active", 31], ["soon", 30]]);
eq("⑧ 18일 남음(시안)", st("2025-12-21", "2026-12-20", "2026-12-02"), ["soon", 18]);
eq("⑧ 당일 = 곧 끝남 0일 · 다음 날 끝남", [st("2026-01-01", "2026-12-02", "2026-12-02"), st("2026-01-01", "2026-12-01", "2026-12-02")], [["soon", 0], ["ended", -1]]);
eq("⑧ 짧은 계약 — 시작 전이 이긴다", st("2026-12-10", "2026-12-20", "2026-12-02"), ["before", 18]);
eq("⑧ 시작 당일은 시작 전 아님", st("2026-12-02", "2027-12-02", "2026-12-02")[0], "active");
eq("⑧ Date — 자정 앞뒤", [st("2026-01-01", "2026-12-02", new Date(2026, 11, 2, 23, 59)), st("2026-01-01", "2026-12-02", new Date(2026, 11, 3, 0, 1)), st("2026-01-01", "2026-12-02", new Date(2026, 11, 2, 0, 0))],
  [["soon", 0], ["ended", -1], ["soon", 0]]);
eq("⑧ 날 수는 해 · 서머타임과 무관(정수)", [P.daysBetween("2026-12-31", "2027-01-01"), P.daysBetween("2028-02-28", "2028-03-01"), P.daysBetween("2026-03-01", "2026-03-31")], [1, 2, 30]);
eq("⑧ 셋째 줄 글", (() => {
  const line = (s, e, t) => { const c = { startsOn: s, endsOn: e }; return P.contractStateLine(c, P.contractStateOf(c, t)); };
  return [line("2025-12-21", "2026-12-20", "2026-12-02"), line("2026-01-01", "2026-12-02", "2026-12-02"), line("2025-12-01", "2026-11-30", "2026-12-02"),
    line("2027-03-01", "2028-02-29", "2026-12-02"), line("2026-03-01", "2027-02-28", "2026-12-02")];
})(), ["종료일까지 잔여 18일입니다(2026-12-20).", "오늘 종료됩니다(2026-12-02).", "종료(2026-11-30)", "", ""]);
eq("⑧ 칩 글자", P.CONTRACT_STATES.map((s) => P.CONTRACT_STATE_WORD[s]), ["시작 전", "진행 중", "종료 임박", "종료"]);

/* ── ⑨ 계약 쓰기 ─────────────────────────────────────────── */
const NOW = new Date(2026, 11, 2, 9, 0);
const add = (pid, d, now = NOW) => P.partnerContractAdd(pid, d, now);
let c1 = add(P2, { name: "2025 화분 공급 계약", startsOn: "2025-12-01", endsOn: "2026-11-30" });
let c2 = add(P2, { name: "2025 경조화환 공급 계약", startsOn: "2025-12-21", endsOn: "2026-12-20", memo: "  " });
let c3 = add(P2, { name: "2026 단체 공급(입찰)", startsOn: "2026-03-01", endsOn: "2027-02-28", memo: "계약서 원본은 총무팀 보관" });
let c4 = add(P2, { name: "2027 단체 공급(입찰)", startsOn: "2027-03-01", endsOn: "2028-02-29" });
eq("⑨ 추가 — 번호 · 기록", [c1.ok, c1.contract.id, c1.contract.updatedAt, c1.contract.updatedBy.name, c2.contract.memo], [true, "pc1", "2026-12-02 09:00", "최고관리자", ""]);
eq("⑨ 화면 순서(상태 순)", view(P2, NOW).contracts.map((c) => [c.id, c.state]), [["pc4", "before"], ["pc3", "active"], ["pc2", "soon"], ["pc1", "ended"]]);
eq("⑨ 줄 꼴", (({ period, line, word, memo }) => [period, line, word, memo])(view(P2, NOW).contracts.find((c) => c.id === "pc2")),
  ["2025-12-21 ~ 2026-12-20", "종료일까지 잔여 18일입니다(2026-12-20).", "종료 임박", ""]);
eq("⑨ 같은 상태 — 끝나는 날 순 · 끝남은 최근 것 위", (() => {
  add(P1, { name: "A", startsOn: "2026-01-01", endsOn: "2027-06-30" });
  add(P1, { name: "B", startsOn: "2026-02-01", endsOn: "2027-03-31" });
  add(P1, { name: "C", startsOn: "2024-01-01", endsOn: "2025-01-31" });
  add(P1, { name: "D", startsOn: "2025-01-01", endsOn: "2025-12-31" });
  return view(P1, NOW).contracts.map((c) => c.name);
})(), ["B", "A", "D", "C"]);
eq("⑨ 검사 실패는 쓰지 않음", [add(P2, { name: "", startsOn: "", endsOn: "" }).error, view(P2).contracts.length], [E.CONTRACT_INVALID, 4]);
eq("⑨ 날짜 순서 실패 코드 · errors", (() => { const x = add(P2, { name: "x", startsOn: "2026-05-02", endsOn: "2026-05-01" }); return [x.error, x.errors.map((e) => e.kind)]; })(), [E.CONTRACT_DATE_INVALID, ["order"]]);
const LATER = new Date(2026, 11, 3, 10, 30);
eq("⑨ 수정 — 값 그대로면 기록 안 바뀜", (() => { const x = P.partnerContractUpdate(P2, "pc3", { name: " 2026 단체 공급(입찰) " }, LATER); return [x.ok, x.changed, x.contract.updatedAt]; })(), [true, false, "2026-12-02 09:00"]);
eq("⑨ 수정 — 바뀌면 기록", (() => { const x = P.partnerContractUpdate(P2, "pc3", { memo: "원본은 총무팀" }, LATER); return [x.ok, x.changed, x.contract.memo, x.contract.updatedAt]; })(), [true, true, "원본은 총무팀", "2026-12-03 10:30"]);
eq("⑨ 수정 검사 실패", P.partnerContractUpdate(P2, "pc3", { endsOn: "2026-01-01" }, LATER).error, E.CONTRACT_DATE_INVALID);
eq("⑨ 없는 계약 · 모르는 기업", [P.partnerContractUpdate(P2, "pc99", {}).error, P.partnerContractRemove(P2, "pc99").error, P.partnerContractAdd("p9", okC).error], [E.CONTRACT_NOT_FOUND, E.CONTRACT_NOT_FOUND, E.NOT_FOUND]);
eq("⑨ 다른 기업의 계약 번호는 없는 것", P.partnerContractRemove(P1, "pc1").error, E.CONTRACT_NOT_FOUND);
eq("⑨ 삭제", [P.partnerContractRemove(P2, "pc4").ok, view(P2).contracts.map((c) => c.id).sort()], [true, ["pc1", "pc2", "pc3"]]);
eq("⑨ 지운 번호를 다시 쓰지 않음", add(P2, okC).contract.id, "pc9");
store.hydrate();
eq("⑨ 다시 읽은 뒤에도 이어 간다", [view(P2).contracts.length, add(P2, okC).contract.id], [4, "pc10"]);

/* ── ⑩ 다른 점 ───────────────────────────────────────────── */
const nk = (d) => kinds(P.partnerNoteCheck(d));
eq("⑩ 이름 필수 · 30 · 31", [nk({ name: "" }), P.partnerNoteCheck({ name: "가".repeat(30) }).ok, nk({ name: "가".repeat(31) })],
  [[`name:required:${E.NOTE_INVALID}`], true, [`name:tooLong:${E.NOTE_INVALID}`]]);
eq("⑩ 주소 빈 값 통과 · https 통과 · 대문자 통과", [P.partnerNoteCheck({ name: "a", url: "  " }).ok, P.partnerNoteCheck({ name: "a", url: "https://order.example.com" }).ok, P.partnerNoteCheck({ name: "a", url: "HTTPS://Order.Example.com/a?b=1" }).ok], [true, true, true]);
eq("⑩ 주소 거부 — 앞머리", ["http://order.example.com", "order.example.com", "javascript:alert(1)", "www.example.com", "ftp://x.com"].map((u) => nk({ name: "a", url: u })),
  Array(5).fill([`url:scheme:${E.NOTE_URL_INVALID}`]));
eq("⑩ 주소 거부 — 꼴", ["https://", "https://order example.com", "https:// order.example.com"].map((u) => nk({ name: "a", url: u })),
  Array(3).fill([`url:form:${E.NOTE_URL_INVALID}`]));
eq("⑩ 주소 거부 — 호스트 꼴(점 없음 · 빈 마디 · 하이픈 끝)", ["https://.", "https://-", "https://order", "https://localhost", "https://a..com", "https://-a.com", "https://a-.com", "https://order.example.com."].map((u) => nk({ name: "a", url: u })),
  Array(8).fill([`url:form:${E.NOTE_URL_INVALID}`]));
eq("⑩ 주소 통과 — 하이픈 · 숫자 · 한글 호스트 · 포트", ["https://my-shop.example.co.kr/order", "https://1.2.3.4", "https://주문.한국", "https://order.example.com:8443/x"].map((u) => P.partnerNoteCheck({ name: "a", url: u }).ok), [true, true, true, true]);
eq("⑩ 주소 500 · 501", [P.partnerNoteCheck({ name: "a", url: "https://a.com/" + "x".repeat(486) }).ok, nk({ name: "a", url: "https://a.com/" + "x".repeat(487) })], [true, [`url:tooLong:${E.NOTE_URL_INVALID}`]]);
eq("⑩ 메모 500 · 501", [P.partnerNoteCheck({ name: "a", memo: "가".repeat(500) }).ok, nk({ name: "a", memo: "가".repeat(501) })], [true, [`memo:tooLong:${E.NOTE_INVALID}`]]);
eq("⑩ 앞뒤 공백 덜기", P.partnerNoteCheck({ name: " 전용 주문 사이트 ", url: " https://order.example.com ", memo: " m " }).value, { name: "전용 주문 사이트", url: "https://order.example.com", memo: "m" });
eq("⑩ 오류 글", [{ field: "name", kind: "required" }, { field: "name", kind: "tooLong", max: 30 }, { field: "url", kind: "scheme" }, { field: "url", kind: "form" }, { field: "url", kind: "tooLong", max: 500 }, { field: "memo", kind: "tooLong", max: 500 }]
  .map((e) => P.partnerErrorText(e, "note")), [
  "이름을 입력해 주세요.", "이름은 30자까지 입력할 수 있습니다.", "주소는 https:// 로 시작해야 합니다.",
  "주소 형식을 확인해 주세요(예: https://order.example.com).", "링크 주소는 500자까지 입력할 수 있습니다.", "메모는 500자까지 입력할 수 있습니다.",
]);
let n1 = P.partnerNoteAdd(P2, { name: "전용 주문 사이트", url: "https://order.example.com", memo: "임직원이 신청" }, NOW);
let n2 = P.partnerNoteAdd(P2, { name: "리본 보내는분 표기", memo: "대표이사 명의로 통일" }, NOW);
eq("⑩ 추가 — 번호는 계약과 한 순번 · 추가한 순서", [n1.note.id, n2.note.id, view(P2).notes.map((n) => n.name)], ["pn11", "pn12", ["전용 주문 사이트", "리본 보내는분 표기"]]);
eq("⑩ 수정 기록 글", n1.note.edited, "2026-12-02 09:00 · 최고관리자(시스템) 수정");
eq("⑩ 주소 오류 추가 거부", P.partnerNoteAdd(P2, { name: "x", url: "http://a.com" }).error, E.NOTE_URL_INVALID);
eq("⑩ 수정 — 그대로 · 바뀜 · 주소 비우기", (() => {
  const a = P.partnerNoteUpdate(P2, "pn12", { name: "리본 보내는분 표기" }, LATER);
  const b = P.partnerNoteUpdate(P2, "pn11", { url: "" }, LATER);
  return [a.changed, a.note.updatedAt, b.changed, b.note.url, b.note.updatedAt];
})(), [false, "2026-12-02 09:00", true, "", "2026-12-03 10:30"]);
eq("⑩ 없는 줄 · 삭제", [P.partnerNoteUpdate(P2, "pn99", {}).error, P.partnerNoteRemove(P2, "pn99").error, P.partnerNoteRemove(P2, "pn12").ok, view(P2).notes.map((n) => n.id)],
  [E.NOTE_NOT_FOUND, E.NOTE_NOT_FOUND, true, ["pn11"]]);
eq("⑩ 기록 사람 없음 → 글", (() => {
  store.setPartners((p) => ({ ...p, p2: { ...p.p2, notes: [...p.p2.notes, { id: "pn13", name: "옛 줄", url: "", memo: "", updatedAt: "2026-11-01 10:00", updatedBy: null }] } }));
  const t = view(P2).notes.find((n) => n.id === "pn13").edited;
  P.partnerNoteRemove(P2, "pn13");
  return t;
})(), "2026-11-01 10:00 · 처리자 기록 없음 수정");

/* ── ⑪ 읽기 값 ───────────────────────────────────────────── */
eq("⑪ 고이 C007 — 없음 · 없음 · 더함", (({ clientNote, customPrices, excludeSurcharge, surchargeWord, channel }) => [clientNote, customPrices, excludeSurcharge, surchargeWord, channel])(acc(P2, "C007")),
  ["", 0, false, "합산", "고이"]);
P.partnerUnlink(P2, "C007");
P.partnerLink(P2, "C011", T0);
P.partnerLink(P2, "C014", T0);
eq("⑪ 거래 조건 — 줄바꿈 그대로 · 앞뒤 공백만", acc(P2, "C011").clientNote, client("C011").clientNote.trim());
eq("⑪ 거래 조건 줄 수", acc(P2, "C011").clientNote.split("\n").length, 4);
eq("⑪ 추가 배송비 — C014 더하지 않음 · C011 더함", [acc(P2, "C014").surchargeWord, acc(P2, "C011").surchargeWord, acc(P2, "C014").excludeSurcharge], ["미합산", "합산", true]);
const p0 = ALL_PRODUCTS[0], pA = ALL_PRODUCTS[1], pB = ALL_PRODUCTS[2];
const [k0, kA, kB] = [p0, pA, pB].map(productKey);
store.setClientPrices("C011", { [k0]: priceNum(p0.price) + 5000, [kA]: priceNum(pA.price), [kB]: 0 });
eq("⑪ 정가와 다른 단가 — 정가와 같은 값 · 0 은 세지 않음", [acc(P2, "C011").customPrices, store.contractCount("C011")], [1, 1]);
eq("⑪ 계정마다 다름", acc(P2, "C014").customPrices, store.contractCount("C014"));
eq("⑪ 계정 구분 · 표시 이름(사업자번호 공유)", (() => { P.partnerLink(P2, "C027", T0); const a = acc(P2, "C027"); return [a.department, a.label, a.companyName]; })(),
  [client("C027").department, `${client("C027").companyName} ${client("C027").department}`, client("C027").companyName]);
eq("⑪ 공유하지 않는 계정은 회사명 그대로", acc(P2, "C011").label, client("C011").companyName);
eq("⑪ 옛 저장본 — excludeSurcharge 칸 없음 → 더함", (() => {
  setClient("C014", { excludeSurcharge: undefined });
  const w = acc(P2, "C014").surchargeWord;
  setClient("C014", { excludeSurcharge: true });
  return w;
})(), "합산");

/* ── ⑫ 이어진 주문경로 ───────────────────────────────────── */
eq("⑫ 일반 계정만 → channels 없음", view(P2).channels, []);
P.partnerLink(P2, "C007", T0);
eq("⑫ 고이 계정 → nochan(이어진 주문경로 0)", view(P2).channels, [{ channel: "고이", accountIds: ["C007"], routes: [] }]);
CH.b2cChannelUpdate("ch2", { salesChannel: "고이" });
CH.b2cChannelUpdate("ch5", { salesChannel: "고이" });
CH.b2cChannelSetEnabled("ch5", false);
eq("⑫ 이으면 나옴 · B2C 유입설정 순서 · 사용 끈 것도", view(P2).channels[0].routes, [
  { id: "ch2", name: CH.b2cChannelName("ch2"), enabled: true, order: 2 },
  { id: "ch5", name: CH.b2cChannelName("ch5"), enabled: false, order: 5 },
]);
setClient("C007", { status: "탈퇴", withdrawnAt: "2026-11-30 15:00" });
eq("⑫ 탈퇴 계정의 채널도 센다", view(P2).channels.length, 1);
setClient("C007", { status: "활성", withdrawnAt: undefined });
CH.b2cChannelUpdate("ch2", { salesChannel: null });
CH.b2cChannelUpdate("ch5", { salesChannel: null });
CH.b2cChannelSetEnabled("ch5", true);

/* ── ⑬ 저장 실패 ─────────────────────────────────────────── */
const snap = () => JSON.stringify(store.partners());
const before = snap();
const contractId = view(P2).contracts[0].id;
failSet = true;
const fails = [
  P.partnerLink(P2, "C005", T0),
  P.partnerUnlink(P2, "C007"),
  P.partnerContractAdd(P2, okC, NOW),
  P.partnerContractUpdate(P2, contractId, { memo: "새 메모" }, NOW),
  P.partnerContractRemove(P2, contractId),
  P.partnerNoteAdd(P2, { name: "새 줄" }, NOW),
  P.partnerNoteUpdate(P2, "pn11", { memo: "바뀜" }, NOW),
  P.partnerNoteRemove(P2, "pn11"),
].map((x) => x.error);
failSet = false;
eq("⑬ 모두 STORAGE_FULL", fails, Array(8).fill(STORAGE_FULL));
eq("⑬ 되돌림", snap() === before, true);
eq("⑬ store 함수도 false", (() => { failSet = true; const x = store.setPartners((p) => ({ ...p, p2: { ...p.p2, notes: [] } })); failSet = false; return [x, view(P2).notes.length]; })(), [false, 1]);

/* ── ⑭ 저장본 읽기 ───────────────────────────────────────── */
const put = (partners, extra = {}) => {
  const raw = JSON.parse(localStorage.getItem("yeop.store.v5"));
  if (partners === undefined) delete raw.partners; else raw.partners = partners;
  Object.assign(raw, extra);
  localStorage.setItem("yeop.store.v5", JSON.stringify(raw));
  warned = [];
  store.hydrate();
};
put(undefined);
eq("⑭ 칸 없는 옛 저장본 → 시드", [accIds(P1), accIds(P2), view(P2).contracts.length], [[], ["C007"], 0]);
put("객체 아님");
eq("⑭ 객체가 아니면 시드", accIds(P2), ["C007"]);
put({
  p1: {
    clients: ["C001", { id: "C007" }, { id: "" }, 5, { id: "C002", at: "깨짐", by: "사람" }, { id: "C003", at: "2026-12-01 10:00", by: { type: "staff", id: "s1", name: "최고관리자", dept: "시스템" } }],
    contracts: [
      { id: "pc3", name: "좋음", startsOn: "2026-01-01", endsOn: "2026-12-31", memo: "m", updatedAt: "2026-12-01 10:00", updatedBy: null },
      { id: "pc4", name: "순서 틀림", startsOn: "2026-12-31", endsOn: "2026-01-01" },
      { id: "pc5", name: "", startsOn: "2026-01-01", endsOn: "2026-12-31" },
      { id: "pc6", name: "날짜 깨짐", startsOn: "2026-02-30", endsOn: "2026-12-31" },
      { id: "x7", name: "번호 꼴", startsOn: "2026-01-01", endsOn: "2026-12-31" },
      { id: "pc3", name: "겹친 번호", startsOn: "2026-01-01", endsOn: "2026-12-31" },
      { id: "pc8", name: "긴 메모", startsOn: "2026-01-01", endsOn: "2026-12-31", memo: "가".repeat(201) },
    ],
    notes: [
      { id: "pn9", name: "주소 틀림", url: "http://a.com", memo: "" },
      { id: "pn10", name: "가".repeat(31) },
      { id: "pc3", name: "계약과 겹친 번호" },
      { id: "pn11", name: "좋음", url: "https://a.com", memo: "가".repeat(501) },
    ],
  },
  p2: { clients: ["C007", "C011"], contracts: [], notes: [] },
  p9: { clients: ["C012"], contracts: [], notes: [] },
}, { partnerSeq: 20 });
eq("⑭ 계정 — 같은 계정은 앞 기업 · 깨진 줄 버림", [accIds(P1), accIds(P2)], [["C001", "C007", "C002", "C003"], ["C011"]]);
eq("⑭ 이은 때 · 사람은 모양이 맞을 때만", view(P1).accounts.map((a) => [a.linkedAt, a.linkedBy && a.linkedBy.name]), [[null, null], [null, null], [null, null], ["2026-12-01 10:00", "최고관리자"]]);
eq("⑭ 계약 — 깨진 줄 버림 · 긴 메모만 비움", view(P1).contracts.map((c) => [c.id, c.memo]).sort(), [["pc3", "m"], ["pc8", ""]]);
eq("⑭ 다른 점 — 주소만 비움 · 메모만 비움 · 깨진 줄 버림", view(P1).notes.map((n) => [n.id, n.url, n.memo]), [["pn9", "", ""], ["pn11", "https://a.com", ""]]);
eq("⑭ 모르는 기업은 버림", Object.keys(store.partners()), ["p1", "p2"]);
eq("⑭ 버린 줄은 경고 한 번", warned.filter((w) => w.includes("제휴기업")).length, 1);
eq("⑭ 마지막 번호(partnerSeq)를 이어 간다", P.partnerNoteAdd(P1, { name: "다음" }).note.id, "pn21");
put({ p1: { clients: [], contracts: [], notes: [] } });
eq("⑭ 저장본에 없는 기업 칸은 시드", [accIds(P1), accIds(P2)], [[], ["C007"]]);
put({ p1: { clients: ["C007"], contracts: [], notes: [] } });
eq("⑭ 시드 계정이 앞 기업에 있으면 앞 기업이 가짐", [accIds(P1), accIds(P2)], [["C007"], []]);
put({ p1: { clients: [], contracts: [{ id: "pc40", name: "가", startsOn: "2026-01-01", endsOn: "2026-01-01" }], notes: [] } }, { partnerSeq: 3 });
eq("⑭ 저장된 줄의 최댓값 뒤로", P.partnerContractAdd(P1, okC).contract.id, "pc41");

/* ── ⑮ 실제 이름 지킴 ────────────────────────────────────── */
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
eq("⑮ 이 시험 파일에 첫 줄 이름 글자 없음", src("./test-partners.mjs").includes(FIRST_NAME), false);
eq("⑮ partners.js 에 첫 줄 이름 글자 없음", src("../js/data/partners.js").includes(FIRST_NAME), false);
eq("⑮ 이름 글자는 partner-seed.js 에 있음", src("../js/data/partner-seed.js").includes(FIRST_NAME), true);
eq("⑮ 실패 글에 이름이 섞이지 않음", bad.some((l) => l.includes(FIRST_NAME)), false);

console.warn = origWarn;
console.log(`partners: ${pass} passed, ${fail} failed`);
if (fail) { bad.forEach((l) => console.log("  ✗ " + l.split(FIRST_NAME).join("(제휴기업 첫 줄)"))); process.exit(1); }
