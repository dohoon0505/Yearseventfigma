/* ============================================================
   partner-site-preview.js — 전용 주문 사이트 관리의 **미리보기**(시안 X06-pv-home · pv-list · pv-who · pv-closed · 브리프 2.6).
   관리 화면이 그리는 그림이다(실제 사이트는 다른 저장소 — 범위 밖). **저장 전 작업본**(ctx.draft())을 그린다.

   약속(뼈대 js/pages/admin-partner-site.js 가 부르는 것 — 이름 · 인자 · 돌려주는 값을 바꾸지 말 것):
     PREVIEW_TABS                       [{ key, label }] — 탭 넷(home 홈 · list 상품 목록 · who 신청인 정보 · closed 닫힘 안내)
                                        (시안의 다섯째 탭 '리본 문구' 는 내용을 그린 장이 없어 두지 않는다 — 브리프 2.6)
     mountPreview(el, ctx) → { update(), setTab(key), destroy() }
       el      미리보기 칸(<aside class="pst-pv"> — 창 폭 1600px 이상에서만 CSS 가 보인다 · 또는 미리보기 창의 칸)
       update()   작업본이 바뀐 뒤(뼈대가 한 프레임으로 묶어 부른다) — 탭 버튼 · 굴림 칸은 그대로 두고 틀 안 글만 바꾼다
                  (칸이 숨어 있으면(1600px 아래) 그리지 않고 표만 해 두었다가 보이게 될 때 그린다)
       setTab(key) 구역을 옮길 때 뼈대가 부른다 — 사람이 탭을 직접 고르면 다음 구역 이동까지 그 탭을 지킨다
       destroy()  화면을 걷을 때
     openPreviewDialog(ctx) → 창 핸들   창 폭 1600px 아래에서 구역 머리 '미리보기 열기' 가 부른다(공용 openDialog —
                                         연 순간의 작업본 · 탭 넷 · 처음 탭 = 지금 구역의 짝)

   그리는 규칙:
     - 틀 안은 조작 없는 글(span · div)이다 — 미리보기 안에서 화면 사이 이동은 위 탭으로만.
     - 값이 빈 줄은 뺀다. 섹션 · 상품 줄은 보이는 것만(siteItemShown — 감춘 섹션 · 감춘 줄 · 카탈로그에 없는 상품은 빠진다) ·
       상품이 하나도 보이지 않는 섹션도 뺀다. 홈 질문은 '홈에 보이기' 가 켜진 것만. 분류에는 감추기가 없다(브리프 2.5) — 이름이 있는 분류는 모두 홈 칸에 선다.
     - 그림: 홈 분류 칸 = 그 분류의 '홈 사진'(없으면 회색 자리) · 상품 목록 맨 위 = 그 분류의 배너(있을 때만) · 상품 카드의 사진 자리는 늘 회색(카탈로그에 상품 사진이 없다).
     - 가격: 회사 선택지 가운데 첫 회사에 이어진 활성 계정의 적용 단가(sitePriceInfo — 진열 구역의 '지금 보이는 가격' 과 같은 계정).
       이어진 활성 계정이 없으면 가격 줄을 뺀다.
     - '상품 목록' 탭의 분류 = 진열 구역이 고른 분류(ctx.local("display").categoryId — 진열 구역이 그 키에 분류 id 를 둔다).
       없거나 지운 분류면 첫 분류.
     - 틀 안이 넘치면 틀 안쪽(굴림 칸)만 세로로 굴린다 — 넘칠 때만 Tab 정거장(tabindex=0 · 화살표 · PageUp/Down 은 브라우저 기본 스크롤).
     - 사람이 입력한 글은 html`` 보간으로만(이스케이프).
   CSS 는 css/pages/admin-partner-site.css 끝 '미리보기' 자리(.pst-pv* — 미리보기 칸은 화면 안이라 .page-partner 스코프,
   창은 body 에 붙어 .modal-panel--psite 스코프).
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { openDialog } from "./dialog.js";
import { sitePriceInfo, siteItemShown, siteCatalogName } from "../data/partner-sites.js";

export const PREVIEW_TABS = Object.freeze([
  Object.freeze({ key: "home", label: "홈" }),
  Object.freeze({ key: "list", label: "상품 목록" }),
  Object.freeze({ key: "who", label: "신청인 정보" }),
  Object.freeze({ key: "closed", label: "비공개 안내" }),
]);
const TAB_KEYS = PREVIEW_TABS.map((t) => t.key);
const tabLabel = (key) => (PREVIEW_TABS.find((t) => t.key === key) || PREVIEW_TABS[0]).label;

/* 사이트의 고정 글(시안 — 이 화면의 글이 아니라 사이트 화면을 비춘 것) */
const SITE_TEXT = Object.freeze({
  obit: "부고장 링크로 간편접수",
  wedding: "청첩장 링크로 간편접수",
  faq: "자주 묻는 질문",
  whoTitle: "신청인 정보",
  whoNote: "처음 1회만 입력하면 이 브라우저에 30일 동안 기억합니다.",
  ok: "확인",
  noItems: "진열한 상품이 없습니다.", // 지은 글 — 진열이 비었을 때 빈 틀만 보이지 않게
});

const t = (v) => (typeof v === "string" ? v.trim() : "");
const won = (n) => `${Number(n).toLocaleString("ko-KR")}원`;
const imgUrl = (draft, id) => {
  const im = id && draft.images ? draft.images[id] : null;
  return im && typeof im.dataUrl === "string" && im.dataUrl.startsWith("data:image/") ? im.dataUrl : "";
};
const csBtn = (phone) => (phone ? html`<span class="pst-ph__btn">고객센터 ${phone}</span>` : "");

/* ── 네 화면 ── */
function homeHtml(draft) {
  const b = draft.basic || {};
  const name = t(b.name), desc = t(b.desc), hours = t(b.hours), phone = t(b.phone);
  const cats = (draft.categories || []).filter((c) => t(c.name));
  const faq = (draft.faq || []).filter((f) => f.home && t(f.q));
  return html`
    ${name ? html`<span class="pst-ph__name">${name}</span>` : ""}
    ${desc ? html`<span class="pst-ph__desc">${desc}</span>` : ""}
    ${hours ? html`<span class="pst-ph__small">${hours}</span>` : ""}
    <span class="pst-ph__btn pst-ph__btn--dark">${SITE_TEXT.obit}</span>
    <span class="pst-ph__btn">${SITE_TEXT.wedding}</span>
    ${cats.length ? html`<span class="pst-ph__tiles">${cats.map((c) => {
      const src = imgUrl(draft, c.photo);
      return html`<span class="pst-ph__tile ${src ? "has-img" : ""}">${src ? html`<img src="${src}" alt="">` : ""}<span class="pst-ph__tilet">${t(c.name)}</span></span>`;
    })}</span>` : ""}
    ${faq.length ? html`<span class="pst-ph__sub">${SITE_TEXT.faq}</span>${faq.map((f) => html`<span class="pst-ph__q">${t(f.q)}</span>`)}` : ""}
    ${csBtn(phone)}`;
}

function listHtml(draft, ctx) {
  const cats = (draft.categories || []).filter((c) => t(c.name));
  const loc = ctx && ctx.local ? ctx.local("display") : {};
  const want = loc && (loc.categoryId || loc.catId || loc.cat);
  const cat = cats.find((c) => c.id === want) || cats[0];
  if (!cat) return html`<span class="pst-ph__empty">${SITE_TEXT.noItems}</span>`;
  const info = sitePriceInfo(ctx.pid, draft);
  const banner = imgUrl(draft, cat.banner);
  const secs = (cat.sections || [])
    .map((s) => ({ s, items: (s.items || []).filter((it) => siteItemShown(s, it)) }))
    .filter((x) => x.items.length);
  const priceOf = (key) => {
    if (!info.shownClientId) return "";
    const p = info.products[key];
    return p && p.price != null ? won(p.price) : "";
  };
  return html`
    <span class="pst-ph__cat">${t(cat.name)}</span>
    ${t(cat.blurb) ? html`<span class="pst-ph__small">${t(cat.blurb)}</span>` : ""}
    ${banner ? html`<span class="pst-ph__banner"><img src="${banner}" alt=""></span>` : ""}
    ${secs.length ? secs.map(({ s, items }) => html`
      ${t(s.title) || t(s.tag) ? html`<span class="pst-ph__sec">${t(s.title)}${t(s.tag) ? html`<span class="pst-ph__tag">${t(s.tag)}</span>` : ""}</span>` : ""}
      ${items.map((it) => {
        const price = priceOf(it.productKey);
        return html`<span class="pst-ph__card"><span class="pst-ph__pic"></span><span class="pst-ph__cardt">
          <span class="pst-ph__pname">${t(it.label) || siteCatalogName(it.productKey)}</span>
          ${price ? html`<span class="pst-ph__price">${price}</span>` : ""}
        </span></span>`;
      })}`) : html`<span class="pst-ph__empty">${SITE_TEXT.noItems}</span>`}`;
}

function whoHtml(draft) {
  const pick = (list) => {
    const names = (list || []).map((x) => t(x.name)).filter(Boolean);
    return names.length ? `${names.join(" · ")} 중 하나` : "";
  };
  const field = (label, value) => html`<span class="pst-ph__fld"><span class="pst-ph__lbl">${label}</span><span class="pst-ph__in">${value}</span></span>`;
  return html`
    <span class="pst-ph__cat">${SITE_TEXT.whoTitle}</span>
    <span class="pst-ph__small">${SITE_TEXT.whoNote}</span>
    ${field("회사", pick(draft.companies))}
    ${field("부서", pick(draft.departments))}
    ${field("성함", "")}
    ${field("연락처", "")}
    <span class="pst-ph__btn pst-ph__btn--dark">${SITE_TEXT.ok}</span>`;
}

function closedHtml(draft) {
  const b = draft.basic || {};
  const name = t(b.name), msg = t(draft.closedMessage), phone = t(b.phone);
  return html`<span class="pst-ph__closed">
    ${name ? html`<span class="pst-ph__name">${name}</span>` : ""}
    ${msg ? html`<span class="pst-ph__msg">${msg}</span>` : ""}
    ${csBtn(phone)}
  </span>`;
}

const SCREENS = { home: homeHtml, list: listHtml, who: whoHtml, closed: closedHtml };

/** 틀(머리 · 탭 · 휴대폰 틀 · 굴림 칸) — 한 번만 그린다. */
const frame = (tab, uid) => html`
  <div class="pst-pv__hd"><b class="pst-pv__t">미리보기 · 저장 전 내용</b><span class="pst-pv__cap">신청은 전달되지 않습니다</span></div>
  <div class="bf-seg pst-pv__tabs" role="group" aria-label="미리보기 화면">
    ${PREVIEW_TABS.map((x) => html`<button type="button" class="bf-seg__btn ${x.key === tab ? "is-sel" : ""}" data-pvtab="${x.key}" aria-pressed="${x.key === tab ? "true" : "false"}" aria-controls="${uid}">${x.label}</button>`)}
  </div>
  <div class="pst-pv__phone">
    <div class="pst-pv__scr" id="${uid}" role="group" aria-label="${tabLabel(tab)} 미리보기" tabindex="-1" data-pv-screen></div>
  </div>`;

let pvSeq = 0;

export function mountPreview(el, ctx) {
  if (!el || !ctx) return { update() {}, setTab() {}, destroy() {} };
  let tab = TAB_KEYS.includes(ctx.previewTab && ctx.previewTab()) ? ctx.previewTab() : "home";
  let alive = true;
  let stale = true;
  let lastKey = "";
  const uid = `pst-pvscr-${++pvSeq}`;
  setHTML(el, frame(tab, uid));
  const scr = qs(el, "[data-pv-screen]");

  const hidden = () => el.getClientRects().length === 0;
  /** 넘칠 때만 Tab 정거장(키보드로 굴릴 수 있게) — 넘치지 않으면 -1. */
  function syncScroll() {
    const over = scr.scrollHeight > scr.clientHeight + 1;
    scr.tabIndex = over ? 0 : -1;
  }
  function paint(force = false) {
    if (!alive) return;
    if (hidden()) { stale = true; return; }
    stale = false;
    let body;
    try {
      body = (SCREENS[tab] || homeHtml)(ctx.draft(), ctx);
    } catch (e) {
      console.error("[partner-site] preview", e);
      return;
    }
    const key = `${tab}\u0001${body.toString()}`;
    if (!force && key === lastKey) return; // 같은 그림이면 그대로(굴림 위치 · 화면낭독기 읽기를 흔들지 않는다)
    lastKey = key;
    setHTML(scr, body);
    syncScroll();
  }
  function paintTabs() {
    qsa(el, "[data-pvtab]").forEach((b) => {
      const sel = b.dataset.pvtab === tab;
      b.classList.toggle("is-sel", sel);
      b.setAttribute("aria-pressed", sel ? "true" : "false");
    });
    scr.setAttribute("aria-label", `${tabLabel(tab)} 미리보기`);
  }
  function choose(key) {
    if (!TAB_KEYS.includes(key)) return;
    const changedTab = key !== tab;
    tab = key;
    paintTabs();
    if (changedTab) scr.scrollTop = 0;
    paint(changedTab);
  }

  const offClick = on(el, "click", "[data-pvtab]", (e, b) => choose(b.dataset.pvtab));
  const offKey = on(el, "keydown", "[data-pvtab]", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  /* 칸 높이가 바뀌면(창 크기) 넘침을 다시 잰다 · 숨어 있다 보이게 되면(창을 1600px 이상으로) 그린다 */
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (stale) paint(true); else syncScroll(); }) : null;
  if (ro) { ro.observe(scr); ro.observe(el); }
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(min-width: 1600px)") : null;
  const onMq = () => { if (stale) paint(true); };
  if (mq && mq.addEventListener) mq.addEventListener("change", onMq);

  paint(true);
  return {
    update() { paint(); },
    setTab(key) { choose(key); },
    destroy() {
      alive = false;
      offClick(); offKey();
      if (ro) ro.disconnect();
      if (mq && mq.removeEventListener) mq.removeEventListener("change", onMq);
    },
  };
}

export function openPreviewDialog(ctx) {
  let pv = null;
  const d = openDialog({
    width: 460,
    panelClass: `${ctx.panel} pst-pvdlg`,
    eyebrow: ctx.name,
    title: "미리보기",
    bodyClass: "pst-pvdlg__body",
    body: html`<div class="pst-pv pst-pv--dlg" data-pvdlg></div>`,
    actions: html`<button type="button" class="hm-btn hm-btn--secondary" data-action="close">닫기</button>`,
    onClose: () => { if (pv) pv.destroy(); },
  });
  pv = mountPreview(d.panel.querySelector("[data-pvdlg]"), ctx);
  return d;
}
