/* ============================================================
   partner-site-display.js — 전용 주문 사이트 관리의 구역 ③ 진열 · ④ 배너 그림 · ⑤ 자주 묻는 질문 · ⑥ 리본 문구 안내
   (시안 X06-display · display-multi · display-edit · pick · banner · faq · faq0 · faq-edit · faq-del · ribbon · ribbon-block · 브리프 2.4 ③~⑥ · 2.5).

   구역 약속(js/pages/admin-partner-site.js 머리 주석이 정본 — 요약):
     { key, previewTab, head(ctx) → { caption, action }, render(ctx) → Html, bind(ctx, secEl) → off, sync?(ctx, secEl), focus?(ctx, secEl, target) → bool }
   - 버튼은 `data-sa`(그 구역이 bind 에서 secEl 에 위임) — data-action 금지(공통 구역 위임이 잡는다). 예외 하나: 진열의
     '거래처 상품단가에서 가격 수정' 은 뼈대의 가는 길 버튼과 같은 `data-sf="road" data-road="pricing"` 이다(뼈대 위임이 떠남을 묻고 연다 —
     같은 길을 두 벌 짜지 않는다).
   - 고치기는 작업본 도우미(data/partner-sites.js)만 · 값만 바뀌면 ctx.changed() · 줄을 더하거나 빼면 ctx.rerender({ focus }).
     보임/감춤 · 홈에 보이기 · 위 · 아래는 다시 그리지 않고 그 줄만(스위치 글자 · 흐린 면 · 끝 줄 잠금) — 다시 실음 칩 · 가격 · 상자는 sync 가 제자리에서.
   - 순서는 위 · 아래 버튼만(partner-site-sections.js moveRow — 섹션은 분류 안 · 상품은 섹션 안 · 질문 · 문구는 목록 안).
     시안 display-edit 의 '옮기는 중' 띠(키보드 옮기기 모드)는 무엇을 눌러 시작하는지 시안에 없어 만들지 않았다(브리프 2.5).
   - 작은 창은 util/partner-site-display-dialogs.js(분류 · 섹션 · 상품 줄 · 상품 싣기 · 질문 · 문구 · 삭제할 수 없는 문구) +
     util/partner-site-dialogs.js openSiteDeleteConfirm(삭제 확인 공용). 섹션 · 상품 줄 · 분류의 삭제는 그 수정 창 안에 있다.
   - 진열이 고른 분류는 ctx.local("display").categoryId(미리보기 '상품 목록' 탭이 같은 키를 읽는다) · 리본은 ctx.local("ribbon").groupId.
     저장 · 되돌리기가 local 을 비워도 고른 분류가 첫 분류로 튀지 않게 ctx 마다 한 벌 더 기억한다(PICKED — ctx 를 키로 하는 WeakMap · 화면을 걷으면 사라진다).
   - 그림은 ctx.putImageFile(slot, file)(형식 · 용량 검사 → 줄이기 → 작업본 반영) — 파일 고르기는 이 구역이 연다(고른 뒤에만 '올리는 중').
   - focus target(공개 필수 '채우러 가기'): ③ "categories" · ⑤ "faq".
   CSS 는 css/pages/admin-partner-site.css 의 '진열 · 배너 · 질문 · 리본' 자리.
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { icon } from "../icons.js";
import { moveButtons, moveRow, focusRowBtn } from "./partner-site-sections.js";
import { openSiteDeleteConfirm } from "./partner-site-dialogs.js";
import {
  openCategoryForm, openSectionForm, openItemForm, openPickProduct, openFaqForm, openPhraseForm, openRibbonBlocked,
} from "./partner-site-display-dialogs.js";
import {
  SITE_IMAGE_HELP, siteAdd, siteUpdate, siteRemove, sitePhraseLocked, siteFind, siteRowInfo, siteSetVisible, siteSetHome, siteSetDefaultPhrase,
  siteCounts, siteRepeatedItems, siteCatalogName, sitePriceInfo, sitePriceNote, sitePickList, siteImageOf, siteImageCheck,
} from "../data/partner-sites.js";

const CHANGED = "그사이 목록이 변경되었습니다.";
const won = (n) => `${Number(n).toLocaleString("ko-KR")}원`;
const putText = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
const putKey = (node, key, h) => { if (!node || node.dataset.k === key) return; node.dataset.k = key; setHTML(node, h); };
const dropRepeat = (secEl) => on(secEl, "keydown", "[data-sa], [data-sa-home]", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
/** 작은 창을 닫은 뒤 — 연 버튼이 다시 그려져 떨어졌을 때만 옮긴다(partner-site-sections 와 같은 규칙). */
const refocusAfter = (ctx, pick) => () => { if (ctx.focusLost()) { const t = pick(); if (t) t.focus(); } };
const idxIn = (scope, sa, id) => (scope ? qsa(scope, `[data-sa='${sa}']`).findIndex((b) => b.dataset.id === id) : -1);
const pickIn = (scope, sa, id, idx) => {
  if (!scope) return null;
  const btns = qsa(scope, `[data-sa='${sa}']`).filter((b) => b.dataset.id);
  return btns.find((b) => b.dataset.id === id) || (idx >= 0 && btns.length ? btns[Math.min(idx, btns.length - 1)] : null);
};
const rowEl = (secEl, id) => qsa(secEl, "[data-row]").find((r) => r.dataset.row === id) || null;
const plusBtn = (sa, id, label, aria) => html`<button type="button" class="btn btn-ghost pst-add pst-add--sm" data-sa="${sa}" data-id="${id}"
  ${aria ? html`aria-label="${aria}"` : ""}>${icon("plus", { size: 15 })}${label}</button>`;

/** 고른 분류 · 리본 분류를 저장 · 되돌리기 뒤에도 지킨다(ctx 마다 · 모듈 전역 상태가 아니라 ctx 에 매인 값). */
const PICKED = new WeakMap();
const picked = (ctx) => { let p = PICKED.get(ctx); if (!p) { p = {}; PICKED.set(ctx, p); } return p; };

/** 보임/감춤 스위치(공용 .toggle + 글자 — 글자가 곧 상태라 색에만 기대지 않는다 · X-4 '사용' 칸 선례). */
const visSwitch = (id, name, on2) => html`<span class="pst-vis">
  <button type="button" class="toggle" role="switch" data-sa="vis" data-id="${id}" aria-checked="${on2 ? "true" : "false"}" aria-label="${name} 노출"><span class="toggle__knob"></span></button>
  <span class="pst-vis__t" aria-hidden="true">${on2 ? "노출" : "미노출"}</span>
</span>`;
/** 분류 칩 줄(공용 .bf-tab · aria-pressed — 고를 때 다시 그리지 않고 클래스만 · X-3 종류 탭 선례). */
const tabsHtml = (label, sa, list, curId, nameOf) => html`<div class="bf-tabs pst-tabs" role="group" aria-label="${label}">
  ${list.map((x) => html`<button type="button" class="bf-tab ${x.id === curId ? "is-active" : ""}" data-sa="${sa}" data-id="${x.id}"
    aria-pressed="${x.id === curId ? "true" : "false"}">${nameOf(x)}</button>`)}
</div>`;
function paintTabs(secEl, sa, curId) {
  qsa(secEl, `[data-sa='${sa}']`).forEach((b) => {
    const it = b.dataset.id === curId;
    b.classList.toggle("is-active", it);
    b.setAttribute("aria-pressed", it ? "true" : "false");
  });
}

/* ══ ③ 진열 ══════════════════════════════════════════════ */
function curCategory(ctx) {
  const d = ctx.draft();
  const l = ctx.local("display");
  const keep = picked(ctx);
  let c = d.categories.find((x) => x.id === (l.categoryId || keep.categoryId));
  if (!c) c = d.categories[0] || null;
  l.categoryId = c ? c.id : null;
  keep.categoryId = l.categoryId;
  return c;
}
function setCategory(ctx, id) {
  ctx.local("display").categoryId = id;
  picked(ctx).categoryId = id;
}

/** 가격 칸 — 한 벌이면 하나 · 계정마다 다르면 회사 선택지마다 한 줄(첫 값과 다르면 호박) · 이어진 활성 계정이 없으면 '-'. → { k, h } */
function priceCell(info, key) {
  const p = info.products[key];
  if (!p || info.noAccount || p.price == null) return { k: "-", h: html`<span class="pst-price__one">-</span>` };
  if (p.differs) {
    return {
      k: p.prices.map((x) => `${x.name}\u0001${x.price}\u0001${x.differs ? 1 : 0}`).join("\u0002"),
      h: html`${p.prices.map((x) => html`<span class="pst-price__line ${x.differs ? "is-diff" : ""}">${x.name} ${won(x.price)}</span>`)}`,
    };
  }
  return { k: String(p.price), h: html`<span class="pst-price__one">${won(p.price)}</span>` };
}
function priceNoteHtml(info) {
  const n = sitePriceNote(info);
  if (n.tone === "amber") {
    return { k: `a|${n.strong}|${n.text}`, h: html`<div class="pst-note pst-note--warn">${icon("alert-triangle", { size: 16 })}<div><b>${n.strong}</b><span>${n.text}</span></div></div>` };
  }
  return { k: `p|${n.text}`, h: html`<p class="pst-pnote">${icon("lock", { size: 14 })}<span>${n.text}</span></p>` };
}

function itemRow(ctx, it, i, n, info, rep) {
  const shown = it.visible !== false;
  const pc = priceCell(info, it.productKey);
  return html`<li class="pst-row pst-irow ${shown ? "" : "is-off"}" data-row="${it.id}">
    ${moveButtons(it.id, it.label, i, n)}
    <span class="pst-irow__name"><b class="pst-irow__l">${it.label}</b><span class="pst-irow__cat">관리자 사이트 상품 · ${siteCatalogName(it.productKey) || "목록에 없는 상품"}</span></span>
    <span class="pst-irow__chips">
      ${it.substitute ? html`<span class="pill pill--gray pst-chip2">대체상품 · ${it.substitute}</span>` : ""}
      <span class="pill pill--blue pst-chip2" data-rep="${it.id}" ${rep.has(it.id) ? "" : "hidden"}>중복 진열</span>
    </span>
    <span class="pst-price" data-price="${it.id}" data-key="${it.productKey}" data-k="${pc.k}">${pc.h}</span>
    ${visSwitch(it.id, it.label, shown)}
    <button type="button" class="tbl-edit pst-txtbtn" data-sa="item-edit" data-id="${it.id}" aria-label="${it.label} 수정">수정</button>
  </li>`;
}
function sectionCard(ctx, s, i, n, info, rep) {
  const shown = s.visible !== false;
  const tid = `pst-${ctx.pid}-se-${s.id}`;
  return html`<div class="pst-scard ${shown ? "" : "is-off"}" data-row="${s.id}" role="group" aria-labelledby="${tid}">
    <div class="pst-scard__hd">
      ${moveButtons(s.id, s.title, i, n)}
      <b class="pst-scard__t" id="${tid}">${s.title}</b>
      ${s.tag ? html`<span class="pill pill--gray pst-chip2">표지 · ${s.tag}</span>` : ""}
      <span class="pst-scard__fill"></span>
      ${visSwitch(s.id, s.title, shown)}
      ${plusBtn("item-add", s.id, "상품 추가", `${s.title} 섹션에 상품 추가`)}
      <button type="button" class="tbl-edit pst-txtbtn" data-sa="sec-edit" data-id="${s.id}" aria-label="${s.title} 섹션 수정">수정</button>
    </div>
    ${s.items.length
      ? html`<ul class="pst-ilist" aria-labelledby="${tid}">${s.items.map((it, j) => itemRow(ctx, it, j, s.items.length, info, rep))}</ul>`
      : html`<p class="pst-scard__empty">진열된 상품이 없습니다.</p>`}
  </div>`;
}
const REPEAT_NOTE = "동일 상품을 다른 섹션에 중복 진열하면 가격도 동일합니다. 한 섹션에서 미노출 처리하거나 제외해도 다른 섹션의 동일 상품은 변경되지 않습니다.";
function categoryBody(ctx, cat) {
  if (!cat) return html``;
  const d = ctx.draft();
  const info = sitePriceInfo(ctx.pid, d);
  const rep = new Set(siteRepeatedItems(d));
  const pn = priceNoteHtml(info);
  const n = cat.sections.length;
  return html`
    <div class="pst-catline">
      <b class="pst-catline__n">${cat.name}</b>
      ${cat.blurb ? html`<span class="pst-catline__b">한 줄 설명 · ${cat.blurb}</span>` : ""}
      <span class="pst-catline__acts">
        <button type="button" class="tbl-edit pst-txtbtn" data-sa="cat-edit" data-id="${cat.id}" aria-label="${cat.name} 분류 수정">수정</button>
        ${plusBtn("sec-add", cat.id, "섹션 추가", `${cat.name} 분류에 섹션 추가`)}
      </span>
    </div>
    ${n
      ? html`<div class="pst-scards">${cat.sections.map((s, i) => sectionCard(ctx, s, i, n, info, rep))}</div>`
      : html`<p class="pst-empty">등록된 섹션이 없습니다.</p>`}
    <p class="pst-plain pst-repnote" data-sb-slot="repnote" ${rep.size ? "" : "hidden"}>${REPEAT_NOTE}</p>
    <div class="pst-pricerow">
      <div class="pst-pricenote" role="status" data-sb-slot="pnote" data-k="${pn.k}">${pn.h}</div>
      <button type="button" class="ptn-go" data-sf="road" data-road="pricing">거래처 상품단가에서 가격 수정${icon("arrow-right", { size: 13 })}</button>
    </div>`;
}

export const SECTION_DISPLAY = Object.freeze({
  key: "display",
  previewTab: "list",
  head(ctx) {
    const c = siteCounts(ctx.draft());
    return {
      caption: `분류 ${c.categories} → 섹션 ${c.sections} → 진열 상품 ${c.items}`,
      action: html`<button type="button" class="btn btn-ghost pst-add" data-sa="cat-add">${icon("plus", { size: 16 })}분류 추가</button>`,
    };
  },
  render(ctx) {
    const d = ctx.draft();
    const cat = curCategory(ctx);
    if (!d.categories.length) return html`<p class="pst-empty">등록된 분류가 없습니다.</p>`;
    return html`
      ${tabsHtml("분류", "cat", d.categories, cat.id, (c) => c.name)}
      <div class="pst-catbody" data-sb-slot="cat">${categoryBody(ctx, cat)}</div>`;
  },
  bind(ctx, secEl) {
    const pid = ctx.pid;
    const draft = () => ctx.draft();
    const cardOf = (secId) => rowEl(secEl, secId);
    const nameWord = (id) => (siteFind(draft(), id)?.kind === "section" ? "섹션" : "상품");

    function selectCategory(id) {
      if (!draft().categories.some((c) => c.id === id)) { ctx.rerender(); return; }
      setCategory(ctx, id);
      paintTabs(secEl, "cat", id);
      setHTML(qs(secEl, "[data-sb-slot='cat']"), categoryBody(ctx, curCategory(ctx)));
      ctx.setPreviewTab("list");
    }
    function addCategory() {
      let newId = null;
      openCategoryForm({
        pid,
        onOk: (v) => {
          const r = siteAdd(draft(), "category", { name: v.name, blurb: v.blurb });
          if (!r.ok) return CHANGED;
          newId = r.row.id;
          setCategory(ctx, newId);
          ctx.rerender();
          return true;
        },
        onClose: () => {
          const t = newId ? qs(secEl, "[data-sa='cat-edit']") : (ctx.focusLost() ? qs(secEl, "[data-sa='cat-add']") : null);
          if (t) t.focus();
        },
      });
    }
    function editCategory(id) {
      const f = siteFind(draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      openCategoryForm({
        pid, category: f.row,
        onOk: (v) => {
          const r = siteUpdate(draft(), id, { name: v.name, blurb: v.blurb });
          if (!r.ok) return CHANGED;
          ctx.rerender();
          return true;
        },
        onDelete: () => askDelete(id),
        onClose: refocusAfter(ctx, () => qs(secEl, "[data-sa='cat-edit']")),
      });
    }
    function addSection(catId) {
      let newId = null;
      openSectionForm({
        pid,
        onOk: (v) => {
          const r = siteAdd(draft(), "section", { title: v.title, tag: v.tag }, catId);
          if (!r.ok) return CHANGED;
          newId = r.row.id;
          ctx.rerender();
          return true;
        },
        onClose: () => {
          const t = newId ? pickIn(secEl, "sec-edit", newId, -1) : (ctx.focusLost() ? qs(secEl, "[data-sa='sec-add']") : null);
          if (t) t.focus();
        },
      });
    }
    function editSection(id) {
      const f = siteFind(draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      const idx = idxIn(secEl, "sec-edit", id);
      openSectionForm({
        pid, section: f.row,
        onOk: (v) => {
          const r = siteUpdate(draft(), id, { title: v.title, tag: v.tag });
          if (!r.ok) return CHANGED;
          ctx.rerender();
          return true;
        },
        onDelete: () => askDelete(id),
        onClose: refocusAfter(ctx, () => pickIn(secEl, "sec-edit", id, idx) || qs(secEl, "[data-sa='sec-add']")),
      });
    }
    function addItem(secId) {
      const f = siteFind(draft(), secId);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      let newId = null;
      openPickProduct({
        pid,
        sectionTitle: f.row.title,
        list: sitePickList(pid, draft(), secId),
        onOk: ({ productKey, label }) => {
          const r = siteAdd(draft(), "item", { productKey, label }, secId);
          if (!r.ok) return r.error === "duplicate" ? "같은 섹션에 이미 진열된 상품입니다." : CHANGED;
          newId = r.row.id;
          ctx.rerender();
          return true;
        },
        onClose: () => {
          const t = newId ? pickIn(cardOf(secId), "item-edit", newId, -1) : (ctx.focusLost() ? pickIn(cardOf(secId), "item-add", secId, -1) : null);
          if (t) t.focus();
        },
      });
    }
    function editItem(id) {
      const f = siteFind(draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      const secId = f.parent.id;
      const idx = idxIn(cardOf(secId), "item-edit", id);
      openItemForm({
        pid, item: f.row, catalogName: siteCatalogName(f.row.productKey),
        onOk: (v) => {
          const r = siteUpdate(draft(), id, { label: v.label, substitute: v.substitute });
          if (!r.ok) return CHANGED;
          ctx.rerender();
          return true;
        },
        onDelete: () => askDelete(id),
        onClose: refocusAfter(ctx, () => pickIn(cardOf(secId), "item-edit", id, idx)),
      });
    }
    /** 삭제 확인 — 분류 · 섹션 · 상품 줄(그 수정 창 안 버튼이 연다). 순번은 다시 그리기 **전에** 잰다. */
    function askDelete(id) {
      const info = siteRowInfo(draft(), id);
      if (!info) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      openSiteDeleteConfirm({
        pid, info,
        onConfirm: () => {
          const f = siteFind(draft(), id);
          if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
          if (f.kind === "category") {
            const i = f.index;
            const r = siteRemove(draft(), id);
            if (!r.ok) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
            const cats = draft().categories;
            const next = cats[Math.min(i, cats.length - 1)];
            setCategory(ctx, next ? next.id : null);
            ctx.rerender({ focus: () => (next ? pickIn(secEl, "cat", next.id, -1) : qs(secEl, "[data-sa='cat-add']")) });
            return;
          }
          if (f.kind === "section") {
            const idx = idxIn(secEl, "sec-edit", id);
            const r = siteRemove(draft(), id);
            if (!r.ok) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
            ctx.rerender({ focus: () => focusRowBtn(secEl, "sec-edit", id, idx, "[data-sa='sec-add']") });
            return;
          }
          const secId = f.parent.id;
          const idx = idxIn(cardOf(secId), "item-edit", id);
          const r = siteRemove(draft(), id);
          if (!r.ok) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
          ctx.rerender({ focus: () => pickIn(cardOf(secId), "item-edit", id, idx) || pickIn(cardOf(secId), "item-add", secId, -1) });
        },
      });
    }
    /** 보임 / 감춤 — 다시 그리지 않고 그 스위치 · 글자 · 흐린 면만(초점이 스위치에 남는다). */
    function toggleVisible(btn) {
      const id = btn.dataset.id;
      const want = btn.getAttribute("aria-checked") !== "true";
      const r = siteSetVisible(draft(), id, want);
      if (!r.ok) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      btn.setAttribute("aria-checked", want ? "true" : "false");
      putText(btn.parentElement && qs(btn.parentElement, ".pst-vis__t"), want ? "노출" : "미노출");
      const row = btn.closest("[data-row]");
      if (row) row.classList.toggle("is-off", !want);
      ctx.changed();
    }

    const offClick = on(secEl, "click", "[data-sa]", (e, b) => {
      const a = b.dataset.sa;
      const id = b.dataset.id;
      if (a === "up" || a === "down") moveRow(ctx, b, a === "up" ? -1 : 1, nameWord(id));
      else if (a === "cat") selectCategory(id);
      else if (a === "cat-add") addCategory();
      else if (a === "cat-edit") editCategory(id);
      else if (a === "sec-add") addSection(id);
      else if (a === "sec-edit") editSection(id);
      else if (a === "item-add") addItem(id);
      else if (a === "item-edit") editItem(id);
      else if (a === "vis") toggleVisible(b);
    });
    const offKey = dropRepeat(secEl);
    return () => { offClick(); offKey(); };
  },
  /** 값만 바뀐 뒤 — 다시 실음 칩(섹션 · 줄 순서에 따라 '먼저 실은 줄' 이 바뀐다) · 가격 칸 · 가격 안내(회사 선택지의 계정이 바뀌면). */
  sync(ctx, secEl) {
    const d = ctx.draft();
    const rep = new Set(siteRepeatedItems(d));
    qsa(secEl, "[data-rep]").forEach((c) => { c.hidden = !rep.has(c.dataset.rep); });
    const note = qs(secEl, "[data-sb-slot='repnote']");
    if (note) note.hidden = !rep.size;
    const info = sitePriceInfo(ctx.pid, d);
    qsa(secEl, "[data-price]").forEach((cell) => { const pc = priceCell(info, cell.dataset.key); putKey(cell, pc.k, pc.h); });
    const pn = priceNoteHtml(info);
    putKey(qs(secEl, "[data-sb-slot='pnote']"), pn.k, pn.h);
  },
  focus(ctx, secEl, target) {
    if (target !== "categories") return false;
    const el = qs(secEl, "[data-sa='vis'][aria-checked='false']") || qs(secEl, "[data-sa='item-add']")
      || qs(secEl, "[data-sa='sec-add']") || qs(secEl, "[data-sa='cat-add']");
    if (!el) return false;
    el.focus({ preventScroll: true });
    return true;
  },
});

/* ══ ④ 배너 그림 ══════════════════════════════════════════ */
const BAN_WORD = { busy: "업로드 중", fail: "실패", type: "형식 거부", size: "용량 초과" };
const ERR_TEXT = { fail: "업로드하지 못했습니다. 다시 업로드해 주세요." };
function banCellInner(ctx, cat, kind) {
  const slot = `${kind}:${cat.id}`;
  const st = (ctx.local("banner").st || {})[slot] || null;
  const im = siteImageOf(ctx.draft(), slot);
  const label = `${cat.name} ${kind === "banner" ? "배너" : "홈 사진"}`;
  const word = st ? BAN_WORD[st.kind] : im ? "업로드 완료" : "없음";
  const err = st && st.kind !== "busy" ? st.text || ERR_TEXT.fail : "";
  const busy = !!st && st.kind === "busy";
  let box;
  if (busy) {
    box = html`<span class="pst-ban__busy">${icon("loader", { size: 18 })}<span>업로드 중</span></span>
      <button type="button" class="btn btn-ghost pst-add pst-add--sm" data-sa="img" data-slot="${slot}" aria-disabled="true" aria-label="${label} 업로드 중">${im ? "교체" : "그림 업로드"}</button>`;
  } else if (st) {
    box = html`${icon("alert-triangle", { size: 18 })}
      ${st.name ? html`<span class="pst-ban__file">${st.name}</span>` : ""}
      <button type="button" class="btn btn-ghost pst-add pst-add--sm" data-sa="img" data-slot="${slot}" aria-label="${label} 다시 업로드">다시 업로드</button>`;
  } else if (im) {
    box = html`<img class="pst-ban__img" src="${im.dataUrl}" alt="" />
      <button type="button" class="btn btn-ghost pst-add pst-add--sm pst-ban__over" data-sa="img" data-slot="${slot}" aria-label="${label} 교체">교체</button>`;
  } else {
    box = html`${plusBtn("img", "", "그림 업로드", `${label} 업로드`)}`;
  }
  return html`
    <div class="pst-ban__box ${st && !busy ? "is-err" : ""} ${im && !st ? "has-img" : ""}">${box}</div>
    <b class="pst-ban__name">${label} · ${word}</b>
    <p class="pst-ban__err" role="alert">${err ? html`${icon("alert-triangle", { size: 13 })}<span>${err}</span>` : ""}</p>`;
}
const banCell = (ctx, cat, kind) => html`<div class="pst-ban" data-cell="${kind}:${cat.id}">${banCellInner(ctx, cat, kind)}</div>`;

export const SECTION_BANNER = Object.freeze({
  key: "banner",
  previewTab: "home",
  head: () => ({ caption: "분류마다 배너 1장 · 홈 분류 사진" }),
  render(ctx) {
    const cats = ctx.draft().categories;
    return html`
      <p class="pst-plain">${SITE_IMAGE_HELP}</p>
      ${cats.length
        ? html`<div class="pst-bans">${cats.map((c) => html`${banCell(ctx, c, "banner")}${banCell(ctx, c, "photo")}`)}</div>`
        : html`<p class="pst-empty">등록된 분류가 없습니다. 진열에서 분류를 추가하면 그림 항목이 생성됩니다.</p>`}`;
  },
  bind(ctx, secEl) {
    const l = ctx.local("banner");
    l.st = l.st || {};
    let alive = true;
    const catOf = (slot) => ctx.draft().categories.find((c) => c.id === slot.split(":")[1]) || null;
    /** 그 칸 하나만 다시 그린다 — 칸 안에 초점이 있었으면(또는 잃었으면) 새 칸의 버튼으로. */
    function paint(slot) {
      const cell = qsa(secEl, "[data-cell]").find((c) => c.dataset.cell === slot);
      const cat = catOf(slot);
      if (!cell || !cat) return;
      const had = cell.contains(document.activeElement);
      setHTML(cell, banCellInner(ctx, cat, slot.split(":")[0]));
      if (had || ctx.focusLost()) { const b = qs(cell, "[data-sa='img']"); if (b && (had || ctx.focusLost())) b.focus({ preventScroll: true }); }
    }
    async function upload(slot, file) {
      if (!file) return;
      const pre = siteImageCheck(file);
      if (!pre) { l.st[slot] = { kind: "busy" }; paint(slot); }
      const r = await ctx.putImageFile(slot, file);
      if (r.ok || r.kind === "cancel") delete l.st[slot];
      else l.st[slot] = { kind: r.kind, name: file.name, text: r.text };
      if (!alive || !secEl.isConnected || ctx.current() !== "banner") { if (r.ok) ctx.changed(); return; }
      paint(slot);
      if (r.ok) ctx.changed();
    }
    function choose(slot) {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/jpeg,image/png";
      inp.hidden = true;
      inp.tabIndex = -1;
      secEl.appendChild(inp);
      inp.addEventListener("cancel", () => inp.remove());
      inp.addEventListener("change", () => {
        const f = inp.files && inp.files[0];
        inp.remove();
        upload(slot, f);
      });
      inp.click();
    }
    const offClick = on(secEl, "click", "[data-sa='img']", (e, b) => {
      if (b.getAttribute("aria-disabled") === "true") return;
      const slot = b.dataset.slot || b.closest("[data-cell]")?.dataset.cell;
      if (slot) choose(slot);
    });
    const offKey = dropRepeat(secEl);
    return () => { alive = false; offClick(); offKey(); };
  },
});

/* ══ ⑤ 자주 묻는 질문 ══════════════════════════════════════ */
function faqBoxHtml(ctx) {
  const d = ctx.draft();
  const home = d.faq.filter((q) => q.home).length;
  if (!home) {
    return { k: "0", h: html`<div class="pst-note pst-note--err">${icon("alert-triangle", { size: 16 })}<div>
      <b>홈 노출 질문을 1개 이상 선택해 주세요.</b><span>홈 노출 질문이 0개이면 사이트를 공개할 수 없습니다.</span></div></div>` };
  }
  return { k: `h${home}`, h: html`<div class="pst-note pst-note--info">${icon("info", { size: 16 })}<div>
    <b>사이트에는 전체 질문 화면이 없습니다.</b><span>‘홈 노출’로 선택한 질문만 방문자에게 표시됩니다. 현재 홈에 표시되는 질문 ${home}개 · 순서는 이 목록 순서입니다.</span></div></div>` };
}
function faqRow(ctx, q, i, n) {
  return html`<li class="pst-row" data-row="${q.id}">
    ${moveButtons(q.id, q.q, i, n)}
    <span class="pst-frow__txt"><b class="pst-frow__q">${q.q}</b><span class="pst-frow__a">${q.a}</span></span>
    <label class="pst-homechk"><input type="checkbox" data-sa-home="${q.id}" ${q.home ? "checked" : ""} aria-label="${q.q} 홈 노출" /><span aria-hidden="true">홈 노출</span></label>
    <span class="pst-row__acts">
      <button type="button" class="tbl-edit pst-txtbtn" data-sa="faq-edit" data-id="${q.id}" aria-label="${q.q} 수정">수정</button>
      <button type="button" class="tbl-del pst-txtbtn" data-sa="faq-del" data-id="${q.id}" aria-label="${q.q} 삭제">삭제</button>
    </span>
  </li>`;
}

export const SECTION_FAQ = Object.freeze({
  key: "faq",
  previewTab: "home",
  head: (ctx) => ({
    caption: `질문 ${ctx.draft().faq.length}개`,
    action: html`<button type="button" class="btn btn-ghost pst-add" data-sa="faq-add">${icon("plus", { size: 16 })}질문 추가</button>`,
  }),
  render(ctx) {
    const d = ctx.draft();
    const box = faqBoxHtml(ctx);
    const n = d.faq.length;
    return html`
      <div class="pst-live" role="status" data-sb-slot="fbox" data-k="${box.k}">${box.h}</div>
      ${n
        ? html`<ul class="pst-list pst-flist" aria-label="자주 묻는 질문">${d.faq.map((q, i) => faqRow(ctx, q, i, n))}</ul>`
        : html`<p class="pst-empty">등록된 질문이 없습니다.</p>`}`;
  },
  bind(ctx, secEl) {
    const pid = ctx.pid;
    const draft = () => ctx.draft();
    function add() {
      let newId = null;
      openFaqForm({
        pid,
        onOk: (v) => {
          const r = siteAdd(draft(), "faq", { q: v.q, a: v.a, home: !!v.home });
          if (!r.ok) return CHANGED;
          newId = r.row.id;
          ctx.rerender();
          return true;
        },
        onClose: () => {
          const t = newId ? focusRowBtn(secEl, "faq-edit", newId, -1, "[data-sa='faq-add']") : (ctx.focusLost() ? qs(secEl, "[data-sa='faq-add']") : null);
          if (t) t.focus();
        },
      });
    }
    function edit(id) {
      const f = siteFind(draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      const idx = idxIn(secEl, "faq-edit", id);
      openFaqForm({
        pid, faq: f.row,
        onOk: (v) => {
          const r = siteUpdate(draft(), id, { q: v.q, a: v.a, home: !!v.home });
          if (!r.ok) return CHANGED;
          ctx.rerender();
          return true;
        },
        onClose: refocusAfter(ctx, () => focusRowBtn(secEl, "faq-edit", id, idx, "[data-sa='faq-add']")),
      });
    }
    function del(id) {
      const info = siteRowInfo(draft(), id);
      if (!info) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      openSiteDeleteConfirm({
        pid, info,
        onConfirm: () => {
          const idx = idxIn(secEl, "faq-del", id);
          const r = siteRemove(draft(), id);
          if (!r.ok) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
          ctx.rerender({ focus: () => focusRowBtn(secEl, "faq-del", id, idx, "[data-sa='faq-add']") });
        },
      });
    }
    const offClick = on(secEl, "click", "[data-sa]", (e, b) => {
      const a = b.dataset.sa;
      const id = b.dataset.id;
      if (a === "up" || a === "down") moveRow(ctx, b, a === "up" ? -1 : 1, "질문");
      else if (a === "faq-add") add();
      else if (a === "faq-edit") edit(id);
      else if (a === "faq-del") del(id);
    });
    /* 홈에 보이기 — 다시 그리지 않고 그 줄만(체크는 브라우저가 이미 바꿨다) · 상자 · 필수 칩 · 목차 점은 changed → sync */
    const offChk = on(secEl, "change", "[data-sa-home]", (e, inp) => {
      const r = siteSetHome(draft(), inp.dataset.saHome, inp.checked);
      if (!r.ok) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      ctx.changed();
    });
    const offKey = dropRepeat(secEl);
    return () => { offClick(); offChk(); offKey(); };
  },
  sync(ctx, secEl) {
    const box = faqBoxHtml(ctx);
    putKey(qs(secEl, "[data-sb-slot='fbox']"), box.k, box.h);
  },
  focus(ctx, secEl, target) {
    if (target !== "faq") return false;
    const el = qs(secEl, "[data-sa-home]") || qs(secEl, "[data-sa='faq-add']");
    if (!el) return false;
    el.focus({ preventScroll: true });
    return true;
  },
});

/* ══ ⑥ 리본 문구 안내 ══════════════════════════════════════ */
function curGroup(ctx) {
  const g = ctx.draft().ribbon;
  const l = ctx.local("ribbon");
  const keep = picked(ctx);
  const cur = g.find((x) => x.id === (l.groupId || keep.groupId)) || g[0] || null;
  l.groupId = cur ? cur.id : null;
  keep.groupId = l.groupId;
  return cur;
}
const DEFAULT_CHIP = "기본 문구 · 간편접수 후 자동 입력";
function phraseRow(ctx, g, p, i, n) {
  const isDef = g.defaultId === p.id;
  return html`<li class="pst-row" data-row="${p.id}">
    ${moveButtons(p.id, p.text, i, n)}
    <span class="pst-row__name">${p.text}</span>
    ${isDef
      ? html`<span class="pill pill--blue pst-chip2 pst-defchip">${DEFAULT_CHIP}</span>`
      : html`<button type="button" class="btn btn-ghost pst-add pst-add--sm" data-sa="ph-def" data-id="${p.id}" aria-label="${p.text} 기본 문구로 사용">기본 문구로 사용</button>`}
    <span class="pst-row__acts">
      <button type="button" class="tbl-edit pst-txtbtn" data-sa="ph-edit" data-id="${p.id}" aria-label="${p.text} 수정">수정</button>
      <button type="button" class="tbl-del pst-txtbtn" data-sa="ph-del" data-id="${p.id}" aria-label="${p.text} 삭제">삭제</button>
    </span>
  </li>`;
}
const groupBody = (ctx, g) => (!g ? html`` : g.items.length
  ? html`<ul class="pst-list pst-plist" aria-label="${g.name} 문구">${g.items.map((p, i) => phraseRow(ctx, g, p, i, g.items.length))}</ul>`
  : html`<p class="pst-empty">등록된 문구가 없습니다.</p>`);

export const SECTION_RIBBON = Object.freeze({
  key: "ribbon",
  previewTab: "home",
  head(ctx) {
    const d = ctx.draft();
    return {
      caption: `분류 ${d.ribbon.length} · 문구 ${siteCounts(d).phrases}개`,
      action: html`<button type="button" class="btn btn-ghost pst-add" data-sa="ph-add">${icon("plus", { size: 16 })}문구 추가</button>`,
    };
  },
  render(ctx) {
    const d = ctx.draft();
    const g = curGroup(ctx);
    const names = d.ribbon.map((x) => x.name).join(" · ");
    return html`
      ${tabsHtml("리본 문구 분류", "grp", d.ribbon, g ? g.id : "", (x) => x.name)}
      <p class="pst-plain">${names} 기본 문구는 분류마다 1개씩 이 안내 목록에서 선택합니다.</p>
      <div data-sb-slot="grp">${groupBody(ctx, g)}</div>`;
  },
  bind(ctx, secEl) {
    const pid = ctx.pid;
    const draft = () => ctx.draft();
    function selectGroup(id) {
      const l = ctx.local("ribbon");
      l.groupId = id;
      picked(ctx).groupId = id;
      paintTabs(secEl, "grp", id);
      setHTML(qs(secEl, "[data-sb-slot='grp']"), groupBody(ctx, curGroup(ctx)));
    }
    function add() {
      const g = curGroup(ctx);
      if (!g) return;
      let newId = null;
      openPhraseForm({
        pid, groupName: g.name,
        onOk: (v) => {
          const r = siteAdd(draft(), "phrase", { text: v.text }, g.id);
          if (!r.ok) return CHANGED;
          newId = r.row.id;
          ctx.rerender();
          return true;
        },
        onClose: () => {
          const t = newId ? focusRowBtn(secEl, "ph-edit", newId, -1, "[data-sa='ph-add']") : (ctx.focusLost() ? qs(secEl, "[data-sa='ph-add']") : null);
          if (t) t.focus();
        },
      });
    }
    function edit(id) {
      const f = siteFind(draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      const idx = idxIn(secEl, "ph-edit", id);
      openPhraseForm({
        pid, phrase: f.row, groupName: f.parent.name,
        onOk: (v) => {
          const r = siteUpdate(draft(), id, { text: v.text });
          if (!r.ok) return CHANGED;
          ctx.rerender();
          return true;
        },
        onClose: refocusAfter(ctx, () => focusRowBtn(secEl, "ph-edit", id, idx, "[data-sa='ph-add']")),
      });
    }
    function del(id) {
      const f = siteFind(draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      if (sitePhraseLocked(draft(), id)) { openRibbonBlocked({ pid, group: f.parent.name }); return; } // 분류의 마지막 문구면 기본을 비우고 지운다
      openSiteDeleteConfirm({
        pid, info: siteRowInfo(draft(), id),
        onConfirm: () => {
          const idx = idxIn(secEl, "ph-del", id);
          const r = siteRemove(draft(), id);
          if (!r.ok) {
            if (r.error === "ribbonDefault") { openRibbonBlocked({ pid, group: r.group }); return; }
            ctx.rerender(); ctx.toast(CHANGED, "warn"); return;
          }
          ctx.rerender({ focus: () => focusRowBtn(secEl, "ph-del", id, idx, "[data-sa='ph-add']") });
        },
      });
    }
    function setDefault(id) {
      const f = siteFind(draft(), id);
      const r = siteSetDefaultPhrase(draft(), id);
      if (!r.ok || !f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      ctx.say(`‘${f.row.text}’ 문구를 ${f.parent.name} 기본 문구로 설정했습니다.`);
      ctx.rerender({ focus: () => focusRowBtn(secEl, "ph-edit", id, -1, "[data-sa='ph-add']") });
    }
    const offClick = on(secEl, "click", "[data-sa]", (e, b) => {
      const a = b.dataset.sa;
      const id = b.dataset.id;
      if (a === "up" || a === "down") moveRow(ctx, b, a === "up" ? -1 : 1, "문구");
      else if (a === "grp") selectGroup(id);
      else if (a === "ph-add") add();
      else if (a === "ph-edit") edit(id);
      else if (a === "ph-del") del(id);
      else if (a === "ph-def") setDefault(id);
    });
    const offKey = dropRepeat(secEl);
    return () => { offClick(); offKey(); };
  },
});
