/* ============================================================
   test-partner-sites.mjs — 전용 주문 사이트 관리의 자료 층(시안 X-6 · 명세 4.10 · 5.12 · 6.12) 회귀 테스트
   실행:  node tools/test-partner-sites.mjs   (의존성 없음 · 실패하면 exit 1)

   저장소는 메모리 대역이다(키를 골라 setItem 을 실패시켜 '사이트 키만 저장 공간 부족' 도 본다). 사이트 값은 이 시험 안에서만 넣는
   **가상 값**이다(시드에는 넣지 않는다 — 제휴기업 첫 줄은 실제 이름이라 그 아래 지어낸 값을 두지 않는다). 다루는 것:
     ① 시드 — 사이트는 제휴기업 첫 줄만 · 빈 사이트(닫음 · 닫음 안내 글 · 리본 분류 둘) · 필수 여섯 남음 · 처음 구역 · 시드 그대로 저장 가능
     ② 카탈로그 — 상품명 · key 가 유일 · 이름 · 레코드 · key 로 가리키기
     ③ 작업본 도우미 — 추가 · 수정 · 삭제(안에 든 것 · 기본 문구 막기) · 위아래 · 보임 · 홈 · 기본 문구 · 칸 · 계정 · 그림 · 순번
     ④ 검사 errors — 글자 수 경계(코드 포인트) · 줄의 필수 글 · 닫음 안내 글 · 카탈로그에 없는 상품 · 같은 섹션 중복 · 기본 문구 · 없는 그림 · 작은 창 검사
     ⑤ 공개 필수 — 하나씩 채우며 줄어듦 · 보이는 상품(섹션 · 줄 둘 다) · 회사(계정 없음 · 활성 계정 0) · 공개 고르기 막힘 · 닫기
     ⑥ 회사 계정 — 새로 고른 활성 아님 · 딸리지 않음은 오류 · 저장 때부터면 알림 · 지운 계정 · 후보는 활성만
     ⑦ 비교 — 구역마다 · 순서만 · 되돌려 같으면 같음 · 앞뒤 공백 · 그림 id · 마지막 수정은 세지 않음
     ⑧ 저장 — 공개 중 필수 빔 거부 · 닫음이면 저장 · 마지막 수정 · 참조 없는 그림 걷힘 · 같으면 쓰지 않음 · 되돌리기 · 머리 줄 상태
     ⑨ 저장 실패 — 사이트 키만 실패 → STORAGE_FULL · 저장본 그대로 · 본 키 쓰기(제휴기업)는 따로 성공 · 본 키 실패는 사이트에 영향 없음
     ⑩ 가격 — 한 벌 · 계정마다 다름(서로 다른 상품 수) · appliedPrice 를 따라감 · 이어진 계정 없음 · 상품 싣기 목록
     ⑪ 끊을 수 없는 계정 — 저장된 회사 선택지의 계정만 · 작업본은 보지 않음 · 끊기 거부 · 계정을 바꿔 저장하면 끊을 수 있음 · 고이 늘 false
     ⑫ 거래처 삭제 · 탈퇴 — 사이트는 그대로 · 지운 계정 = 딸리지 않음 · 탈퇴 = 알림
     ⑬ 저장본 읽기 — 키 없음 · 깨진 JSON · 깨진 줄 버림 · 모르는 기업 · 사이트 없는 기업 · 순번 · 본 키가 없어도 읽음 · 옛 본 키에 사이트 칸 없음
     ⑭ 화면 글 — 상태 넷 · 막힘 띠 · 공개 상태 상자 · 오류 글 조사 · 삭제 창 · 그림 오류 · 다른 화면용 글
     ⑮ 실제 이름 지킴 — 새 파일과 이 시험 파일에 제휴기업 첫 줄 이름 글자가 없음(값은 시드에서만 읽고 출력하지 않는다)
   ============================================================ */
process.env.TZ = "Asia/Seoul";
import { readFileSync } from "node:fs";
let failKey = null; // 이 글자로 시작하는 키의 setItem 을 실패시킨다(null = 실패 없음)
const mem = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (failKey !== null && k.startsWith(failKey)) throw new Error("QuotaExceededError"); m.set(k, String(v)); },
    removeItem: (k) => m.delete(k),
    _m: m,
  };
};
globalThis.localStorage = mem();
globalThis.sessionStorage = mem();
const origWarn = console.warn;
const warned = [];
console.warn = (...a) => { warned.push(a.join(" ")); };

const R = new URL("../js/", import.meta.url).href;
const { store, STORAGE_FULL, ALL_PRODUCTS, productKey, priceNum } = await import(R + "store.js");
const SEED = await import(R + "data/partner-seed.js");
const P = await import(R + "data/partners.js");
const S = await import(R + "data/partner-sites.js");

let pass = 0, fail = 0;
const bad = [];
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; bad.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`); }
};
const E = S.PARTNER_SITE_ERR;
const P1 = "p1", P2 = "p2";
const FIRST_NAME = SEED.PARTNER_SEED[0].name; // 글자로 비교 · 출력하지 않는다(⑮)
const SITES_KEY = "yeop.store.v5.sites";
const MAIN_KEY = "yeop.store.v5";
const T0 = new Date(2026, 11, 3, 10, 5);
const T1 = new Date(2026, 11, 3, 11, 40);
sessionStorage.setItem("yeop.session.v1", "admin"); // 수정한 사람 = 최고관리자(시스템)
const setClient = (id, patch) => store.setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
const keys = (arr) => arr.map((x) => x.key);
const K = (name) => productKey(ALL_PRODUCTS.find((p) => p.product === name));
const kinds = (chk) => chk.errors.map((e) => `${e.kind}:${e.field}`);

/* ── ① 시드 ─────────────────────────────────────────────── */
eq("① 사이트는 첫 줄만", [SEED.partnerHasSite(P1), SEED.partnerHasSite(P2), SEED.partnerHasSite("p9"), [...SEED.PARTNER_SITE_IDS]], [true, false, false, ["p1"]]);
eq("① partners.js 재수출", P.partnerHasSite === SEED.partnerHasSite && S.partnerHasSite === SEED.partnerHasSite, true);
eq("① 사이트 없는 기업 → null", [S.partnerSiteView(P2), S.siteDraftOf(P2), S.partnerSiteView("p9")], [null, null, null]);
const v0 = S.partnerSiteView(P1);
eq("① 첫 줄 이름은 시드에서", v0.name === FIRST_NAME, true);
eq("① 빈 사이트", [v0.saved, v0.status, v0.address, v0.lastEdit, v0.site.closedMessage, v0.site.basic, v0.site.companies.length, v0.site.departments.length,
  v0.site.categories.length, v0.site.faq.length, Object.keys(v0.site.images).length],
  [false, "CLOSED", "", null, "현재 신청을 접수하지 않습니다.", { name: "", phone: "", desc: "", hours: "", shareImage: null }, 0, 0, 0, 0, 0]);
eq("① 리본 분류 둘(틀만)", v0.site.ribbon.map((g) => [g.id, g.name, g.items.length, g.defaultId]), [["srg1", "근조", 0, null], ["srg2", "결혼", 0, null]]);
eq("① 순번", v0.site.seq, 2);
let d = S.siteDraftOf(P1);
eq("① 필수 여섯 남음(차례)", keys(S.sitePublishMissing(P1, d)), ["name", "phone", "companies", "departments", "products", "homeFaq"]);
eq("① 짧은 이름", S.sitePublishMissing(P1, d).map((m) => m.short), ["사이트 이름", "고객센터 번호", "회사 계정", "부서 목록", "노출 상품", "홈 질문"]);
eq("① 목차 점(구역)", Object.entries(S.siteCheck(P1, d).bySection).filter(([, v]) => v.missing).map(([k, v]) => `${k}${v.missing}`), ["basic2", "people2", "display1", "faq1"]);
eq("① 처음 구역 = 공개 상태", S.siteFirstSection(P1, d), "status");
eq("① 시드는 오류 없음 · 닫음이라 저장 가능", [S.siteCheck(P1, d).errors.length, S.siteCheck(P1, d).canSave], [0, true]);
eq("① 시드 그대로 저장 → 바뀐 것 없음(쓰지 않는다)", [S.partnerSiteSave(P1, d, { now: T0 }).changed, localStorage.getItem(SITES_KEY)], [false, null]);
eq("① 구역 일곱", S.SITE_SECTIONS.map((x) => `${x.num}${x.label}`), ["1기본 정보", "2신청인 선택지", "3진열", "4배너 그림", "5자주 묻는 질문", "6리본 문구 안내", "7공개 상태"]);
eq("① 한도(브리프)", S.SITE_MAX, { name: 30, desc: 60, hours: 60, phone: 20, company: 30, department: 20, category: 20, blurb: 40, section: 40, tag: 20,
  label: 30, substitute: 20, question: 60, answer: 500, phrase: 20, closedMessage: 100 });

/* ── ② 카탈로그 ─────────────────────────────────────────── */
eq("② 상품명 유일", new Set(ALL_PRODUCTS.map((p) => p.product)).size, ALL_PRODUCTS.length);
eq("② key 유일", new Set(ALL_PRODUCTS.map(productKey)).size, ALL_PRODUCTS.length);
eq("② 가리키기(key · 이름 · 레코드 · 없는 것)", [S.siteProductKeyOf(K("근조바구니")), S.siteProductKeyOf("근조바구니"), S.siteProductKeyOf(ALL_PRODUCTS[0]), S.siteProductKeyOf("없는상품"), S.siteProductKeyOf("")],
  [K("근조바구니"), K("근조바구니"), productKey(ALL_PRODUCTS[0]), null, null]);
eq("② 카탈로그 이름", [S.siteCatalogName(K("3단화환(기본형)")), S.siteCatalogName("x__y")], ["3단화환(기본형)", ""]);

/* ── ③ 작업본 도우미 ────────────────────────────────────── */
P.partnerLink(P1, "C001", T0);
P.partnerLink(P1, "C003", T0);
P.partnerLink(P1, "C004", T0);
eq("③ 계정 후보 = 딸린 활성 계정", S.siteAccountChoices(P1).map((a) => a.id), ["C001", "C003", "C004"]);
eq("③ 사이트 없는 기업의 후보", S.siteAccountChoices(P2), []);
d = S.siteDraftOf(P1);
let r = S.siteAdd(d, "company", { name: "  예시식품(주) ", clientId: "C001" });
eq("③ 회사 추가(공백 덜기 · id)", [r.ok, r.row.id, r.row.name, r.row.clientId], [true, "sco3", "예시식품(주)", "C001"]);
const co1 = r.row.id;
const co2 = S.siteAdd(d, "company", { name: "예시푸드(주)" }).row.id;
eq("③ 계정 없이 추가 → null", S.siteFind(d, co2).row.clientId, null);
const dep = ["영업1팀", "영업2팀", "구매팀"].map((name) => S.siteAdd(d, "department", { name }).row.id);
const cat1 = S.siteAdd(d, "category", { name: "근조화환", blurb: "장례식장 · 애도 현장으로" }).row.id;
const cat2 = S.siteAdd(d, "category", { name: "동서양란" }).row.id;
eq("③ 분류 기본값", (({ banner, photo, sections, blurb }) => [banner, photo, sections, blurb])(S.siteFind(d, cat2).row), [null, null, [], ""]);
const sec1 = S.siteAdd(d, "section", { title: "격식을 갖춘 기본 근조화환" }, cat1).row.id;
const sec2 = S.siteAdd(d, "section", { title: "직급별 추천", tag: "임원·이사", visible: false }, cat1).row.id;
eq("③ 섹션 부모 없음", S.siteAdd(d, "section", { title: "x" }, "sca999"), { ok: false, error: "parent" });
eq("③ 모르는 종류", S.siteAdd(d, "zzz", {}), { ok: false, error: "kind" });
const it1 = S.siteAdd(d, "item", { productKey: K("3단화환(기본형)"), label: "기본형 근조화환", substitute: "근조바구니" }, sec1).row.id;
const it2 = S.siteAdd(d, "item", { productKey: "3단화환(고급형)", label: "" }, sec1).row;
eq("③ 이름으로 싣기 · 빈 보일 이름은 카탈로그 이름", [it2.productKey, it2.label, it2.visible, it2.substitute], [K("3단화환(고급형)"), "3단화환(고급형)", true, ""]);
const it3 = S.siteAdd(d, "item", { productKey: K("3단화환(특대형)"), label: "특대형 근조화환" }, sec1).row.id;
eq("③ 같은 섹션 같은 상품 거부", S.siteAdd(d, "item", { productKey: K("3단화환(기본형)"), label: "x" }, sec1), { ok: false, error: "duplicate" });
eq("③ 카탈로그에 없는 상품 거부", S.siteAdd(d, "item", { productKey: "경조화환__4단 근조화환", label: "x" }, sec1), { ok: false, error: "product" });
const it4 = S.siteAdd(d, "item", { productKey: K("3단화환(기본형)"), label: "기본형 근조화환" }, sec2).row.id;
eq("③ 다른 섹션에 다시 싣기 → '다시 실음' 은 뒤 줄만", S.siteRepeatedItems(d), [it4]);
const faqs = [["결제는 어떻게 하나요?", "회사가 달마다 한 번에 정산합니다.", true], ["배송은 언제 하나요?", "접수한 날 배송합니다.", false], ["취소할 수 있나요?", "출발 전까지 고객센터로 알려 주세요.", false]]
  .map(([q, a, home]) => S.siteAdd(d, "faq", { q, a, home }).row.id);
const ph = ["삼가 고인의 명복을 빕니다", "깊이 애도합니다", "근조"].map((text) => S.siteAdd(d, "phrase", { text }, "srg1").row.id);
eq("③ 순번 이어감(지운 번호를 다시 쓰지 않음)", [d.seq, ph[2]], [21, "sri21"]);
eq("③ 개수", S.siteCounts(d), { companies: 2, departments: 3, categories: 2, sections: 2, items: 4, products: 3, visibleItems: 3, faq: 3, homeFaq: 1, phrases: 3 });
eq("③ 위로 · 끝에서는 그대로", [S.siteMove(d, dep[1], -1), S.siteMove(d, dep[1], -1).ok, d.departments.map((x) => x.name)],
  [{ ok: true, from: 1, to: 0, first: true, last: false }, false, ["영업2팀", "영업1팀", "구매팀"]]);
eq("③ 아래 · 맨 끝", [S.siteMove(d, dep[1], 1).ok, S.siteMove(d, dep[2], 1), d.departments.map((x) => x.name)],
  [true, { ok: false, from: 2, to: 2, first: false, last: true }, ["영업1팀", "영업2팀", "구매팀"]]);
eq("③ 줄은 같은 섹션 안에서만", [S.siteMove(d, it1, -1).ok, S.siteMove(d, it4, 1).ok, S.siteMove(d, it4, -1).ok], [false, false, false]);
eq("③ 수정 · 같은 값이면 changed false", [S.siteUpdate(d, dep[2], { name: " 구매팀 " }).changed, S.siteUpdate(d, dep[2], { name: "구매1팀" }).changed, S.siteFind(d, dep[2]).row.name],
  [false, true, "구매1팀"]);
eq("③ 수정 — 없는 id · 다른 줄의 상품으로 바꾸면 중복", [S.siteUpdate(d, "sdp999", { name: "x" }).error, S.siteUpdate(d, it3, { productKey: K("3단화환(기본형)") }).error], ["notFound", "duplicate"]);
eq("③ 수정은 정한 칸만(id · 하위 목록은 그대로)", (() => { S.siteUpdate(d, cat1, { id: "zz", sections: [], name: "근조화환" }); const c = S.siteFind(d, cat1).row; return [c.id, c.sections.length]; })(), [cat1, 2]);
eq("③ 보임 · 감춤(섹션 · 줄만)", [S.siteSetVisible(d, it3, false), S.siteSetVisible(d, it3, false).changed, S.siteSetVisible(d, dep[0], false).ok], [{ ok: true, changed: true }, false, false]);
eq("③ 홈에 보이기", [S.siteSetHome(d, faqs[1], true), S.siteSetHome(d, co1, true).ok], [{ ok: true, changed: true, homeCount: 2 }, false]);
eq("③ 기본 문구(분류마다 하나)", [S.siteSetDefaultPhrase(d, ph[0]), S.siteSetDefaultPhrase(d, ph[1]).changed, d.ribbon[0].defaultId], [{ ok: true, changed: true, group: "srg1" }, true, ph[1]]);
eq("③ 기본 문구는 지우지 않음", S.siteRemove(d, ph[1]), { ok: false, error: "ribbonDefault", group: "근조" });
eq("③ 기본이 아닌 문구 삭제 · 지운 자리", [S.siteRemove(d, ph[2]).index, d.ribbon[0].items.map((x) => x.id)], [2, [ph[0], ph[1]]]);
eq("③ 기본 문구 잠김 판정(다른 문구가 있을 때만)", [S.sitePhraseLocked(d, ph[1]), S.sitePhraseLocked(d, ph[0])], [true, false]);
eq("③ 분류의 마지막 문구가 기본이면 기본을 비우고 지움", (() => {
  const y = JSON.parse(JSON.stringify(d));
  const g = y.ribbon[0];
  const other = g.items.find((x) => x.id !== g.defaultId).id;
  const r1 = S.siteRemove(y, other).ok;
  const last = g.items[0].id;
  return [r1, S.sitePhraseLocked(y, last), S.siteRemove(y, last).ok, g.defaultId, g.items.length, S.siteCheck(P1, y).errors.filter((e) => e.kind === "ribbonDefault").length];
})(), [true, false, true, null, 0, 0]);
eq("③ 칸 넣기(글자 그대로)", [S.siteSetField(d, "name", " 예시식품 경조사 접수센터").ok, d.basic.name, S.siteSetField(d, "address", "x").ok], [true, " 예시식품 경조사 접수센터", false]);
eq("③ 계정 고르기", [S.siteSetCompanyAccount(d, co2, "C003"), S.siteSetCompanyAccount(d, co2, "C003").changed, S.siteSetCompanyAccount(d, dep[0], "C003").ok], [{ ok: true, changed: true }, false, false]);
const info = S.siteRowInfo(d, cat1);
eq("③ 분류 안에 든 것", [info.kind, info.name, info.sections, info.items], ["category", "근조화환", 2, 4]);
eq("③ 분류 삭제 → 안의 것도", (() => { const x = S.siteDraftOf(P1); const c = S.siteAdd(x, "category", { name: "a" }).row.id; const s = S.siteAdd(x, "section", { title: "b" }, c).row.id;
  S.siteAdd(x, "item", { productKey: K("근조바구니"), label: "c" }, s); const res = S.siteRemove(x, c); return [res.ok, res.info.items, x.categories.length, S.siteFind(x, s)]; })(), [true, 1, 0, null]);
eq("③ 리본 분류는 줄 도우미로 지우지 않음", [S.siteRemove(d, "srg1").ok, S.siteMove(d, "srg1", 1).ok, S.siteUpdate(d, "srg1", { name: "x" }).ok], [false, false, false]);
/* 그림 */
eq("③ 그림 넣기(공유 · 배너 · 홈 사진)", [S.siteImagePut(d, "share", { dataUrl: "data:image/jpeg;base64,AAA", name: "a.jpg", size: 3 }).ok,
  S.siteImagePut(d, `banner:${cat1}`, { dataUrl: "data:image/jpeg;base64,BBB" }).ok, S.siteImagePut(d, `photo:${cat2}`, { dataUrl: "data:image/png;base64,CCC" }).ok], [true, true, true]);
eq("③ 그림 칸이 틀림 · 그림이 아님", [S.siteImagePut(d, "banner:sca999", { dataUrl: "data:image/png;base64,x" }).error, S.siteImagePut(d, "share", { dataUrl: "javascript:x" }).error], ["slot", "image"]);
eq("③ 칸의 그림 읽기", [S.siteImageOf(d, "share").dataUrl, S.siteImageOf(d, `banner:${cat2}`)], ["data:image/jpeg;base64,AAA", null]);
eq("③ 그림 교체 → 새 id(옛 본체는 남아 있다가 저장 때 걷힘)", (() => { const old = d.basic.shareImage; S.siteImagePut(d, "share", { dataUrl: "data:image/jpeg;base64,DDD" }); return [d.basic.shareImage !== old, !!d.images[old]]; })(), [true, true]);
eq("③ 그림 막기 — 형식 · 확장자 · 용량", [S.siteImageCheck({ type: "image/gif", name: "a.gif", size: 10 }), S.siteImageCheck({ type: "image/png", name: "a.png", size: 5 * 1024 * 1024 }),
  S.siteImageCheck({ type: "image/png", name: "a.png", size: 5 * 1024 * 1024 + 1 })?.kind, S.siteImageCheck({ type: "image/jpeg", name: "a.gif", size: 1 })?.kind, S.siteImageCheck({ type: "", name: "b.JPG", size: 1 })],
  [{ kind: "type", text: "이 파일 형식은 업로드할 수 없습니다." }, null, "size", "type", null]);

/* ── ④ 검사 errors ──────────────────────────────────────── */
const x = S.siteDraftOf(P1);
const ex = (mut) => { const y = JSON.parse(JSON.stringify(d)); mut(y); return kinds(S.siteCheck(P1, y)); };
eq("④ 지금 작업본은 오류 없음", kinds(S.siteCheck(P1, d)), []);
eq("④ 사이트 이름 30자 / 31자(코드 포인트 — 이모지 하나 = 1)", [ex((y) => { y.basic.name = "가".repeat(29) + "😀"; }), ex((y) => { y.basic.name = "가".repeat(31); })], [[], ["tooLong:name"]]);
eq("④ 기본 정보 넷의 한도", ex((y) => { y.basic.phone = "1".repeat(21); y.basic.desc = "가".repeat(61); y.basic.hours = "가".repeat(61); }), ["tooLong:phone", "tooLong:desc", "tooLong:hours"]);
eq("④ 앞뒤 공백은 세지 않음", ex((y) => { y.basic.name = `  ${"가".repeat(30)}  `; }), []);
eq("④ 줄의 필수 글 · 한도", ex((y) => { y.companies[0].name = " "; y.departments[0].name = "가".repeat(21); y.categories[0].blurb = "가".repeat(41); y.categories[0].sections[0].title = "";
  y.categories[0].sections[1].tag = "가".repeat(21); y.categories[0].sections[0].items[0].label = ""; y.categories[0].sections[0].items[0].substitute = "가".repeat(21);
  y.faq[0].a = ""; y.faq[1].q = "가".repeat(61); y.ribbon[0].items[0].text = "가".repeat(21); }),
  ["required:company", "tooLong:department", "tooLong:blurb", "required:section", "required:label", "tooLong:substitute", "tooLong:tag", "required:answer", "tooLong:question", "tooLong:phrase"]);
eq("④ 답 500 / 501", [ex((y) => { y.faq[0].a = "가".repeat(500); }), ex((y) => { y.faq[0].a = "가".repeat(501); })], [[], ["tooLong:answer"]]);
eq("④ 닫음인데 안내 글 빔 · 100자 넘음", [ex((y) => { y.closedMessage = "  "; }), ex((y) => { y.closedMessage = "가".repeat(101); }), ex((y) => { y.status = "OPEN"; y.closedMessage = ""; }).includes("closedRequired:closedMessage")],
  [["closedRequired:closedMessage"], ["tooLong:closedMessage"], false]);
eq("④ 닫음 안내 글 오류 코드", (() => { const y = JSON.parse(JSON.stringify(d)); y.closedMessage = ""; return S.siteCheck(P1, y).errors[0].code; })(), E.CLOSED_MESSAGE_REQUIRED);
eq("④ 카탈로그에 없는 상품 · 같은 섹션 중복", ex((y) => { y.categories[0].sections[0].items[0].productKey = "x__y"; y.categories[0].sections[0].items[2].productKey = y.categories[0].sections[0].items[1].productKey; }),
  ["product:productKey", "duplicate:productKey"]);
eq("④ 기본 문구가 목록에 없음 · 없는 그림", ex((y) => { y.ribbon[0].defaultId = "sri999"; y.categories[1].banner = "sim999"; y.basic.shareImage = "sim998"; }),
  ["image:shareImage", "image:banner", "ribbonDefault:defaultId"]);
eq("④ 오류의 구역 · 줄 id", (() => { const y = JSON.parse(JSON.stringify(d)); y.departments[1].name = ""; const e = S.siteCheck(P1, y).errors[0]; return [e.section, e.id, e.code, e.text]; })(),
  ["people", dep[1], E.INVALID, "부서 이름을 입력해 주세요."]);
eq("④ 오류가 있으면 닫음이어도 저장 못 함", (() => { const y = JSON.parse(JSON.stringify(d)); y.basic.name = "가".repeat(31); const c = S.siteCheck(P1, y); return [c.ok, c.canSave, c.bySection.basic.errors]; })(), [false, false, 1]);
eq("④ 작은 창 검사 — 질문", S.siteRowCheck("faq", { q: " ", a: "가".repeat(501) }), { ok: false, errors: [
  { key: "q", field: "question", kind: "required", text: "질문을 입력해 주세요." }, { key: "a", field: "answer", kind: "tooLong", max: 500, text: "답은 500자까지 입력할 수 있습니다." }], lens: { q: 0, a: 501 } });
eq("④ 작은 창 검사 — 섹션(표지 글 선택)", [S.siteRowCheck("section", { title: "가", tag: "" }).ok, S.siteRowCheck("item", { label: "" }).errors[0].text, S.siteRowCheck("company", { name: "가".repeat(31) }).errors[0].text],
  [true, "사이트 표시 이름을 입력해 주세요.", "회사 이름은 30자까지 입력할 수 있습니다."]);

/* ── ⑤ 공개 필수 ─────────────────────────────────────────── */
eq("⑤ 지금 남은 것(이름만 · 번호 빔)", keys(S.sitePublishMissing(P1, d)), ["phone"]);
S.siteSetField(d, "phone", "02-0000-0000");
eq("⑤ 다 참", S.sitePublishMissing(P1, d), []);
eq("⑤ 처음 구역 = 기본 정보", S.siteFirstSection(P1, d), "basic");
const mis = (mut) => { const y = JSON.parse(JSON.stringify(d)); mut(y); return keys(S.sitePublishMissing(P1, y)); };
eq("⑤ 공백뿐인 이름 · 번호", mis((y) => { y.basic.name = "  "; y.basic.phone = " "; }), ["name", "phone"]);
eq("⑤ 번호는 꼴을 보지 않음(빈 칸만)", mis((y) => { y.basic.phone = "아무 글"; }), []);
eq("⑤ 계정 없는 회사가 하나라도", mis((y) => { y.companies[1].clientId = null; }), ["companies"]);
eq("⑤ 회사 0곳 · 부서 0개", mis((y) => { y.companies = []; y.departments = []; }), ["companies", "departments"]);
eq("⑤ 보이는 상품 — 감춘 섹션의 줄은 세지 않음", mis((y) => { y.categories[0].sections[0].visible = false; }), ["products"]);
eq("⑤ 보이는 상품 — 줄을 다 감추면", mis((y) => { y.categories[0].sections[0].items.forEach((it) => { it.visible = false; }); }), ["products"]);
eq("⑤ 홈 질문 0개", mis((y) => { y.faq.forEach((q) => { q.home = false; }); }), ["homeFaq"]);
eq("⑤ 공개 고르기 막힘(바꾸지 않음)", (() => { const y = JSON.parse(JSON.stringify(d)); y.faq.forEach((q) => { q.home = false; }); const res = S.siteSetStatus(P1, y, "OPEN"); return [res.ok, res.error, keys(res.missing), y.status]; })(),
  [false, E.REQUIRED, ["homeFaq"], "CLOSED"]);
eq("⑤ 공개 고르기(다 참 — 작업본만)", [S.siteSetStatus(P1, d, "OPEN"), d.status, store.partnerSite(P1).status], [{ ok: true, changed: true }, "OPEN", "CLOSED"]);
eq("⑤ 닫기 — 안내 글 빔이면 막힘", (() => { const y = JSON.parse(JSON.stringify(d)); y.closedMessage = ""; return [S.siteSetStatus(P1, y, "CLOSED").error, y.status]; })(), [E.CLOSED_MESSAGE_REQUIRED, "OPEN"]);
eq("⑤ 닫기 — 창 안 입력으로", (() => { const y = JSON.parse(JSON.stringify(d)); y.closedMessage = ""; const res = S.siteSetStatus(P1, y, "CLOSED", { message: "잠시 쉽니다." }); return [res.ok, y.status, y.closedMessage]; })(), [true, "CLOSED", "잠시 쉽니다."]);
eq("⑤ 모르는 상태", S.siteSetStatus(P1, d, "PAUSED").ok, false);

/* ── ⑥ 회사 계정 ─────────────────────────────────────────── */
const st = (y) => Object.fromEntries(Object.entries(S.siteCompanyStates(P1, y)).map(([k, v]) => [k, `${v.state}/${v.level}/${v.fresh ? "new" : "old"}`]));
eq("⑥ 새로 고른 활성 계정", st(d), { [co1]: "ok/ok/new", [co2]: "ok/ok/new" });
setClient("C004", { status: "승인대기" });
eq("⑥ 후보에서 빠짐(승인대기)", S.siteAccountChoices(P1).map((a) => a.id), ["C001", "C003"]);
eq("⑥ 새로 고른 계정이 활성 아님 → 오류", (() => { const y = JSON.parse(JSON.stringify(d)); y.companies[1].clientId = "C004"; const c = S.siteCheck(P1, y);
  return [st(y)[co2], c.errors.map((e) => [e.kind, e.code, e.id]), c.errors[0].text]; })(),
  ["inactive/error/new", [["company", E.COMPANY_INVALID, co2]], "‘예시푸드(주)’ 선택지에 선택한 계정은 활성 상태가 아니어서 선택할 수 없습니다. 활성 계정을 선택해 주세요."]);
eq("⑥ 딸리지 않은 계정을 새로 고름 → 오류 + 공개 필수", (() => { const y = JSON.parse(JSON.stringify(d)); y.companies[1].clientId = "C007"; return [st(y)[co2], kinds(S.siteCheck(P1, y)), keys(S.sitePublishMissing(P1, y))]; })(),
  ["gone/error/new", ["company:clientId"], ["companies"]]);
eq("⑥ 계정 없음 글(시안)", S.siteCompanyStates(P1, (() => { const y = JSON.parse(JSON.stringify(d)); y.companies[1].clientId = null; return y; })())[co2].text,
  "‘예시푸드(주)’ 선택지에 주문 접수 거래처 계정이 없습니다. 계정을 선택하거나 선택지를 삭제해 주세요.");
eq("⑥ 활성 계정에 이어진 회사가 하나도 없으면 공개 필수", (() => { setClient("C001", { status: "반려" }); setClient("C003", { status: "반려" });
  const m = keys(S.sitePublishMissing(P1, d)); setClient("C001", { status: "활성" }); setClient("C003", { status: "활성" }); return m; })(), ["companies"]);
setClient("C004", { status: "활성" });

/* ── ⑦ 비교 ─────────────────────────────────────────────── */
const saved0 = store.partnerSite(P1);
eq("⑦ 바뀐 구역", S.siteChangedSections(saved0, d), ["basic", "people", "display", "banner", "faq", "ribbon", "status"]);
eq("⑦ 같은 값", [S.siteSame(saved0, S.siteDraftOf(P1)), S.siteChangedSections(saved0, S.siteDraftOf(P1))], [true, []]);
const y7 = S.siteDraftOf(P1);
S.siteSetField(y7, "name", "  ");
eq("⑦ 공백만 넣으면 같은 값", S.siteSame(saved0, y7), true);
const tmp = S.siteAdd(y7, "department", { name: "a" }).row.id;
S.siteRemove(y7, tmp);
eq("⑦ 추가 뒤 삭제(순번만 바뀜)는 같은 값", [S.siteSame(saved0, y7), y7.seq > saved0.seq], [true, true]);
S.siteImagePut(y7, "share", { dataUrl: "data:image/png;base64,Z" });
eq("⑦ 그림은 기본 정보 구역", S.siteChangedSections(saved0, y7), ["basic"]);
eq("⑦ 마지막 수정은 세지 않음", (() => { const y = S.siteDraftOf(P1); y.updatedAt = "2020-01-01 00:00"; y.updatedBy = { name: "x" }; return S.siteSame(saved0, y); })(), true);

/* ── ⑧ 저장 ─────────────────────────────────────────────── */
r = S.partnerSiteSave(P1, d, { now: T0 });
eq("⑧ 공개 중이고 다 참 → 저장", [r.ok, r.changed, r.site.status, r.site.updatedAt, r.site.updatedBy.name, r.site.updatedBy.dept], [true, true, "OPEN", "2026-12-03 10:05", "최고관리자", "시스템"]);
eq("⑧ 앞뒤 공백은 덜어 저장", r.site.basic.name, "예시식품 경조사 접수센터");
eq("⑧ 참조 없는 그림은 걷힘", Object.keys(r.site.images).length, 3);
eq("⑧ 주소는 작업본 값을 쓰지 않음", (() => { const y = S.siteDraftOf(P1); y.address = "https://x.example.com"; S.siteSetField(y, "name", "예시식품 경조사 접수센터 [수정]"); S.partnerSiteSave(P1, y, { now: T0 }); return store.partnerSite(P1).address; })(), "");
const view8 = S.partnerSiteView(P1);
eq("⑧ 저장한 적 있음 · 마지막 수정 글", [view8.saved, view8.lastEdit.text], [true, "2026-12-03 10:05 · 최고관리자(시스템)"]);
eq("⑧ 저장 키에만 썼다", JSON.parse(localStorage.getItem(SITES_KEY)).sites.p1.basic.name, "예시식품 경조사 접수센터 [수정]");
eq("⑧ 본 키에는 사이트 칸이 없음", (() => { const m = localStorage.getItem(MAIN_KEY); return !m || !("partnerSites" in JSON.parse(m)); })(), true);
d = S.siteDraftOf(P1);
eq("⑧ 같으면 쓰지 않음", (() => { const before = localStorage.getItem(SITES_KEY); const res = S.partnerSiteSave(P1, d, { now: T1 }); return [res.ok, res.changed, res.site.updatedAt, localStorage.getItem(SITES_KEY) === before]; })(),
  [true, false, "2026-12-03 10:05", true]);
const d8 = S.siteDraftOf(P1);
d8.faq.forEach((q) => S.siteSetHome(d8, q.id, false));
r = S.partnerSiteSave(P1, d8, { now: T1 });
eq("⑧ 공개 중 필수 빔 → 거부(쓰지 않음)", [r.ok, r.error, keys(r.missing), r.errors, store.partnerSite(P1).faq.some((q) => q.home)], [false, E.REQUIRED, ["homeFaq"], [], true]);
S.siteSetStatus(P1, d8, "CLOSED");
r = S.partnerSiteSave(P1, d8, { now: T1 });
eq("⑧ 닫음이면 필수가 비어도 저장", [r.ok, r.changed, r.site.status, r.site.updatedAt], [true, true, "CLOSED", "2026-12-03 11:40"]);
eq("⑧ 닫힌 뒤 공개 다시 고르기 막힘", S.siteSetStatus(P1, S.siteDraftOf(P1), "OPEN").error, E.REQUIRED);
const d8b = S.siteDraftOf(P1);
d8b.basic.name = "가".repeat(31);
r = S.partnerSiteSave(P1, d8b, { now: T1 });
eq("⑧ 오류 → 거부 · 코드 · 칸", [r.ok, r.error, r.errors[0].field], [false, E.INVALID, "name"]);
eq("⑧ 되돌리기 = 저장본", [S.siteSame(store.partnerSite(P1), S.siteRevertDraft(P1)), S.siteRevertDraft(P1).basic.name], [true, "예시식품 경조사 접수센터 [수정]"]);
eq("⑧ 사이트 없는 기업 저장", S.partnerSiteSave(P2, d8b).error, E.NOT_FOUND);
eq("⑧ 받은 사본을 고쳐도 저장본은 그대로", (() => { const v = S.partnerSiteView(P1); v.site.basic.name = "x"; v.site.companies.length = 0; return [store.partnerSite(P1).basic.name, store.partnerSite(P1).companies.length]; })(),
  ["예시식품 경조사 접수센터 [수정]", 2]);
eq("⑧ 머리 줄 상태", [S.siteBarState(store.partnerSite(P1), S.siteDraftOf(P1)).key, S.siteBarState(store.partnerSite(P1), d8b).key, S.siteBarState(store.partnerSite(P1), d8b, { failed: true }).key,
  S.siteBarState({ ...store.partnerSite(P1), status: "OPEN" }, { ...store.partnerSite(P1), status: "OPEN" }).key], ["savedClosed", "dirty", "failed", "savedOpen"]);

/* ── ⑨ 저장 실패 ─────────────────────────────────────────── */
const savedBefore = localStorage.getItem(SITES_KEY);
const d9 = S.siteDraftOf(P1);
S.siteSetField(d9, "desc", "임직원의 거래처 경조사를 접수합니다.");
failKey = SITES_KEY;
r = S.partnerSiteSave(P1, d9, { now: T1 });
eq("⑨ 사이트 키만 실패 → STORAGE_FULL", [r.ok, r.error], [false, STORAGE_FULL]);
eq("⑨ 저장본 그대로(메모리 · 저장소)", [store.partnerSite(P1).basic.desc, localStorage.getItem(SITES_KEY) === savedBefore], ["", true]);
eq("⑨ 작업본은 그대로", d9.basic.desc, "임직원의 거래처 경조사를 접수합니다.");
eq("⑨ 그 사이 본 키 쓰기는 따로 성공", [P.partnerContractAdd(P2, { name: "예시 계약", startsOn: "2026-01-01", endsOn: "2026-12-31" }, T1).ok, JSON.parse(localStorage.getItem(MAIN_KEY)).partners.p2.contracts.length], [true, 1]);
failKey = null;
r = S.partnerSiteSave(P1, d9, { now: T1 });
eq("⑨ 다시 저장하면 됨", [r.ok, r.changed, store.partnerSite(P1).basic.desc], [true, true, "임직원의 거래처 경조사를 접수합니다."]);
(() => {
  const realSet = localStorage.setItem;
  localStorage.setItem = (k, v) => { if (k === MAIN_KEY) throw new Error("QuotaExceededError"); return realSet(k, v); };
  const ok = P.partnerNoteAdd(P2, { name: "x" }, T1).ok;
  eq("⑨ 본 키 실패는 본 키 쓰기만 되돌림 · 사이트는 그대로", [ok, store.partnerSite(P1).basic.desc], [false, "임직원의 거래처 경조사를 접수합니다."]);
  localStorage.setItem = realSet;
})();

/* ── ⑩ 가격 ─────────────────────────────────────────────── */
const d10 = S.siteDraftOf(P1);
let pi = S.sitePriceInfo(P1, d10);
eq("⑩ 한 벌(두 회사 · 다른 계정 · 같은 단가)", [pi.companies.map((c) => c.clientId), pi.accounts, pi.oneSet, pi.diffCount, pi.noAccount, pi.shownClientId], [["C001", "C003"], ["C001", "C003"], true, 0, false, "C001"]);
eq("⑩ 가격 = appliedPrice(정가)", pi.products[K("3단화환(기본형)")].price, priceNum(ALL_PRODUCTS.find((p) => p.product === "3단화환(기본형)").price));
eq("⑩ 안내 글(한 벌)", S.sitePriceNote(pi), { tone: "plain", strong: "", text: `가격은 연결된 거래처 계정의 적용 단가입니다. 거래처 상품단가 메뉴에서 수정할 수 있습니다. 현재 표시되는 가격: ${pi.shownLabel} 계정` });
store.setClientPrices("C003", { [K("3단화환(기본형)")]: 45000 });
pi = S.sitePriceInfo(P1, d10);
eq("⑩ 계정마다 다름 — 서로 다른 상품 수(다시 실은 줄은 한 번)", [pi.oneSet, pi.diffCount, pi.products[K("3단화환(기본형)")].prices.map((x) => [x.name, x.price, x.differs])],
  [false, 1, [["예시식품(주)", 50000, false], ["예시푸드(주)", 45000, true]]]);
eq("⑩ 다른 상품은 한 값", pi.products[K("3단화환(고급형)")].differs, false);
eq("⑩ 알림(warnings) · 호박 안내", [S.siteCheck(P1, d10).warnings.map((w) => [w.kind, w.count]), S.sitePriceNote(pi).tone, S.sitePriceNote(pi).strong],
  [[["price", 1]], "amber", "회사마다 연결된 계정의 단가가 상이한 상품이 1개 있습니다."]);
eq("⑩ 호박 안내 둘째 줄(시안 display-multi 문장이 먼저)", S.sitePriceNote(pi).text,
  "신청인이 선택한 회사의 계정 단가가 적용됩니다. 가격은 연결된 거래처 계정의 적용 단가입니다. 거래처 상품단가 메뉴에서 수정할 수 있습니다.");
eq("⑩ 계정 낱말 — '…계정' 으로 끝나면 꼬리를 붙이지 않음", [S.accountWord("한빛과학(주) 연구소 계정"), S.accountWord("예시식품(주)"), S.accountWord(" 예시 ")],
  ["한빛과학(주) 연구소 계정", "예시식품(주) 계정", "예시 계정"]);
eq("④ 공개 중 + 필수 빔 → canSave false · 닫음이면 true", (() => {
  const y = JSON.parse(JSON.stringify(d10)); y.basic.phone = "";
  const open = S.siteCheck(P1, { ...y, status: "OPEN" }).canSave;
  const closed = S.siteCheck(P1, { ...y, status: "CLOSED", closedMessage: "x" }).canSave;
  return [open, closed];
})(), [false, true]);
eq("⑩ 계정마다 다른 단가는 저장을 막지 않음", S.siteCheck(P1, d10).canSave, true);
store.setClientPrices("C003", {});
eq("⑩ 계약 단가를 지우면 따라감", S.sitePriceInfo(P1, d10).oneSet, true);
eq("⑩ 이어진 활성 계정이 없으면", (() => { const y = JSON.parse(JSON.stringify(d10)); y.companies.forEach((c) => { c.clientId = null; }); const p = S.sitePriceInfo(P1, y);
  return [p.noAccount, p.products[K("3단화환(기본형)")].price, S.sitePriceNote(p).text.endsWith("연결된 계정이 없어 가격을 표시할 수 없습니다.")]; })(), [true, null, true]);
const pick = S.sitePickList(P1, d10, d10.categories[0].sections[0].id);
eq("⑩ 상품 싣기 목록 — 21종 · 이미 실은 것 · 가격 · 계정", [pick.length, pick.filter((p) => p.taken).map((p) => p.name), pick[0].price, pick[0].accountLabel === pi.shownLabel],
  [ALL_PRODUCTS.length, ["3단화환(기본형)", "3단화환(고급형)", "3단화환(특대형)"], 50000, true]);

/* ── ⑪ 끊을 수 없는 계정 ───────────────────────────────── */
eq("⑪ 저장된 회사 선택지의 계정", [P.partnerClientInUse(P1, "C001"), P.partnerClientInUse(P1, "C003"), P.partnerClientInUse(P1, "C004"), P.partnerClientInUse(P1, null)], [true, true, false, false]);
eq("⑪ 끊기 전 판정 · 끊기 거부", [P.partnerUnlinkInfo(P1, "C003").inUse, P.partnerUnlink(P1, "C003")], [true, { ok: false, error: P.PARTNER_ERR.CLIENT_IN_USE }]);
eq("⑪ 쓰지 않는 계정은 끊김", P.partnerUnlink(P1, "C004").ok, true);
const d11 = S.siteDraftOf(P1);
S.siteSetCompanyAccount(d11, d11.companies[1].id, "C001");
eq("⑪ 작업본에서만 바꾼 것은 보지 않음", P.partnerClientInUse(P1, "C003"), true);
eq("⑪ 바꿔 저장하면 끊을 수 있음", [S.partnerSiteSave(P1, d11, { now: T1 }).ok, P.partnerClientInUse(P1, "C003"), P.partnerUnlink(P1, "C003").ok], [true, false, true]);
eq("⑪ 고이(사이트 없음)는 늘 false", P.partnerClientInUse(P2, "C007"), false);
eq("⑪ 주문 보기 계정(저장본 · 서로 다른 것)", S.siteOrderAccounts(P1).map((a) => a.id), ["C001"]);
eq("⑪ 사이트 없는 기업", S.siteOrderAccounts(P2), []);

/* ── ⑫ 거래처 삭제 · 탈퇴 ───────────────────────────────── */
P.partnerLink(P1, "C005", T1);
const d12 = S.siteDraftOf(P1);
S.siteSetCompanyAccount(d12, d12.companies[1].id, "C005");
eq("⑫ 저장", S.partnerSiteSave(P1, d12, { now: T1 }).ok, true);
setClient("C005", { status: "탈퇴", withdrawnAt: "2026-12-03 12:00" });
let st12 = S.siteCompanyStates(P1, S.siteDraftOf(P1))[d12.companies[1].id];
eq("⑫ 저장 때부터 이어 둔 계정이 탈퇴 → 알림만", [st12.state, st12.level, st12.account.word, st12.text],
  ["inactive", "warning", "탈퇴", "이 회사에 연결된 거래처 계정이 탈퇴 상태여서 신청을 접수할 수 없습니다. 다른 계정을 선택해 주세요."]);
eq("⑫ 다른 값 저장은 막지 않음 · 알림", (() => { const y = S.siteDraftOf(P1); S.siteSetField(y, "hours", "09:00~18:30 접수분은 당일 배송합니다."); const c = S.siteCheck(P1, y);
  return [c.errors.length, c.warnings.map((w) => w.kind), S.partnerSiteSave(P1, y, { now: T1 }).ok]; })(), [0, ["inactive"], true]);
eq("⑫ 탈퇴 계정은 가격 · 후보에서 빠짐", [S.sitePriceInfo(P1, S.siteDraftOf(P1)).accounts, S.siteAccountChoices(P1).map((a) => a.id)], [["C001"], ["C001"]]);
eq("⑫ 주문 보기에는 남음(지난 주문)", S.siteOrderAccounts(P1).map((a) => a.id), ["C001", "C005"]);
setClient("C005", { status: "활성", withdrawnAt: "" });
store.removeClient("C005");
st12 = S.siteCompanyStates(P1, S.siteDraftOf(P1))[d12.companies[1].id];
eq("⑫ 지운 계정 — 사이트는 그대로 · 딸리지 않음(저장 때부터 → 공개 필수)", [store.partnerSite(P1).companies[1].clientId, st12.state, st12.level, keys(S.sitePublishMissing(P1, S.siteDraftOf(P1)))],
  ["C005", "gone", "missing", ["companies", "homeFaq"]]);
eq("⑫ 지운 계정은 주문 보기에서 빠짐", S.siteOrderAccounts(P1).map((a) => a.id), ["C001"]);

/* ── ⑬ 저장본 읽기 ─────────────────────────────────────── */
const reread = (raw) => { if (raw === undefined) localStorage.removeItem(SITES_KEY); else localStorage.setItem(SITES_KEY, raw); warned.length = 0; store.hydrate(); return store.partnerSite(P1); };
const keep = localStorage.getItem(SITES_KEY);
eq("⑬ 다시 읽어도 같은 값", S.siteSame(JSON.parse(keep).sites.p1, reread(keep)), true);
eq("⑬ 키 없음 → 시드", [reread(undefined).basic.name, store.partnerSite(P1).seq, warned.length], ["", 2, 0]);
eq("⑬ 깨진 JSON → 시드 + 경고", [reread("{not json").status, warned.length], ["CLOSED", 1]);
eq("⑬ sites 칸이 아님 → 시드", reread(JSON.stringify({ x: 1 })).companies.length, 0);
const broken = {
  sites: {
    p2: { basic: { name: "버려야 함" } }, p9: { basic: { name: "버려야 함" } },
    p1: {
      status: "OPEN", closedMessage: "", address: " https://order.example.com ",
      basic: { name: "가".repeat(31), phone: "02-0000-0000", desc: 3, hours: null, shareImage: "sim40" },
      companies: [{ id: "sco5", name: "예시식품(주)", clientId: "C001" }, { id: "sco5", name: "같은 id" }, { id: "x1", name: "꼴" }, { id: "sco6", name: "" }, { id: "sco7", name: "계정 빈 칸", clientId: "  " }],
      departments: [{ id: "sdp8", name: "영업1팀" }, null, "문자열"],
      categories: [{ id: "sca9", name: "근조화환", blurb: "가".repeat(41), banner: "sim41", photo: "sim999", sections: [
        { id: "sse10", title: "기본", tag: "", items: [{ id: "sit11", productKey: K("근조바구니"), label: "바구니", visible: false }, { id: "sit12", productKey: "", label: "x" }] },
        { id: "sse13", title: "" },
      ] }],
      faq: [{ id: "sfq14", q: "질문", a: "답", home: true }, { id: "sfq15", q: "답 없음", a: "" }, { id: "sfq16", q: "홈 아님", a: "답", home: "yes" }],
      ribbon: [{ id: "srg1", name: "근조", items: [{ id: "sri17", text: "근조" }], defaultId: "sri99" }],
      images: { sim40: { dataUrl: "data:image/png;base64,AA", name: "a.png", size: 2 }, sim41: { dataUrl: "javascript:alert(1)" }, sim42: "x", bad: { dataUrl: "data:image/png;base64,B" } },
      updatedAt: "2026-12-02 14:20", updatedBy: { type: "staff", id: "", name: "최고관리자", dept: "시스템" }, seq: 3,
    },
  },
};
const h = reread(JSON.stringify(broken));
eq("⑬ 기본 정보 — 한도 넘은 칸 · 글 아님은 빈 칸 · 그림 참조", [h.basic, h.address], [{ name: "", phone: "02-0000-0000", desc: "", hours: "", shareImage: "sim40" }, "https://order.example.com"]);
eq("⑬ 회사 — 같은 id · 꼴 · 빈 이름 버림 · 빈 계정은 null", h.companies, [{ id: "sco5", name: "예시식품(주)", clientId: "C001" }, { id: "sco7", name: "계정 빈 칸", clientId: null }]);
eq("⑬ 부서", h.departments, [{ id: "sdp8", name: "영업1팀" }]);
eq("⑬ 분류 — 선택 글 넘침은 비움 · 없는 그림 null · 깨진 섹션 · 줄 버림 · 감춤 유지", h.categories, [{ id: "sca9", name: "근조화환", blurb: "", banner: null, photo: null,
  sections: [{ id: "sse10", title: "기본", tag: "", visible: true, items: [{ id: "sit11", productKey: K("근조바구니"), label: "바구니", substitute: "", visible: false }] }] }]);
eq("⑬ 질문 — 답 빈 줄 버림 · home 은 true 만", h.faq.map((q) => [q.id, q.home]), [["sfq14", true], ["sfq16", false]]);
eq("⑬ 리본 — 분류 하나만 있으면 그대로 · 없는 기본 문구 null", h.ribbon, [{ id: "srg1", name: "근조", items: [{ id: "sri17", text: "근조" }], defaultId: null }]);
eq("⑬ 그림 — dataUrl 꼴 · id 꼴", Object.keys(h.images), ["sim40"]);
eq("⑬ 공개 중 · 닫음 안내 글은 빈 채로", [h.status, h.closedMessage], ["OPEN", ""]);
eq("⑬ 마지막 수정 · 순번(id 최댓값)", [h.updatedAt, h.updatedBy.name, h.seq], ["2026-12-02 14:20", "최고관리자", 40]);
/* 회사 3(같은 id · 꼴 · 빈 이름) + 부서 2 + 진열 줄 1 + 섹션 1 + 질문 1 + 그림 3(꼴 · 글 아님 · id 꼴) = 11 */
eq("⑬ 버린 줄 수 경고", warned.filter((w) => w.includes("전용 주문 사이트")), ["[store] 저장된 전용 주문 사이트 기록 11건의 모양이 맞지 않아 읽지 않았습니다."]);
eq("⑬ 모르는 기업 · 사이트 없는 기업은 읽지 않음", [store.partnerSite(P2), store.get().partnerSites.p2, store.get().partnerSites.p9], [null, undefined, undefined]);
eq("⑬ 다시 읽은 뒤 새 id 는 순번 뒤로", (() => { const y = S.siteDraftOf(P1); return S.siteAdd(y, "department", { name: "새 부서" }).row.id; })(), "sdp41");
const closedEmpty = reread(JSON.stringify({ sites: { p1: { status: "CLOSED", closedMessage: "   ", ribbon: [] } } }));
eq("⑬ 닫음인데 안내 글 빔 → 시드 글 · 리본 분류가 없으면 틀", [closedEmpty.closedMessage, closedEmpty.ribbon.map((g) => g.name), closedEmpty.updatedAt, closedEmpty.updatedBy], ["현재 신청을 접수하지 않습니다.", ["근조", "결혼"], null, null]);
eq("⑬ 마지막 수정 시각이 꼴이 아니면 사람도 버림", reread(JSON.stringify({ sites: { p1: { updatedAt: "어제", updatedBy: { name: "x" } } } })).updatedBy, null);
eq("⑬ 본 키가 있어도(사이트 칸 없는 옛 저장본) 사이트 키를 읽음", (() => {
  localStorage.setItem(MAIN_KEY, JSON.stringify({ clients: store.get().clients, partners: store.get().partners }));
  return reread(JSON.stringify({ sites: { p1: { basic: { name: "예시 사이트" }, status: "CLOSED", closedMessage: "닫힘" } } })).basic.name;
})(), "예시 사이트");
eq("⑬ 본 키가 없어도 읽음", (() => { localStorage.removeItem(MAIN_KEY); return reread(JSON.stringify({ sites: { p1: { basic: { name: "예시 둘" } } } })).basic.name; })(), "예시 둘");

/* ── ⑭ 화면 글 ─────────────────────────────────────────── */
eq("⑭ 상태 넷", S.SITE_BAR_TEXT, { savedOpen: "모두 저장되었습니다. 사이트에 반영되어 있습니다.", savedClosed: "저장되었습니다. 사이트가 비공개 상태여서 공개하면 반영됩니다.",
  dirty: "저장하지 않은 변경 사항이 있습니다.", failed: "저장하지 못했습니다. 변경 사항은 유지됩니다." });
const m2 = S.SITE_REQUIRED.filter((x) => x.key === "name" || x.key === "phone");
eq("⑭ 저장 막힘 띠(시안 errors)", S.siteSaveBlockText(m2), "필수 항목 2개(사이트 이름 · 고객센터 번호)를 입력해야 저장할 수 있습니다. 공개 중인 사이트는 필수 항목을 입력하지 않은 채 저장할 수 없습니다.");
eq("⑭ 필수 칩 · 공개 칩", [S.siteRequiredChip(6), S.siteRequiredChip(0), S.siteStatusWord("OPEN"), S.siteStatusWord("CLOSED")], ["필수 항목 6개 미입력", "", "공개 중", "비공개"]);
eq("⑭ 공개 상태 상자 — 처음 · 다시 공개 막힘 · 닫힘 · 공개 중", [
  S.siteStatusBox("CLOSED", S.SITE_REQUIRED.slice(), { saved: false }),
  S.siteStatusBox("CLOSED", [S.SITE_REQUIRED[1], S.SITE_REQUIRED[3]], { saved: true, blocked: true }),
  S.siteStatusBox("CLOSED", [], { saved: true }).strong,
  S.siteStatusBox("OPEN", [], {}),
], [
  { tone: "danger", strong: "필수 항목 6개를 입력해야 사이트를 공개할 수 있습니다.", text: "현재 사이트 코드의 내용을 이관하기 전입니다." },
  { tone: "danger", strong: "필수 항목 2개(고객센터 번호 · 부서 목록)를 입력해야 사이트를 공개할 수 있습니다.", text: "" },
  "사이트가 비공개 상태입니다.",
  null,
]);
eq("⑭ 오류 글 조사(정해진 낱말)", [S.siteErrorText({ kind: "required", field: "name" }), S.siteErrorText({ kind: "required", field: "phrase" }), S.siteErrorText({ kind: "tooLong", field: "tag", max: 20 }),
  S.siteErrorText({ kind: "tooLong", field: "label", max: 30 }), S.siteErrorText({ kind: "closedRequired", field: "closedMessage" })],
  ["사이트 이름을 입력해 주세요.", "문구를 입력해 주세요.", "표지 문구는 20자까지 입력할 수 있습니다.", "사이트 표시 이름은 30자까지 입력할 수 있습니다.", "사이트를 비공개로 전환할 때 방문자에게 표시할 안내 문구를 입력해 주세요."]);
eq("⑭ 삭제 창 글", [S.siteDeleteText({ kind: "faq", name: "결제는 어떻게 하나요?" }), S.siteDeleteText({ kind: "company", name: "예시푸드(주)" }), S.siteDeleteText({ kind: "item", name: "기본형 근조화환" }),
  S.siteDeleteText({ kind: "category", name: "근조화환", sections: 2, items: 4 }), S.siteDeleteText({ kind: "section", name: "기본", items: 0 })], [
  "‘결제는 어떻게 하나요?’ 질문을 삭제합니다. 저장하면 사이트에서도 사라집니다.",
  "‘예시푸드(주)’ 회사를 삭제합니다. 저장하면 사이트에서도 사라집니다.",
  "‘기본형 근조화환’ 상품을 진열에서 제외합니다. 저장하면 사이트에서도 사라집니다.",
  "‘근조화환’ 분류를 삭제합니다. 저장하면 사이트에서도 사라집니다. 이 분류의 섹션 2개와 진열 상품 4개도 함께 삭제됩니다.",
  "‘기본’ 섹션을 삭제합니다. 저장하면 사이트에서도 사라집니다.",
]);
eq("⑭ 기본 문구 막힘 · 그림 오류 · 받는 형식", [S.siteRibbonBlockText("근조"), S.siteImageErrorText("size"), S.siteImageErrorText("fail"), S.SITE_IMAGE_HELP],
  ["이 문구는 근조 기본 문구로 사용하고 있어 삭제할 수 없습니다. 다른 문구를 기본 문구로 선택한 후 삭제해 주세요.", "파일이 너무 큽니다. 5MB 이하로 줄여 주세요.", "업로드하지 못했습니다. 다시 업로드해 주세요.",
    "사진은 JPG · PNG 파일만, 1장에 5MB까지 업로드할 수 있습니다."]);
eq("⑭ 호박 상자 갈래 — 활성 계정에 이어진 회사가 남았는가", [S.siteInactiveNote({ a: { state: "ok" }, b: { state: "inactive" } }) === S.SITE_INACTIVE_NOTE,
  S.siteInactiveNote({ b: { state: "inactive" } }) === S.SITE_INACTIVE_NOTE_NONE, S.SITE_INACTIVE_NOTE_NONE.strong.includes("저장할 수 없습니다")], [true, true, true]);
const allText = JSON.stringify([S.SITE_BAR_TEXT, S.SITE_REQUIRED, S.SITE_INACTIVE_NOTE, S.SITE_INACTIVE_NOTE_NONE,S.SITE_IMAGE_HELP, S.siteSaveBlockText(m2), S.siteStatusBox("CLOSED", [], {}), S.siteRibbonBlockText("근조"),
  S.SITE_SECTIONS, Object.values(S.SITE_FIELD).map((f) => f.word)]);
eq("⑭ 화면 글 규칙 — '—' · '해요' 체 없음", [/—/.test(allText), /(해요|어요|아요|예요)[.]/.test(allText)], [false, false]);

/* ── ⑮ 실제 이름 지킴 ────────────────────────────────────── */
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
eq("⑮ 이 시험 파일에 첫 줄 이름 글자 없음", src("./test-partner-sites.mjs").includes(FIRST_NAME), false);
eq("⑮ partner-sites.js 에 없음", src("../js/data/partner-sites.js").includes(FIRST_NAME), false);
eq("⑮ partners.js 에 없음", src("../js/data/partners.js").includes(FIRST_NAME), false);
eq("⑭ 분류 삭제 글 — 상품 0개면 섹션만", S.siteDeleteText({ kind: "category", name: "동서양란", sections: 1, items: 0 }),
  "‘동서양란’ 분류를 삭제합니다. 저장하면 사이트에서도 사라집니다. 이 분류의 섹션 1개도 함께 삭제됩니다.");
eq("⑤ 감춘 계정 줄 글 — '… 상태라' 꼴이 아님", S.siteCompanyText("inactive", "warning", "예시회사", { word: "목록 미노출" }),
  "이 회사에 연결된 거래처 계정은 목록 미노출 계정이어서 신청을 접수할 수 없습니다. 다른 계정을 선택해 주세요.");
eq("⑤ 탈퇴 계정 줄 글은 그대로", S.siteCompanyText("inactive", "warning", "예시회사", { word: "탈퇴" }),
  "이 회사에 연결된 거래처 계정이 탈퇴 상태여서 신청을 접수할 수 없습니다. 다른 계정을 선택해 주세요.");
/* X-6 새 파일 전부 — 한 목록으로 본다(새 파일이 생기면 여기에 더한다) */
for (const f of [
  "../js/util/partner-site-display.js",
  "../js/util/partner-site-display-dialogs.js",
  "../js/util/partner-site-preview.js",
  "../js/util/partner-site-sections.js",
  "../js/util/partner-site-dialogs.js",
  "../js/pages/admin-partner-site.js",
  "../js/util/leave-guard.js",
  "../css/pages/admin-partner-site.css",
]) eq(`⑮ ${f.split("/").pop()} 에 없음`, src(f).includes(FIRST_NAME), false);
eq("⑮ 이름 글자는 partner-seed.js 에 한 번", src("../js/data/partner-seed.js").split(FIRST_NAME).length - 1, 1);
eq("⑮ 시드 사이트에 지어낸 값 없음", JSON.stringify(SEED.seedPartnerSite()).replace(/"현재 신청을 접수하지 않습니다\."|"근조"|"결혼"/g, "").match(/[가-힣]/), null);
eq("⑮ 실패 글에 이름이 섞이지 않음", bad.some((l) => l.includes(FIRST_NAME)), false);

console.warn = origWarn;
console.log(`partner-sites: ${pass} passed, ${fail} failed`);
if (fail) { bad.forEach((l) => console.log("  ✗ " + l)); process.exit(1); }
