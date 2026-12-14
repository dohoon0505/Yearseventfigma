/* ============================================================
   imm-deliver.js — 등록 창(B2B · B2C) 배송일시 칸의 '즉시배송' 버튼과 칸 아래 한 줄(시안 O-3 · 2026-12-03).
   두 등록 창이 같은 조각을 쓴다(상세 창에는 버튼이 없다 — N28 ⓖ). 슬롯 계산은 util/date.js 한 곳(포털 주문 2단계와 같은 규칙).

   - 버튼(트리거 오른쪽): 이름은 18:30:00 까지(영업 전 포함) '즉시배송', 그 뒤 '익일 빠른배송'. 창이 열린 동안 1분마다 **이름만**
     다시 판정한다(채운 값 · 안내는 그대로 — 모드를 저장하지 않으므로 직원이 본 값을 몰래 바꾸지 않는다).
   - 누르면 immSlot(지금) 값으로 채우고 피커(sync)를 맞춘다. 스텝을 다시 그리지 않는다(초점은 버튼에 남는다).
   - 칸 아래 한 줄(늘 있는 role=status · 비면 높이 0 · 글이 바뀔 때만 쓴다 — putIfChanged):
       · 지금 값 = 버튼으로 채운 값이면 꼬리표 '{버튼 이름}으로 채움' + 도착 목표 한 줄(누른 순간의 갈래)
       · 날짜만 있으면(시각 미입력) 세모 경고 + '배송 시각이 비어 있습니다. …'(요청사항의 '배송 희망: …' 줄을 따옴)
       · 그 밖에는 빈 칸
     어느 길로든(피커 · 자동작성) 값이 채운 값과 달라지면 꼬리표 · 안내를 걷는다(시안 O03-s-edited).
   ============================================================ */
import { html } from "../dom.js";
import { icon } from "../icons.js";
import { BIZ, IMM_HOURS, IMM_NEXT, immSlot, immLabel, deliverAtState } from "./date.js";
import { putIfChanged } from "./region-alert-ui.js";

const p2 = (n) => String(n).padStart(2, "0");
const OPEN = () => `${p2(BIZ.openH)}:00`;
const CLOSE = () => `${p2(BIZ.closeH)}:${p2(BIZ.closeM)}`;
const NEXT = () => `${p2(IMM_NEXT.h)}:${p2(IMM_NEXT.m)}`;

/** 꼬리표 — 누른 버튼의 이름을 따른다('즉시배송으로 채움' / '익일 빠른배송으로 채움'). */
export const immTagText = (phase) => `${immLabel(phase)} 적용`;

/** 도착 목표 한 줄 — 숫자는 BIZ · IMM_HOURS · IMM_NEXT 와 채운 시각에서 만든다(손으로 적지 않는다).
 *  영업 중은 포털 글과 글자까지 같고, 영업 전 · 마감 뒤는 시안 O-3 글이다(포털 글은 그대로 둔다). */
export function immNoteText({ phase, time }) {
  if (phase === "beforeOpen") return `영업 시작(${OPEN()}) 전에 접수한 주문은 오늘 ${NEXT()}경 도착을 목표로 합니다.`;
  if (phase === "afterClose") return `오늘 영업시간(${OPEN()}~${CLOSE()})이 종료되어 익일 ${NEXT()}경 도착을 목표로 합니다.`;
  return `영업시간에 접수한 주문은 오늘 ${time}경 도착을 목표로 합니다(접수 후 약 ${IMM_HOURS}시간 · 늦어도 ${CLOSE()}).`;
}

/** 시각 미입력 경고 — 요청사항에 그 날짜의 '배송 희망: …' 줄(문자 자동작성이 남긴 단서)이 있으면 따옴표로 그 줄을 보인다.
 *  없으면 그 마디를 뺀 문장(지은 글 — 피커에서 날짜만 골랐거나 요청사항에서 그 줄을 지운 경우). */
export function noTimeText(request, date) {
  const line = String(request || "").split(/\r?\n/).map((s) => s.trim())
    .find((s) => s.startsWith(`배송 희망: ${date}`));
  return line
    ? `배송 시각이 입력되지 않았습니다. 요청사항의 ‘${line}’ 항목을 확인하고 시각을 선택해 주세요.`
    : "배송 시각이 입력되지 않았습니다. 시각을 선택해 주세요.";
}

/** 버튼 마크업 — 트리거 오른쪽. 이름은 지금 시각으로 판정한다. */
export const immButton = (now = new Date()) =>
  html`<button type="button" class="ordnew-imm" data-action="imm-fill">${icon("zap", { size: 14 })}<span data-imm-name>${immLabel(now)}</span></button>`;

/** 칸 아래 한 줄 — 늘 있는 live 칸(안쪽에 공백 글자를 두지 않는다 — :empty 가 맞도록). 배송일시 줄 **다음 형제**로 둔다. */
export const dtNoteSlot = (id) => html`<div class="ordnew-dtnote" id="${id}" role="status" aria-live="polite"></div>`;

/** 칸 아래 한 줄의 안쪽(빈 값이면 빈 Html). keep.filled = 버튼으로 채운 { value, phase, time } | null. */
function noteBody(v, keep, request) {
  const st = deliverAtState(v);
  const f = keep && keep.filled;
  if (st === "full" && f && f.value === v) {
    return html`<span class="ordnew-dttag">${immTagText(f.phase)}</span><span class="ordnew-dtnote__t">${immNoteText(f)}</span>`;
  }
  if (st === "date") {
    return html`<span class="ordnew-dtnote__warn">${icon("alert-triangle", { size: 13 })}<span>${noTimeText(request, v)}</span></span>`;
  }
  return html``;
}

/**
 * 버튼 · 칸 아래 한 줄을 잇는다.
 * @param {Element} scope   버튼 · 칸을 담은 요소(스텝 본문)
 * @param {object} o
 *   - slot     칸 아래 한 줄(dtNoteSlot) 요소
 *   - keep     창이 열린 동안 남는 { filled } — 스텝을 다시 그려도(자동작성) 채운 사실을 잃지 않게 호출부가 들고 있다
 *   - get()    지금 배송일시 값
 *   - set(v)   값을 쓴다(호출부의 피커 set 과 같은 함수 — 정산 달 · 푸터를 고친다)
 *   - picker   makeDateTimePicker 핸들(sync() · isOpen() — 열려 있으면 sync 가 줄을 고치지 않는다 · 호출부가 피커 onClose 에서 sync 를 부른다)
 *   - request()  요청사항 글(시각 미입력 경고가 단서 줄을 찾는다)
 *   - watch    (선택) 요청사항 입력 칸 — 고치면 경고 줄을 다시 맞춘다
 * @returns {{ sync(): void, destroy(): void }}
 */
export function bindImmDeliver(scope, { slot, keep, get, set, picker, request, watch }) {
  const btn = scope && scope.querySelector("[data-action='imm-fill']");
  const name = btn && btn.querySelector("[data-imm-name]");
  /* 피커가 열린 동안은 칸 아래 한 줄을 고치지 않는다(2026-12-03 고침 A1 — 줄이 서면 창 높이가 변해 열린 패널이 뛰었다).
     호출부가 피커의 onClose 에서 다시 부른다. 높이를 바꾸지 않는 것(푸터 · 트리거 · 정산 달 안내)은 호출부가 지금처럼 바로 고친다. */
  const sync = () => {
    if (picker && picker.isOpen && picker.isOpen()) return;
    if (slot) putIfChanged(slot, noteBody(get(), keep, request ? request() : ""));
  };
  const rename = () => { if (name) { const n = immLabel(new Date()); if (name.textContent !== n) name.textContent = n; } };
  const onClick = () => {
    const s = immSlot(new Date());
    keep.filled = { value: s.value, phase: s.phase, time: s.time };
    rename();
    if (get() !== s.value) set(s.value);
    if (picker) picker.sync();
    sync();
  };
  /* 누른 채 둔 Enter 의 자동 반복은 버린다 — 같은 값을 다시 쓸 뿐이지만 등록 창의 다른 트리거와 같은 약속이다. */
  const onKey = (e) => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); };
  if (btn) { btn.addEventListener("click", onClick); btn.addEventListener("keydown", onKey); }
  /* 요청사항 칸(watch)을 고치면 경고가 따오는 줄도 따라간다(글이 같으면 쓰지 않는다). */
  if (watch) watch.addEventListener("input", sync);
  const timer = setInterval(rename, 60000);
  sync();
  return {
    sync,
    destroy() {
      clearInterval(timer);
      if (watch) watch.removeEventListener("input", sync);
      if (btn) { btn.removeEventListener("click", onClick); btn.removeEventListener("keydown", onKey); }
    },
  };
}
