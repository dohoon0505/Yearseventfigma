/* ============================================================
   legal.js — 이용약관 · 개인정보 처리방침을 읽는 공개 화면 (#/legal/terms · #/legal/privacy · 시안 'K-03 약관 전문 · 동의 창' 2026-11-11).

   로그인 셸 밖이고 역할 없이 열린다(router.js — requiresAuth 없음). 사이트 아래 칸(로그인·가입) · 포털 메뉴 아래 칸 · 동의 창의
   '개인정보 처리방침' 링크가 새 창으로 연다(util/site-info-ui.js · util/terms-dialog.js).
   - 위쪽: 로고 · '이용약관 | 개인정보 처리방침' 전환(주소가 따로라 링크다 — 시안은 탭 모양) · 오른쪽에 로그인한 거래처는 회사 배지 +
     '포털로 돌아가기', 로그인하지 않은 사람은 '로그인'(시안). 관리자가 포털을 보다 연 창도 거래처와 같다(배지는 셸과 같은 currentClientName).
   - 지난 판 · 시행 예정 판을 볼 때만 위쪽에 한 줄 바(회색 '이전 약관입니다 (최초 약관 · 2026년 11월 12일 ~ 11월 14일 적용)' ·
     파란 표 '시행 예정' + '시행 예정인 개정 약관입니다' — 둘 다 '현재 약관 보기' · 처리방침이면 글 이름이 바뀐다).
   - 왼쪽 '목차'는 늘 붙어 있고(sticky) 따로 굴러간다(낱말은 참고 다섯 곳의 '목차' — 2026-11-28 D17). 읽는 조를 칠하고(aria-current="location"),
     중요 내용이 있는 조에 점을 찍는다(범례 '중요 내용이 있는 조' 는 점 찍힌 조가 있는 글에서만 — 처리방침에는 없다 · A-5). 줄은 '제1조(목적)' 꼴이다(D3).
     조를 누르면 그 조로 굴리고 조 제목(h3 · tabindex=-1)에 초점을 옮기며, 제목 옆 '목차로' 가 목차의 그 줄로 돌려보낸다.
   - 본문 맨 위: 미리 알릴 변경이 있을 때만 호박색 미리 알림 카드(util/legal-doc.js legalNotice — 지금은 없다).
   - 제목 아래 문서 정보 줄(2026-11-28 C-1 — jobkorea · high1 · miraeasset 은 제목 가까이 시행일과 판 고르기를, kdca · tipa 는 인쇄 버튼을 둔다):
     '시행일 2026년 10월 31일' · (약관) '게시일 2026년 11월 30일 (현재)' + 오른쪽 '인쇄'(window.print — 인쇄 모양은 legal.css @media print) ·
     맨 끝 '이전 약관 보기'(펼침 — 판마다 게시일 · 적용 기간 · 바뀐 점 · 가장 오래된 판에 '최초 약관' 표 · 지금 보는 판은 누를 수 없다 ·
     펼친 목록이 버튼 바로 다음 Tab 정거장이 되게 버튼을 줄 맨 끝에 둔다 · 시행 예정 판이면 '(시행 예정)' 이 시행일 옆).
     이전 판이 없는 글(처리방침)은 버튼 대신 '최초 개인정보 처리방침이므로 이전의 개인정보 처리방침은 없습니다.' 한 줄(A-7 — 예전엔 빈 패널을 여는 버튼이었다).
   - 처리방침은 머리말 상자 다음에 '주요 개인정보 처리 표시' 칸(C-2 — data/privacy-policy.js PRIVACY_LABELS · 누르면 그 조로 · 운영자 확인 전 초안),
     약관은 첫 장 앞에 접을 수 있는 '중요 내용 요약'(C-3 — 동의 창 · 가입 4단계와 같은 TERMS_SUMMARY · 처음엔 펼침).
   - 맨 아래: '시행일 … (부칙 제1조) · 게시일 …'(처리방침은 시행일만 · 예전 '판' 표기를 2026-11-28 게시일로 바꿨다 — D7).
   - 좁은 화면(899px 이하)은 목차가 글 위에 쌓여, 목차 칸이 화면 밖에 있는 동안 오른쪽 아래에 떠 있는 '목차' 버튼이 선다(C-9 — 누르면 목차의 지금 조 줄로).
   본문 조각 · 판 · 알림 문장은 util/legal-doc.js 하나 — 동의 창과 같은 글이다. 휴대폰 폭은 시안에 없어 한 칸으로 쌓는다(legal.css).
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { icon } from "../icons.js";
import { getRole, setFocusSection, takeFocusSection } from "../session.js";
import { currentClientName } from "../util/client.js";
import { peekSiteInfo, loadSiteInfo } from "../data/site-info.js";
import { CS_PHONE } from "../data/contact.js";
import * as PP from "../data/privacy-policy.js"; // PRIVACY_LABELS(손으로 쓰는 칸)가 없는 판에서도 링크 오류 없이 뜨게 이름 공간으로
import {
  docBody, applyCompany, tocRows, legalEditions, legalNotice, editionBar, footText, backLink, NO_PAST,
  fmtLongDate, fmtRange, postedLabel, legalWord, summaryItems,
} from "../util/legal-doc.js";

const META = {
  terms: {
    title: "이용약관",
    hash: "#/legal/terms",
    intro: "이 약관은 올해의경조사 서비스를 이용하는 기업·단체 거래처에 적용됩니다. 중요한 내용은 굵은 글씨와 '중요 ①~⑦' 표시로 구분하였습니다.",
  },
  privacy: {
    title: "개인정보 처리방침",
    hash: "#/legal/privacy",
    intro: "회사의 개인정보 처리 목적, 처리하는 개인정보의 항목, 보유 기간 및 안전성 확보조치 등을 안내합니다.",
  },
};
const SPY_LINE = 96; // 굴림 칸 위에서 이만큼 안으로 들어온 마지막 덩어리가 '읽는 조'
const JUMP_GAP = 32; // 목차로 옮긴 조 상자가 서는 자리 — 굴림 칸 위에서 32px(시안 '중간' 프레임 넷이 모두 이 자리 · 검증 1)
/** '주요 개인정보 처리 표시' 제목 · 아래 줄 — 데이터(PRIVACY_LABELS_TITLE · PRIVACY_LABELS_NOTE)가 없을 때의 글(운영자 확인 전 초안 · D26) */
const LABELS_TITLE = "주요 개인정보 처리 표시(라벨링)";
const LABELS_NOTE ="※ 위의 표시는 개인정보 처리에 관한 주요 내용을 요약한 것이며, 자세한 내용은 아래 개인정보 처리방침 본문을 확인하시기 바랍니다.";

/** 머리의 문서 전환 링크 · 미리 알림의 다른 글 링크를 키보드로 눌러 다른 글을 열었을 때 — 새로 그린 화면에서 초점을 돌려줄 자리
 *  ("switch" | "title"). 라우터가 이 모듈을 다시 마운트해 누른 링크가 사라지며 초점이 body 로 빠졌다(검증 2). 모듈 변수라 다시
 *  마운트해도 남고, mount 가 꺼내면 지운다. */
let pendingFocus = null;

export function mount(root, { nav }) {
  const kind = location.hash === "#/legal/privacy" ? "privacy" : "terms";
  const M = META[kind];
  const W = legalWord(kind);
  const prevTitle = document.title;
  document.title = `${M.title} | 올해의경조사`;
  const role = getRole();
  let info = peekSiteInfo();
  const state = { view: "current", pastVer: null, prevOpen: false, sumOpen: true, active: null };

  setHTML(root, html`
    <div class="lg" data-kind="${kind}">
      <header class="lg-hd">
        <img class="lg-hd__logo" src="./assets/logo.png" alt="올해의경조사" />
        <span class="lg-hd__sep" aria-hidden="true"></span>
        <nav class="lg-switch" aria-label="문서">
          <a class="lg-switch__a" href="${META.terms.hash}" aria-current="${kind === "terms" ? "page" : "false"}">이용약관</a>
          <a class="lg-switch__a" href="${META.privacy.hash}" aria-current="${kind === "privacy" ? "page" : "false"}">개인정보 처리방침</a>
        </nav>
        <div class="lg-hd__r">
          ${role
            ? html`
              <div class="badge badge--company"><img src="./assets/company.png" alt="" /><span>${currentClientName() || "거래처 미지정"}</span></div>
              <a class="lg-btn lg-btn--dark" href="#/app">${icon("arrow-left", { size: 14 })}포털로 돌아가기</a>`
            : html`<a class="lg-btn lg-btn--line" href="#/login">로그인</a>`}
        </div>
      </header>
      <div class="lg-barslot" data-slot="bar" role="status" hidden></div>
      <div class="lg-scroll" data-scroll>
        <div class="lg-grid">
          <nav class="lg-toc" aria-label="목차">
            <div class="lg-toc__hd">
              <b class="lg-toc__t">목차</b>
              <div data-slot="leg"></div>
            </div>
            <div class="lg-toc__list" data-slot="toc"></div>
          </nav>
          <main class="lg-doc" data-slot="doc"></main>
        </div>
      </div>
      <button type="button" class="lg-tocfab" data-action="tocfab" hidden>${icon("chevron-up", { size: 16 })}목차</button>
    </div>`);

  const page = qs(root, ".lg");
  const barSlot = qs(root, "[data-slot='bar']");
  const legSlot = qs(root, "[data-slot='leg']");
  const tocSlot = qs(root, "[data-slot='toc']");
  const docSlot = qs(root, "[data-slot='doc']");
  const scroller = qs(root, "[data-scroll]");
  const toc = qs(root, ".lg-toc");
  const fab = qs(root, "[data-action='tocfab']");

  /** 지금 보는 판 — { view, ver, doc, effective, from?, to?, note?, oldest? } */
  function edition() {
    const E = legalEditions(kind);
    if (state.view === "next" && E.next) return { view: "next", ver: E.next.ver, doc: E.next.doc, effective: E.next.effective };
    if (state.view === "past") {
      const past = E.past || [];
      const i = past.findIndex((x) => x.ver === state.pastVer);
      if (i >= 0) {
        const p = past[i];
        return { view: "past", ver: p.ver, doc: p.doc, from: p.from, to: p.to, effective: p.doc.effective, note: p.note || "", oldest: i === past.length - 1 };
      }
    }
    return { view: "current", ver: E.current.ver, doc: E.current.doc, effective: E.current.doc.effective, note: E.current.note || "" };
  }

  const hashOf = (k) => META[k].hash;
  const noticeHtml = (n) => html`
    <section class="lg-note" aria-label="${n.title}">
      <p class="lg-note__eb">미리 알림 · ${n.when}</p>
      <p class="lg-note__t">${n.title}</p>
      <ul class="lg-note__list">${n.items.map((x) => html`<li>${x}</li>`)}</ul>
      <p class="lg-note__consent">${n.consent}</p>
      <div class="lg-note__links">${n.links.map((l) => html`
        <a class="lg-note__a" href="${hashOf(l.kind)}" data-note-to="${l.to}" data-note-kind="${l.kind}" aria-current="${l.cur ? "page" : "false"}">${l.label}</a>`)}</div>
    </section>`;

  /* ── 제목 아래 문서 정보 줄 · 이전 판 목록(C-1 · C-10) ───────── */
  /** 판 목록 — 맨 위가 지금 판('(현재)'), 그 아래 지난 판(최근 판이 앞 · 가장 오래된 판에 '최초 약관' 표). 지금 보는 판은 누를 수 없다. */
  const editionRows = (ed) => {
    const E = legalEditions(kind);
    const past = E.past || [];
    const cur = E.current;
    const rows = [
      { current: true, ver: cur.ver, note: cur.note || "", effective: cur.doc.effective },
      ...past.map((p, i) => ({ ver: p.ver, from: p.from, to: p.to, note: p.note || "", oldest: i === past.length - 1 })),
    ];
    return rows.map((r) => {
      const viewing = r.current ? ed.view === "current" : ed.view === "past" && ed.ver === r.ver;
      const day = r.ver ? postedLabel(r.ver) : `${fmtLongDate(r.effective)} 시행`;
      const range = r.current ? (r.ver ? `${fmtLongDate(r.ver)}부터 적용` : "") : `${fmtRange(r.from, r.to)} 적용`;
      const inner = html`
        <b>${day}${r.current ? " (현재)" : ""}${r.oldest ? html` <span class="lg-foot__tag">${W.first}</span>` : ""}</b>
        ${range ? html`<span class="lg-foot__range">${range}</span>` : ""}
        ${r.note ? html`<span class="lg-foot__note">${r.note}</span>` : ""}`;
      const cls = `lg-foot__ver${r.current ? " is-cur" : ""}`;
      /* 지금 보는 판은 누를 수 없는 줄(a 가 아니다) · 그 밖의 줄은 그 판을 여는 링크(지난 판을 보는 중이면 '(현재)' 줄도 링크 — '현재 약관 보기') */
      if (viewing) return html`<div class="${cls}" aria-current="true">${inner}<span class="sr-only"> · 현재 보고 있는 문서</span></div>`;
      return r.current
        ? html`<a class="${cls}" href="${M.hash}" data-action="now">${inner}<span class="lg-foot__go">${W.now}${icon("chevron-right", { size: 12 })}</span></a>`
        : html`<a class="${cls}" href="${M.hash}" data-ver="${r.ver}">${inner}<span class="lg-foot__go">${W.go}${icon("chevron-right", { size: 12 })}</span></a>`;
    });
  };

  /* 문서 정보 줄(.lg-meta — 왼쪽 날짜 둘 · 오른쪽 '인쇄' 와 '이전 약관 보기') + 그 바로 아래 펼치는 이전 판 목록(.lg-meta__panel).
     펼침 버튼은 줄의 맨 끝이다 — 펼친 목록이 정보 줄 다음 형제라, 버튼 뒤에 '인쇄' 가 있으면 펼친 뒤 Tab 이 목록이 아니라 '인쇄' 로 먼저 갔다(2026-11-28 검토).
     '(현재)' 는 게시일 옆, 시행 예정 판의 '(시행 예정)' 은 시행일 옆이다(시행이 예정인 것은 시행일이다). */
  const metaHtml = (ed) => {
    const hasPast = (legalEditions(kind).past || []).length > 0;
    const posted = kind === "terms" && ed.ver ? fmtLongDate(ed.ver) : "";
    const curTag = ed.view === "current" ? "(현재)" : "";
    const nextTag = ed.view === "next" ? "(시행 예정)" : "";
    const printBtn = html`<button type="button" class="lg-meta__btn" data-action="print">${icon("printer", { size: 14 })}인쇄</button>`;
    return html`
      <div class="lg-meta">
        <p class="lg-meta__info">
          <span class="lg-meta__it">${icon("calendar-days", { size: 14 })}시행일 <b>${fmtLongDate(ed.effective)}</b>${nextTag ? html`<span class="lg-meta__cur">${nextTag}</span>` : ""}</span>
          ${posted ? html`<span class="lg-meta__it">${icon("clock", { size: 14 })}게시일 <b>${posted}</b>${curTag ? html`<span class="lg-meta__cur">${curTag}</span>` : ""}</span>` : ""}
        </p>
        <div class="lg-meta__acts">
          ${hasPast
            ? html`${printBtn}<button type="button" class="lg-foot__prev" aria-expanded="${state.prevOpen ? "true" : "false"}" aria-controls="lg-prev" data-action="prev">${W.prev}<span class="lg-foot__chev" data-slot="chev">${icon(state.prevOpen ? "chevron-up" : "chevron-down", { size: 12 })}</span></button>`
            : html`<p class="lg-meta__none">${NO_PAST[kind]}</p>${printBtn}`}
        </div>
      </div>
      ${hasPast ? html`
        <div class="lg-meta__panel" id="lg-prev" ${state.prevOpen ? "" : "hidden"}>
          <div class="lg-foot__list">${editionRows(ed)}</div>
        </div>` : ""}`;
  };

  /** 맨 아래 — 시행일 · 게시일 글줄만(이전 판 목록은 제목 아래로 옮겼다 · G2) */
  const footHtml = (ed) => html`
    <div class="lg-foot">
      <div class="lg-foot__row"><p class="lg-foot__txt">${footText(kind, ed)}</p></div>
    </div>`;

  /* ── 처리방침 '주요 개인정보 처리 표시'(C-2) · 약관 '중요 내용 요약'(C-3) ── */
  const labelText = (t) => String(t || "").replace(/\{CS_PHONE\}/g, CS_PHONE); // 고객센터 번호는 화면이 contact.js 로 채운다(D31)
  const labelsHtml = () => {
    const L = Array.isArray(PP.PRIVACY_LABELS) ? PP.PRIVACY_LABELS : [];
    if (!L.length) return null;
    return html`
      <section class="lg-label" aria-labelledby="lg-label-t">
        <h2 class="lg-label__t" id="lg-label-t">${PP.PRIVACY_LABELS_TITLE || LABELS_TITLE}</h2>
        <ul class="lg-label__grid">${L.map((x) => html`
          <li>
            <a class="lg-label__card" href="${M.hash}" data-art="${x.art}">
              <span class="lg-label__ic" aria-hidden="true">${icon(x.icon || "file-text", { size: 18 })}</span>
              <span class="lg-label__b"><b class="lg-label__k">${x.label}</b><span class="lg-label__v">${labelText(x.text)}</span></span>
              <span class="sr-only"> (제${x.art}조 본문으로 이동)</span>
            </a>
          </li>`)}</ul>
        ${labelNote(labelText(PP.PRIVACY_LABELS_NOTE || LABELS_NOTE))}
      </section>`;
  };
  /* 아래 줄이 '※ ' 로 시작하면 본문 '※' 줄(legal-doc.js .lgd-it--note)과 같은 두 칸 격자로 — 꺾여도 둘째 줄이 '※' 아래가 아니라
     글 첫 자리에 선다(2026-11-30 운영자 답 3 · 기존 부품 .lgd-hang · .lgd-mk · .lgd-tx · 모양은 legal.css .lg-label__note) */
  const labelNote = (t) => (t.startsWith("※ ") && t.slice(2).trim()
    ? html`<p class="lg-label__note lgd-hang" role="note"><span class="lgd-mk">※ </span><span class="lgd-tx">${t.slice(2)}</span></p>`
    : html`<p class="lg-label__note" role="note">${t}</p>`);
  /* 머리는 그 버튼 자체(aria-expanded) — 머리 단계는 role=heading 으로 준다(h2 를 쓰면 UA 글꼴 크기 · 굵기가 버튼 안 글자로 흘러든다) */
  const summaryHtml = (ed) => html`
    <section class="lg-sum" aria-labelledby="lg-sum-t" data-open="${state.sumOpen ? "true" : "false"}">
      <div role="heading" aria-level="2">
        <button type="button" class="lg-sum__hd" id="lg-sum-t" aria-expanded="${state.sumOpen ? "true" : "false"}" aria-controls="lg-sum-body" data-action="sum"><span class="lg-sum__t">중요 내용 요약</span><span class="lg-sum__sub">이용약관 ${postedLabel(ed.ver)}</span><span class="lg-sum__chev" data-slot="sumchev">${icon(state.sumOpen ? "chevron-up" : "chevron-down", { size: 14 })}</span></button>
      </div>
      <div class="lg-sum__body" id="lg-sum-body" ${state.sumOpen ? "" : "hidden"}>
        <p class="tdlg-note" role="note"><b>이 요약은 약관 본문이 아닙니다.</b> 정확한 내용은 괄호 안에 표시한 조항의 본문을 확인하시기 바랍니다.</p>
        <ol class="tdlg-sum__list">${summaryItems((s) => `${s.ref} 본문으로 이동`)}</ol>
      </div>
    </section>`;

  function renderBar() {
    const b = editionBar(kind, edition());
    barSlot.hidden = !b;
    page.classList.toggle("has-bar", !!b);
    setHTML(barSlot, b
      ? html`
        <div class="lg-bar lg-bar--${b.kind}">
          ${b.kind === "upcoming" ? html`<span class="lg-bar__tag">시행 예정</span>` : ""}<b>${b.title}</b>
          <span class="lg-bar__sub">(${b.sub})</span>
          <a class="lg-bar__now" href="${M.hash}" data-action="now">${b.now}</a>
        </div>`
      : html``);
  }
  function renderToc() {
    const rows = tocRows(kind, edition().doc);
    /* 범례는 점 찍힌 조가 있는 글에서만(처리방침에는 중요 표시가 없다 — A-5 · 지난 판을 볼 때도 같은 판정) */
    setHTML(legSlot, rows.some((r) => r.imp)
      ? html`<span class="lg-toc__leg"><span class="lg-toc__dot" aria-hidden="true"></span>중요 내용이 있는 조</span>`
      : html``);
    setHTML(tocSlot, rows.map((r) => (r.chapter
      ? html`<p class="lg-toc__ch">${r.label}</p>`
      : html`<a class="lg-toc__a${r.imp ? " is-imp" : ""}${r.deleted ? " is-del" : ""}" href="${M.hash}" data-toc="${r.key}" aria-current="false">${r.label}${r.imp ? html`<span class="sr-only"> · 중요 내용 있음</span>` : ""}</a>`)));
    state.active = null;
  }
  function renderDoc() {
    const ed = edition();
    const notice = ed.view === "current" ? legalNotice(kind) : null;
    const lead = ed.view === "current" ? (kind === "privacy" ? labelsHtml() : summaryHtml(ed)) : null;
    setHTML(docSlot, html`
      ${notice ? noticeHtml(notice) : ""}
      <h1 class="lg-doc__t" tabindex="-1">${M.title}</h1>
      <p class="lg-doc__intro">${M.intro}</p>
      ${metaHtml(ed)}
      <div class="lgd">${docBody(kind, ed.doc, { info, back: true, lead })}</div>
      ${footHtml(ed)}`);
  }

  /* ── 회사 정보 자리표시 — 늦게 오면 그 글자만(util/legal-doc.js applyCompany) ── */
  const fillLate = () => { if (info) applyCompany(docSlot, info); };

  /* ── 읽는 조 따라가기 ───────────────────────────────────── */
  const relTop = (el) => el.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  /* 칠한 줄이 목차 칸 밖이면 그 줄이 보이게 굴린다 — 약관은 그 장 머리 줄을, 처리방침은 네 줄 위를 맨 위에(시안) */
  function keepVisible(a) {
    const L = tocSlot;
    const lt = L.getBoundingClientRect().top;
    const r = a.getBoundingClientRect();
    if (r.top >= lt && r.bottom <= lt + L.clientHeight) return;
    let anchor = a;
    if (kind === "terms") {
      let p = a.previousElementSibling;
      while (p && !p.classList.contains("lg-toc__ch")) p = p.previousElementSibling;
      if (p) anchor = p;
    } else {
      for (let i = 0; i < 4 && anchor.previousElementSibling; i++) anchor = anchor.previousElementSibling;
    }
    /* 맨 위에 둘 줄 위로 목록 안쪽 여백(6px)과 그 줄의 바깥 여백만큼 띄운다 — 첫 줄이면 0(시안은 그 줄부터 그린다) */
    const lead = parseFloat(getComputedStyle(L).paddingTop) + parseFloat(getComputedStyle(anchor).marginTop);
    let to = L.scrollTop + (anchor.getBoundingClientRect().top - lt) - lead;
    const bottom = L.scrollTop + (r.bottom - lt);
    if (bottom - to > L.clientHeight - 8) to = bottom - L.clientHeight + 8;
    L.scrollTop = Math.max(0, to);
  }
  function setActive(key, keep = true) {
    if (state.active === key) return;
    state.active = key;
    let cur = null;
    qsa(tocSlot, "[data-toc]").forEach((a) => {
      const on = a.dataset.toc === key;
      a.classList.toggle("is-cur", on);
      a.setAttribute("aria-current", on ? "location" : "false");
      if (on) cur = a;
    });
    if (cur && keep) keepVisible(cur);
  }
  function spy(keep = true) {
    let key = null;
    for (const b of qsa(docSlot, "[data-anchor]")) {
      if (relTop(b) <= SPY_LINE) key = b.dataset.anchor.slice(kind.length + 1);
      else break;
    }
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) key = "buchik";
    setActive(key || "1", keep);
  }
  let raf = 0;
  let quietSpy = false; // 우리가 바깥 칸을 굴린 한 번은 목차 칸을 다시 굴리지 않는다('목차로' — 아래)
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; spy(!quietSpy); quietSpy = false; }); };
  scroller.addEventListener("scroll", onScroll, { passive: true });

  /* ── 목차로 옮기기 ─────────────────────────────────────── */
  function jumpTo(key) {
    const el = qs(docSlot, `[data-anchor="${kind}-${key}"]`);
    if (!el) return;
    scroller.scrollTop = Math.max(0, scroller.scrollTop + relTop(el) - JUMP_GAP);
    qsa(docSlot, "[data-slot='back']").forEach((s) => setHTML(s, html``));
    const slot = qs(el, "[data-slot='back']");
    if (slot) setHTML(slot, backLink());
    const h = qs(el, ".lgd-art__h, .lgd-bu__h") || el;
    h.focus({ preventScroll: true });
    setActive(key);
  }
  /* 목차의 그 줄로 돌아간다 — 조 머리의 '목차로' · 좁은 화면의 떠 있는 '목차' 버튼이 같은 길이다 */
  function goToc(key) {
    const a = (key && qs(tocSlot, `[data-toc="${key}"]`)) || qs(tocSlot, "[data-toc]");
    if (!a) return;
    keepVisible(a);
    /* 좁은 화면은 목차가 붙어 있지 않고 글 위에 쌓인다 — 그 줄이 굴림 칸 밖이면 바깥 칸도 굴린다(넓은 화면은 늘 보여 그대로 · 검증 2) */
    /* 그 굴림이 부른 '읽는 조 따라가기' 는 목차 칸을 1조로 되돌려 방금 보인 줄을 다시 감췄다 — 그 한 번은 칠하기만 한다. */
    const sr = scroller.getBoundingClientRect();
    const ar = a.getBoundingClientRect();
    if (ar.top < sr.top || ar.bottom > sr.bottom) {
      const to = Math.max(0, scroller.scrollTop + ar.top - sr.top - 16);
      if (Math.round(to) !== Math.round(scroller.scrollTop)) { quietSpy = true; scroller.scrollTop = to; }
    }
    a.focus({ preventScroll: true });
  }
  /* 누른 채 둔 Enter — '목차로' · '목차' 버튼을 Enter 로 누르면 초점이 목차 줄(링크)로 옮겨 가, 자동 반복이 그 링크를 눌러 곧바로 조로
     되돌아갔다(그 조의 '목차로' 로 다시 … 되풀이). 그렇게 옮겨 준 뒤의 반복은 그 키를 떼거나 새로 누를 때까지 버린다(주문 상세 focusHeld 와 같은 생각). */
  let heldEnter = false;
  const onHeld = (e) => {
    if (e.key !== "Enter") return;
    if (e.type === "keyup" || !e.repeat) { heldEnter = false; return; }
    if (heldEnter) e.preventDefault();
  };
  document.addEventListener("keydown", onHeld, true);
  document.addEventListener("keyup", onHeld, true);

  const plainClick = (e) => !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
  const offToc = on(tocSlot, "click", "[data-toc]", (e, t) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    jumpTo(t.dataset.toc);
  });
  const offBack = on(docSlot, "click", "[data-action='toc-back']", (e, t) => {
    e.preventDefault();
    const art = t.closest("[data-anchor]");
    goToc(art ? art.dataset.anchor.slice(kind.length + 1) : state.active);
    if (e.detail === 0) heldEnter = true;
  });
  const onFab = (e) => {
    goToc(state.active);
    if (e.detail === 0) heldEnter = true;
  };
  fab.addEventListener("click", onFab);
  /* 떠 있는 '목차' 버튼 — 목차 칸이 화면에 보이는 동안은 감춘다(넓은 화면은 목차가 늘 붙어 있어 늘 감춰진다 · 좁은 화면 모양은 legal.css) */
  let io = null;
  if (typeof IntersectionObserver === "function") {
    io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1];
      fab.hidden = !!(e && e.isIntersecting);
    }, { root: scroller, threshold: 0 });
    io.observe(toc);
  }

  /* 처리방침 '주요 개인정보 처리 표시' 칸 · 약관 '중요 내용 요약' 의 '(제28조 제4항)' — 목차와 같은 길(그 조로 굴리고 조 제목에 초점) */
  const offLabel = on(docSlot, "click", "[data-art]", (e, t) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    jumpTo(String(t.dataset.art));
  });
  const offRef = on(docSlot, "click", "[data-goto-art]", (e, t) => { jumpTo(String(t.dataset.gotoArt)); });
  const offPrint = on(docSlot, "click", "[data-action='print']", () => { window.print(); });

  /* ── 판 바꾸기 · 이전 판 · 미리 알림 ───────────────────── */
  function setView(view, ver = null) {
    state.view = view;
    state.pastVer = ver;
    state.prevOpen = false;
    state.sumOpen = true;
    renderBar();
    renderToc();
    renderDoc();
    scroller.scrollTop = 0;
    tocSlot.scrollTop = 0;
    spy();
    const h = qs(docSlot, ".lg-doc__t");
    if (h) h.focus({ preventScroll: true });
  }
  /* 누른 채 둔 Enter 의 자동 반복은 버린다 — 반복마다 펼침·접힘이 뒤집혔다(검증 2 · 떼었다 누르면 그대로 · 요약 접기도 같다) */
  const offPrevKey = on(docSlot, "keydown", "[data-action='prev'], [data-action='sum']", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  const offPrev = on(docSlot, "click", "[data-action='prev']", (e, t) => {
    state.prevOpen = !state.prevOpen;
    t.setAttribute("aria-expanded", state.prevOpen ? "true" : "false");
    setHTML(qs(t, "[data-slot='chev']"), icon(state.prevOpen ? "chevron-up" : "chevron-down", { size: 12 }));
    const panel = qs(docSlot, "#lg-prev");
    if (panel) panel.hidden = !state.prevOpen;
    /* 펼친 목록이 화면 밖이면 보이게(제목 아래 줄이라 보통은 그 자리에 보인다) */
    if (state.prevOpen && panel) {
      const pr = panel.getBoundingClientRect();
      const sr = scroller.getBoundingClientRect();
      if (pr.bottom > sr.bottom) scroller.scrollTop += pr.bottom - sr.bottom + 16;
    }
  });
  const offSum = on(docSlot, "click", "[data-action='sum']", (e, t) => {
    state.sumOpen = !state.sumOpen;
    t.setAttribute("aria-expanded", state.sumOpen ? "true" : "false");
    setHTML(qs(t, "[data-slot='sumchev']"), icon(state.sumOpen ? "chevron-up" : "chevron-down", { size: 14 }));
    const body = qs(docSlot, "#lg-sum-body");
    if (body) body.hidden = !state.sumOpen;
    const box = t.closest(".lg-sum");
    if (box) box.dataset.open = state.sumOpen ? "true" : "false";
  });
  const offVer = on(docSlot, "click", "[data-ver]", (e, t) => { if (!plainClick(e)) return; e.preventDefault(); setView("past", t.dataset.ver); });
  const offNow = on(barSlot, "click", "[data-action='now']", (e) => { if (!plainClick(e)) return; e.preventDefault(); setView("current"); });
  const offNowList = on(docSlot, "click", "[data-action='now']", (e) => { if (!plainClick(e)) return; e.preventDefault(); setView("current"); });
  const offNote = on(docSlot, "click", "[data-note-to]", (e, t) => {
    if (!plainClick(e)) return;
    e.preventDefault();
    const to = t.dataset.noteTo;
    const k = t.dataset.noteKind;
    if (k !== kind) {
      /* 다른 글의 바뀐 판 — 그 주소로 옮기며 '바뀐 판을 열어라' 를 한 번 넘긴다(라우터가 쿼리를 모른다) */
      if (to === "next") setFocusSection("legal", "next");
      if (e.detail === 0) pendingFocus = "title"; // 키보드로 눌렀으면 새 화면의 제목에 초점(같은 글 안에서 판을 바꿀 때와 같다)
      nav(hashOf(k));
      return;
    }
    if (to === "next") setView("next");
    else setView("current");
  });

  /* 머리의 문서 전환 — 지금 글이 아닌 링크를 그냥 누르면(새 창·새 탭으로 여는 누름은 빼고) 다음 화면이 그 링크로 초점을 돌려준다 */
  const offSwitch = on(page, "click", ".lg-switch__a", (e, t) => {
    /* 키보드로 누른 때만(e.detail 0 — Enter) — 마우스로 누른 뒤 스크립트가 초점을 주면 크롬이 링을 그려 누른 적 없는 테두리가 섰다 */
    if (plainClick(e) && e.detail === 0 && t.getAttribute("aria-current") !== "page") pendingFocus = "switch";
  });

  /* 키보드로 굴리기 — 글은 안쪽 칸(.lg-scroll)이 굴러가서 초점이 body(막 연 창)나 머리(문서 전환 링크 · 로그인)에 있으면
     PageDown · Space · ↑↓ · Home · End 가 아무것도 굴리지 않았다(검증 2). 그때만 그 키를 글 칸에 넘긴다 — 초점을 옮기지 않아
     Tab 순서(머리 → 목차 → 본문)는 그대로다. 목차·본문 안에 초점이 있으면 브라우저 기본 그대로(목차 줄이면 목차 칸이 굴러간다). */
  const STEP = 40;
  const onKey = (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const a = document.activeElement;
    const outside = !a || a === document.body || a === document.documentElement || qs(page, ".lg-hd").contains(a) || barSlot.contains(a);
    if (!outside || document.querySelector(".modal-overlay")) return;
    const page1 = Math.max(STEP, scroller.clientHeight - STEP);
    const by = { PageDown: page1, PageUp: -page1, ArrowDown: STEP, ArrowUp: -STEP, " ": e.shiftKey ? -page1 : page1 }[e.key];
    if (e.key === "Home" || e.key === "End") scroller.scrollTop = e.key === "Home" ? 0 : scroller.scrollHeight;
    else if (by) scroller.scrollBy({ top: by });
    else return;
    e.preventDefault();
  };
  document.addEventListener("keydown", onKey);

  /* 다른 글에서 넘겨받은 '바뀐 판 보기' */
  const ask = takeFocusSection("legal");
  if (ask === "next" && legalEditions(kind).next) state.view = "next";

  renderBar();
  renderToc();
  renderDoc();
  spy();

  /* 문서 전환 링크로 왔으면 새 화면의 지금 글 링크에(다음 Tab · Shift+Tab 이 같은 자리에서 이어진다), 미리 알림의 다른 글
     링크로 왔으면 제목에 초점을 둔다 */
  const want = pendingFocus;
  pendingFocus = null;
  const back = want === "switch" ? qs(page, ".lg-switch__a[aria-current='page']") : want === "title" ? qs(docSlot, ".lg-doc__t") : null;
  if (back) back.focus({ preventScroll: true });

  /* 회사 정보 자리표시 — 사이트 정보 칸과 같은 출처. 아직 못 읽었으면 읽은 뒤 **그 글자만** 바꾼다(본문을 다시 그리면 초점이
     body 로 빠지고 '목차로' 도 사라졌다 — 검증 2 · 굴린 자리·초점·펼친 '이전 약관 보기' 그대로). */
  let alive = true;
  if (!info) {
    loadSiteInfo().then((v) => {
      if (!alive) return;
      info = v;
      fillLate();
    }, () => {});
  }

  return () => {
    alive = false;
    scroller.removeEventListener("scroll", onScroll);
    cancelAnimationFrame(raf);
    if (io) io.disconnect();
    fab.removeEventListener("click", onFab);
    offToc(); offBack(); offLabel(); offRef(); offPrint(); offPrevKey(); offPrev(); offSum(); offVer(); offNow(); offNowList(); offNote(); offSwitch();
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("keydown", onHeld, true);
    document.removeEventListener("keyup", onHeld, true);
    document.title = prevTitle;
  };
}
