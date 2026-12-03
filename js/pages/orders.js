/* ============================================================
   orders.js — 포털 '실시간 주문내역' (#/app/orders)

   시안 L-2(2026-12-03 이식 — 목록): 제목 → 필터 카드 한 줄(상태 다섯 + 건수 · 기간 빠른 선택 · 찾기 칸 하나) →
   '총 N건' + 줄 색 범례 + 오른쪽 고객센터 안내 → 9열 표(주문번호 · 배송요청일시 · 배송지 · 받는 분 · 상품 · 주문금액 · 주문현황 ·
   주문 담당자 · 사진) / 결과 0건이면 표 자리에 빈 카드.
   상세 창(주문번호 버튼 · 줄 누름)은 공용 openDialog 680 읽기 전용 창이다(시안 L02-d-* · 옛 손짜기 .hm__head/.msplit 창은 걷었다) —
   아래 openDetail.
   판정(기간 · 상태 · 찾기 · 건수 · 주문 담당자 · 취소 금액 글)은 **js/data/portal-orders.js 하나**다 — 화면은 그것을 그린다.
   ⚠️ 낱말 '배송요청일시' · '주문금액' 은 약관 제2조 ① 제7호 · 제18조 ② 가 이 화면의 낱말로 정했다(시안 '배송 일시' · '주문 금액' 이 아님).

   주문은 **B2B 주문 단일 소스**(b2b-mock)에서 로그인한 거래처의 것만 읽는다(2026-10-16 — 포털 접수가 여기와 관리자 주문관리 ·
   정산에 같이 나타난다). 줄 색 · 정렬은 관리자 목록과 같은 `orderRowTone` · `byToneRank`(배송요청일시 기준).
   ⚠ getDateRange 류와 같이 '오늘' 은 호출 시점 new Date() 다 — 탭을 자정 너머로 열어 두면 하루 어긋날 수 있다(새로고침하면 맞는다).
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { icon } from "../icons.js";
import { pageTitle, tableGrid, openLightbox, rowToneLegend } from "../ui.js";
import { openDialog } from "../util/dialog.js";
import { onRowOpen } from "../util/order-screen.js";
import { orderRowTone, byToneRank } from "../util/date.js";
import { CS_PHONE } from "../data/contact.js";
import { b2bList } from "../data/b2b-mock.js";
import { store } from "../store.js";
import { currentClient } from "../util/client.js";
import { settlementOf } from "../util/settlement.js";
import { parseAt, fmtKoShortTimeY } from "../data/settlement-rules.js";
import {
  PORTAL_STATUSES, PORTAL_PERIODS, DEFAULT_PERIOD, filterPortalOrders, statusCountsOf, isDefaultFilter,
  requesterLabelOf, whenTextOf, cancelAmountOf, amountTextOf,
  clientHistoryOf, histTimeText, editedOf, deliveredAtOf, cancelMonthsOf, cancelBillingOf,
} from "../data/portal-orders.js";

/* 배송 현장사진은 2:3 세로형으로 촬영·수신된다. (데모: 카테고리별 샘플) */
const DELIVERY_PHOTO = {
  근조: "https://images.unsplash.com/photo-1728080568516-28156ceae0ea?auto=format&fit=crop&w=720&h=1080&q=80",
  축하: "https://images.unsplash.com/photo-1641430262389-93bbbd2dd754?auto=format&fit=crop&w=720&h=1080&q=80",
  기타: "https://images.unsplash.com/photo-1577378978713-9bebf3db8312?auto=format&fit=crop&w=720&h=1080&q=80",
};
/* 현장사진이 올라와 있으면 그것, 없으면(데모 시드는 사진이 없다) 상품 갈래별 샘플. */
function deliveryPhoto(order) {
  if (order.image) return order.image;
  const p = String(order.product || "");
  if (p.startsWith("근조")) return DELIVERY_PHOTO.근조;
  if (p.startsWith("축하")) return DELIVERY_PHOTO.축하;
  return DELIVERY_PHOTO.기타;
}

const wonStr = (n) => Number(n || 0).toLocaleString("ko-KR") + "원";
/** 'YYYY-MM-DD HH:mm'(또는 T 꼴) → '10월 3일 13:30'(해가 다르면 연도 · 모양이 틀리면 ""). 상세 창의 사람이 읽는 시각은 모두 이 꼴. */
const koAt = (s) => { const d = parseAt(String(s || "").replace("T", " ")); return d ? fmtKoShortTimeY(d, new Date()) : ""; };
/* 로그인한 거래처의 주문 레코드(원본) — 목록 · 상세가 같은 것을 본다. */
const myOrders = () => {
  const c = currentClient();
  return c ? b2bList().filter((o) => o.clientId === c.id) : [];
};
const myContacts = () => {
  const c = currentClient();
  return c ? store.contactsOf(c.id) : [];
};

/* 주문현황 꼬리표 색(시안 L-2 — 접수대기 호박 · 주문접수 파랑 · 배송완료 초록 · 취소 회색). 토큰만 — 관리자 목록의 ORDER_STATUS_STYLE 과는
   따로다(그쪽은 손대지 않는다). */
const STATUS_STYLE = {
  "접수대기": { bg: "var(--c-warn-soft-bg)", fg: "var(--c-amber-ink)" },
  "주문접수": { bg: "var(--c-blue-soft)", fg: "var(--c-blue)" },
  "배송완료": { bg: "var(--c-success-bg)", fg: "var(--c-success-ink)" },
  "취소": { bg: "var(--c-fill-1)", fg: "var(--c-text-2)" },
};
const STATUS_FALLBACK = { bg: "var(--c-surface-3)", fg: "var(--c-text-3)" };
const statusStyle = (s) => STATUS_STYLE[s] ?? STATUS_FALLBACK;

const STATUS_FILTERS = [{ label: "전체", value: "all" }, ...PORTAL_STATUSES.map((s) => ({ label: s, value: s }))];

/* 상세 창의 진행 줄 세 칸(조작 없음 — 지금 단계만 aria-current). 취소 주문은 이 자리에 '취소된 주문입니다' 띠. */
const STEPS = ["접수대기", "주문접수", "배송완료"];

export function mount(root, { nav }) {
  const state = { status: "all", period: DEFAULT_PERIOD, q: "" };
  let activeModal = null;
  const closeModal = () => { if (activeModal) { activeModal.close(); activeModal = null; } };

  const filtered = () =>
    filterPortalOrders(myOrders(), state)
      /* 행 색 순서로 무조건 정렬 — 노랑(접수대기) → 핑크(당일·지연) → 파랑(예약) → 흰색(배송완료) → 회색(취소). 관리자 목록과 같은 비교자. */
      .sort(byToneRank((o) => o.deliverAt));

  /* 열 폭은 --or-* 변수 + 폴백(tableGrid 가 인라인 style 로 찍어 미디어쿼리가 못 이긴다 — 상품 규격 안내 --pc-* 와 같은 이유 · orders.css). */
  const columns = [
    {
      label: "주문번호", width: "var(--or-no, 118px)",
      render: (r) => html`<button type="button" class="or-no" data-action="detail" data-id="${r.id}" aria-label="${r.orderNo} 주문 상세 보기">${r.orderNo || "-"}</button>`,
    },
    {
      label: "배송요청일시", width: "var(--or-when, 112px)",
      render: (r) => { const t = whenTextOf(r) || "-"; return html`<div class="orders-trunc" title="${t}">${t}</div>`; },
    },
    { label: "배송지", width: "minmax(0, 1fr)", render: (r) => html`<div class="orders-trunc" title="${r.address || ""}">${r.address || "-"}</div>` },
    { label: "받는 분", width: "var(--or-to, 96px)", render: (r) => html`<div class="orders-trunc" title="${r.recipientName || ""}">${r.recipientName || "-"}</div>` },
    { label: "상품", width: "var(--or-prod, 128px)", render: (r) => html`<div class="orders-trunc" title="${r.product || ""}">${r.product || "-"}</div>` },
    {
      label: "주문금액", width: "var(--or-amt, 110px)",
      render: (r) => {
        const c = cancelAmountOf(r);
        if (!c) return html`<span>${wonStr(r.amount)}</span>`;
        /* 취소 줄 — 원래 금액(지운 선)은 청구되지 않는다. 지운 선은 화면낭독기가 읽지 않아 숨긴 한 줄이 그 뜻을 말한다. */
        return html`<div class="or-amt-void">
          <span class="or-amt-void__was" aria-hidden="true">${c.amountText}</span>
          <span class="or-amt-void__fee" aria-hidden="true">${c.feeText}</span>
          <span class="sr-only">${c.srText}</span>
        </div>`;
      },
    },
    {
      label: "주문현황", width: "var(--or-st, 90px)",
      render: (r) => html`<span class="orders-badge" style="color:${statusStyle(r.status).fg};background:${statusStyle(r.status).bg}">${r.status}</span>`,
    },
    { label: "주문 담당자", width: "var(--or-req, 110px)", render: (r) => { const t = requesterLabelOf(r, contacts); return html`<div class="orders-trunc" title="${t}">${t}</div>`; } },
    {
      label: "사진", width: "var(--or-photo, 52px)", align: "center",
      /* 배송완료 줄에만 — 누르면 현장 사진을 바로 크게(상세는 주문번호 · 줄 누름이 연다). */
      render: (r) => (r.status === "배송완료"
        ? html`<button type="button" class="orders-photo" data-action="photo" data-id="${r.id}" aria-label="${r.orderNo} 현장 사진 보기">${icon("camera", { size: 15 })}</button>`
        : ""),
    },
  ];
  let contacts = [];

  function tableBody(rows) {
    if (!rows.length) {
      return html`<div class="or-empty">
        <p class="or-empty__t">찾는 주문이 없습니다.</p>
        <p class="or-empty__d">기간이나 찾는 글자를 변경해 보세요. 주문이 보이지 않으면 고객센터(${CS_PHONE})로 문의해 주세요.</p>
        ${isDefaultFilter(state) ? "" : html`<button type="button" class="btn btn-ghost or-empty__btn" data-action="reset">찾는 조건 지우기</button>`}
      </div>`;
    }
    return tableGrid({ columns, rows, rowKey: (r) => r.id, rowClass: (r) => orderRowTone(r.status, r.deliverAt) });
  }

  function render() {
    const counts = statusCountsOf(myOrders(), state.period);
    setHTML(
      root,
      html`
        <div class="page-orders">
          <div class="orders-inner">
            ${pageTitle({ imgSrc: "./assets/nav-realtime.png", title: "실시간 주문내역" })}

            <div class="bf-card">
              <div class="bf-row bf-row--main or-filter">
                <div class="orders-chips" role="group" aria-label="주문현황">
                  ${STATUS_FILTERS.map((sf) => {
                    const active = state.status === sf.value;
                    return html`<button type="button" class="orders-statbtn ${active ? "is-active" : ""}" data-action="status" data-v="${sf.value}" aria-pressed="${active ? "true" : "false"}">${sf.label} <span class="orders-statcnt" data-cnt="${sf.value}">${counts[sf.value] ?? 0}</span></button>`;
                  })}
                </div>
                <div class="bf-right">
                  <div class="bf-seg" role="group" aria-label="배송요청일시 기간">
                    ${PORTAL_PERIODS.map(
                      (opt) => html`<button type="button" class="bf-seg__btn ${state.period === opt ? "is-sel" : ""}" data-action="date" data-v="${opt}" aria-pressed="${state.period === opt ? "true" : "false"}">${opt}</button>`
                    )}
                  </div>
                  <label class="sr-only" for="or-q">주문번호 · 받는 분 · 주소로 찾기</label>
                  <div class="bf-srch or-srch">
                    ${icon("search", { size: 13, cls: "bf-srch__ic" })}
                    <input id="or-q" type="search" data-search="q" value="${state.q}" placeholder="주문번호 · 받는 분 · 주소" autocomplete="off" />
                  </div>
                </div>
              </div>
            </div>

            <div class="orders-count">
              <span class="or-total" role="status" data-slot="total"></span>
              ${rowToneLegend()}
              <span class="or-help">아래에 없는 주문은 고객센터(${CS_PHONE})로 확인해 주세요.</span>
            </div>

            <div class="orders-table" data-slot="table"></div>
          </div>
        </div>
      `
    );
  }

  /* ── 상세 창(시안 L-2 · 읽기 전용) ─────────────────────────
     공용 openDialog 680(머리 · 발 고정 · 본문만 굴림). 차례: 진행 줄(취소면 '취소된 주문입니다' 띠) → (취소) 취소 상자 →
     정보 줄 아홉(배송완료면 왼쪽 180px 사진 칸) → (접수 뒤 수정) 안내 상자 → 처리 이력(거래처용 줄만) / 발: 고객센터 안내 + '닫기'.
     판정(주문 담당자 · 수정 표시 · 이력 · 청구 글)은 data/portal-orders.js — 화면은 그것을 그린다.
     `fromRow` — 줄을 눌러 연 창이면 닫은 뒤 초점을 그 줄의 주문번호 버튼으로(브리프 6절 · 마우스로 누른 줄엔 초점이 없어 body 로 빠졌다). */
  function openDetail(rec, { fromRow = false } = {}) {
    closeModal();
    const now = new Date();
    const isCancel = rec.status === "취소";
    const isDone = rec.status === "배송완료";
    /* 접수 뒤 수정 — 거래처가 보는 칸이 하나라도 바뀌었을 때만(처리 메모 · 사진 · 인수자만 바뀐 저장은 표시하지 않는다). */
    /* 담당자 목록을 함께 넘긴다 — 주문 담당자 줄이 실제로 ordererName 을 보여 줄 때만 그 칸의 수정을 센다(이력 줄 건수도 같은 계산). */
    const cts = myContacts();
    const ed = editedOf(rec, now, cts);
    const edKeys = new Set(ed ? ed.keys : []);
    const tag = (...keys) => (keys.some((k) => edKeys.has(k)) ? html`<span class="ov-edited">접수 뒤 수정됨</span>` : "");
    const dash = (v) => (String(v || "").trim() ? v : "-");
    const toWho = [rec.recipientName, rec.recipientPhone].map((v) => String(v || "").trim()).filter(Boolean).join(" · ");
    const row = (k, v, t = "") => html`<div class="ov-dl__row"><dt>${k}</dt><dd><span class="ov-dl__v">${v}</span>${t}</dd></div>`;
    const info = html`<dl class="ov-dl">
      ${row("상품", dash(rec.product), tag("product"))}
      ${row("주문금액", amountTextOf(rec), tag("amount"))}
      ${row("배송지", dash(rec.address), tag("address"))}
      ${row("받는 분", toWho || "-", tag("recipientName", "recipientPhone"))}
      ${row("배송요청일시", whenTextOf(rec, now) || "-", tag("deliverAt"))}
      ${row("리본 문구", dash(rec.ribbonPhrase), tag("ribbonPhrase"))}
      ${row("보내는 분", dash(rec.ribbonSender), tag("ribbonSender"))}
      ${row("주문 담당자", requesterLabelOf(rec, cts), tag("ordererName"))}
      ${String(rec.request || "").trim() ? row("요청사항", rec.request, tag("request")) : ""}
    </dl>`;

    /* 진행 줄 — 누를 수 없다(버튼 아님). 지금 단계는 글자 색 · 면에 더해 aria-current 로 말한다. */
    const steps = isCancel
      ? html`<p class="ov-canceled">취소된 주문입니다</p>`
      : html`<ol class="ov-steps" aria-label="진행 상황">
          ${STEPS.map((s) => (s === rec.status
            ? html`<li class="ov-step is-now" aria-current="step">${s}</li>`
            : html`<li class="ov-step">${s}</li>`))}
        </ol>`;

    /* 취소 상자 — 청구 = 수수료가 붙는 달(취소한 달) · 0원이면 '청구 없음'. 둘째 줄은 배송일의 달 명세서가 취소 전에 발행됐을 때만
       (판정 cancelBillingOf · 그 달의 정산 상태는 util/settlement settlementOf — 화면에 날짜 산술을 두지 않는다). */
    let cancelBox = "";
    if (isCancel) {
      const { deliverYm, cancelYm, canceledAt } = cancelMonthsOf(rec);
      const client = currentClient();
      let ms = null;
      if (client && deliverYm && cancelYm && deliverYm < cancelYm && Number(rec.cancelFee) > 0) {
        try { const s = settlementOf(client, deliverYm, now); ms = { status: s.status, issueAt: s.issueAt }; } catch { ms = null; }
      }
      const bill = cancelBillingOf(rec, ms, now);
      cancelBox = html`<div class="ov-cancel">
        <dl class="ov-dl ov-dl--plain">
          ${row("취소 사유", dash(rec.cancelReason))}
          ${row("취소 수수료", wonStr(rec.cancelFee))}
          ${row("취소 시각", koAt(canceledAt) || "-")}
          <div class="ov-dl__row"><dt>청구</dt><dd><span class="ov-dl__v">${bill.text}</span>${bill.note ? html`<span class="ov-cancel__sub">${bill.note}</span>` : ""}</dd></div>
        </dl>
        <p class="ov-cancel__note">청구되는 것은 취소 수수료뿐입니다. 원래 주문 금액은 청구되지 않습니다.</p>
      </div>`;
    }

    /* 배송완료 — 왼쪽 사진 칸 + '인수자 … · … 배송완료'(배송완료 시각 = 처리 이력의 첫 배송완료 줄). 빈 조각은 뺀다. */
    let main = info;
    const doneAt = isDone ? koAt(deliveredAtOf(rec)) : "";
    if (isDone) {
      const recv = String(rec.receiver || "").trim();
      /* 날짜 · 시각은 한 덩어리(.ov-nw) — 180px 칸에서 '11월 28일' / '17:00 배송완료' 로 갈렸다. */
      const cap = [recv ? html`인수자 ${recv}` : "", doneAt ? html`<span class="ov-nw">${doneAt}</span> 배송완료` : ""].filter(Boolean);
      main = html`<div class="ov-split">
        <div class="ov-photo">
          <button type="button" class="ov-photo__btn" data-action="zoom" aria-label="현장 사진 크게 보기">
            <img src="${deliveryPhoto(rec)}" alt="배송 현장 사진" />
          </button>
          ${cap.length ? html`<p class="ov-photo__cap">${cap.length > 1 ? html`${cap[0]} · ${cap[1]}` : cap[0]}</p>` : ""}
        </div>
        <div class="ov-split__main">${info}</div>
      </div>`;
    }

    const note = ed ? html`<p class="ov-note">${icon("info", { size: 16 })}<span>${ed.text}</span></p>` : "";
    const hist = clientHistoryOf(rec, cts);
    const histBox = hist.length
      ? html`<section class="ov-hist" aria-labelledby="ov-hist-t">
          <h5 class="ov-hist__t" id="ov-hist-t">처리 이력</h5>
          <ul class="ov-hist__list">
            ${hist.map((h) => html`<li class="ov-hist__row"><span class="ov-hist__lbl">${h.label}</span><span class="ov-hist__at">${histTimeText(h.at)}</span></li>`)}
          </ul>
        </section>`
      : "";

    const id = String(rec.id);
    activeModal = openDialog({
      width: 680,
      title: `주문 상세정보 · ${rec.orderNo || "-"}`,
      panelClass: "modal-panel--ordview",
      bodyClass: "ov-body",
      body: html`${steps}${cancelBox}${main}${note}${histBox}`,
      hint: `수정할 내용이 있으면 고객센터(${CS_PHONE})로 알려 주세요.`,
      actions: html`<button type="button" class="hm-btn hm-btn--secondary" data-action="close">닫기</button>`,
      onClose: () => {
        activeModal = null;
        /* 줄을 눌러 연 창 — 돌려줄 초점이 없다(body). 그 줄의 주문번호 버튼으로(잃었을 때만 · 굴리지 않는다). */
        if (!fromRow) return;
        const a = document.activeElement;
        if (a && a !== document.body && a !== root && root.contains(a)) return; /* root(본문 칸)는 줄을 누를 때 잡힌 자리라 '잃은' 것으로 본다 */
        const btn = qsa(root, ".or-no").find((b) => b.dataset.id === id);
        if (btn) btn.focus({ preventScroll: true });
      },
    });
    /* 굴러가는 본문 칸은 Tab 정거장이 된다(1280x720) — 창 제목으로 이름을 단다(새 글을 짓지 않는다). */
    const bodyEl = qs(activeModal.panel, ".dlg-body.ov-body");
    const titleEl = qs(activeModal.panel, ".dlg-hd__t");
    if (bodyEl && titleEl && titleEl.id) { bodyEl.setAttribute("role", "region"); bodyEl.setAttribute("aria-labelledby", titleEl.id); }
    /* 대체 글 · 캡션은 관리자 주문 상세 · 공개 리포트와 같은 글('배송 현장 사진' · '{주문번호} 배송 현장 사진'). */
    on(activeModal.panel, "click", "[data-action='zoom']", () =>
      openLightbox({ src: deliveryPhoto(rec), alt: "배송 현장 사진", caption: `${rec.orderNo} 배송 현장 사진` })
    );
  }

  render();

  /* ── 필터 제자리 갱신 ──
     필터 카드는 다시 그리지 않는다(2026-10-19 7차 — 다시 그리면 Enter·Space 로 누른 버튼이 DOM 에서 떨어져 초점이 body 로 빠졌다).
     고른 표시(클래스 · aria-pressed)와 상태 건수 글자만 바꾸고 건수 줄 · 표만 다시 그린다. */
  function syncFilters() {
    const counts = statusCountsOf(myOrders(), state.period);
    qsa(root, "[data-action='status']").forEach((b) => {
      const active = state.status === b.dataset.v;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
      const c = qs(b, "[data-cnt]");
      const n = String(counts[b.dataset.v] ?? 0);
      if (c && c.textContent !== n) c.textContent = n;
    });
    qsa(root, "[data-action='date']").forEach((b) => {
      const sel = state.period === b.dataset.v;
      b.classList.toggle("is-sel", sel);
      b.setAttribute("aria-pressed", sel ? "true" : "false");
    });
  }
  /* 표 · '총 N건'. 총 건수 칸은 role=status 라 **글이 바뀔 때만** 쓴다(찾기 칸에 한 글자 칠 때마다 같은 글을 되풀이해 읽지 않게). */
  function refreshList() {
    contacts = myContacts();
    const rows = filtered();
    const tbl = qs(root, "[data-slot='table']");
    if (tbl) setHTML(tbl, tableBody(rows));
    const tot = qs(root, "[data-slot='total']");
    const t = `총 ${rows.length}건`;
    if (tot && tot.textContent !== t) setHTML(tot, html`총 <strong>${rows.length}</strong>건`);
  }
  refreshList();

  const searchInput = () => qs(root, "#or-q");
  const offClick = on(root, "click", "[data-action]", (e, t) => {
    const a = t.dataset.action;
    if (a === "status") { state.status = t.dataset.v; syncFilters(); refreshList(); }
    else if (a === "date") { state.period = t.dataset.v; syncFilters(); refreshList(); }
    else if (a === "reset") {
      /* 찾는 조건 지우기 — 찾는 글자 · 상태 전체 · 기간 이번 달. 누른 버튼은 표와 함께 사라지므로 초점은 찾기 칸으로. */
      state.status = "all"; state.period = DEFAULT_PERIOD; state.q = "";
      const inp = searchInput();
      if (inp) inp.value = "";
      syncFilters(); refreshList();
      if (inp) inp.focus();
    } else if (a === "detail") {
      const o = myOrders().find((x) => String(x.id) === t.dataset.id);
      if (o) openDetail(o);
    } else if (a === "photo") {
      const o = myOrders().find((x) => String(x.id) === t.dataset.id);
      if (o) openLightbox({ src: deliveryPhoto(o), alt: "배송 현장 사진", caption: `${o.orderNo} 배송 현장 사진` });
    }
  });
  /* 행 아무 데나 눌러도 상세가 열린다 — 안쪽 버튼(주문번호 · 사진)은 onRowOpen 이 비켜 간다. 키보드 길은 주문번호 버튼이다(줄에 tabindex 를 달지 않는다). */
  const offRow = onRowOpen(root, (id) => {
    const o = myOrders().find((x) => String(x.id) === id);
    if (o) openDetail(o, { fromRow: true });
  });
  /* 필터 버튼 · '찾는 조건 지우기' 는 누른 뒤에도 초점을 지킨다(지우기는 찾기 칸으로) — Enter 를 누른 채 두면 반복 keydown 마다
     다시 눌려 표를 거듭 그렸다. 관리자 주문 목록과 같이 반복 keydown 의 Enter 를 버린다. */
  const offKey = on(root, "keydown", ".bf-card button, [data-action='reset'], .or-no, .orders-photo", (e) => {
    if (e.repeat && e.key === "Enter") e.preventDefault();
  });
  const offInput = on(root, "input", "[data-search]", (e, t) => {
    state.q = t.value;
    refreshList();
  });

  return () => { offClick(); offRow(); offKey(); offInput(); closeModal(); };
}
