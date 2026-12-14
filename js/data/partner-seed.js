/* ============================================================
   partner-seed.js — 커스텀 제휴기업(시안 X-5 · 명세 4.9 · 5.11 · 6.11)의 기업 목록과 처음 값(import 0).

   - 기업은 둘이고 화면에서 더하거나 빼지 않는다(행은 개발이 넣는다 — 명세 5.11 `partner`). 배열 순서 = 사이드패널 메뉴 순서.
   - **`name` 이 메뉴 이름 · 화면 제목의 유일한 출처다.** js/shell.js 가 이것으로 '커스텀 제휴기업' 두 줄을 만든다.
     p1(제휴기업 첫 줄)의 이름은 실제 거래처 이름이다 — CLAUDE.md '거래처·계정은 이관하지 않는다' 줄의 단 하나의 예외(2026-12-01
     사용자 확인). 그 글자는 이 파일에만 둔다 — 다른 코드 · 주석 · 시험에는 적지 않고 '제휴기업 첫 줄' 이라 부른다.
   - 처음 값: p1 은 계정 · 계약 · 다른 점 모두 0(실제 이름 아래 지어낸 값을 두지 않는다). p2 '고이' 는 매출 채널이 '고이' 인
     가상 거래처 하나(C007 · data/admin-mock.js)를 이어 둔다 — 계약 · 다른 점은 0. 시안의 예시 기업 · 예시 주문경로는 넣지 않는다.
   - 저장 칸(store `partners`)은 이름을 저장하지 않는다 — 이름은 늘 여기서 읽는다.
   - 왜 따로 두는가: store(저장 칸의 시드 · 저장본 읽기)와 shell(메뉴)이 같은 값을 읽는데, shell 이 data 모듈을 끌어오지 않게
     import 0 인 이 파일 하나에 둔다(b2c-channel-seed.js 와 같은 생각).
   ============================================================ */

export const PARTNER_SEED = Object.freeze([
  Object.freeze({ id: "p1", name: "(주)늘푸른바다", clients: Object.freeze([]), site: true }),
  Object.freeze({ id: "p2", name: "고이", clients: Object.freeze(["C007"]) }),
]);

/** 기업 id 목록(메뉴 순서). */
export const PARTNER_IDS = Object.freeze(PARTNER_SEED.map((p) => p.id));
/** 그 기업이 전용 주문 사이트(기업별 구역 · 시안 X-6 · 명세 4.10)를 갖는가 — 제휴기업 첫 줄(p1)만(운영자 답 P10 · '고이' 는 공통 구역만 · P11).
 *  기업 · 메뉴를 더하고 빼는 일처럼 개발이 정하는 값이라 시드 상수다(명세 6.11 GET /api/partners 의 '기업별 구역 있음 여부'). */
export const partnerHasSite = (id) => !!(PARTNER_SEED.find((p) => p.id === id) || {}).site;
/** 사이트가 있는 기업 id 목록(메뉴 순서). */
export const PARTNER_SITE_IDS = Object.freeze(PARTNER_SEED.filter((p) => p.site).map((p) => p.id));
/** 기업 이름(= 메뉴 이름 · 화면 제목) — 모르는 id 면 "". */
export const partnerName = (id) => (PARTNER_SEED.find((p) => p.id === id) || {}).name || "";
/** 기업 화면 주소 — router.js 의 두 줄과 같은 꼴이어야 한다(라우터는 해시 완전 일치). */
export const partnerHash = (id) => `#/admin/partner/${id}`;
/** 주소에서 기업 id — 모르는 기업이면 null. */
export function partnerIdOfHash(hash) {
  const m = /^#\/admin\/partner\/(p\d+)$/.exec(String(hash || ""));
  return m && PARTNER_IDS.includes(m[1]) ? m[1] : null;
}

/* 글자 수 한도(명세 5.11 · 브리프 — 계약 이름 50 · 계약 메모 200 · 다른 점 이름 30 · 여는 주소 500 · 다른 점 메모 500).
   store(저장본 읽기)와 data/partners.js(검사)가 같은 값을 쓴다. 글자 수는 b2c-channel-seed.js `charLen` 과 같은 세기(코드 포인트). */
export const PARTNER_CONTRACT_NAME_MAX = 50;
export const PARTNER_CONTRACT_MEMO_MAX = 200;
export const PARTNER_NOTE_NAME_MAX = 30;
export const PARTNER_NOTE_URL_MAX = 500;
export const PARTNER_NOTE_MEMO_MAX = 500;
/** '곧 끝남' — 끝나는 날 30일 전부터(당일 포함 · 운영자 확인 전 · 요청서 X-5). */
export const CONTRACT_SOON_DAYS = 30;

/** 'YYYY-MM-DD' 이고 달력에 있는 날인가(2월 30일 거부). 시간대와 무관하게 UTC 로 잰다. */
export function isYmd(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s ?? ""));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

/** 다른 점 줄의 여는 주소로 받을 수 있는가 — `https://` 로 시작하고(대소문자 무관) · 공백이 없고 · 주소로 읽히며
 *  호스트가 점으로 나뉜 두 마디 이상이고 마디마다 영문 · 숫자 · 하이픈만(한글 주소는 URL 이 'xn--' 로 바꿔 준다) · 하이픈으로 시작 · 끝나지 않는다
 *  ('https://.' · 'https://-' · 'https://order' · 'https://localhost' 거부 — 디자인 명세 4.3 '호스트에 점').
 *  http:// · javascript: · 'www.' 로 시작하는 글은 거부한다. 빈 글은 이 함수가 판정하지 않는다(선택 칸 — 호출부가 먼저 거른다).
 *  검사와 hydrate 가 함께 쓰는 한 함수라 두 곳의 판정이 갈리지 않는다. */
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
export function isPartnerUrl(s) {
  const v = String(s ?? "");
  if (!/^https:\/\//i.test(v) || /\s/.test(v)) return false;
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || !u.hostname) return false;
    const labels = u.hostname.split(".");
    return labels.length >= 2 && labels.every((l) => HOST_LABEL.test(l));
  } catch {
    return false;
  }
}

/** 저장 칸의 처음 값 — { [기업 id]: { clients: [{ id, at, by }], contracts: [], notes: [] } } · 늘 새 객체.
 *  시드로 이은 계정은 이은 사람 · 때의 기록이 없다(at · by = null). */
export const seedPartnerEntry = (id) => {
  const p = PARTNER_SEED.find((x) => x.id === id);
  return { clients: (p ? p.clients : []).map((cid) => ({ id: cid, at: null, by: null })), contracts: [], notes: [] };
};
export const seedPartners = () => Object.fromEntries(PARTNER_IDS.map((id) => [id, seedPartnerEntry(id)]));

/* ============================================================
   전용 주문 사이트(시안 X-6 · 명세 4.10 · 5.12 · 6.12) — 글자 수 한도 · 빈 사이트 시드 · 저장본 읽기(모두 import 0).
   읽기 · 작업본 · 검사 · 저장은 data/partner-sites.js 가 한다(화면은 그 모듈만 부른다). 여기 두는 까닭: store(저장본 읽기)와
   data/partner-sites.js(검사)가 같은 한도 · 같은 꼴을 써야 하는데 store 는 data/partner-sites.js 를 부를 수 없다(순환).

   Site = {
     status: "OPEN" | "CLOSED",                 // 공개 / 닫음
     closedMessage: string,                     // 닫음 안내 글(닫음이면 필수)
     address: string,                           // 사이트 주소(보기만 — 개발이 넣는다 · 시드는 빈 값)
     basic: { name, phone, desc, hours, shareImage: 그림 id | null },   // 사이트 이름 · 고객센터 번호 · 설명 한 줄 · 배송 가능 시간 안내 · 공유 그림
     companies:   [{ id: "scoN", name, clientId: 거래처 id | null }],  // 신청인 선택지의 회사(배열 순서 = 화면 순서)
     departments: [{ id: "sdpN", name }],                               // 부서(회사와 상관없이 한 벌)
     categories:  [{ id: "scaN", name, blurb, banner: 그림 id | null, photo: 그림 id | null,   // 분류(배너 · 홈 사진은 분류마다 하나)
                     sections: [{ id: "sseN", title, tag, visible,                               // 섹션(표지 글은 선택)
                                  items: [{ id: "sitN", productKey, label, substitute, visible }] }] }],  // 진열 줄
     faq:    [{ id: "sfqN", q, a, home }],                             // 질문 · 답 · 홈에 보이기(홈 순서 = 목록 순서)
     ribbon: [{ id: "srgN", name, items: [{ id: "sriN", text }], defaultId: 문구 id | null }],  // 리본 문구 안내 — 분류 '근조' · '결혼' 둘(고정)
     images: { [그림 id "simN"]: { dataUrl, name, size, w, h } },      // 그림 본체 — 칸은 id 만 갖는다(비교 · 복사가 가볍다)
     updatedAt: "YYYY-MM-DD HH:mm" | null, updatedBy: 처리자 | null,  // 마지막 수정(저장한 적이 없으면 null)
     seq: number,                                                       // 사이트 안 id 의 한 순번 — 지운 번호를 다시 쓰지 않는다
   }
   - 진열 줄의 `productKey` 는 store `productKey(카탈로그 레코드)`(`분류__상품명`)다. 가격은 저장하지 않는다(읽을 때 이어진 계정의
     store.appliedPrice — 명세 S3). `label` = 사이트에 보일 이름 · `substitute` = 대체상품 글("" 이면 없음).
   - 실제 이름 아래 지어낸 값을 두지 않는다 — 시드는 빈 사이트(시안 X06-first · 닫음 · 일반 닫음 안내 글 하나 · 리본 분류 틀 둘).
   ============================================================ */

/** 사이트 안 id 의 접두사 — 숫자는 사이트 하나의 한 순번(seq)을 같이 쓴다. */
export const SITE_ID_PREFIX = Object.freeze({
  company: "sco", department: "sdp", category: "sca", section: "sse", item: "sit",
  faq: "sfq", ribbonGroup: "srg", phrase: "sri", image: "sim",
});
/** 글자 수 한도(데모 잠정값 · 명세 '개발 확인' · 브리프 2.3) — 검사(data/partner-sites.js)와 저장본 읽기가 같은 값을 쓴다.
 *  글자 수는 b2c-channel-seed.js `charLen` 과 같은 세기(코드 포인트). 입력 칸에 maxlength 는 걸지 않는다(넘치게 입력되고 검사가 막는다). */
export const SITE_MAX = Object.freeze({
  name: 30,          // 사이트 이름
  desc: 60,          // 사이트 설명 한 줄
  hours: 60,         // 배송 가능 시간 안내
  phone: 20,         // 고객센터 번호(빈 칸만 막는다 — 꼴 검사 없음)
  company: 30,       // 회사 선택지 이름
  department: 20,    // 부서 이름
  category: 20,      // 분류 이름
  blurb: 40,         // 분류 한 줄 설명
  section: 40,       // 섹션 제목
  tag: 20,           // 섹션 표지 글
  label: 30,         // 사이트에 보일 상품 이름
  substitute: 20,    // 대체상품 글
  question: 60,      // 질문
  answer: 500,       // 답
  phrase: 20,        // 리본 문구
  closedMessage: 100, // 닫음 안내 글
});
/** 리본 문구 안내의 분류(고정 둘 · 시안 — 신랑측/신부측 나눔 · 덧붙임 칸은 시안에 없어 두지 않는다). */
export const SITE_RIBBON_GROUPS = Object.freeze(["근조", "결혼"]);
/** 시드의 닫음 안내 글(시안 문장에서 가상 번호 괄호를 뺀 것 — 닫음이면 필수라 빈 글이면 시드 자체가 저장할 수 없는 값이 된다). */
export const SITE_SEED_CLOSED_MESSAGE = "현재 신청을 접수하지 않습니다.";
/** 그림 — 받는 형식 · 원본 용량 상한(올리기 전에 막는다 · 데모 잠정 5MB) · 줄여 담는 크기(긴 변 · JPEG 품질 — util/image.js attachmentOf 인자). */
export const SITE_IMAGE_TYPES = Object.freeze(["image/jpeg", "image/png"]);
export const SITE_IMAGE_MAX_MB = 5;
export const SITE_IMAGE_MAX_BYTES = SITE_IMAGE_MAX_MB * 1024 * 1024;
export const SITE_IMAGE_SIDE = 800;
export const SITE_IMAGE_QUALITY = 0.75;

/** 빈 사이트(시안 X06-first) — 늘 새 객체. */
export function seedPartnerSite() {
  return {
    status: "CLOSED",
    closedMessage: SITE_SEED_CLOSED_MESSAGE,
    address: "",
    basic: { name: "", phone: "", desc: "", hours: "", shareImage: null },
    companies: [],
    departments: [],
    categories: [],
    faq: [],
    ribbon: SITE_RIBBON_GROUPS.map((name, i) => ({ id: `${SITE_ID_PREFIX.ribbonGroup}${i + 1}`, name, items: [], defaultId: null })),
    images: {},
    updatedAt: null,
    updatedBy: null,
    seq: SITE_RIBBON_GROUPS.length,
  };
}
/** 저장 칸의 처음 값 — { [사이트가 있는 기업 id]: Site }. */
export const seedPartnerSites = () => Object.fromEntries(PARTNER_SITE_IDS.map((id) => [id, seedPartnerSite()]));

/* ── 저장본 읽기(store 의 사이트 키 · hydrate) ───────────────────────────
   사이트가 있는 기업 id 만 읽는다(모르는 기업 · 사이트가 없는 기업의 값은 버린다 · 칸이 없으면 시드).
   깨진 줄만 버린다: id 꼴(접두사 + 숫자)이 틀림 · 같은 id 가 둘(뒤 줄) · 필수 글(회사 · 부서 · 분류 이름 · 섹션 제목 · 진열 줄의 상품과
   보일 이름 · 질문 · 답 · 문구)이 비었거나 한도를 넘음. 선택 글(설명 · 표지 · 대체상품 · 기본 정보 칸)이 한도를 넘으면 그 칸만 비운다.
   그림은 dataUrl 이 `data:image/` 로 시작할 때만 · 없는 그림을 가리키는 칸은 null · 기본 문구가 목록에 없으면 null.
   닫음인데 안내 글이 비었거나 한도를 넘으면 시드 안내 글 · 공개 상태가 둘 중 하나가 아니면 닫음. 순번은 저장값과 id 최댓값 가운데 큰 것.
   → { sites, dropped(버린 줄 수) } — 입력이 객체가 아니면 null(→ 시드). */
const cpLen = (s) => [...String(s ?? "")].length; // b2c-channel-seed charLen 과 같은 세기
const AT_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
export function hydratePartnerSites(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  let dropped = 0;
  const sites = {};
  PARTNER_SITE_IDS.forEach((pid) => {
    const s = v[pid];
    if (!s || typeof s !== "object" || Array.isArray(s)) { sites[pid] = seedPartnerSite(); return; }
    const r = readSite(s);
    dropped += r.dropped;
    sites[pid] = r.site;
  });
  return { sites, dropped };
}
function readSite(s) {
  let dropped = 0;
  let top = 0;
  const ids = new Set();
  const str = (x) => (typeof x === "string" ? x.trim() : "");
  const opt = (x, max) => { const t = str(x); return cpLen(t) <= max ? t : ""; };
  const req = (x, max) => { const t = str(x); return t && cpLen(t) <= max ? t : null; };
  const idOk = (x, kind) => {
    const m = typeof x === "string" ? new RegExp(`^${SITE_ID_PREFIX[kind]}(\\d+)$`).exec(x) : null;
    if (!m || ids.has(x)) return false;
    ids.add(x);
    top = Math.max(top, Number(m[1]));
    return true;
  };
  const rows = (arr, kind, read) => (Array.isArray(arr) ? arr : []).flatMap((x) => {
    if (!x || typeof x !== "object" || !idOk(x.id, kind)) { dropped++; return []; }
    const row = read(x);
    if (!row) { dropped++; return []; }
    return [{ id: x.id, ...row }];
  });

  const images = {};
  if (s.images && typeof s.images === "object" && !Array.isArray(s.images)) {
    Object.entries(s.images).forEach(([id, im]) => {
      if (!im || typeof im !== "object" || typeof im.dataUrl !== "string" || !im.dataUrl.startsWith("data:image/") || !idOk(id, "image")) { dropped++; return; }
      const num = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
      images[id] = { dataUrl: im.dataUrl, name: str(im.name), size: num(im.size), w: num(im.w), h: num(im.h) };
    });
  }
  const img = (x) => (typeof x === "string" && images[x] ? x : null);

  const b = s.basic && typeof s.basic === "object" ? s.basic : {};
  const basic = {
    name: opt(b.name, SITE_MAX.name), phone: opt(b.phone, SITE_MAX.phone),
    desc: opt(b.desc, SITE_MAX.desc), hours: opt(b.hours, SITE_MAX.hours), shareImage: img(b.shareImage),
  };
  const companies = rows(s.companies, "company", (x) => {
    const name = req(x.name, SITE_MAX.company);
    if (!name) return null;
    return { name, clientId: typeof x.clientId === "string" && x.clientId.trim() ? x.clientId.trim() : null };
  });
  const departments = rows(s.departments, "department", (x) => { const name = req(x.name, SITE_MAX.department); return name ? { name } : null; });
  const categories = rows(s.categories, "category", (x) => {
    const name = req(x.name, SITE_MAX.category);
    if (!name) return null;
    const sections = rows(x.sections, "section", (y) => {
      const title = req(y.title, SITE_MAX.section);
      if (!title) return null;
      const items = rows(y.items, "item", (z) => {
        const productKey = str(z.productKey);
        const label = req(z.label, SITE_MAX.label);
        if (!productKey || !label) return null;
        return { productKey, label, substitute: opt(z.substitute, SITE_MAX.substitute), visible: z.visible !== false };
      });
      return { title, tag: opt(y.tag, SITE_MAX.tag), visible: y.visible !== false, items };
    });
    return { name, blurb: opt(x.blurb, SITE_MAX.blurb), banner: img(x.banner), photo: img(x.photo), sections };
  });
  const faq = rows(s.faq, "faq", (x) => {
    const q = req(x.q, SITE_MAX.question);
    const a = req(x.a, SITE_MAX.answer);
    return q && a ? { q, a, home: x.home === true } : null;
  });
  let ribbon = rows(s.ribbon, "ribbonGroup", (x) => {
    const name = req(x.name, SITE_MAX.category);
    if (!name) return null;
    const items = rows(x.items, "phrase", (y) => { const text = req(y.text, SITE_MAX.phrase); return text ? { text } : null; });
    return { name, items, defaultId: items.some((p) => p.id === x.defaultId) ? x.defaultId : null };
  });
  if (!ribbon.length) {
    ribbon = seedPartnerSite().ribbon.filter((g) => !ids.has(g.id));
    ribbon.forEach((g) => { ids.add(g.id); top = Math.max(top, Number(g.id.slice(SITE_ID_PREFIX.ribbonGroup.length))); });
  }

  const status = s.status === "OPEN" ? "OPEN" : "CLOSED";
  let closedMessage = opt(s.closedMessage, SITE_MAX.closedMessage);
  if (status === "CLOSED" && !closedMessage) closedMessage = SITE_SEED_CLOSED_MESSAGE;
  const by = s.updatedBy && typeof s.updatedBy === "object" && !Array.isArray(s.updatedBy) && typeof s.updatedBy.name === "string" ? { ...s.updatedBy } : null;
  const updatedAt = typeof s.updatedAt === "string" && AT_RE.test(s.updatedAt) ? s.updatedAt : null;
  const seq = Math.max(top, Number.isInteger(s.seq) && s.seq > 0 ? s.seq : 0);
  return {
    site: {
      status, closedMessage, address: str(s.address), basic, companies, departments, categories, faq, ribbon, images,
      updatedAt, updatedBy: updatedAt ? by : null, seq,
    },
    dropped,
  };
}
