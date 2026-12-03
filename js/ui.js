/* ============================================================
   ui.js — shared UI factories
   pageTitle() · openModal() (focus-trapped) · tableGrid() (DataTable)
   ============================================================ */
import { html, setHTML, on, qsa } from "./dom.js";
import { icon } from "./icons.js";
import { hourOptions, minOptions, clampMin, deliverAtState, NO_TIME_WORD, NEED_TIME_TEXT } from "./util/date.js";

/* ── 주문 목록 행 색 범례 ────────────────────────────────
   색만 깔아 두면 "이 분홍은 뭐죠"를 매번 묻는다(시인성 우선 규약).
   견본은 행과 **같은 `ordrow--*` 클래스**를 쓴다 — 색을 따로 적으면 언젠가
   행과 어긋난다. 톤 클래스가 넘겨 주는 `--row-tone` 을 그대로 받아 칠한다.
   `cancel:false` 는 취소 상태가 없는 화면(거래처 포털)용. */
export const rowToneLegend = ({ cancel = true } = {}) => html`
  <span class="rt-leg">
    <span class="rt-leg__i"><i class="rt-sw ordrow--wait"></i>접수대기</span>
    <span class="rt-leg__i"><i class="rt-sw ordrow--today"></i>당일·지연</span>
    <span class="rt-leg__i"><i class="rt-sw ordrow--booked"></i>예약</span>
    <span class="rt-leg__i"><i class="rt-sw"></i>배송완료</span>
    ${cancel ? html`<span class="rt-leg__i"><i class="rt-sw ordrow--void"></i>취소</span>` : ""}
  </span>`;

/* ── PageTitle (ports PageTitle.tsx) ────────────────────── */
/* `desc`(선택) — 제목 옆 한 줄 설명(S-01 관리자 정산회계 시안). 없으면 예전 모습 그대로다. */
export function pageTitle({ icon, imgSrc, title, desc, action } = {}) {
  return html`
    <div class="page-title">
      <div class="page-title__main">
        ${imgSrc
          ? html`<img class="page-title__img" src="${imgSrc}" alt="" />`
          : icon
          ? html`<span class="page-title__emoji">${icon}</span>`
          : ""}
        <h1>${title}</h1>
        ${desc ? html`<span class="page-title__desc">${desc}</span>` : ""}
      </div>
      ${action ? html`<div>${action}</div>` : ""}
    </div>
  `;
}

/* ── 리모델 시안 머리글 ──────────────────────────────────
   28px 제목 + 32px 아이콘 + 17px 부제(+ 선택적 아래 구분선).
   공용 `pageTitle()` 은 22px bold 에 부제 슬롯이 없다 — 그걸 고치면 옛 화면 15개가
   전부 따라 바뀌므로 새 규격을 옆에 둔다. claude.ai/design 리모델 시안을 이식한
   화면들이 쓴다(상품 규격 안내·프로필 저장공간…). 페이지마다 복제하지 말 것. */
export function pageHead({ imgSrc, title, desc, rule = false, action } = {}) {
  return html`
    <div class="page-hd ${rule ? "page-hd--rule" : ""}">
      <div class="page-hd__l">
        <h1>${imgSrc ? html`<img src="${imgSrc}" alt="" />` : ""}${title}</h1>
        ${desc ? html`<p>${desc}</p>` : ""}
      </div>
      ${action ? html`<div class="page-hd__r">${action}</div>` : ""}
    </div>
  `;
}

/* ── DataTable grid (ports DataTable.tsx) ───────────────── */
/* rowClass(row, idx) → 행에 추가할 클래스. 그룹 접기처럼 같은 그리드 위에서 행 종류를
   구분해야 할 때 쓴다(미전달 시 기존과 동일). */
export function tableGrid({ columns, rows, rowKey, rowClass, compact = false, fit = false }) {
  const cols = columns.map((c) => c.width ?? "1fr").join(" ");
  const acls = (a) => (a === "center" ? "is-center" : a === "right" ? "is-right" : "");
  return html`
    <div
      class="table-grid ${compact ? "table-grid--compact" : ""} ${fit ? "table-grid--fit" : ""}"
    >
      <div class="table-grid__head" style="grid-template-columns:${cols}">
        ${columns.map(
          (c) => html`<div class="table-grid__cell ${acls(c.align)}">${c.headerLabel ?? c.label}</div>`
        )}
      </div>
      ${rows.map(
        (row, idx) => html`
          <div
            class="table-grid__row ${rowClass ? rowClass(row, idx) : ""}"
            data-rowkey="${rowKey(row, idx)}"
            style="grid-template-columns:${cols}"
          >
            ${columns.map(
              (c) => html`<div class="table-grid__cell ${acls(c.align)}">${c.render(row, idx)}</div>`
            )}
          </div>
        `
      )}
    </div>
  `;
}

/* 행 아무 데나 눌러 그 행을 여는 표 — tableGrid 가 찍는 `data-rowkey` 위에서만 돈다.
   주문 3화면(#/admin/b2c · #/admin/orders · #/app/orders)과 상품 규격 안내가 함께 쓴다.
   ⚠️ 가드 둘이 핵심이다.
     1) 안쪽 컨트롤은 비켜 간다 — 안 그러면 셀 안 연필/별을 눌렀을 때 그 버튼의 동작과
        행 열기가 **둘 다** 터진다.
     2) 드래그 선택 중이면 열지 않는다 — 표 본문을 긁어 복사하는 흐름이 흔하다.
   ⚠️ `tableGrid` 옆에 산다(예전엔 util/order-screen.js). 상품 화면이 그 모듈을 import 하면
      드롭다운·데이트피커·모달 그래프가 통째로 딸려 오는데, 이 함수는 순수 DOM 플러밍이라
      그럴 이유가 없다. order-screen.js 가 기존 호출부 호환으로 재수출한다. */
export const onRowOpen = (root, open) =>
  on(root, "click", ".table-grid__row[data-rowkey]", (e, t) => {
    if (e.target.closest("button, a, input, select, textarea, label")) return;
    if (!window.getSelection().isCollapsed) return;
    open(t.dataset.rowkey);
  });

/* ── Modal chrome with ESC / backdrop / focus-trap ──────── */
/* 열려 있는 모달 전부 — 라우트가 바뀔 때 일괄 정리한다.
   페이지 cleanup 은 **자기가 연 것만** 안다. 주문 모달 위에 스택되는 담당자 피커처럼
   컴포넌트가 스스로 연 모달은 페이지가 모르므로 남아서 다음 화면을 덮는다. */
const OPEN_MODALS = new Set();

/* Tab 이 닿을 수 있는 **후보** 셀렉터 — 실제로 닿는지는 아래 `tabbables()` 가 한 번 더 거른다. */
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** 창 안에서 Tab 이 실제로 멈추는 요소(문서 순서). 트랩의 처음·끝과 창을 열 때의 첫 초점이 이것을 본다.
 *  셀렉터만으로 고르면 브라우저가 건너뛰는 요소가 처음·끝으로 뽑혀, 그 요소에 초점이 있을 때만 막는
 *  트랩이 엉뚱한 자리를 지킨다(2026-10-17 실측 — 발급 처리 창 진행 중 처음이자 끝이 잠긴 선택 행이었다).
 *  빼는 것: tabindex=-1 인 버튼(로빙 선택 행의 나머지 · ⋯ 메뉴 항목 — `button:not([disabled])` 가 잡는다) ·
 *  disabled 인데 tabindex=0 인 요소(선택된 행이 잠긴 경우 — `[tabindex]` 가 잡는다) · inert 안 ·
 *  보이지 않는 것(hidden·display:none·visibility:hidden — 닫힌 배송일시 피커의 달력·숨긴 스텝). */
function tabbables(root) {
  return qsa(root, FOCUSABLE).filter((el) => {
    if (el.tabIndex < 0 || el.matches(":disabled") || el.closest("[inert]")) return false;
    if (typeof el.checkVisibility === "function") {
      return el.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true });
    }
    return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  });
}
/* 모달 오버레이 **밖**(body 로 따로 붙은) 팝오버 — 그 안의 Tab 은 팝오버 몫이라 트랩이 빼앗지 않는다.
   지금의 드롭다운·배송일시 피커·날짜 칸 피커는 모두 창 안에 살아 이 가드에 걸리지 않는다(창 안이면 창 순서대로 돈다). */
const OUTSIDE_POPOVER = ".dd, .ord-dtp, .dpk";

/* 창을 **닫은** 키를 누른 채로 두면 — 그 키를 뗄(또는 새로 누를) 때까지 문서 전체에서 자동 반복을 버린다.
   ✕·닫기·'지정' 같은 버튼에서 Enter 를 꾹 누르면 첫 keydown 이 창을 닫고 초점이 여는 버튼으로 돌아가는데, 다음 반복이
   그 버튼을 다시 눌러 창이 다시 열렸다(2026-10-19 검토 실측 — 여는 쪽 반복 버리기만 있으면 다시 열린 창이 나머지 반복을
   모두 버려 **늘 열린 채** 끝났다: ✕ 꾹 1·2·3·8번 · 푸터 '닫기' · 스택 위 ✕ · 담당자 지정 '지정' 모두. 그 전엔 반복 수에 따라
   열렸다 닫혔다 했다). 창이 사라진 뒤라 창별 리스너로는 못 막아 모듈 하나가 키마다 한 벌만 건다. */
const SWALLOWING = new Set();
function swallowHeldRepeat(key) {
  if (SWALLOWING.has(key)) return;
  SWALLOWING.add(key);
  const onDown = (e) => {
    if (e.key !== key) return;
    if (!e.repeat) { off(); return; } /* 새로 누른 키 — 예전 그대로 동작한다 */
    e.preventDefault(); /* keypress 가 안 생겨 버튼 click 이 일어나지 않는다 */
    e.stopImmediatePropagation();
  };
  const onUp = (e) => { if (e.key === key) off(); };
  function off() {
    SWALLOWING.delete(key);
    document.removeEventListener("keydown", onDown, true);
    document.removeEventListener("keyup", onUp, true);
    window.removeEventListener("blur", off);
  }
  document.addEventListener("keydown", onDown, true);
  document.addEventListener("keyup", onUp, true);
  window.addEventListener("blur", off); /* 창 밖에서 떼면 keyup 이 오지 않는다 */
}

/**
 * openModal({ panelClass, body, labelledBy, onClose }) → { panel, close, render }
 * - body: Html|string for the panel inner content
 * - render(newBody): swap panel content (state-driven modals) and re-focus-trap
 * - any element with [data-modal-close] (e.g. backdrop, X button) closes it
 */
export function openModal({ panelClass = "", body, labelledBy, onClose, onEsc } = {}) {
  const prevFocus = document.activeElement;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML =
    `<div class="modal-overlay__backdrop" data-modal-close></div>` +
    `<div class="modal-panel ${panelClass}" role="dialog" aria-modal="true"${
      labelledBy ? ` aria-labelledby="${labelledBy}"` : ""
    } tabindex="-1"></div>`;
  const panel = overlay.querySelector(".modal-panel");
  setHTML(panel, body);
  document.body.appendChild(overlay);
  OPEN_MODALS.add(close); /* function 선언이라 호이스팅된다 */

  let closed = false;
  let tabBack = null; /* 브라우저에 맡긴 Tab 의 방향(true = Shift) — 그 이동이 끝날 때까지만 산다(아래 trapTab) */
  let tabTimer = 0;
  /* ── 창을 연 키의 자동 반복 버리기 ──
     창을 여는 버튼에서 Enter 를 누른 채로 두면 자동 반복 keydown 이 **창의 첫 초점**(작은 창은 ✕)을 누른다 —
     창이 열리자마자 닫히고, 초점이 돌아간 여는 버튼을 다음 반복이 다시 눌러 열고 닫기를 되풀이했다(2026-10-19 실측:
     반복 1·3번이면 닫힌 채, 8·20번이면 4·10번 닫혔다 다시 열린 채 끝났다 · 거래처 창 위 담당자 관리(스택)도 같다).
     첫 초점이 ✕ 가 아닌 창은 더 나쁘다 — 입금 확인 창은 '되돌릴 수 없음' 체크가 반복마다 켜졌다 꺼졌고, 담당자 미지정
     주문의 연필을 꾹 누르면 저절로 뜬 담당자 지정 창이 닫힌 뒤 머리 스테퍼가 눌려 접수대기가 '주문접수' 로 **저장됐다**
     (반복 3번이면 충분했다). 그래서 창을 연 뒤 **그 키를 새로 누르거나 뗄 때까지** 창 안으로 들어오는 반복 Enter·Space 를
     버린다(`settled` — 키마다). 반복은 늘 같은 키의 첫 keydown 뒤에만 오므로, 창을 연 뒤 새로 누른 키(마우스로 연 창에서
     누른 Enter 등)는 첫 keydown 에 `settled` 가 되어 예전 그대로다 — 버리는 것은 '창을 열 때 이미 눌려 있던 키' 의 반복뿐이다.
     ⚠️ 행 버튼의 반복 막기(contacts-modal.js · profile.js)는 다른 문제(초점이 다음 줄로 옮겨 가는 연쇄)라 그대로 둔다.
     닫는 쪽(창을 닫은 키의 반복)은 `down` — 닫는 순간 눌린 채인 키를 `swallowHeldRepeat` 에 넘긴다. */
  const HELD_KEYS = ["Enter", " "];
  const settled = new Set();
  const down = new Set();
  function dropHeldRepeat(e) {
    if (HELD_KEYS.includes(e.key)) down.add(e.key);
    if (!HELD_KEYS.includes(e.key) || settled.has(e.key)) return false;
    if (!e.repeat) { settled.add(e.key); return false; }
    if (!overlay.contains(e.target)) return false;
    e.preventDefault(); /* 버튼의 click 활성화 · 입력칸의 글자 · 스크롤을 막는다 */
    e.stopImmediatePropagation(); /* 창 안 keydown 위임(Enter 로 고르기 등)에도 닿지 않게 — 문서 capture 라 대상보다 먼저다 */
    return true;
  }
  function onKeyUp(e) {
    if (HELD_KEYS.includes(e.key)) { settled.add(e.key); down.delete(e.key); }
  }
  function close() {
    if (closed) return;
    closed = true;
    OPEN_MODALS.delete(close);
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("keyup", onKeyUp, true);
    document.removeEventListener("focusin", onFocusIn, true);
    down.forEach(swallowHeldRepeat); /* Space 는 keyup 에 누르므로 여기 오지 않는다 — 닫은 Enter 의 반복만 */
    clearTimeout(tabTimer);
    overlay.remove();
    if (prevFocus && prevFocus.focus) prevFocus.focus();
    onClose && onClose();
  }
  function focusFirst() {
    (tabbables(panel)[0] || panel).focus();
  }
  function onKey(e) {
    if (dropHeldRepeat(e)) return; /* 맨 앞 — 스택된 아래 창이 이 창보다 먼저 듣지만 대상이 이 창 안이라 거기서는 지나간다 */
    if (document.querySelector(".lightbox")) return; /* 라이트박스 우선 */
    /* 스택된 모달 지원: 최상위(마지막에 열린) 오버레이만 ESC/Tab 처리 —
       오버레이가 1개뿐인 기존 사용처는 항상 최상위라 무영향. */
    const overlays = document.querySelectorAll(".modal-overlay");
    if (overlay !== overlays[overlays.length - 1]) return;
    if (e.key === "Escape") {
      /* 배송일시 피커가 열려 있으면 ESC 는 피커 몫이다. 상시 편집 모달에서 ESC 한 번에
         미저장 편집이 통째로 날아가는 것을 막는다. capture 등록 순서상 이 가드가 아니면
         피커 쪽 stopPropagation 이 늦어 소용이 없다.
         ⚠️ ESC 만 양보한다 — 예전엔 피커가 열려 있으면 Tab 까지 통째로 놓아 Shift+Tab 이
            뒤 화면 표로 빠져나갔다(2026-10-17 실측 36~37번). 피커는 창 안에 있어 창 순서대로 돈다. */
      const dtp = document.querySelector(".ord-dtp.is-open");
      if (dtp && overlay.contains(dtp)) return;
      e.preventDefault();
      /* 닫기 전에 한 번 물어볼 기회 — `false` 를 돌려주면 닫지 않는다.
         ⚠️ 호출부가 자기 capture 리스너로 ESC 를 가로채는 것은 소용이 없다.
            이 핸들러가 `openModal` 안에서 **먼저** 등록되므로 같은 단계에서는
            등록 순서가 이긴다(등록 위저드의 이중 확인이 실제로 죽어 있었다). */
      if (onEsc && onEsc() === false) return;
      close();
    } else if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      trapTab(e);
    }
  }
  /* ── Tab 가두기 ──
     예전엔 '초점이 처음(끝) 요소일 때만' 막았다. 창 본문의 글자처럼 초점을 받지 않는 곳을 누르면 초점이
     패널 자체(tabindex=-1)로 가는데, 거기서 Shift+Tab 은 처음 요소가 아니라 막지 않아 뒤 화면 버튼으로
     나갔다(2026-10-17 실측 — 모든 작은 창 · 거래처 창 · 주문 상세 · 등록 위저드 · 스택된 창은 아래 창으로).
     지금 규칙: 초점이 **창 밖이거나 패널 자체**면 Tab → 처음, Shift+Tab → 끝. 창 안이면 그 자리 **뒤(앞)에
     Tab 후보가 없을 때만** 끝 → 처음(처음 → 끝)으로 감고, 가운데는 브라우저 순서에 맡긴다 — 로빙 선택 행·
     내용만 있는 스크롤 칸(크롬은 Tab 으로 닿게 한다)·⋯ 메뉴의 자체 Tab 처리를 그대로 두기 위해서다.
     그래도 브라우저 이동이 창 밖에 떨어지면(후보 판정과 브라우저가 어긋난 경우) `onFocusIn` 이 되돌린다. */
  const FOLLOWING = Node.DOCUMENT_POSITION_FOLLOWING;
  function trapTab(e) {
    if (e.defaultPrevented) return; /* 앞선 capture 리스너가 이미 옮겼다 */
    const a = document.activeElement;
    if (a && a !== document.body && !a.closest(".modal-overlay") && a.closest(OUTSIDE_POPOVER)) return;
    const f = tabbables(panel);
    if (!f.length) {
      /* 닿을 곳이 없다(진행 중이라 전부 잠긴 창) — 패널에 붙잡아 둔다 */
      e.preventDefault();
      if (a !== panel) panel.focus({ preventScroll: true });
      return;
    }
    const first = f[0];
    const last = f[f.length - 1];
    let to = null;
    if (!a || a === panel || !panel.contains(a)) to = e.shiftKey ? last : first;
    else if (e.shiftKey) { if (!f.some((el) => el.compareDocumentPosition(a) & FOLLOWING)) to = last; }
    else if (!f.some((el) => a.compareDocumentPosition(el) & FOLLOWING)) to = first;
    if (to) {
      e.preventDefault();
      to.focus();
      return;
    }
    tabBack = e.shiftKey;
    clearTimeout(tabTimer);
    /* 기본 이동은 keydown 바로 뒤 같은 작업 안에서 일어난다 — 마이크로태스크는 그보다 먼저 돌아 쓸 수 없다 */
    tabTimer = setTimeout(() => { tabBack = null; }, 0);
  }
  function onFocusIn(e) {
    if (tabBack === null) return;
    const back = tabBack;
    tabBack = null;
    if (overlay.contains(e.target)) return;
    const f = tabbables(panel);
    (f.length ? (back ? f[f.length - 1] : f[0]) : panel).focus();
  }
  overlay.addEventListener("click", (e) => {
    if (e.target.closest("[data-modal-close]")) close();
  });
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("focusin", onFocusIn, true);
  focusFirst();

  return {
    panel,
    close,
    render(newBody) {
      setHTML(panel, newBody);
      focusFirst();
    },
  };
}

/** 열려 있는 모달을 전부 닫는다(최근에 연 것부터). 라우터가 화면 전환 때 호출한다. */
export function closeAllModals() {
  [...OPEN_MODALS].reverse().forEach((close) => {
    try {
      close();
    } catch (e) {
      console.error("[modal] close failed", e);
    }
  });
  OPEN_MODALS.clear();
}

/** openLightbox({ src, alt, caption, closeOnError }) — 이미지 원본 비율 확대 보기.
 *  세로형(2:3) 사진을 화면 높이에 맞춰 크게 보여준다. ESC/클릭으로 닫힘.
 *  `closeOnError`(선택 · 공개 배송완료 리포트만 넘긴다 · 2026-12-03 시안 L-01) — 큰 사진 주소가 깨지면 열자마자 닫는다(아래 img error 줄).
 *  넘기지 않으면 예전과 한 글자도 다르지 않다. */
export function openLightbox({ src, alt = "", caption = "", closeOnError = false } = {}) {
  const prevFocus = document.activeElement;
  const el = document.createElement("div");
  el.className = "lightbox";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", caption || alt || "이미지 크게 보기");

  const img = document.createElement("img");
  img.src = src;
  img.alt = alt;
  el.appendChild(img);

  const btn = document.createElement("button");
  btn.className = "lightbox__close";
  btn.setAttribute("aria-label", "닫기");
  btn.innerHTML = icon("x", { size: 20 });
  el.appendChild(btn);

  if (caption) {
    const cap = document.createElement("p");
    cap.className = "lightbox__cap";
    cap.textContent = caption;
    el.appendChild(cap);
  }

  let closed = false;
  /* ── 창을 연 키·닫은 키의 자동 반복 버리기(openModal 과 같은 장치 · 2026-10-19) ──
     확대 버튼에서 Enter 를 누른 채로 두면 반복 keydown 이 라이트박스의 유일한 초점인 닫기 버튼을 눌러 열리자마자 닫히고,
     초점이 돌아간 확대 버튼을 다음 반복이 다시 눌러 열렸다 닫혔다 했다(포털 상품 규격 안내 실측: 꾹 1 닫힘 · 2 열림 · 3 닫힘 ·
     8 열림(5번 열림) — 주문 창 안 사진도 같다). 닫기 버튼을 꾹 누르면 반대로 닫혔다 다시 열렸다. openModal 의 `dropHeldRepeat` 와
     같은 규칙으로, 연 뒤 그 키를 **새로 누르거나 뗄 때까지** 라이트박스 안 반복 Enter·Space 를 버리고(`settled` — 키마다),
     닫는 순간 눌린 채인 키(`down`)는 모듈의 `swallowHeldRepeat` 에 넘겨 돌아간 여는 버튼이 다시 눌리지 않게 한다.
     공개 배송완료 리포트(`js/public-delivery.js`)도 2026-12-03(시안 L-01)부터 ES 모듈로 이 함수를 쓴다 — 예전엔 비모듈 IIFE 라
     이 규칙과 `swallowHeldRepeat` 를 복제해 갖고 있었다(그 복제는 걷었다). 그 페이지만의 '사진 주소가 깨지면 저절로 닫기' 는
     `closeOnError` 인자다. */
  const HELD = ["Enter", " "];
  const settled = new Set();
  const down = new Set();
  function onKeyUp(e) {
    if (HELD.includes(e.key)) { settled.add(e.key); down.delete(e.key); }
  }
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("keyup", onKeyUp, true);
    down.forEach(swallowHeldRepeat);
    el.remove();
    if (prevFocus && prevFocus.focus) prevFocus.focus();
  }
  function onKey(e) {
    if (HELD.includes(e.key)) {
      down.add(e.key);
      if (!settled.has(e.key)) {
        if (!e.repeat) settled.add(e.key); /* 연 뒤 새로 누른 키 — 예전 그대로(닫기) */
        else if (el.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      }
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation(); /* 아래 모달의 ESC 핸들러보다 먼저 소비 */
      close();
    } else if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      /* Tab 가두기 — 초점을 받는 것은 닫기 버튼 하나뿐이라 Tab·Shift+Tab 모두 그 자리에 둔다.
         라이트박스가 떠 있으면 openModal 의 트랩은 비켜서므로(그쪽 onKey 첫 줄) 여기가 유일한 트랩이다 —
         예전엔 Tab 이 뒤 화면(셸 링크)으로, Shift+Tab 이 아래 주문 상세 창의 버튼으로 빠졌다(2026-10-17 실측). */
      e.preventDefault();
      btn.focus();
    }
  }
  el.addEventListener("click", (e) => {
    if (e.target === el || e.target.closest(".lightbox__close")) close();
  });
  /* 큰 사진 주소가 깨지면 열자마자 닫는다(`closeOnError` — 공개 배송완료 리포트). 이 닫힘은 여는 키의 첫 자동 반복(보통 0.5초 뒤)보다
     먼저 와서 `down` 이 비어 있다 — 그대로 두면 Enter 를 꾹 누르는 동안 반복마다 다시 열고 닫았다(2026-10-19 그 페이지 실측: 꾹 8 = 9번 열림).
     그래서 이 길만 두 키의 반복을 넘겨 버린다. 누르고 있지 않았다면 다음 키 입력(새로 누름 · 뗌)에 스스로 풀려 아무 일도 없다. */
  if (closeOnError) img.addEventListener("error", () => { HELD.forEach((k) => down.add(k)); close(); });
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.body.appendChild(el);
  btn.focus();

  return { close };
}

/* simpleModal(구 Modal.tsx 크롬 — `.hm__head`/`.hm__foot` 를 손으로 조립하던 작은 모달)은 2026-09-26 에 지웠다.
   마지막 호출부 다섯(가입 거부 · 리본 문구 · 보내는분 · 주문 접수 확인 · 회사정보 수정)을 공용 다이얼로그
   (`js/util/dialog.js` openDialog)로 옮겼다. 작은 창은 그 규격 하나다 — 이 헬퍼를 되살리지 말 것. */

/* ── Custom dropdown (harim mob 스타일 · 선택 행 블루) ─────────
   makeDropdown(rootEl, { unit, options, get, set }) → { renderTrigger, open, close, destroy }
   rootEl 은 .dd-trigger + .dd-panel 을 포함해야 한다. 값 목록은 options() 로 지연 평가.
   문서 click/ESC 로 바깥 닫힘을 등록하며, 한 번에 하나의 .dd 만 열린다. destroy() 로
   모든 리스너 해제(페이지 cleanup 에서 호출). 거래명세서 등 다른 페이지 재사용 예정. */
export function makeDropdown(root, { unit = "", options, get, set, label, optHtml } = {}) {
  const trigger = root.querySelector(".dd-trigger");
  const panel = root.querySelector(".dd-panel");
  /* 표시 텍스트: label 이 있으면 값→라벨 매핑(값≠표시, 예: 담당자 index→"이름 · 직위"),
     없으면 기존처럼 값+단위. label 미전달 시 완전 하위호환. */
  const fmt = (v) => (label ? label(v) : v + unit);
  /* optHtml(선택) — 펼친 목록의 한 줄만 다르게 그린다(관리자 B2B 등록의 주문상품: 상품명 + 오른쪽 적용 단가 · 시안 O-01).
     **이미 이스케이프한 HTML 문자열**을 돌려줘야 한다(innerHTML 로 들어간다). 트리거 글자는 그대로 label 이다. */
  const optFmt = (v) => (optHtml ? optHtml(v) : fmt(v));
  /* title 도 같이 채운다 — 좁은 칸(주문 모달 상품)에서 말줄임되면 전문을 볼 길이 없다 */
  const renderTrigger = () => { const t = fmt(get()); trigger.textContent = t; trigger.title = t; };
  const close = () => {
    if (!root.classList.contains("open")) return;
    root.classList.remove("open");
    trigger.setAttribute("aria-expanded", "false");
  };
  function open() {
    document.querySelectorAll(".dd.open").forEach((d) => { if (d !== root) d.classList.remove("open"); });
    panel.innerHTML = options()
      .map((v) => `<button type="button" class="dd-opt ${v === get() ? "sel" : ""}" role="option" aria-selected="${v === get()}" data-v="${v}">${optFmt(v)}</button>`)
      .join("");
    root.classList.add("open");
    trigger.setAttribute("aria-expanded", "true");
    const sel = panel.querySelector(".dd-opt.sel");
    if (sel) panel.scrollTop = sel.offsetTop - panel.clientHeight / 2 + sel.offsetHeight / 2;
  }
  const onTrigger = () => (root.classList.contains("open") ? close() : open());
  const onPanel = (e) => {
    const o = e.target.closest("[data-v]");
    if (!o) return;
    set(o.dataset.v);
    renderTrigger();
    close();
    /* 키보드(Enter·Space — click 의 detail 0)로 골랐으면 트리거로 초점을 돌려준다 — 닫힌 목록 안에 남은 초점은 다음 그리기에 body 로
       빠져 다음 Tab 이 화면 맨 앞부터였다(관리자 B2B 등록 발송 프로필 · 이식 검증 2 '기존 결함'). 마우스로 고른 경우는 예전 그대로다
       (트리거가 `:focus` 모양으로 남지 않게). set() 이 초점을 다른 곳(새 창 등)으로 옮겼거나 트리거가 다시 그려져 떨어졌으면 건드리지 않는다. */
    if (e.detail === 0 && panel.contains(document.activeElement) && trigger.isConnected) trigger.focus({ preventScroll: true });
  };
  const onDoc = (e) => { if (!root.contains(e.target)) close(); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  trigger.addEventListener("click", onTrigger);
  panel.addEventListener("click", onPanel);
  document.addEventListener("click", onDoc);
  document.addEventListener("keydown", onKey);
  renderTrigger();
  return {
    renderTrigger,
    open,
    close,
    destroy() {
      trigger.removeEventListener("click", onTrigger);
      panel.removeEventListener("click", onPanel);
      document.removeEventListener("click", onDoc);
      document.removeEventListener("keydown", onKey);
    },
  };
}

/* ── Custom datepicker (드롭다운과 동일한 트리거/패널 디자인) ───
   makeDatepicker(rootEl, { get, set, min, max }) → { renderTrigger, close, destroy }
   rootEl: .dd-trigger + .cal-panel(.cal-title/.cal-prev/.cal-next/.cal-grid).
   get()/set(v) 는 "YYYY-MM-DD" 문자열. min/max 는 00:00 기준 Date (선택 범위).
   범위 밖 날짜·월이동 화살표는 자동 비활성. 드롭다운과 .dd/.open 을 공유해 상호 배타적.

   선택 인자(2026-12-02 · 작은 창 안 날짜 칸 — 커스텀 제휴기업 계약 창). **안 넘기면 예전과 한 글자도 다르지 않다**(필터 기간 · 포털 주문 4단계):
     fixed      true 면 패널을 position:fixed 로 띄우고 좌표를 직접 잰다(아래 → 위 → 화면 안으로 당기기 — makeDateTimePicker.place() 와 같은
                순서 · 같은 근거). 작은 창 본문(.dlg-body)은 스크롤 칸이라 absolute 패널이 잘린다(CLAUDE.md '모달 안 팝오버는 fixed').
                달을 옮기면(6주 ↔ 5주 달) 다시 재고, 창 크기 · 조상 스크롤을 따라가며, 트리거가 스크롤 칸 밖으로 나가면 닫는다.
                ⚠️ 담는 모달 패널은 transform 없는 등장 애니메이션(hmPopOrd)이어야 한다 — 아니면 그 0.18초 동안 fixed 가 다시 갇힌다.
     refocus    true 면 날짜를 고른 뒤 초점이 패널 안에 있었으면 트리거로 돌려준다(패널이 닫히며 누른 날 칸이 숨어 body 로 빠졌다 —
                작은 창에서는 다음 Tab 이 창 처음으로 갔다).
     today      'YYYY-MM-DD' — 오늘 표시를 붙일 날(기본은 예전처럼 min 날짜에 붙는다 · min 이 오늘인 호출부의 약속).
     openAt()   값이 비었을 때 달력을 열 달의 날 'YYYY-MM-DD' | ""(기본은 오늘).
     markEmpty  true 면 값이 없을 때 트리거에 `is-empty` 를 단다(자리표시처럼 흐리게 칠할 고리).
   fixed 나 refocus 를 넘기면 둘이 더해진다: 열린 채 Tab 으로 초점이 달력 밖으로 나가면 닫고, 다른 열린 달력을 닫을 때 그 트리거의
   aria-expanded 도 'false' 로 내린다.
   돌려주는 값에 isOpen() 이 더해졌고, close({ focus: true }) 는 닫은 뒤 트리거로 초점을 준다(작은 창의 onEsc 가 쓴다). */
export function makeDatepicker(root, { get, set, min, max, placeholder, fixed = false, refocus = false, today = null, openAt = null, markEmpty = false } = {}) {
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const trigger = root.querySelector(".dd-trigger");
  const panel = root.querySelector(".dd-panel");
  const title = root.querySelector(".cal-title");
  const grid = root.querySelector(".cal-grid");
  const prev = root.querySelector(".cal-prev");
  const next = root.querySelector(".cal-next");
  const view = { y: 0, m: 0 };
  const todayYmd = today || null;
  const renderTrigger = () => {
    const v = get();
    if (markEmpty) trigger.classList.toggle("is-empty", !v);
    if (!v) { trigger.textContent = placeholder || "날짜 선택"; return; } // 미선택 시 플레이스홀더
    const d = new Date(v + "T00:00:00");
    trigger.textContent = `${d.getFullYear()}. ${String(d.getMonth() + 1).padStart(2, "0")}. ${String(d.getDate()).padStart(2, "0")} (${DOW[d.getDay()]})`;
  };
  const isOpen = () => root.classList.contains("open");
  const close = (opts) => {
    if (!root.classList.contains("open")) return;
    root.classList.remove("open");
    trigger.setAttribute("aria-expanded", "false");
    if (opts && opts.focus && trigger.isConnected) trigger.focus();
  };

  /* ── fixed 배치(선택 인자 fixed) — makeDateTimePicker.place() 와 같은 3단 ── */
  const GAP = 6, EDGE = 8;
  let clip = null; // 트리거를 잘라 내는 스크롤 조상 — 열 때 한 번만 찾는다(스크롤마다 getComputedStyle 을 부르지 않게)
  function findClip(el) {
    for (let p = el && el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ov = getComputedStyle(p).overflowY;
      if (ov === "auto" || ov === "scroll") return p;
    }
    return null;
  }
  function place() {
    if (!fixed || !panel || !isOpen()) return;
    const t = trigger.getBoundingClientRect();
    if (!root.isConnected || (!t.width && !t.height)) { close(); return; }
    if (clip) {
      const c = clip.getBoundingClientRect();
      if (t.bottom <= c.top || t.top >= c.bottom) { close(); return; }
    }
    const h = panel.offsetHeight, w = panel.offsetWidth;
    const vh = document.documentElement.clientHeight;
    const vw = document.documentElement.clientWidth;
    let top = t.bottom + GAP;
    if (top + h > vh - EDGE) {
      const up = t.top - GAP - h;
      top = up >= EDGE ? up : Math.max(EDGE, Math.min(top, vh - EDGE - h));
    }
    panel.style.top = Math.round(top) + "px";
    panel.style.left = Math.round(Math.max(EDGE, Math.min(t.left, vw - EDGE - w))) + "px";
  }
  function renderGrid() {
    title.textContent = `${view.y}년 ${view.m + 1}월`;
    const first = new Date(view.y, view.m, 1);
    const last = new Date(view.y, view.m + 1, 0);
    let h = DOW.map((w) => `<span class="cal-dow">${w}</span>`).join("");
    for (let i = 0; i < first.getDay(); i++) h += "<span></span>";
    for (let day = 1; day <= last.getDate(); day++) {
      const d = new Date(view.y, view.m, day);
      const ymd = fmt(d);
      const dis = d < min || d > max;
      const cls = "cal-day" + (dis ? " dis" : "") + (ymd === get() ? " sel" : "") + (ymd === (todayYmd || fmt(min)) ? " today" : "");
      h += `<button type="button" class="${cls}" ${dis ? "disabled" : `data-d="${ymd}"`}>${day}</button>`;
    }
    grid.innerHTML = h;
    prev.disabled = new Date(view.y, view.m, 1) <= new Date(min.getFullYear(), min.getMonth(), 1);
    next.disabled = new Date(view.y, view.m + 1, 1) > new Date(max.getFullYear(), max.getMonth(), 1);
    if (fixed) place(); // 달을 옮기면 주차 수가 바뀌어 패널 높이가 바뀐다 — 그려 놓고 곧바로 다시 잰다
  }
  const smallDlg = fixed || refocus; // 작은 창용 선택 인자를 넘긴 호출부 — 아래 두 동작은 그때만(기본 동작은 예전 그대로)
  function open() {
    document.querySelectorAll(".dd.open").forEach((d) => {
      if (d === root) return;
      d.classList.remove("open");
      /* 다른 달력을 닫을 때 그 트리거의 aria-expanded 도 함께 내린다(남겨 두면 닫힌 칸이 '펼침' 으로 읽힌다) */
      const tg = smallDlg && d.querySelector(".dd-trigger");
      if (tg && tg.hasAttribute("aria-expanded")) tg.setAttribute("aria-expanded", "false");
    });
    const v = get();
    const at = !v && openAt ? openAt() : "";
    const d0 = v ? new Date(v + "T00:00:00") : at ? new Date(at + "T00:00:00") : new Date(); // 미선택이면 오늘 기준 월 표시
    view.y = d0.getFullYear();
    view.m = d0.getMonth();
    renderGrid();
    root.classList.add("open");
    trigger.setAttribute("aria-expanded", "true");
    if (fixed) { clip = findClip(trigger); place(); } // display 가 켜진 뒤라야 offsetHeight 가 나온다
  }
  const onTrigger = () => (root.classList.contains("open") ? close() : open());
  const onPrev = () => { view.m--; if (view.m < 0) { view.m = 11; view.y--; } renderGrid(); };
  const onNext = () => { view.m++; if (view.m > 11) { view.m = 0; view.y++; } renderGrid(); };
  const onGrid = (e) => {
    const b = e.target.closest("[data-d]");
    if (!b) return;
    const inside = refocus && root.contains(document.activeElement) && document.activeElement !== trigger;
    set(b.dataset.d); renderTrigger(); close();
    if (inside || (refocus && document.activeElement === document.body)) trigger.focus();
  };
  const onDoc = (e) => { if (!root.contains(e.target)) close(); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  /* 작은 창용: 달력이 열린 채 Tab 으로 초점이 달력 · 트리거 밖으로 나가면 닫는다(열린 패널이 다음 칸을 가렸다).
     relatedTarget 이 없거나 조상인 focusout(창 전환 · 패널 빈 곳 누름 — 초점이 tabindex=-1 인 모달 패널로 간다)은 건드리지 않는다
     — 바깥 누름은 onDoc 이 닫는다. */
  const onFocusOut = (e) => { const to = e.relatedTarget; if (isOpen() && to && !root.contains(to) && !to.contains(root)) close(); };
  const onResize = () => place();
  const onScroll = (e) => { if (panel && e.target.nodeType === 1 && panel.contains(e.target)) return; place(); };
  trigger.addEventListener("click", onTrigger);
  prev.addEventListener("click", onPrev);
  next.addEventListener("click", onNext);
  grid.addEventListener("click", onGrid);
  document.addEventListener("click", onDoc);
  document.addEventListener("keydown", onKey);
  if (smallDlg) root.addEventListener("focusout", onFocusOut);
  if (fixed) {
    window.addEventListener("resize", onResize);
    document.addEventListener("scroll", onScroll, true); // scroll 은 버블링하지 않는다 — capture
  }
  renderTrigger();
  return {
    renderTrigger,
    close,
    isOpen,
    destroy() {
      trigger.removeEventListener("click", onTrigger);
      prev.removeEventListener("click", onPrev);
      next.removeEventListener("click", onNext);
      grid.removeEventListener("click", onGrid);
      document.removeEventListener("click", onDoc);
      document.removeEventListener("keydown", onKey);
      if (smallDlg) root.removeEventListener("focusout", onFocusOut);
      if (fixed) {
        window.removeEventListener("resize", onResize);
        document.removeEventListener("scroll", onScroll, true);
      }
    },
  };
}

/* ── 날짜 + 시각 통합 피커 (주문 모달 배송일시 전용) ────────────
   makeDateTimePicker(rootEl, { get, set, min, max, onClose }) → { renderTrigger, sync, isOpen, close, destroy }
   get()/set(v) 는 **"YYYY-MM-DDTHH:mm"** — datetime-local 과 같은 포맷이다.

   왜 makeDatepicker 를 확장하지 않았나
   - makeDatepicker 는 날짜만 다루고 필터 카드 2곳·주문 4단계가 쓴다. 시각을
     끼워 넣으면 그 세 곳의 값 포맷이 바뀐다.
   - 이 피커는 시/분을 **안쪽 .dd 드롭다운 두 개**로 갖는다. 그런데 makeDropdown 은
     열릴 때 `.dd.open` 을 전부 닫는다 — 바깥 껍데기가 .dd 면 시 드롭다운을 여는
     순간 달력이 닫힌다. 그래서 바깥은 `.ord-dtp.is-open` 이라는 독자 상태를 쓴다.
   - ESC 는 capture 단계에서 먼저 잡아 모달 대신 피커만 닫는다(openLightbox 와 같은 수법).

   rootEl 안에 있어야 할 것: .ord-dtp__trigger · .ord-dtp__panel ·
   (.cal-prev/.cal-title/.cal-next) · .cal-grid · [data-dtp-h] · [data-dtp-m] ·
   .ord-dtp__rule/.ord-dtp__tcap(영업시간 캡션) · .ord-dtp__fval ·
   [data-dtp-done] · [data-dtp-cancel](연 시점 값으로 되돌리고 닫는다)
   — 마크업 팩토리는 **util/order-fields.js** 의 dtpMarkup() 이다(order-screen.js 는 재수출만).

   날짜만 있는 값(2026-12-03 시안 O-3 · 'YYYY-MM-DD' — T 없음 · 등록 창 작업본에서만 산다 · util/date.js deliverAtState):
   - 값이 비었거나 날짜만일 때 날짜를 고르면 **날짜만** 쓴다(예전엔 09:00 을 함께 확정했다 — M33 '추측 금지').
   - 시각이 없으면 시 · 분 칸이 '선택' 이다. 시만(또는 분만) 고른 중간 상태는 **피커 안에서만** 들고 있다가 둘 다 고르면 값을 쓴다
     (분을 00 으로 채우지 않는다 · 닫거나 되돌리면 버린다). 값이 비었을 때 시 · 분부터 고르면 기준일(오늘)로 잡는 예전 동작은 그대로다.
   - 날짜만 있으면 '완료' 가 aria-disabled 이고 발밑 글 자리에 '시와 분을 고르면 완료할 수 있습니다.'(role=status) — 값이 빈 채면 예전처럼 완료 = 닫기.
   - 트리거는 '12월 05일 (토)' + 꼬리표 '시각 미입력'(.ord-dtp__nt)이고 뿌리 .ord-dtp 에 `is-notime` 이 붙는다(호출부가 칸 모양을 칠할 고리).
   ⚠️ 값이 다 찬 주문(상세 창 둘)에서는 출력이 예전과 한 글자도 다르지 않다 — 새 갈래는 시각이 없을 때만 탄다.
   돌려주는 값에 sync()(트리거 · 발밑 · 시분 글자를 지금 값으로 — 바깥에서 값을 넣은 뒤 부른다) · isOpen() 이 더해졌다.

   선택 인자 onClose(2026-12-03 O-3 고침 A1): 모든 닫힘 길(완료 · 취소 · ESC · 바깥 클릭 · 스크롤 · 트리거 다시 누름) 뒤에 한 번 부른다.
   등록 창이 칸 아래 한 줄('시각 미입력' 경고 · 꼬리표)을 **닫힌 뒤에** 맞추는 자리다 — 열린 채 줄이 서면 창 높이가 변해 패널이 뛰었다
   (1440x900 B2B 에서 415px). 안 넘기면 예전과 한 글자도 다르지 않다.
   초점(고침 A2): ESC · '완료' · '취소' 로 닫을 때 초점이 패널 안에 있었으면 트리거로 돌려준다(예전엔 body 로 빠졌다 · 바깥 클릭 · 스크롤로
   닫힐 때는 뺏지 않는다). 그래서 트리거는 누른 채 둔 Enter 의 반복 keydown 을 버린다 — '완료' 를 꾹 누르면 반복이 트리거를 눌러 열렸다 닫혔다 한다. */
let dtpSeq = 0; // 발밑 status 칸 id(창이 겹쳐도 다르게)
export function makeDateTimePicker(root, { get, set, min, max, onClose } = {}) {
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const p2 = (n) => String(n).padStart(2, "0");
  const fmtD = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const trigger = root.querySelector(".ord-dtp__trigger");
  const title = root.querySelector(".cal-title");
  const grid = root.querySelector(".cal-grid");
  const prev = root.querySelector(".cal-prev");
  const next = root.querySelector(".cal-next");
  const fval = root.querySelector(".ord-dtp__fval");
  const panel = root.querySelector(".ord-dtp__panel");
  const doneBtn = root.querySelector("[data-dtp-done]");
  const cancelBtn = root.querySelector("[data-dtp-cancel]");
  const view = { y: 0, m: 0 };
  /* 연 시점의 값 — '취소' 가 되돌릴 대상이다.
     ⚠️ 이 피커는 날짜·시·분을 누를 때마다 곧바로 set() 으로 write-through 한다
        (초안 개념이 없다). 스냅샷 없이 취소 버튼만 달면 '완료' 와 똑같이 동작하는
        거짓 버튼이 된다. */
  let snap = null;
  const today = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return fmtD(d); })();
  /* 기존 주문의 배송일이 과거일 수 있다(배송완료 건). min 을 오늘로 고정하면 그 달로
     이동조차 못 하고 현재 값 셀이 잠긴다 → 값이 min 보다 이르면 min 을 넓힌다. */
  const lo = () => {
    const v = (get() || "").split("T")[0];
    if (!v) return min;
    const d = new Date(v + "T00:00:00");
    return d < min ? d : min;
  };

  /* 값이 비었을 때의 기준일 — **오늘**이다(min 이 아니다).
     ⚠️ 주문서 등록 모달은 `deliverAt: ""` 로 시작한다. min 을 기준으로 삼으면 달력이
        DP_MIN(2000-01-01)의 달에서 열려 '이전' 은 잠기고 '다음' 을 삼백 번 넘게 눌러야
        올해에 닿는다 — 배송일시를 사실상 고를 수 없다. 범위 밖이면 범위 안으로 당긴다. */
  const base = () => {
    const n = new Date(); n.setHours(0, 0, 0, 0);
    return min && n < min ? min : max && n > max ? max : n;
  };
  /* 값이 비었으면 기준일을 쓴다(빈 문자열을 쪼개면 NaN). 시각이 없으면 t 는 "" 다(2026-12-03 시안 O-3 — 예전 09:00 기본값을 걷었다). */
  const parts = () => {
    const v = get() || "";
    const [d, t] = String(v).split("T");
    return { d: d || fmtD(base()), t: (t || "").slice(0, 5) };
  };
  /* 시각이 없을 때 피커 안에서만 들고 있는 시 · 분(둘 다 차면 emit 하고 비운다 · 닫거나 되돌리면 버린다). */
  let pendH = "", pendM = "";
  const dropPend = () => { pendH = ""; pendM = ""; };
  const hasDate = () => deliverAtState(get()) === "date";
  /* ⚠️ 달력이 열려 있으면 **확정된 날이 보이는 달로 옮기고 격자를 다시 그린다.**
     시·분만 골라도 emit 은 기준일(오늘)로 날짜를 확정하는데, 선택 표시(sel)는 실제
     값에서만 오므로 그냥 두면 "아무 날도 안 골랐는데 값은 오늘로 저장됨" 이 되고,
     다른 달을 보고 있었다면 무엇이 저장됐는지 화면에서 확인할 길이 아예 없다. */
  const emit = (d, t) => {
    set(t ? `${d}T${t}` : d);
    renderTrigger(); renderFoot();
    if (!root.classList.contains("is-open")) return;
    const [y, mo] = String(d).split("-").map(Number);
    if (y && mo) { view.y = y; view.m = mo - 1; }
    renderGrid();
  };

  function label(v) {
    const { d, t } = (() => { const [a, b] = String(v || "").split("T"); return { d: a, t: (b || "").slice(0, 5) }; })();
    if (!d) return "배송일시 선택";
    const [y, mo, da] = d.split("-").map(Number);
    return `${p2(mo)}월 ${p2(da)}일 (${DOW[new Date(y, mo - 1, da).getDay()]}) ${t}`;
  }
  /* 날짜만 있을 때(시각 미입력)는 날짜 글 + 꼬리표 조각이다 — 글은 숫자 · 요일뿐이라 이스케이프할 것이 없다.
     한 덩어리(.ord-dtp__tv)로 감싼다: 트리거가 flex space-between 이라 따로 두면 꼬리표가 오른쪽 끝으로 밀린다.
     날짜 글 끝 공백은 접근 이름('12월 05일 (토) 시각 미입력')을 위한 것이다(화면에서는 접힌다). */
  const renderTrigger = () => {
    if (!trigger) return;
    const dateOnly = hasDate();
    root.classList.toggle("is-notime", dateOnly);
    if (!dateOnly) { trigger.textContent = label(get()); return; }
    trigger.innerHTML = `<span class="ord-dtp__tv">${label(get()).trim()} <span class="ord-dtp__nt">${NO_TIME_WORD}</span></span>`;
  };
  /* 발밑: 평소엔 고른 값(예전 그대로). 날짜만 있으면 그 자리를 '시와 분을 …' 글(role=status 칸)이 쓰고 '완료' 를 잠근다.
     status 칸은 늘 있고 안쪽만 바뀐다(비면 :empty 로 gap 을 상쇄 — CLAUDE.md live 칸 규칙). 시각이 있는 값이면 속성 · 글이 예전과 같다. */
  let msgEl = null;
  if (fval) {
    msgEl = document.createElement("span");
    msgEl.className = "ord-dtp__fmsg";
    msgEl.setAttribute("role", "status");
    msgEl.id = `dtp-msg-${++dtpSeq}`;
    fval.after(msgEl);
  }
  const renderFoot = () => {
    const dateOnly = hasDate();
    if (fval) { fval.textContent = dateOnly ? "" : label(get()); fval.hidden = dateOnly; }
    if (msgEl) { const m = dateOnly ? NEED_TIME_TEXT : ""; if (msgEl.textContent !== m) msgEl.textContent = m; }
    if (doneBtn) {
      if (dateOnly) { doneBtn.setAttribute("aria-disabled", "true"); if (msgEl) doneBtn.setAttribute("aria-describedby", msgEl.id); }
      else { doneBtn.removeAttribute("aria-disabled"); doneBtn.removeAttribute("aria-describedby"); }
    }
  };

  /* refocus: 키보드로 물러나는 길(ESC · 완료 · 취소)만 넘긴다 — 감추기 **전에** 초점이 패널 안에 있었는지 본다(감춘 뒤엔 이미 body 다). */
  const close = ({ refocus = false } = {}) => {
    if (!root.classList.contains("is-open")) return;
    const back = refocus && !!trigger && !!panel && panel.contains(document.activeElement);
    root.classList.remove("is-open");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    /* 시만 고른 중간 상태는 닫으면 버린다 — 다음에 열면 다시 '선택' 이다. */
    if (pendH || pendM) { dropPend(); hDd.renderTrigger(); mDd.renderTrigger(); }
    if (back) trigger.focus({ preventScroll: true });
    if (onClose) onClose();
  };

  function renderGrid() {
    /* 선택 표시는 **실제 값**에서만 온다 — parts() 의 기본일(오늘)을 쓰면 값이 없는데도
       오늘 칸이 선택된 것처럼 검게 칠해져 '이미 골랐다'고 읽힌다. */
    const sel = (get() || "").split("T")[0];
    title.textContent = `${view.y}년 ${view.m + 1}월`;
    const first = new Date(view.y, view.m, 1);
    const last = new Date(view.y, view.m + 1, 0);
    let h = DOW.map((w, i) => `<span class="cal-dow${i === 0 ? " sun" : i === 6 ? " sat" : ""}">${w}</span>`).join("");
    for (let i = 0; i < first.getDay(); i++) h += "<span></span>";
    for (let day = 1; day <= last.getDate(); day++) {
      const d = new Date(view.y, view.m, day);
      const ymd = fmtD(d);
      const dis = d < lo() || d > max;
      const wk = d.getDay();
      const cls = "cal-day"
        + (dis ? " dis" : "")
        + (ymd === sel ? " sel" : "")
        + (ymd === today ? " today" : "")
        + (wk === 0 ? " sun" : wk === 6 ? " sat" : "");
      h += `<button type="button" class="${cls}" ${dis ? "disabled" : `data-d="${ymd}"`}>${day}</button>`;
    }
    grid.innerHTML = h;
    /* ⚠️ 달을 옮기면 주차 수가 바뀌어 패널이 42px 자란다(6주 → 7주 달).
       열 때 한 번만 배치하면 그 순간 '완료' 버튼이 다시 화면 밖으로 나간다 —
       실측으로 2027년 1·5·10월에서 19px 잘렸다. 그려 놓고 곧바로 다시 잡는다. */
    if (root.classList.contains("is-open")) place();
    const m0 = lo();
    prev.disabled = new Date(view.y, view.m, 1) <= new Date(m0.getFullYear(), m0.getMonth(), 1);
    next.disabled = new Date(view.y, view.m + 1, 1) > new Date(max.getFullYear(), max.getMonth(), 1);
  }

  /* 팝오버는 position:fixed 다(조상 `.ord-grid`(hidden)·`.ord-pane`(auto) 의 overflow 를
     탈출하려고 — auto 든 hidden 이든 클리핑은 똑같이 한다). 그래서 좌표를 직접 잡아 준다.
     우선순위: 아래 → 위 → 화면 안으로 당기기.
     세 번째가 있어야 세로가 짧은 화면에서도 '완료' 버튼까지 다 보인다 — 패널이
     441px 라 720 화면에는 위아래 어느 쪽도 그만큼 못 내주는 구간이 있다. */
  const GAP = 6, EDGE = 8;
  /* 트리거를 잘라 내는 스크롤 조상(`.ord-grid` 가 세로 짧을 때 스크롤된다).
     open() 에서 한 번만 찾는다 — place() 는 스크롤마다 도는데 거기서
     getComputedStyle 을 조상마다 부르면 스크롤이 눈에 띄게 끊긴다. */
  let clip = null;
  function findClip(el) {
    for (let p = el && el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ov = getComputedStyle(p).overflowY;
      if (ov === "auto" || ov === "scroll") return p;
    }
    return null;
  }
  function place() {
    if (!trigger || !panel) return;
    const t = trigger.getBoundingClientRect();
    /* 트리거가 떨어져 나갔거나 숨겨졌다(카드 재렌더 등) → 좌표가 0,0 이라
       팝오버가 좌상단에 유령처럼 뜬다. 떠 있을 이유가 없으니 닫는다. */
    if (!root.isConnected || (!t.width && !t.height)) { close(); return; }
    /* 스크롤로 트리거가 컨테이너 밖으로 밀려났다 → 패널만 허공에 남는다. 같이 닫는다. */
    if (clip) {
      const c = clip.getBoundingClientRect();
      if (t.bottom <= c.top || t.top >= c.bottom) { close(); return; }
    }
    const h = panel.offsetHeight, w = panel.offsetWidth;
    /* client* 는 스크롤바를 뺀 실제 가시영역 — innerWidth 로 재면 패널 오른쪽이
       스크롤바 밑으로 들어간다. */
    const vh = document.documentElement.clientHeight;
    const vw = document.documentElement.clientWidth;
    let top = t.bottom + GAP;
    if (top + h > vh - EDGE) {
      const up = t.top - GAP - h;
      top = up >= EDGE ? up : Math.max(EDGE, Math.min(top, vh - EDGE - h));
    }
    panel.style.top = Math.round(top) + "px";
    panel.style.left = Math.round(Math.max(EDGE, Math.min(t.left, vw - EDGE - w))) + "px";
  }

  function open() {
    /* 다른 드롭다운은 닫고 연다 — 이 피커 자신은 .dd 가 아니라 영향을 받지 않는다 */
    document.querySelectorAll(".dd.open").forEach((d) => d.classList.remove("open"));
    const d0 = new Date(parts().d + "T00:00:00");
    view.y = d0.getFullYear();
    view.m = d0.getMonth();
    renderGrid();
    renderFoot();
    /* 시 · 분 글자도 지금 값으로 — 바깥에서 값을 넣은 뒤(즉시배송 버튼 · 자동작성) 열면 옛 글자가 남았다(2026-12-03 O-3). */
    dropPend(); hDd.renderTrigger(); mDd.renderTrigger();
    snap = get();
    root.classList.add("is-open");
    clip = findClip(trigger);
    place(); // display:block 이 된 뒤라야 offsetHeight 가 나온다
    if (trigger) trigger.setAttribute("aria-expanded", "true");
  }

  const onTrigger = () => (root.classList.contains("is-open") ? close() : open());
  const onPrev = () => { view.m--; if (view.m < 0) { view.m = 11; view.y--; } renderGrid(); };
  const onNext = () => { view.m++; if (view.m > 11) { view.m = 0; view.y++; } renderGrid(); };
  const onGrid = (e) => {
    const b = e.target.closest("[data-d]");
    if (!b) return;
    /* 격자를 새로 그리면 누른 칸이 DOM 에서 떨어져 초점이 body 로 빠졌다(키보드로 날짜를 고르면 다음 Tab 이 창 처음부터였고,
       그 뒤 ESC · '완료' 가 초점을 트리거로 돌려주지 못했다 — 2026-12-03). 초점이 그 칸에 있었으면 새로 그린 같은 날 칸에 돌려준다. */
    const had = document.activeElement === b;
    const day = b.dataset.d;
    markGridClick(); // 이 클릭으로 격자가 새로 그려진다 — 바깥 클릭 판정에서 제외
    emit(day, parts().t);
    renderGrid();
    if (had) { const nb = grid.querySelector(`[data-d="${day}"]`); if (nb) nb.focus({ preventScroll: true }); }
  };
  /* 날짜만 있으면 잠긴 '완료'(aria-disabled — 초점은 간다) — 닫지 않는다. 이유는 발밑 status 글이 이미 말하고 있다. */
  const onDone = () => { if (hasDate()) return; close({ refocus: true }); };
  /* 되돌리고 닫는다. 값이 그대로면 set() 을 부르지 않는다 — 호출부가 set 에서
     '수정한 항목' 카운터를 다시 세므로 헛호출이 없어야 한다. */
  const revert = () => {
    if (pendH || pendM) { dropPend(); hDd.renderTrigger(); mDd.renderTrigger(); }
    if (snap == null || snap === get()) return;
    set(snap);
    renderTrigger(); renderFoot();
    /* 시·분은 **별도 makeDropdown 인스턴스**다 — 그 트리거 글자는 자기 set 때만 다시
       그려지므로 값만 되돌리면 '14시' 라고 적힌 채 값은 09시가 된다(화면과 저장값이
       갈린다). 되돌릴 때 두 트리거도 같이 다시 그린다. */
    hDd.renderTrigger(); mDd.renderTrigger();
  };
  const onCancel = () => { revert(); close({ refocus: true }); };
  /* ⚠️ `contains(e.target)` 만으로는 안 된다 — 날짜를 고르면 `onGrid` 가 그 자리에서
     `renderGrid()` 로 격자를 새로 그려 **눌린 버튼이 DOM 에서 떨어진다**. 그 클릭이
     document 까지 올라올 때는 이미 `contains` 가 false 라 피커가 스스로 닫혔다
     (날짜 하나 고르면 닫혀 시·분을 이어서 못 고르고 '취소' 도 누를 새가 없었다).
     ⚠️ `composedPath()` 로도 못 고친다 — 크롬은 타깃이 분리되면 빈 배열을 돌려준다.
     그래서 격자 클릭임을 **그 자리에서 표시**하고 바로 뒤 document 핸들러가 한 번
     건너뛴다(다음 tick 에 반드시 풀어 바깥 클릭을 삼키지 않게 한다). */
  let skipDoc = false;
  const markGridClick = () => { skipDoc = true; setTimeout(() => { skipDoc = false; }, 0); };
  const onDoc = (e) => {
    if (skipDoc) { skipDoc = false; return; }
    if (!root.contains(e.target)) close();
  };
  /* 창 크기가 바뀌면 트리거가 움직인다 — fixed 라 따라가지 않으므로 다시 잡는다 */
  const onResize = () => { if (root.classList.contains("is-open")) place(); };
  /* 조상 스크롤도 마찬가지다(`.ord-pane` 은 세로가 짧으면 스크롤된다). scroll 은
     버블링하지 않으니 capture 로 받는다. 패널 안 시·분 목록 스크롤은 제외. */
  const onScroll = (e) => {
    if (!root.classList.contains("is-open")) return;
    if (panel && e.target.nodeType === 1 && panel.contains(e.target)) return;
    place();
  };
  /* capture 단계에서 먼저 먹어 모달이 아니라 피커가 닫히게 한다 */
  /* ESC 는 '취소' 와 같다 — 같은 '물러나기' 제스처가 두 결과를 내면 안 된다
     (버튼은 되돌리는데 ESC 는 고른 값을 확정하던 상태였다). */
  const onKey = (e) => {
    if (e.key !== "Escape" || !root.classList.contains("is-open")) return;
    e.stopPropagation();
    revert();
    close({ refocus: true });
  };
  /* 누른 채 둔 Enter 의 반복은 트리거를 누르지 않는다(위 머리 주석 A2 · 새로 누른 Enter 는 그대로 연다 · Space 는 keyup 에 눌려 반복이 없다). */
  const onTrigKey = (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); };

  if (trigger) { trigger.addEventListener("click", onTrigger); trigger.addEventListener("keydown", onTrigKey); }
  prev.addEventListener("click", onPrev);
  next.addEventListener("click", onNext);
  grid.addEventListener("click", onGrid);
  if (doneBtn) doneBtn.addEventListener("click", onDone);
  if (cancelBtn) cancelBtn.addEventListener("click", onCancel);
  document.addEventListener("click", onDoc);
  document.addEventListener("keydown", onKey, true);
  window.addEventListener("resize", onResize);
  document.addEventListener("scroll", onScroll, true);

  /* 시·분 드롭다운 — 값은 항상 현재 get() 에서 다시 읽는다(외부에서 바뀔 수 있다).
     시각이 있는 값이면 예전 그대로 고르는 즉시 쓴다. 시각이 없으면 고른 쪽을 pendH/pendM 에 들고 있다가 둘 다 차면 쓴다
     (그동안 고르지 않은 칸은 '선택' — 시안 O03-picker). */
  const hDd = makeDropdown(root.querySelector("[data-dtp-h]"), {
    options: hourOptions,
    get: () => parts().t.slice(0, 2) || pendH,
    set: (v) => {
      const p = parts();
      if (p.t) {
        emit(p.d, `${v}:${clampMin(v, p.t.slice(3, 5))}`); // 18시로 옮기면 40/50분은 30분으로 당겨진다
      } else if (pendM) {
        const m = clampMin(v, pendM);
        dropPend();
        emit(p.d, `${v}:${m}`);
      } else {
        pendH = v;
      }
      mDd.renderTrigger();
    },
    label: (v) => (v ? `${v}시` : "선택"),
  });
  const mDd = makeDropdown(root.querySelector("[data-dtp-m]"), {
    options: () => minOptions(parts().t.slice(0, 2) || pendH || hourOptions()[0]),
    get: () => parts().t.slice(3, 5) || pendM,
    set: (v) => {
      const p = parts();
      if (p.t) { emit(p.d, `${p.t.slice(0, 2)}:${v}`); return; }
      if (pendH) { const h = pendH; dropPend(); emit(p.d, `${h}:${clampMin(h, v)}`); hDd.renderTrigger(); return; }
      pendM = v;
      markUnset();
    },
    label: (v) => (v ? `${v}분` : "선택"),
  });
  /* '선택' 칸 표시(is-unset) — 그 칸의 값이 정해지지 않았을 때. 드롭다운 글자를 다시 그릴 때마다 맞춘다. */
  const hRoot = root.querySelector("[data-dtp-h]");
  const mRoot = root.querySelector("[data-dtp-m]");
  const markUnset = () => {
    const t = parts().t;
    if (hRoot) hRoot.classList.toggle("is-unset", !t && !pendH);
    if (mRoot) mRoot.classList.toggle("is-unset", !t && !pendM);
  };
  for (const dd of [hDd, mDd]) {
    const r = dd.renderTrigger;
    dd.renderTrigger = () => { r(); markUnset(); };
  }
  hDd.renderTrigger(); mDd.renderTrigger();

  renderTrigger();
  renderFoot();
  /** 바깥에서 값을 넣은 뒤(즉시배송 버튼 등) 트리거 · 발밑 · 시분 글자를 지금 값으로 맞춘다. 열려 있으면 격자도. */
  const sync = () => {
    dropPend();
    renderTrigger(); renderFoot();
    hDd.renderTrigger(); mDd.renderTrigger();
    if (root.classList.contains("is-open")) {
      const [y, mo] = parts().d.split("-").map(Number);
      if (y && mo) { view.y = y; view.m = mo - 1; }
      renderGrid();
    }
  };
  return {
    renderTrigger,
    sync,
    isOpen: () => root.classList.contains("is-open"),
    close,
    destroy() {
      if (trigger) { trigger.removeEventListener("click", onTrigger); trigger.removeEventListener("keydown", onTrigKey); }
      prev.removeEventListener("click", onPrev);
      next.removeEventListener("click", onNext);
      grid.removeEventListener("click", onGrid);
      if (doneBtn) doneBtn.removeEventListener("click", onDone);
      if (cancelBtn) cancelBtn.removeEventListener("click", onCancel);
      document.removeEventListener("click", onDoc);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("scroll", onScroll, true);
      hDd.destroy();
      mDd.destroy();
    },
  };
}
