/* ============================================================
   admin-region-rules.js — 시스템 관리 > 지역별 반입설정(#/admin/region-rules · 시안 X-3 · 명세 5.6 · 6.5 · 2026-12-02).
   지역 규칙 목록(배송 불가 · 상품 제한 · 추가 배송비)을 보고, 사용을 켜고 끄고, 추가 · 수정 창을 연다.
   읽기 · 쓰기는 data/region-rules.js 만 부른다(store 를 직접 부르지 않는다 · 판정 엔진도 그 모듈 경유).

   구성(시안 X03-base · 1366 · 1280): 머리글(제목 · 개수 줄 · '규칙 추가') → [카드 둘: '주소로 미리 확인' · '규칙이 적용되는 곳 4곳']
     + [찾기 카드(.bf-* — 종류 탭 · 시·도 · 글자 · 사용 여부) → 규칙 표(4단계 묶음 — 머리 줄 하나 + 묶음마다 묶음 머리 + tableGrid)].
   배치: .admin-inner 상한(1300px)이 다 쓰이는 넓은 창(1600px 이상)은 시안 1920 처럼 2단(오른쪽 380px 열 sticky),
     그보다 좁으면 시안 1366 · 1280 처럼 카드 둘이 표 위 한 줄. 굴림은 페이지 굴림(X-4 선례) · 표 머리 줄은 sticky.
     DOM 순서는 카드 → 찾기 → 표다(좁은 창의 보이는 순서와 Tab 순서를 맞춘다 · 넓은 창은 카드가 오른쪽 열로 간다).
   표의 순서는 고정이다 — 묶음 ①→④, 묶음 안은 등록 순서(적용 순서 = 정책 · 찾기로 줄여도 번호 · 순서 그대로).

   줄 조작: 사용 스위치(끄기 · 켜기 둘 다 확인 창을 지나 바로 저장 — util/region-rule-dialogs.js openRuleToggleConfirm) · '수정'(창).
   삭제는 수정 창 안의 '규칙 삭제'(util/region-rule-dialogs.js — openRuleForm 의 약속은 그 파일 머리 주석).
   ⚠️ 스위치 뒤 표를 통째로 다시 그리지 않는다 — 줄마다 클래스 · aria-checked · 글자 · 보조 줄 · 마지막 수정과 개수 줄 · 탭 숫자만 고친다
      (장소 규칙을 끄면 지역 전체 규칙 줄의 '… 2번 규칙이 먼저 적용' 줄도 달라지므로 보이는 줄 모두를 제자리에서 고친다).
      사용 여부로 거르는 중이라 그 줄이 조건에서 빠지면 그때만 표를 다시 그리고 초점을 그 자리 줄의 스위치로(잃었을 때만).
   ⚠️ 찾기 탭 · 세그먼트는 다시 그리지 않는다(클래스 · aria-pressed · 숫자만 — 거래처 목록 syncTabs 와 같은 수법).
   ⚠️ 줄 버튼(스위치 · 수정)과 '규칙 추가' 의 반복 Enter(e.repeat)는 버린다.
   보기 전용(최고관리자가 아닌 직원 — 시안 X03-readonly) · 수정 기록 설명 띠(X03-history)는 만들지 않았다(브리프 — 데모에 그 로그인이 없다 · 띠는 장 설명).
   페이지 규약: mount(root, { nav }) → cleanup.
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { makeToast } from "../toast.js";
import { icon } from "../icons.js";
import { pageTitle, tableGrid } from "../ui.js";
import {
  regionRuleAll, regionRuleList, regionRuleCounts, regionRuleStages, regionRuleById, regionRuleSummary,
  ruleShortName, ruleNoticeText, ruleLastEdit, placeRulesBefore, surchargeExcluded, regionRulePreview,
  regionRuleToggleInfo, regionRuleSetEnabled, feeText, firstMore, REGION_RULE_ERR, SIDO_LIST,
} from "../data/region-rules.js";
import { openRuleToggleConfirm, openRuleForm } from "../util/region-rule-dialogs.js";

const SAVE_FAIL = "저장하지 못했습니다. 브라우저 저장 공간이 부족합니다"; // 공용 저장 실패 문구(admin-orders · B2C 유입설정과 같은 글)
const CHANGED = "그사이 목록이 변경되었습니다.";
const ROW_ACTIONS = ["toggle", "edit", "new", "open-rule"];
const TOAST = {
  saved: "규칙을 저장했습니다. 신규 접수 주문부터 적용됩니다.", // 시안 X03-saved
  /* 새 규칙이 찾는 조건에 맞지 않아 조건을 지웠을 때(showNewRule — B2B · B2C 주문 등록 '보이도록 목록 필터를 초기화했습니다' 선례) */
  savedShown: "규칙을 저장했습니다. 신규 접수 주문부터 적용됩니다. 신규 규칙이 표시되도록 검색 조건을 초기화했습니다.",
  removed: "규칙을 삭제했습니다.",
  off: "규칙을 미사용으로 변경했습니다.",
  on: "규칙을 다시 사용합니다. 신규 접수 주문부터 적용됩니다.",
};
const TYPE_TABS = [
  { v: "", label: "전체", key: "all" },
  { v: "blocked", label: "배송 불가", key: "blocked" },
  { v: "allowlist", label: "상품 제한 규칙", key: "allowlist" },
  { v: "surcharge", label: "추가 배송비", key: "surcharge" },
];
const USE_SEG = [
  { v: "all", label: "전체" },
  { v: "on", label: "사용" },
  { v: "off", label: "미사용" },
];
/** 규칙이 적용되는 곳(시안 글 그대로 — 운영자 답 R3 · R4 가 정한 동작이다. 관리자 B2B · B2C 주문 창도 시안 O-11 이식(2026-12-03)으로 이렇게 동작한다 — 판정은 data/region-alert.js). */
const PLACES = [
  { name: "거래처 포털 주문", desc: "안내 후 주문을 제한합니다" },
  { name: "관리자 B2B 주문 등록 · 상세", desc: "금액에 합산하고 안내합니다. 주문을 제한하지 않습니다" },
  { name: "관리자 B2C 주문 등록 · 상세", desc: "금액에 합산하고 안내합니다. 주문을 제한하지 않습니다" },
  { name: "전용 주문 사이트 주문", desc: "거래처 계정 주문과 동일한 규칙이 적용됩니다" },
];

export function mount(root) {
  const toast = makeToast();
  let alive = true;
  /** 찾기 조건 — type: ""|blocked|allowlist|surcharge · sido: 17개 짧은 이름 | "" · q: 글자 · use: all|on|off */
  const state = { type: "", sido: "", q: "", use: "all" };
  /** 미리 확인 — 마지막으로 '확인' 한 주소(null = 아직 · "" = 빈 주소로 누름). 규칙이 바뀌면 같은 주소로 다시 판정한다. */
  let pvAddress = null;
  let pvKey = "";

  const enabledOf = () => (state.use === "on" ? true : state.use === "off" ? false : null);
  const filterOf = () => ({ type: state.type, sido: state.sido, q: state.q, enabled: enabledOf() });

  /* ── 조각 ─────────────────────────────────────────────── */
  const countText = (n) => `주문할 때 적용되는 배송 불가 · 상품 제한 규칙 · 추가 배송비 ${n}건`;
  const useText = (on_) => (on_ ? "사용" : "미사용");
  const won = (n) => `${feeText(n)}원`;
  /** 시·도 고르기의 선택지 — 규칙이 있는 시·도만(17개 순서) · 지금 고른 값은 규칙이 없어져도 남긴다. */
  const sidoOptions = () => {
    const have = new Set(regionRuleAll().map((r) => r.sido));
    return SIDO_LIST.filter((s) => have.has(s) || s === state.sido);
  };
  const sidoSelect = () => html`<select class="select rgr-sido" id="rgr-sido" data-filter="sido" aria-label="시·도">
    <option value="" ${state.sido ? "" : "selected"}>시·도 전체</option>
    ${sidoOptions().map((s) => html`<option value="${s}" ${state.sido === s ? "selected" : ""}>${s}</option>`)}
  </select>`;

  function filterCard() {
    const c = regionRuleCounts({ sido: state.sido, q: state.q, enabled: enabledOf() });
    return html`<div class="bf-card rgr-filter">
      <div class="bf-row bf-row--tabs">
        <div class="bf-tabs" role="group" aria-label="규칙 종류">
          ${TYPE_TABS.map((t) => html`<button type="button" class="bf-tab ${state.type === t.v ? "is-active" : ""}" data-action="tab" data-v="${t.v}"
            aria-pressed="${state.type === t.v ? "true" : "false"}">${t.label}<span class="bf-tab__cnt">${c[t.key]}</span></button>`)}
        </div>
      </div>
      <div class="bf-row bf-row--main rgr-filter__main">
        <span data-slot="sido">${sidoSelect()}</span>
        <label class="bf-srch rgr-srch">
          ${icon("search", { size: 13, cls: "bf-srch__ic" })}
          <span class="sr-only">글자로 검색</span>
          <input type="search" data-filter="q" value="${state.q}" placeholder="시군구 · 장소 글자로 검색" autocomplete="off" />
        </label>
        <div class="bf-seg rgr-useseg" role="group" aria-label="사용 여부">
          ${USE_SEG.map((s) => html`<button type="button" class="bf-seg__btn ${state.use === s.v ? "is-sel" : ""}" data-action="use" data-v="${s.v}"
            aria-pressed="${state.use === s.v ? "true" : "false"}">${s.label}</button>`)}
        </div>
      </div>
    </div>`;
  }

  /* 표의 칸 ─────────────────────────────────────────────── */
  const dash = html`<span class="rgr-dim"><span aria-hidden="true">—</span><span class="sr-only">없음</span></span>`;
  const chip = (t) => html`<span class="rgr-chip">${t}</span>`;
  function subsBody(r) {
    if (r.enabled === false) return html`<span class="rgr-sub rgr-sub--off">미사용 상태라 현재 적용되지 않음</span>`;
    const before = placeRulesBefore(r);
    if (!before.length) return "";
    const places = [];
    before.forEach((p) => (p.placeKw || []).forEach((k) => { if (!places.includes(k)) places.push(k); }));
    /* 시안 '밀양농협은 2번 규칙이 먼저 적용' — 사람이 입력한 장소 이름 바로 뒤에 조사를 붙이지 않으려고 '주소' 에 붙였다(design-X03-screen 5절) */
    return html`<span class="rgr-sub rgr-sub--rel">${firstMore(places)} 주소는 2번 규칙이 우선 적용</span>`;
  }
  function lastBody(r) {
    const t = ruleLastEdit(r).text;
    const i = t.indexOf(" · ");
    if (i < 0) return html`<span class="rgr-nw">${t}</span>`;
    return html`<span class="rgr-nw">${t.slice(0, i)}</span> · <span class="rgr-nw">${t.slice(i + 3)}</span>`;
  }
  const useCell = (r) => html`<span class="rgr-use">
    <button type="button" class="toggle" role="switch" data-action="toggle" data-id="${r.id}"
      aria-checked="${r.enabled !== false ? "true" : "false"}" aria-label="${ruleShortName(r)} 사용"><span class="toggle__knob"></span></button>
    <span class="rgr-use__t" aria-hidden="true">${useText(r.enabled !== false)}</span>
  </span>`;
  const whereCell = (r) => html`<span class="rgr-where"><b class="rgr-where__s">${r.sido}</b> <span class="rgr-where__r">${(r.regionKw || []).join(" · ")}</span></span>`;
  function placeCell(r) {
    if (r.stage === 3) return html`<span class="rgr-dim">지역 전체</span>`;
    if (r.stage !== 2) return dash;
    const p = r.placeKw || [];
    return html`<span class="rgr-chips" title="${p.join(" · ")}">${chip(p[0])}${p.length > 1 ? html`<span class="rgr-more">외 ${p.length - 1}개</span>` : ""}</span>`;
  }
  function goodsCell(r) {
    if (r.type === "blocked") return html`<span class="rgr-block">주문 제한</span>`;
    if (r.type === "surcharge") return html`<span class="rgr-fee">+${won(r.fee)}</span>`;
    return html`<span class="rgr-chips">${(r.allow || []).map(chip)}</span>`;
  }
  /* 칸(.table-grid__cell)은 flex 라 안내 문구와 보조 줄을 한 덩이(block)로 감싼다 — 아니면 두 조각이 한 줄에 나란히 섰다 */
  const noticeCell = (r) => html`<div class="rgr-ncell"><span class="rgr-notice">${ruleNoticeText(r)}</span><span class="rgr-subs" data-subs>${subsBody(r)}</span></div>`;
  const editBtn = (r) => html`<button type="button" class="tbl-edit" data-action="edit" data-id="${r.id}" aria-label="${ruleShortName(r)} 규칙 수정">수정</button>`;

  const COLUMNS = [
    { label: "사용", width: "var(--rgr-w-use, 116px)", render: useCell },
    { label: "시·도 · 시군구", width: "var(--rgr-w-where, 104px)", render: whereCell },
    { label: "장소", width: "var(--rgr-w-place, 124px)", render: placeCell },
    { label: "허용상품 · 금액", width: "var(--rgr-w-goods, 156px)", render: goodsCell },
    { label: "거래처에 표시되는 안내 문구", width: "minmax(var(--rgr-min-notice, 160px), 1fr)", render: noticeCell },
    { label: "마지막 수정", width: "var(--rgr-w-last, 112px)", render: (r) => html`<span class="rgr-last" data-last>${lastBody(r)}</span>` },
    { label: "관리", width: "var(--rgr-w-act, 52px)", render: editBtn },
  ];
  const colsTemplate = COLUMNS.map((c) => c.width).join(" ");

  function groupHead(g) {
    const ex = g.stage === 4 ? surchargeExcluded() : null;
    return html`<div class="rgr-grp__hd">
      <span class="rgr-no" aria-hidden="true">${g.stage}</span>
      <h2 class="rgr-grp__t" id="rgr-grp-${g.stage}">${g.name}</h2>
      <span class="rgr-grp__n">${g.count}건</span>
      <span class="rgr-grp__d">${g.desc}</span>
      ${ex && ex.count ? html`<span class="rgr-excl" title="${ex.clients.map((c) => c.name).join(" · ")}">${icon("info", { size: 14 })}금액 미합산 거래처 ${ex.count}개사</span>` : ""}
    </div>`;
  }

  function listBody() {
    const total = regionRuleSummary().total;
    if (!total) {
      /* 규칙이 0건(모두 삭제) — 시안에 없는 상태라 찾기 0건 빈 카드의 꼴에 가장 짧은 글을 둔다(보고의 decisions) */
      return html`<div class="rgr-empty">
        <p class="rgr-empty__t">등록된 규칙이 없습니다.</p>
        <p class="rgr-empty__d">규칙이 없는 주소는 제한 없이 주문할 수 있습니다.</p>
        <button type="button" class="btn btn-secondary" data-action="new">${icon("plus", { size: 14 })} 규칙 추가</button>
      </div>`;
    }
    const list = regionRuleList(filterOf());
    if (!list.length) {
      return html`<div class="rgr-empty">
        <p class="rgr-empty__t">검색 결과가 없습니다.</p>
        <p class="rgr-empty__d">검색어나 조건을 변경해 주세요. 규칙이 없는 주소는 제한 없이 주문할 수 있습니다.</p>
        <button type="button" class="btn btn-ghost" data-action="clear">검색 조건 초기화</button>
      </div>`;
    }
    const groups = regionRuleStages(list).filter((g) => g.count);
    return html`<div class="rgr-table" role="group" aria-label="지역 규칙 목록">
      <div class="table-grid rgr-headgrid" aria-hidden="true">
        <div class="table-grid__head" style="grid-template-columns:${colsTemplate}">
          ${COLUMNS.map((c) => html`<div class="table-grid__cell">${c.label}</div>`)}
        </div>
      </div>
      ${groups.map((g) => html`<section class="rgr-grp" aria-labelledby="rgr-grp-${g.stage}">
        ${groupHead(g)}
        ${tableGrid({ columns: COLUMNS, rows: g.rules, rowKey: (r) => r.id, rowClass: (r) => (r.enabled === false ? "rgrrow--off" : "") })}
      </section>`)}
    </div>`;
  }

  /* 오른쪽(좁으면 위) 카드 둘 ───────────────────────────── */
  const sideBody = () => html`
    <section class="rgr-card rgr-pv" aria-labelledby="rgr-pv-t">
      <h2 class="rgr-card__t" id="rgr-pv-t">주소로 사전 확인</h2>
      <form class="rgr-pv__f" data-pvform novalidate>
        <label class="sr-only" for="rgr-pv-in">확인할 주소</label>
        <input class="input rgr-pv__in" id="rgr-pv-in" type="text" placeholder="주소 한 줄을 입력해 주세요" autocomplete="off" />
        <button type="submit" class="btn btn-ghost rgr-pv__btn">확인</button>
      </form>
      <p class="rgr-card__d rgr-pv__help" data-slot="pvhelp">이 주소로 주문하면 어느 규칙이 적용되는지 저장 전에 확인합니다.</p>
      <div class="rgr-pv__out" role="status" data-slot="pv"></div>
    </section>
    <section class="rgr-card rgr-wh" aria-labelledby="rgr-wh-t">
      <h2 class="rgr-card__t" id="rgr-wh-t">규칙 적용 범위 ${PLACES.length}개</h2>
      <p class="rgr-card__d rgr-wh__lead">규칙은 하나로 관리됩니다. 수정하면 아래 4개 범위에 모두 반영됩니다.</p>
      <ul class="rgr-wh__list">
        ${PLACES.map((p) => html`<li><b class="rgr-wh__n">${p.name}</b><span class="rgr-wh__d">${p.desc}</span></li>`)}
      </ul>
      <p class="rgr-wh__inline">${PLACES.map((p) => p.name).join(" · ")}</p>
    </section>`;

  function render() {
    const n = regionRuleList(filterOf()).length;
    setHTML(root, html`
      <div class="page-admin page-regrule">
        <div class="admin-inner">
          ${pageTitle({
            imgSrc: "./assets/nav-invoice.png",
            title: "지역별 반입설정", // 메뉴 이름과 같은 글자
            desc: countText(n),
            action: html`<button type="button" class="btn btn-secondary rgr-add" data-action="new">${icon("plus", { size: 16 })} 규칙 추가</button>`,
          })}
          <div class="rgr-layout">
            <aside class="rgr-side" aria-label="사전 확인과 적용 범위">${sideBody()}</aside>
            <div class="rgr-main">
              <div data-slot="filter">${filterCard()}</div>
              <div data-slot="list">${listBody()}</div>
            </div>
          </div>
        </div>
      </div>
    `);
  }

  /* ── 부분 갱신 ──────────────────────────────────────────── */
  function syncCount() {
    const el = qs(root, ".page-title__desc");
    const t = countText(regionRuleList(filterOf()).length);
    if (el && el.textContent !== t) el.textContent = t;
  }
  /** 탭 · 세그먼트는 다시 그리지 않는다 — 선택 · 숫자만 제자리에서. */
  function syncFilters() {
    const c = regionRuleCounts({ sido: state.sido, q: state.q, enabled: enabledOf() });
    qsa(root, "[data-action='tab']").forEach((b) => {
      const on_ = b.dataset.v === state.type;
      b.classList.toggle("is-active", on_);
      b.setAttribute("aria-pressed", on_ ? "true" : "false");
      const t = TYPE_TABS.find((x) => x.v === b.dataset.v);
      const cnt = qs(b, ".bf-tab__cnt");
      if (t && cnt) cnt.textContent = String(c[t.key]);
    });
    qsa(root, "[data-action='use']").forEach((b) => {
      const on_ = b.dataset.v === state.use;
      b.classList.toggle("is-sel", on_);
      b.setAttribute("aria-pressed", on_ ? "true" : "false");
    });
  }
  /** 시·도 선택지 — 규칙이 생기거나 없어졌을 때만 다시 그린다(고르는 중인 칸을 갈지 않게 · 같으면 그대로). */
  function syncSido() {
    const slot = qs(root, "[data-slot='sido']");
    const sel = slot && qs(slot, "select");
    if (!sel) return;
    const want = ["", ...sidoOptions()].join("|");
    const have = [...sel.options].map((o) => o.value).join("|");
    if (want === have) { if (sel.value !== state.sido) sel.value = state.sido; return; }
    const had = document.activeElement === sel;
    setHTML(slot, sidoSelect());
    if (had) { const s = qs(slot, "select"); if (s) s.focus(); }
  }
  function refreshList() {
    const el = qs(root, "[data-slot='list']");
    if (el) setHTML(el, listBody());
    syncCount();
    syncFilters();
    syncSido();
  }
  /** 보이는 줄을 다시 그리지 않고 지금 값으로 맞춘다(스위치 뒤 — 머리 주석). 묶음 건수는 끄고 켜도 같다(끈 규칙도 센다). */
  function paintRows() {
    const byId = new Map(regionRuleAll().map((r) => [r.id, r]));
    qsa(root, ".rgr-table .table-grid__row[data-rowkey]").forEach((row) => {
      const r = byId.get(row.dataset.rowkey);
      if (!r) return;
      const on_ = r.enabled !== false;
      row.classList.toggle("rgrrow--off", !on_);
      const sw = qs(row, "[data-action='toggle']");
      if (sw && sw.getAttribute("aria-checked") !== String(on_)) sw.setAttribute("aria-checked", on_ ? "true" : "false");
      const t = qs(row, ".rgr-use__t");
      if (t && t.textContent !== useText(on_)) t.textContent = useText(on_);
      putIfChanged(qs(row, "[data-subs]"), subsBody(r));
      putIfChanged(qs(row, "[data-last]"), lastBody(r));
    });
  }
  /** 같은 글이면 쓰지 않는다(템플릿을 브라우저가 직렬화한 모양끼리 비교). */
  const scratch = document.createElement("template");
  function putIfChanged(el, body) {
    if (!el) return;
    setHTML(scratch, html`${body}`);
    if (scratch.innerHTML !== el.innerHTML) setHTML(el, html`${body}`);
  }

  /* ── 초점 ─────────────────────────────────────────────────
     표를 다시 그리면 누른 버튼(또는 창을 연 버튼)이 DOM 에서 떨어진다. **초점을 잃었을 때만** 같은 줄의 같은 버튼으로,
     그 줄이 빠졌으면 그 자리에 올라온 줄(마지막이었으면 새 마지막 줄)의 같은 버튼으로, 표가 비면 '규칙 추가' 로 옮긴다
     (B2C 유입설정 · 담당자 설정 `focusRow` 와 같은 규칙 · 순번은 다시 그리기 **전에** 잰다). */
  const focusLost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected; };
  const rowIndex = (id, action) => qsa(root, `.rgr-table [data-action='${action}']`).findIndex((b) => b.dataset.id === id);
  function focusRow(id, action, idx, { force = false } = {}) {
    if (!force && !focusLost()) return;
    const btns = qsa(root, `.rgr-table [data-action='${action}']`).filter((b) => b.dataset.id);
    const b = btns.find((x) => x.dataset.id === id)
      || (idx >= 0 && btns[Math.min(idx, btns.length - 1)])
      || qs(root, ".page-title [data-action='new']");
    if (b) {
      b.focus({ preventScroll: true });
      if (b.matches(":focus-visible")) b.scrollIntoView({ block: "nearest" });
    }
  }

  /* ── 미리 확인 ──────────────────────────────────────────── */
  function pvBody(p) {
    if (p.empty) return html`<p class="rgr-pvr__empty">확인할 주소를 입력해 주세요.</p>`;
    const goods = p.blocked ? dash
      : p.allowOnly.length ? html`<span class="rgr-chips">${p.allowOnly.map(chip)}</span>` : "모든 상품";
    const fee = p.blocked ? dash : p.fee > 0 ? `+${won(p.fee)}` : "없음";
    const sentence = p.sentences.join(" ");
    const shadows = p.shadowed;
    return html`<div class="rgr-pvr">
      <div class="rgr-pvr__v ${p.blocked ? "rgr-pvr__v--no" : "rgr-pvr__v--ok"}">
        ${icon(p.blocked ? "x" : "check", { size: 18 })}<b>${p.blocked ? "배송할 수 없는 주소" : "배송할 수 있는 주소"}</b>
      </div>
      <dl class="rgr-pvr__kv">
        <dt>허용상품</dt><dd>${goods}</dd>
        <dt>추가 배송비</dt><dd>${fee}</dd>
        <dt>안내 문구</dt><dd class="rgr-pvr__txt">${sentence || "거래처에 별도로 표시되는 안내가 없습니다."}</dd>
      </dl>
      <div class="rgr-pvr__rules">
        <p class="rgr-pvr__h">적용된 규칙</p>
        ${p.applied.length || shadows.length ? html`<ul class="rgr-pvr__list">
          ${p.applied.map((a) => html`<li class="rgr-pvr__rule">
            <span class="rgr-no rgr-no--sm" aria-hidden="true">${a.stage}</span>
            <span class="rgr-pvr__lbl">${a.label} <button type="button" class="rgr-link" data-action="open-rule" data-id="${a.id}" aria-label="${a.label} 규칙 열기">규칙 열기</button></span>
          </li>`)}
          ${shadows.map((s) => html`<li class="rgr-pvr__rule is-shadow">
            <span class="rgr-no rgr-no--sm rgr-no--line" aria-hidden="true">${s.stage}</span>
            <span class="rgr-pvr__lbl"><del>${s.label}</del><b class="rgr-pvr__why">${s.text}</b></span>
          </li>`)}
        </ul>` : html`<p class="rgr-pvr__none">이 주소에 적용되는 규칙이 없습니다.</p>`}
      </div>
      <p class="rgr-pvr__foot">거래처별 추가 배송비 설정은 반영하지 않은 결과입니다.</p>
    </div>`;
  }
  /** 판정해 카드 안에 붙인다 — 결과 칸(role=status)은 늘 있고 안쪽만, 같은 결과면 쓰지 않는다(되풀이해 읽지 않게). */
  function runPreview() {
    const out = qs(root, "[data-slot='pv']");
    if (!out || pvAddress === null) return;
    const p = regionRulePreview(pvAddress);
    const key = JSON.stringify(p.empty ? { empty: true } : { a: p.address, s: p.sentences, ap: p.applied.map((x) => [x.id, x.label]), sh: p.shadowed.map((x) => [x.id, x.label, x.text]), al: p.allowOnly, f: p.fee, b: p.blocked });
    if (key !== pvKey) { pvKey = key; setHTML(out, pvBody(p)); }
    const help = qs(root, "[data-slot='pvhelp']");
    if (help) help.hidden = !p.empty; // 결과가 서면 도움말을 감춘다(시안 pv 장에는 도움말이 없다)
  }

  /* ── 사용 스위치 ───────────────────────────────────────── */
  function toggleUse(id) {
    const r = regionRuleById(id);
    if (!r) { refreshList(); toast(CHANGED, "warn"); return; }
    const turnOn = r.enabled === false;
    openRuleToggleConfirm({
      rule: r,
      on: turnOn,
      info: regionRuleToggleInfo(id, turnOn),
      onConfirm: () => {
        if (!alive) return;
        const idx = rowIndex(id, "toggle");
        const res = regionRuleSetEnabled(id, turnOn);
        if (!res.ok) {
          if (res.error === REGION_RULE_ERR.NOT_FOUND) { refreshList(); focusRow(id, "toggle", idx); toast(CHANGED, "warn"); return; }
          toast(SAVE_FAIL, "warn"); // 자료 층이 이미 되돌렸다 — 표는 그대로
          return;
        }
        /* 사용 여부로 거르는 중이면 그 줄이 조건에서 빠진다 — 그때만 표를 다시 그리고 그 자리 줄의 스위치로(초점은 창이 닫히며 돌려준 뒤라 잃었을 때만) */
        if (enabledOf() !== null) {
          refreshList();
          queueMicrotask(() => focusRow(id, "toggle", idx));
        } else {
          paintRows();
          syncCount();
          syncFilters();
        }
        runPreview();
        toast(turnOn ? TOAST.on : TOAST.off);
      },
    });
  }

  /* ── 추가 · 수정(창은 util/region-rule-dialogs.js openRuleForm — 약속은 그 파일 머리 주석) ──
     창이 떠 있는 동안 고치는 줄을 옅은 파랑으로 강조한다(시안 X03-edit-page). onSaved 에서 표를 다시 그리고 토스트,
     onClose 에서 초점(잃었을 때만 · 새 규칙은 늘 그 줄)과 강조를 정리한다. */
  function markEditing(id, on_) {
    qsa(root, ".rgr-table .table-grid__row[data-rowkey]").forEach((row) => {
      row.classList.toggle("rgrrow--edit", on_ && row.dataset.rowkey === id);
    });
  }
  /** 묶음(단계) 하나의 '수정' 버튼들 — 표는 묶음마다 section 이다. */
  const groupEdits = (stage) => qsa(root, `.rgr-grp[aria-labelledby='rgr-grp-${stage}'] [data-action='edit']`);
  /** 삭제 뒤 — 같은 묶음에 줄이 남아 있으면 그 묶음의 그 자리(마지막이었으면 새 마지막 줄) '수정' 으로. 묶음이 비면 예전처럼 전체 순번으로. */
  function focusAfterRemove(id, stage, pos, idx) {
    if (!focusLost()) return;
    const btns = stage && pos >= 0 ? groupEdits(stage) : [];
    if (!btns.length) { focusRow(id, "edit", idx); return; }
    const b = btns[Math.min(pos, btns.length - 1)];
    b.focus({ preventScroll: true });
    if (b.matches(":focus-visible")) b.scrollIntoView({ block: "nearest" });
  }
  /** 미리 확인의 '규칙 열기' 로 연 창이 닫힌 뒤 — 결과 칸을 다시 그려 그 버튼이 떨어졌으면(잃었을 때만) 미리 확인 안에서 자리를 잡는다:
   *  같은 규칙의 '규칙 열기' → 결과 칸 첫 '규칙 열기' → 주소 칸(표로 보내지 않는다 — 하던 자리가 미리 확인이다). */
  function focusPreview(id) {
    if (!focusLost()) return;
    const out = qs(root, "[data-slot='pv']");
    const b = (out && (qsa(out, "[data-action='open-rule']").find((x) => x.dataset.id === id) || qs(out, "[data-action='open-rule']")))
      || qs(root, "#rgr-pv-in");
    if (b) b.focus();
  }
  /** 새 규칙이 지금 찾는 조건에 맞지 않으면 조건을 지우고 보여 준다(말없이 사라지지 않게 · 말없이 풀지 않게 — B2B · B2C 주문 등록 ensureVisible 선례).
   *  → 조건을 지웠으면 true. */
  function showNewRule(newId) {
    if (regionRuleList(filterOf()).some((r) => r.id === newId)) return false;
    state.type = ""; state.sido = ""; state.q = ""; state.use = "all";
    const q = qs(root, "[data-filter='q']");
    if (q) q.value = "";
    refreshList(); // 표 · 개수 줄 · 탭 · 세그먼트 · 시·도 칸(syncSido 가 고른 값을 맞춘다)
    return true;
  }
  function openForm(id, { from = "table" } = {}) {
    const rule = id ? regionRuleById(id) : null;
    if (id && !rule) { refreshList(); toast(CHANGED, "warn"); return; }
    const idx = id ? rowIndex(id, "edit") : -1;
    const stage = rule ? rule.stage : 0;
    const pos = id ? groupEdits(stage).findIndex((b) => b.dataset.id === id) : -1; // 묶음 안 자리 — 다시 그리기 **전에** 잰다
    let saved = null; // { id, isNew } | { removed: true, id }
    if (id) markEditing(id, true);
    openRuleForm({
      rule,
      onSaved: (res) => {
        if (!alive || !res) return;
        if (res.removed) {
          saved = { removed: true, id: res.id || id };
          refreshList();
          toast(TOAST.removed, "warn");
        } else if (res.rule) {
          saved = { id: res.rule.id, isNew: !rule };
          refreshList();
          if (id) markEditing(id, true); // 창이 아직 떠 있다 — 다시 그린 줄에도 강조
          toast(saved.isNew && showNewRule(saved.id) ? TOAST.savedShown : TOAST.saved);
        }
        runPreview();
      },
      onClose: () => {
        if (!alive) return;
        markEditing(null, false);
        if (from === "preview") { focusPreview(id); return; }
        if (saved && saved.removed) { focusAfterRemove(saved.id, stage, pos, idx); return; }
        if (saved && saved.isNew) { focusRow(saved.id, "edit", -1, { force: true }); return; }
        if (rule) focusRow(rule.id, "edit", idx);
      },
    });
  }

  /* ── 찾기 ──────────────────────────────────────────────── */
  function applyFilter() {
    const el = qs(root, "[data-slot='list']");
    if (el) setHTML(el, listBody());
    syncCount();
    syncFilters();
  }
  function clearFilter() {
    state.type = ""; state.sido = ""; state.q = ""; state.use = "all";
    const q = qs(root, "[data-filter='q']");
    if (q) q.value = "";
    syncSido();
    applyFilter();
    if (q) q.focus(); // 시안 없음 — 지운 조건 가운데 글자 칸으로(design-X03-screen 1.5 권고)
  }

  render();

  /* ── 이벤트(위임 · root 에 1회) ──────────────────────────── */
  const offClick = on(root, "click", "[data-action]", (e, t) => {
    const a = t.dataset.action;
    if (a === "new") { openForm(null); return; }
    if (a === "clear") { clearFilter(); return; }
    if (a === "tab") { if (state.type !== t.dataset.v) { state.type = t.dataset.v; applyFilter(); } return; }
    if (a === "use") { if (state.use !== t.dataset.v) { state.use = t.dataset.v; applyFilter(); } return; }
    const id = t.dataset.id;
    if (!id) return;
    if (a === "toggle") toggleUse(id);
    else if (a === "edit") openForm(id);
    else if (a === "open-rule") openForm(id, { from: "preview" });
  });
  const offKey = on(root, "keydown", "button[data-action]", (e, t) => {
    /* 반복 Enter 버리기(머리 주석) — 떼었다 다시 누르면 그대로 눌린다. Space 는 뗄 때 한 번만 눌려 해당 없다. */
    if (e.repeat && e.key === "Enter" && ROW_ACTIONS.includes(t.dataset.action)) e.preventDefault();
  });
  const offInput = on(root, "input", "[data-filter='q']", (e, t) => {
    if (state.q === t.value) return;
    state.q = t.value;
    applyFilter(); // 표 · 숫자만 — 글자 칸은 다시 그리지 않는다
  });
  const offChange = on(root, "change", "[data-filter='sido']", (e, t) => {
    if (state.sido === t.value) return;
    state.sido = t.value;
    applyFilter();
  });
  const offSubmit = on(root, "submit", "[data-pvform]", (e, t) => {
    e.preventDefault();
    const inp = qs(t, "input");
    pvAddress = inp ? inp.value : "";
    pvKey = ""; // '확인' 을 누를 때마다 결과를 새로 쓴다(같은 주소를 다시 확인해도 읽어 준다)
    runPreview();
  });

  return () => {
    alive = false;
    offClick(); offKey(); offInput(); offChange(); offSubmit();
    toast.destroy();
    // 이 화면이 연 작은 창은 라우터가 화면 전환 때 closeAllModals() 로 닫는다
  };
}
