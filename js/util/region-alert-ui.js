/* ============================================================
   region-alert-ui.js — 주문 창의 지역 규칙 알림 · 주문금액 칸 오른쪽 글 · 그 아래 한 줄의 화면 조각(시안 O-11 · 2026-12-11 W8).
   판정 · 글은 js/data/region-alert.js 하나이고 이 파일은 그 결과를 그리기만 한다. CSS 는 components.css 'O-11' 블록(공용 이름 —
   창이 body 에 붙어 페이지 스코프가 닿지 않는다 · 등록 창 `.modal-panel--ordnew` · 상세 `.modal-panel--ord` 양쪽에서 쓴다).

   live 칸 약속(CLAUDE.md 함정 'role=status 칸'):
     · 칸은 **늘 두고 안쪽만** 넣고 뺀다 — 비었을 때 display:none 으로 감추지 않는다(다음 글을 읽지 않는 화면낭독기가 있다).
       빈 칸은 높이 0 이다(안쪽을 replaceChildren() 로 비워 공백 글자가 남지 않게 — `:empty` 가 맞도록).
     · 글이 **바뀔 때만** 쓴다(지문 data-k · putIfChanged) — 배송지 한 글자마다 같은 알림을 되풀이해 읽지 않고, 칸 안 버튼('되돌리기')이
       떨어져 그 클릭 · 초점이 사라지지 않게.
     · 입력 중에는 카드 · 스텝을 다시 그리지 않고 이 칸들만 제자리에서 고친다(배송지 textarea 의 형제라 커서 · 한글 조합에 닿지 않는다).
   ============================================================ */
import { html, setHTML } from "../dom.js";
import { icon } from "../icons.js";

/**
 * 글이 **바뀔 때만** 갈아 끼운다 — 같은 글로 다시 쓰면 aria-live 칸(요청자 요약 · 주문금액 오른쪽 글 · 아래 한 줄 · 레일 숫자)이 글자를 칠 때마다 같은 문장을
 * 되풀이해 읽히고(O-01 이식 검증 2의 2), 안에 있던 버튼('되돌리기')이 떨어져 그 클릭 · 초점이 사라진다. 비교는 브라우저가 직렬화한
 * 마크업끼리(템플릿 문자열과 innerHTML 은 따옴표 · 엔티티 모양이 달라 바로 비교할 수 없다).
 * ⚠️ 평문 문자열을 넘겨도 이스케이프한다(html`${body}`) — setHTML 처럼 날것으로 넣지 않는다.
 * @returns {boolean} 실제로 갈아 끼웠으면 true
 */
export function putIfChanged(e, body) {
  const t = document.createElement("template");
  t.innerHTML = (typeof body === "string" ? html`${body}` : body).toString();
  if (t.innerHTML === e.innerHTML) return false;
  e.replaceChildren(t.content);
  return true;
}

/** 닫는 괄호 바로 뒤 조사가 다음 줄 맨 앞으로 떨어지지 않게 그 사이에 WORD JOINER(U+2060)를 넣는다 — 화면에서만
 *  ('고른 상품(근조바구니)은' · `.ord-ralert` 는 keep-all 이라 ')' 뒤가 줄바꿈 자리였다). 글 데이터 · 지문은 그대로다. */
const glueParticle = (s) => String(s || "").replace(/\)(?=[은는이가을를의에과와])/g, ")⁠");

/** 알림 상자 하나(regionAlertText 결과). 꼬리표 = 아이콘 + 낱말(색에만 기대지 않는다) · 글 세 줄(둘째 · 셋째는 있을 때만). */
export function regionAlertBox(view) {
  if (!view) return html``;
  return html`<div class="ord-ralert ord-ralert--${view.tone}"><span class="ord-ralert__tag">${icon(view.icon, { size: 12 })}<span>${view.tag}</span></span><span class="ord-ralert__body"><span class="ord-ralert__head">${glueParticle(view.head)}</span>${view.notice ? html`<span class="ord-ralert__note">${view.notice}</span>` : ""}${view.status ? html`<span class="ord-ralert__stat">${view.status}</span>` : ""}</span></div>`;
}

/**
 * 늘 있는 알림 칸(role=status · aria-live=polite). 처음 글을 함께 넣을 수 있다(view — 없으면 빈 칸).
 * @param {string} id         칸 id(배송지 칸의 aria-describedby 로 이을 수 있다 — 막는 알림이 아니라 aria-invalid 는 걸지 않는다)
 * @param {object|null} view  regionAlertText 결과
 * @param {"row"|"cell"} [place]  row = 배송지 줄 **다음 형제**(줄 하나처럼 — 값 칸 왼쪽 끝에 맞춘다) · cell = 배송지 값 칸 안(입력 아래)
 */
export function regionAlertSlot(id, view = null, place = "row") {
  return html`<div class="ord-ralert-live ord-ralert-live--${place}" id="${id}" role="status" aria-live="polite" data-k="${view ? view.key : ""}">${view ? regionAlertBox(view) : ""}</div>`;
}

/** 알림 칸을 고친다 — 지문(data-k)이 같으면 쓰지 않는다. 알림이 없으면 안쪽을 비운다(칸은 남는다). @returns {boolean} 썼으면 true */
export function syncRegionAlert(slot, view) {
  if (!slot) return false;
  const k = view ? view.key : "";
  if ((slot.dataset.k || "") === k) return false;
  slot.dataset.k = k;
  if (view) setHTML(slot, regionAlertBox(view));
  else slot.replaceChildren();
  return true;
}

/* ── 주문금액 칸 오른쪽 글 · 바로 아래 한 줄(2026-12-11 운영자 결정 W8 — 예전 '단가 기준' 줄을 걷고 그 자리에 둔다) ──────────
   판정 · 글은 data/region-alert.js amountNoteOf 하나. 두 칸 모두 **늘 있는 live 칸**이고 비면 안쪽이 비어 높이 0(아래 한 줄) ·
   폭 0(오른쪽 글)이다 — display:none 으로 감추지 않는다. 고칠 때는 syncAmountNote(글이 바뀔 때만 — putIfChanged). CSS 는
   components.css 'O-11' 블록의 `.ord-amtside` · `.ord-amtnote*` · `.ord-refill*`. */

/** 오른쪽 글 칸 — 주문금액 칸 · '원' 바로 뒤(같은 줄). @param {object|null} n amountNoteOf 결과 */
export function amountSideSlot(id, n = null) {
  return html`<span class="ord-amtside" id="${id}" aria-live="polite">${n ? n.side : ""}</span>`;
}

/**
 * 아래 한 줄 안쪽 — 글[ · 작은 글] + (다시 채웠으면) 문장 + 28px 테두리 '되돌리기' 버튼. 말할 것이 없으면 빈 마크업.
 * ⚠️ 조각 사이에 공백 글자를 두지 않는다(빈 칸이 :empty 여야 높이 0).
 * @param {object|null} n          amountNoteOf 결과
 * @param {string} restoreAction   되돌리기 버튼의 data-action(창마다 — 위임 처리기가 듣는다)
 */
export function amountNoteBody(n, restoreAction = "amt-restore") {
  if (!n || (!n.text && !n.refill)) return html``;
  return html`${n.text ? html`<span class="ord-amtnote__main"><span class="ord-amtnote__t ${n.tone ? `is-${n.tone}` : ""}">${n.text}</span>${n.sub ? html`<span class="ord-amtnote__sub">${n.sub}</span>` : ""}</span>` : ""}${n.refill
    ? html`<span class="ord-refill"><span class="ord-refill__t">${n.refill.text}</span><button type="button" class="ord-refill__undo" data-action="${restoreAction}">${n.refill.restore}</button></span>` : ""}`;
}

/** 아래 한 줄 칸 — 주문금액 줄 **다음 형제**(라벨 없음 · 값 칸 왼쪽 끝에 맞춘다 · role=status). 처음 글을 함께 넣을 수 있다. */
export function amountNoteSlot(id, n = null, restoreAction = "amt-restore") {
  return html`<div class="ord-amtnote" id="${id}" role="status" aria-live="polite">${amountNoteBody(n, restoreAction)}</div>`;
}

/** 두 칸을 제자리에서 고친다 — 글이 바뀔 때만 쓴다(되돌리기 버튼이 떨어져 그 클릭 · 초점이 사라지지 않게). 칸이 없으면 건너뛴다. */
export function syncAmountNote(sideEl, noteEl, n, restoreAction = "amt-restore") {
  if (sideEl) putIfChanged(sideEl, n ? n.side : "");
  if (noteEl) putIfChanged(noteEl, amountNoteBody(n, restoreAction));
}
