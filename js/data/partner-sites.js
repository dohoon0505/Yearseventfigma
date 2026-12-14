/* ============================================================
   partner-sites.js — 전용 주문 사이트 관리(제휴기업 화면의 기업별 구역 · 시안 X-6 · 명세 4.10 · 5.12 · 6.12)의
   읽기 · 작업본 · 검사 · 저장. 화면(admin-partner 의 사이트 구역 · 그 작은 창)은 **이 모듈만** 부른다 — store.partnerSite/
   setPartnerSite 를 직접 부르지 말 것(partners.js · b2c-channels.js 와 같은 약속).

   저장 방식(앞선 화면들과 다르다): 모든 수정은 **작업본**(siteDraftOf 가 준 깊은 사본)에 쓰이고 머리 줄 '저장' 한 번
   (partnerSiteSave)으로 사이트 전체를 쓴다(= 곧 공개 · 명세 6.12 PUT 한 덩어리). 작은 창의 주 버튼('확인' · '이 상품 싣기')은
   아래 작업본 도우미만 부르고 저장소에 쓰지 않는다.
   - 작업본 도우미(siteAdd · siteUpdate · siteRemove · siteMove · siteSetVisible · siteSetHome · siteSetDefaultPhrase · siteSetField ·
     siteSetStatus · siteSetCompanyAccount · siteImagePut)는 **넘겨받은 작업본을 그 자리에서 고치고** 결과 객체를 돌려준다
     (저장소를 부르지 않는다 · 화면이 배열을 직접 만지지 않게). 기본 정보 칸의 입력은 siteSetField 로 글자 그대로(입력 중 덜지 않는다 —
     비교 · 저장이 앞뒤 공백을 던다).
   - 검사는 세 갈래이고 섞지 않는다(브리프 2.3): **errors**(늘 저장을 막는다 — 자료가 틀린 것) · **missing**(공개 필수 6 — 공개 중일
     때만 저장을 막는다) · **warnings**(알리기만). 필수 칩 · 목차 점 · '공개하려면 필요한 값' 목록 · 막힘 띠는 모두 siteCheck 하나를 본다.
   - 가격은 저장하지 않는다 — 읽을 때 회사 선택지에 이어진 계정마다 store.appliedPrice(복제 금지 · 2026-09-17 결정).

   import 방향: 이 모듈 → store · partner-seed · partners · settlement-rules · b2c-channel-seed · util/actor.
   그 어느 것도 이 모듈을 부르지 않는다(순환 없음 — partners.js 의 partnerClientInUse 는 store 를 직접 읽는다).
   ============================================================ */
import { store, STORAGE_FULL, ALL_PRODUCTS, productKey, priceNum } from "../store.js";
import {
  SITE_ID_PREFIX, SITE_MAX, SITE_RIBBON_GROUPS, SITE_SEED_CLOSED_MESSAGE,
  SITE_IMAGE_TYPES, SITE_IMAGE_MAX_MB, SITE_IMAGE_MAX_BYTES, SITE_IMAGE_SIDE, SITE_IMAGE_QUALITY,
  PARTNER_SITE_IDS, partnerHasSite,
} from "./partner-seed.js";
import { partnerView, partnerName } from "./partners.js";
import { fmtAt } from "./settlement-rules.js";
import { charLen } from "./b2c-channel-seed.js";
import { currentActor, actorLabel } from "../util/actor.js";

export {
  SITE_ID_PREFIX, SITE_MAX, SITE_RIBBON_GROUPS, SITE_SEED_CLOSED_MESSAGE,
  SITE_IMAGE_TYPES, SITE_IMAGE_MAX_MB, SITE_IMAGE_MAX_BYTES, SITE_IMAGE_SIDE, SITE_IMAGE_QUALITY,
  PARTNER_SITE_IDS, partnerHasSite, STORAGE_FULL, charLen,
};

/** 오류 코드 — 명세 6.12 의 응답 코드와 같은 낱말(서버 400 의 데모 대역). NOT_FOUND · INVALID 는 명세가 이름을 짓지 않은 경우에 데모가 지은 낱말. */
export const PARTNER_SITE_ERR = Object.freeze({
  NOT_FOUND: "PARTNER_SITE_NOT_FOUND",                               // 데모 · 사이트가 없는 기업(p2 등) · 모르는 기업
  INVALID: "PARTNER_SITE_INVALID",                                   // 데모 · 필수 글 빔 · 글자 수 초과 · 같은 섹션에 같은 상품 · 없는 그림
  REQUIRED: "PARTNER_SITE_REQUIRED",                                 // 400 · 공개 중인데 공개 필수가 빔(missing)
  COMPANY_INVALID: "PARTNER_SITE_COMPANY_INVALID",                   // 400 · 새로 고른 계정이 딸린 계정이 아님 · 활성이 아님
  PRODUCT_INVALID: "PARTNER_SITE_PRODUCT_INVALID",                   // 400 · 카탈로그에 없는 상품
  CLOSED_MESSAGE_REQUIRED: "PARTNER_SITE_CLOSED_MESSAGE_REQUIRED",   // 400 · 닫음인데 닫음 안내 글이 빔
  RIBBON_DEFAULT_INVALID: "PARTNER_SITE_RIBBON_DEFAULT_INVALID",     // 400 · 기본 문구가 그 분류 목록에 없음
});

/** 구역 일곱(목차 차례 · 시안). key 는 검사 결과 · 다른 점 세기 · '채우러 가기' 가 쓰는 이름. */
export const SITE_SECTIONS = Object.freeze([
  Object.freeze({ key: "basic", num: 1, label: "기본 정보" }),
  Object.freeze({ key: "people", num: 2, label: "신청인 선택지" }),
  Object.freeze({ key: "display", num: 3, label: "진열" }),
  Object.freeze({ key: "banner", num: 4, label: "배너 그림" }),
  Object.freeze({ key: "faq", num: 5, label: "자주 묻는 질문" }),
  Object.freeze({ key: "ribbon", num: 6, label: "리본 문구 안내" }),
  Object.freeze({ key: "status", num: 7, label: "공개 상태" }),
]);

/** 공개 필수 여섯(차례 고정 · 시안 '공개하려면 필요한 값'). label = 목록 줄의 긴 이름 · short = 띠 · 상자 괄호의 짧은 이름(시안 꼴) ·
 *  section = 목차 점이 서는 구역 · field = '채우러 가기' 가 초점을 둘 칸 이름(기본 정보는 그 입력 · 나머지는 그 목록). */
export const SITE_REQUIRED = Object.freeze([
  Object.freeze({ key: "name", section: "basic", field: "name", label: "사이트 이름", short: "사이트 이름" }),
  Object.freeze({ key: "phone", section: "basic", field: "phone", label: "고객센터 번호", short: "고객센터 번호" }),
  Object.freeze({ key: "companies", section: "people", field: "companies", label: "회사 1개 이상(모든 회사가 계정에 연결됨)", short: "회사 계정" }),
  Object.freeze({ key: "departments", section: "people", field: "departments", label: "부서 1개 이상", short: "부서 목록" }),
  Object.freeze({ key: "products", section: "display", field: "categories", label: "노출 상품 1개 이상", short: "노출 상품" }),
  Object.freeze({ key: "homeFaq", section: "faq", field: "faq", label: "홈 노출 질문 1개 이상", short: "홈 질문" }),
]);

/** 글 칸 — 한도 · 칸 이름(오류 글) · 구역. 줄 종류(kind)마다 칸이 정해져 있다(SITE_ROW_FIELDS). */
export const SITE_FIELD = Object.freeze({
  name: { word: "사이트 이름", max: SITE_MAX.name, section: "basic" },
  phone: { word: "고객센터 번호", max: SITE_MAX.phone, section: "basic" },
  desc: { word: "사이트 설명", max: SITE_MAX.desc, section: "basic" },
  hours: { word: "배송 가능 시간 안내", max: SITE_MAX.hours, section: "basic" },
  closedMessage: { word: "비공개 안내 문구", max: SITE_MAX.closedMessage, section: "status" },
  company: { word: "회사 이름", max: SITE_MAX.company, section: "people" },
  department: { word: "부서 이름", max: SITE_MAX.department, section: "people" },
  category: { word: "분류 이름", max: SITE_MAX.category, section: "display" },
  blurb: { word: "한 줄 설명", max: SITE_MAX.blurb, section: "display" },
  section: { word: "섹션 제목", max: SITE_MAX.section, section: "display" },
  tag: { word: "표지 문구", max: SITE_MAX.tag, section: "display" },
  label: { word: "사이트 표시 이름", max: SITE_MAX.label, section: "display" },
  substitute: { word: "대체상품 문구", max: SITE_MAX.substitute, section: "display" },
  question: { word: "질문", max: SITE_MAX.question, section: "faq" },
  answer: { word: "답", max: SITE_MAX.answer, section: "faq" },
  phrase: { word: "문구", max: SITE_MAX.phrase, section: "ribbon" },
});
/** 줄 종류 → 자료 칸 → 글 칸 이름(SITE_FIELD 키) · 필수 여부. 작은 창 검사(siteRowCheck)와 저장 검사가 같은 표를 쓴다. */
export const SITE_ROW_FIELDS = Object.freeze({
  company: Object.freeze({ name: { field: "company", req: true } }),
  department: Object.freeze({ name: { field: "department", req: true } }),
  category: Object.freeze({ name: { field: "category", req: true }, blurb: { field: "blurb", req: false } }),
  section: Object.freeze({ title: { field: "section", req: true }, tag: { field: "tag", req: false } }),
  item: Object.freeze({ label: { field: "label", req: true }, substitute: { field: "substitute", req: false } }),
  faq: Object.freeze({ q: { field: "question", req: true }, a: { field: "answer", req: true } }),
  phrase: Object.freeze({ text: { field: "phrase", req: true } }),
});
/** 줄 종류 → 구역 · 삭제 창 낱말(조사는 이 정해진 낱말에 붙인다). */
export const SITE_KIND = Object.freeze({
  company: { section: "people", word: "회사" }, // 목록 · 추가 버튼과 같은 낱말(2026-12-03 2차 검토 — 예전 '회사 선택지')
  department: { section: "people", word: "부서" },
  category: { section: "display", word: "분류" },
  section: { section: "display", word: "섹션" },
  item: { section: "display", word: "상품" },
  faq: { section: "faq", word: "질문" },
  phrase: { section: "ribbon", word: "문구" },
});

/* ── 작은 도우미 ─────────────────────────────────────────── */

const str = (x) => (typeof x === "string" ? x : x == null ? "" : String(x));
const trim = (x) => str(x).trim();
const fail = (error, more = {}) => ({ ok: false, error, ...more });
/** 정해진 낱말의 받침(한글 끝 글자) — 조사 고르기. 사람이 입력한 글자에는 쓰지 않는다. */
const hasBatchim = (word) => {
  const c = str(word).charCodeAt(str(word).length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
};
const eul = (w) => `${w}${hasBatchim(w) ? "을" : "를"}`;
const eun = (w) => `${w}${hasBatchim(w) ? "은" : "는"}`;
/** 정해진 낱말 뒤 '을/를' — 구역 모듈(partner-site-sections · display)이 함께 쓴다(사람이 입력한 글자에는 쓰지 않는다). */
export const siteEul = eul;
/** 계정 이름 + '계정' — 이름(계정 구분이 든 글)이 이미 '계정' 으로 끝나면 꼬리를 붙이지 않는다('한빛과학(주) 연구소 계정 계정' 막기 · 2026-12-03 2차 검토). */
export const accountWord = (label) => { const s = trim(label); return /계정$/.test(s) ? s : `${s} 계정`; };

const CATALOG = new Map(ALL_PRODUCTS.map((p) => [productKey(p), p]));
/** 카탈로그 상품 레코드(`productKey` = '분류__상품명') — 없으면 null. */
export const siteProduct = (key) => CATALOG.get(str(key)) || null;
/** 카탈로그 이름(관리자 사이트 상품 이름) — 없으면 "". */
export const siteCatalogName = (key) => (siteProduct(key) || {}).product || "";
/** 카탈로그 상품을 가리키는 값으로 바꾼다(레코드 · 이름 · key 아무것이나) — 없으면 null. 상품명은 카탈로그 안에서 유일하다(시험이 지킨다). */
export function siteProductKeyOf(p) {
  if (!p) return null;
  if (typeof p === "object") return CATALOG.has(productKey(p)) ? productKey(p) : null;
  if (CATALOG.has(p)) return p;
  const rec = ALL_PRODUCTS.find((x) => x.product === p);
  return rec ? productKey(rec) : null;
}

const listOf = (draft, kind, parentId) => {
  if (kind === "company") return draft.companies;
  if (kind === "department") return draft.departments;
  if (kind === "category") return draft.categories;
  if (kind === "faq") return draft.faq;
  if (kind === "section") return (draft.categories.find((c) => c.id === parentId) || {}).sections || null;
  if (kind === "item") {
    for (const c of draft.categories) { const s = c.sections.find((x) => x.id === parentId); if (s) return s.items; }
    return null;
  }
  if (kind === "phrase") return (draft.ribbon.find((g) => g.id === parentId) || {}).items || null;
  return null;
};
const kindOfId = (id) => {
  const s = str(id);
  const hit = Object.entries(SITE_ID_PREFIX).find(([, pre]) => new RegExp(`^${pre}\\d+$`).test(s));
  return hit ? hit[0] : null;
};
const newId = (draft, kind) => {
  draft.seq = (Number.isInteger(draft.seq) ? draft.seq : 0) + 1;
  return `${SITE_ID_PREFIX[kind]}${draft.seq}`;
};
/** 줄의 이름(삭제 창 · 버튼 이름에 쓰는 글) — 종류마다 칸이 다르다. */
const rowName = (kind, row) => {
  if (!row) return "";
  if (kind === "section") return trim(row.title);
  if (kind === "item") return trim(row.label);
  if (kind === "faq") return trim(row.q);
  if (kind === "phrase") return trim(row.text);
  return trim(row.name);
};

/* ── 읽기 ─────────────────────────────────────────────── */

/** 저장된 사이트 + 머리 줄에 쓸 값(명세 6.12 GET /api/partners/{id}/site 꼴) — 사이트가 없는 기업이면 null.
 *  → { pid, name(제휴기업 이름 — 에어브로), site(깊은 사본), saved(저장한 적이 있음 — 시드 그대로면 false),
 *      status, address(""이면 화면이 주소 줄을 뺀다), lastEdit: { at, by, label, text } | null } */
export function partnerSiteView(pid) {
  const site = store.partnerSite(pid);
  if (!site) return null;
  const lastEdit = site.updatedAt
    ? { at: site.updatedAt, by: site.updatedBy, label: actorLabel(site.updatedBy) || "처리자 기록 없음", text: "" }
    : null;
  if (lastEdit) lastEdit.text = `${lastEdit.at} · ${lastEdit.label}`;
  return { pid, name: partnerName(pid), site, saved: !!site.updatedAt, status: site.status, address: site.address || "", lastEdit };
}
/** 작업본 = 저장본의 깊은 사본(화면이 고치는 유일한 값) — 사이트가 없는 기업이면 null. 되돌리기도 이것이다(siteRevertDraft). */
export const siteDraftOf = (pid) => store.partnerSite(pid);
export const siteRevertDraft = siteDraftOf;

/** 저장할 꼴로 다듬은 사본 — 글 칸의 앞뒤 공백을 덜고 · 참조 없는 그림을 걷는다. 비교(siteSame)와 저장이 같은 함수를 쓴다.
 *  withImages = false 면 그림 본체를 복사하지 않는다(비교는 id 로만 한다 — 입력마다 도는 비교가 큰 dataUrl 을 복사하지 않게). */
function cleanSite(s, withImages = true) {
  const c = JSON.parse(JSON.stringify({ ...s, images: withImages ? s.images || {} : {} }));
  c.closedMessage = trim(c.closedMessage);
  c.address = trim(c.address);
  ["name", "phone", "desc", "hours"].forEach((k) => { c.basic[k] = trim(c.basic[k]); });
  c.companies.forEach((r) => { r.name = trim(r.name); });
  c.departments.forEach((r) => { r.name = trim(r.name); });
  c.categories.forEach((cat) => {
    cat.name = trim(cat.name); cat.blurb = trim(cat.blurb);
    cat.sections.forEach((sec) => {
      sec.title = trim(sec.title); sec.tag = trim(sec.tag);
      sec.items.forEach((it) => { it.label = trim(it.label); it.substitute = trim(it.substitute); });
    });
  });
  c.faq.forEach((r) => { r.q = trim(r.q); r.a = trim(r.a); });
  c.ribbon.forEach((g) => g.items.forEach((p) => { p.text = trim(p.text); }));
  const used = new Set(imageRefs(c));
  c.images = Object.fromEntries(Object.entries(c.images || {}).filter(([id]) => used.has(id)));
  return c;
}
/** 작업본이 가리키는 그림 id 들(공유 그림 · 분류 배너 · 홈 사진). */
function imageRefs(s) {
  const out = [];
  if (s.basic && s.basic.shareImage) out.push(s.basic.shareImage);
  (s.categories || []).forEach((c) => { if (c.banner) out.push(c.banner); if (c.photo) out.push(c.photo); });
  return out;
}
/* 구역마다의 비교 지문 — 그림은 본체가 아니라 id 로 비교한다(가볍다 · 새로 올리면 id 가 바뀐다). 마지막 수정 · 순번 · 주소는 세지 않는다. */
const sectionPrints = (s) => {
  const c = cleanSite(s, false);
  return {
    basic: JSON.stringify(c.basic),
    people: JSON.stringify([c.companies, c.departments]),
    display: JSON.stringify(c.categories.map(({ banner, photo, ...rest }) => rest)),
    banner: JSON.stringify(c.categories.map((x) => [x.id, x.banner, x.photo])),
    faq: JSON.stringify(c.faq),
    ribbon: JSON.stringify(c.ribbon),
    status: JSON.stringify([c.status, c.closedMessage]),
  };
};
/** 바뀐 구역 key 목록(SITE_SECTIONS 차례) — 작업본과 저장본이 같으면 []. 앞뒤 공백만 다른 글 · 순서는 그대로인 추가-삭제는 같은 값으로 본다. */
export function siteChangedSections(saved, draft) {
  if (!saved || !draft) return [];
  const a = sectionPrints(saved);
  const b = sectionPrints(draft);
  return SITE_SECTIONS.map((x) => x.key).filter((k) => a[k] !== b[k]);
}
/** 작업본과 저장본이 같은가(머리 줄 '저장됨' · 떠날 때 알림의 dirty 판정). */
export const siteSame = (saved, draft) => siteChangedSections(saved, draft).length === 0;

/** 회사 선택지의 계정 고르기 후보 — 공통 구역에 딸린 계정 가운데 **활성만**(탈퇴 · 목록에서 감춤 · 승인대기 · 반려는 새로 고를 수 없다).
 *  → [{ id, label, companyName, department, status }](이은 순서) · 사이트가 없는 기업이면 []. */
export function siteAccountChoices(pid) {
  if (!partnerHasSite(pid)) return [];
  return (partnerView(pid)?.accounts || [])
    .filter(isActiveAccount)
    .map((a) => ({ id: a.id, label: a.label, companyName: a.companyName, department: a.department, status: a.status }));
}
const isActiveAccount = (a) => !!a && a.status === "활성" && !a.withdrawn && !a.hidden;
/** 계정이 활성이 아닐 때의 상태 낱말 — 감춤 > 탈퇴 > 그 밖 상태 이름. */
const inactiveWord = (a) => (a.hidden ? "목록 미노출" : a.withdrawn ? "탈퇴" : a.status || "확인 필요");

/** 회사 선택지마다 계정 상태 — { [회사 id]: { state, fresh, level, account, text } }
 *    state: "ok"(딸린 활성 계정) · "none"(계정을 고르지 않음) · "gone"(그 계정이 이 제휴기업에 딸린 계정이 아님 — 끊긴 · 지운 계정) ·
 *           "inactive"(딸린 계정이지만 활성이 아님 — 탈퇴 · 승인대기 · 반려 · 목록에서 감춤)
 *    fresh: 저장본의 같은 회사와 계정이 다름(새로 고름 · 새 회사)
 *    level: "ok" · "missing"(none · 저장 때부터 gone — 공개 필수 '회사' 에 센다) · "error"(새로 고른 gone · inactive — 늘 저장을 막는다 ·
 *           명세 400 PARTNER_SITE_COMPANY_INVALID) · "warning"(저장 때부터 이어 둔 계정이 지금 활성이 아님 — 알리기만)
 *    account: { id, label, status, statusTone, word(활성이 아닐 때 상태 낱말) } | null · text: 그 줄 아래 글(ok 면 "") */
export function siteCompanyStates(pid, draft) {
  const out = {};
  if (!draft) return out;
  const accounts = new Map((partnerView(pid)?.accounts || []).map((a) => [a.id, a]));
  const savedCo = new Map(store.partnerSiteCompanies(pid).map((c) => [c.id, c]));
  draft.companies.forEach((co) => {
    const prev = savedCo.get(co.id);
    const fresh = !prev || prev.clientId !== co.clientId;
    const a = co.clientId ? accounts.get(co.clientId) : null;
    let state;
    if (!co.clientId) state = "none";
    else if (!a) state = "gone";
    else if (!isActiveAccount(a)) state = "inactive";
    else state = "ok";
    let level = "ok";
    if (state === "none") level = "missing";
    else if (state === "gone") level = fresh ? "error" : "missing";
    else if (state === "inactive") level = fresh ? "error" : "warning";
    const account = a ? { id: a.id, label: a.label, status: a.status, statusTone: a.statusTone, word: state === "inactive" ? inactiveWord(a) : "" } : null;
    out[co.id] = { state, fresh, level, account, text: siteCompanyText(state, level, trim(co.name), account) };
  });
  return out;
}
/** 회사 줄 아래 글(시안 people-none · people-left · 그 밖은 같은 꼴로 지은 글) — 회사 이름 바로 뒤에 조사를 붙이지 않는다('‘…’ 선택지에'). */
export function siteCompanyText(state, level, name, account) {
  if (state === "none") return `‘${name}’ 선택지에 주문 접수 거래처 계정이 없습니다. 계정을 선택하거나 선택지를 삭제해 주세요.`;
  if (state === "gone") return `‘${name}’ 선택지의 거래처 계정이 이 제휴기업에 연결되어 있지 않습니다. 계정을 다시 선택해 주세요.`;
  if (state === "inactive" && level === "error") return `‘${name}’ 선택지에 선택한 계정은 활성 상태가 아니어서 선택할 수 없습니다. 활성 계정을 선택해 주세요.`;
  /* 감춘 계정은 낱말('목록 미노출')이 '… 상태여서' 자리에 맞지 않아 문장을 따로 둔다(2026-12-03 검토) */
  if (state === "inactive" && account && account.word === "목록 미노출") return "이 회사에 연결된 거래처 계정은 목록 미노출 계정이어서 신청을 접수할 수 없습니다. 다른 계정을 선택해 주세요.";
  if (state === "inactive") return `이 회사에 연결된 거래처 계정이 ${account ? account.word : "활성이 아닌"} 상태여서 신청을 접수할 수 없습니다. 다른 계정을 선택해 주세요.`;
  return "";
}
/** 활성이 아닌 계정에 이어진 회사가 있을 때의 호박 상자(시안 people-left). */
export const SITE_INACTIVE_NOTE = Object.freeze({
  strong: "계정이 활성이 아닌 회사가 있어도 다른 항목의 저장은 제한하지 않습니다.",
  text: "그 회사를 선택한 신청은 접수되지 않습니다.",
});
/** 같은 상자 — 활성 계정에 이어진 회사가 하나도 남지 않았을 때(공개 필수 '회사' 가 비어 공개 중인 사이트는 저장이 막힌다 · 명세 6.12 ·
 *  지은 글 · 2026-12-03 2차 검토 — 위 굵은 줄 '막지 않습니다' 가 사실과 달랐다). */
export const SITE_INACTIVE_NOTE_NONE = Object.freeze({
  strong: "활성 계정에 연결된 회사가 없어 공개 중인 사이트는 저장할 수 없습니다. 다른 계정을 선택하거나 사이트를 비공개로 전환해 주세요.",
  text: SITE_INACTIVE_NOTE.text,
});
/** 호박 상자 글 고르기 — states = siteCompanyStates 결과. 활성 계정에 이어진 회사(state ok)가 남아 있으면 SITE_INACTIVE_NOTE. */
export const siteInactiveNote = (states) =>
  (Object.values(states || {}).some((x) => x.state === "ok") ? SITE_INACTIVE_NOTE : SITE_INACTIVE_NOTE_NONE);
/** 계정 고르기 후보가 없을 때의 글(신청인 선택지 · 회사 추가 · 수정 창) — 딸린 계정이 0개면 잇기를, 딸린 계정은 있는데 활성이 없으면
 *  그 사실을 말한다(2026-12-03 2차 검토 — 예전엔 딸린 계정이 있어도 '없습니다' 라고 했다 · 뒤의 글은 지은 글). 후보가 있으면 "". */
export function siteAccountsNote(pid) {
  if (siteAccountChoices(pid).length) return "";
  return (partnerView(pid)?.accounts || []).length
    ? "공통 구역에 연결된 계정 가운데 활성 계정이 없습니다."
    : "공통 구역에 연결된 거래처 계정이 없습니다. 공통 구역에서 먼저 계정을 연결해 주세요.";
}

/** 보이는 진열 줄인가 — 섹션 · 줄이 모두 보임이고 카탈로그에 있는 상품(공개 필수 '보이는 상품' · 미리보기 · 가격이 같은 판정). */
export const siteItemShown = (section, item) => !!section && !!item && section.visible !== false && item.visible !== false && !!siteProduct(item.productKey);

/** 개수(구역 머리 캡션 · 공통 요약) — { companies, departments, categories, sections, items, products(서로 다른 카탈로그 상품), visibleItems,
 *  faq, homeFaq, phrases } */
export function siteCounts(draft) {
  const keys = new Set();
  let sections = 0, items = 0, visibleItems = 0;
  draft.categories.forEach((c) => c.sections.forEach((s) => {
    sections++;
    s.items.forEach((it) => { items++; if (siteProduct(it.productKey)) keys.add(it.productKey); if (siteItemShown(s, it)) visibleItems++; });
  }));
  return {
    companies: draft.companies.length, departments: draft.departments.length, categories: draft.categories.length,
    sections, items, products: keys.size, visibleItems,
    faq: draft.faq.length, homeFaq: draft.faq.filter((q) => q.home).length,
    phrases: draft.ribbon.reduce((n, g) => n + g.items.length, 0),
  };
}
/** 다시 실은 진열 줄(같은 상품이 진열 차례 — 분류 → 섹션 → 줄 — 에서 앞에 이미 있는 줄) id 목록 — '다시 실음' 칩. 먼저 실은 줄에는 표가 없다. */
export function siteRepeatedItems(draft) {
  const seen = new Set();
  const out = [];
  draft.categories.forEach((c) => c.sections.forEach((s) => s.items.forEach((it) => {
    if (seen.has(it.productKey)) out.push(it.id); else seen.add(it.productKey);
  })));
  return out;
}

/** 공개 필수 여섯 가운데 빈 것(SITE_REQUIRED 차례 · 항목 사본) — 공개 상태와 상관없이 잰다. */
export function sitePublishMissing(pid, draft) {
  if (!draft) return [];
  const states = Object.values(siteCompanyStates(pid, draft));
  const hasVisible = draft.categories.some((c) => c.sections.some((s) => s.items.some((it) => siteItemShown(s, it))));
  const empty = {
    name: !trim(draft.basic.name),
    phone: !trim(draft.basic.phone),
    /* 회사 0곳 · 계정이 비었거나 딸린 계정이 아닌 회사가 있음 · 활성 계정에 이어진 회사가 하나도 없음(명세 6.12) */
    companies: draft.companies.length === 0 || states.some((x) => x.state === "none" || x.state === "gone") || !states.some((x) => x.state === "ok"),
    departments: draft.departments.length === 0,
    products: !hasVisible,
    homeFaq: !draft.faq.some((q) => q.home),
  };
  return SITE_REQUIRED.filter((r) => empty[r.key]).map((r) => ({ ...r }));
}

/** 검사 세 갈래 — → { errors, missing, warnings, canSave, bySection, ok }
 *    errors   [{ code, kind, section, field, id, max?, text }] — 늘 저장을 막는다. kind:
 *             "tooLong"(글자 수 초과 — max) · "required"(줄의 필수 글이 빔) · "closedRequired"(닫음인데 안내 글 빔) ·
 *             "company"(새로 고른 계정이 딸린 계정이 아님 · 활성이 아님 — id = 회사 id) · "product"(카탈로그에 없는 상품) ·
 *             "duplicate"(한 섹션에 같은 상품 둘) · "ribbonDefault"(기본 문구가 목록에 없음 — id = 리본 분류 id) · "image"(없는 그림을 가리킴)
 *             field = SITE_FIELD 키(글 칸) 또는 "clientId" · "productKey" · "defaultId" · "shareImage" · "banner" · "photo" · id = 줄 id(기본 정보 · 닫음 안내 글은 null)
 *    missing  sitePublishMissing 과 같다(공개 중일 때만 저장을 막는다)
 *    warnings [{ kind: "inactive", id(회사 id), text } | { kind: "price", count, text }](알리기만)
 *    canSave  = errors 없음 && (닫음 || missing 없음) · ok = errors 없음
 *    bySection { [구역 key]: { errors: n, missing: n } } — 목차 빨간 점은 missing > 0 일 때만('필수 항목 남음' · 오류는 칸 오류 줄과 막힘 띠가 말한다) */
export function siteCheck(pid, draft) {
  const errors = [];
  const E = PARTNER_SITE_ERR;
  const push = (e) => errors.push({ ...e, text: siteErrorText(e) });
  const text = (value, fieldKey, req, id, section) => {
    const f = SITE_FIELD[fieldKey];
    const v = trim(value);
    if (req && !v) push({ code: E.INVALID, kind: "required", section: section || f.section, field: fieldKey, id });
    else if (charLen(v) > f.max) push({ code: E.INVALID, kind: "tooLong", section: section || f.section, field: fieldKey, id, max: f.max });
  };
  if (!draft) return { errors: [], missing: [], warnings: [], canSave: false, ok: false, bySection: {} };
  ["name", "phone", "desc", "hours"].forEach((k) => text(draft.basic[k], k, false, null));
  const imgOk = (ref) => !ref || !!(draft.images && draft.images[ref]);
  if (!imgOk(draft.basic.shareImage)) push({ code: E.INVALID, kind: "image", section: "basic", field: "shareImage", id: null });
  if (draft.status === "CLOSED" && !trim(draft.closedMessage)) push({ code: E.CLOSED_MESSAGE_REQUIRED, kind: "closedRequired", section: "status", field: "closedMessage", id: null });
  else text(draft.closedMessage, "closedMessage", false, null);

  const states = siteCompanyStates(pid, draft);
  draft.companies.forEach((co) => {
    text(co.name, "company", true, co.id);
    const st = states[co.id];
    if (st && st.level === "error") errors.push({ code: E.COMPANY_INVALID, kind: "company", section: "people", field: "clientId", id: co.id, text: st.text });
  });
  draft.departments.forEach((d) => text(d.name, "department", true, d.id));
  draft.categories.forEach((c) => {
    text(c.name, "category", true, c.id);
    text(c.blurb, "blurb", false, c.id);
    if (!imgOk(c.banner)) push({ code: E.INVALID, kind: "image", section: "banner", field: "banner", id: c.id });
    if (!imgOk(c.photo)) push({ code: E.INVALID, kind: "image", section: "banner", field: "photo", id: c.id });
    c.sections.forEach((s) => {
      text(s.title, "section", true, s.id);
      text(s.tag, "tag", false, s.id);
      const seen = new Set();
      s.items.forEach((it) => {
        if (!siteProduct(it.productKey)) push({ code: E.PRODUCT_INVALID, kind: "product", section: "display", field: "productKey", id: it.id });
        else if (seen.has(it.productKey)) push({ code: E.INVALID, kind: "duplicate", section: "display", field: "productKey", id: it.id });
        seen.add(it.productKey);
        text(it.label, "label", true, it.id);
        text(it.substitute, "substitute", false, it.id);
      });
    });
  });
  draft.faq.forEach((q) => { text(q.q, "question", true, q.id); text(q.a, "answer", true, q.id); });
  draft.ribbon.forEach((g) => {
    g.items.forEach((p) => text(p.text, "phrase", true, p.id));
    if (g.defaultId && !g.items.some((p) => p.id === g.defaultId)) push({ code: E.RIBBON_DEFAULT_INVALID, kind: "ribbonDefault", section: "ribbon", field: "defaultId", id: g.id });
  });

  const missing = sitePublishMissing(pid, draft);
  const warnings = [];
  draft.companies.forEach((co) => { const st = states[co.id]; if (st && st.level === "warning") warnings.push({ kind: "inactive", id: co.id, text: st.text }); });
  const price = sitePriceInfo(pid, draft);
  if (price.diffCount > 0) warnings.push({ kind: "price", count: price.diffCount, text: sitePriceNote(price).strong });

  const bySection = Object.fromEntries(SITE_SECTIONS.map((x) => [x.key, { errors: 0, missing: 0 }]));
  errors.forEach((e) => { bySection[e.section].errors++; });
  missing.forEach((m) => { bySection[m.section].missing++; });
  const ok = errors.length === 0;
  return { errors, missing, warnings, ok, canSave: ok && (draft.status !== "OPEN" || missing.length === 0), bySection };
}

/** 처음 여는 구역 — 공개 필수가 남았으면 '공개 상태', 아니면 '기본 정보'(시안 X06-first · 브리프 2.2). */
export const siteFirstSection = (pid, draft) => (sitePublishMissing(pid, draft).length ? "status" : "basic");

/* ── 가격(읽기만) ─────────────────────────────────────────── */

/** 진열 상품의 가격 — 회사 선택지 가운데 **딸린 활성 계정에 이어진 것**(state ok)마다 store.appliedPrice(복제 금지).
 *  → { companies: [{ companyId, name, clientId, accountLabel }](회사 선택지 차례),
 *      accounts: [clientId](서로 다른 것 · 차례), shownClientId(첫 회사의 계정 | null), shownLabel(그 계정 이름 | ""),
 *      noAccount(이어진 활성 계정이 없음 — 가격 칸 '-'), oneSet(모든 진열 상품에서 계정 사이 단가가 같음),
 *      diffCount(계정 사이 단가가 다른 서로 다른 카탈로그 상품 수 — 다시 실은 줄을 두 번 세지 않는다),
 *      products: { [productKey]: { name(카탈로그 이름), base(정가), price(첫 계정 단가 | null), differs,
 *                                   prices: [{ companyId, name(회사 선택지 이름), clientId, price, differs(첫 값과 다름) }] } } }
 *  products 는 작업본에 실린 카탈로그 상품만(감춘 줄 포함 — 줄마다 가격 칸이 있다). */
export function sitePriceInfo(pid, draft) {
  const out = { companies: [], accounts: [], shownClientId: null, shownLabel: "", noAccount: true, oneSet: true, diffCount: 0, products: {} };
  if (!draft) return out;
  const states = siteCompanyStates(pid, draft);
  out.companies = draft.companies
    .filter((co) => states[co.id] && states[co.id].state === "ok")
    .map((co) => ({ companyId: co.id, name: trim(co.name), clientId: co.clientId, accountLabel: states[co.id].account.label }));
  out.accounts = [...new Set(out.companies.map((c) => c.clientId))];
  out.noAccount = out.companies.length === 0;
  out.shownClientId = out.companies[0] ? out.companies[0].clientId : null;
  out.shownLabel = out.companies[0] ? out.companies[0].accountLabel : "";
  const keys = new Set();
  draft.categories.forEach((c) => c.sections.forEach((s) => s.items.forEach((it) => { if (siteProduct(it.productKey)) keys.add(it.productKey); })));
  keys.forEach((k) => {
    const p = siteProduct(k);
    const prices = out.companies.map((co) => ({ companyId: co.companyId, name: co.name, clientId: co.clientId, price: store.appliedPrice(co.clientId, p) }));
    const first = prices[0] ? prices[0].price : null;
    prices.forEach((x) => { x.differs = first != null && x.price !== first; });
    const differs = prices.some((x) => x.differs);
    if (differs) out.diffCount++;
    out.products[k] = { name: p.product, base: priceNum(p.price), price: first, differs, prices };
  });
  out.oneSet = out.diffCount === 0;
  return out;
}
/** 가격 안내(시안 display · display-multi) → { tone: "plain" | "amber", strong, text }.
 *  한 벌: 글 하나(끝 '지금 보이는 가격: {계정} 계정' — 시안의 ' · ' 를 쌍점으로 고쳐 옮김) · 이어진 계정 없음: 끝 문장(지은 글) ·
 *  계정마다 다름: 호박 상자 굵은 줄 + 둘째 줄. */
export function sitePriceNote(info) {
  const base = "가격은 연결된 거래처 계정의 적용 단가입니다. 거래처 상품단가 메뉴에서 수정할 수 있습니다.";
  /* 둘째 줄 첫 문장은 시안 display-multi 글(주문 금액은 신청인이 고른 회사에 이어진 계정의 단가 — 결정 S9) */
  if (info.diffCount > 0) return { tone: "amber", strong: `회사마다 연결된 계정의 단가가 상이한 상품이 ${info.diffCount}개 있습니다.`, text: `신청인이 선택한 회사의 계정 단가가 적용됩니다. ${base}` };
  if (info.noAccount) return { tone: "plain", strong: "", text: `${base} 연결된 계정이 없어 가격을 표시할 수 없습니다.` };
  return { tone: "plain", strong: "", text: `${base} 현재 표시되는 가격: ${accountWord(info.shownLabel)}` };
}
/** 상품 싣기 창의 목록 — 카탈로그 전부(ALL_PRODUCTS 차례 = 분류 차례) → [{ productKey, name, category, price, accountLabel, taken }]
 *  price = 첫 회사 계정의 적용 단가(이어진 활성 계정이 없으면 null) · taken = 그 섹션에 이미 있음(고를 수 없다 — 다른 섹션은 다시 싣기). */
export function sitePickList(pid, draft, sectionId) {
  const info = sitePriceInfo(pid, draft);
  const items = (draft && listOf(draft, "item", sectionId)) || [];
  const taken = new Set(items.map((it) => it.productKey));
  return ALL_PRODUCTS.map((p) => ({
    productKey: productKey(p), name: p.product, category: p.category,
    price: info.shownClientId ? store.appliedPrice(info.shownClientId, p) : null,
    accountLabel: info.shownLabel,
    taken: taken.has(productKey(p)),
  }));
}

/** '이 사이트에서 접수된 주문 보기' 의 계정들 — **저장된** 회사 선택지가 가리키는 서로 다른 거래처(차례 · 활성이 아니어도 — 지난 주문 보기 ·
 *  저장소에 없는 거래처는 뺀다) → [{ id, label, hidden }]. 0개면 화면이 그 버튼을 두지 않는다 · 1개면 링크 하나 · 2개 이상이면 계정마다. */
export function siteOrderAccounts(pid) {
  if (!partnerHasSite(pid)) return [];
  const accounts = new Map((partnerView(pid)?.accounts || []).map((a) => [a.id, a]));
  const clients = store.get().clients;
  const out = [];
  [...new Set(store.partnerSiteCompanies(pid).map((c) => c.clientId).filter(Boolean))].forEach((id) => {
    const a = accounts.get(id);
    const c = clients.find((x) => x.id === id);
    if (!a && !c) return;
    out.push({ id, label: a ? a.label : c.companyName || id, hidden: a ? a.hidden : !!(c && c.hiddenAt) });
  });
  return out;
}

/* ── 작업본 도우미(그 자리에서 고친다 · 저장소를 부르지 않는다) ─────────── */

/** id 로 줄 찾기 → { kind, row, list, index, parent(섹션의 분류 · 줄의 섹션 · 문구의 리본 분류 | null) } | null. */
export function siteFind(draft, id) {
  const kind = kindOfId(id);
  if (!draft || !kind) return null;
  const hit = (list, parent) => { const i = list.findIndex((x) => x.id === id); return i < 0 ? null : { kind, row: list[i], list, index: i, parent }; };
  if (kind === "company") return hit(draft.companies, null);
  if (kind === "department") return hit(draft.departments, null);
  if (kind === "category") return hit(draft.categories, null);
  if (kind === "faq") return hit(draft.faq, null);
  if (kind === "ribbonGroup") return hit(draft.ribbon, null);
  if (kind === "section") { for (const c of draft.categories) { const h = hit(c.sections, c); if (h) return h; } return null; }
  if (kind === "item") { for (const c of draft.categories) for (const s of c.sections) { const h = hit(s.items, s); if (h) return h; } return null; }
  if (kind === "phrase") { for (const g of draft.ribbon) { const h = hit(g.items, g); if (h) return h; } return null; }
  return null;
}

/** 작은 창 검사 — 줄 하나의 값 → { ok, errors: [{ key(자료 칸), field(SITE_FIELD 키), kind: "required" | "tooLong", max?, text }], lens: { [자료 칸]: 글자 수 } }.
 *  저장 검사(siteCheck)와 같은 표(SITE_ROW_FIELDS)를 쓴다. 상품 줄의 상품 고르기 · 회사의 계정은 여기서 보지 않는다(창이 따로 막는다). */
export function siteRowCheck(kind, values = {}) {
  const spec = SITE_ROW_FIELDS[kind] || {};
  const errors = [];
  const lens = {};
  Object.entries(spec).forEach(([key, { field, req }]) => {
    const v = trim(values[key]);
    lens[key] = charLen(v);
    const f = SITE_FIELD[field];
    let e = null;
    if (req && !v) e = { key, field, kind: "required" };
    else if (lens[key] > f.max) e = { key, field, kind: "tooLong", max: f.max };
    if (e) errors.push({ ...e, text: siteErrorText(e) });
  });
  return { ok: errors.length === 0, errors, lens };
}

/** 줄 추가(맨 끝) — kind: company · department · category · section(parentId = 분류 id) · item(parentId = 섹션 id) · faq · phrase(parentId = 리본 분류 id).
 *  values 의 글은 앞뒤 공백을 던다. 기본값: 회사 clientId null · 섹션 · 줄 visible true · 질문 home false · 분류 그림 null.
 *  상품 줄은 values.productKey(레코드 · 이름도 받는다)가 카탈로그에 있어야 하고 그 섹션에 같은 상품이 없어야 한다.
 *  → { ok: true, row } | { ok: false, error: "parent" | "product" | "duplicate" | "kind" } */
export function siteAdd(draft, kind, values = {}, parentId = null) {
  const list = draft && listOf(draft, kind, parentId);
  if (!list) return fail(SITE_ROW_FIELDS[kind] ? "parent" : "kind");
  let row;
  if (kind === "company") row = { name: trim(values.name), clientId: values.clientId || null };
  else if (kind === "department") row = { name: trim(values.name) };
  else if (kind === "category") row = { name: trim(values.name), blurb: trim(values.blurb), banner: null, photo: null, sections: [] };
  else if (kind === "section") row = { title: trim(values.title), tag: trim(values.tag), visible: values.visible !== false, items: [] };
  else if (kind === "item") {
    const key = siteProductKeyOf(values.productKey);
    if (!key) return fail("product");
    if (list.some((it) => it.productKey === key)) return fail("duplicate");
    row = { productKey: key, label: trim(values.label) || siteCatalogName(key), substitute: trim(values.substitute), visible: values.visible !== false };
  } else if (kind === "faq") row = { q: trim(values.q), a: trim(values.a), home: values.home === true };
  else if (kind === "phrase") row = { text: trim(values.text) };
  else return fail("kind");
  row = { id: newId(draft, kind), ...row };
  list.push(row);
  return { ok: true, row };
}
/** 줄 수정 — patch 의 자료 칸만(글은 앞뒤 공백을 던다 · id · 하위 목록은 바꾸지 않는다). 상품 줄의 productKey 를 바꾸면 같은 섹션 중복을 막는다.
 *  → { ok: true, row, changed } | { ok: false, error: "notFound" | "product" | "duplicate" } */
export function siteUpdate(draft, id, patch = {}) {
  const f = siteFind(draft, id);
  if (!f || f.kind === "ribbonGroup") return fail("notFound");
  const allowed = { company: ["name", "clientId"], department: ["name"], category: ["name", "blurb"], section: ["title", "tag", "visible"],
    item: ["productKey", "label", "substitute", "visible"], faq: ["q", "a", "home"], phrase: ["text"] }[f.kind];
  const next = { ...f.row };
  for (const k of allowed) {
    if (!(k in patch)) continue;
    let v = patch[k];
    if (k === "visible" || k === "home") v = !!v;
    else if (k === "clientId") v = v || null;
    else if (k === "productKey") {
      v = siteProductKeyOf(v);
      if (!v) return fail("product");
      if (f.list.some((x) => x.id !== id && x.productKey === v)) return fail("duplicate");
    } else v = trim(v);
    next[k] = v;
  }
  const changed = JSON.stringify(next) !== JSON.stringify(f.row);
  if (changed) f.list[f.index] = next;
  return { ok: true, row: f.list[f.index], changed };
}
/** 줄의 이름과 안에 든 것(삭제 창 글) → { kind, name, sections, items } | null. */
export function siteRowInfo(draft, id) {
  const f = siteFind(draft, id);
  if (!f) return null;
  const sections = f.kind === "category" ? f.row.sections.length : 0;
  const items = f.kind === "category" ? f.row.sections.reduce((n, s) => n + s.items.length, 0) : f.kind === "section" ? f.row.items.length : 0;
  return { kind: f.kind, name: rowName(f.kind, f.row), sections, items };
}
/** 기본 문구라 지울 수 없는 문구인가 — 그 분류에 다른 문구가 있을 때만(다른 문구를 기본으로 고른 뒤 지울 수 있다).
 *  분류의 마지막 문구이면 기본을 함께 비우고 지운다(기본 문구를 푸는 길이 따로 없다 — 2026-12-03 2차 검토 · 빈 분류는 받는 값이다). */
export const sitePhraseLocked = (draft, id) => {
  const f = siteFind(draft, id);
  return !!f && f.kind === "phrase" && f.parent.defaultId === id && f.list.length > 1;
};
/** 줄 삭제 — 분류 · 섹션을 지우면 그 안의 것도 함께 빠진다(그림은 저장할 때 걷힌다). 기본 문구로 쓰는 문구는 지우지 않는다(시안 '삭제할 수 없는 문구') —
 *  단 그 분류의 마지막 문구이면 기본(defaultId)을 비우고 지운다(sitePhraseLocked).
 *  → { ok: true, index(지운 자리), info } | { ok: false, error: "notFound" | "ribbonDefault", group?(그 리본 분류 이름) } */
export function siteRemove(draft, id) {
  const f = siteFind(draft, id);
  if (!f || f.kind === "ribbonGroup") return fail("notFound");
  if (sitePhraseLocked(draft, id)) return fail("ribbonDefault", { group: f.parent.name });
  const info = siteRowInfo(draft, id);
  if (f.kind === "phrase" && f.parent.defaultId === id) f.parent.defaultId = null;
  f.list.splice(f.index, 1);
  return { ok: true, index: f.index, info };
}
/** 순서 옮기기 — 같은 부모 목록 안에서 delta(−1 위 · +1 아래) 칸. 끝이면 그대로 · ok false.
 *  → { ok, from, to, first(옮긴 뒤 맨 위), last(맨 아래) } */
export function siteMove(draft, id, delta) {
  const f = siteFind(draft, id);
  if (!f || f.kind === "ribbonGroup") return { ok: false, from: -1, to: -1, first: false, last: false };
  const to = f.index + (delta < 0 ? -1 : 1);
  if (to < 0 || to >= f.list.length) return { ok: false, from: f.index, to: f.index, first: f.index === 0, last: f.index === f.list.length - 1 };
  const [row] = f.list.splice(f.index, 1);
  f.list.splice(to, 0, row);
  return { ok: true, from: f.index, to, first: to === 0, last: to === f.list.length - 1 };
}
/** 보임 / 감춤 — 섹션 · 진열 줄만. → { ok, changed } */
export function siteSetVisible(draft, id, on) {
  const f = siteFind(draft, id);
  if (!f || (f.kind !== "section" && f.kind !== "item")) return { ok: false, changed: false };
  const changed = f.row.visible !== !!on;
  f.row.visible = !!on;
  return { ok: true, changed };
}
/** 홈에 보이기(질문). → { ok, changed, homeCount } */
export function siteSetHome(draft, faqId, on) {
  const f = siteFind(draft, faqId);
  if (!f || f.kind !== "faq") return { ok: false, changed: false, homeCount: draft ? draft.faq.filter((q) => q.home).length : 0 };
  const changed = f.row.home !== !!on;
  f.row.home = !!on;
  return { ok: true, changed, homeCount: draft.faq.filter((q) => q.home).length };
}
/** 기본 문구 고르기 — 그 문구가 든 리본 분류의 기본 문구가 된다(분류마다 하나 · 옛 기본은 풀린다). → { ok, changed, group(리본 분류 id) } */
export function siteSetDefaultPhrase(draft, phraseId) {
  const f = siteFind(draft, phraseId);
  if (!f || f.kind !== "phrase") return { ok: false, changed: false, group: null };
  const changed = f.parent.defaultId !== phraseId;
  f.parent.defaultId = phraseId;
  return { ok: true, changed, group: f.parent.id };
}
/** 기본 정보 칸 · 닫음 안내 글 — 글자 그대로 넣는다(입력 중 덜지 않는다). field: name · phone · desc · hours · closedMessage. → { ok } */
export function siteSetField(draft, field, value) {
  if (!draft) return { ok: false };
  if (field === "closedMessage") { draft.closedMessage = str(value); return { ok: true }; }
  if (!["name", "phone", "desc", "hours"].includes(field)) return { ok: false };
  draft.basic[field] = str(value);
  return { ok: true };
}
/** 회사 선택지의 계정 — clientId(또는 null). 후보(siteAccountChoices) 밖의 값도 받는다(검사가 막는다). → { ok, changed } */
export function siteSetCompanyAccount(draft, companyId, clientId) {
  const f = siteFind(draft, companyId);
  if (!f || f.kind !== "company") return { ok: false, changed: false };
  const v = clientId || null;
  const changed = f.row.clientId !== v;
  f.row.clientId = v;
  return { ok: true, changed };
}
/** 공개 / 닫음(작업본만 — 저장해야 반영된다 · 명세 6.12 가 공개 상태를 한 벌 저장에 싣는다).
 *  "OPEN": 공개 필수가 비었으면 바꾸지 않고 { ok: false, error: REQUIRED, missing }(시안 reopen-block — 고르기는 '닫음' 에 머문다).
 *  "CLOSED": opts.message 가 있으면 그 글로 안내 글을 바꾸고(사이트 닫기 창의 입력 칸), 안내 글이 비면 바꾸지 않고
 *            { ok: false, error: CLOSED_MESSAGE_REQUIRED }. → { ok: true, changed } */
export function siteSetStatus(pid, draft, status, opts = {}) {
  if (!draft || (status !== "OPEN" && status !== "CLOSED")) return fail(PARTNER_SITE_ERR.INVALID);
  if (status === "OPEN") {
    const missing = sitePublishMissing(pid, draft);
    if (missing.length) return fail(PARTNER_SITE_ERR.REQUIRED, { missing });
  } else {
    const msg = opts.message != null ? str(opts.message) : draft.closedMessage;
    if (!trim(msg)) return fail(PARTNER_SITE_ERR.CLOSED_MESSAGE_REQUIRED);
    draft.closedMessage = msg;
  }
  const changed = draft.status !== status;
  draft.status = status;
  return { ok: true, changed };
}

/* ── 그림 ─────────────────────────────────────────────── */

/** 올리기 전에 막기 — 파일(또는 { type, size, name }) → null(받는다) | { kind: "type" | "size", text }.
 *  형식은 file.type 이 JPG · PNG 이고 확장자도 맞을 때만(type 이 비어 있으면 확장자로). 용량은 원본 크기(5MB 까지 · 데모 잠정). */
export function siteImageCheck(file) {
  if (!file) return { kind: "type", text: siteImageErrorText("type") };
  const name = str(file.name).toLowerCase();
  const extOk = /\.(jpe?g|png)$/.test(name) || !name.includes(".");
  const typeOk = file.type ? SITE_IMAGE_TYPES.includes(file.type) : /\.(jpe?g|png)$/.test(name);
  if (!typeOk || !extOk) return { kind: "type", text: siteImageErrorText("type") };
  if (!(file.size >= 0) || file.size > SITE_IMAGE_MAX_BYTES) return { kind: "size", text: siteImageErrorText("size") };
  return null;
}
/** 그림 칸 오류 글(시안 banner) — type 형식 거부 · size 용량 초과 · fail 실패(줄이지 못함). */
export function siteImageErrorText(kind) {
  if (kind === "type") return "이 파일 형식은 업로드할 수 없습니다.";
  if (kind === "size") return `파일이 너무 큽니다. ${SITE_IMAGE_MAX_MB}MB 이하로 줄여 주세요.`;
  if (kind === "fail") return "업로드하지 못했습니다. 다시 업로드해 주세요.";
  return "";
}
/** 받는 형식 안내(시안 banner 머리 아래 글). */
export const SITE_IMAGE_HELP = `사진은 JPG · PNG 파일만, 1장에 ${SITE_IMAGE_MAX_MB}MB까지 업로드할 수 있습니다.`;
/** 그림 칸 이름 — "share"(공유 그림) · "banner:{분류 id}" · "photo:{분류 id}". */
const slotRef = (draft, slot) => {
  if (slot === "share") return { obj: draft.basic, key: "shareImage" };
  const m = /^(banner|photo):(sca\d+)$/.exec(str(slot));
  if (!m) return null;
  const c = draft.categories.find((x) => x.id === m[2]);
  return c ? { obj: c, key: m[1] } : null;
};
/** 줄여 담은 그림을 칸에 넣는다(교체) — rec = { dataUrl(`data:image/…`), name, size, w, h }(util/image.js attachmentOf 결과 + 크기).
 *  옛 그림 본체는 저장할 때 걷힌다(되돌리면 그대로 남는다). → { ok: true, id } | { ok: false, error: "slot" | "image" } */
export function siteImagePut(draft, slot, rec = {}) {
  const ref = draft && slotRef(draft, slot);
  if (!ref) return fail("slot");
  if (typeof rec.dataUrl !== "string" || !rec.dataUrl.startsWith("data:image/")) return fail("image");
  const id = newId(draft, "image");
  const num = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
  draft.images = draft.images || {};
  draft.images[id] = { dataUrl: rec.dataUrl, name: str(rec.name), size: num(rec.size), w: num(rec.w), h: num(rec.h) };
  ref.obj[ref.key] = id;
  return { ok: true, id };
}
/** 칸의 그림 → { id, dataUrl, name, size, w, h } | null. */
export function siteImageOf(draft, slot) {
  const ref = draft && slotRef(draft, slot);
  const id = ref ? ref.obj[ref.key] : null;
  const im = id && draft.images ? draft.images[id] : null;
  return im ? { id, ...im } : null;
}

/* ── 저장 ─────────────────────────────────────────────── */

/** 사이트 전체 저장(명세 6.12 PUT — 저장 = 곧 공개). 검사 → 막히면 쓰지 않는다:
 *    errors 가 있으면 { ok: false, error: errors[0].code, errors, missing }
 *    공개 중인데 공개 필수가 비면 { ok: false, error: PARTNER_SITE_REQUIRED, errors: [], missing }
 *  통과면 다듬고(앞뒤 공백 · 참조 없는 그림 걷기) 저장본과 같으면 쓰지 않고 { ok: true, changed: false, site }(X-4 · X-3 선례).
 *  다르면 마지막 수정(updatedAt = opts.now · updatedBy = currentActor())을 남겨 쓴다 → { ok: true, changed: true, site(저장본 사본) } |
 *  저장 공간이 모자라면 { ok: false, error: STORAGE_FULL }(store 가 되돌렸다 — 작업본은 그대로 · 화면은 '저장하지 못했습니다' 띠).
 *  사이트가 없는 기업이면 { ok: false, error: PARTNER_SITE_NOT_FOUND }. */
export function partnerSiteSave(pid, draft, opts = {}) {
  const saved = store.partnerSite(pid);
  if (!saved || !draft) return fail(PARTNER_SITE_ERR.NOT_FOUND);
  const chk = siteCheck(pid, draft);
  if (chk.errors.length) return fail(chk.errors[0].code, { errors: chk.errors, missing: chk.missing });
  if (draft.status === "OPEN" && chk.missing.length) return fail(PARTNER_SITE_ERR.REQUIRED, { errors: [], missing: chk.missing });
  if (siteSame(saved, draft)) return { ok: true, changed: false, site: saved };
  const now = opts.now instanceof Date ? opts.now : new Date();
  const next = cleanSite(draft);
  next.address = saved.address; // 주소는 보기만 — 작업본의 값을 쓰지 않는다
  next.seq = Math.max(Number(saved.seq) || 0, Number(draft.seq) || 0);
  next.updatedAt = fmtAt(now);
  next.updatedBy = currentActor();
  if (!store.setPartnerSite(pid, next)) return fail(STORAGE_FULL);
  return { ok: true, changed: true, site: store.partnerSite(pid) };
}

/* ── 화면 글(시안 · 같은 꼴로 지은 글 — 화면에 손으로 적지 말 것) ─────────── */

/** 머리 줄 상태 넷(시안 bar-*). */
export const SITE_BAR_TEXT = Object.freeze({
  savedOpen: "모두 저장되었습니다. 사이트에 반영되어 있습니다.",
  savedClosed: "저장되었습니다. 사이트가 비공개 상태여서 공개하면 반영됩니다.",
  dirty: "저장하지 않은 변경 사항이 있습니다.",
  failed: "저장하지 못했습니다. 변경 사항은 유지됩니다.",
});
/** 머리 줄 상태 — saved(저장본) · draft(작업본) · opts.failed(바로 앞 저장이 STORAGE_FULL 이고 그 뒤로 작업본이 그대로) →
 *  { key: "savedOpen" | "savedClosed" | "dirty" | "failed", dirty, text }. 저장본과 같아지면 '저장됨' 으로 돌아간다. */
export function siteBarState(saved, draft, opts = {}) {
  const dirty = !siteSame(saved, draft);
  const key = dirty ? (opts.failed ? "failed" : "dirty") : saved && saved.status === "OPEN" ? "savedOpen" : "savedClosed";
  return { key, dirty, text: SITE_BAR_TEXT[key] };
}
/** 공개 상태 칩 글. */
export const siteStatusWord = (status) => (status === "OPEN" ? "공개 중" : "비공개");
/** 빨간 칩 '필수 항목 N개 미입력'(0 이면 ""). */
export const siteRequiredChip = (n) => (n > 0 ? `필수 항목 ${n}개 미입력` : "");
const shortNames = (missing) => missing.map((m) => m.short).join(" · ");
/** 저장을 눌렀는데 공개 필수로 막혔을 때의 띠(시안 errors · role=alert). */
export const siteSaveBlockText = (missing) =>
  `필수 항목 ${missing.length}개(${shortNames(missing)})를 입력해야 저장할 수 있습니다. 공개 중인 사이트는 필수 항목을 입력하지 않은 채 저장할 수 없습니다.`;
/** 저장을 눌렀는데 오류(errors)로 막혔을 때의 띠(지은 글 — 시안에 없다). 칸마다의 글은 errors[].text. */
export const siteSaveErrorText = (errors) => `확인이 필요한 항목이 ${errors.length}개 있어 저장할 수 없습니다. ${errors[0] ? errors[0].text : ""}`.trim();
/** 공개 상태 상자(시안 first · closed · reopen-block) — 공개 중이면 null(상자 없음).
 *  → { tone: "danger" | "info", strong, text } — 처음(저장한 적 없음)은 둘째 줄 '지금 사이트 코드의 값을 옮겨 오기 전입니다.',
 *  다시 공개가 막혔을 때(opts.blocked)는 괄호에 짧은 이름을 넣는다. */
export function siteStatusBox(status, missing, opts = {}) {
  if (status === "OPEN") return null;
  if (missing.length) {
    const names = opts.blocked ? `(${shortNames(missing)})` : "";
    return { tone: "danger", strong: `필수 항목 ${missing.length}개${names}를 입력해야 사이트를 공개할 수 있습니다.`, text: opts.saved ? "" : "현재 사이트 코드의 내용을 이관하기 전입니다." };
  }
  return { tone: "info", strong: "사이트가 비공개 상태입니다.", text: "방문자에게는 아래 비공개 안내 문구만 표시되고 신청을 접수하지 않습니다. 저장한 내용은 공개하면 반영됩니다." };
}
/** 칸 아래 오류 줄 · 작은 창 푸터의 글 — 검사 오류 하나 → 문장(조사는 정해진 칸 이름에). */
export function siteErrorText(err) {
  if (!err) return "";
  const word = (SITE_FIELD[err.field] || {}).word || "";
  if (err.kind === "required") return `${eul(word)} 입력해 주세요.`;
  if (err.kind === "tooLong") return `${eun(word)} ${err.max}자까지 입력할 수 있습니다.`;
  if (err.kind === "closedRequired") return "사이트를 비공개로 전환할 때 방문자에게 표시할 안내 문구를 입력해 주세요.";
  if (err.kind === "product") return "관리자 사이트 상품 목록에 없는 상품입니다. 진열에서 제외하거나 다른 상품을 선택해 주세요.";
  if (err.kind === "duplicate") return "같은 섹션에 이미 진열된 상품입니다.";
  if (err.kind === "ribbonDefault") return "기본 문구가 문구 목록에 없습니다. 기본 문구를 다시 선택해 주세요.";
  if (err.kind === "image") return "그림을 확인할 수 없습니다. 다시 업로드해 주세요.";
  return "";
}
/** 삭제 확인 창의 글(시안 X06-faq-del 꼴) — '‘{이름}’ {낱말}을/를 삭제합니다. 저장하면 사이트에서도 사라집니다.'
 *  진열 줄은 '‘{이름}’ 상품을 진열에서 뺍니다. …' · 분류 · 섹션은 안에 든 것이 있으면 한 문장을 더한다. info = siteRowInfo 결과. */
export function siteDeleteText(info) {
  if (!info) return "";
  const word = (SITE_KIND[info.kind] || {}).word || "";
  const head = info.kind === "item"
    ? `‘${info.name}’ 상품을 진열에서 제외합니다. 저장하면 사이트에서도 사라집니다.`
    : `‘${info.name}’ ${eul(word)} 삭제합니다. 저장하면 사이트에서도 사라집니다.`;
  let more = "";
  /* 진열 줄은 구역 머리 캡션(시안 '진열 칸 N')과 같은 낱말로 부른다(2026-12-03 2차 검토 — 예전 '진열 상품') */
  if (info.kind === "category" && info.sections && info.items) more = ` 이 분류의 섹션 ${info.sections}개와 진열 상품 ${info.items}개도 함께 삭제됩니다.`;
  else if (info.kind === "category" && info.sections) more = ` 이 분류의 섹션 ${info.sections}개도 함께 삭제됩니다.`; // 칸이 0개면 '진열 칸 0개도' 라고 하지 않는다
  else if (info.kind === "section" && info.items) more = ` 이 섹션의 진열 상품 ${info.items}개도 함께 삭제됩니다.`;
  return head + more;
}
/** 기본 문구 삭제 막힘 창(시안 X06-ribbon-block · '쓰고' → '사용하고'로 고쳐 옮김) — group = 리본 분류 이름(정해진 낱말 '근조' · '결혼'). */
export const siteRibbonBlockText = (group) =>
  `이 문구는 ${group} 기본 문구로 사용하고 있어 삭제할 수 없습니다. 다른 문구를 기본 문구로 선택한 후 삭제해 주세요.`;
