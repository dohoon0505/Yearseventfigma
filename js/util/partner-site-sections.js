/* ============================================================
   partner-site-sections.js — 전용 주문 사이트 관리의 구역 ① 기본 정보 · ② 신청인 선택지 · ⑦ 공개 상태
   (시안 X06-base · basic-edit · errors · people · people-none · people-left · first · closed · reopen-block · 브리프 2.4 ① ② ⑦).
   구역 약속은 js/pages/admin-partner-site.js 머리 주석이 정본이다. 버튼은 data-sa · 칸은 data-sb(이 구역이 bind 에서 secEl 에 위임).
   고치기는 data/partner-sites.js 작업본 도우미만 부른다(저장소에 쓰지 않는다 — 저장은 머리 줄 '저장').

   함께 쓰라고 내보내는 것(구역 ③ ~ ⑥ — util/partner-site-display.js 가 쓴다):
     moveRow(ctx, btn, delta, word)  위 · 아래 버튼 처리(끝 줄 aria-disabled · 이웃 줄을 옮겨 초점을 쥔 줄을 떼지 않는다 · 화면낭독기 한 마디 · ctx.changed())
                                      버튼 마크업은 moveButtons(id, name, i, n) — `data-sa="up"|"down"` `data-id` · 줄은 `[data-row="{id}"]` 이고
                                      같은 목록의 줄은 같은 부모 아래 형제여야 한다.
     focusRowBtn(secEl, sa, id, idx, fallbackSel)  다시 그린 뒤 초점 — 같은 줄 같은 버튼 → idx 자리 줄 → fallback(추가 버튼)
   ('을/를' 도우미는 data/partner-sites.js 의 siteEul 하나다.)
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { icon } from "../icons.js";
import { bindRadioGroup } from "./dialog.js";
import {
  SITE_REQUIRED, siteInactiveNote, siteAccountsNote, siteEul, siteSetField, siteSetStatus, siteSetCompanyAccount, siteAdd, siteUpdate, siteRemove,
  siteMove, siteFind, siteRowInfo, siteStatusBox, siteErrorText, siteImageOf,
} from "../data/partner-sites.js";
import { openCompanyForm, openDepartmentForm, openSiteDeleteConfirm, openCloseSite } from "./partner-site-dialogs.js";

const CHANGED = "그사이 목록이 변경되었습니다.";

/* ── 함께 쓰는 조각 ─────────────────────────────────────── */
const eulOf = siteEul; // 받침 · 조사 도우미는 data/partner-sites.js 한 곳
const putText = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
const putKey = (node, key, h) => { if (!node || node.dataset.k === key) return; node.dataset.k = key; setHTML(node, h); };

/** 위 · 아래 버튼 한 쌍(시안 people — 28px · 끝 줄 aria-disabled · 이름에 줄 이름). */
export const moveButtons = (id, name, i, n) => html`
  <span class="pst-ord">
    <button type="button" class="pst-mv" data-sa="up" data-id="${id}" aria-label="${name} 위로 이동" aria-disabled="${i === 0 ? "true" : "false"}">${icon("chevron-up", { size: 15 })}</button>
    <button type="button" class="pst-mv" data-sa="down" data-id="${id}" aria-label="${name} 아래로 이동" aria-disabled="${i === n - 1 ? "true" : "false"}">${icon("chevron-down", { size: 15 })}</button>
  </span>`;

/** 위 · 아래 — 작업본 순서를 바꾸고 DOM 은 **이웃 줄**을 옮긴다(누른 버튼의 줄을 떼지 않아 초점이 그 자리에 남는다 · X-4 규칙). */
export function moveRow(ctx, btn, delta, word) {
  if (!btn || btn.getAttribute("aria-disabled") === "true") return false;
  const id = btn.dataset.id;
  const row = btn.closest("[data-row]");
  const res = siteMove(ctx.draft(), id, delta);
  if (!res.ok) return false;
  if (row) {
    const other = delta < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (other && other.matches("[data-row]")) {
      if (delta < 0) row.parentNode.insertBefore(other, row.nextSibling);
      else row.parentNode.insertBefore(other, row);
    }
    const rows = [...row.parentNode.children].filter((r) => r.matches("[data-row]"));
    rows.forEach((r, i) => {
      const up = qs(r, ":scope [data-sa='up']");
      const dn = qs(r, ":scope [data-sa='down']");
      if (up) up.setAttribute("aria-disabled", i === 0 ? "true" : "false");
      if (dn) dn.setAttribute("aria-disabled", i === rows.length - 1 ? "true" : "false");
    });
  }
  const f = siteFind(ctx.draft(), id);
  const info = siteRowInfo(ctx.draft(), id);
  if (f && info) ctx.say(`‘${info.name}’ ${eulOf(word)} ${res.to + 1}번째로 이동했습니다.`);
  ctx.changed();
  return true;
}

/** 다시 그린 뒤 초점 — 같은 줄의 같은 버튼 → idx 자리 줄의 그 버튼(마지막이었으면 새 마지막) → fallback. */
export function focusRowBtn(secEl, sa, id, idx, fallbackSel) {
  const btns = qsa(secEl, `[data-sa='${sa}']`).filter((b) => b.dataset.id);
  return btns.find((b) => b.dataset.id === id)
    || (idx >= 0 && btns.length ? btns[Math.min(idx, btns.length - 1)] : null)
    || (fallbackSel ? qs(secEl, fallbackSel) : null);
}
const idxOf = (secEl, sa, id) => qsa(secEl, `[data-sa='${sa}']`).findIndex((b) => b.dataset.id === id);
/** 작은 창을 닫은 뒤(셸이 연 버튼으로 초점을 돌려준 다음) — 그 버튼이 다시 그려져 떨어졌을 때만 옮긴다. */
const refocusAfter = (ctx, pick) => () => { if (ctx.focusLost()) { const t = pick(); if (t) t.focus(); } };

/* ── 페이지 칸(라벨 · 입력 · 도움말 · 오류 줄) — 시안 basic · closed(라벨 위 · 칸 · 아래 눈 아이콘 도움말 · 오류는 도움말 자리) ── */
const fieldHtml = ({ id, key, label, req, help, control }) => html`
  <div class="pst-fld">
    <label class="pst-fld__k" for="${id}">${label}${req ? html`<span class="pst-req-mark" aria-hidden="true"> *</span>` : ""}</label>
    ${control}
    <p class="pst-fld__help" id="${id}-help">${icon("eye", { size: 12 })}<span>${help}</span></p>
    <p class="pst-fld__err" id="${id}-err" role="alert" hidden>${icon("alert-triangle", { size: 14 })}<span data-err="${key}"></span></p>
  </div>`;
/** 칸 하나의 오류 표시를 제자리에서(오류가 서면 도움말 자리를 오류 줄이 대신한다 — 시안 errors). */
function syncFieldErr(secEl, id, key, msg) {
  const input = qs(secEl, `#${id}`);
  const err = qs(secEl, `#${id}-err`);
  const help = qs(secEl, `#${id}-help`);
  if (!input || !err) return;
  putText(qs(err, `[data-err='${key}']`), msg);
  err.hidden = !msg;
  if (help) help.hidden = !!msg;
  input.classList.toggle("is-error", !!msg);
  input.setAttribute("aria-invalid", msg ? "true" : "false");
  input.setAttribute("aria-describedby", msg ? `${id}-err` : `${id}-help`);
}
/** 글 칸의 오류 글 — 글자 수 초과 · 닫음 안내 글 빔 같은 오류(errors)는 칸을 건드린 뒤(또는 저장을 누른 뒤),
 *  공개 필수의 빈 칸은 공개 중인 작업본에서 저장을 누른 뒤에만(닫힌 사이트는 비어도 저장된다 — 브리프 2.3). */
function fieldMsg(ctx, key, touched) {
  const chk = ctx.check();
  const e = chk.errors.find((x) => x.field === key && x.id == null);
  if (e && (touched || ctx.attempted())) return e.text;
  if (ctx.attempted() && ctx.draft().status === "OPEN" && chk.missing.some((m) => m.key === key)) return siteErrorText({ kind: "required", field: key });
  return "";
}

/* ══ ① 기본 정보 ══════════════════════════════════════════ */
const BASIC_FIELDS = [
  { key: "name", label: "사이트 이름", req: true, help: "사이트 표시 위치 · 홈 맨 위 · 브라우저 제목" },
  { key: "phone", label: "고객센터 번호", req: true, help: "사이트 표시 위치 · 전화 버튼 · 홈 맨 아래" },
  { key: "desc", label: "사이트 설명 한 줄", req: false, help: "사이트 표시 위치 · 홈 이름 아래" },
  { key: "hours", label: "배송 가능 시간 안내", req: false, help: "사이트 표시 위치 · 홈 · 신청하기 화면" },
];
const basicId = (ctx, key) => `pst-${ctx.pid}-b-${key}`;
const shareImg = (ctx) => {
  const im = siteImageOf(ctx.draft(), "share");
  return im ? html`<img src="${im.dataUrl}" alt="공유 그림" />` : html`<span>공유 그림 없음</span>`;
};

export const SECTION_BASIC = Object.freeze({
  key: "basic",
  previewTab: "home",
  head: () => ({ caption: "사이트 이름 · 설명 · 고객센터 번호 · 배송 가능 시간 안내 · 공유 미리보기" }),
  render(ctx) {
    const d = ctx.draft();
    const addr = ctx.view().address;
    return html`
      <div class="pst-grid2">
        ${BASIC_FIELDS.map((f) => fieldHtml({
          id: basicId(ctx, f.key), key: f.key, label: f.label, req: f.req, help: f.help,
          control: html`<input class="input pst-in" id="${basicId(ctx, f.key)}" data-sb="${f.key}" type="text" autocomplete="off"
            value="${d.basic[f.key] || ""}" aria-describedby="${basicId(ctx, f.key)}-help" />`,
        }))}
      </div>
      <div class="pst-note pst-note--info">${icon("info", { size: 16 })}<div>
        <b>배송 가능 시간은 안내 문구만 이 화면에서 수정할 수 있습니다.</b>
        <span>사이트의 배송일시 선택은 관리자 사이트의 접수 · 배송 영업시간 규칙을 따릅니다. 안내 문구가 실제 선택할 수 있는 시간과 일치하도록 입력해 주세요.</span>
      </div></div>
      <div class="pst-share">
        <span class="pst-share__k" id="pst-${ctx.pid}-share-k">공유할 때 표시되는 제목 · 설명 · 그림</span>
        <div class="pst-share__row">
          <div class="pst-share__img" data-sb-slot="shareimg">${shareImg(ctx)}</div>
          <div class="pst-share__card" aria-labelledby="pst-${ctx.pid}-share-k" role="group">
            <span class="pst-share__cap">메신저로 주소를 공유할 때 표시되는 미리보기</span>
            <b class="pst-share__name" data-sb-slot="sname">${d.basic.name || ""}</b>
            <span class="pst-share__desc" data-sb-slot="sdesc">${d.basic.desc || ""}</span>
            ${addr ? html`<span class="pst-share__addr">${addr}</span>` : ""}
          </div>
          <button type="button" class="btn btn-ghost pst-btn" data-sa="share-img">그림 교체</button>
        </div>
        <p class="pst-imgerr" role="alert" data-sb-slot="shareerr"></p>
      </div>`;
  },
  bind(ctx, secEl) {
    const t = ctx.local("basic");
    t.touched = t.touched || {};
    const offIn = on(secEl, "input", "[data-sb]", (e, el) => {
      const key = el.dataset.sb;
      siteSetField(ctx.draft(), key, el.value);
      t.touched[key] = true;
      ctx.changed();
    });
    const offClick = on(secEl, "click", "[data-sa='share-img']", async (e, btn) => {
      if (btn.getAttribute("aria-busy") === "true") return;
      btn.setAttribute("aria-busy", "true");
      const r = await ctx.pickImage("share");
      btn.removeAttribute("aria-busy");
      if (!secEl.isConnected) return;
      const err = qs(secEl, "[data-sb-slot='shareerr']");
      if (r.ok) {
        setHTML(qs(secEl, "[data-sb-slot='shareimg']"), shareImg(ctx));
        if (err) setHTML(err, html``);
        ctx.changed();
      } else if (r.kind !== "cancel" && err) {
        setHTML(err, html`${icon("alert-triangle", { size: 14 })}<span>${r.text}</span>`);
      }
    });
    const offKey = on(secEl, "keydown", "[data-sa]", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
    return () => { offIn(); offClick(); offKey(); };
  },
  sync(ctx, secEl) {
    const t = ctx.local("basic");
    const touched = t.touched || {};
    BASIC_FIELDS.forEach((f) => syncFieldErr(secEl, basicId(ctx, f.key), f.key, fieldMsg(ctx, f.key, touched[f.key])));
    const d = ctx.draft();
    putText(qs(secEl, "[data-sb-slot='sname']"), d.basic.name || "");
    putText(qs(secEl, "[data-sb-slot='sdesc']"), d.basic.desc || "");
  },
  focus(ctx, secEl, target) {
    const el = target === "name" || target === "phone" ? qs(secEl, `#${basicId(ctx, target)}`) : null;
    if (!el) return false;
    el.focus({ preventScroll: true });
    return true;
  },
});

/* ══ ② 신청인 선택지 ══════════════════════════════════════ */

function accountCell(ctx, co) {
  const st = ctx.states()[co.id] || { state: "none", level: "missing", text: "" };
  const msgId = `pst-${ctx.pid}-co-${co.id}-msg`;
  if (st.state === "ok") {
    return html`<span class="pst-acc__top"><span class="pst-acc__k">주문 접수 계정</span><b class="pst-acc__v">${st.account.label}</b><span class="pill pill--success">${st.account.status}</span></span>`;
  }
  if (st.state === "none" || st.state === "gone") {
    const opts = ctx.accounts();
    return html`
      <span class="pst-acc__top">
        <select class="select pst-acc__sel is-error" data-sb-acc="${co.id}" aria-label="${co.name} 주문 접수 거래처 계정" aria-invalid="true" aria-describedby="${msgId}"
          ${opts.length ? "" : "disabled"}>
          <option value="">계정을 선택하세요</option>
          ${opts.map((a) => html`<option value="${a.id}">${a.label}</option>`)}
        </select>
      </span>
      <p class="pst-acc__msg is-err" id="${msgId}" role="alert" data-co-msg="${co.id}">${st.text}</p>`;
  }
  /* 활성이 아님 — 저장 때부터 이어 둔 계정(호박 · 알리기만) / 새로 고른 계정(빨강 · 저장을 막는다) */
  return html`
    <span class="pst-acc__top"><b class="pst-acc__v">${st.account ? st.account.label : ""}</b><span class="pill pill--danger">${st.account ? st.account.word : ""}</span></span>
    <p class="pst-acc__msg ${st.level === "error" ? "is-err" : "is-warn"}" id="${msgId}" data-co-msg="${co.id}">${st.text}</p>`;
}
function companyRow(ctx, co, i, n) {
  return html`<li class="pst-row" data-row="${co.id}">
    ${moveButtons(co.id, co.name, i, n)}
    <span class="pst-row__name">${co.name}</span>
    <div class="pst-acc">${accountCell(ctx, co)}</div>
    <span class="pst-row__acts">
      <button type="button" class="tbl-edit pst-txtbtn" data-sa="co-edit" data-id="${co.id}" aria-label="${co.name} 수정">수정</button>
      <button type="button" class="tbl-del pst-txtbtn" data-sa="co-del" data-id="${co.id}" aria-label="${co.name} 삭제">삭제</button>
    </span>
  </li>`;
}
function deptRow(ctx, dp, i, n) {
  return html`<li class="pst-row" data-row="${dp.id}">
    ${moveButtons(dp.id, dp.name, i, n)}
    <span class="pst-row__name">${dp.name}</span>
    <span class="pst-row__acts">
      <button type="button" class="tbl-edit pst-txtbtn" data-sa="dp-edit" data-id="${dp.id}" aria-label="${dp.name} 수정">수정</button>
      <button type="button" class="tbl-del pst-txtbtn" data-sa="dp-del" data-id="${dp.id}" aria-label="${dp.name} 삭제">삭제</button>
    </span>
  </li>`;
}
/* 호박 상자 — 활성 계정에 이어진 회사가 남았는지에 따라 굵은 줄이 갈린다(siteInactiveNote). 지문은 그 굵은 줄까지(글이 바뀔 때만 쓴다). */
const hasInactive = (ctx) => ctx.check().warnings.some((w) => w.kind === "inactive");
const inactiveKey = (ctx) => (hasInactive(ctx) ? siteInactiveNote(ctx.states()).strong : "0");
const inactiveBox = (ctx) => {
  if (!hasInactive(ctx)) return html``;
  const n = siteInactiveNote(ctx.states());
  return html`<div class="pst-note pst-note--warn">${icon("alert-triangle", { size: 16 })}<div><b>${n.strong}</b><span>${n.text}</span></div></div>`;
};

export const SECTION_PEOPLE = Object.freeze({
  key: "people",
  previewTab: "who",
  head: () => ({ caption: "신청인이 처음 접속할 때 선택하는 회사와 부서" }),
  render(ctx) {
    const d = ctx.draft();
    const nc = d.companies.length;
    const nd = d.departments.length;
    const pid = ctx.pid;
    return html`
      <div class="pst-grp" role="group" aria-labelledby="pst-${pid}-co-t">
        <div class="pst-grp__hd">
          <h4 class="pst-grp__t" id="pst-${pid}-co-t">회사 ${nc}개</h4>
          <span class="pst-grp__cap">회사마다 주문 접수 거래처 계정을 선택합니다. 공통 구역에 연결된 계정만 선택할 수 있습니다.</span>
          <button type="button" class="btn btn-ghost pst-add" data-sa="co-add">${icon("plus", { size: 16 })}회사 추가</button>
        </div>
        ${ctx.accounts().length ? "" : html`<p class="pst-plain">${siteAccountsNote(pid)}</p>`}
        ${nc
          ? html`<ul class="pst-list" aria-labelledby="pst-${pid}-co-t">${d.companies.map((co, i) => companyRow(ctx, co, i, nc))}</ul>`
          : html`<p class="pst-empty">등록된 회사가 없습니다.</p>`}
        <div class="pst-live" role="status" data-sb-slot="inactive" data-k="${inactiveKey(ctx)}">${inactiveBox(ctx)}</div>
      </div>
      <div class="pst-grp" role="group" aria-labelledby="pst-${pid}-dp-t">
        <div class="pst-grp__hd">
          <h4 class="pst-grp__t" id="pst-${pid}-dp-t">부서 ${nd}개</h4>
          <span class="pst-grp__cap">모든 회사에 공통으로 적용됩니다</span>
          <button type="button" class="btn btn-ghost pst-add" data-sa="dp-add">${icon("plus", { size: 16 })}부서 추가</button>
        </div>
        ${nd
          ? html`<ul class="pst-list" aria-labelledby="pst-${pid}-dp-t">${d.departments.map((dp, i) => deptRow(ctx, dp, i, nd))}</ul>`
          : html`<p class="pst-empty">등록된 부서가 없습니다.</p>`}
      </div>`;
  },
  bind(ctx, secEl) {
    const pid = ctx.pid;
    const currentOf = (co) => {
      const st = ctx.states()[co.id];
      return st && st.account && st.state === "inactive" ? { id: st.account.id, label: st.account.label, word: st.account.word } : null;
    };
    function editCompany(id) {
      const f = siteFind(ctx.draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      const idx = idxOf(secEl, "co-edit", id);
      openCompanyForm({
        pid, company: f.row, accounts: ctx.accounts(), current: currentOf(f.row),
        onOk: (v) => {
          const r = siteUpdate(ctx.draft(), id, { name: v.name, clientId: v.clientId || null });
          if (!r.ok) return CHANGED;
          ctx.rerender();
          return true;
        },
        onClose: refocusAfter(ctx, () => focusRowBtn(secEl, "co-edit", id, idx, "[data-sa='co-add']")),
      });
    }
    function addCompany() {
      let newId = null;
      openCompanyForm({
        pid, accounts: ctx.accounts(),
        onOk: (v) => {
          const r = siteAdd(ctx.draft(), "company", { name: v.name, clientId: v.clientId || null });
          if (!r.ok) return CHANGED;
          newId = r.row.id;
          ctx.rerender();
          return true;
        },
        onClose: () => {
          const t = newId ? focusRowBtn(secEl, "co-edit", newId, -1, "[data-sa='co-add']") : (ctx.focusLost() ? qs(secEl, "[data-sa='co-add']") : null);
          if (t) t.focus();
        },
      });
    }
    function editDept(id) {
      const f = siteFind(ctx.draft(), id);
      if (!f) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      const idx = idxOf(secEl, "dp-edit", id);
      openDepartmentForm({
        pid, department: f.row,
        onOk: (v) => {
          const r = siteUpdate(ctx.draft(), id, { name: v.name });
          if (!r.ok) return CHANGED;
          ctx.rerender();
          return true;
        },
        onClose: refocusAfter(ctx, () => focusRowBtn(secEl, "dp-edit", id, idx, "[data-sa='dp-add']")),
      });
    }
    function addDept() {
      let newId = null;
      openDepartmentForm({
        pid,
        onOk: (v) => {
          const r = siteAdd(ctx.draft(), "department", { name: v.name });
          if (!r.ok) return CHANGED;
          newId = r.row.id;
          ctx.rerender();
          return true;
        },
        onClose: () => {
          const t = newId ? focusRowBtn(secEl, "dp-edit", newId, -1, "[data-sa='dp-add']") : (ctx.focusLost() ? qs(secEl, "[data-sa='dp-add']") : null);
          if (t) t.focus();
        },
      });
    }
    function askDelete(id, sa, addSel) {
      const info = siteRowInfo(ctx.draft(), id);
      if (!info) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
      let idx = -1;
      openSiteDeleteConfirm({
        pid, info,
        onConfirm: () => {
          idx = idxOf(secEl, sa, id); // 다시 그리기 **전에** 잰다
          const r = siteRemove(ctx.draft(), id);
          if (!r.ok) { ctx.rerender(); ctx.toast(CHANGED, "warn"); return; }
          ctx.rerender({ focus: () => focusRowBtn(secEl, sa, id, idx, addSel) });
        },
      });
    }
    const offClick = on(secEl, "click", "[data-sa]", (e, b) => {
      const a = b.dataset.sa;
      const id = b.dataset.id;
      if (a === "up" || a === "down") {
        const kind = siteFind(ctx.draft(), id)?.kind;
        moveRow(ctx, b, a === "up" ? -1 : 1, kind === "company" ? "회사" : "부서");
      } else if (a === "co-add") addCompany();
      else if (a === "co-edit") editCompany(id);
      else if (a === "co-del") askDelete(id, "co-del", "[data-sa='co-add']");
      else if (a === "dp-add") addDept();
      else if (a === "dp-edit") editDept(id);
      else if (a === "dp-del") askDelete(id, "dp-del", "[data-sa='dp-add']");
    });
    const offKey = on(secEl, "keydown", "[data-sa]", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
    /* 줄 안 계정 고르기(계정 없음 · 딸리지 않은 계정) — 고르는 동안에는 줄을 다시 그리지 않는다(화살표로 고르는 동안 change 가 거듭 온다 ·
       초점이 고르기 칸에 남는다). 줄 글 · 테두리만 sync 가 고친다. 초점이 떠나면 아래 focusout 이 그 칸만 이어진 줄 모양으로 바꾼다. */
    const offSel = on(secEl, "change", "[data-sb-acc]", (e, sel) => {
      siteSetCompanyAccount(ctx.draft(), sel.dataset.sbAcc, sel.value || null);
      ctx.changed();
    });
    /* 초점이 그 고르기를 떠나면(활성 계정을 골랐을 때) 그 줄의 계정 칸만 '이어진 줄' 모양으로 바꾼다(2026-12-03 2차 검토 — 예전엔 구역을
       다시 그릴 때까지 고르기 모양이 남았다). 화살표로 고르는 동안은 그대로 · 브라우저 창이 초점을 잃은 경우(Alt+Tab)는 그대로 둔다.
       마우스로 다른 버튼을 누르며 떠났으면 pointerup 다음 틱에 바꾼다(누르는 사이 줄 높이가 바뀌면 그 클릭이 사라진다 — X-4 와 같은 함정). */
    let pressed = false;
    let pending = null;
    const onDown = () => { pressed = true; };
    const onUp = () => { pressed = false; if (pending) { const p = pending; pending = null; setTimeout(p, 0); } };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    const settleRow = (coId) => {
      if (!secEl.isConnected) return;
      const sel = qs(secEl, `[data-sb-acc='${coId}']`);
      if (!sel || sel === document.activeElement) return;
      const st = ctx.states()[coId];
      const co = ctx.draft().companies.find((c) => c.id === coId);
      const cell = sel.closest(".pst-acc");
      if (!st || st.state !== "ok" || !co || !cell) return;
      setHTML(cell, accountCell(ctx, co));
    };
    const offOut = on(secEl, "focusout", "[data-sb-acc]", (e, sel) => {
      const id = sel.dataset.sbAcc;
      if (pressed) pending = () => settleRow(id);
      else settleRow(id);
    });
    return () => {
      offClick(); offKey(); offSel(); offOut();
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      pending = null;
    };
  },
  sync(ctx, secEl) {
    const states = ctx.states();
    qsa(secEl, "[data-sb-acc]").forEach((sel) => {
      const st = states[sel.dataset.sbAcc];
      const msg = qs(secEl, `[data-co-msg='${sel.dataset.sbAcc}']`);
      const bad = !st || st.state !== "ok";
      sel.classList.toggle("is-error", bad);
      sel.setAttribute("aria-invalid", bad ? "true" : "false");
      if (msg) {
        putText(msg, bad && st ? st.text : "");
        msg.hidden = !bad;
      }
    });
    putKey(qs(secEl, "[data-sb-slot='inactive']"), inactiveKey(ctx), inactiveBox(ctx));
  },
  focus(ctx, secEl, target) {
    let el = null;
    if (target && typeof target === "object" && target.clientId) {
      const co = ctx.draft().companies.find((c) => c.clientId === target.clientId);
      el = co ? qs(secEl, `[data-sa='co-edit'][data-id='${co.id}']`) : null;
    } else if (target === "companies") {
      el = qs(secEl, "[data-sb-acc]:not(:disabled)") || qs(secEl, "[data-sa='co-add']");
    } else if (target === "departments") el = qs(secEl, "[data-sa='dp-add']");
    if (!el) return false;
    el.focus({ preventScroll: true });
    return true;
  },
});

/* ══ ⑦ 공개 상태 ══════════════════════════════════════════ */
const STATUS_TOAST_CLOSED = "비공개로 변경했습니다. 저장하면 사이트가 비공개로 전환됩니다."; // 지은 글 — 확인만으로 닫힌 줄 알지 않게(브리프 2.3)
const stId = (ctx, k) => `pst-${ctx.pid}-st-${k}`;
function statusBoxHtml(ctx) {
  const local = ctx.local("status");
  const box = siteStatusBox(ctx.draft().status, ctx.check().missing, { saved: ctx.view().saved, blocked: !!local.blocked });
  if (!box) return { key: "none", h: html`` };
  const ic = box.tone === "danger" ? "alert-triangle" : "info";
  return {
    key: `${box.tone}|${box.strong}|${box.text}`,
    h: html`<div class="pst-note ${box.tone === "danger" ? "pst-note--err" : "pst-note--info"}">${icon(ic, { size: 16 })}<div><b>${box.strong}</b>${box.text ? html`<span>${box.text}</span>` : ""}</div></div>`,
  };
}
function reqListHtml(ctx) {
  const miss = new Set(ctx.check().missing.map((m) => m.key));
  return html`${SITE_REQUIRED.map((r) => {
    const m = miss.has(r.key);
    return html`<li class="pst-reqrow ${m ? "is-miss" : ""}">
      <span class="pst-reqrow__ic" aria-hidden="true">${icon(m ? "x" : "check", { size: 16 })}</span>
      <span class="pst-reqrow__l">${r.label}</span>
      <span class="pill ${m ? "pill--danger" : "pill--success"}">${m ? "미입력" : "입력 완료"}</span>
      ${m ? html`<button type="button" class="ptn-go" data-sa="fill" data-key="${r.key}" aria-label="${r.label} 입력하러 이동">입력하러 이동${icon("arrow-right", { size: 13 })}</button>` : ""}
    </li>`;
  })}`;
}
const reqKey = (ctx) => ctx.check().missing.map((m) => m.key).join(",");
function paintStatus(secEl, status) {
  qsa(secEl, "[data-sa-st]").forEach((b) => {
    const it = b.dataset.saSt === status;
    b.classList.toggle("is-on", it);
    b.setAttribute("aria-checked", it ? "true" : "false");
    b.tabIndex = it ? 0 : -1;
  });
}

export const SECTION_STATUS = Object.freeze({
  key: "status",
  previewTab: "closed",
  head: () => ({ caption: "공개 / 비공개" }),
  render(ctx) {
    const d = ctx.draft();
    const sb = statusBoxHtml(ctx);
    const open = d.status === "OPEN";
    return html`
      <div class="seg-pill pst-seg" role="radiogroup" aria-label="공개 상태">
        <button type="button" class="seg-pill__btn ${open ? "is-on" : ""}" role="radio" aria-checked="${open ? "true" : "false"}" data-sa-st="OPEN">공개</button>
        <button type="button" class="seg-pill__btn ${open ? "" : "is-on"}" role="radio" aria-checked="${open ? "false" : "true"}" data-sa-st="CLOSED">비공개</button>
      </div>
      <div class="pst-live" role="status" id="${stId(ctx, "box")}" data-sb-slot="stbox" data-k="${sb.key}">${sb.h}</div>
      ${fieldHtml({
        id: stId(ctx, "cl"), key: "closedMessage", label: "비공개 안내 문구", req: true, help: "사이트 표시 위치 · 비공개 사이트 화면",
        control: html`<textarea class="textarea pst-ta" id="${stId(ctx, "cl")}" data-sb="closedMessage" rows="2" aria-describedby="${stId(ctx, "cl")}-help">${d.closedMessage || ""}</textarea>`,
      })}
      <div class="pst-reqbox" role="group" aria-labelledby="${stId(ctx, "req-t")}">
        <b class="pst-reqbox__t" id="${stId(ctx, "req-t")}">공개하려면 필요한 항목</b>
        <ul class="pst-reqlist" data-sb-slot="req" data-k="${reqKey(ctx)}">${reqListHtml(ctx)}</ul>
      </div>`;
  },
  bind(ctx, secEl) {
    const pid = ctx.pid;
    const local = ctx.local("status");
    local.touched = local.touched || false;
    const group = bindRadioGroup(secEl, {
      item: "[data-sa-st]",
      selClass: "is-on",
      onPick: (btn) => {
        const want = btn.dataset.saSt;
        if (want === "OPEN") {
          const r = siteSetStatus(pid, ctx.draft(), "OPEN");
          if (!r.ok) {
            /* 필수가 비었다(시안 reopen-block) — 고르기는 '닫음' 에 머물고 상자가 빈 항목 이름을 말한다. 누름은 받되 값은 바꾸지 않는다 */
            paintStatus(secEl, "CLOSED");
            local.blocked = true;
            btn.setAttribute("aria-describedby", stId(ctx, "box"));
            ctx.changed();
            return;
          }
          local.blocked = false;
          ctx.changed();
          return;
        }
        /* '닫음' — 확인 창(안내 글이 있으면 그 글 · 비었으면 창 안 입력 칸)을 지나 작업본만 바꾼다(저장해야 닫힌다 · 명세 6.12) */
        openCloseSite({
          pid,
          message: ctx.draft().closedMessage,
          onConfirm: (msg) => {
            const r = siteSetStatus(pid, ctx.draft(), "CLOSED", { message: msg });
            if (!r.ok) { paintStatus(secEl, ctx.draft().status); ctx.changed(); return; }
            const ta = qs(secEl, `#${stId(ctx, "cl")}`);
            if (ta && ta.value !== ctx.draft().closedMessage) ta.value = ctx.draft().closedMessage;
            local.blocked = false;
            /* 저장본이 이미 닫혀 있으면 저장으로 닫힐 것이 없다 — 토스트를 띄우지 않는다(2026-12-03 2차 검토) */
            if (ctx.saved().status === "OPEN") ctx.toast(STATUS_TOAST_CLOSED);
            ctx.changed();
          },
          onCancel: () => { paintStatus(secEl, ctx.draft().status); },
        });
      },
    });
    const offIn = on(secEl, "input", "[data-sb='closedMessage']", (e, ta) => {
      siteSetField(ctx.draft(), "closedMessage", ta.value);
      local.touched = true;
      ctx.changed();
    });
    const offClick = on(secEl, "click", "[data-sa='fill']", (e, b) => {
      const r = SITE_REQUIRED.find((x) => x.key === b.dataset.key);
      if (r) ctx.go(r.section, r.field);
    });
    const offKey = on(secEl, "keydown", "[data-sa]", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
    return () => { group.off(); offIn(); offClick(); offKey(); };
  },
  sync(ctx, secEl) {
    const local = ctx.local("status");
    if (!ctx.check().missing.length) local.blocked = false;
    const sb = statusBoxHtml(ctx);
    putKey(qs(secEl, "[data-sb-slot='stbox']"), sb.key, sb.h);
    const openBtn = qs(secEl, "[data-sa-st='OPEN']");
    if (openBtn && !local.blocked) openBtn.removeAttribute("aria-describedby");
    const list = qs(secEl, "[data-sb-slot='req']");
    const had = list && list.contains(document.activeElement);
    putKey(list, reqKey(ctx), reqListHtml(ctx));
    if (had && !list.contains(document.activeElement)) { const t = qs(secEl, `#${stId(ctx, "req-t")}`); if (t) { t.tabIndex = -1; t.focus(); } }
    syncFieldErr(secEl, stId(ctx, "cl"), "closedMessage", fieldMsg(ctx, "closedMessage", local.touched));
  },
});
