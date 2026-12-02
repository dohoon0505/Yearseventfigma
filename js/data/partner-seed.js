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
  Object.freeze({ id: "p1", name: "(주)늘푸른바다", clients: Object.freeze([]) }),
  Object.freeze({ id: "p2", name: "고이", clients: Object.freeze(["C007"]) }),
]);

/** 기업 id 목록(메뉴 순서). */
export const PARTNER_IDS = Object.freeze(PARTNER_SEED.map((p) => p.id));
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
