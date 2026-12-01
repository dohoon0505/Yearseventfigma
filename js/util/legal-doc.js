/* ============================================================
   legal-doc.js — 이용약관 · 개인정보 처리방침 본문을 그리는 공용 조각 (시안 'K-03 약관 전문 · 동의 창' 2026-11-11).

   같은 글 한 곳: 공개 읽는 화면(pages/legal.js — #/legal/terms · #/legal/privacy)과 동의 창의 '이용약관 전문' 탭(util/terms-dialog.js)이
   이 조각으로 그린다. 글은 data/terms.js(TERMS_DOC) · data/privacy-policy.js(PRIVACY_POLICY_DOC) — docs/legal md 에서 만든 것이다.
   - 장은 h2 · 조는 h3(장이 없는 처리방침은 조가 h2 · tabindex=-1 — 목차·요약·조 바로 가기가 초점을 옮긴다) · 굵게 보일 중요 항은 그 항 전체를 한 치수 크고 굵게 두고
     머리에 '중요 ①~⑦' 표(화면낭독기가 먼저 읽는다)를 붙인다 · '(삭제)' 조는 번호를 당기지 않고 흐린 제목으로 자리만 둔다.
   - 조 머리는 화면에서만 '제1조(목적)' · '제19조(삭제)' 꼴이다(공정위 표준약관 · 같은 화면 부칙 '제1조(시행일)' 과 같은 꼴 — 2026-11-28 D3).
     md 머리('## 제1조 목적')와 데이터 title 은 괄호가 없다(build-legal 이 그 꼴로 조를 읽는다 · 정산 조항은 제목으로 찾는다).
   - 항 번호(①) · 목록 표시(1. • ·)는 글과 떼어 두 칸 격자로 그린다(<span .lgd-mk> + <span .lgd-tx> · .lgd-hang — 2026-11-28 A-2 ·
     예전엔 한 글줄에 넣고 text-indent 로 매달아 둘째 줄이 첫 줄 글보다 8~10px 오른쪽에서 시작했다). 글자는 한 글자도 바꾸지 않는다.
     딸린 줄(md 의 들여 쓴 '  · ' — 데이터 { k: "sub" })은 부모 글 자리보다 한 단계 깊게 선다(A-3).
     '※ ' 로 시작하는 맨 글 줄(tx — 처리방침 제2조 ① ② · 제8조 ③ 의 덧붙임 줄)도 '※' 를 표시 칸에 떼어 같은 두 칸 격자로 그린다(.lgd-it--note ·
     2026-11-30 운영자 답 '※ 줄 들여쓰기 — 추천대로' · 예전엔 한 글줄이라 꺾인 둘째 줄이 '※' 아래(글 첫 자리보다 13px 왼쪽)에서 시작했다).
     표시 칸 폭은 '•' 줄과 같은 --lgd-b-w 라 '※' 뒤 글이 위 '•' 줄의 글과 한 세로줄에 선다. 글자는 그대로('※ ' + 나머지 — 화면낭독기도 같은 글).
   - 표(처리방침 제4조 ② 처리 근거 · 제14조 ② 알림 · 제5조 ③ ④ 보유 기간 · 제8조 ② 위탁 — 2026-11-28 조 순서 재구성 뒤 번호 · 데이터 p.table)는
     첫 칸이 행 머리(th scope=row)이고 화면낭독기용 이름(caption '제4조 제2항 표: …')과 휴대폰 카드 모양용 칸 이름(data-th)을 단다. 표 앞 줄은 p.items, 뒤 줄은 p.after,
     딸린 줄은 그 행 아래 보충 행(table.notes) · 칸 폭은 table.cols(없으면 옛 dash 표 전용 .lgd-tbl__c1~c3 — 지금 표는 모두 cols 가 있다).
   - 화면에서만 모양을 바꾸는 항(데이터는 그대로 — 시험의 동의서 대조가 글을 이어 붙여 보므로 영향이 없다):
     처리방침 제18조 ①② '키: 값' 줄 → 연락처 상자(<dl class="lgd-kv"> · 전화는 tel: · 이메일은 채워졌을 때만 mailto:) ·
     제19조 ① '기관: 전화, 누리집' 줄 → 표(전화 tel: · 누리집 새 창) · 제2조 ① · 제5조 ② · 제8조 ① 의 동의서 인용 '이름: 값' 줄 → 두 칸(.lgd-pair).
     그 항의 '※ ' 줄(맨 글 줄 tx)은 이름 · 값 두 칸으로 가르지 않는다 — 그 두 칸은 '- ' 줄(dash)에만 쓴다(itemHtml · '※' 표시 칸은 위 줄).
   - 크기는 둘이다 — 읽는 화면(기본 15.5px) · 동의 창(`.lgd--sm` 14.5px). CSS 는 components.css 'K-03 약관 본문' 블록(.lgd-*).
   - 문장 속 회사 정보 자리표시('[회사 정보 — 게시본에서 채움: 상호]' 등)는 사이트 정보 칸과 **같은 출처**(data/site-info.js — 명세 6.10)로
     채운다(화면은 `<span data-co>` 로 감싸 그리고, 값이 늦게 오면 `applyCompany` 가 그 글자만 바꾼다 — 본문을 다시 그리지 않는다).
     그 출처에 없는 것(대표자 직함)은 글 그대로 둔다(시안 그대로). 그 밖의 대괄호 내부 표지('[서버 계획 — 출시 때 확인]' · '[게시 직전: …]' 등 — L3)는
     글자는 그대로 두고 <span class="lgd-mark"> 로 감싸 본문 문장과 다른 모양으로 보인다(2026-11-28 B-3 — 법적 문장으로 읽히지 않게).

   판(이전 판 · 시행 예정 판)과 미리 알림도 여기서 고른다(`legalEditions` · `legalNotice` · `editionBar`) — 읽는 화면 위쪽 바 · 제목 아래 문서 정보 줄의
   '이전 약관 보기' · 본문 맨 위 호박색 미리 알림 카드가 같은 값을 본다. 보이는 날짜는 모두 'YYYY년 M월 D일' 한 꼴이다(fmtLongDate — 2026-11-28 D7 ·
   판 값 TERMS_VERSION 은 'YYYY-MM-DD' 그대로). 판은 '판' 이라 부르지 않고 게시일 · 적용 기간으로 부른다(판마다 시행일(부칙 2026-10-31)이 같다).
   지금 약관은 이전 판이 셋이다(2026-11-28 · 2026-11-15 · 2026-11-12 — data/terms-past.js · 가장 오래된 판이 '최초 약관') · 처리방침은 이전 판이 없다
   ('최초 개인정보 처리방침이므로 이전의 개인정보 처리방침은 없습니다.' — 2026-11-28 사용자 지시 '… > 최초 약관' 을 글 이름에 맞춰 · D8) ·
   시행 예정 판은 둘 다 없다(미리 알림 카드가 서지 않는다 · 위쪽 바는 지난 판을 볼 때만).
   ============================================================ */
import { html } from "../dom.js";
import { icon } from "../icons.js";
import * as T from "../data/terms.js";
import * as PP from "../data/privacy-policy.js";
import { CS_PHONE, CS_TEL } from "../data/contact.js";

/* 데이터 파일은 이름 공간으로 읽는다 — 손으로 쓰는 칸(TERMS_NOTE · TERMS_PAST[].note 등 · 2026-11-28 C-10)이 아직 없는 판에서도
   이 모듈이 링크 오류 없이 뜨게(이름 있는 import 는 그 이름이 없으면 모듈 전체가 죽는다). */
const { TERMS_DOC, TERMS_VERSION, TERMS_PAST, TERMS_NEXT, TERMS_SUMMARY } = T;
const { PRIVACY_POLICY_DOC, PRIVACY_POLICY_PAST, PRIVACY_POLICY_NEXT } = PP;

/* ── 회사 정보 자리표시 ─────────────────────────────────────── */
/** 자리표시 낱말 → 사이트 정보 칸의 키(명세 6.10 응답 모양). 여기 없는 낱말은 글 그대로 둔다. */
const COMPANY_KEYS = {
  "상호": "company",
  "대표자": "ceo",
  "대표자 성명": "ceo",
  "주소": "address",
  "영업소 주소": "address",
  "전화": "phone",
  "대표 전화": "phone",
  "이메일": "email",
  "대표 이메일": "email",
  "개인정보 문의 이메일": "email", // 사이트 정보 칸의 이메일 = 대표 이메일 = 개인정보 문의 이메일(B8 · site-info.js 머리 주석)
  "사업자등록번호": "bizNumber",
  "통신판매업 신고번호": "mailOrderNo",
  "호스팅": "hostingCompany",
  "호스팅 사업자": "hostingCompany",
};
const PLACEHOLDER = /\[회사 정보 — 게시본에서 채움: ([^\]]+)\]/g;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const companyValue = (info, key) => (info && key && typeof info[key] === "string" ? info[key].trim() : "");

/** 문장 속 회사 정보 자리표시를 채운다(글자) — info 가 없거나 그 값이 비면 자리표시 그대로. */
export function fillCompany(text, info) {
  if (!info || typeof text !== "string" || !text.includes("[회사 정보")) return text;
  return text.replace(PLACEHOLDER, (all, label) => companyValue(info, COMPANY_KEYS[label.trim()]) || all);
}

/** 화면에 그리는 쪽 — 채울 수 있는 자리표시는 `<span data-co="키">` 로 감싸 둔다. 사이트 정보가 늦게 오면
 *  `applyCompany` 가 **그 글자만** 바꾼다(본문을 다시 그리면 목차·조 바로 가기에 있던 초점이 body 로 빠졌다 — 2026-11-12 검증 2).
 *  채울 키가 없는 자리표시(대표자 직함 등)는 글 그대로다. */
function companyHtml(text, info) {
  if (typeof text !== "string" || !text.includes("[회사 정보")) return text;
  const out = [];
  let last = 0;
  text.replace(PLACEHOLDER, (all, label, at) => {
    const key = COMPANY_KEYS[label.trim()];
    if (!key) return all;
    out.push(text.slice(last, at), html`<span data-co="${key}" data-co-ph="${all}">${companyValue(info, key) || all}</span>`);
    last = at + all.length;
    return all;
  });
  out.push(text.slice(last));
  return out;
}

/** 늦게 온 사이트 정보로 root 안의 회사 정보 자리만 고친다(값이 비면 자리표시 그대로).
 *  연락처 상자의 이메일 링크(a[data-co-mail])는 글자가 이메일 꼴이 된 뒤에만 mailto: 를 단다(자리표시 글자에 메일 링크를 걸지 않는다). */
export function applyCompany(root, info) {
  if (!root || !info) return;
  root.querySelectorAll("[data-co]").forEach((s) => {
    const v = companyValue(info, s.dataset.co) || s.dataset.coPh || s.textContent;
    if (s.textContent !== v) s.textContent = v;
  });
  root.querySelectorAll("a[data-co-mail]").forEach(syncMail);
}
function syncMail(a) {
  const t = a.textContent.trim();
  if (EMAIL.test(t)) a.setAttribute("href", `mailto:${t}`);
  else a.removeAttribute("href");
}

/* ── 글 조각 — 회사 정보 · 대괄호 표지 · 전화 ─────────────────── */
/** 대괄호 내부 표지 — 겹치지 않은 '[…]' 하나씩(겹친 대괄호는 지금 글에 없다 · 검증 V3).
 *  `rich` 가 companyHtml 다음에 부르므로 채울 키가 있는 회사 정보 자리표시는 이미 `<span data-co>` 조각이라 여기 오지 않는다.
 *  여기 오는 회사 정보 자리표시는 채울 키가 없는 것(대표자 직함 등)뿐이고, 그것도 표지 모양으로 그린다 —
 *  예전엔 빼서 처리방침 제18조 ① 연락처 상자의 '직책' 값이 진짜 값처럼 보였다(2026-11-28 검토). */
const MARK_RE = /\[[^[\]]+\]/g;
function markParts(s) {
  if (!s.includes("[")) return [s];
  const out = [];
  let last = 0;
  s.replace(MARK_RE, (m, at) => {
    out.push(s.slice(last, at), html`<span class="lgd-mark">${m}</span>`);
    last = at + m.length;
    return m;
  });
  out.push(s.slice(last));
  return out;
}
/** 전화번호(1668-1840 · 02-123-4567 꼴) → tel: 링크. 고객센터 번호는 contact.js 의 CS_TEL 을 쓴다(D31). */
const PHONE_SRC = "(?<![\\d-])(?:\\d{2,3}-\\d{3,4}-\\d{4}|\\d{4}-\\d{4})(?![\\d-])";
const PHONE_RE = new RegExp(PHONE_SRC, "g");
const hasPhone = (s) => new RegExp(PHONE_SRC).test(s);
const telHref = (num) => (num === CS_PHONE ? CS_TEL : `tel:${num.replace(/\D/g, "")}`);
const telLink = (num) => html`<a class="lgd-tel" href="${telHref(num)}">${num}</a>`;
function telParts(s) {
  if (!hasPhone(s)) return [s];
  const out = [];
  let last = 0;
  s.replace(PHONE_RE, (m, at) => {
    out.push(s.slice(last, at), telLink(m));
    last = at + m.length;
    return m;
  });
  out.push(s.slice(last));
  return out;
}

/** 본문 글 한 토막 → 화면 조각(문자열은 이스케이프되고 Html 은 그대로 — html`` 가 배열을 잇는다). */
function rich(text, info, { tel = false } = {}) {
  let parts = [].concat(companyHtml(text == null ? "" : String(text), info));
  parts = parts.flatMap((p) => (typeof p === "string" ? markParts(p) : [p]));
  if (tel) parts = parts.flatMap((p) => (typeof p === "string" ? telParts(p) : [p]));
  return parts;
}

/* ── 날짜 ───────────────────────────────────────────────────── */
const ymd = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
/** "2026-10-31" → "2026년 10월 31일" — 법률 글 화면의 보이는 날짜는 모두 이 꼴이다(D7) */
export const fmtLongDate = (iso) => {
  const d = ymd(iso);
  return d ? `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일` : "";
};
/** 적용 기간 — 같은 해면 뒤 연도를 뺀다('2026년 11월 12일 ~ 11월 14일' — G7 · 한 줄에 든다). 하루만 적용된 판(시작 = 끝 —
 *  2026-11-30 판)은 범위 대신 그날 하나만('2026년 11월 30일') — '11월 30일 ~ 11월 30일' 은 어색했다(2026-12-01). */
export function fmtRange(from, to) {
  const a = ymd(from);
  const b = ymd(to);
  if (!a || !b) return [fmtLongDate(from), fmtLongDate(to)].filter(Boolean).join(" ~ ");
  if (a.getTime() === b.getTime()) return fmtLongDate(from);
  const tail = a.getFullYear() === b.getFullYear() ? `${b.getMonth() + 1}월 ${b.getDate()}일` : fmtLongDate(to);
  return `${fmtLongDate(from)} ~ ${tail}`;
}
/** 게시일 낱말 — '2026년 11월 28일 게시'(동의 창 · 요약 머리 · 가입 4단계 — 예전 '판 2026-11-15') */
export const postedLabel = (ver) => (ver ? `${fmtLongDate(ver)} 게시` : "");

/* ── 글 이름 낱말 ────────────────────────────────────────────── */
/** 약관은 '개정', 처리방침은 '변경'(D6 — 공정위 표준약관 '약관의 개정' · 개인정보 보호법 제30조 '처리방침의 변경'). 사용자 지시 '… > 최초 약관' 을
 *  글 이름에 맞춘다 — 처리방침 화면은 '최초 개인정보 처리방침'(D8). */
const WORD = {
  terms: {
    name: "이용약관", short: "약관", first: "최초 약관", pastIs: "이전 약관입니다", nextIs: "시행 예정인 개정 약관입니다",
    now: "현재 약관 보기", prev: "이전 약관 보기", go: "이 약관 보기", next: "개정 약관 보기", noPast: "최초 약관이므로 이전 약관이 없습니다.",
  },
  privacy: {
    name: "개인정보 처리방침", short: "처리방침", first: "최초 개인정보 처리방침", pastIs: "이전 개인정보 처리방침입니다", nextIs: "시행 예정인 개인정보 처리방침입니다",
    now: "현재 개인정보 처리방침 보기", prev: "이전 개인정보 처리방침 보기", go: "이 개인정보 처리방침 보기", next: "변경된 개인정보 처리방침 보기", noPast: "최초 개인정보 처리방침이므로 이전의 개인정보 처리방침은 없습니다.",
  },
};
export const legalWord = (kind) => WORD[kind] || WORD.terms;

/* ── 판 · 미리 알림 ─────────────────────────────────────────── */
const DEFAULT_SOURCE = () => ({
  terms: { current: { ver: TERMS_VERSION, doc: TERMS_DOC, note: T.TERMS_NOTE || "" }, past: TERMS_PAST || [], next: TERMS_NEXT || null },
  privacy: { current: { ver: "", doc: PRIVACY_POLICY_DOC, note: "" }, past: PRIVACY_POLICY_PAST || [], next: PRIVACY_POLICY_NEXT || null },
});
let source = DEFAULT_SOURCE;

/** 검증 전용 — 판 목록을 갈아 끼운다(지난 판 · 시행 예정 판 · 미리 알림 화면을 보려고). 인자 없이 부르면 되돌린다.
 *  같은 모듈 주소로 import 해야 앱과 같은 인스턴스다(?v= 를 붙이면 다른 인스턴스 — site-info.js 의 setSiteInfoSource 와 같은 약속).
 *  fn() → { terms: { current: { ver, doc, note? }, past: [{ ver, from, to, doc, note? }], next: { ver, effective, noticeDays, items, doc } | null }, privacy: { … } } */
export function setLegalSource(fn) {
  source = typeof fn === "function" ? fn : DEFAULT_SOURCE;
}

/** 그 글의 판들 — { current, past, next } */
export function legalEditions(kind) {
  const s = source() || DEFAULT_SOURCE();
  return s[kind] || DEFAULT_SOURCE()[kind];
}

const DAY = 86400000;
/** 시행 예정 판이 미리 알림 기간(시행 7일 · 불리하면 30일 전부터 — 약관 제5조 · T6) 안이면 그 판, 아니면 null */
function upcoming(kind, now) {
  const n = legalEditions(kind).next;
  if (!n || !n.effective) return null;
  const eff = ymd(n.effective);
  if (!eff || now >= eff) return null;
  const from = new Date(eff.getTime() - (n.noticeDays || 7) * DAY);
  return now >= from ? { ...n, left: Math.max(1, Math.ceil((eff - now) / DAY)) } : null;
}

/** 읽는 화면 본문 맨 위 미리 알림 카드의 값 — 미리 알릴 변경이 없으면 null(카드를 감춘다).
 *  머리 낱말 '미리 알림' 은 시안 K-03(= K-5 포털 미리 알림 — 시안 대기)과 같다 · 글은 2026-11-28 A-10(약관 '개정' · 처리방침 '변경').
 *  K-5 가 이식될 때 같은 글로 맞춘다. 링크는 { label, to: "next"|"current", kind } — 화면이 판을 바꾸거나 주소를 옮긴다. */
export function legalNotice(kind, now = new Date()) {
  const t = upcoming("terms", now);
  const p = upcoming("privacy", now);
  if (!t && !p) return null;
  const both = !!(t && p);
  const first = t || p; // 날짜는 먼저 시행하는 쪽(둘이 같은 날인 것이 보통이다)
  const eff = t && p ? (ymd(t.effective) <= ymd(p.effective) ? t : p) : first;
  const items = both
    ? [...t.items.map((x) => `${WORD.terms.name} ${x}`), ...p.items.map((x) => `${WORD.privacy.name} ${x}`)]
    : first.items.slice();
  /* 약관이 개정되면 다시 동의해야 로그인한다(게이트) · 처리방침만이면 따로 동의하지 않는다(알리는 글) */
  const consent = t
    ? `${fmtLongDate(t.effective)}부터는 개정 약관에 동의하여야 로그인할 수 있습니다. 동의하기 전에는 고객센터(${CS_PHONE})에 문의하여 거래명세서를 확인할 수 있습니다.`
    : `변경된 개인정보 처리방침은 별도의 동의 없이 ${fmtLongDate(p.effective)}부터 적용됩니다.`;
  const links = [];
  const own = kind === "privacy" ? p : t;
  const other = kind === "privacy" ? t : p;
  const otherKind = kind === "privacy" ? "terms" : "privacy";
  if (own) links.push({ label: legalWord(kind).next, to: "next", kind }, { label: legalWord(kind).now, to: "current", kind, cur: true });
  if (other) links.push({ label: legalWord(otherKind).next, to: "next", kind: otherKind });
  if (!own) links.push({ label: legalWord(kind).now, to: "current", kind, cur: true });
  return {
    title: both ? "이용약관이 개정되고 개인정보 처리방침이 변경됩니다" : t ? "이용약관이 개정됩니다" : "개인정보 처리방침이 변경됩니다",
    when: `${fmtLongDate(eff.effective)}부터 시행 · ${eff.left}일 남음`,
    items,
    consent,
    links,
  };
}

/** 위쪽 바 — 지난 판 · 시행 예정 판을 볼 때만. { kind: "past"|"upcoming", title, sub, now }
 *  ed = { view, from?, to?, effective?, oldest? } — oldest 는 가장 오래된 지난 판('최초 약관'). */
export function editionBar(kind, ed) {
  if (!ed || ed.view === "current") return null;
  const W = legalWord(kind);
  if (ed.view === "next") return { kind: "upcoming", title: W.nextIs, sub: `${fmtLongDate(ed.effective)} 시행`, now: W.now };
  return { kind: "past", title: W.pastIs, sub: `${ed.oldest ? `${W.first} · ` : ""}${fmtRange(ed.from, ed.to)} 적용`, now: W.now };
}

/* ── 목차 ───────────────────────────────────────────────────── */
/** 화면의 조 머리 — '제1조(목적)' · 지운 조는 '제19조(삭제)'(제목이 이미 괄호다 · D3).
 *  제목 안에 괄호가 든 옛 판(얼린 2026-11-15 판의 제27조 '귀속월(정산에 드는 달)과 …' · 제40조 '…(준거법과 재판 관할)')은
 *  괄호가 겹치지 않게 그 판의 꼴 '제27조 귀속월(…)' 로 그린다(지금 판은 제목에 괄호가 없다 — 시험이 지킨다 · 2026-11-28 검토). */
const wrapped = (a) => a.deleted || /^\(.*\)$/.test(a.title);
const artTitle = (a) => (wrapped(a) ? a.title : /[()]/.test(a.title) ? ` ${a.title}` : `(${a.title})`);
export const artLabel = (a) => `제${a.no}조${artTitle(a)}`;

/** 목차 줄 — { key, label, chapter?, imp, deleted } (chapter 는 장 머리 줄 — 누를 수 없다) */
export function tocRows(kind, doc) {
  const out = [];
  const art = (a) => ({
    key: String(a.no),
    label: artLabel(a),
    imp: a.paras.some((p) => p.imp),
    deleted: !!a.deleted,
  });
  if (kind === "terms") {
    (doc.chapters || []).forEach((c) => {
      out.push({ chapter: true, label: `제${c.no}장 ${c.title}` });
      doc.articles.filter((a) => a.no >= c.from && a.no <= c.to).forEach((a) => out.push(art(a)));
    });
  } else {
    if (doc.preface && doc.preface.length) out.push({ key: "pre", label: "머리말" });
    doc.articles.forEach((a) => out.push(art(a)));
  }
  out.push({ key: "buchik", label: "부칙" });
  return out;
}

/* ── 중요 내용 요약(동의 창 · 읽는 화면 공용 — 데이터 TERMS_SUMMARY 하나) ─────────── */
/** 요약 일곱 줄 — '(제28조 제4항)' 은 data-goto-art 버튼이다(누르면 그 조 본문으로 — 동의 창은 전문 탭, 읽는 화면은 그 조). */
export const summaryItems = (refLabel) => (TERMS_SUMMARY || []).map((s) => html`
  <li>
    <span class="tdlg-sum__n" aria-hidden="true">${s.n}</span>
    <div class="tdlg-sum__b">
      <p class="tdlg-sum__t"><span class="sr-only">${s.n} </span>${s.title} <button type="button" class="tdlg-sum__ref" data-goto-art="${s.art}" aria-label="${refLabel(s)}">(${s.ref})</button></p>
      <p class="tdlg-sum__x">${s.text}</p>
    </div>
  </li>`);

/* ── 본문 ───────────────────────────────────────────────────── */
const CIRC = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";
/** 목록 표시 — 표시 칸(.lgd-mk)에 띄어쓰기를 함께 둔다(화면낭독기가 '• 가입' 처럼 띄어 읽는다). 맨 글 줄(tx)은 표시가 없다(아래 '※' 줄 빼고). */
const MARK = { num: (it) => `${it.n}.`, dash: () => "•", dot: () => "·", sub: () => "·" };
/** '※ ' 로 시작하는 맨 글 줄 — '※' 를 표시 칸에, 나머지를 글 칸에(데이터 글은 그대로 · 띄어쓰기 한 칸을 표시 칸에 함께 둔다 — 2026-11-30).
 *  '※' 바로 뒤가 띄어쓰기 한 칸이 아니면 예전처럼 한 글줄로 둔다(글자를 하나도 바꾸지 않으려고). */
const NOTE_MARK = "※ ";
const isNote = (it) => it.k === "tx" && typeof it.text === "string" && it.text.startsWith(NOTE_MARK) && /^\S/.test(it.text.slice(NOTE_MARK.length));

/* 화면에서만 모양을 바꾸는 항(명시 목록 — 데이터는 그대로) */
const KV_PARAS = [{ doc: "privacy", art: 18, para: "①" }, { doc: "privacy", art: 18, para: "②" }];   // C-6 연락처 상자
const ORG_PARAS = [{ doc: "privacy", art: 19, para: "①" }];                                          // C-7 구제 기관 표
const PAIR_PARAS = [                                                                                 // C-8 동의서 인용 두 칸
  { doc: "privacy", art: 2, para: "①" }, { doc: "privacy", art: 5, para: "②" }, { doc: "privacy", art: 8, para: "①" },
];
const listed = (list, ctx, p) => list.some((x) => x.doc === ctx.kind && x.art === ctx.no && x.para === p.n);

/** 첫 ': ' 에서 가른다 — 쌍점이 없거나 이름이 비면 null */
const splitColon = (text) => {
  const i = typeof text === "string" ? text.indexOf(": ") : -1;
  return i > 0 ? [text.slice(0, i), text.slice(i + 2)] : null;
};

/** 동의서 인용 '이름: 값' → 두 칸(쌍점 글자는 이름 칸 끝에 남긴다 — 화면낭독기도 같은 글을 읽는다) · 쌍점이 없으면 null.
 *  동의 창 '개인정보 동의서' 탭(terms-dialog.js consentPane)도 이 조각을 쓴다. */
export function pairHtml(text, info) {
  const kv = splitColon(text);
  if (!kv) return null;
  return html`<span class="lgd-tx lgd-pair"><span class="lgd-pair__k">${rich(kv[0], info)}: </span><span class="lgd-pair__v">${rich(kv[1], info)}</span></span>`;
}

/** 목록 한 줄 — 표시가 있으면 <p .lgd-hang><span .lgd-mk>• </span><span .lgd-tx>…</span></p> · 맨 글 줄(tx)은 표시 없이 한 칸
 *  ('※ ' 줄만 <p .lgd-it--tx .lgd-it--note .lgd-hang><span .lgd-mk>※ </span><span .lgd-tx>…</span></p>).
 *  중요 항이면 <strong> 이 글 칸 안을 감싼다(표시 칸 굵기 · 색은 CSS). pair 는 동의서 인용 항의 dash 줄(두 칸 — 중요 항이 없는 처리방침에만 쓴다). */
const itemHtml = (it, imp, info, { pair = false } = {}) => {
  const wrap = (body) => (imp ? html`<strong>${body}</strong>` : body);
  if (isNote(it)) {
    return html`<p class="lgd-it lgd-it--tx lgd-it--note lgd-hang"><span class="lgd-mk">${NOTE_MARK}</span><span class="lgd-tx">${wrap(rich(it.text.slice(NOTE_MARK.length), info))}</span></p>`;
  }
  if (!MARK[it.k]) return html`<p class="lgd-it lgd-it--${it.k}">${wrap(rich(it.text, info))}</p>`;
  const two = pair && !imp && it.k === "dash" ? pairHtml(it.text, info) : null;
  return html`<p class="lgd-it lgd-it--${it.k} lgd-hang"><span class="lgd-mk">${MARK[it.k](it)} </span>${two
    || html`<span class="lgd-tx">${wrap(rich(it.text, info))}</span>`}</p>`;
};

/** 표 이름(화면낭독기) — '제4조 제2항 표: 구분 · 처리 항목 · 법적 근거' */
const captionOf = (no, n, head) => {
  const k = CIRC.indexOf(n);
  return `제${no}조${k >= 0 ? ` 제${k + 1}항` : ""} 표: ${head.join(" · ")}`;
};
const colWidth = (c) => (typeof c === "number" ? `${c}%` : String(c));

/** 세 칸 표 — t = { head, rows, notes?, cols? } · 행마다 첫 칸은 행 머리 · 칸마다 data-th(휴대폰 카드 모양의 칸 이름 — CSS 가 그린다).
 *  cell(c, r, i) 를 주면 칸 안을 그 함수로 그린다(제19조 전화 · 누리집 링크). */
function tableHtml(t, info, { no, n, cell } = {}) {
  const head = t.head || [];
  const notes = t.notes || {};
  const span = head.length || 3;
  const body = (c, r, i) => (cell ? cell(c, r, i) : rich(c, info));
  return html`
  <table class="lgd-tbl">
    <caption class="sr-only">${captionOf(no, n, head)}</caption>
    ${Array.isArray(t.cols) && t.cols.length
      ? html`<colgroup>${t.cols.map((c) => html`<col style="${`width:${colWidth(c)}`}">`)}</colgroup>`
      : html`<colgroup><col class="lgd-tbl__c1"><col class="lgd-tbl__c2"><col class="lgd-tbl__c3"></colgroup>`}
    <thead><tr>${head.map((h) => html`<th scope="col">${h}</th>`)}</tr></thead>
    <tbody>${(t.rows || []).map((r, ri) => html`
      <tr>${r.map((c, i) => {
        /* 빈 칸(' / ' 가 없는 줄 — 예전 제7조 ③ 의 한 줄처럼 둘째 칸을 비운 행)은 칸 이름을 달지 않는다 — 휴대폰 카드에서 이름만 홀로 서지 않게 */
        const th = c !== "" && head[i] ? html` data-th="${head[i]}"` : "";
        return i === 0
          ? html`<th scope="row"${th}>${body(c, r, i)}</th>`
          : html`<td${th}>${body(c, r, i)}</td>`;
      })}</tr>
      ${[].concat(notes[ri] || notes[String(ri)] || []).map((x) => html`
      <tr class="lgd-tbl__sub"><td colspan="${span}">· ${rich(String(x).replace(/^·\s*/, ""), info)}</td></tr>`)}`)}</tbody>
  </table>`;
}

/** 연락처 상자(처리방침 제18조 ①②) — dash 줄 '키: 값' 이 모두 쌍점을 가질 때만(아니면 null — 목록 그대로) */
function kvHtml(items, info) {
  if (!items.length || items.some((it) => it.k !== "dash" || !splitColon(it.text))) return null;
  return html`<dl class="lgd-kv">${items.map((it) => {
    const [k, v] = splitColon(it.text);
    let val = rich(v, info, { tel: true });
    if (/이메일/.test(k)) {
      /* 이메일 — 채워진 글자가 이메일 꼴일 때만 mailto:(자리표시 글자에 걸지 않는다 · 늦게 채워지면 applyCompany 가 단다) */
      const shown = fillCompany(v, info);
      const ok = EMAIL.test(String(shown).trim());
      val = ok || /\[회사 정보/.test(v)
        ? html`<a class="lgd-kv__a" data-co-mail ${ok ? html`href="${`mailto:${String(shown).trim()}`}"` : ""}>${val}</a>`
        : val;
    }
    return html`<div class="lgd-kv__i"><dt class="lgd-kv__k">${k}</dt><dd class="lgd-kv__v">${val}</dd></div>`;
  })}</dl>`;
}

/** 구제 기관 표(처리방침 제19조 ①) — dash 줄 '기관: 전화, 누리집' → { head, rows } · 하나라도 꼴이 다르면 null(목록 그대로) */
const SITE_RE = /^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i;
function orgTable(items) {
  if (!items.length) return null;
  const rows = [];
  for (const it of items) {
    const kv = it.k === "dash" ? splitColon(it.text) : null;
    if (!kv) return null;
    const at = kv[1].lastIndexOf(", ");
    if (at < 0) return null;
    const tel = kv[1].slice(0, at).trim();
    const site = kv[1].slice(at + 2).trim();
    if (!tel || !SITE_RE.test(site)) return null;
    rows.push([kv[0], tel, site]);
  }
  return { head: ["기관", "전화", "누리집"], rows, cols: [42, 24, 34] };
}
/** 구제 기관 표의 칸 — 전화는 그 안의 번호(1833-6972 · '국번 없이 118')에 tel: · 누리집은 새 창 링크(사이트 정보 칸과 같은 모양) */
function orgCell(info) {
  return (c, r, i) => {
    if (i === 1) {
      if (hasPhone(c)) return telParts(c);
      const m = /^(.*?)(\d{3,4})$/.exec(c); // '국번 없이 118' — 끝의 번호에만
      return m ? [m[1], telLink(m[2])] : rich(c, info);
    }
    if (i === 2) {
      const href = /^https?:\/\//i.test(c) ? c : `https://${c}`;
      return html`<a class="lgd-site" href="${href}" target="_blank" rel="noopener" aria-label="${`${c} (새 창)`}">${c}${icon("external-link", { size: 11, cls: "site-ext" })}</a>`;
    }
    return rich(c, info);
  };
}

/** 항 하나 → { h, kv } (kv = 연락처 상자로 그렸는지 — 잇단 상자를 한 묶음으로 감싸려고) */
const paraHtml = (p, info, ctx) => {
  const imp = !!p.imp;
  const wrap = (body) => (imp ? html`<strong>${body}</strong>` : body);
  const text = rich(p.text, info);
  const items = p.items || [];
  const kv = listed(KV_PARAS, ctx, p) && !p.table ? kvHtml(items, info) : null;
  const org = !kv && !p.table && listed(ORG_PARAS, ctx, p) ? orgTable(items) : null;
  const pair = listed(PAIR_PARAS, ctx, p);
  const h = html`
    <div class="lgd-p${p.n ? " lgd-p--n" : ""}${imp ? " is-imp" : ""}${kv ? " lgd-p--kv" : ""}">
      ${imp ? html`<span class="lgd-imp">중요 ${CIRC[p.imp - 1]}</span>` : ""}
      ${p.n
        ? html`<p class="lgd-p__t lgd-hang"><span class="lgd-mk">${p.n} </span><span class="lgd-tx">${wrap(text)}</span></p>`
        : html`<p class="lgd-p__t">${wrap(text)}</p>`}
      ${kv || (org
        ? tableHtml(org, info, { no: ctx.no, n: p.n, cell: orgCell(info) })
        : items.map((it) => itemHtml(it, imp, info, { pair })))}
      ${p.table ? tableHtml(p.table, info, { no: ctx.no, n: p.n }) : ""}
      ${(p.after || []).map((it) => itemHtml(it, imp, info))}
    </div>`;
  return { h, kv: !!kv };
};

/** 한 조의 항들 — 연락처 상자 항이 잇달아 서면 한 묶음(.lgd-kvs — 나란히 · 899px 이하 위아래)으로 감싼다 */
function parasHtml(a, info, kind) {
  const ctx = { kind, no: a.no };
  const out = [];
  let group = null;
  a.paras.forEach((p) => {
    const { h, kv } = paraHtml(p, info, ctx);
    if (kv) {
      if (!group) { group = []; out.push(group); }
      group.push(h);
    } else {
      group = null;
      out.push(h);
    }
  });
  return out.map((x) => (Array.isArray(x) ? (x.length > 1 ? html`<div class="lgd-kvs">${x}</div>` : x[0]) : x));
}

/**
 * 글 전체 — 머리말(처리방침) · 장 · 조 · 부칙. 각 덩어리에 data-anchor(`{kind}-{no}` · `{kind}-pre` · `{kind}-buchik`)가 붙는다.
 * @param {"terms"|"privacy"} kind
 * @param {object} doc   TERMS_DOC · PRIVACY_POLICY_DOC 모양
 * @param {object} [o]
 * @param {object} [o.info]   사이트 정보 값(회사 정보 자리표시를 채운다)
 * @param {boolean} [o.back]  조 머리에 '목차로' 자리(읽는 화면)
 * @param {*} [o.lead]        머리말 다음(처리방침) · 첫 장 앞(약관)에 넣을 조각(읽는 화면의 '주요 개인정보 처리 표시' · '중요 내용 요약')
 */
export function docBody(kind, doc, { info = null, back = false, lead = null } = {}) {
  const parts = [];
  if (kind === "privacy" && doc.preface && doc.preface.length) {
    parts.push(html`
      <section class="lgd-pre" data-anchor="${kind}-pre" aria-label="머리말" tabindex="-1">
        ${doc.preface.map((l) => html`<p>${rich(l, info)}</p>`)}
      </section>`);
  }
  if (lead) parts.push(lead);
  doc.articles.forEach((a) => {
    if (kind === "terms") {
      const ch = (doc.chapters || []).find((c) => c.from === a.no);
      if (ch) parts.push(html`<h2 class="lgd-ch">제${ch.no}장 ${ch.title}</h2>`);
    }
    /* 머리 단계 — 약관은 장(h2) 아래 조(h3), 장이 없는 처리방침은 조가 h2 다(h1 다음이 곧 h3 이면 화면낭독기의 머리 목록이 한 단계 빈다 — 검증 2).
       '제N조' 와 '(제목)' 은 사이 없이 잇는다(D3 — CSS 가 '제N조' 만 칠한다). */
    const head = html`<span class="lgd-art__no">제${a.no}조</span><span class="lgd-art__tt">${artTitle(a)}</span>`;
    parts.push(html`
      <article class="lgd-art${a.deleted ? " is-deleted" : ""}" data-anchor="${kind}-${a.no}">
        <div class="lgd-art__hd">
          ${kind === "terms"
            ? html`<h3 class="lgd-art__h" tabindex="-1">${head}</h3>`
            : html`<h2 class="lgd-art__h" tabindex="-1">${head}</h2>`}
          ${back ? html`<span class="lgd-art__back" data-slot="back"></span>` : ""}
        </div>
        ${parasHtml(a, info, kind)}
      </article>`);
  });
  parts.push(html`
    <section class="lgd-bu" data-anchor="${kind}-buchik">
      <h2 class="lgd-bu__h" tabindex="-1">부칙</h2>
      ${(doc.buchik || []).map((l) => html`<p>${rich(l, info)}</p>`)}
    </section>`);
  return parts;
}

/** '목차로' 링크 — 읽는 화면에서 목차로 옮겨 온 조의 머리 옆에만 선다(시안 · 낱말은 참고 다섯 곳의 '목차' — 2026-11-28 D17). */
export const backLink = () => html`<a class="lgd-back" href="#" data-action="toc-back">목차로${icon("chevron-up", { size: 12 })}</a>`;

/** 시행일 · 게시일 줄 — 읽는 화면 맨 아래(시안 — 두 날짜에 뜻을 붙인다 · 2026-11-28 '시행일' 을 앞에 · 예전 '판' 표기와 그 풀이를 '게시일 …' 로).
 *  처리방침은 판을 매기지 않아 시행일만. 지난 판을 볼 때는 그 판의 게시일이다. */
export function footText(kind, ed) {
  const eff = fmtLongDate(ed.effective || ed.doc.effective);
  return kind === "terms" && ed.ver
    ? html`<b>시행일 ${eff}</b> (부칙 제1조) · <b>게시일 ${fmtLongDate(ed.ver)}</b>`
    : html`<b>시행일 ${eff}</b> (부칙)`;
}

/** 이전 판이 없을 때의 문장 — 사용자 지시 '… > 최초 약관' 을 글 이름에 맞춘다(D8 · 처리방침은 부칙 둘째 문장과 같은 말).
 *  읽는 화면은 이전 판이 없으면 '이전 … 보기' 버튼을 그리지 않고 이 한 줄만 둔다(A-7). */
export const NO_PAST = { terms: WORD.terms.noPast, privacy: WORD.privacy.noPast };
