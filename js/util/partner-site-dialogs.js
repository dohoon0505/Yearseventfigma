/* ============================================================
   partner-site-dialogs.js — 전용 주문 사이트 관리(제휴기업 화면의 기업별 구역 · 시안 X-6)의 작은 창.
   모두 공용 작은 창 규격(util/dialog.js openDialog · .dlg-*) · 폭 520 · 에어브로 = 제휴기업 이름(그 창이 어느 화면 것인지 — X-5 선례).
   패널 클래스는 X-5 의 PARTNER_PANEL(.modal-panel--partner — 상한 calc(100vh - 48px) · 본문 문단 .ptn-dtext)에
   이 화면 몫 SITE_PANEL_EXTRA(.modal-panel--psite)를 더한다. 창 전용 CSS 는 css/pages/admin-partner-site.css 아래쪽 '작은 창' 블록.

   ⚠️ 이 화면의 작은 창은 **저장소에 쓰지 않는다**(저장 = 머리 줄 '저장' 한 번 · data/partner-sites.js 머리 주석).
      주 버튼('확인' · '사이트 닫기' · '삭제')은 작업본 도우미를 부르는 화면 콜백(onOk · onConfirm)만 부른다.
   ⚠️ 스택될 수 있으니 핸들을 화면의 단일 슬롯에 담지 말 것(CLAUDE.md).

   - openRevertConfirm(o)      되돌리기 확인(시안 X06-revert) — 빨간 '되돌리기'
   - openLeaveConfirm(o)       떠날 때 알림(X06-leave) — '변경 사항 버리고 이동' / '계속 수정'(util/leave-guard.js 의 ask 짝)
   - openCloseSite(o)          사이트 닫기 확인 — 안내 글이 있으면 그 글(X06-close-confirm) · 비었으면 입력 칸(X06-close-nomsg)
   - openSiteDeleteConfirm(o)  삭제 확인 — 모든 줄 종류 공용(X06-faq-del 꼴 · 체크 게이트 없음 · 저장 전까지 되돌릴 수 있다)
   - openSiteRowForm(o)        줄 추가 · 수정 창의 공용 틀(칸 · 글자 수 · 오류 줄 · 푸터 막힘 · 창 안 삭제 버튼) — 진열 · 질문 · 문구 창도 이것으로
   - openCompanyForm(o)        회사 선택지 추가 · 수정(이름 + 주문을 받을 계정)
   - openDepartmentForm(o)     부서 추가 · 수정(이름)
   - openUnlinkBlocked(o)      끊을 수 없는 계정(X-5 시안 X05-cut-no — 저장된 회사 선택지가 쓰는 계정)
   ============================================================ */
import { html, on, qs, qsa, setHTML } from "../dom.js";
import { icon } from "../icons.js";
import { openDialog, dlgActions, dlgRow, linkReason } from "./dialog.js";
import { PARTNER_PANEL } from "./partner-dialogs.js";
import {
  SITE_FIELD, SITE_ROW_FIELDS, SITE_KIND, siteRowCheck, siteDeleteText, siteErrorText, siteAccountsNote, charLen, SITE_MAX, siteEul,
} from "../data/partner-sites.js";
import { partnerName } from "../data/partners.js";

/** 이 화면 작은 창의 패널 클래스(X-5 스코프 + 이 화면 스코프). */
export const SITE_PANEL = `${PARTNER_PANEL} modal-panel--psite`;
const WIDTH = 520;
let seq = 0;

const dropRepeat = (p, sel) => on(p, "keydown", sel, (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });

/* ── 되돌리기 확인 (X06-revert) ──
   openRevertConfirm({ pid, onConfirm, onClose }) — onConfirm 은 창을 닫은 **뒤**(셸이 연 버튼으로 초점을 돌려준 다음). */
export function openRevertConfirm({ pid, onConfirm, onClose } = {}) {
  const d = openDialog({
    width: WIDTH,
    panelClass: SITE_PANEL,
    eyebrow: partnerName(pid),
    title: "마지막으로 저장한 내용으로 복원",
    bodyClass: "ptn-dbody",
    body: html`<p class="ptn-dtext">마지막으로 저장한 내용으로 복원합니다. 저장하지 않은 변경 사항은 사라집니다.</p>`,
    actions: dlgActions({ ok: "복원", okClass: "hm-btn--danger" }),
    onClose,
  });
  on(d.panel, "click", "[data-action='ok']", () => { d.close(); if (onConfirm) onConfirm(); });
  dropRepeat(d.panel, "[data-action='ok']");
  return d;
}

/* ── 떠날 때 알림 (X06-leave) ──
   openLeaveConfirm({ pid, onGo, onStay }) — util/leave-guard.js 의 ask(go, stay) 를 그대로 잇는다.
   '변경 사항 버리고 이동' → onGo()(가려던 곳으로 — 라우터가 화면을 걷으며 이 창을 닫는다) · '계속 수정' · ✕ · ESC → onStay().
   ⚠️ onGo 를 **창을 닫기 전에** 부른다 — 닫으면 onClose 가 onStay 를 불러 leave-guard 가 '남음' 으로 결정해 버린다.
   ⚠️ dlgActions 의 보조 버튼은 data-action="close"(닫기)라 버튼 둘을 손으로 짠다. */
export function openLeaveConfirm({ pid, onGo, onStay } = {}) {
  let went = false;
  const d = openDialog({
    width: WIDTH,
    panelClass: SITE_PANEL,
    eyebrow: partnerName(pid),
    title: "저장하지 않은 변경 사항이 있습니다",
    bodyClass: "ptn-dbody",
    body: html`<p class="ptn-dtext">저장하지 않은 변경 사항이 있습니다. 이 화면을 떠나면 변경 사항이 사라집니다.</p>`,
    actions: html`
      <button type="button" class="hm-btn hm-btn--secondary" data-leave="go">변경 사항 버리고 이동</button>
      <button type="button" class="hm-btn hm-btn--primary" data-action="close">계속 수정</button>`,
    onClose: () => { if (!went && onStay) onStay(); },
  });
  on(d.panel, "click", "[data-leave='go']", () => {
    went = true;
    if (onGo) onGo();
    if (d.panel.isConnected) d.close();
  });
  dropRepeat(d.panel, "[data-leave='go'], [data-action='close']");
  return d;
}

/* ── 사이트 닫기 확인 (X06-close-confirm · X06-close-nomsg) ──
   openCloseSite({ pid, message, onConfirm(message), onCancel })
     message     지금 작업본의 닫음 안내 글 — 공백뿐이 아니면 그 글을 회색 안내 면에 보이고(입력 칸 없음),
                 비었으면 창 안에 입력 칸(필수 · 글자 수 SITE_MAX.closedMessage)을 둔다.
     onConfirm   '사이트 닫기' — 창을 닫은 뒤 · 인자 = 방문자에게 보일 글(입력 칸이 있었으면 그 글)
     onCancel    취소 · ✕ · ESC(화면이 고르기를 '공개' 로 되돌린다)
   입력 칸의 오류 줄은 칸을 수정한 뒤부터(이 코드 규약 — 연 순간에는 푸터 빨간 힌트만 · 시안은 연 순간부터 · 브리프 2.3).
   안내 면은 공용 회색 .dlg-note(시안의 파란 면은 공용에 짝이 없다 — 새 모양을 만들지 않는다). */
const CLOSE_HINT = "안내 문구를 입력하면 비공개로 전환할 수 있습니다.";
export function openCloseSite({ pid, message = "", onConfirm, onCancel } = {}) {
  const n = ++seq;
  const inId = `pst-cm-${n}`;
  const hasMsg = !!String(message || "").trim();
  let confirmed = false;
  let touched = false;
  const max = SITE_MAX.closedMessage;
  const d = openDialog({
    width: WIDTH,
    panelClass: SITE_PANEL,
    eyebrow: partnerName(pid),
    title: "비공개 전환",
    bodyClass: "ptn-dbody",
    body: html`
      <p class="ptn-dtext">사이트를 비공개로 전환하면 방문자에게는 입력한 안내 문구만 표시되고 신청을 접수하지 않습니다.</p>
      ${hasMsg
        ? html`<div class="dlg-note pst-dquote">${icon("info", { size: 16 })}<span>방문자에게 표시할 문구 · ‘${message}’</span></div>`
        : html`<div class="dlg-frows">${dlgRow({
            k: "비공개 안내 문구", req: true, htmlFor: inId, top: true,
            v: fieldBox({ k: "cm", max, control: html`<input class="ord-in" id="${inId}" type="text" autocomplete="off" />` }),
          })}</div>`}`,
    hint: hasMsg ? "" : CLOSE_HINT,
    hintBlock: !hasMsg,
    actions: dlgActions({ ok: "비공개 전환", okClass: "hm-btn--danger", disabled: !hasMsg }),
    onClose: () => { if (!confirmed && onCancel) onCancel(); },
  });
  const p = d.panel;
  const ok = qs(p, "[data-action='ok']");
  const input = hasMsg ? null : qs(p, `#${inId}`);
  const kit = fieldKit(p);
  const hintEl = kit.$("dlghint");
  function sync() {
    if (!input) return;
    const v = input.value;
    const len = charLen(v.trim());
    const empty = !v.trim();
    const over = len > max;
    const msg = empty ? siteErrorText({ kind: "closedRequired" }) : over ? siteErrorText({ kind: "tooLong", field: "closedMessage", max }) : "";
    kit.syncField({ k: "cm", el: input, msg: touched ? msg : "", len, max, footFor: true, hintEl });
    ok.disabled = empty || over;
    d.setHint(empty ? CLOSE_HINT : over ? `${siteEul(SITE_FIELD.closedMessage.word)} ${max}자 이내로 줄이면 비공개로 전환할 수 있습니다.` : "", empty || over);
    linkReason(input, hintEl, empty || over);
  }
  if (input) {
    on(p, "input", `#${inId}`, () => { touched = true; sync(); });
    on(p, "keydown", `#${inId}`, (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      if (!ok.disabled) ok.click();
    });
    sync();
    input.focus(); // 첫 초점은 입력 칸(막힌 이유가 그 칸이다 — X-5 잇기 창 선례)
  }
  on(p, "click", "[data-action='ok']", () => {
    if (ok.disabled) return;
    const msg = input ? input.value : message;
    if (!String(msg).trim()) return;
    confirmed = true;
    d.close();
    if (onConfirm) onConfirm(msg);
  });
  dropRepeat(p, "[data-action='ok']");
  return d;
}

/* ── 삭제 확인 (X06-faq-del 꼴 — 모든 줄 종류 공용) ──
   openSiteDeleteConfirm({ pid, info, onConfirm, onClose })
     info       data/partner-sites.js siteRowInfo(draft, id) 결과({ kind, name, sections, items }) — 글은 siteDeleteText(info) 한 곳
     onConfirm  창을 닫은 **뒤**(셸이 연 버튼으로 초점을 돌려준 다음 — 화면이 순번을 다시 그리기 전에 재고 작업본에서 뺀다)
   제목 = '{낱말} 삭제'(진열 줄은 '진열에서 빼기') · 빨간 주 버튼 같은 글 · 체크 게이트 없음(저장 전까지 되돌리기로 되살릴 수 있다 — 시안). */
export function openSiteDeleteConfirm({ pid, info, onConfirm, onClose } = {}) {
  const word = (SITE_KIND[info && info.kind] || {}).word || "";
  const label = info && info.kind === "item" ? "진열 제외" : `${word} 삭제`;
  const d = openDialog({
    width: WIDTH,
    panelClass: SITE_PANEL,
    eyebrow: partnerName(pid),
    title: label,
    bodyClass: "ptn-dbody",
    body: html`<p class="ptn-dtext">${siteDeleteText(info)}</p>`,
    actions: dlgActions({ ok: label, okClass: "hm-btn--danger" }),
    onClose,
  });
  on(d.panel, "click", "[data-action='ok']", () => { d.close(); if (onConfirm) onConfirm(); });
  dropRepeat(d.panel, "[data-action='ok']");
  return d;
}

/* ── 끊을 수 없는 계정 (X-5 시안 X05-cut-no) ──
   openUnlinkBlocked({ pid, account, onGo, onClose }) — '전용 주문 사이트 관리로 가기' → 창을 닫은 뒤 onGo()(같은 화면 아래 신청인 선택지로).
   버튼 둘을 손으로 짠다('닫기' 보조 · 주 버튼). */
export function openUnlinkBlocked({ pid, account, onGo, onClose } = {}) {
  let go = false;
  const d = openDialog({
    width: WIDTH,
    panelClass: SITE_PANEL,
    eyebrow: partnerName(pid),
    title: `연결을 해제할 수 없는 계정 · ${account ? account.label : ""}`,
    bodyClass: "ptn-dbody",
    body: html`<p class="ptn-dtext">전용 주문 사이트의 회사 선택지가 이 계정으로 주문을 전달하고 있어 연결을 해제할 수 없습니다. 전용 주문 사이트 관리에서 회사 선택지를 먼저 변경해 주세요.</p>`,
    actions: html`
      <button type="button" class="hm-btn hm-btn--secondary" data-action="close">닫기</button>
      <button type="button" class="hm-btn hm-btn--primary" data-ub="go">전용 주문 사이트 관리로 가기</button>`,
    onClose: () => {
      if (onClose) onClose();
      if (go && onGo) onGo();
    },
  });
  on(d.panel, "click", "[data-ub='go']", () => { go = true; d.close(); });
  dropRepeat(d.panel, "[data-ub='go']");
  return d;
}

/* ── 칸 조각(X-5 partner-dialogs 의 fieldBox · fieldKit 과 같은 꼴 — 그 둘은 export 되지 않아 여기 같은 모양으로 둔다) ── */
const fieldBox = ({ k, control, helpId, help, max }) => html`
  <div class="dlg-fld">
    ${control}
    <div class="dlg-fld__meta" data-slot="${k}-meta">
      ${help ? html`<span class="dlg-fld__help" id="${helpId}" data-slot="${k}-help">${help}</span>` : ""}
      <span class="dlg-fld__err" role="alert" data-slot="${k}-err" hidden></span>
      ${max ? html`<span class="dlg-fld__cnt" data-slot="${k}-cnt">0/${max}</span>` : ""}
    </div>
  </div>`;

function fieldKit(p) {
  const $ = (slot) => qs(p, `[data-slot='${slot}']`);
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  const describe = (field, id, yes) => {
    if (!id) return;
    const ids = (field.getAttribute("aria-describedby") || "").split(/\s+/).filter((x) => x && x !== id);
    if (yes) ids.unshift(id);
    if (ids.length) field.setAttribute("aria-describedby", ids.join(" "));
    else field.removeAttribute("aria-describedby");
  };
  function syncField({ k, el, msg, len = 0, max = 0, footFor = false, hintEl }) {
    const show = !!msg;
    const errEl = $(`${k}-err`);
    const helpEl = $(`${k}-help`);
    const cnt = $(`${k}-cnt`);
    if (!errEl) return;
    put(errEl, msg);
    errEl.hidden = !show;
    if (helpEl) helpEl.hidden = show;
    el.classList.toggle("is-bad", show);
    if (cnt) { put(cnt, `${len}/${max}`); cnt.classList.toggle("is-over", len > max); }
    const meta = $(`${k}-meta`);
    if (meta) meta.hidden = !show && (!helpEl || helpEl.hidden) && !cnt;
    linkReason(el, errEl, show);
    if (hintEl) linkReason(el, hintEl, show && footFor);
    if (helpEl) describe(el, helpEl.id, !show);
  }
  return { $, put, syncField };
}

/* ── 줄 추가 · 수정 창의 공용 틀 ──
   openSiteRowForm({
     pid, kind,               kind = SITE_ROW_FIELDS 의 키(company · department · category · section · item · faq · phrase) — 글 칸 검사는 siteRowCheck(kind)
     title,                   창 제목(예 '회사 추가' · '부서 수정')
     values,                  처음 값 { [자료 칸]: 값 } — 수정이면 그 줄 값
     fields: [{               차례대로 dlgRow 한 줄씩
       key,                   자료 칸(SITE_ROW_FIELDS[kind] 의 키면 필수 · 한도 · 오류 글은 그 표에서 · 아니면 type 이 정한다)
       label, type,           "text"(기본) · "textarea"(내용만큼 자람) · "select"(options) · "check"(체크 한 줄 — label 이 체크 글)
       help, placeholder,     칸 아래 도움말 · 자리표시
       options,               select: [{ value, label, disabled? }] — value "" 은 '고르지 않음'
       disabled,              칸 잠금(select 의 후보가 없을 때 등) · why — 잠긴 까닭(도움말 자리에 보인다)
     }],
     top,                     (선택) 칸 위에 둘 Html(파란 안내 상자 · 상품 고르기 목록 등 — 창이 다시 그리지 않는다)
     after,                   (선택) 칸 아래에 둘 Html(상품 싣기 창의 파란 안내 상자)
     okLabel = "확인",
     validate(values) → { key, text } | null   (선택) 글 칸 밖의 막힘(상품을 고르지 않음 등) — 푸터가 말한다 · key 칸에 오류 줄
     onOk(values, d) → true | string            작업본에 쓴다. true 면 창을 닫는다 · 글이면 창을 두고 빨간 상자로 말한다
     deleteLabel, onDelete()                     (선택) 수정 창 안 삭제 버튼(X-3 '규칙 삭제' 선례) — 창을 닫은 뒤 onDelete(화면이 삭제 확인 창을 연다)
     onClose, onInput(values, d)                 (선택) 칸 값이 바뀔 때(창 안의 다른 조각을 고칠 때 — 상품 싣기 창의 이름 칸 채우기 등)
   }) → { panel, close, setHint, values(), setValue(key, v) }
   규칙: 입력 중 창을 다시 그리지 않는다(오류 줄 · 글자 수 · 푸터 · 주 버튼 잠금만 제자리에서) · maxlength 를 걸지 않는다(넘치게 입력되고
   글자 수가 빨개지며 잠긴다 — X-4 · X-5) · 오류 줄은 그 칸을 수정한 뒤부터(또는 주 버튼을 누른 뒤) · 첫 초점은 첫 칸. */
export function openSiteRowForm(o = {}) {
  const { pid, kind, title, fields = [], okLabel = "확인", validate, onOk, deleteLabel, onDelete, onClose, onInput, top, after } = o;
  const n = ++seq;
  const spec = SITE_ROW_FIELDS[kind] || {};
  const values = { ...(o.values || {}) };
  const touched = {};
  let tried = false;
  let deleting = false;
  const idOf = (k) => `pst-f${n}-${k}`;
  const maxOf = (k) => (spec[k] ? SITE_FIELD[spec[k].field].max : 0);
  const reqOf = (k, f) => (spec[k] ? spec[k].req : !!f.req);

  const control = (f) => {
    const id = idOf(f.key);
    const v = values[f.key];
    if (f.type === "textarea") {
      return html`<textarea class="ord-in pst-din-ta" id="${id}" data-fk="${f.key}" rows="3" placeholder="${f.placeholder || ""}">${v == null ? "" : String(v)}</textarea>`;
    }
    if (f.type === "select") {
      return html`<select class="ord-in pst-din-sel" id="${id}" data-fk="${f.key}" ${f.disabled ? "disabled" : ""}>
        ${(f.options || []).map((op) => html`<option value="${op.value}" ${String(op.value) === String(v ?? "") ? "selected" : ""} ${op.disabled ? "disabled" : ""}>${op.label}</option>`)}
      </select>`;
    }
    if (f.type === "check") {
      return html`<button type="button" class="dlg-check ${v ? "is-on" : ""}" role="checkbox" aria-checked="${v ? "true" : "false"}" id="${id}" data-fk="${f.key}">
        <span class="dlg-check__box" aria-hidden="true"></span><span>${f.label}</span></button>`;
    }
    return html`<input class="ord-in" id="${id}" data-fk="${f.key}" type="text" autocomplete="off" value="${v == null ? "" : String(v)}" placeholder="${f.placeholder || ""}" />`;
  };
  const row = (f) => {
    if (f.type === "check") return html`<div class="pst-dcheckrow">${control(f)}</div>`;
    const helpId = f.help || f.why ? `${idOf(f.key)}-help` : "";
    return dlgRow({
      k: f.label, req: reqOf(f.key, f), htmlFor: idOf(f.key), top: true,
      v: fieldBox({ k: `f-${f.key}`, max: maxOf(f.key), helpId, help: f.why || f.help || "", control: control(f) }),
    });
  };

  const d = openDialog({
    width: WIDTH,
    panelClass: SITE_PANEL,
    eyebrow: partnerName(pid),
    title,
    bodyClass: "ptn-dbody",
    body: html`
      ${top || ""}
      <div class="dlg-frows">${fields.map(row)}</div>
      ${after || ""}
      ${onDelete ? html`<div class="pst-ddel"><button type="button" class="hm-btn hm-btn--secondary pst-ddel__btn" data-rf="del">${icon("trash2", { size: 15 })}${deleteLabel || "삭제"}</button></div>` : ""}
      <div class="dlg-box dlg-box--err" role="alert" data-slot="fail" hidden></div>`,
    hint: "",
    actions: dlgActions({ ok: okLabel }),
    onClose: () => {
      if (onClose) onClose();
      if (deleting && onDelete) onDelete();
    },
  });
  const p = d.panel;
  const kit = fieldKit(p);
  const ok = qs(p, "[data-action='ok']");
  const hintEl = kit.$("dlghint");
  const fail = kit.$("fail");
  const elOf = (k) => qs(p, `#${idOf(k)}`);
  const readOne = (f) => {
    const el = elOf(f.key);
    if (!el) return;
    if (f.type === "check") values[f.key] = el.getAttribute("aria-checked") === "true";
    else if (f.type === "select") values[f.key] = el.value || null;
    else values[f.key] = el.value;
  };
  const growAll = () => qsa(p, "textarea.pst-din-ta").forEach((ta) => { ta.style.height = "auto"; ta.style.height = `${ta.scrollHeight + 2}px`; });

  function sync() {
    fields.forEach(readOne);
    const res = siteRowCheck(kind, values);
    const extra = validate ? validate(values) : null;
    const errOf = (k) => res.errors.find((e) => e.key === k) || (extra && extra.key === k ? { text: extra.text } : null);
    let first = null;
    fields.forEach((f) => {
      if (f.type === "check") return;
      const e = errOf(f.key);
      if (e && !first) first = e;
      const el = elOf(f.key);
      if (!el) return;
      const show = !!e && (touched[f.key] || tried || (e.kind === "tooLong"));
      kit.syncField({ k: `f-${f.key}`, el, msg: show ? e.text : "", len: res.lens[f.key] || 0, max: maxOf(f.key), footFor: e === first, hintEl });
    });
    if (extra && (!first || extra.lead)) first = extra; // lead: 글 칸보다 먼저 말할 막힘(상품 싣기 창 '상품을 고르지 않음')
    ok.disabled = !!first;
    d.setHint(first ? first.text : "", !!first);
    return !first;
  }

  on(p, "input", "[data-fk]", (e, t) => {
    touched[t.dataset.fk] = true;
    if (t.tagName === "TEXTAREA") growAll();
    fail.hidden = true;
    sync();
    if (onInput) onInput(values, api);
  });
  on(p, "change", "select[data-fk]", (e, t) => { touched[t.dataset.fk] = true; sync(); if (onInput) onInput(values, api); });
  on(p, "click", "button[data-fk]", (e, t) => {
    const on2 = t.getAttribute("aria-checked") !== "true";
    t.setAttribute("aria-checked", on2 ? "true" : "false");
    t.classList.toggle("is-on", on2);
    sync();
    if (onInput) onInput(values, api);
  });
  on(p, "keydown", "button[data-fk]", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  on(p, "keydown", "input[data-fk]", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    ok.click();
  });
  on(p, "click", "[data-action='ok']", () => {
    tried = true;
    if (!sync()) return;
    const r = onOk ? onOk({ ...values }, api) : true;
    if (r === true) { d.close(); return; }
    if (typeof r === "string" && r) {
      setHTML(fail, html`<b class="dlg-box__t">반영하지 못했습니다.</b><p class="dlg-box__b">${r}</p>`);
      fail.hidden = false;
      fail.scrollIntoView({ block: "nearest" });
    }
  });
  on(p, "click", "[data-rf='del']", () => { deleting = true; d.close(); });
  dropRepeat(p, "[data-action='ok'], [data-rf='del']");

  const api = {
    panel: p, close: d.close, setHint: d.setHint,
    values: () => { fields.forEach(readOne); return { ...values }; },
    /** 칸 값을 바깥에서 바꾼다(그 칸만 · 입력 중인 칸이면 커서를 끝으로) — 상품 싣기 창이 이름 칸을 채울 때 */
    setValue(k, v) {
      const el = elOf(k);
      if (!el) return;
      if (el.tagName === "BUTTON") { el.setAttribute("aria-checked", v ? "true" : "false"); el.classList.toggle("is-on", !!v); }
      else el.value = v == null ? "" : String(v);
      sync();
    },
    sync,
  };
  growAll();
  sync();
  const firstEl = fields.length ? elOf(fields[0].key) : null;
  if (firstEl && !firstEl.disabled) firstEl.focus();
  return api;
}

/* ── 회사 추가 · 수정 ──
   openCompanyForm({ pid, company, accounts, current, onOk, onClose })
     company   null 이면 추가 · 작업본의 회사 줄이면 수정
     accounts  siteAccountChoices(pid) — 새로 고를 수 있는 계정(활성만)
     current   수정 창에서 지금 이어진 계정이 활성이 아니면 { id, label, word } — 그 값을 지키도록 선택지 맨 위에 '(탈퇴)' 꼴로 남긴다
     onOk({ name, clientId }) → true | string — 삭제는 창 안이 아니라 줄의 '삭제'(시안 people) */
export function openCompanyForm({ pid, company = null, accounts = [], current = null, onOk, onClose } = {}) {
  const none = !accounts.length && !current;
  const options = [
    { value: "", label: "계정을 선택하세요" },
    ...(current ? [{ value: current.id, label: `${current.label} · ${current.word}` }] : []),
    ...accounts.filter((a) => !current || a.id !== current.id).map((a) => ({ value: a.id, label: a.label })),
  ];
  return openSiteRowForm({
    pid, kind: "company",
    title: company ? "회사 수정" : "회사 추가",
    values: { name: company ? company.name : "", clientId: company ? company.clientId || "" : "" },
    fields: [
      { key: "name", label: "회사 이름", placeholder: "신청인이 선택할 회사 이름" },
      {
        key: "clientId", label: "주문 접수 계정", type: "select", options, disabled: none,
        why: none ? siteAccountsNote(pid) : "",
        help: "공통 구역에 연결된 계정 가운데 활성 계정만 선택할 수 있습니다.",
      },
    ],
    okLabel: "확인",
    onOk,
    onClose,
  });
}

/* ── 부서 추가 · 수정 ── openDepartmentForm({ pid, department, onOk, onClose }) — 삭제는 줄의 '삭제' */
export function openDepartmentForm({ pid, department = null, onOk, onClose } = {}) {
  return openSiteRowForm({
    pid, kind: "department",
    title: department ? "부서 수정" : "부서 추가",
    values: { name: department ? department.name : "" },
    fields: [{ key: "name", label: "부서 이름", placeholder: "예) 영업1팀" }],
    okLabel: "확인",
    onOk,
    onClose,
  });
}
