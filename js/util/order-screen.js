/* ============================================================
   order-screen.js — 주문 관리 화면 공용 조각.

   통합주문관리(#/admin/b2c)와 거래처 주문관리(#/admin/orders)는 같은 일을
   한다 — 목록 → 필터 → 상세 → 상태 전환. 두 화면이 같은 마크업을 각자
   만들면 반드시 다시 어긋나므로, **같은 픽셀을 그리는 코드**는 여기 모은다.

   ■ 여기 있는 것 — 필터 카드 마크업 · 표 셀 렌더러 ·
     **상세 모달 셸**(헤더 스테퍼·다크 처리 레일·요약·이력·푸터) ·
     담당자 지정 · 주문서 삭제 확인.
   ■ 여기 없는 것 — filtered() · columns · 모달 본문 조립 · 저장 규칙.
     데이터 스키마와 도메인 규칙이 달라 억지로 합치면 분기 지옥이 된다.
   ■ **주문서 등록 모달(order-create.js)은 다른 모달이다 — 서로 import 하지 않는다.**
     둘이 공유하는 폼 프리미티브(card·renderFields·dtpMarkup·won…)는
     중립 지대인 util/order-fields.js 에 있고, 아래에서 재수출만 한다.

   짝이 되는 스타일은 css/components.css 의 `.ord-*` 블록(파일 끝).
   ============================================================ */
import { html, raw, escapeHtml, setHTML, on, qs, qsa } from "../dom.js";
import { icon } from "../icons.js";
import { makeDatepicker, openLightbox } from "../ui.js";
import { HIST_DOT } from "../data/order-history.js";
import { notiStateOf } from "../data/order-rules.js";
import { won, pad2, dash, fmtFull, parseFlexDate, dtpMarkup, card, renderFields, autosize } from "./order-fields.js";
import { openRowPicker } from "./order-dialogs.js";
import { linkReason } from "./dialog.js";
import { MISSING_PLACEHOLDER, EDITED_TAG, PHONE_BAD_TAG } from "../data/order-required.js";
import { attachmentOf } from "./image.js";

/* 폼 프리미티브는 order-fields.js 가 소유한다 — 기존 호출부가 깨지지 않게 재수출만 한다.
   새 코드는 order-fields.js 에서 직접 가져올 것. */
export { won, pad2, dash, fmtFull, parseFlexDate, dtpMarkup, card, renderFields, autosize };

/* 행 열기는 tableGrid 옆(ui.js)이 소유한다 — 상품 규격 안내처럼 주문과 무관한 화면도 쓰는데
   그쪽이 이 모듈을 import 하면 드롭다운·피커·모달 그래프가 통째로 딸려 온다.
   기존 호출부(orders.js · admin-orders.js · admin-b2c.js)가 깨지지 않게 재수출만 한다. */
export { onRowOpen } from "../ui.js";
/* 삭제 확인(체크 게이트) 다이얼로그는 openDialog 위에 세워진 것이라 dialog.js 가 소유한다 —
   주문뿐 아니라 거래처(admin-clients)·프로필 저장공간도 쓴다. 기존 호출부 호환으로 재수출만 한다. */
export { openDeleteConfirm } from "./dialog.js";

/* ── 상태 ──────────────────────────────────────────────── */
/* 화면마다 색이 다르면 같은 상태를 매번 다시 배워야 한다 — 단일 맵. */
export const ORDER_STATUS_STYLE = {
  "접수대기": { bg: "var(--c-orange-soft)", color: "var(--c-orange-ink)" },
  "주문접수": { bg: "var(--c-blue-soft)", color: "var(--c-blue)" },
  "배송완료": { bg: "var(--c-success-bg)", color: "var(--c-success-ink)" },
  "취소":    { bg: "var(--c-danger-bg)", color: "var(--c-danger-ink)" },
};
export const statusBadge = (s) => {
  const st = ORDER_STATUS_STYLE[s] ?? { bg: "var(--c-surface-3)", color: "var(--c-text-4)" };
  return html`<span class="hm-badge" style="background:${st.bg};color:${st.color}">${s}</span>`;
};
export const ORDER_FLOW = "접수대기 → 주문접수 → 배송완료";
export const tabDefs = (statuses) => [{ v: "all", label: "전체" }, ...statuses.map((s) => ({ v: s, label: s }))];

/* ── 필터 상수 ─────────────────────────────────────────── */
export const PHOTO_FILTERS = [{ v: "has", label: "사진 있음" }, { v: "no", label: "사진 없음" }];
/* '알림' 칩(시안 O-5) — 값은 data/order-rules `notiStateOf` 결과와 같은 낱말이다(해당 없음 칩은 없다 · 하나라도 켜면 배송완료 주문만).
   title 은 칩의 뜻 한 줄(시안의 필터 카드 설명 줄 대신 — 그 줄은 옮기지 않았다). */
export const NOTI_FILTERS = [
  { v: "sent", label: "발송 완료", title: "배송완료 알림이 1명 이상에게 도달한 주문" },
  { v: "unsent", label: "발송 실패", title: "배송완료 상태이나 알림이 1명에게도 도달하지 않은 주문" },
];
export const QUICK_DATES = ["전체", "오늘", "어제", "내일", "이번 달", "지난 달"];
/* 기간 버튼의 화면 글자 — 값(QUICK_DATES · state.dateQuick · util/date.js getDateRange 의 case)은 그대로 두고 글자만 바꾼다(카피 2026-12-15 H01). */
export const QUICK_DATE_LABEL = { "이번 달": "당월", "지난 달": "전월" };

/* ── 필터 마크업 ───────────────────────────────────────── */
/* 탭·세그먼트·칩은 `aria-pressed` 로 고른 상태를 말한다 — 관리자 정산회계·거래처 목록·담당자 설정의 탭과 같은 방식이다
   (예전엔 클래스뿐이라 화면 읽기 프로그램이 어느 탭이 골라졌는지 몰랐다). 고를 때 다시 그리지 않으므로(아래 syncFilterCard)
   이 값은 그쪽에서 제자리로 바꾼다. */
export const tabBtn = ({ v, label, count, active }) =>
  html`<button class="bf-tab ${active ? "is-active" : ""}" data-action="tab" data-v="${v}" aria-pressed="${active ? "true" : "false"}">${label}<span class="bf-tab__cnt">${count}</span></button>`;

export const segBtns = (items, active, action) =>
  items.map((it) => html`<button class="bf-seg__btn ${active === it.v ? "is-sel" : ""}" data-action="${action}" data-v="${it.v}" aria-pressed="${active === it.v ? "true" : "false"}">${it.label}</button>`);

/* 칩 글자('✓ ' + 이름)는 고를 때 제자리에서 다시 쓴다 — 이름은 `data-label` 에 둔다. */
export const toggleChips = (defs, onList, action) =>
  defs.map((f) => {
    const sel = onList.includes(f.v);
    const tip = f.title ? html` title="${f.title}"` : "";
    return html`<button class="bf-chip ${sel ? "is-on" : ""}" data-action="${action}" data-v="${f.v}" data-label="${f.label}"${tip} aria-pressed="${sel ? "true" : "false"}">${sel ? "✓ " : ""}${f.label}</button>`;
  });

/* 인라인 라벨형 검색창. value 를 **인자로** 받는다 — 페이지 state 클로저를
   끌어오면 이 모듈이 특정 화면에 묶여 버린다. */
export const srchBox = ({ key, label, ph, value, extra = "" }) => html`
  <div class="bf-srch ${extra}">
    ${icon("search", { size: 13, cls: "bf-srch__ic" })}
    <span class="bf-srch__lbl">${label}</span>
    <span class="bf-srch__dv"></span>
    <input type="text" data-search="${key}" value="${value ?? ""}" placeholder="${ph}" />
  </div>`;

/* 커스텀 datepicker 마크업 (ui.js makeDatepicker 와 짝) */
export const dpMarkup = (which, ph) => html`
  <div class="dd datepick ord-dp" data-dp="${which}">
    <button type="button" class="dd-trigger" aria-haspopup="dialog" aria-expanded="false"></button>
    <div class="dd-panel cal-panel" role="dialog" aria-label="${ph} 선택">
      <div class="cal-head">
        <button type="button" class="cal-nav cal-prev" aria-label="이전 월">‹</button>
        <span class="cal-title"></span>
        <button type="button" class="cal-nav cal-next" aria-label="다음 월">›</button>
      </div>
      <div class="cal-grid"></div>
    </div>
  </div>`;

/* 필터 카드 전체 — 두 화면이 **같은 골격**을 쓰도록 여기서 조립한다.
   ① 상태 언더라인 탭 + 플로우 ② 기준 세그 · 기간 범위 · 퀵 · 배송지 검색 ·
   상세 토글 ③ 접이식 상세(사진·알림 칩 + 검색 4종) */
export function filterCard({ tabs, basis, basisActive, quickActive, addr, detailOpen, photo, noti, searches }) {
  const activeCnt = photo.length + noti.length;
  return html`
    <div class="bf-row bf-row--tabs">
      <div class="bf-tabs" data-slot="tabs">${tabs}</div>
      <span class="bf-flow">${ORDER_FLOW}</span>
    </div>

    <div class="bf-row bf-row--main">
      <div class="bf-seg">${segBtns(basis, basisActive, "datebasis")}</div>
      ${dpMarkup("start", "시작일")}
      <span class="bf-tilde">~</span>
      ${dpMarkup("end", "종료일")}
      <div class="bf-seg">${segBtns(QUICK_DATES.map((v) => ({ v, label: QUICK_DATE_LABEL[v] || v })), quickActive, "date")}</div>
      <div class="bf-right">
        ${srchBox({ ...addr, extra: "bf-srch--addr" })}
        <button class="bf-detailbtn ${detailOpen ? "is-open" : ""}" data-action="detail-toggle" aria-expanded="${detailOpen ? "true" : "false"}">
          상세 필터${activeCnt ? html`<span class="bf-detailbtn__badge">${activeCnt}</span>` : ""}<span class="bf-chevron"></span>
        </button>
      </div>
    </div>

    ${detailOpen ? detailBlock({ photo, noti, searches }) : ""}
  `;
}
/* 접이식 상세(사진·알림 칩 + 검색 4종) — filterCard 가 처음 그릴 때와 syncFilterCard 가 펼 때 같은 마크업을 쓴다. */
export const detailBlock = ({ photo, noti, searches }) => html`
  <div class="bf-detail">
    <div class="bf-detail__chips">
      <span class="bf-lbl">사진</span>
      ${toggleChips(PHOTO_FILTERS, photo, "photofilter")}
      <span class="bf-vdiv"></span>
      <span class="bf-lbl">알림</span>
      ${toggleChips(NOTI_FILTERS, noti, "notifilter")}
    </div>
    <div class="bf-detail__srch">${searches.map((s) => srchBox(s))}</div>
  </div>`;

/* ── 필터 카드 제자리 갱신 (B2B·B2C 목록 공용) ─────────────────
   예전엔 탭·날짜 기준·기간 빠른 선택·사진/알림 칩·'상세 필터' 를 누를 때마다 필터 카드를 통째로 다시 그렸다(refreshFilters) —
   Enter·Space 로 누른 버튼이 DOM 에서 떨어져 초점이 body 로 빠지고 다음 Tab 이 탭 줄 처음('전체')으로 돌아갔다(2026-10-19 실측 ·
   두 화면 13가지 조작 모두). 거래처 목록·담당자 설정의 syncTabs(2026-10-19)와 같은 처방이다: **다시 그리지 않고** 클래스·aria·글자만
   바꾼다. 버튼 수는 바뀌지 않는다(탭·세그먼트는 고정 목록) — 접이식 상세만 펼 때 넣고 접을 때 뺀다(그 안의 검색칸 값은 state 에서 다시 채운다).
   기간 피커(makeDateRange)는 다시 만들지 않으므로 트리거 글자는 호출부가 `dateRange.sync()` 로 맞춘다. */
export function syncFilterCard(slot, { tab, tabCount, basisActive, quickActive, detailOpen, photo, noti, detail }) {
  if (!slot) return;
  const press = (b, on_, cls) => {
    b.classList.toggle(cls, on_);
    b.setAttribute("aria-pressed", on_ ? "true" : "false");
  };
  qsa(slot, "[data-action='tab']").forEach((b) => {
    press(b, b.dataset.v === tab, "is-active");
    const c = qs(b, ".bf-tab__cnt");
    if (c && tabCount) c.textContent = String(tabCount(b.dataset.v));
  });
  qsa(slot, "[data-action='datebasis']").forEach((b) => press(b, b.dataset.v === basisActive, "is-sel"));
  qsa(slot, "[data-action='date']").forEach((b) => press(b, b.dataset.v === quickActive, "is-sel"));
  for (const [action, list] of [["photofilter", photo], ["notifilter", noti]]) {
    qsa(slot, `[data-action='${action}']`).forEach((b) => {
      const sel = list.includes(b.dataset.v);
      press(b, sel, "is-on");
      b.textContent = `${sel ? "✓ " : ""}${b.dataset.label || ""}`;
    });
  }
  const btn = qs(slot, "[data-action='detail-toggle']");
  if (btn) {
    btn.classList.toggle("is-open", !!detailOpen);
    btn.setAttribute("aria-expanded", detailOpen ? "true" : "false");
    const n = photo.length + noti.length;
    let badge = qs(btn, ".bf-detailbtn__badge");
    if (n && !badge) {
      badge = document.createElement("span");
      badge.className = "bf-detailbtn__badge";
      btn.insertBefore(badge, qs(btn, ".bf-chevron"));
    }
    if (badge) { if (n) badge.textContent = String(n); else badge.remove(); }
  }
  const box = qs(slot, ".bf-detail");
  if (detailOpen && !box && detail) {
    const tmp = document.createElement("div");
    setHTML(tmp, detail());
    slot.append(...tmp.childNodes);
  } else if (!detailOpen && box) box.remove();
}

/* 기간 datepicker 쌍 수명주기 — 필터 카드를 그린 뒤 bind, cleanup 에서 destroy 해야 한다(makeDatepicker 가 document 리스너를
   건다). 2026-10-19 부터 필터 카드는 다시 그리지 않으므로(syncFilterCard) 한 번 붙여 끝까지 쓰고, 값이 바뀌면 `sync()` 로
   트리거 글자만 맞춘다. 필터 카드를 다시 그리는 코드를 되살리면 destroy→bind 를 다시 짝지어야 한다(예전 B2C 등록 뒤 필터
   초기화가 render() 만 하고 다시 붙이지 않아 두 트리거가 빈 글자에 눌러도 열리지 않았다). */
export function makeDateRange(root, { get, set, min, max }) {
  const dps = [];
  const destroy = () => { dps.forEach((d) => d.destroy()); dps.length = 0; };
  const bind = () => {
    for (const [which, key, ph] of [["start", "dateStart", "시작일"], ["end", "dateEnd", "종료일"]]) {
      const el = qs(root, `[data-dp='${which}']`);
      if (!el) continue;
      dps.push(makeDatepicker(el, { get: () => get(key), set: (v) => set(key, v), min, max, placeholder: ph }));
    }
  };
  /* 값이 바뀌면(기간 빠른 선택·필터 초기화) 트리거 글자만 다시 쓴다 — 필터 카드를 다시 그리지 않으니 피커도 다시 만들지 않는다. */
  const sync = () => dps.forEach((d) => d.renderTrigger());
  return { bind, destroy, sync };
}

/* ── 표 셀 ─────────────────────────────────────────────── */
/* 접수(주문)/배송 일시 2행 스택 — 한 컬럼에 두 날짜. */
export const dateCell = (received, deliver, lbl = "접수") => html`
  <div class="ord-dt2">
    <span class="ord-dt2__row"><span class="ord-dt2__lbl">${lbl}</span><span class="ord-mono">${fmtFull(received)}</span></span>
    <span class="ord-dt2__row"><span class="ord-dt2__lbl ord-dt2__lbl--dv">배송</span><span class="ord-mono">${fmtFull(deliver)}</span></span>
  </div>`;
/* 배송지 / 보내는분 2행 스택 — 일시 칸과 같은 2줄(2026-12-01 사용자 지시 '배송지 하단에 보내는분(리본문구) · 배송일시와 동일하게 2줄').
   윗줄 = 배송지(예전 그대로), 아랫줄 = 보내는분 + 괄호 안 리본문구('한빛과학(주) 임직원 일동 (삼가 고인의 명복을 빕니다)').
   둘 다 한 줄 말줄임이고 전문은 title — 보내는분을 앞에 둬 칸이 좁아도 누가 보내는지는 남는다. B2B·B2C 목록 공용. */
export const ribbonLine = (sender, phrase) => {
  const s = String(sender || "").trim();
  const p = String(phrase || "").trim();
  if (s && p) return `${s} (${p})`;
  return s || (p ? `(${p})` : "");
};
export const addrCell = (address, sender, phrase) => {
  const rb = ribbonLine(sender, phrase);
  return html`
  <div class="ord-ad2">
    <div class="ellipsis ord-dim" title="${address || ""}">${address || "-"}</div>
    <div class="ellipsis" title="${rb}">${rb || "-"}</div>
  </div>`;
};
export const photoFlag = (image) =>
  html`<span class="ord-flag ord-flag--photo ${image ? "on" : ""}" title="${image ? "사진 있음" : "사진 없음"}">${icon("camera", { size: 15 })}</span>`;
/* '알림' 칸 — 세 상태(시안 O-5 · 판정은 data/order-rules `notiStateOf` 하나). 표시는 `role="img"` + 이름(도움말 전문)이고 title 은 없다
   (브라우저 고유 풍선이 말풍선과 함께 떠 둘이 된다). 말풍선 `.ord-noti__tip` 은 같은 말이라 `aria-hidden` 이다 — 마우스는 알림 칸에 올릴 때,
   키보드는 같은 줄 연필(`.tbl-edit`)에 키보드 초점이 있을 때 선다(CSS · 줄에 tabindex 를 달지 않는다 — CLAUDE.md onRowOpen). 연필은
   `editBtn(id, { noti: true })` 로 이 표시의 id 를 `aria-describedby` 로 잇는다. 마지막 줄은 위로 뒤집는다(표가 overflow:hidden). */
export const NOTI_TEXT = {
  none: "배송완료 전이라 알림 대상 아님",
  canceled: "취소한 주문이라 알림 대상 아님",
  sent: "배송완료 알림 발송 완료(1명 이상에게 도달)",
  unsent: "배송완료 알림 발송 실패(수신 번호가 없거나 모두 실패)",
};
export const notiTipId = (id) => `noti-${id}`;
export const notiFlag = (order) => {
  const st = notiStateOf(order);
  const text = st === "none" && order?.status === "취소" ? NOTI_TEXT.canceled : NOTI_TEXT[st];
  const mark = st === "sent" ? icon("bell", { size: 18 }) : st === "unsent" ? icon("bell-off", { size: 16 }) : html`<span aria-hidden="true">—</span>`;
  return html`<span class="ord-noti ord-noti--${st}" id="${notiTipId(order?.id)}" role="img" aria-label="${text}">${mark}<span class="ord-noti__tip" aria-hidden="true">${text}</span></span>`;
};
export const amtCell = (n) => html`<span class="ord-amt">${won(n)}</span>`;
export const editBtn = (id, { noti = false } = {}) =>
  html`<button class="tbl-edit" data-action="edit" data-id="${id}" aria-label="주문 상세"${noti ? html` aria-describedby="${notiTipId(id)}"` : ""}>${icon("pencil", { size: 14 })}</button>`;

/* ── 주문서 삭제 뒤 초점 (B2B·B2C 목록 공용) ─────────────────
   지우면 상세 창이 닫히고 목록을 다시 그린다 — 창이 돌려준 연필(창을 연 줄)이 DOM 에서 떨어져 초점이 body 로 빠진다(실측 —
   Tab 이 문서 맨 앞부터 다시 시작한다). 거래처 목록의 focusAfterDelete(admin-clients)와 같은 생각이다:
   **그 자리에 올라온 줄**(지운 줄이 마지막이었으면 새 마지막 줄)의 연필로, 그 줄이 목록에 없었거나 표가 비면 '신규 주문 등록'으로.
   순번은 지우기 **전에** `editIndexOf` 로 잰다. 초점을 잃었을 때만 옮긴다 — 사람이 이미 다른 곳에 둔 초점은 건드리지 않는다. */
export const editIndexOf = (root, id) => qsa(root, "[data-action='edit']").findIndex((b) => b.dataset.id === id);
const focusLost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected; };
/* 꾹 누른 Enter — 코드가 초점을 **옮겨 준** 창 안 버튼(저장 뒤 '닫기' · 스테퍼 뒤 다음 단계)에서는 Enter 자동 반복을 버린다.
   그 버튼에 닿는 반복은 늘 다른 버튼에서 누른 채 넘어온 키다 — 예전엔 초점이 body 로 빠져 반복이 닿을 곳이 없었는데, 저장 뒤 초점을
   '닫기' 로 옮기자 '저장' 에서 Enter 를 꾹 누르면 다음 반복이 '닫기' 를 눌러 창이 닫혔다(2026-10-19 검토 실측 · B2B·B2C 반복 3·8번).
   그 버튼을 새로 누른 첫 keydown 은 반복이 아니라 그대로 눌린다. 같은 함수라 여러 번 걸어도 한 벌이다. */
const dropHeldEnter = (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); };
const focusHeld = (b) => { b.addEventListener("keydown", dropHeldEnter); b.focus(); };
export function focusAfterDelete(root, idx) {
  if (!focusLost()) return;
  const btns = qsa(root, "[data-action='edit']");
  const b = (idx >= 0 && btns[Math.min(idx, btns.length - 1)]) || qs(root, "[data-action='new']");
  if (b) b.focus();
}
/* ── 상세 창을 닫은 뒤 초점 (B2B·B2C 목록 공용) ─────────────────
   저장·스테퍼·주문취소·담당자 지정은 창을 연 채 목록을 다시 그린다(refreshList — 요약·색·현황이 바로 바뀌게) — 창을 연 연필이
   DOM 에서 떨어져, 창이 닫히며 초점을 돌려줄 곳이 없어 body 로 빠졌다(2026-10-19 실측 · 예전부터 · 다음 Tab 은 문서 밖).
   **초점을 잃었을 때만** 같은 주문 줄의 새 연필로, 그 주문이 필터에서 빠졌으면(접수대기 탭에서 주문접수로 넘김 등) 그 자리에 올라온
   줄의 연필로(focusAfterDelete 와 같은 규칙 · 표가 비면 '신규 주문 등록'). `idx` 는 그 주문 줄이 **마지막으로 목록에 있던** 순번이다
   (호출부가 다시 그리기 전에 잰다). 마우스로 줄을 눌러 연 창은 돌려줄 곳(main)이 살아 있어 건드리지 않는다.
   ⚠️ 스테퍼·주문취소로 그 주문 줄이 색 순서상 멀리 옮겨 가면 초점을 따라 목록이 굴러간다 — **마우스로 닫았으면 굴리지 않는다**
   (초점 테두리가 서지 않는 초점이면 `preventScroll` 그대로). 연필을 마우스로 눌러 연 창을 '닫기' 로 닫자 목록이 1,070px 굴렀다
   (2026-10-19 검토 실측 · B2B 접수대기 첫 줄 → 주문접수 · 예전엔 그대로였다). 키보드로 닫았으면 그 줄이 보이게 굴린다. */
export function focusAfterClose(root, id, idx) {
  if (!focusLost() || !root.isConnected) return;
  const btns = qsa(root, "[data-action='edit']");
  const b = btns.find((x) => x.dataset.id === id) || (idx >= 0 && btns[Math.min(idx, btns.length - 1)]) || qs(root, "[data-action='new']");
  if (!b) return;
  b.focus({ preventScroll: true });
  if (b.matches(":focus-visible")) b.scrollIntoView({ block: "nearest" });
}
/* ── 저장 뒤 창 안 초점 ──
   저장하면 '수정한 항목' 이 0 이 되어 저장 버튼이 잠긴다 — Enter 로 누른 버튼이 잠기며 초점이 body 로 빠졌다(실측 · 이어서 ESC 로
   닫으면 위 focusAfterClose 몫이 되지만 그 사이 Tab 은 창 처음부터 다시 시작했다). 거래처 정보 창의 푸터와 같은 규칙으로 잠기지
   않았으면 저장 버튼에, 잠겼으면 옆 '닫기' 로 옮긴다. 확인 창(B2B 명세서 금액 변경)을 지난 저장은 그 창이 닫히며 잠긴 저장 버튼으로
   초점을 돌려주려다 실패하므로 한 번 더 본다(마이크로태스크 — 확인 창은 확정 처리기 안에서 바로 닫힌다). B2B 저장이 수정 마감에
   막혀 금액·상품을 되돌린 뒤(rejectLocked — 고친 칸이 그것뿐이면 저장 버튼이 잠긴다)에도 같은 일이 생겨 같이 쓴다. */
export function focusAfterSave(panel) {
  const fix = () => {
    if (!panel || !panel.isConnected) return;
    const a = document.activeElement;
    if (!(focusLost() || (a && a.disabled && panel.contains(a)))) return;
    const save = qs(panel, ".ord-ft [data-action='save']");
    const b = save && !save.disabled ? save : qs(panel, ".ord-ft [data-action='close']");
    if (b) focusHeld(b); // '저장' 에서 꾹 누른 Enter 가 '닫기' 를 누르지 않게(위 dropHeldEnter)
  };
  fix();
  queueMicrotask(fix);
}

/* ── 처리 레일 현장사진 — 업로드·다운로드·라이트박스 ──────
   FileReader · data-URL · <a download> · 오버레이 버튼 제외 분기까지
   두 화면이 글자 하나까지 같아야 하는 덩어리. 복붙하면 한쪽만 고쳐진다. */
export function makeImageBox({ get, toast }) {
  const inner = () => {
    const o = get();
    const hasImg = !!o?.image;
    return html`
      ${hasImg
        ? html`<img src="${o.image}" alt="배송 현장 사진" />`
        : html`<div class="ord-imgbox__ph">${icon("camera", { size: 22 })}<span>배송 현장 사진 없음</span></div>`}
      <div class="ord-imgover">
        <button class="ord-imgact" data-action="img-upload" title="이미지 업로드" aria-label="이미지 업로드">${icon("camera", { size: 18 })}</button>
        ${hasImg ? html`
          <button class="ord-imgact" data-action="img-download" title="이미지 다운로드" aria-label="이미지 다운로드">${icon("download", { size: 18 })}</button>
          <button class="ord-imgact" data-action="img-zoom-btn" title="크게 보기" aria-label="크게 보기">${icon("eye", { size: 18 })}</button>
        ` : ""}
      </div>`;
  };

  const zoomIt = () => {
    const o = get();
    if (!o?.image) return;
    openLightbox({ src: o.image, alt: "배송 현장 사진", caption: `${o.orderNo} 배송 현장 사진` });
  };

  let notify = null;
  const onFile = (panel, file) => {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast("이미지 파일만 업로드할 수 있습니다", "warn"); return; }
    const apply = (url) => {
      const o = get();
      if (!o) return;
      o.image = url;
      const box = qs(panel, "[data-slot='imgbox']");
      if (box) { box.classList.add("has"); setHTML(box, inner()); box.title = "클릭하여 크게 보기"; }
      toast("이미지를 업로드했습니다");
      if (notify) notify();
    };
    /* 줄여서 담는다(util/image.js) — B2B 주문은 변경분이 localStorage 에 저장되는데(store.orderOps),
       휴대폰 원본 사진 한 장(수 MB)이 들어가면 용량 한도를 넘어 저장이 실패한다.
       ⚠️ **줄이지 못하는 형식(HEIC 등)은 받지 않는다.** 예전엔 그때 원본을 그대로 읽어 담았는데, 4MB HEIC 한 장이
          들어간 뒤로는 그 주문뿐 아니라 다른 주문·담당자·거래처 저장까지 전부 조용히 실패했다(2026-10-16 검증).
          브라우저가 그리지 못하는 형식은 화면에도 안 보이니 받아 둘 이유도 없다. */
    attachmentOf(file).then((a) => {
      if (a.dataUrl) { apply(a.dataUrl); return; }
      toast("이 형식의 사진은 업로드할 수 없습니다. JPG·PNG 로 다시 업로드해 주세요", "warn");
    });
  };

  const bind = (panel, onUpload) => {
    notify = onUpload;
    on(panel, "click", "[data-action='img-upload']", () => qs(panel, "[data-img-input]")?.click());
    on(panel, "click", "[data-action='img-download']", () => {
      const o = get();
      if (!o?.image) return;
      const a = document.createElement("a");
      a.href = o.image;
      a.download = `${o.orderNo}_배송현장사진`;
      document.body.appendChild(a); a.click(); a.remove();
    });
    on(panel, "click", "[data-action='img-zoom-btn']", () => zoomIt());
    /* 박스 자체 클릭 — 오버레이 버튼 3종은 위에서 처리하므로 제외 */
    on(panel, "click", "[data-action='img-zoom']", (e) => {
      if (e.target.closest("[data-action='img-upload'],[data-action='img-download'],[data-action='img-zoom-btn']")) return;
      if (get()?.image) zoomIt();
      else qs(panel, "[data-img-input]")?.click();
    });
    on(panel, "change", "[data-img-input]", (e, t) => { onFile(panel, t.files?.[0]); t.value = ""; });
  };

  return { inner, bind };
}


/* 헤더 담당자 pill(시안) — 상태 점 + 라벨. 스테퍼·더보기와 같은 36px pill 열에 선다.
   점 색이 곧 상태다: 지정=초록, 미지정=주황(면까지 주황이라 눈에 먼저 걸린다). */
export const managerControl = (name) => html`
  <button class="ord-mgr ${name ? "" : "ord-mgr--empty"}" data-action="pick-manager"
    title="${name ? `담당자 ${name} · 눌러서 변경` : "담당자를 지정하세요"}">
    <span class="ord-mgr__dot"></span>${name ? `담당 ${name}` : "담당자 미지정"}
  </button>`;

/* ── 담당자 지정 모달 — 메인 위에 스택. 지정은 즉시 반영하고
   폼·레일의 다른 미저장 편집은 건드리지 않는다.
   onPick(v) 가 false 를 돌려주면 토스트 없이 닫기만 한다.

   시안(모달 #1 mgr · 440px): 에어브로 = 주문번호 · 타이틀 '담당자 지정' ·
   푸터 좌측 힌트가 "이 선택이 무엇까지 바꾸는지"를 말한다(예전엔 배송완료 알림이 이 담당자에게 간다고 했다 —
   T14 폐기로 지금은 '담당자에게 알림톡은 발송되지 않습니다').
   `eyebrow` 는 **선택 인자**다 — 주문 문맥이 아닌 곳(등록 모달)에서 부르면
   '주문 담당자'가 그 자리를 채운다. ── */
export function openStaffPicker({ current, names, onPick, toast, eyebrow }) {
  /* '지정' 하면 호출부 onPick 이 상세 창의 머리·요약을 다시 그려, 이 창을 연 담당자 버튼이 DOM 에서 떨어진다 — 창이 닫히며
     돌려줄 곳이 없어 초점이 body 로 빠졌다(실측 · B2B·B2C). 연 버튼이 있던 **구역**(`data-slot` — 머리 hd · 요약 sum)을 열 때 잡아 두고,
     초점을 잃었으면 그 구역의 새 담당자 버튼으로 옮긴다. 담당자 미지정 주문을 열자마자 뜬 경우는 창의 첫 칸(머리)이 연 자리다.
     구역에 담당자 버튼이 없는 곳에서 부르면 아무것도 하지 않는다. */
  const opener = document.activeElement;
  const slot = opener && opener.closest ? opener.closest("[data-slot]") : null;
  const backToPick = () => {
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    const b = slot && slot.isConnected ? qs(slot, "[data-action='pick-manager']") : null;
    if (b) b.focus();
  };
  /* names 는 **함수**다 — 담당자 목록은 시스템 관리에서 실시간으로 바뀐다.
     정적 배열로 받으면 방금 추가한 담당자가 안 뜬다. */
  const list = names();
  const cur = current || "";
  /* 목록에 없는 기존 담당자(직원이 삭제된 경우)는 맨 위에 남겨 둔다 —
     조용히 다른 사람으로 재배정되는 것이 가장 나쁜 결과다. */
  const orphan = cur && !list.some((s) => s.name === cur);
  const rows = (orphan ? [{ name: cur, dept: "", orphan: true }, ...list] : list)
    .map((s) => ({ v: s.name, name: s.name, sub: s.dept, orphan: s.orphan }));
  /* 껍데기는 `openRowPicker` 하나다 — 고아 행·radiogroup·확인 게이트·
     `onPick === false` 의 토스트 생략이 세 다이얼로그에서 갈리지 않게. */
  return openRowPicker({
    eyebrow: eyebrow || "주문 담당자",
    title: "담당자 지정",
    /* 직원 알림톡(T13 주문 배정 · T14 담당 주문 배송완료)은 2026-11-30 폐기 — 지정은 주문과 처리 이력에만 남는다.
       '담당자에게' 를 붙여 받는 쪽을 밝힌다(주어 없이 '알림톡은 발송되지 않습니다' 면 이 주문의 거래처 알림(T1 · T2)이 멈추는 것으로도 읽혔다).
       440 창 힌트 칸(≈210px)에 한 줄로 든다(201px · 더 길면 '않습\n니다' 처럼 낱말 가운데서 꺾였다 · 1280x720 실측). */
    hint: "담당자에게 알림톡은 발송되지 않습니다",
    width: 440,
    /* 라벨 앞에 공백을 넣던 옛 트릭(`" 지정"`)은 제거했다 — 아이콘과의 간격은
       `.hm-btn` 의 gap 이 준다. 공백을 남기면 간격이 두 번 들어간다. */
    rows, current: cur, confirmLabel: "지정", confirmIcon: "check", toast,
    empty: "지정할 수 있는 담당자가 없습니다.",
    onPick, pickedMsg: (v) => `담당자를 ${v}(으)로 지정했습니다`,
    onClose: backToPick,
  });
}

/* ══════════════════════════════════════════════════════════════
   주문 상세 모달 v2 — 시안 '주문관리 모달 리모델링'
   모드 없는 상시 편집 · 헤더 스테퍼 · 다크 처리 레일 · 요약/이력 레일.

   두 화면은 **필드 서술자 배열만 다르게 주입**한다. 읽기/편집 두 갈래가
   사라졌으므로 renderFields 하나가 그 자리를 대신한다.
   ══════════════════════════════════════════════════════════════ */

/* ── 헤더 ─────────────────────────────────────────────────── */
export const statusPill = (status) => {
  const st = ORDER_STATUS_STYLE[status] ?? { bg: "var(--c-surface-3)", color: "var(--c-text-4)" };
  return html`<span class="ord-hd__pill" style="background:${st.bg};color:${st.color}">
    <span class="ord-hd__dot" style="background:${st.color}"></span>${status}</span>`;
};

/* 상태 스테퍼 — **앞으로만**. 되돌리기는 막고, 배송완료는 사진·인수자가 있어야 활성.
   잠긴 단계도 클릭은 받는다(왜 안 되는지 토스트로 알려주는 편이 친절하다). */
export function stepper({ status, statuses, canComplete }) {
  const flow = statuses.filter((s) => s !== "취소");
  if (status === "취소") {
    return html`<div class="ord-step">
      <button class="ord-step__btn is-cancel" disabled><span class="ord-step__mark">✕</span>취소됨</button>
    </div>`;
  }
  const cur = flow.indexOf(status);
  return html`<div class="ord-step">
    ${flow.map((s, i) => {
      const done = i < cur, now = i === cur;
      /* 뒤로 가는 단계 + 조건 미충족 배송완료 = 잠금 */
      const locked = i < cur || (s === "배송완료" && !canComplete);
      const cls = now ? "is-now" : done ? "is-done" : locked ? "is-locked" : "";
      return html`<button class="ord-step__btn ${cls}" data-action="step" data-v="${s}"
        ${now ? "disabled" : ""} title="${s}">
        <span class="ord-step__mark">${done ? "✓" : String(i + 1)}</span>${s}</button>`;
    })}
  </div>`;
}

/* 스테퍼로 상태를 바꾸면 호출부가 머리를 다시 그려 누른 단계 버튼이 사라진다. 예전엔 새 '지금' 단계(`.is-now`)에 초점을 줬는데
   그 버튼은 `disabled` 라 초점을 받지 못해 **body 로 빠졌다**(실측 — 키보드로 '주문접수' 를 누르면 다음 Tab 이 창 맨 앞부터).
   그 자리의 다음 Tab 정거장으로 옮긴다: 뒤 단계(잠긴 단계도 — 누르면 이유를 말한다) → 머리의 담당자 → ···.
   초점을 잃었을 때만 옮긴다(위에 다른 창이 떴거나 사람이 이미 둔 초점은 건드리지 않는다).
   ⚠️ 옮겨 준 버튼에서는 꾹 누른 Enter 의 반복을 버린다(위 dropHeldEnter) — 사진·인수자가 있는 접수대기 주문에서 '주문접수' 를 꾹 누르면
   다음 반복이 초점을 받은 '배송완료' 를 눌러 **배송완료로 넘어가고 알림톡까지 나갔다**(되돌릴 수 없다 · 그다음 반복은 담당자 지정 창을
   열었다 — 2026-10-19 검토 실측, 예전부터 · B2B·B2C 반복 6번). */
export function focusAfterStep(panel) {
  const a = document.activeElement;
  if (a && a !== document.body && a.isConnected) return;
  const hd = panel && qs(panel, ".ord-hd__r");
  if (!hd) return;
  const t = qs(hd, ".ord-step__btn.is-now ~ .ord-step__btn:not([disabled])")
    || qs(hd, "[data-action='pick-manager']") || qs(hd, "[data-action='menu']");
  if (t) focusHeld(t);
}

/* `delLock`(선택 · B2B 만 넘긴다) — 지울 수 없는 이유(명세 6.4 정본 문구). 있으면 '주문서 삭제' 가 자물쇠와 함께 잠기고
   그 아래에 이유를 적는다(시안 S-06 '잠긴 달의 삭제 시도'). ⚠️ 잠긴 항목도 **포커스가 가는 버튼**이다(`aria-disabled` +
   `aria-describedby`) — 시안처럼 div 로 두면 키보드 사용자가 이유를 읽을 수 없다. 누르면 호출부가 아무것도 하지 않는다
   (`data-action="delete-locked"`). B2C 는 넘기지 않아 예전 그대로다.
   항목은 `tabindex="-1"` 이다 — 메뉴 안은 화살표로 옮기고 Tab 은 메뉴를 닫고 나간다(아래 `bindOrdMenu`). */
export const ordMenu = ({ delLock } = {}) => html`
  <div class="ord-menu ${delLock ? "ord-menu--wide" : ""}" role="menu" aria-label="주문 더보기">
    <button class="ord-menu__item" role="menuitem" tabindex="-1" data-action="order-cancel">주문취소</button>
    ${delLock
      ? html`<button class="ord-menu__item ord-menu__item--off" role="menuitem" tabindex="-1" aria-disabled="true"
          aria-describedby="ord-del-why" data-action="delete-locked">
          <span class="ord-menu__row"><span>주문서 삭제</span>${icon("lock", { size: 14 })}</span>
          <span class="ord-menu__why" id="ord-del-why">${delLock}</span>
        </button>`
      : html`<button class="ord-menu__item ord-menu__item--danger" role="menuitem" tabindex="-1" data-action="delete">주문서 삭제</button>`}
  </div>`;

/* 헤더 전체 — 주문번호·상태·메타 / 스테퍼·담당자·더보기·닫기 */
export function ordHeader({ order, meta, statuses, canComplete, menuOpen, isNew, delLock }) {
  if (isNew) {
    return html`
      <div class="ord-hd__l">
        <div class="ord-hd__row"><h3 class="ord-hd__no">신규 주문 등록</h3></div>
        <p class="ord-hd__meta">${meta}</p>
      </div>
      <div class="ord-hd__r">
        ${managerControl(order.manager)}
        <button class="ord-iconbtn hm__x" data-action="close" aria-label="닫기">${icon("x", { size: 14 })}</button>
      </div>`;
  }
  return html`
    <div class="ord-hd__l">
      <div class="ord-hd__row">
        <h3 class="ord-hd__no">${order.orderNo}</h3>
        ${statusPill(order.status)}
      </div>
      <p class="ord-hd__meta">${meta}</p>
    </div>
    <div class="ord-hd__r">
      ${stepper({ status: order.status, statuses, canComplete })}
      <span class="ord-hd__vdiv"></span>
      ${managerControl(order.manager)}
      <div class="ord-more">
        <button class="ord-iconbtn ${menuOpen ? "is-on" : ""}" data-action="menu" aria-haspopup="menu"
          aria-expanded="${menuOpen ? "true" : "false"}" aria-label="더보기">⋯</button>
        ${menuOpen ? ordMenu({ delLock }) : ""}
      </div>
      <button class="ord-iconbtn hm__x" data-action="close" aria-label="닫기">${icon("x", { size: 14 })}</button>
    </div>`;
}

/* ── ··· 메뉴 키보드 — `role="menu"` 의 약속(WAI-ARIA 메뉴 버튼) ──────────────────
   메뉴라고 선언해 놓고 키를 주지 않으면 화면낭독기 사용자에게 거짓말이 된다(다이얼로그 규격의 role 정직성 줄과 같은 원칙).
   · 열기: 누르기(Enter·Space·마우스) 또는 ↓ = 첫 항목에 초점 · ↑ = 끝 항목에 초점. 닫기: ··· 를 다시 누르기 · ESC · 항목 고르기 ·
     바깥 클릭(초점은 누른 곳에 둔다 — 아래 host 리스너).
   · 항목 사이: ↑↓(끝에서 되돌아간다) · Home · End. 항목은 tabindex=-1 이라 Tab 은 메뉴를 닫고 ✕ 로, Shift+Tab 은 ··· 로 간다.
   · 잠긴 '주문서 삭제'(aria-disabled)에도 초점이 간다 — 이유가 aria-describedby 로 읽힌다(메뉴의 잠긴 항목은 초점을 받는다).
   머리는 열고 닫을 때마다 통째로 다시 그려진다(호출부 renderHd) — 그래서 초점은 다시 그린 **뒤** 새 요소에 준다.
   ⚠️ ESC 는 여기서 keydown 으로 잡지 않는다 — openModal 의 capture 핸들러가 먼저 받아 모달째 닫는다(ui.js 주석의 그 함정).
      대신 `escape()` 를 돌려주고 호출부가 `openModal({ onEsc })` 에 잇는다: 메뉴가 열려 있으면 메뉴만 닫고(초점이 메뉴에 있었으면
      ··· 로 옮긴다) false(모달은 그대로), 닫혀 있으면 true(예전처럼 모달을 닫는다). 위에 쌓인 다이얼로그가 있으면 openModal 이 이 창에 ESC 를 넘기지 않는다.
   `close()` 는 항목을 고른 뒤 호출부가 부른다 — 메뉴를 닫고 ··· 에 초점을 둔다(그 뒤 여는 확인 창이 닫히면 초점이 ··· 로 돌아온다).
   `refocus()` 는 그 확인 창이 확정하며 머리를 다시 그렸을 때 창의 onClose 에서 부른다 — 초점을 잃었으면 새 ··· 로. */
export function bindOrdMenu(panel, { isOpen, setOpen }) {
  const btn = () => qs(panel, ".ord-more [data-action='menu']");
  const items = () => qsa(panel, ".ord-menu [role='menuitem']");
  const openTo = (last) => {
    setOpen(true);
    const l = items();
    const t = last ? l[l.length - 1] : l[0];
    if (t) t.focus();
  };
  const close = () => {
    setOpen(false);
    const b = btn();
    if (b) b.focus();
  };
  on(panel, "click", ".ord-more [data-action='menu']", () => (isOpen() ? close() : openTo(false)));
  on(panel, "keydown", ".ord-more [data-action='menu']", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    openTo(e.key === "ArrowUp");
  });
  on(panel, "keydown", ".ord-menu [role='menuitem']", (e, t) => {
    const l = items();
    if (!l.length) return;
    const i = l.indexOf(t);
    const to = { ArrowDown: (i + 1) % l.length, ArrowUp: (i - 1 + l.length) % l.length, Home: 0, End: l.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); l[to].focus(); return; }
    if (e.key !== "Tab") return;
    /* 메뉴를 닫으면 머리가 다시 그려져 Tab 의 기본 이동 대상이 사라진다 — 이동을 직접 한다. */
    e.preventDefault();
    const back = e.shiftKey;
    setOpen(false);
    const b = btn();
    const next = b && b.closest(".ord-more")?.nextElementSibling;
    if (!back && next && next.matches("button")) next.focus();
    else if (b) b.focus();
  });
  /* ESC — 초점이 메뉴(또는 ···)에 있었으면 ··· 로 옮긴다. 마우스로 메뉴를 연 채 본문 칸을 눌러 글을 쓰다 ESC 를 누른 경우는
     메뉴만 닫고 초점은 그 칸에 둔다 — 머리만 다시 그려 칸의 커서가 살아 있는데 ··· 로 끌어가면 쓰던 자리를 잃는다(검토 실측). */
  /* ⚠️ 초점이 머리의 **다른** 버튼(담당자 pill·스테퍼·✕)에 있으면 닫으며 머리를 다시 그려 그 버튼이 떨어진다 — 아래 바깥 클릭과
     같이 같은 순번의 새 버튼으로 옮긴다(실측 길: ⋯ 를 연 채 담당자 pill → 담당자 지정 창 ESC → ESC — 예전엔 body). */
  const escape = () => {
    if (!isOpen()) return true;
    const a = document.activeElement;
    if (!a || a === document.body || a.closest(".ord-more")) { close(); return false; }
    const at = a !== panel && panel.contains(a) ? ring().indexOf(a) : -1;
    setOpen(false);
    if (at >= 0 && !a.isConnected) { const n = ring()[at]; if (n) n.focus({ preventScroll: true }); }
    return false;
  };
  /* 바깥 클릭 — 메뉴를 닫는다(WAI-ARIA 메뉴 버튼 관례 · 예전엔 머리 제목·본문·레일을 눌러도 열린 채 남았다). 초점은 누른 곳에 맡긴다.
     ··· 와 메뉴 안(`.ord-more`)은 지금 동작 그대로다 — ··· 재클릭은 위 토글이, 항목은 호출부가 닫는다.
     ⚠️ 듣는 자리는 오버레이의 **버블 단계**다(패널에 위임된 스테퍼·담당자·✕ 처리가 다 돈 뒤). 먼저(capture·mousedown) 닫으면 머리를
        다시 그려 누른 버튼이 DOM 에서 떨어지고, `on()` 위임이 `contains` 로 걸러 그 클릭이 사라진다(mousedown 이면 click 자체가 안 생긴다).
        오버레이는 창과 함께 사라지므로 리스너를 따로 걷지 않아도 된다.
     ⚠️ 닫으면 머리를 통째로 다시 그린다(호출부 setOpen) — 그 클릭이 머리의 버튼에 초점을 두었으면(잠긴 단계를 눌러 토스트만 뜬 경우 등)
        **같은 순번의 새 버튼**으로 옮긴다. 메뉴 항목을 뺀 순번이다(메뉴만 사라지므로 나머지 순번은 그대로다).
     ⚠️ 그 클릭이 위에 다른 창을 열었으면(담당자 pill → 담당자 지정) 지금 닫지 않는다 — 다시 그리면 그 창이 닫힐 때 돌려줄 pill 이
        사라져 초점이 body 로 빠진다. 메뉴는 그 창 뒤에 열린 채 남고 다음 바깥 클릭·ESC 가 닫는다(예전과 같다). */
  const ring = () => qsa(panel, "button, a[href], input, select, textarea, [tabindex]").filter((el) => !el.closest(".ord-menu"));
  const host = panel.closest(".modal-overlay") || panel;
  const outside = (e) => {
    if (!isOpen() || !panel.isConnected) return;
    const t = e.target;
    if (t instanceof Element && t.closest(".ord-more")) return; // 떨어진 노드여도 옛 조상 사슬로 판정된다
    const ovs = document.querySelectorAll(".modal-overlay");
    if (host !== panel && ovs[ovs.length - 1] !== host) return;
    const a = document.activeElement;
    const at = a && a !== panel && panel.contains(a) ? ring().indexOf(a) : -1;
    setOpen(false);
    if (at >= 0 && !a.isConnected) { const n = ring()[at]; if (n) n.focus({ preventScroll: true }); }
  };
  host.addEventListener("click", outside);
  /* ⚠️ 잠긴(disabled) 버튼에는 브라우저가 click 을 보내지 않는다(mousedown·mouseup 도 없다 — pointer 이벤트만 온다 · 실측
     헤드리스 크롬 153: '지금' 단계 · 수정이 없어 잠긴 '저장' 을 눌러도 메뉴가 열린 채 남았다). 그 경우만 pointerup 에서 닫는다 —
     다른 곳까지 pointerup 에서 닫으면 위 ⚠️ 그대로 누른 버튼이 click 전에 떨어진다. 잠긴 버튼은 아무 동작이 없어 순서 문제가 없다. */
  host.addEventListener("pointerup", (e) => {
    const t = e.target;
    if (e.button === 0 && t instanceof Element && t.closest(":disabled")) outside(e);
  });
  /* 초점을 잃었으면 ··· 로 — 메뉴 항목이 연 창(주문취소)이 확정하며 머리를 다시 그리면, 창이 닫힐 때 돌려줄 ··· 가 DOM 에서 떨어져
     초점이 body 로 빠진다(실측 — 그 뒤 Tab 이 창 밖으로 나갔다). 호출부가 그 창의 onClose 에 잇는다. 사람이 이미 둔 초점은 건드리지 않는다. */
  const refocus = () => {
    if (!panel.isConnected) return;
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    const b = btn();
    if (b) b.focus();
  };
  return { close, escape, refocus };
}

/* ── 처리 레일(다크) ──────────────────────────────────────── */
/* 시안 S-06(2026-10-16): 레일 300px 안에 현장사진이 **가로를 가득 채운 3:4**(264×352)로 들어간다. 높이를 맞추려고
   예전 맨 아래 안내문('사진·인수자 저장 시 배송완료 전환 · 알림톡 자동 발송')을 머리줄 캡션으로 올렸다 —
   알림톡 이야기는 캡션의 title 로 남긴다. 상세 모달 두 화면(B2B·B2C)이 같은 레일을 쓴다(둘 다 같은 자동 전환 규칙).
   라벨은 입력 id 와 묶는다(`for` 없는 label 은 눌러도 포커스가 가지 않는다) — 상세 모달은 한 번에 하나뿐이라 id 가 겹치지 않는다. */
export function railV2({ order, imgInner, cap = "저장 시 배송완료 전환" }) {
  return html`
    <aside class="ord-side">
      <div class="ord-side__h">
        <b class="ord-side__t">처리</b>
        <span class="ord-side__cap" title="주문접수 상태에서 사진·인수자를 함께 저장하면 배송완료로 변경되고 배송완료 알림 발송을 요청합니다">${cap}</span>
      </div>
      <div class="ord-drop ${order.image ? "has" : ""}" data-slot="imgbox" data-action="img-zoom"
        title="${order.image ? "클릭하여 크게 보기" : "클릭하여 업로드"}">${imgInner}</div>
      <input type="file" accept="image/*" data-img-input hidden />
      <div class="hm-field">
        <label class="ord-side__lbl" for="ord-rcv">인수자 성함</label>
        <input class="hm-input" id="ord-rcv" data-f="receiver" value="${order.receiver ?? ""}" placeholder="현장에서 수령한 분" />
      </div>
      <div class="hm-field">
        <label class="ord-side__lbl" for="ord-memo">처리 메모</label>
        <textarea class="hm-input" id="ord-memo" data-f="memo" placeholder="담당자 처리 메모 · 특이사항">${order.memo ?? ""}</textarea>
      </div>
    </aside>`;
}

/* ── 요약 · 이력 ──────────────────────────────────────────── */
/** 배송일시까지 잔여 시간 — 경과/임박은 색으로 구분한다 */
/* 일·시간·분 — 큰 단위 둘만, 0 인 작은 단위는 뺀다
   ("3일 2시간" · "3일" · "2시간 40분" · "1시간" · "15분") */
const spanOf = (ms) => {
  const dd = Math.floor(ms / 86400000);
  const hh = Math.floor((ms % 86400000) / 3600000);
  const mm = Math.floor((ms % 3600000) / 60000);
  if (dd) return hh ? `${dd}일 ${hh}시간` : `${dd}일`;
  if (hh) return mm ? `${hh}시간 ${mm}분` : `${hh}시간`;
  return `${mm}분`;
};

export function remainOf(deliverAt) {
  const d = parseFlexDate(deliverAt);
  if (!d) return { label: "-", cls: "" };
  const t = d.getTime() - Date.now();
  /* 지났으면 **얼마나** 지났는지까지 적는다 — '경과'만 있으면 15분 늦은 건과
     사흘 묵은 건이 같아 보여 어느 쪽을 먼저 잡을지 판단할 수 없다. */
  if (t <= 0) return { label: `${spanOf(-t)} 경과`, cls: "is-past" };
  return { label: spanOf(t), cls: t < 86400000 ? "is-soon" : "" };
}

/* 행 서술자: { k, v, empty, action, cls, aria }. action 이 있으면 누르는 줄(button)이고 `v` 에 Html 을 넣어도 된다
   (B2B 의 정산 줄이 상태 칩을 싣는다). action 이 없는 줄의 `v` 는 **문자열만** — title 로도 찍히기 때문이다.
   `aria`(선택 · B2B 정산 줄만) — 누르는 줄의 접근명('거래처 정산회계에서 9월 열기 · 칩 · 금액'). 안 넘기면 속성 자체가 없다.
   `arrowIn`(선택 · B2B 정산 줄만) — `v` 가 '›' 를 스스로 싣는다(줄바꿈할 때 '›' 가 금액과 떨어져 혼자 다음 줄로 가지 않게).
   배송완료된 주문은 '남은시간' 대신 '배송 완료' 라고 말한다(시안 S-06) — '3일 경과' 는 끝난 주문에 아무 뜻이 없다. */
export function summaryBodyV2({ order, rows }) {
  const r = order.status === "배송완료" ? { label: "배송 완료", cls: "" } : remainOf(order.deliverAt);
  return html`
    <div class="ord-sum__head">
      <p class="ord-sum__lbl">배송일시까지 잔여 시간</p>
      <p class="ord-sum__big ${r.cls}">${r.label}</p>
    </div>
    ${rows.map((x) => (x.action
      ? html`<button type="button" class="ord-sum__row ${x.cls || ""}" data-action="${x.action}"
          ${x.aria ? raw(`aria-label="${escapeHtml(x.aria)}"`) : ""}>
          <span class="ord-sum__k">${x.k}</span>
          <span class="ord-sum__v ${x.empty ? "is-empty" : ""}">${x.v}${x.arrowIn ? "" : " ›"}</span></button>`
      : html`<div class="ord-sum__row">
          <span class="ord-sum__k">${x.k}</span>
          <span class="ord-sum__v" title="${x.v}">${x.v}</span></div>`))}`;
}

/* ── 처리 이력 카드(시안 'O-10 주문 상세 처리 이력' · B2B·B2C 공용) ─────────────
   목록은 최대 320px 이고 세로가 모자라면 원장에서 **가장 먼저** 줄어든다(components.css S-06 블록 '처리 이력').
   최신이 맨 아래라 새로 쌓인 줄이 접힌 영역에 숨는다 — 그려질 때마다 끝으로 내려 준다. 함께 하는 일 둘:
   ① 카드 바닥(min-height) = 머리 + **최신 줄 하나가 통째로 보이는 높이**(최신 줄은 36·55·74px 처럼 길이마다 다르다 —
      CSS 로는 알 수 없어 잰다). 그보다 짧은 화면이면 원장(.ord-pane)이 굴러가고 이력은 더 줄지 않는다.
   ② 목록이 넘칠 때만 Tab 정거장(tabindex=0 · '처리 이력 N건')이고 아니면 -1 이다 — ↑↓·PageUp/Down·Home/End 는 브라우저 기본 스크롤.
   창 높이가 바뀌거나(창 크기 조절) 글꼴이 늦게 와 줄 높이가 바뀌면 ResizeObserver 가 ①② 를 다시 하고, 그 직전에 맨 아래였으면
   맨 아래를 지킨다(사용자가 위로 굴려 둔 목록은 건드리지 않는다 — 크롬의 스크롤 고정은 CSS `overflow-anchor: none` 으로 끈다).
   목록이 DOM 에서 떨어지면(renderHist 로 다시 그리거나 창을 닫으면) 관찰을 끊는다. 이력이 없으면(빈 안내문) 카드 바닥만 지운다.
   같은 열의 거래 조건 카드 바닥(머리 + 본문 56px)도 여기서 맞춘다(`fitNote`).
   scope = 상세 창 패널 또는 이력 슬롯(`[data-slot='hist']`) — 둘 다 받는다. */
const histWatch = new WeakMap(); // 이력 카드(.ord-histcard) → 지금 목록을 보는 관찰자 — 다시 그리면 옛 것을 끊는다
const HIST_END_SLACK = 2; // 맨 아래로 치는 여유(px) — 소수점 배율에서 scrollTop 이 1px 모자라게 멈춘다

const borderBottom = (el) => parseFloat(getComputedStyle(el).borderBottomWidth) || 0;

/* 카드 바닥 = (목록 위쪽 − 카드 위쪽 = 위 테두리 + 머리) + 최신 줄 + 아래 테두리. 바닥을 지우고 '카드 − 목록' 으로 재면 안 된다 —
   바닥이 없는 순간 카드(flex-shrink 10000)가 머리보다 작게 눌릴 수 있고(머리는 카드 밖으로 넘치고 목록은 0px), 그러면 바닥을 작게
   잡아 최신 줄이 잘렸다(요약 217px 달의 주문 + 거래 조건 8줄 · 1280x620: 바닥 67px · 맞는 값 77px). 목록의 위치는 눌림과 무관하다. */
function fitHist(list) {
  const card = list.closest(".ord-histcard");
  const latest = list.lastElementChild;
  if (card && latest) {
    const h = list.getBoundingClientRect().top - card.getBoundingClientRect().top + latest.getBoundingClientRect().height + borderBottom(card);
    card.style.minHeight = `${Math.ceil(h - 0.01)}px`; // 소수점 잡음(77.0001)이 1px 를 더하지 않게
  }
  fitNote(card);
  const over = list.scrollHeight - list.clientHeight > 1;
  list.tabIndex = over ? 0 : -1;
}
/* 거래 조건 카드(B2B · 같은 열) 바닥 = 머리 + 본문 바닥(`.ord-note__body` min-height 56px). CSS 의 98px 는 머리가 한 줄일 때 값이라
   회사명이 길어 머리가 두 줄로 꺾이면 본문이 카드 밖으로 20px 삐져나왔다 — 머리를 재서 넣는다(한 줄이면 98px 그대로). */
function fitNote(card) {
  const note = card?.parentElement?.querySelector(":scope > .ord-note");
  const body = note?.querySelector(".ord-note__body");
  if (!body) return;
  const floor = parseFloat(getComputedStyle(body).minHeight) || 0;
  const h = body.getBoundingClientRect().top - note.getBoundingClientRect().top + floor + borderBottom(note);
  note.style.minHeight = `${Math.ceil(h - 0.01)}px`;
}
const histAtEnd = (list) => list.scrollHeight - list.clientHeight - list.scrollTop <= HIST_END_SLACK;
function histToEnd(list) { list.scrollTop = list.scrollHeight; list._histEnd = true; }

export function histScrollEnd(scope) {
  if (!scope) return;
  const list = scope.matches?.(".ord-hist") ? scope : scope.querySelector(".ord-hist");
  const card = list ? list.closest(".ord-histcard") : (scope.closest?.(".ord-histcard") || scope.querySelector(".ord-histcard"));
  const old = card && histWatch.get(card);
  if (old) { old.disconnect(); histWatch.delete(card); }
  if (!list) { if (card) card.style.minHeight = ""; fitNote(card); return; }
  fitHist(list);
  histToEnd(list);
  if (!list._histScrollBound) {
    list._histScrollBound = true;
    list.addEventListener("scroll", () => { list._histEnd = histAtEnd(list); }, { passive: true });
  }
  /* 다시 맞추기는 다음 프레임에 한 번 — 관찰 콜백 안에서 카드 바닥을 바꾸면 더 얕은 목록의 크기가 같은 프레임에 또 바뀌어
     'ResizeObserver loop' 경고가 난다. 맨 아래였는지는 **바뀌기 직전** 값(scroll 이벤트가 적어 둔 것)을 콜백 때 잡아 둔다. */
  let keep = null, raf = 0;
  const refit = () => {
    if (keep === null) keep = list._histEnd !== false;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const k = keep; keep = null;
      if (!list.isConnected) return;
      fitHist(list);
      if (k) histToEnd(list);
    });
  };
  document.fonts?.ready?.then(() => { if (list.isConnected) refit(); });
  if (typeof ResizeObserver === "undefined") return;
  const ro = new ResizeObserver(() => {
    if (!list.isConnected) { ro.disconnect(); cancelAnimationFrame(raf); if (card && histWatch.get(card) === ro) histWatch.delete(card); return; }
    refit();
  });
  ro.observe(list);
  [...list.children].forEach((row) => ro.observe(row)); // 글꼴이 늦게 오면 줄 높이가 바뀐다 — 목록 높이는 그대로일 수 있다
  if (card) histWatch.set(card, ro);
}

/* 한 줄 = 색 점 · 글 상자(시각 + 마디 줄) · 화면낭독기용 한 줄. 줄을 자르지 않는다(말줄임 · title 없음).
   저장된 글을 ' · ' 로 나눈 '마디' 단위로 줄을 바꾼다 — **화면에서만** 나누고 저장값은 그대로다(sr-only 가 전문을 읽는다).
   첫 마디는 그냥 글, 둘째 마디부터는 inline-block 이고 '·' 는 그 왼쪽 14px 칸(CSS ::before). 마디 줄이 상자보다 14px 왼쪽에서
   시작해 **줄 첫머리에 온 마디의 '·' 는 상자(overflow:hidden) 밖으로 밀려 잘린다** — 측정 없이 CSS 만으로 정해진다.
   ⚠️ 마디 span 사이에 공백·줄바꿈 텍스트를 끼우지 말 것(한 줄로 잇는다) — 공백이 끼면 그 폭만큼 줄바꿈 자리가 시안과 달라진다.
   html`` 은 배열을 "" 로 잇는다(dom.js). 시각은 첫 줄 오른쪽(float) — 줄이 길어져도 한 세로줄에 선다. */
export function historyBody(order) {
  const list = Array.isArray(order.history) ? order.history : [];
  if (!list.length) return html`<p class="ord-hist__empty">기록된 처리 이력이 없습니다.</p>`;
  const row = (h, i) => {
    const at = h.at ? String(h.at).slice(5).replace("-", ".") : "";
    const label = String(h.label ?? "");
    /* 빈 마디(' · ' 로 끝나거나 시작하는 글 · 공백뿐인 취소 사유 '주문취소 ·    · 수수료 …')는 그리지 않는다 — 그리면 남는 '·' 가
       보이거나(끝) 빈 첫 마디가 숨김 칸을 차지해 첫 마디의 '·' 가 줄 첫머리에 섰다. 화면에서만 거르고 sr-only 는 저장된 글 그대로다. */
    const [head = "", ...rest] = label.split(" · ").filter((t) => t.trim());
    /* 종류 클래스는 지역 규칙 줄(type "region" — 시안 O-11 호박 면)에만 단다 — 다른 줄의 마크업은 예전과 한 글자도 다르지 않다. */
    return html`<div class="ord-hist__row ${i === list.length - 1 ? "is-latest" : ""}${h.type === "region" ? " is-region" : ""}" role="listitem"><span class="ord-hist__dot" aria-hidden="true" style="background:${HIST_DOT[h.type] || "var(--c-text-faint)"}"></span><div class="ord-hist__txt" aria-hidden="true"><span class="ord-hist__at">${at}</span><div class="ord-hist__line"><span class="ord-hist__head">${head}</span>${rest.map((t) => html`<span class="ord-hist__unit">${t}</span>`)}</div></div><span class="sr-only">${[label, at].filter(Boolean).join(", ")}</span></div>`;
  };
  return html`<div class="ord-hist" role="list" aria-label="처리 이력 ${list.length}건" tabindex="-1">${list.map(row)}</div>`;
}

/* ── 푸터 ─────────────────────────────────────────────────── */
export function footerV2({ dirty, savedAt }) {
  /* 시안 O-04(2026-12-04) — '수정한 항목 N개' 는 왼쪽 글이 아니라 **오른쪽 칩**(닫기 앞)이다. 왼쪽 글 자리는 막는 이유 · 정산 안내 ·
     '변경 없음' · '저장됨' 이 쓴다(setSaveLine 이 두 자리를 함께 고친다). 칩은 live 가 아니다(입력마다 읽히지 않게). */
  const stat = dirty ? "" : savedAt ? `저장됨 · ${savedAt}` : "변경 없음";
  const cls = savedAt && !dirty ? "is-saved" : "";
  return html`
    <span class="ord-ft__stat ${cls}" data-slot="dirty">${stat}</span>
    <span class="ord-ft__cnt" data-slot="dirtycnt" ${dirty ? "" : "hidden"}>${dirty ? `수정한 항목 ${dirty}개` : ""}</span>
    <button class="hm-btn hm-btn--secondary" data-action="close">닫기</button>
    <button class="hm-btn hm-btn--primary" data-action="save" ${dirty ? "" : "disabled"}>
      ${dirty ? "변경사항 저장" : "저장"}</button>`;
}

/* ── 주문서 삭제 확인 ────────────────────────────────────────
   되돌릴 수 없는 일이라 체크 한 번을 받는다(시안). note 를 주면 도메인 경고를
   덧붙인다 — B2B 는 그 달 청구의 근거라 반드시 알려야 한다. */

/* ── 저장 줄 · 칸 표시 (시안 O-04 '주문 상세 창 저장 막기' · 2026-12-04 — B2B · B2C 상세 공용) ─────────────────────
   두 상세 창의 syncDirty 가 입력마다 부른다 — **글자 · 클래스 · 속성만** 바꾼다(카드 · 푸터를 다시 그리지 않는다). */

/** 저장 줄(푸터 왼쪽)과 '수정한 항목 N개' 칩을 제자리에서 고친다.
 *  `lock = { head, tail }` 이면 빈 필수 칸으로 잠긴 모습이다 — '저장 잠김' 알약(자물쇠 · 색에만 기대지 않는다) + 굵은 앞마디('필수 1건: 리본문구')
 *  + 뒤 글(정산 안내 · 다른 막는 이유 · 주문자 연락처의 까닭). 아니면 `text` 한 줄과 `cls`(is-block · is-dirty · is-saved · "").
 *  같은 글이면 다시 쓰지 않는다(이 자리는 live 가 아니지만 칸의 aria-describedby 로 이어져 있어 조각을 갈면 읽는 중에 끊긴다). */
export function setSaveLine(panel, { text = "", cls = "", tip = "", lock = null, count = 0 } = {}) {
  if (!panel) return;
  const stat = qs(panel, "[data-slot='dirty']");
  if (stat) {
    const key = lock ? `L|${lock.head}|${lock.tail}` : `T|${text}`;
    if (stat.dataset.k !== key) {
      stat.dataset.k = key;
      if (lock) setHTML(stat, html`<span class="ord-ft__lock">${icon("lock", { size: 12 })}저장 잠김</span> <b class="ord-ft__why">${lock.head}</b>${lock.tail}`);
      else stat.textContent = text;
    }
    stat.className = `ord-ft__stat ${lock ? "is-block is-req" : cls}`;
    if (tip) stat.title = tip; else stat.removeAttribute("title");
  }
  const cnt = qs(panel, "[data-slot='dirtycnt']");
  if (cnt) {
    const t = count ? `수정한 항목 ${count}개` : "";
    if (cnt.textContent !== t) cnt.textContent = t;
    cnt.hidden = !count;
  }
}
/** 저장 줄에서 '수정한 항목 N개' 앞마디를 던다 — 그 숫자는 오른쪽 칩이 말한다(정본 글 orderSaveLineOf 는 그대로 둔다 · 시험이 그 글을 본다). */
export function dropCountLead(text, n) {
  const lead = `수정한 항목 ${n}개`;
  const t = String(text || "");
  if (t === lead) return "";
  return t.startsWith(`${lead} · `) ? t.slice(lead.length + 3) : t;
}
/** 빈 칸 이유 뒤에 다른 이유 · 안내를 잇는다 — 앞 글이 마침표로 끝나면 띄어쓰기로, 아니면 ' · ' 로. */
export const joinReason = (tail, rest) => (!rest ? tail : /\.$/.test(tail) ? `${tail} ${rest}` : `${tail} · ${rest}`);

const markCtlOf = (panel, k) =>
  qs(panel, `input[data-f='${k}'], textarea[data-f='${k}']`)
  || qs(panel, `[data-dd-f='${k}'] .dd-trigger`)
  || (k === "deliverAt" ? qs(panel, "[data-dtp] .ord-dtp__trigger") : null);
/** 칸 표시를 제자리에서 고친다.
 *  - 빈 필수 칸: 경고 표지([data-miss]) · 칸 `.is-miss` · 자리표시 '비어 있음 · 필수' · `aria-invalid` · 저장 줄을 설명으로 잇기(linkReason).
 *  - 수정한 칸: 꼬리표([data-tag]) '수정함'. 번호 꼴이 틀린 칸은 '형식 틀림'(빨강). 빈 칸에는 꼬리표를 겹치지 않는다(자리표시가 말한다).
 *  @param gaps     data/order-required requiredGapsOf 결과
 *  @param edited   수정한 칸 키(Set · 배열)
 *  @param reqKeys  이 창에서 비울 수 없는 칸의 키
 *  @param reasonEl 저장 줄(막힌 이유가 적히는 자리)
 *  @param blocked  저장 줄이 지금 그 이유를 말하고 있는가(수정한 항목이 있을 때) */
export function syncFieldMarks(panel, { gaps = [], edited = [], reqKeys = [], reasonEl = null, blocked = false } = {}) {
  if (!panel) return;
  const gapBy = new Map(gaps.map((g) => [g.k, g]));
  const ed = edited instanceof Set ? edited : new Set(edited);
  qsa(panel, "[data-miss]").forEach((el) => { el.hidden = !gapBy.has(el.dataset.miss); });
  qsa(panel, "[data-tag]").forEach((el) => {
    const k = el.dataset.tag;
    const g = gapBy.get(k);
    const bad = !!g && g.why === "phone";
    const text = bad ? PHONE_BAD_TAG : EDITED_TAG;
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle("is-bad", bad);
    el.hidden = !(bad || (ed.has(k) && !g));
  });
  for (const k of reqKeys) {
    const ctl = markCtlOf(panel, k);
    if (!ctl) continue;
    const g = gapBy.get(k);
    /* 빈 칸(· 날짜만 있는 배송일시)은 분홍 면 `.is-miss`, 번호 꼴이 틀린 칸은 값이 보이게 흰 면 + 빨간 테두리 `.is-bad`(시안 O-04). */
    ctl.classList.toggle("is-miss", !!g && g.why !== "phone");
    if (k === "ordererPhone") ctl.classList.toggle("is-bad", !!g && g.why === "phone");
    if (ctl.matches("input, textarea")) {
      if (ctl.dataset.ph === undefined) ctl.dataset.ph = ctl.getAttribute("placeholder") || "";
      const ph = g && g.why === "empty" ? MISSING_PLACEHOLDER : ctl.dataset.ph;
      if (ctl.getAttribute("placeholder") !== ph) ctl.setAttribute("placeholder", ph);
      ctl.setAttribute("aria-required", "true");
    }
    if (reasonEl) linkReason(ctl, reasonEl, !!g && blocked);
    if (g) ctl.setAttribute("aria-invalid", "true");
  }
}
