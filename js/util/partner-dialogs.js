/* ============================================================
   partner-dialogs.js — '커스텀 제휴기업' 기업 화면(#/admin/partner/{id} · 시안 X-5)의 작은 창.
   모두 공용 작은 창 규격(util/dialog.js `openDialog` · `.dlg-*`)이고 폭은 시안대로 520 · 에어브로 = 제휴기업 이름(그 창이 어느 화면 것인지).
   창은 document.body 에 붙어 화면 스코프(.page-partner)가 닿지 않는다 — 이 창들에만 쓰는 조각은
   패널 클래스 `modal-panel--partner`(PARTNER_PANEL) 스코프로 css/pages/admin-partner.css 아래쪽 '작은 창' 블록에 둔다.

   - openLinkDialog(o)            계정 잇기(X05-link-before · link-result · link-zero) — 이 창이 잇기를 쓴다(누르면 바로 잇고 닫는다)
   - openUnlinkConfirm(o)         계정 끊기 확인(X05-cut · cut-last) — 확인만 받는다(쓰기는 화면)
   - openContractForm(o)          계약 추가 · 수정(X05-con-add-* · con-err* · savefail) — 날짜 칸은 공용 makeDatepicker 의 작은 창 모드(fixed · refocus)
   - openContractDeleteConfirm(o) 계약 삭제 확인(X05-con-del — 공용 openDeleteConfirm 체크 게이트) — 확인만 받는다
   - openNoteForm(o)              다른 점 추가 · 수정(X05-dif-* · savefail)
   - openNoteDeleteConfirm(o)     다른 점 삭제 확인(X05-dif-del — 공용 openDeleteConfirm) — 확인만 받는다

   ⚠️ 확인 창은 확인만 받고 쓰기 · 토스트 · 카드 갱신은 화면(admin-partner.js)이 한다 — 실패했을 때 카드를 바로잡을 수 있는 쪽이 화면이다.
      잇기 창과 추가 · 수정 창만 예외 — 그 창은 자기 저장을 하고 onLinked · onSaved 로 알린다(토스트는 화면이 띄운다).
   ⚠️ 스택될 수 있으니 핸들을 화면의 단일 슬롯에 담지 말 것(CLAUDE.md).
   ⚠️ '끊을 수 없는 계정'(X05-cut-no)은 이 파일이 아니라 util/partner-site-dialogs.js `openUnlinkBlocked` 에 있다 — 저장된 전용 주문 사이트의
      회사 선택지가 쓰는 계정이면(partnerUnlinkInfo().inUse · 확정 순간의 CLIENT_IN_USE) admin-partner.js 의 '끊기' 가 확인 창 대신 그 창을 연다.
   ============================================================ */
import { html, on, qs, setHTML } from "../dom.js";
import { icon } from "../icons.js";
import { makeDatepicker } from "../ui.js";
import { openDialog, dlgActions, dlgRow, linkReason, openDeleteConfirm } from "./dialog.js";
import {
  partnerName, partnerLinkCandidates, partnerLink, linkZeroText, linkCountText, PARTNER_ERR, STORAGE_FULL,
  partnerContractCheck, partnerNoteCheck, partnerErrorText, contractMissingText, CONTRACT_FIELD_WORD, NOTE_FIELD_WORD,
  partnerContractAdd, partnerContractUpdate, partnerNoteAdd, partnerNoteUpdate, todayYmd,
  PARTNER_CONTRACT_NAME_MAX, PARTNER_CONTRACT_MEMO_MAX, PARTNER_NOTE_NAME_MAX, PARTNER_NOTE_URL_MAX, PARTNER_NOTE_MEMO_MAX, CONTRACT_SOON_DAYS,
} from "../data/partners.js";

/** 이 화면 작은 창의 패널 클래스 — 창 전용 CSS 는 이 스코프 아래에 둔다(계약 · 다른 점 창도 같은 이름을 쓸 것). */
export const PARTNER_PANEL = "modal-panel--partner";
const WIDTH = 520;

let dlgSeq = 0;

/* ── 계정 잇기 (X05-link-before · link-result · link-zero) ──────────
   약속: openLinkDialog({ partnerId, onLinked, onClose })
     onLinked(account)  잇기에 성공했을 때 **창을 닫기 전에** 한 번 부른다 — account = partnerLink 결과의 계정 줄(partnerView accounts 꼴).
                        화면이 카드(① · 읽기 표 · ④)를 다시 그리고 토스트를 띄운다.
     onClose()          창이 닫히고 셸이 연 버튼으로 초점을 돌려준 뒤(✕ · 닫기 · ESC · 잇기 모두).
   찾기는 '찾기' 버튼 · 검색 칸 Enter 로만(입력마다 결과를 다시 그리면 결과 줄 초점이 날아간다).
   결과를 다시 그려도 초점은 검색 칸 · 찾기 버튼 그대로다(다시 그리는 것은 결과 칸뿐). 결과 수는 화면낭독기 status 칸이 말한다. */
const LINK_HINT = "거래처를 검색해 선택하면 이 기업에 연결됩니다.";
const LINK_EMPTY = "검색할 이름이나 아이디를 입력해 주세요."; // 빈 검색어로 찾기(시안에 없음 — 지은 글)
/** 잇기가 거부됐을 때 푸터가 말하는 이유(그 줄은 다시 찾아 잠긴 줄로 바뀌거나 빠진다). */
const LINK_REFUSED = {
  [PARTNER_ERR.CLIENT_TAKEN]: "그사이 다른 제휴기업에 연결된 계정입니다.",
  [PARTNER_ERR.CLIENT_UNAVAILABLE]: "그사이 탈퇴했거나 목록 미노출 처리된 계정이라 연결할 수 없습니다.",
  [PARTNER_ERR.CLIENT_LINKED]: "이미 이 기업에 연결된 계정입니다.",
  [PARTNER_ERR.CLIENT_NOT_FOUND]: "그사이 목록에서 삭제된 계정입니다.",
};

export function openLinkDialog({ partnerId, onLinked, onClose } = {}) {
  const n = ++dlgSeq;
  const qId = `ptn-q-${n}`;
  const helpId = `ptn-q-help-${n}`;
  let lastQuery = null; // 마지막으로 찾은 검색어(null = 아직 찾지 않음)

  const hitRow = (r) => (r.locked
    ? html`<li class="ptn-hit ptn-hit--locked">
        <div class="ptn-hit__top">
          <b class="ptn-hit__name">${r.label}</b>
          ${r.accountId ? html`<span class="ptn-hit__id">${r.accountId}</span>` : ""}
          <span class="pill pill--${r.statusTone}">${r.status}</span>
        </div>
        <p class="ptn-hit__why">${icon("lock", { size: 14 })}<span>${r.why}</span></p>
      </li>`
    : html`<li class="ptn-hit">
        <b class="ptn-hit__name">${r.label}</b>
        ${r.accountId ? html`<span class="ptn-hit__id">${r.accountId}</span>` : ""}
        <span class="pill pill--${r.statusTone}">${r.status}</span>
        <span class="ptn-hit__fill"></span>
        <button type="button" class="hm-btn hm-btn--secondary ptn-hit__go" data-action="pick" data-id="${r.id}"
          aria-label="${r.label} 계정 연결">이 계정 연결</button>
      </li>`);

  const d = openDialog({
    width: WIDTH,
    panelClass: PARTNER_PANEL,
    eyebrow: partnerName(partnerId),
    title: "계정 연결",
    bodyClass: "ptn-dbody",
    body: html`
      <div class="ptn-srch">
        <label class="ptn-srch__k" for="${qId}">거래처 이름 또는 아이디</label>
        <div class="ptn-srch__row">
          <input class="ord-in" id="${qId}" type="search" autocomplete="off" placeholder="예) 예시식품, yesifood" aria-describedby="${helpId}" />
          <button type="button" class="hm-btn hm-btn--secondary" data-action="find">검색</button>
        </div>
        <p class="ptn-srch__help" id="${helpId}">탈퇴한 계정과 목록 미노출 계정은 검색 대상에 포함하지 않습니다.</p>
      </div>
      <div class="ptn-hits" data-slot="hits" hidden></div>
      <div class="dlg-box dlg-box--err" role="alert" data-slot="fail" hidden></div>
      <p class="sr-only" role="status" aria-live="polite" data-slot="live"></p>`,
    hint: LINK_HINT,
    actions: html`<button class="hm-btn hm-btn--secondary" data-action="close">닫기</button>`,
    onClose,
  });
  const p = d.panel;
  const input = qs(p, `#${qId}`);
  const hits = qs(p, "[data-slot='hits']");
  const fail = qs(p, "[data-slot='fail']");

  let liveTimer = 0;
  function say(text) {
    const el = qs(p, "[data-slot='live']");
    if (!el) return;
    el.textContent = "";
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { if (el.isConnected) el.textContent = text; }, 30);
  }
  function hideFail() { fail.hidden = true; setHTML(fail, html``); }

  /** 결과 칸만 다시 그린다. announce=false 면 status 칸을 건드리지 않는다(잇기 거부 뒤 다시 찾을 때 — 이유는 푸터가 말한다). */
  function find(q, { announce = true } = {}) {
    const res = partnerLinkCandidates(partnerId, q);
    if (res.empty) {
      lastQuery = null;
      hits.hidden = true;
      setHTML(hits, html``);
      d.setHint(LINK_EMPTY, true);
      return;
    }
    lastQuery = res.query;
    hits.hidden = false;
    if (!res.rows.length) {
      setHTML(hits, html`<p class="ptn-hits__zero">${linkZeroText(res.query)}</p>`);
      d.setHint(LINK_HINT);
      if (announce) say(linkZeroText(res.query));
      return;
    }
    setHTML(hits, html`<ul class="ptn-hits__list" aria-label="검색된 거래처">${res.rows.map(hitRow)}</ul>`);
    d.setHint(""); // 결과가 있을 때 시안은 힌트를 비운다(link-result)
    if (announce) say(linkCountText(res.rows.length));
  }

  on(p, "click", "[data-action='find']", () => { hideFail(); find(input.value); });
  on(p, "keydown", `#${qId}`, (e) => {
    if (e.key !== "Enter" || e.isComposing) return; // 한글 조합 중 Enter 는 글자를 확정할 뿐이다
    e.preventDefault();
    hideFail();
    find(input.value);
  });
  on(p, "click", "[data-action='pick']", (e, t) => {
    const id = t.dataset.id;
    const res = partnerLink(partnerId, id);
    if (res.ok) {
      if (onLinked) onLinked(res.account);
      d.close();
      return;
    }
    if (res.error === STORAGE_FULL) {
      /* 저장 공간 — 창을 닫지 않고 본문 끝 빨간 상자(X-4 저장 실패와 같은 꼴 · 글은 잇기에 맞게 지었다). 결과 줄은 그대로라 다시 누르면 된다 */
      setHTML(fail, html`<b class="dlg-box__t">계정을 연결하지 못했습니다.</b><p class="dlg-box__b">브라우저 저장 공간이 부족합니다. 잠시 후 다시 시도해 주세요.</p>`);
      requestAnimationFrame(() => { fail.hidden = false; fail.scrollIntoView({ block: "nearest" }); });
      return;
    }
    /* 그사이 다른 기업에 이어졌거나 탈퇴 · 감춤이 됐다(서버 409 대역) — 같은 검색어로 다시 찾아 그 줄을 잠긴 줄로 바꾸거나 빼고 이유를 말한다.
       누른 버튼이 다시 그려져 사라지므로 초점은 검색 칸으로. */
    hideFail();
    if (lastQuery != null) find(lastQuery, { announce: false });
    d.setHint(LINK_REFUSED[res.error] || "연결할 수 없는 계정입니다.", true);
    say(LINK_REFUSED[res.error] || "연결할 수 없는 계정입니다.");
    if (!t.isConnected) input.focus();
  });
  on(p, "keydown", "[data-action='pick'], [data-action='find']", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  /* 첫 초점은 검색 칸(링크 자동작성 창 openAutofill 선례 — 공용 기본값 ✕ 면 열자마자 누른 Enter 가 창을 닫는다) */
  input.focus();
  return d;
}

/* ── 계정 끊기 확인 (X05-cut · cut-last) ─────────────────────
   약속: openUnlinkConfirm({ partnerId, account, last, onConfirm, onClose })
     account   partnerView accounts 의 한 줄(label 을 제목에 쓴다 — 사람이 입력한 회사명이라 조사를 붙이지 않는 '계정 끊기 · {이름}' 꼴)
     last      끊으면 계정이 0개가 되는지(partnerUnlinkInfo().last) — 그러면 호박 안내
     onConfirm() 창을 닫은 **뒤** 부른다(셸이 연 '끊기' 로 초점을 돌려준 다음 — 화면이 쓰고 카드를 다시 그린다).
   다시 이을 수 있어 체크 게이트를 쓰지 않는다(시안 · 빨간 '계정 끊기'). */
export function openUnlinkConfirm({ partnerId, account, last = false, onConfirm, onClose } = {}) {
  const d = openDialog({
    width: WIDTH,
    panelClass: PARTNER_PANEL,
    eyebrow: partnerName(partnerId),
    title: `계정 연결 해제 · ${account.label}`,
    bodyClass: "ptn-dbody",
    body: html`
      <p class="ptn-dtext">이 계정과 이 제휴기업의 연결을 해제합니다. 계정의 주문 · 단가 · 정산 기록은 유지됩니다.</p>
      ${last ? html`<div class="dlg-note dlg-note--amber ptn-dlast">${icon("alert-circle", { size: 16 })}<b class="dlg-note__t">연결을 해제하면 이 제휴기업에 연결된 계정이 없어집니다.</b></div>` : ""}`,
    actions: dlgActions({ ok: "계정 연결 해제", okClass: "hm-btn--danger" }),
    onClose,
  });
  on(d.panel, "click", "[data-action='ok']", () => { d.close(); if (onConfirm) onConfirm(); });
  on(d.panel, "keydown", "[data-action='ok']", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  return d;
}

/* ── 계약 추가 · 수정 / 다른 점 추가 · 수정 ──
   화면(admin-partner.js openContract · openNote)은 이 약속대로 부른다:
     openContractForm({ partnerId, contract, onSaved, onClose })
     openNoteForm({ partnerId, note, onSaved, onClose })
       contract / note  null 이면 추가, partnerView 의 contracts / notes 한 줄이면 수정
       onSaved(saved)   저장(partnerContractAdd/Update · partnerNoteAdd/Update)에 성공했을 때 **창을 닫기 전에** 한 번 —
                        saved = 결과의 contract / note(id 가 있어야 한다). 화면이 그 카드만 다시 그리고 토스트
                        '계약을 저장했습니다.' / '다른 점을 저장했습니다.' 를 띄운다(창은 토스트를 띄우지 않는다).
       onClose()        창이 닫히고 셸이 연 버튼으로 초점을 돌려준 **뒤**(✕ · 취소 · ESC · 저장 모두) — 화면이 초점을 바로잡는다
                        (수정: 같은 줄의 '수정' · 추가: 새 줄의 '수정').
     돌려주는 값: openDialog 핸들 — 화면은 담아 두지 않는다.
     패널 클래스는 PARTNER_PANEL · 칸 도움말 · 오류 줄 · 글자 수는 공용 `.dlg-fld*`(components.css) · 저장 실패는 `.dlg-box--err` + '다시 저장'.
     삭제는 창 안에 두지 않는다 — 줄의 '삭제' 가 아래 openContractDeleteConfirm / openNoteDeleteConfirm 을 연다(화면이 이미 잇는다). */

/* ── 두 창이 함께 쓰는 칸 조각 ──
   모양은 공용 규격이다(dlgRow · .ord-in · 공용 `.dlg-fld*` 도움말 · 오류 줄 · 글자 수 · `.dlg-box--err`). 시안의 세로 쌓기 라벨 ·
   테두리 입력 · 인디고 버튼은 옮기지 않았다(브리프 0절 1 · X-4 선례).
   ⚠️ 입력 중에는 창을 다시 그리지 않는다 — 오류 줄 · 칸 표시 · 글자 수 · 푸터 · 버튼 잠금만 제자리에서(sync).
   ⚠️ maxlength 를 걸지 않는다 — 넘치게 입력되고 글자 수가 빨갛게 서며 저장이 잠긴다(X-4 · 브리프). */

/** 값 칸 하나 — control(입력 Html) 아래에 [도움말 | 오류 줄 | 글자 수] 한 줄. 도움말 · 글자 수가 없는 칸은 그 줄이 오류가 설 때만 보인다. */
const fieldBox = ({ k, control, helpId, help, max }) => html`
  <div class="dlg-fld">
    ${control}
    <div class="dlg-fld__meta" data-slot="${k}-meta">
      ${help ? html`<span class="dlg-fld__help" id="${helpId}" data-slot="${k}-help">${help}</span>` : ""}
      <span class="dlg-fld__err" role="alert" data-slot="${k}-err" hidden></span>
      ${max ? html`<span class="dlg-fld__cnt" data-slot="${k}-cnt">0/${max}</span>` : ""}
    </div>
  </div>`;

/** 창 하나의 칸 동기화 도구 — 글이 바뀔 때만 쓰고(role=alert 줄을 같은 글로 다시 쓰면 한 글자마다 되풀이해 읽는다), 칸에 이유를 잇는다. */
function fieldKit(p) {
  const $ = (slot) => qs(p, `[data-slot='${slot}']`);
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  /** aria-describedby 에 id 하나를 넣고 뺀다(aria-invalid 는 linkReason 몫). */
  const describe = (field, id, yes) => {
    const ids = (field.getAttribute("aria-describedby") || "").split(/\s+/).filter((x) => x && x !== id);
    if (yes) ids.unshift(id);
    if (ids.length) field.setAttribute("aria-describedby", ids.join(" "));
    else field.removeAttribute("aria-describedby");
  };
  /**
   * k        칸 이름(data-slot 접두)
   * el       칸(입력 · 날짜 트리거)
   * msg      보일 오류 글("" 이면 오류 없음)
   * len/max  글자 수(max 가 없으면 글자 수 칸이 없다) · cntAlways false 면 넘쳤을 때만 보인다
   * footFor  이 칸이 푸터가 말하는 칸인지(그럴 때만 푸터 이유를 칸에 잇는다)
   */
  function syncField({ k, el, msg, len = 0, max = 0, cntAlways = true, footFor = false, hintEl }) {
    const show = !!msg;
    const errEl = $(`${k}-err`);
    const helpEl = $(`${k}-help`);
    const cnt = $(`${k}-cnt`);
    put(errEl, msg);
    errEl.hidden = !show;
    if (helpEl) helpEl.hidden = show; /* 오류가 서면 도움말 자리를 오류 줄이 대신한다(시안 dif-url-err) */
    el.classList.toggle("is-bad", show);
    if (cnt) {
      put(cnt, `${len}/${max}`);
      cnt.classList.toggle("is-over", len > max);
      cnt.hidden = !cntAlways && len <= max;
    }
    const meta = $(`${k}-meta`);
    meta.hidden = !show && (!helpEl || helpEl.hidden) && (!cnt || cnt.hidden);
    /* 보이지 않는 오류(아직 건드리지 않은 빈 칸)로 칸을 aria-invalid 로 만들지 않는다 — 빈 창을 열자마자 '잘못된 입력' 이라 읽혔다(X-4) */
    linkReason(el, errEl, show);
    linkReason(el, hintEl, show && footFor);
    if (helpEl) describe(el, helpEl.id, !show); // 도움말은 보일 때만 설명으로 잇는다
  }
  return { $, put, syncField };
}

/** 저장 실패 상자(시안 savefail — X-4 showFail 과 같은 글 · 꼴). 다시 실패해도 읽히게 한 프레임 뒤에 다시 보인다. */
function showSaveFail(p, box, okBtn, rest = "입력한 내용은 유지됩니다. 잠시 후 다시 저장해 주세요.") {
  box.hidden = true;
  setHTML(box, html`<b class="dlg-box__t">저장하지 못했습니다.</b><p class="dlg-box__b">${rest}</p>`);
  requestAnimationFrame(() => {
    if (!p.isConnected) return;
    box.hidden = false;
    box.scrollIntoView({ block: "nearest" }); // 본문 맨 끝이라 짧은 화면에서는 굴러야 보인다 — 본문 칸만 굴린다(초점은 '다시 저장' 그대로)
  });
  if (okBtn.textContent.trim() !== "다시 저장") okBtn.textContent = "다시 저장";
}

/** 메모 칸 — 내용만큼 자란다(시안 dif-long · 2줄에서 시작 · 상한을 넘으면 칸 안에서 굴린다 — CSS max-height). */
function growMemo(el) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight + 2}px`; // 테두리 위아래 1px — 없으면 마지막 줄 아래가 1px 씩 잘려 굴림이 생긴다
}

let formSeq = 0;

/* ── 계약 추가 · 수정 (X05-con-add-empty · con-add-full · con-err · con-err2) ──
   칸: 계약 이름(필수 · 50자) · 시작일 · 끝나는 날(필수 · 날짜 고르기 — 공용 makeDatepicker 의 작은 창 모드) · 메모(선택 · 200자).
   오류 줄은 그 칸을 건드린 뒤부터(이름: 입력 · 날짜: 고르기 창을 열었다 닫음) · 순서 오류(끝나는 날 < 시작일)는 두 날짜가 다 있으면 곧바로
   끝나는 날 칸에(같은 날은 받는다). 날짜 칸은 시안처럼 한 줄 두 칸이 아니라 두 줄이다 — 이 코드의 dlgRow 는 라벨이 왼쪽 100px 이라
   520 창에 두 칸이 들어가지 않는다(명세 3.5). */
const CON_LIMIT = { name: PARTNER_CONTRACT_NAME_MAX, memo: PARTNER_CONTRACT_MEMO_MAX };
const conFoot = (err, visible, required) => {
  if (!err) return "";
  if (visible.length >= 2 && visible.every((e) => e.kind === "required")) return `빨간 항목 ${visible.length}개를 입력하면 저장할 수 있습니다.`; // 시안 con-err
  if (err.kind === "required") return contractMissingText(required.map((e) => e.field)); // 시안 con-add-empty
  if (err.kind === "order") return "종료일을 수정하면 저장할 수 있습니다."; // 시안 con-err2('고치면' → 화면 글 규칙 ③)
  if (err.kind === "tooLong") return `${CONTRACT_FIELD_WORD[err.field]}${err.field === "memo" ? "를" : "을"} ${err.max}자 이내로 줄이면 저장할 수 있습니다.`;
  if (err.kind === "date") return "날짜를 다시 선택하면 저장할 수 있습니다."; // 날짜 고르기로는 생기지 않는다(대비)
  return "저장할 수 없습니다.";
};

/** 날짜 고르기 마크업 — order-screen.js dpMarkup 꼴에 작은 창 뿌리 클래스 `dlg-dp` 를 더했다(그 모듈을 마크업 하나 때문에 끌어오지 않는다). */
const dpBox = (id, label) => html`
  <div class="dd datepick dlg-dp" data-dpk="${id}">
    <button type="button" class="dd-trigger" id="${id}" aria-haspopup="dialog" aria-expanded="false"></button>
    <div class="dd-panel cal-panel" role="dialog" aria-label="${label} 선택">
      <div class="cal-head">
        <button type="button" class="cal-nav cal-prev" aria-label="이전 월">‹</button>
        <span class="cal-title"></span>
        <button type="button" class="cal-nav cal-next" aria-label="다음 월">›</button>
      </div>
      <div class="cal-grid"></div>
    </div>
  </div>`;

export function openContractForm({ partnerId, contract = null, onSaved, onClose } = {}) {
  const isEdit = !!contract;
  const n = ++formSeq;
  const ID = { name: `ptn-c${n}-name`, start: `ptn-c${n}-start`, end: `ptn-c${n}-end`, memo: `ptn-c${n}-memo`, mhelp: `ptn-c${n}-mhelp` };
  const form = isEdit
    ? { name: contract.name || "", startsOn: contract.startsOn || "", endsOn: contract.endsOn || "", memo: contract.memo || "" }
    : { name: "", startsOn: "", endsOn: "", memo: "" };
  const touched = { name: false, startsOn: false, endsOn: false, memo: false };
  const opened = { startsOn: false, endsOn: false }; // 고르기 창을 연 적이 있는지 — 닫히면 그 칸을 건드린 것으로 친다
  let failed = false;

  const body = html`
    <div class="dlg-frows">
      ${dlgRow({
        k: "계약 이름", req: true, htmlFor: ID.name, top: true,
        v: fieldBox({ k: "name", max: PARTNER_CONTRACT_NAME_MAX, control: html`
          <input class="ord-in" id="${ID.name}" data-f="name" type="text" value="${form.name}" autocomplete="off"
                 placeholder="예) 2026 임직원 경조화환 단체 공급(입찰)" />` }),
      })}
      ${dlgRow({ k: "시작일", req: true, htmlFor: ID.start, top: true, v: fieldBox({ k: "startsOn", control: dpBox(ID.start, "시작일") }) })}
      ${dlgRow({ k: "종료일", req: true, htmlFor: ID.end, top: true, v: fieldBox({ k: "endsOn", control: dpBox(ID.end, "종료일") }) })}
      ${dlgRow({
        k: html`메모 <span class="dlg-opt">(선택)</span>`, htmlFor: ID.memo, top: true,
        v: fieldBox({ k: "memo", max: PARTNER_CONTRACT_MEMO_MAX, helpId: ID.mhelp,
          help: "계약서 파일은 여기에 보관하지 않습니다. 총액 한도도 입력하지 않습니다.", /* 시안 '적지 않습니다' → 화면 글 규칙 ③ */
          control: html`<textarea class="ord-in ptn-memo-in" id="${ID.memo}" data-f="memo" rows="2" aria-describedby="${ID.mhelp}">${form.memo}</textarea>` }),
      })}
    </div>
    <p class="ptn-dfoot">상태(시작 전 · 진행 중 · 종료 임박 · 종료)는 날짜에 따라 자동으로 정해집니다. 종료일 ${CONTRACT_SOON_DAYS}일 전부터 ‘종료 임박’으로 표시됩니다.</p>
    <div class="dlg-box dlg-box--err" role="alert" data-slot="fail" hidden></div>`;

  /* ESC 는 열린 날짜 고르기만 닫는다(openModal 의 capture 핸들러가 먼저 받아 창 전체가 닫혔다 — CLAUDE.md makeDayPicker 줄과 같은 약속) */
  let dps = [];
  const d = openDialog({
    width: WIDTH,
    panelClass: `${PARTNER_PANEL} ptn-form`,
    eyebrow: partnerName(partnerId),
    title: isEdit ? "계약 수정" : "계약 추가",
    bodyClass: "ptn-dbody",
    body,
    hint: "",
    actions: dlgActions({ ok: "저장" }),
    onEsc: () => {
      const openOne = dps.find((x) => x.dp.isOpen());
      if (!openOne) return true;
      openOne.dp.close({ focus: true });
      afterDpClose();
      return false;
    },
    onClose: () => {
      document.removeEventListener("click", afterDoc);
      dps.forEach((x) => x.dp.destroy());
      dps = [];
      if (onClose) onClose();
    },
  });
  const p = d.panel;
  const { $, syncField } = fieldKit(p);
  const inName = qs(p, `#${ID.name}`);
  const inMemo = qs(p, `#${ID.memo}`);
  const trStart = qs(p, `#${ID.start}`);
  const trEnd = qs(p, `#${ID.end}`);
  const okBtn = qs(p, "[data-action='ok']");
  const hintEl = $("dlghint");

  /* 날짜 트리거는 button 이라 <label for> 가 이름을 통째로 덮는다(버튼 글 = 고른 날이 읽히지 않는다) —
     라벨 + 트리거 글을 함께 이름으로 삼는다(라벨을 누르면 트리거가 눌리는 것은 그대로) */
  [[ID.start, trStart], [ID.end, trEnd]].forEach(([id, tr]) => {
    const lab = qs(p, `label[for='${id}']`);
    if (lab) { lab.id = `${id}-lbl`; tr.setAttribute("aria-labelledby", `${lab.id} ${id}`); }
  });

  const now = new Date();
  const today = todayYmd(now);
  const range = { min: new Date(now.getFullYear() - 10, 0, 1), max: new Date(now.getFullYear() + 10, 11, 31) };
  const mkDp = (k, root, other) => ({
    k,
    dp: makeDatepicker(root, {
      get: () => form[k],
      set: (v) => { form[k] = v; touched[k] = true; sync(); },
      ...range,
      placeholder: "날짜 선택",
      fixed: true, refocus: true, markEmpty: true, today,
      openAt: () => form[other] || "", // 비어 있으면 다른 쪽 날짜의 달에서 연다(끝나는 날을 고를 때 시작일 근처부터)
    }),
  });
  dps = [
    mkDp("startsOn", qs(p, `[data-dpk='${ID.start}']`), "endsOn"),
    mkDp("endsOn", qs(p, `[data-dpk='${ID.end}']`), "startsOn"),
  ];
  /* 고르기 창이 닫혔는지는 document click 이 다 돈 뒤에 본다(makeDatepicker 의 바깥 클릭 닫기가 document 에서 돈다 — 그보다 늦게 등록) */
  function afterDpClose() {
    let changed = false;
    dps.forEach(({ k, dp }) => {
      if (dp.isOpen()) { opened[k] = true; return; }
      if (opened[k]) { opened[k] = false; if (!touched[k]) { touched[k] = true; changed = true; } }
    });
    if (changed) sync();
  }
  const afterDoc = () => afterDpClose();
  document.addEventListener("click", afterDoc);

  function sync() {
    const chk = partnerContractCheck(form);
    const first = chk.errors[0] || null;
    const errOf = (f) => chk.errors.find((e) => e.field === f) || null;
    const shown = (e) => !!e && (e.kind !== "required" || touched[e.field]);
    const visible = chk.errors.filter(shown);
    const msg = (f) => (shown(errOf(f)) ? partnerErrorText(errOf(f), "contract") : "");
    const footFor = (f) => !!first && first.field === f && shown(first);
    syncField({ k: "name", el: inName, msg: msg("name"), len: chk.nameLen, max: CON_LIMIT.name, footFor: footFor("name"), hintEl });
    syncField({ k: "startsOn", el: trStart, msg: msg("startsOn"), footFor: footFor("startsOn"), hintEl });
    syncField({ k: "endsOn", el: trEnd, msg: msg("endsOn"), footFor: footFor("endsOn"), hintEl });
    syncField({ k: "memo", el: inMemo, msg: msg("memo"), len: chk.memoLen, max: CON_LIMIT.memo, cntAlways: false, footFor: footFor("memo"), hintEl });
    okBtn.disabled = !chk.ok;
    /* 버튼만 흐려 두지 않는다 — 왜 못 누르는지 푸터가 말한다(위 칸부터 하나) */
    d.setHint(conFoot(first, visible, chk.errors.filter((e) => e.kind === "required")), !!first);
    return chk;
  }

  on(p, "input", "[data-f]", (e, t) => {
    form[t.dataset.f] = t.value;
    touched[t.dataset.f] = true;
    if (t === inMemo) growMemo(inMemo);
    sync();
  });
  /* 떠날 때 앞뒤 공백을 덜어 칸도 저장될 값과 맞춘다(입력 중에 덜면 커서가 튄다 — X-4 선례) */
  on(p, "focusout", "[data-f]", (e, t) => {
    const v = t.value.trim();
    if (v !== t.value) { t.value = v; form[t.dataset.f] = v; if (t === inMemo) growMemo(inMemo); sync(); }
  });
  on(p, "keydown", "[data-action='ok']", (e) => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });

  on(p, "click", "[data-action='ok']", () => {
    if (okBtn.disabled) return;
    const chk = sync();
    if (!chk.ok) return;
    const res = isEdit
      ? partnerContractUpdate(partnerId, contract.id, chk.value)
      : partnerContractAdd(partnerId, chk.value);
    if (!res.ok) {
      if (res.error === STORAGE_FULL) { failed = true; showSaveFail(p, $("fail"), okBtn); return; }
      if (res.error === PARTNER_ERR.CONTRACT_NOT_FOUND || res.error === PARTNER_ERR.NOT_FOUND) {
        failed = true; showSaveFail(p, $("fail"), okBtn, "그사이 이 계약이 삭제되었습니다. 창을 닫고 목록을 확인해 주세요."); return;
      }
      Object.keys(touched).forEach((k) => { touched[k] = true; }); // 검사 거부(대비) — 칸 오류로 말한다
      sync();
      return;
    }
    if (failed) $("fail").hidden = true;
    if (onSaved) onSaved(res.contract);
    d.close();
  });

  growMemo(inMemo);
  sync();
  return d;
}

/* ── 다른 점 추가 · 수정 (X05-dif-add-empty · dif-add-full · dif-url-err · dif-long) ──
   칸: 이름(필수 · 30자) · 여는 주소(선택 · https:// 로 시작하는 주소만 · 500자) · 메모(선택 · 500자 · 내용만큼 자란다).
   주소 오류는 칸을 처음 떠날 때부터 보이고 그 뒤로는 입력마다 다시 판정한다(타자 중 'h' · 'ht' 에서 오류가 서지 않게 — 명세 4.3).
   그동안에도 저장은 잠기고 푸터가 이유를 말한다. */
const NOTE_LIMIT = { name: PARTNER_NOTE_NAME_MAX, url: PARTNER_NOTE_URL_MAX, memo: PARTNER_NOTE_MEMO_MAX };
const noteFoot = (err) => {
  if (!err) return "";
  if (err.field === "name" && err.kind === "required") return "이름을 입력해 주세요."; // 시안 dif-add-empty
  if (err.field === "url" && err.kind !== "tooLong") return "주소를 수정하면 저장할 수 있습니다."; // 시안 dif-url-err('고치면' → 화면 글 규칙 ③)
  if (err.kind === "tooLong") return `${NOTE_FIELD_WORD[err.field]}${err.field === "name" ? "을" : "를"} ${err.max}자 이내로 줄이면 저장할 수 있습니다.`;
  return "저장할 수 없습니다.";
};

export function openNoteForm({ partnerId, note = null, onSaved, onClose } = {}) {
  const isEdit = !!note;
  const n = ++formSeq;
  const ID = { name: `ptn-n${n}-name`, url: `ptn-n${n}-url`, uhelp: `ptn-n${n}-uhelp`, memo: `ptn-n${n}-memo` };
  const form = isEdit
    ? { name: note.name || "", url: note.url || "", memo: note.memo || "" }
    : { name: "", url: "", memo: "" };
  const touched = { name: false, url: false, memo: false };
  let failed = false;

  const body = html`
    <div class="dlg-frows">
      ${dlgRow({
        k: "이름", req: true, htmlFor: ID.name, top: true,
        v: fieldBox({ k: "name", max: PARTNER_NOTE_NAME_MAX, control: html`
          <input class="ord-in" id="${ID.name}" data-f="name" type="text" value="${form.name}" autocomplete="off" placeholder="예) 전용 주문 사이트" />` }),
      })}
      ${dlgRow({
        k: html`링크 주소 <span class="dlg-opt">(선택)</span>`, htmlFor: ID.url, top: true,
        v: fieldBox({ k: "url", max: PARTNER_NOTE_URL_MAX, helpId: ID.uhelp,
          help: "https:// 로 시작하는 주소만 입력할 수 있습니다. 누르면 새 창으로 열립니다.", /* 시안 '넣습니다' → 화면 글 규칙(브리프 0절 4) */
          control: html`<input class="ord-in ord-in--plain" id="${ID.url}" data-f="url" type="url" inputmode="url" value="${form.url}"
                               autocomplete="off" spellcheck="false" placeholder="https://" aria-describedby="${ID.uhelp}" />` }),
      })}
      ${dlgRow({
        k: html`메모 <span class="dlg-opt">(선택)</span>`, htmlFor: ID.memo, top: true,
        v: fieldBox({ k: "memo", max: PARTNER_NOTE_MEMO_MAX,
          control: html`<textarea class="ord-in ptn-memo-in" id="${ID.memo}" data-f="memo" rows="2">${form.memo}</textarea>` }),
      })}
    </div>
    <div class="dlg-box dlg-box--err" role="alert" data-slot="fail" hidden></div>`;

  const d = openDialog({
    width: WIDTH,
    panelClass: `${PARTNER_PANEL} ptn-form`,
    eyebrow: partnerName(partnerId),
    title: isEdit ? "특이사항 수정" : "특이사항 추가",
    bodyClass: "ptn-dbody",
    body,
    hint: "",
    actions: dlgActions({ ok: "저장" }),
    onClose,
  });
  const p = d.panel;
  const { $, syncField } = fieldKit(p);
  const inName = qs(p, `#${ID.name}`);
  const inUrl = qs(p, `#${ID.url}`);
  const inMemo = qs(p, `#${ID.memo}`);
  const okBtn = qs(p, "[data-action='ok']");
  const hintEl = $("dlghint");

  function sync() {
    const chk = partnerNoteCheck(form);
    const first = chk.errors[0] || null;
    const errOf = (f) => chk.errors.find((e) => e.field === f) || null;
    const shown = (e) => !!e && (e.field === "url" ? touched.url || e.kind === "tooLong" : e.kind !== "required" || touched[e.field]);
    const msg = (f) => (shown(errOf(f)) ? partnerErrorText(errOf(f), "note") : "");
    const footFor = (f) => !!first && first.field === f && shown(first);
    syncField({ k: "name", el: inName, msg: msg("name"), len: chk.nameLen, max: NOTE_LIMIT.name, footFor: footFor("name"), hintEl });
    syncField({ k: "url", el: inUrl, msg: msg("url"), len: chk.urlLen, max: NOTE_LIMIT.url, cntAlways: false, footFor: footFor("url"), hintEl });
    syncField({ k: "memo", el: inMemo, msg: msg("memo"), len: chk.memoLen, max: NOTE_LIMIT.memo, cntAlways: false, footFor: footFor("memo"), hintEl });
    okBtn.disabled = !chk.ok;
    d.setHint(noteFoot(first), !!first);
    return chk;
  }

  on(p, "input", "[data-f]", (e, t) => {
    const k = t.dataset.f;
    form[k] = t.value;
    if (k !== "url") touched[k] = true; // 주소는 칸을 떠날 때부터
    if (t === inMemo) growMemo(inMemo);
    sync();
  });
  on(p, "focusout", "[data-f]", (e, t) => {
    const k = t.dataset.f;
    /* 브라우저 창 자체가 초점을 잃은 것(Alt+Tab)은 떠난 것이 아니다 — 돌아오면 적던 그대로(담당자 관리 창 선례) */
    if (!document.hasFocus()) return;
    const v = t.value.trim();
    if (v !== t.value) { t.value = v; form[k] = v; if (t === inMemo) growMemo(inMemo); }
    if (k === "url" && v) touched.url = true;
    sync();
  });
  on(p, "keydown", "[data-action='ok']", (e) => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });

  on(p, "click", "[data-action='ok']", () => {
    if (okBtn.disabled) return;
    const chk = sync();
    if (!chk.ok) return;
    const res = isEdit
      ? partnerNoteUpdate(partnerId, note.id, chk.value)
      : partnerNoteAdd(partnerId, chk.value);
    if (!res.ok) {
      if (res.error === STORAGE_FULL) { failed = true; showSaveFail(p, $("fail"), okBtn); return; }
      if (res.error === PARTNER_ERR.NOTE_NOT_FOUND || res.error === PARTNER_ERR.NOT_FOUND) {
        failed = true; showSaveFail(p, $("fail"), okBtn, "그사이 이 항목이 삭제되었습니다. 창을 닫고 목록을 확인해 주세요."); return;
      }
      Object.keys(touched).forEach((k) => { touched[k] = true; });
      sync();
      return;
    }
    if (failed) $("fail").hidden = true;
    if (onSaved) onSaved(res.note);
    d.close();
  });

  growMemo(inMemo);
  sync();
  return d;
}

/* ── 계약 삭제 (X05-con-del) · 다른 점 삭제 (X05-dif-del) ──────────
   공용 openDeleteConfirm(체크 게이트 · 빨간 버튼)에 시안 글을 싣는다(시안에는 체크가 없지만 되돌릴 수 없는 삭제는 이 앱에서 늘 체크를 지난다 — X-4 선례).
   onConfirm() 은 창을 닫고 연 버튼으로 초점을 돌려준 뒤 부른다 — 화면이 쓰고 카드를 다시 그린다. */
export function openContractDeleteConfirm({ partnerId, contract, onConfirm, onClose } = {}) {
  const d = openDeleteConfirm({
    eyebrow: partnerName(partnerId),
    title: "계약 삭제",
    width: WIDTH,
    body: html`
      <p class="dlg-desc ptn-dtext">이 계약 기록을 삭제합니다. 복구할 수 없습니다. 종료된 계약은 삭제하지 않아도 ‘종료’로 표시됩니다.</p>
      <div class="ptn-dsum"><b class="ptn-dsum__n">${contract.name}</b><span class="ptn-dsum__v">${contract.period || `${contract.startsOn} ~ ${contract.endsOn}`}</span></div>`,
    okLabel: "계약 삭제",
    onConfirm,
    onClose,
  });
  d.panel.classList.add(PARTNER_PANEL); // openDeleteConfirm 은 panelClass 를 받지 않는다 — 이 창 조각의 스코프
  return d;
}
export function openNoteDeleteConfirm({ partnerId, note, onConfirm, onClose } = {}) {
  const d = openDeleteConfirm({
    eyebrow: partnerName(partnerId),
    title: "특이사항 삭제",
    width: WIDTH,
    body: html`<p class="dlg-desc ptn-dtext">‘${note.name}’ 항목을 삭제합니다. 복구할 수 없습니다.</p>`,
    okLabel: "특이사항 삭제",
    onConfirm,
    onClose,
  });
  d.panel.classList.add(PARTNER_PANEL);
  return d;
}
