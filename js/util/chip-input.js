/* ============================================================
   chip-input.js — 칩 입력(여러 값을 한 칸에 낱말 단위로 넣는 칸) 공용 부품.
   처음 쓰는 곳: 지역별 반입설정 규칙 추가 · 수정 창(util/region-rule-dialogs.js — 시도 별칭 · 시군구 · 장소 · 허용상품 · 시안 X-3).
   CSS 는 쓰는 화면의 패널 스코프에 둔다(지금은 css/pages/admin-region-rules.css `.modal-panel--regrule .chipin*`) —
   다른 화면이 쓰게 되면 components.css 로 올린다(CLAUDE.md '공용 클래스는 components.css').

   마크업(chipInput):
     <div class="chipin" data-chipin="{name}">
       <span class="chipin__chip" data-v="{값}"><span class="chipin__t">{값}</span>
         <button type="button" class="chipin__x" aria-label="{값} 빼기" data-chip-x>✕</button></span> …
       <input class="chipin__in" id="{id}" type="text" … />
       <span class="sr-only" role="status" data-chipin-say></span>      ← 넣고 뺀 것을 화면낭독기에 한 마디
     </div>
   약속(bindChipInputs):
     - 확정: Enter · 쉼표(,) · 붙여 넣은 글의 쉼표 · 줄바꿈 · 탭 · 칸을 떠날 때(남은 글) · 입력 칸에 쉼표가 섞여 들어올 때.
     - 값은 앞뒤 공백만 덜고 **안쪽 띄어쓰기는 지킨다**('중앙U병원' ≠ '중앙 U병원') · 빈 값 · 이미 있는 같은 글자는 넣지 않는다.
     - ⚠️ IME 조합 중(한글 조합)의 Enter 는 확정으로 치지 않는다(`e.isComposing` · keyCode 229) — 조합을 끝내는 Enter 가 칩을 만들면
       마지막 글자가 조합 전 모양으로 잘린 칩이 생겼다(크롬은 조합을 끝내는 Enter 에 keydown 을 isComposing:true 로 보낸다).
     - 입력 칸이 빈 채 Backspace → 마지막 칩을 뺀다(초점은 입력 칸 그대로).
     - 칩의 ✕ → 그 칩을 빼고 초점은 다음 칩의 ✕ → 없으면 입력 칸.
     - 상자의 빈 곳을 누르면 입력 칸으로 초점.
     - 칩을 다시 그리지 않는 쪽으로 고친다: 넣고 뺄 때 그 칩 하나만 붙이고 뗀다(입력 칸의 커서 · 초점이 산다).
     - 값이 바뀌면 onChange(name, values, how) — how = "add" | "remove" | "blur"(떠날 때 남은 글을 확정해 바뀐 경우).
       칸을 떠나면(값이 그대로여도) onBlur(name) — 호출부가 '건드린 칸' 을 표시하는 자리.
   ⚠️ 칩 버튼의 반복 Enter(e.repeat)는 버린다 — ✕ 를 누르면 초점이 다음 칩의 ✕ 로 옮겨 가 꾹 누른 한 번이 칩을 모두 지웠다.
   ============================================================ */
import { html, on, qs, qsa } from "../dom.js";
import { icon } from "../icons.js";

/** 칩 하나 Html. */
export const chipHtml = (v) => html`<span class="chipin__chip" data-v="${v}"><span class="chipin__t">${v}</span><button type="button" class="chipin__x" aria-label="${v} 제외" data-chip-x>${icon("x", { size: 12 })}</button></span>`;

/**
 * 칩 입력 칸 Html.
 * @param {{ name: string, id: string, values?: string[], placeholder?: string, describedBy?: string }} o
 */
export function chipInput({ name, id, values = [], placeholder = "", describedBy = "" } = {}) {
  return html`<div class="chipin" data-chipin="${name}">${values.map(chipHtml)}<input class="chipin__in" id="${id}" type="text" autocomplete="off" spellcheck="false" placeholder="${placeholder}" ${describedBy ? html`aria-describedby="${describedBy}"` : ""} /><span class="sr-only" role="status" data-chipin-say></span></div>`;
}

/** 그 칸의 지금 값(칩 순서). */
export function chipValues(box) {
  return box ? qsa(box, ".chipin__chip").map((c) => c.dataset.v) : [];
}

/** 붙여 넣은 글 · 쉼표가 섞인 글을 값들로 나눈다. */
export const splitChips = (text) => String(text ?? "").split(/[,\n\r\t]+/).map((s) => s.trim()).filter(Boolean);

/**
 * 위임 걸기 — root(창 패널) 에 한 번. 칸은 data-chipin 으로 찾는다.
 * @param root
 * @param {{ onChange?: (name, values, how) => void, onBlur?: (name) => void }} o
 * @returns {() => void} off
 */
export function bindChipInputs(root, { onChange, onBlur } = {}) {
  const boxOf = (el) => el.closest("[data-chipin]");
  const say = (box, text) => {
    const s = qs(box, "[data-chipin-say]");
    if (!s) return;
    /* 같은 글이 이어지면(같은 값을 넣고 빼고) 읽히지 않으니 한 번 비웠다가 다음 틱에 쓴다 */
    s.textContent = "";
    setTimeout(() => { if (s.isConnected) s.textContent = text; }, 30);
  };
  const fire = (box, how) => { if (onChange) onChange(box.dataset.chipin, chipValues(box), how); };

  /** 값들을 넣는다 — 넣은 것이 있으면 true. 입력 칸 앞에 칩을 붙인다(다시 그리지 않는다). */
  function addValues(box, list) {
    const input = qs(box, ".chipin__in");
    const have = chipValues(box);
    const added = [];
    list.forEach((v) => {
      if (!v || have.includes(v) || added.includes(v)) return;
      added.push(v);
      const tpl = document.createElement("template");
      tpl.innerHTML = String(chipHtml(v));
      input.before(tpl.content.firstElementChild);
    });
    if (added.length) say(box, `${added.map((v) => `‘${v}’`).join(" ")} 추가`);
    return added.length > 0;
  }
  function removeChip(box, chip) {
    const v = chip.dataset.v;
    chip.remove();
    say(box, `‘${v}’ 제외`);
  }
  /** 입력 칸의 글을 확정(남은 글 전부) — 바뀌었으면 true. */
  function commitText(box) {
    const input = qs(box, ".chipin__in");
    const parts = splitChips(input.value);
    input.value = "";
    return addValues(box, parts);
  }

  const offs = [];
  offs.push(on(root, "keydown", ".chipin__in", (e, t) => {
    const box = boxOf(t);
    if (e.isComposing || e.keyCode === 229) return; // 한글 조합 중 — 확정으로 치지 않는다
    if (e.key === "Enter" || e.key === ",") {
      if (e.key === "Enter" && !t.value.trim()) { if (e.key === "Enter") e.preventDefault(); return; } // 빈 칸 Enter 가 창의 다른 동작(폼 제출 등)으로 새지 않게
      e.preventDefault();
      if (commitText(box)) fire(box, "add");
      return;
    }
    if (e.key === "Backspace" && t.value === "" && !e.repeat) {
      const chips = qsa(box, ".chipin__chip");
      const last = chips[chips.length - 1];
      if (last) { e.preventDefault(); removeChip(box, last); fire(box, "remove"); }
    }
  }));
  /* 쉼표가 섞여 들어온 글(IME 가 만든 쉼표 · 자동 완성)은 쉼표 앞까지 확정하고 뒤는 칸에 남긴다 */
  offs.push(on(root, "input", ".chipin__in", (e, t) => {
    if (e.isComposing) return;
    if (!/[,\n\r\t]/.test(t.value)) return;
    const box = boxOf(t);
    const segs = t.value.split(/[,\n\r\t]/);
    const rest = segs.pop();
    t.value = rest.replace(/^\s+/, "");
    if (addValues(box, segs.map((s) => s.trim()).filter(Boolean))) fire(box, "add");
  }));
  offs.push(on(root, "paste", ".chipin__in", (e, t) => {
    const text = e.clipboardData ? e.clipboardData.getData("text") : "";
    if (!/[,\n\r\t]/.test(text)) return; // 낱말 하나면 브라우저 기본(칸에 붙는다 — 확정은 Enter · 떠날 때)
    e.preventDefault();
    const box = boxOf(t);
    const before = t.value.slice(0, t.selectionStart ?? t.value.length);
    const after = t.value.slice(t.selectionEnd ?? t.value.length);
    t.value = "";
    if (addValues(box, splitChips(`${before}${text}${after}`))) fire(box, "add");
  }));
  offs.push(on(root, "focusout", ".chipin__in", (e, t) => {
    const box = boxOf(t);
    if (!document.hasFocus()) return; // 브라우저 창 자체가 초점을 잃었을 때(Alt+Tab)는 적던 글을 둔다
    if (t.value.trim() && commitText(box)) fire(box, "blur");
    else t.value = t.value.trim() ? t.value : "";
    if (onBlur && !(e.relatedTarget && box.contains(e.relatedTarget))) onBlur(box.dataset.chipin);
  }));
  offs.push(on(root, "click", "[data-chip-x]", (e, t) => {
    const box = boxOf(t);
    const chip = t.closest(".chipin__chip");
    const next = chip.nextElementSibling && chip.nextElementSibling.classList.contains("chipin__chip")
      ? qs(chip.nextElementSibling, "[data-chip-x]") : qs(box, ".chipin__in");
    removeChip(box, chip);
    next.focus();
    fire(box, "remove");
  }));
  offs.push(on(root, "keydown", "[data-chip-x]", (e) => {
    if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
  }));
  /* 상자의 빈 곳(칩 · 입력 밖)을 누르면 입력 칸으로 — 칸 전체가 한 입력처럼 보이므로 */
  offs.push(on(root, "mousedown", "[data-chipin]", (e, t) => {
    if (e.target === t) { e.preventDefault(); qs(t, ".chipin__in").focus(); }
  }));
  return () => offs.forEach((f) => f());
}
