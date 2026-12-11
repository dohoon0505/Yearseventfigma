/* ============================================================
   admin-b2c.js — B2C 통합주문관리
   목록(상태 필터·검색·현황 배지) + 읽기 우선 모달(주문 확인이 첫 용도).
   모달 규약:
   - 기존 주문은 읽기 모드로 열림 → [내용 수정]으로 편집 폼 전환.
     수정 취소 시 폼은 저장본으로 되돌리되 레일 값(사진·인수자·메모)은 유지.
   - 우측 처리 레일(현장사진 3:4·인수자·처리 메모)은 모드와 무관하게 항상 활성.
   - 주문접수 처리 = 즉시 반영(b2cSetStatus + 슬롯 재렌더) · 주문취소 = 즉시 반영(작업본 저장 → b2cCancel · 수수료는 주문금액까지).
     저장 = 반영 후 모달 유지(읽기 복귀). 닫기/X/ESC 만 모달을 닫는다.
   - 자동 배송완료: 주문접수 상태 + 사진 + 인수자 → 저장 시 배송완료 · 배송완료 알림 발송 요청(주문자 번호가 맞을 때만 — 시안 O-04).
   - 비울 수 없는 칸(시안 O-04 · data/order-required.js): 주문자 · 주문자 연락처 · 주문상품 · 배송일시 · 배송지 · 받는분 · 리본문구 · 보내는분.
     비면 저장이 잠기고 저장 줄이 칸 이름으로 이유를 말한다 · 칸 자리에는 경고 표지와 '비어 있음 · 필수' · 수정한 칸에는 '수정함' 꼬리표.
   - 신규 등록: 같은 모달, 레일·상태 액션 숨김, 강제 편집 모드, 등록 시 닫힘.
   표기·필터 카드·표 셀·모달 구역/레일/사진·담당자 지정은 거래처 주문관리와
   100% 공유한다 → js/util/order-screen.js (짝 CSS 는 components.css 의 .ord-*).
   여기 남은 것은 전부 B2C 도메인이다 — filtered()·columns·모달 본문·저장 규칙.
   - 지역 규칙(시안 O-11 · 2026-12-03): 등록 2단계 · 상세의 배송지 줄 다음 알림 칸 · 주문금액 오른쪽 글('+ 추가 배송비 …') · 그 아래 한 줄(W8) · 금액 = 정가 +
     추가 배송비(상품 · 배송지를 바꾸면 다시 채움 · 덮은 값 되돌리기) · 주의 알림을 보고 등록 · 저장하면 처리 이력 한 줄과 regionAck.
     막지 않는다(필수 · 푸터 글 그대로). 판정 · 글은 data/region-alert.js, 조각은 util/region-alert-ui.js.
   데이터는 data/b2c-mock.js(세션 유지). 페이지 규약: mount(root, { nav }) → cleanup.
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { makeToast } from "../toast.js";
import { icon } from "../icons.js";
import { pageTitle, tableGrid, openModal, makeDropdown, makeDateTimePicker, rowToneLegend } from "../ui.js";
import { getDateRange, formatDateLabel, orderRowTone, byToneRank } from "../util/date.js";
import { openCancelModal } from "../util/cancel-modal.js";
import { onPhoneInput, phoneOk } from "../util/phone.js";
import { readWonInput, settleWonInput, dtpMarkup, reqMark } from "../util/order-fields.js";
import { immButton, dtNoteSlot, bindImmDeliver } from "../util/imm-deliver.js";
import { openOrderCreate } from "../util/order-create.js";
import { openAutofill } from "../util/order-dialogs.js";
import { bindRadioGroup, linkReason } from "../util/dialog.js";
import { applyOrderText } from "../data/order-text.js";
import { pushHistory } from "../data/order-history.js";
import {
  won, pad2, dash, fmtFull, parseFlexDate, statusBadge, tabDefs,
  tabBtn, filterCard, detailBlock, syncFilterCard, makeDateRange,
  dateCell, addrCell, photoFlag, notiFlag, amtCell, editBtn, onRowOpen,
  makeImageBox, openStaffPicker, openDeleteConfirm, editIndexOf, focusAfterDelete, focusAfterClose, focusAfterSave, focusAfterStep,
  ordHeader, bindOrdMenu, card, renderFields, autosize, railV2, summaryBodyV2, historyBody, histScrollEnd, footerV2,
  setSaveLine, joinReason, syncFieldMarks,
} from "../util/order-screen.js";
import {
  staffOptions, B2C_PAY_STATES, B2C_STATUSES, B2C_PRODUCTS,
  b2cList, b2cUpsert, b2cRemove, b2cSetStatus, b2cCancel,
  b2cSetManager, b2cNewId, b2cNextOrderNo,
} from "../data/b2c-mock.js";
/* 주문경로는 'B2C 유입설정' 의 목록이다(시안 X-4 · 명세 5.6a) — 주문은 번호(channelId)를 갖고 화면은 번호로 지금 이름을 찾는다.
   등록 창 1단계 카드는 '사용' 인 주문경로가 목록 순서대로. */
import { b2cChannelList, b2cChannelById, b2cChannelName } from "../data/b2c-channels.js";
/* 다른 화면이 넘겨주는 '이 주문경로의 주문'(커스텀 제휴기업 화면 ④ 'B2C 주문 보기' — "route:chN") 1회 받기 */
import { takeFocusSection } from "../session.js";
/* 취소 수수료 규칙(B2B·B2C 공통 · import 0 — 쓰기 함수가 같은 함수로 한 번 더 막는다). */
import { cancelFeeError, orderFeeError, notiStateOf } from "../data/order-rules.js";
/* 지역 규칙 알림 · 주문금액 오른쪽 글 · 아래 한 줄(W8) · 다시 채움 · 처리 이력(시안 O-11 · 운영자 답 R3 ② · R4 ①) — 판정 · 글은 data/region-alert.js
   하나(세 주문 창 공용)이고 이 화면은 그 결과를 그리기만 한다. B2C 금액 = 정가 + 추가 배송비(store.autoAmount(null, …) — B2C 에는
   '더하지 않음' 거래처가 없다). 관리자 창은 배송 불가 · 상품 제한에 걸려도 **막지 않고 알린다** — 필수 · 막는 이유 · 푸터 글에 넣지 않는다. */
import { store } from "../store.js";
import { regionAlertOf, regionAlertText, regionSaveOf, amountNoteOf, surchargeChanged, regionRefillOf, detailNoteShown } from "../data/region-alert.js";
import { regionAlertSlot, syncRegionAlert, amountSideSlot, amountNoteSlot, syncAmountNote } from "../util/region-alert-ui.js";
/* 비울 수 없는 칸(시안 O-02 · O-04 · 명세 4.3 · 6.4) — 등록 창 2단계와 상세 창이 같은 판정 · 같은 이유 글을 쓴다. 배송완료 알림 글도 여기. */
import {
  requiredGapsOf, requiredLineOf, requiredKeysOf, ORDERER_PHONE_WHY, PHONE_SHAPE_TEXT, PHONE_SHAPE_HELP,
  b2cNotifyOk, b2cNotifyLine, DELIVERED_LINE, deliveredToast,
} from "../data/order-required.js";

/* 표기·상태배지·필터 마크업은 거래처 주문관리와 100% 공유 — util/order-screen.js */
const TABS = tabDefs(B2C_STATUSES);
const DATE_BASIS = [{ v: "received", label: "접수일" }, { v: "deliver", label: "배송일" }];

/* 등록 작업본 — **주문번호·id 를 여기서 만들지 않는다.** 모달을 열 때 채번하면
   등록하지 않고 닫아도 번호가 영구히 소모된다(예전 동작). 담당자도 비워 둔다 —
   미지정으로 시작해야 '주문 담당자' 선택이 의미를 갖는다. */
function draftOrder() {
  const now = new Date();
  const receivedAt = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  return {
    id: "", orderNo: "", receivedAt,
    manager: "", channelId: "", payStatus: "", // channelId = 주문경로 번호(B2C 유입설정 목록의 id)
    ordererName: "", ordererPhone: "", ribbonPhrase: "", ribbonSender: "",
    image: "", product: "", amount: 0,
    deliverAt: "", request: "", recipientName: "", recipientPhone: "",
    address: "", receiver: "", memo: "", status: "접수대기", notified: false,
    cancelFee: 0, cancelReason: "",
  };
}

export function mount(root, { nav }) {
  const state = {
    tab: "all",
    photo: [], noti: [], // 켜진 토글만 담김 — 빈 배열 = 전체 (디자인 시안 의미론)
    detailOpen: true,    // 상세 필터(사진·알림·검색 4종) 펼침 상태
    dateBasis: "received", dateQuick: "전체", dateStart: "", dateEnd: "",
    qOrderer: "", qRecipient: "", qChannel: "", qOrderNo: "", qAddress: "",
    /* 주문경로 **정확히** 하나로 거르기 — 다른 화면이 '이 주문경로의 주문' 을 넘겨줄 때만 켠다(아래 takeFocus).
       글자 검색(qChannel)은 같은 글자를 포함하는 다른 주문경로까지 걸려서 따로 둔다. 사람이 주문경로 검색칸을 고치면 풀린다
       (거래처 주문관리 state.clientId 와 같은 약속). */
    channelId: "",
  };
  const DP_MIN = new Date(2000, 0, 1);
  const DP_MAX = new Date(new Date().getFullYear() + 2, 11, 31);
  let activeModal = null;
  let editing = null;      // 편집 작업본 (입력은 전부 여기로 write-through)
  let editIdx = -1;        // 상세 창의 주문 줄이 마지막으로 목록에 있던 순번(창을 닫은 뒤 초점 — order-screen focusAfterClose)
  let alive = true;        // 화면을 떠나며 창을 닫을 때는 목록으로 초점을 옮기지 않는다(cleanup)
  const dds = [];          // makeDropdown 인스턴스 (renderModal 마다 destroy→재생성)
  const toast = makeToast();

  const findOrder = (id) => b2cList().find((o) => o.id === id);

  function closeModal() {
    const m = activeModal;
    activeModal = null; editing = null;
    if (m) m.close();
  }

  /* ── 목록 ─────────────────────────────────────────────── */
  function filtered() {
    const startD = state.dateStart ? new Date(state.dateStart + "T00:00:00") : null;
    const endD = state.dateEnd ? new Date(state.dateEnd + "T23:59:59") : null;
    const has = (v) => v != null && String(v).trim() !== "";
    const match = (field, q) => !has(q) || (field || "").includes(q.trim());
    return b2cList().filter((o) => {
      if (state.tab !== "all" && o.status !== state.tab) return false;
      /* 토글 칩: 켜진 항목이 있으면 그 항목들만 통과(빈 배열 = 전체) */
      const hasImg = !!o.image;
      if (state.photo.length && !state.photo.includes(hasImg ? "has" : "no")) return false;
      if (state.noti.length && !state.noti.includes(notiStateOf(o))) return false; // 해당 없음(배송완료 아님 · 취소)은 칩이 없어 빠진다(시안 O-5)
      if (startD || endD) {
        const d = parseFlexDate(state.dateBasis === "deliver" ? o.deliverAt : o.receivedAt);
        if (!d) return false;
        if (startD && d < startD) return false;
        if (endD && d > endD) return false;
      }
      if (!match(o.ordererName, state.qOrderer)) return false;
      if (!match(o.recipientName, state.qRecipient)) return false;
      if (state.channelId && o.channelId !== state.channelId) return false;
      if (!match(b2cChannelName(o.channelId), state.qChannel)) return false; // 주문경로 글자 검색은 지금 이름으로
      if (!match(o.orderNo, state.qOrderNo)) return false;
      if (!match(o.address, state.qAddress)) return false;
      return true;
    })
      /* 색 순서로 무조건 정렬 — 노랑(접수대기) → 핑크(당일·지연) → 파랑(예약)
         → 흰색(배송완료) → 회색(취소). 안정 정렬이라 색 안에서는 기존 순서 유지. */
      .sort(byToneRank((o) => o.deliverAt));
  }
  /* 상태 = 언더라인 탭 (활성: 오렌지 밑줄 + 카운트 강조) */
  const tabCount = (v) => {
    const all = b2cList();
    return v === "all" ? all.length : all.filter((o) => o.status === v).length;
  };
  function tabsBody() {
    return TABS.map((t) => tabBtn({ v: t.v, label: t.label, count: tabCount(t.v), active: state.tab === t.v }));
  }
  function summaryBody() {
    return html`<span>조회 <strong>${filtered().length}</strong>건</span>${rowToneLegend()}`;
  }

  /* ══ 필터 블록 — claude_design '필터 영역 리디자인' 시안 ══
     ① 상태 언더라인 탭(+카운트·플로우 텍스트) ② 기간 세그먼트 트랙 +
     datepicker + 배송지 인라인 검색 + 상세 필터 토글(활성 배지)
     ③ 접이식 상세(사진·알림 토글 칩 + 검색 4종 그리드) */
  const srch = (key, label, ph) => ({ key, label, ph, value: state[key] });
  const searches = () => [
    srch("qOrderer", "주문자", "주문자 성함"),
    srch("qRecipient", "받는분", "받는분 성함"),
    srch("qChannel", "주문경로", "예) 네이버 스토어"),
    srch("qOrderNo", "주문번호", "예) B2C-2607-0006"),
  ];
  function filterBody() {
    return filterCard({
      tabs: tabsBody(),
      basis: DATE_BASIS, basisActive: state.dateBasis,
      quickActive: state.dateQuick,
      addr: srch("qAddress", "배송지", "배송지 주소로 검색"),
      detailOpen: state.detailOpen, photo: state.photo, noti: state.noti,
      searches: searches(),
    });
  }
  /* 필터 카드는 처음 한 번만 그리고 그 뒤로는 제자리에서 고친다(order-screen syncFilterCard — 누른 버튼에 초점이 남는다). */
  const syncFilters = () => syncFilterCard(qs(root, "[data-slot='filters']"), {
    tab: state.tab, tabCount,
    basisActive: state.dateBasis, quickActive: state.dateQuick,
    detailOpen: state.detailOpen, photo: state.photo, noti: state.noti,
    detail: () => detailBlock({ photo: state.photo, noti: state.noti, searches: searches() }),
  });
  /* 컬럼: 주문경로 | 주문접수/배송일시 | 배송지/보내는분(2줄 — order-screen addrCell) | 받는분 | 상품 | 금액 | 메모 | 현황(배지) | 사진 | 알림 (+관리) */
  const columns = [
    { label: "주문경로", width: "108px", align: "center", render: (r) => html`<div class="ellipsis ord-dim">${b2cChannelName(r.channelId)}</div>` },
    { label: "주문접수 / 배송일시", width: "168px", render: (r) => dateCell(r.receivedAt, r.deliverAt, "접수") },
    { label: "배송지", width: "1.3fr", render: (r) => addrCell(r.address, r.ribbonSender, r.ribbonPhrase) }, // 머리글은 그대로 — 늘리면 1280 에서 꺾인다(admin-orders 같은 줄)
    { label: "받는분", width: "88px", align: "center", render: (r) => html`<div class="ellipsis">${r.recipientName || "-"}</div>` },
    { label: "상품", width: "122px", render: (r) => html`<div class="ellipsis">${r.product || "-"}</div>` },
    { label: "금액", width: "96px", align: "right", render: (r) => amtCell(r.amount) },
    { label: "메모", width: "1fr", render: (r) => html`<div class="ellipsis ord-dim" title="${r.memo}">${r.memo || "-"}</div>` },
    { label: "현황", width: "92px", align: "center", render: (r) => statusBadge(r.status) },
    { label: "사진", width: "52px", align: "center", render: (r) => photoFlag(r.image) },
    { label: "알림", width: "52px", align: "center", render: (r) => notiFlag(r) },
    { label: "관리", width: "56px", align: "center", render: (r) => editBtn(r.id, { noti: true }) },
  ];
  function tableBody() {
    const rows = filtered();
    if (rows.length === 0) return html`<div class="admin-empty">조건에 맞는 B2C 주문이 없습니다.</div>`;
    /* 행 배경 = 상태 + 배송일(→ util/date.js). 현황 배지 한 칸만 보고
       '오늘 나갈 건'을 찾던 걸 표 전체가 덩어리로 알려 준다. */
    return tableGrid({ columns, rows, rowKey: (r) => r.id, rowClass: (r) => orderRowTone(r.status, r.deliverAt), compact: true });
  }

  function render() {
    setHTML(root, html`
      <div class="page-admin page-ordscr">
        <div class="admin-inner">
          ${pageTitle({
            imgSrc: "./assets/nav-realtime.png",
            title: "B2C 주문관리", // 메뉴 이름과 같은 글자(2026-12-01 — 예전 'B2C 통합주문관리' · 주석의 '통합주문관리' 는 이 화면이다)
            action: html`<button class="btn btn-secondary" data-action="new">${icon("plus", { size: 14 })} 신규 주문 등록</button>`,
          })}
          <div class="bf-card" data-slot="filters">${filterBody()}</div>
          <p class="admin-summary" data-slot="summary">${summaryBody()}</p>
          <div data-slot="table">${tableBody()}</div>
        </div>
      </div>
    `);
  }
  const refreshList = () => {
    /* 상세 창이 열린 채 다시 그리면(저장·스테퍼·취소·담당자 지정) 그 주문 줄의 지금 순번을 먼저 잰다 — 이번에 필터에서 빠지면
       창을 닫을 때 이 자리 줄로 초점을 옮긴다(focusAfterClose). */
    if (activeModal && editing) { const i = editIndexOf(root, editing.id); if (i >= 0) editIdx = i; }
    syncFilters(); // 탭 건수 — 탭은 다시 그리지 않는다
    const sum = qs(root, "[data-slot='summary']");
    const tbl = qs(root, "[data-slot='table']");
    if (sum) setHTML(sum, summaryBody());
    if (tbl) setHTML(tbl, tableBody());
  };
  const refreshTableOnly = () => {
    const sum = qs(root, "[data-slot='summary']");
    const tbl = qs(root, "[data-slot='table']");
    if (sum) setHTML(sum, summaryBody());
    if (tbl) setHTML(tbl, tableBody());
  };
  /* 기간 datepicker(시작·종료) — 처음 그린 뒤 한 번 붙이고 cleanup 에서 destroy(필터 카드는 다시 그리지 않는다 — order-screen makeDateRange) */
  const dateRange = makeDateRange(root, {
    get: (key) => state[key],
    set: (key, v) => {
      /* 직접 날짜 선택 → 커스텀 범위(퀵버튼 해제). 자기 자신(datepicker) 재생성 없이 표만 갱신. */
      state[key] = v;
      state.dateQuick = "custom";
      syncFilters(); // 기간 빠른 선택 해제(is-sel · aria-pressed)
      refreshTableOnly();
    },
    min: DP_MIN, max: DP_MAX,
  });
  /* 필터 조작 시 — 필터 카드는 제자리에서 고치고(syncFilters) 요약 + 표만 다시 그린다. 예전엔 필터 카드를 통째로 다시 그려
     Enter·Space 로 누른 탭·세그먼트·칩·'상세 필터' 가 DOM 에서 떨어져 초점이 body 로 빠졌다(2026-10-19 실측 — 거래처 주문관리와 같다).
     기간 피커도 그대로 두고 트리거 글자만 맞춘다(dateRange.sync). 검색 입력은 예전부터 이 경로를 지나지 않는다(포커스 보존). */
  const refreshFilters = () => {
    syncFilters();
    dateRange.sync();
    refreshTableOnly();
  };

  /* ══ 모달 v2 — 모드 없는 상시 편집 (시안 '주문관리 모달 리모델링') ══
     본문(.ord-grid)은 열 때 **한 번만** 그린다. 입력 중 재렌더는 포커스와
     커서를 날리므로, 이후 갱신은 헤더·요약·이력·푸터 슬롯만 건드린다. */
  const imgBox = makeImageBox({ get: () => editing, toast });
  let baseline = null;   // 저장 시점 스냅샷 — dirty 판정 기준
  let savedAt = "";
  let menuOpen = false;

  /* 주문정보 — 4번째 칸이 주문금액(확정). 상품을 고르면 금액이 따라온다. */
  const ORDER_FIELDS = [
    { k: "ordererName", label: "주문자", type: "text", ph: "예) 홍길동", req: true },
    { k: "ordererPhone", label: "연락처", type: "tel", ph: "010-0000-0000", req: true },
    { k: "product", label: "주문상품", type: "select", req: true },
    { k: "amount", label: "주문금액", type: "won" },
  ];
  /* 발주정보 — 두 화면이 글자까지 같다 */
  const DELIVER_FIELDS = [
    { k: "deliverAt", label: "배송일시", type: "datetime", full: true, req: true },
    { k: "address", label: "배송지", type: "textarea", full: true, ph: "배송지 주소를 입력하세요", req: true },
    { k: "recipientName", label: "받는분", type: "text", ph: "예) 故 김○○", req: true },
    { k: "recipientPhone", label: "연락처", type: "tel", ph: "010-0000-0000" },
    { k: "ribbonPhrase", label: "리본문구", type: "text", full: true, ph: "예) 삼가 고인의 명복을 빕니다", req: true },
    { k: "ribbonSender", label: "보내는분", type: "text", full: true, ph: "예) 홍길동 · ○○회사 임직원 일동", req: true },
    { k: "request", label: "요청사항", type: "textarea", full: true, ph: "고객이 남긴 요청사항" },
  ];
  const DIRTY_KEYS = [...ORDER_FIELDS, ...DELIVER_FIELDS].map((d) => d.k).concat(["receiver", "memo", "image"]);
  /* 비울 수 없는 칸의 키 — 판정 · 이유 글은 data/order-required.js(등록 창 2단계와 같은 판정). 서술자의 `req` 는 별표와 경고 표지 자리다. */
  const REQ_KEYS = requiredKeysOf("B2C");

  /* ── 지역 규칙 알림 · 주문금액 오른쪽 글 · 아래 한 줄(시안 O-11 · 2026-12-11 운영자 결정 W8 — 등록 2단계 · 상세 공용 조각) ──
     알림 칸은 **배송지 줄 바로 다음 형제**다 — 공유 renderFields(B2B 상세도 쓴다)를 고치지 않고 서술자를 배송지 앞뒤로 나눠 그리고
     사이에 칸을 끼운다(배송일시 · 배송지는 둘 다 단독 줄이라 나눠 그려도 받는분|연락처 짝은 그대로다).
     주문금액 오른쪽 글은 추가 배송비가 더해질 때만 '+ 추가 배송비 N원(지역)'(상세는 서술자 `after` 로 칸 바로 뒤 · 등록 창은 직접 그린다),
     아래 한 줄은 주문정보 카드의 **마지막**(주문금액 줄 다음 · 라벨 없음)이다 — 비면 높이 0 이고 바로 위 줄의 아래 선도 걷혀
     (components.css 'O-11') 규칙에 걸리지 않는 주문은 예전과 한 픽셀도 다르지 않다. 칸은 모두 live 칸이라 늘 두고 안쪽만 바꾼다
     (글이 바뀔 때만 — syncRegionAlert 의 data-k · syncAmountNote). 예전 '단가 기준' 줄은 걷었다. */
  const surOf = (addr) => store.surchargeOf(null, addr);              // B2C 는 거래처가 없다 → 규칙 그대로(더하지 않음 갈래 없음)
  const unitOf = (product) => (product ? store.appliedPrice(null, product) : 0); // 정가(b2c-mock productPrice 와 같은 수)
  const autoOf = (product, addr) => store.autoAmount(null, product, addr);        // 정가 + 추가 배송비 · 상품이 없으면 0
  const ADDR_AT = DELIVER_FIELDS.findIndex((d) => d.k === "address") + 1;
  const MARKS = { marks: true }; // 상세 창 — 칸마다 [경고 표지][칸][꼬리표] 감싸개(order-fields fieldWrap · 시안 O-04)
  const deliverBody = (o, slotId, view) =>
    html`${renderFields(DELIVER_FIELDS.slice(0, ADDR_AT), o, MARKS)}${regionAlertSlot(slotId, view, "row")}${renderFields(DELIVER_FIELDS.slice(ADDR_AT), o, MARKS)}`;
  /* (등록 2단계의 발주정보는 2026-12-04 시안 O-02 부터 등록 창이 직접 그린다 — 아래 step2Body. 상세 창은 deliverBody 그대로: 즉시배송 버튼 없음 · N28 ⓖ.) */
  /** 처리 이력 시각 — "YYYY-MM-DD HH:mm"(order-history 와 같은 꼴). 한 쓰기에서 남기는 줄들이 같은 분을 갖게 한 번 재서 넘긴다. */
  const nowStamp = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };
  /* 반복 keydown 의 Enter 를 버린다 — '되돌리기' 는 누르면 사라지고 초점이 금액 칸으로 간다(꾹 누른 한 번이 다른 것을 누르지 않게). */
  const dropRepeatEnter = (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); };

  /* 상세 창 — 다시 채운 금액 { from, to, cause }(되돌리기 · 금액 칸을 손대면 걷는다) · 이 창에서 금액 칸을 손댔는가. */
  let dOver = null;
  let dTouched = false;
  const dStored = () => (editing && findOrder(editing.id)) || baseline;
  const dAlert = () => regionAlertOf({ address: editing.address, product: editing.product, status: editing.status });
  const dAlertView = () => regionAlertText({ alert: dAlert(), mode: "detail", stored: dStored(), next: editing, b2c: true });
  /** 상세 주문금액 오른쪽 글 · 아래 한 줄(amountNoteOf). '자동 금액과 다름' 은 예전 '단가 기준' 줄이 서던 조건(지역 규칙에 걸린 주소 ·
   *  이 창에서 다시 채움 — detailNoteShown)일 때만. */
  function dNoteOf() {
    const alert = dAlert();
    const sur = surOf(editing.address);
    return amountNoteOf({
      mode: "detail", product: editing.product, unit: unitOf(editing.product), sur,
      amount: Number(editing.amount) || 0, over: dOver, touched: dTouched, shown: detailNoteShown({ alert, sur, over: dOver }),
    });
  }
  /** 주문정보 서술자 — 주문금액 칸 바로 뒤에 오른쪽 글 칸(order-fields renderFields 의 `after`). */
  const orderFieldsD = () => ORDER_FIELDS.map((d) => (d.k === "amount" ? { ...d, after: amountSideSlot("b2c-amtside", dNoteOf()) } : d));

  /* 배송완료로 넘어가려면 사진과 인수자가 있어야 한다(기존 자동전환 규칙과 같은 판정) */
  const canComplete = () => !!editing?.image && !!String(editing?.receiver || "").trim();
  const dirtyCount = () =>
    baseline ? DIRTY_KEYS.filter((k) => String(editing[k] ?? "") !== String(baseline[k] ?? "")).length : 0;

  const metaLine = () =>
    `${b2cChannelName(editing.channelId) || "경로 미상"} · 접수 ${fmtFull(editing.receivedAt)} · ${fmtFull(editing.deliverAt)} 배송 예정`;

  const summaryRows = () => [
    { k: "상품", v: dash(editing.product) },
    { k: "주문경로", v: dash(b2cChannelName(editing.channelId)) },
    { k: "담당자", v: editing.manager || "미지정", empty: !editing.manager, action: "pick-manager" },
  ];

  function modalBody() {
    return html`
      <div class="hm__head ord-hd" data-slot="hd">
        ${ordHeader({ order: editing, meta: metaLine(), statuses: B2C_STATUSES, canComplete: canComplete(), menuOpen })}
      </div>
      <div class="ord-grid">
        ${railV2({ order: editing, imgInner: imgBox.inner() })}
        ${/* 시안 S-06(2026-10-16) 셸 — 푸터가 원장(.ord-main) 아래에만 있고 다크 레일은 바닥까지 내려간다.
             B2B 상세와 같은 셸이다(필드 서술자만 다르다). */ ""}
        <div class="ord-main">
          <div class="ord-pane">
            <div class="ord-cols">
              <div class="ord-colL">
                ${card({ title: "주문정보", cap: "고객 접수 내용", body: html`${renderFields(orderFieldsD(), editing, MARKS)}${amountNoteSlot("b2c-amtnote", dNoteOf(), "amt-restore")}` })}
                ${card({ title: "발주정보", cap: "화원 전달 내용", body: deliverBody(editing, "b2c-ralert", dAlertView()) })}
              </div>
              <div class="ord-colR">
                <section class="ord-card" data-slot="sum">${summaryBodyV2({ order: editing, rows: summaryRows() })}</section>
                ${card({
                  title: "처리 이력", cap: `${(editing.history || []).length}건`, cls: "ord-histcard",
                  body: historyBody(editing), slot: "hist",
                })}
              </div>
            </div>
          </div>
          <div class="hm__foot ord-ft" data-slot="ft">${footerV2({ dirty: dirtyCount(), savedAt })}</div>
        </div>
      </div>`;
  }

  /* ── 부분 갱신 — 본문(입력)은 절대 다시 그리지 않는다 ────── */
  const panelOf = () => activeModal && activeModal.panel;
  function renderHd() {
    const p = panelOf(); if (!p) return;
    setHTML(qs(p, "[data-slot='hd']"),
      ordHeader({ order: editing, meta: metaLine(), statuses: B2C_STATUSES, canComplete: canComplete(), menuOpen }));
  }
  function renderSum() {
    const p = panelOf(); if (!p) return;
    const el = qs(p, "[data-slot='sum']");
    if (el) setHTML(el, summaryBodyV2({ order: editing, rows: summaryRows() }));
  }
  function renderHist() {
    const p = panelOf(); if (!p) return;
    const el = qs(p, "[data-slot='hist']");
    if (el) {
      setHTML(el, historyBody(editing));
      /* 카드 헤더의 'N건' 은 슬롯 밖이라 따로 고친다 */
      const cap = el.parentElement?.querySelector(".ord-card__cap");
      if (cap) cap.textContent = `${(editing.history || []).length}건`;
      histScrollEnd(el);
    }
  }
  /* 지금 작업본을 저장하면 들어갈 레코드(이력 제외 — 판정용 · saveOrder 와 같은 금액 정규화). */
  const mergedNow = () => { const { history: _h, ...rec } = editing; return { ...rec, amount: Number(editing.amount) || 0 }; };
  /* 입력마다 호출된다 — textContent 만 바꾼다(재렌더 금지).
     취소한 주문의 금액을 수수료보다 작게 고치면 저장을 막고 이 자리가 이유를 말한다(명세 5.3 불변식 `cancel_fee ≤ amount` — 취소한
     뒤에도 · data/order-rules `orderFeeError`). 칸은 그대로 둔다(B2B 상세의 저장 줄과 같은 말 · 같은 판정). */
  /* 빈 필수 칸(시안 O-04)이 가장 먼저다 — '저장 잠김' 알약 + 굵은 '필수 N건: …' + (주문자 연락처면 왜 필요한지) 뒤에 수수료 막힘을 잇는다
     (둘 다 입력한 값이 틀린 것이고 시안은 빈 칸을 먼저로 그렸다). '수정한 항목 N개' 는 오른쪽 칩이 말한다(order-screen setSaveLine).
     저장 버튼 잠금과 이 글은 같은 판정에서 나온다. */
  const editedKeys = () => (baseline ? DIRTY_KEYS.filter((k) => String(editing[k] ?? "") !== String(baseline[k] ?? "")) : []);
  function syncDirty() {
    const p = panelOf(); if (!p) return;
    const n = dirtyCount();
    const feeLow = n ? orderFeeError(mergedNow(), findOrder(editing.id)) : null;
    const gaps = requiredGapsOf(editing, "B2C");
    const req = n && gaps.length ? requiredLineOf(gaps) : null;
    setSaveLine(p, {
      text: feeLow ? feeLow.message : n ? "" : savedAt ? `저장됨 · ${savedAt}` : "변경 없음",
      cls: feeLow ? "is-block" : !n && savedAt ? "is-saved" : "",
      lock: req ? { head: req.head, tail: joinReason(req.tail, feeLow ? feeLow.message : "") } : null,
      count: n,
    });
    const btn = qs(p, "[data-action='save']");
    if (btn) { btn.disabled = !n || !!feeLow || !!req; btn.textContent = n ? "변경사항 저장" : "저장"; }
    /* 칸 표시 — 빈 필수 칸의 경고 표지 · '비어 있음 · 필수' · 저장 줄을 그 칸의 설명으로 잇기 · 수정한 칸의 '수정함'(다시 그리지 않는다). */
    syncFieldMarks(p, { gaps, edited: editedKeys(), reqKeys: REQ_KEYS, reasonEl: qs(p, "[data-slot='dirty']"), blocked: !!req });
    linkAmtWhy(!!feeLow);
    syncRegion();
  }
  /* 지역 규칙 알림 칸 · 주문금액 오른쪽 글 · 아래 한 줄을 제자리에서 고친다 — 글이 바뀔 때만 쓴다(카드는 다시 그리지 않는다 · 배송지 칸의 커서 · 한글 조합 보호).
     syncDirty 끝(입력마다 · 저장 · 취소 뒤)과 스테퍼 뒤(배송완료면 회색 '기록')에서 부른다. */
  function syncRegion() {
    const p = panelOf(); if (!p || !editing) return;
    syncRegionAlert(qs(p, "#b2c-ralert"), dAlertView());
    syncAmountNote(qs(p, "#b2c-amtside"), qs(p, "#b2c-amtnote"), dNoteOf(), "amt-restore");
  }
  /** 상세: 상품 · 배송지가 바뀌어 금액을 다시 채운다(정가 + 추가 배송비 — 등록 창과 같은 자동 금액). 취소 주문은 채우지 않는다
   *  (취소한 주문의 금액은 정산 · 수수료 판정에만 남는다). 금액이 실제로 달라질 때만 칸을 고치고, 덮인 값은 dOver(처음 덮이기 전 값을 이어 간다). */
  function dRefill(cause) {
    if (!editing || editing.status === "취소" || !editing.product) return;
    const to = autoOf(editing.product, editing.address);
    if (!(to > 0)) return;
    const cur = Number(editing.amount) || 0;
    const r = regionRefillOf({ mode: "detail", cur, to, over: dOver, cause });
    dOver = r.over;
    if (cur !== r.amount) {
      editing.amount = r.amount;
      const p = panelOf();
      const amt = p && qs(p, "[data-f='amount']");
      if (amt) settleWonInput(amt, r.amount); // DOM 직접 — 재렌더하면 커서가 날아간다
    }
  }
  /** 배송지를 바꿨다 — 다시 채울지는 직전 글자가 아니라 **저장된 주소**의 규칙 배송비와 견준다(B2B 상세 dAddressRefill 과 같은 규칙).
   *  한 글자씩 고치면 중간 글자가 규칙 밖이 되어, 직전 글자와만 견주면 저장된 주소로 돌아와도 저장된 금액이 덮였다.
   *  저장본과 같은 범위로 돌아오면: 상품도 그대로면 덮이기 전 금액으로 되돌리고 표시를 걷는다 · 상품을 바꿨으면 그 자동 금액으로. */
  function dAddressRefill(prevSur, nextSur) {
    if (!surchargeChanged(prevSur, nextSur, "detail")) return false;
    const st = findOrder(editing.id);
    if (!st || surchargeChanged(surOf(st.address), nextSur, "detail")) { dRefill("배송지"); return true; }
    if (editing.status === "취소" || !dOver) return false;
    if (editing.product !== st.product) { dRefill("배송지"); return true; }
    editing.amount = Number(dOver.from) || 0;
    dOver = null;
    const p = panelOf();
    const amt = p && qs(p, "[data-f='amount']");
    if (amt) settleWonInput(amt, editing.amount);
    return true;
  }
  /* 금액 < 수수료로 막혔으면 그 이유(저장 줄)를 금액 칸에 잇는다 — B2B 상세와 같은 수법(util/dialog.js linkReason · 저장 줄은 live 가
     아니다). focusout 이 칸을 다시 쓰며 aria-invalid 를 끄므로(settleWonInput) 거기서도 다시 잇는다. */
  function linkAmtWhy(low = !!(editing && dirtyCount() && orderFeeError(mergedNow(), findOrder(editing.id)))) {
    const p = panelOf(); if (!p) return;
    linkReason(qs(p, "input[data-f='amount']"), qs(p, "[data-slot='dirty']"), low);
  }


  /* ══ 주문서 등록 모달 (B2C) ═══════════════════════════════
     ⚠️ 상세 모달과 **다른 모달**이다 — 셸도(util/order-create.js) 핸들도 따로다.
     `activeModal`/`editing` 을 건드리지 않는다. 같은 변수를 쓰면 하나를 열 때
     다른 하나가 닫힌다(`openEditor` 첫 줄이 `closeModal()` 이다).

     시안: 1단계가 주문의 성격을 정한다(유입 경로·결제 상태), 2단계가 주문 내용.
     ─────────────────────────────────────────────────────── */
  let createModal = null;   // ← 상세 모달의 activeModal 과 **별개 핸들**
  let cDraft = null;
  /* 등록 창 — 직원이 입력한 금액을 상품 · 배송지 변경이 덮었을 때 { from, to, cause }(B2B 등록 창과 같은 규칙 · data/region-alert regionRefillOf).
     주문금액 아래 한 줄이 그 사실과 '직접 입력한 X원으로 되돌리기' 를 보인다. 금액 칸을 손대면 걷는다. */
  let cOver = null;
  /* 배송일시 칸의 즉시배송 버튼(시안 O-3) — 버튼으로 채운 사실(창이 열린 동안만 · 저장하지 않는다)과 지금 바인더. B2B 등록 창과 같다. */
  let cImmKeep = { filled: null };
  let cImm = null;
  /* 주문자 연락처의 번호 꼴이 틀렸다고 **알린 상태**(시안 O-02) — 칸을 떠났거나 자동작성이 채운 뒤부터 켜고, 맞는 번호가 되거나 비우면 끈다
     (입력하는 동안 한 글자마다 빨갛게 하지 않는다 · 포털 4단계 추가 수신자와 같은 때). 필수 판정 자체는 늘 phoneOk 다(등록은 잠긴다). */
  let cPhoneBad = false;
  /* 등록 창이 열린 동안의 문서 누름 리스너를 떼는 함수(주문자 연락처 오류 줄을 누름이 끝난 뒤에 세운다 — bindCreateDelegates). */
  let cOffPress = null;
  const cDds = [];
  const cDestroy = () => { cDds.forEach((d) => d.destroy()); cDds.length = 0; };

  /* 주문경로 — 번호로 지금 이름 · 설명을 찾는다(B2C 유입설정 목록 · data/b2c-channels.js). */
  const chanName = () => b2cChannelName(cDraft.channelId);
  /* 사용 중인 주문경로가 하나도 없으면 등록을 막는다(시안 X-4 alloff · 브리프 2절) — 셸의 기존 막힘 자리(block · 푸터 빨강)에서 말한다.
     새 모양은 없다(카드 칸이 비어 보일 뿐 — 등록 창 쪽 모양은 요청서 O-2 몫). */
  const NO_ROUTE_HEAD = "사용 중인 주문경로가 없습니다.";
  const NO_ROUTE_TEXT = "B2C 유입설정에서 주문경로를 ‘사용’으로 변경해 주세요.";
  const NO_ROUTE_BLOCK = `${NO_ROUTE_HEAD} ${NO_ROUTE_TEXT}`;
  /* 2단계 '주문자 · 결제' 카드 캡션 — 그 카드의 `ordnew-paycard` 는 칠하는 규칙이 없는 고리다(글자만 고칠 자리를 찾는다). */
  const payCap = () => [chanName(), cDraft.payStatus].filter(Boolean).join(" · ") || "경로 미선택";

  /* ── 등록 2단계의 지역 규칙 알림 · 주문금액 오른쪽 글 · 아래 한 줄(시안 O-11 · W8) ── 등록 창은 한 번에 하나라 id 가 겹치지 않는다(openCreate 가드). */
  const cAlertView = () => regionAlertText({ alert: regionAlertOf({ address: cDraft.address, product: cDraft.product }), mode: "create" });
  const cNoteOf = () => amountNoteOf({
    mode: "create", product: cDraft.product, unit: unitOf(cDraft.product), sur: surOf(cDraft.address),
    amount: Number(cDraft.amount) || 0, over: cOver,
  });
  /** 알림 칸 · 주문금액 오른쪽 글 · 아래 한 줄을 제자리에서 고친다(스텝을 다시 그리지 않는다). */
  function cSyncRegion() {
    const p = createModal && createModal.panel;
    if (!p || !cDraft) return;
    syncRegionAlert(qs(p, "#cb2c-ralert"), cAlertView());
    syncAmountNote(qs(p, "#cb2c-amtside"), qs(p, "#cb2c-amtnote"), cNoteOf(), "camt-restore");
  }
  /** 상품 · 배송지가 바뀌어 금액을 다시 채운다 — `prev` = 바꾸기 전 { product, address }(cDraft 는 이미 새 값). 직원이 고쳐 둔 금액을 덮으면 cOver
   *  (B2B 등록 창 cRefill 과 같은 판정 — regionRefillOf 'create'). 칸 글자도 고친다. */
  function cRefill(prev, cause) {
    const to = autoOf(cDraft.product, cDraft.address);
    const prevAuto = prev.product ? autoOf(prev.product, prev.address) : 0;
    const r = regionRefillOf({ mode: "create", cur: Number(cDraft.amount) || 0, to, prevAuto, over: cOver, cause, hadProduct: !!prev.product });
    cDraft.amount = r.amount; cOver = r.over;
    const p = createModal && createModal.panel;
    const amt = p && qs(p, "input[data-f='amount']");
    if (amt) settleWonInput(amt, r.amount); // DOM 직접 — 재렌더하면 커서가 날아간다
  }

  function openCreate() {
    if (createModal) return;   /* 두 번 눌러 등록 모달이 겹쳐 열리지 않게 */
    cDraft = draftOrder();
    cOver = null;
    cImmKeep = { filled: null }; cImm = null;
    cPhoneBad = false;

    /* 주문 담당자 — 내부 직원은 5명뿐이다. 작은 '선택' 버튼으로 다이얼로그를 열 이유가
       없어 칩으로 펼친다(B2B 등록 모달과 같은 마크업 · `.ordnew-mgr`).
       ⚠️ 목록에서 사라진 담당자는 맨 앞에 남긴다 — 조용한 재배정이 가장 나쁜 결과다. */
    const mgrBody = () => {
      const list = staffOptions();
      const cur = cDraft.manager || "";
      const rows = cur && !list.some((s2) => s2.name === cur)
        ? [{ name: cur, dept: "목록에 없음" }, ...list] : list;
      const chip = (v, label, dept) => html`
        <button type="button" class="ordnew-mgr__chip ${cur === v ? "is-sel" : ""}"
          role="radio" aria-checked="${cur === v ? "true" : "false"}" data-cmgr="${v}">
          <b>${label}</b>${dept ? html`<span>${dept}</span>` : ""}
        </button>`;
      return html`
        <div class="ordnew-mgr" role="radiogroup" aria-label="주문 담당자 · 우리 직원">
          ${chip("", "지정하지 않음", "")}
          ${rows.map((s2) => chip(s2.name, s2.name, s2.dept))}
        </div>`;
    };

    /* ── step1: 주문경로 · 결제 · 접수(시안 O-02 · 2026-12-04) ──
       카드 둘 — '주문경로'(캡션 끝에 '사용 중 N곳') · '결제 · 접수'(결제 상태 | 접수일시 · 그 아래 주문 담당자 줄).
       주문경로 카드는 **누름 버튼**(`aria-pressed`)이라 Tab 으로 하나씩 지난다(화살표 약속이 없다 — 여러 줄이라 화살표로 옮기면 위아래가
       모호하다). 결제 상태·주문 담당자 칩은 **라디오 그룹**이라 화살표로 옮기고 Tab 은 그룹을 한 정거장으로 지난다(roving tabindex —
       키와 tabindex 는 아래 bindCreateDelegates 의 공용 `bindRadioGroup`). 셋 다 고를 때 다시 그리지 않는다.
       카드는 B2C 유입설정의 '사용' 인 주문경로가 목록 순서대로다(data-cchan = 주문경로 번호). 많아지면(시안 14장) 카드 묶음이 스스로
       굴러 결제 · 접수 카드가 화면 밖으로 밀려나지 않는다(components.css `.ordnew-chan` — 1단계의 다른 목록과 같은 약속). 이름 20자 ·
       설명 30자는 한 줄 말줄임이고 전문은 title.
       '사용' 인 주문경로가 하나도 없으면 카드 자리에 이유와 'B2C 유입설정 열기'(그 화면으로 간다 — 이 창은 닫힌다).
       ⚠️ 주문 담당자 — 시안은 '지금 로그인한 직원으로 남습니다' 한 줄이지만 따르지 않았다: 신규는 담당자 미지정으로 시작하고
          (CLAUDE.md '주문서 등록 모달' — 자동 배정하면 '미지정 주문을 열면 피커가 뜬다' 는 장치가 죽는다) 칩으로 고른다(B2B 등록 창과
          같은 마크업). 자리만 시안대로 '결제 · 접수' 카드의 한 줄이다. */
    const routes = () => b2cChannelList({ enabled: true });
    const step1Body = () => {
      const list = routes();
      return html`
      <section class="ord-card">
        <div class="ord-card__head">
          <b class="ord-card__t">주문경로</b>
          <span class="ord-card__cap">${list.length ? `어디서 들어온 주문인지 남깁니다 · 사용 중 ${list.length}곳` : "어디서 들어온 주문인지 남깁니다"}</span>
        </div>
        ${list.length ? html`
        <div class="ordnew-chan" data-slot="chan" role="group" aria-label="주문경로">
          ${list.map((c) => html`
            <button type="button" class="ordnew-chan__card ${cDraft.channelId === c.id ? "is-on" : ""}"
              data-cchan="${c.id}" aria-pressed="${cDraft.channelId === c.id ? "true" : "false"}">
              <span class="ordnew-chan__n" title="${c.name}">${c.name}</span>
              <span class="ordnew-chan__d" title="${c.description}">${c.description}</span>
            </button>`)}
        </div>` : html`
        <div class="ordnew-chan__none">
          <p class="ordnew-chan__nonet">${icon("alert-triangle", { size: 16 })}<b>${NO_ROUTE_HEAD}</b></p>
          <p class="ordnew-chan__noned">${NO_ROUTE_TEXT} 변경한 뒤 이 창을 다시 열면 카드가 보입니다.</p>
          <button type="button" class="ordnew-clirow__btn" data-action="go-channels">B2C 유입설정 열기 ${icon("arrow-right", { size: 13 })}</button>
        </div>`}
      </section>
      <section class="ord-card">
        <div class="ord-card__head">
          <b class="ord-card__t">결제 · 접수</b>
          <span class="ord-card__cap">결제 상태와 접수일시</span>
        </div>
        <div class="ord-row">
          ${/* 묶을 컨트롤 id 가 없다(버튼 셋) — `for` 없는 label 은 눌러도 아무 일이 없으니 span 으로 두고 이름은 그룹의 aria-label 이 준다 */ ""}
          <span class="ord-k">결제 상태</span>
          <div class="seg-pill" role="radiogroup" aria-label="결제 상태" data-slot="cpay">
            ${B2C_PAY_STATES.map((v) => html`
              <button type="button" class="seg-pill__btn ${cDraft.payStatus === v ? "is-on" : ""}"
                data-cpay="${v}" role="radio" aria-checked="${cDraft.payStatus === v ? "true" : "false"}">${v}</button>`)}
          </div>
          ${/* 이 칸은 id 가 있으니 `for` 로 묶는다 — 등록 창은 한 번에 하나라 id 가 겹치지 않는다(openCreate 의 가드). */ ""}
          <label class="ord-k" for="cnew-received">접수일시</label>
          <input class="ord-in ord-in--num" id="cnew-received" data-cf="receivedAt" value="${cDraft.receivedAt}" />
        </div>
        <div class="ord-row ord-row--full ordnew-mgrrow" data-slot="cmgr">
          <span class="ord-k">주문 담당자</span>
          ${mgrBody()}
        </div>
      </section>`;
    };

    /* ── step2: 주문자 · 결제 + 발주정보(시안 O-02 · 2026-12-04) ──
       B2B 등록 창 2단계와 같은 짜임으로 **이 화면 마크업을 직접 그린다**(예전엔 상세 창과 같은 서술자 renderFields — 줄 짝이 달라졌다):
       '주문자 · 결제' = [주문자 | 연락처(+ 도움말)] · [주문상품 | 주문금액(칸 150px + 오른쪽 글)] · (주문금액 아래 한 줄 — W8 · 말할 것이 있을 때만).
       '발주정보' = [배송일시 + 즉시배송 | 리본문구] · (칸 아래 한 줄 #cb2c-dtnote — O-3) · [배송지] · (지역 규칙 알림 칸 — O-11) ·
                   [받는분 | 연락처(선택)] · [보내는분(+ 도움말) | 요청사항].
       필수 칸은 라벨에 별표(주문자 · 주문자 연락처 · 주문상품 · 배송일시 · 배송지 · 받는분 · 리본문구 · 보내는분 — data/order-required.js).
       주문자 연락처 아래 도움말은 왜 필수인지('배송완료 알림을 받는 번호입니다.')를, 보내는분 아래는 어디에 쓰이는지를 말한다.
       번호 꼴이 틀리면(칸을 떠난 뒤부터 · cPhoneBad) 도움말 자리에 빨간 오류 줄 — 입력 중에는 스텝을 다시 그리지 않고 cSyncPhone 이
       그 칸만 고친다. 캡션 문자열은 payCap() 한 곳(1단계에서 경로 · 결제를 고르면 글자만 고친다). */
    const PHONE_ERR = `${PHONE_SHAPE_TEXT}. ${PHONE_SHAPE_HELP}.`;
    const step2Body = () => html`
      <section class="ord-card ordnew-paycard">
        <div class="ord-card__head">
          <b class="ord-card__t">주문자 · 결제</b>
          <span class="ord-card__cap">${payCap()}</span>
        </div>
        <div class="ord-row ord-row--top">
          <label class="ord-k" for="cb2c-oname">주문자${reqMark()}</label>
          <input class="ord-in" id="cb2c-oname" data-f="ordererName" value="${cDraft.ordererName}" placeholder="예) 홍길동" aria-required="true" />
          <label class="ord-k" for="cb2c-ophone">연락처${reqMark()}</label>
          <div class="ordnew-fld">
            <input class="ord-in ord-in--num ${cPhoneBad ? "is-bad" : ""}" id="cb2c-ophone" data-f="ordererPhone" value="${cDraft.ordererPhone}"
              inputmode="numeric" placeholder="010-0000-0000" aria-label="주문자 연락처" aria-required="true"
              aria-invalid="${cPhoneBad ? "true" : "false"}" aria-describedby="${cPhoneBad ? "cb2c-ophone-err" : "cb2c-ophone-help"}" />
            <p class="ordnew-fld__help" id="cb2c-ophone-help" ${cPhoneBad ? "hidden" : ""}>${ORDERER_PHONE_WHY}</p>
            <p class="ordnew-fld__err" id="cb2c-ophone-err" role="alert" ${cPhoneBad ? "" : "hidden"}>${icon("alert-triangle", { size: 13 })}<span>${PHONE_ERR}</span></p>
          </div>
        </div>
        <div class="ord-row">
          <span class="ord-k" id="cb2c-prod-k">주문상품${reqMark()}</span>
          <div class="dd ord-fdd" data-dd-f="product">
            <button type="button" class="dd-trigger" id="cb2c-prod" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="cb2c-prod-k cb2c-prod"></button>
            <div class="dd-panel" role="listbox" aria-label="주문상품"></div>
          </div>
          <label class="ord-k" for="cb2c-amt">주문금액</label>
          <div class="ordnew-amt">
            <input class="ord-in ord-in--won ordnew-amt__in" id="cb2c-amt" data-f="amount" value="${won(Number(cDraft.amount) || 0)}" inputmode="numeric" aria-describedby="cb2c-amtside cb2c-amtnote" />
            ${amountSideSlot("cb2c-amtside", cNoteOf())}
          </div>
        </div>
        ${amountNoteSlot("cb2c-amtnote", cNoteOf(), "camt-restore")}
      </section>
      <section class="ord-card">
        <div class="ord-card__head">
          <b class="ord-card__t">발주정보</b>
          <span class="ord-card__cap">화원에 전달되는 내용</span>
        </div>
        <div class="ord-row ordnew-dtrow">
          <span class="ord-k" id="cb2c-dt-k">배송일시${reqMark()}</span>
          <div class="ordnew-dtw ordnew-dtbox ${cDraft.deliverAt ? "" : "is-empty"}" data-slot="dtw">${dtpMarkup()}${immButton()}</div>
          <label class="ord-k" for="cb2c-ribbon">리본문구${reqMark()}</label>
          <input class="ord-in" id="cb2c-ribbon" data-f="ribbonPhrase" value="${cDraft.ribbonPhrase}" placeholder="예) 삼가 고인의 명복을 빕니다" aria-required="true" />
        </div>
        ${dtNoteSlot("cb2c-dtnote")}
        <div class="ord-row ord-row--full ord-row--top">
          <label class="ord-k" for="cb2c-addr">배송지${reqMark()}</label>
          <textarea class="ord-in ordnew-addr" id="cb2c-addr" data-f="address" rows="1" placeholder="배송지 주소를 입력하세요"
            aria-required="true" aria-describedby="cb2c-ralert">${cDraft.address}</textarea>
        </div>
        ${regionAlertSlot("cb2c-ralert", cAlertView(), "row")}
        <div class="ord-row">
          <label class="ord-k" for="cb2c-rname">받는분${reqMark()}</label>
          <input class="ord-in" id="cb2c-rname" data-f="recipientName" value="${cDraft.recipientName}" placeholder="예) 故 김○○" aria-required="true" />
          <label class="ord-k" for="cb2c-rphone">연락처</label>
          <input class="ord-in ord-in--num" id="cb2c-rphone" data-f="recipientPhone" value="${cDraft.recipientPhone}"
            inputmode="numeric" placeholder="받는분 번호 · 선택" aria-label="받는분 연락처" />
        </div>
        <div class="ord-row ord-row--top">
          <label class="ord-k" for="cb2c-sender">보내는분${reqMark()}</label>
          <div class="ordnew-fld">
            <input class="ord-in" id="cb2c-sender" data-f="ribbonSender" value="${cDraft.ribbonSender}" placeholder="예) 홍길동 · ○○회사 임직원 일동"
              aria-required="true" aria-describedby="cb2c-sender-help" />
            <p class="ordnew-fld__help" id="cb2c-sender-help">배송완료 알림톡 첫 문장에 들어갑니다.</p>
          </div>
          <label class="ord-k" for="cb2c-req">요청사항</label>
          <textarea class="ord-in ordnew-reqtxt" id="cb2c-req" data-f="request" rows="1" placeholder="고객이 남긴 요청사항">${cDraft.request}</textarea>
        </div>
      </section>`;

    /* ── 레일(시안 O-02 — B2B 등록 창 레일과 같은 조각) ──
       첫 블록 = 주문경로(이름 · 설명 — B2B 의 '거래처' 자리) · 상자 '결제' · 2단계면 '주문상품 · 주문금액'(상품을 고른 뒤)과
       '배송완료 알림 · 주문자에게만 발송'(받는 번호 = 주문자 연락처 · 알림 첫 문장의 보내는분 — 비었으면 '입력 전') · 맨 아래 안내.
       B2C 에는 알림 명단이 없다(주문자에게만 보낸다 — 명세 5.3). 맨 아래 안내는 사실에 맞게 바꿨다(예전 '경로는 정산 집계의 기준입니다…'
       — B2C 주문은 정산에 포함되지 않고 주문경로는 주문 목록과 대시보드 숫자에 쓰인다).
       ⚠️ 시안 맨 위의 '1단계 / 2 · …' 한 줄은 넣지 않았다 — 레일에 스텝 표시를 두지 않는 규약(2026-09-16 사용자 지시 · B2B 와 같다).
       레일은 값이 바뀔 때마다 통째로 다시 그린다(조작 · live 칸이 없어 초점 · 낭독에 닿지 않는다). */
    const railBody = (i) => {
      const ch = cDraft.channelId ? b2cChannelById(cDraft.channelId) : null;
      const phone = String(cDraft.ordererPhone || "").trim();
      const sender = String(cDraft.ribbonSender || "").trim();
      const kv = (k, v, empty) => html`<span class="ordnew-rterm__k2">${k}</span><p class="ordnew-rterm__v ${v ? "" : "is-empty"}">${v || empty}</p>`;
      return html`
        <div class="ordnew-rcli">
          <span class="ordnew-rcli__k">주문경로</span>
          <b class="ordnew-rcli__nm ${ch ? "" : "is-empty"}">${ch ? ch.name : "고르기 전"}</b>
          ${ch && ch.description ? html`<span class="ordnew-rcli__meta">${ch.description}</span>` : ""}
        </div>
        <div class="ordnew-rterm ordnew-rterm--kv">${kv("결제", cDraft.payStatus, "고르기 전")}</div>
        ${i === 1 && cDraft.product ? html`
          <div class="ordnew-rterm ordnew-rterm--kv">
            ${kv("주문상품", cDraft.product, "")}
            ${kv("주문금액", won(Number(cDraft.amount) || 0), "")}
          </div>` : ""}
        ${i === 1 ? html`
          <div class="ordnew-rterm ordnew-rterm--kv">
            <span class="ordnew-rterm__k">배송완료 알림 · 주문자에게만 발송</span>
            ${kv("받는 번호(주문자 연락처)", phone, "입력 전")}
            ${kv("알림 첫 문장의 보내는분", sender, "입력 전")}
          </div>` : ""}
        <p class="ordnew-rnote">주문경로는 주문 목록과 대시보드 집계에 쓰입니다. 매출 채널에 이어진 주문경로의 주문은 그 채널 숫자에 포함됩니다.</p>`;
    };

    const missing1 = () => {
      /* 고를 주문경로가 없으면 필수를 말하지 않는다 — 고를 카드가 없는데 '주문경로' 를 고르라고 하면 막다른 길이다.
         대신 아래 block 이 '다음' 을 잠그고(셸의 block 은 필수가 다 찼을 때만 본다) status1 이 이유를 말한다. */
      if (!routes().length) return [];
      const out = [];
      if (!cDraft.channelId) out.push("주문경로");
      if (!cDraft.payStatus) out.push("결제 상태");
      return out;
    };
    const block1 = () => (routes().length ? "" : NO_ROUTE_BLOCK);
    const mgrWord = () => cDraft.manager || "미지정";
    /* 아래쪽 줄(시안 O-02 — B2B 등록 창과 같은 꼴: 굵은 첫 줄 + 작은 둘째 줄 · 남은 필수는 호박 · 막힘은 빨강 · 준비되면 초록).
       1단계: 주문경로 없음(빨강 — 무엇을 하면 되는지까지) · 남은 필수 · 다 차면 '전화 주문 · 입금 대기' + 접수일시 · 담당. */
    const status1 = () => {
      if (!routes().length) return { head: NO_ROUTE_HEAD, text: NO_ROUTE_TEXT, tone: "block" };
      const m = missing1();
      if (m.length) return { text: `필수 ${m.length}건: ${m.join(" · ")}`, tone: "dirty" };
      return { head: `${chanName()} · ${cDraft.payStatus}`, text: `접수일시 ${String(cDraft.receivedAt || "").trim() || "-"} · 담당 ${mgrWord()}`, tone: "" };
    };
    /* 2단계 필수 — **상세 창과 같은 판정**(data/order-required.js requiredGapsOf 'B2C' — 등록에서 막은 칸을 상세에서 비울 수 없게).
       주문자 · 주문자 연락처(M03 — 배송완료 알림을 받는 유일한 번호라 꼴이 틀려도 막는다) · 주문상품 · 배송일시(날짜와 시각 — 날짜만이면
       '배송 시각') · 배송지 · 받는분 · 리본문구 · 보내는분(M22). 받는분 연락처 · 요청사항은 선택이다. */
    const gaps2 = () => requiredGapsOf(cDraft, "B2C");
    const missing2 = () => gaps2().map((g) => g.label);
    const COUNT_WORD = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟"];
    /* 2단계 아래쪽 줄: 번호 꼴 틀림(빨강 — 칸을 떠난 뒤부터 · 칸 아래 오류 줄과 같은 때) · 남은 필수(호박 — 주문자 연락처가 남았으면
       왜 필요한지 한 마디) · 준비 완료(초록 — 요약). 지역 규칙 알림은 이 글에 넣지 않는다(막지 않는 알림 — CLAUDE.md '주문 창의 지역 규칙 알림'). */
    const status2 = () => {
      const gaps = gaps2();
      if (!gaps.length) {
        return {
          head: "등록 준비 완료 · 접수대기로 저장됩니다",
          text: `${chanName()} · ${cDraft.payStatus} · 주문금액 ${won(Number(cDraft.amount) || 0)} · 배송완료 알림 주문자 1명 · 담당 ${mgrWord()}`,
          tone: "saved",
        };
      }
      const names = gaps.map((g) => g.label).join(" · ");
      const ph = gaps.find((g) => g.k === "ordererPhone");
      if (ph && ph.why === "phone" && cPhoneBad) {
        return {
          head: `필수 ${gaps.length}건: ${names} · ${PHONE_SHAPE_TEXT}`,
          text: gaps.length === 1 ? "번호를 수정하면 등록할 수 있습니다." : "번호를 수정하고 남은 칸을 채우면 등록할 수 있습니다.",
          tone: "block",
        };
      }
      /* 번호를 입력하는 중(글자는 있는데 아직 맞는 번호가 아님 · 칸을 떠나기 전)에는 '채우면' 이 맞지 않는다 — 칸은 비어 있지 않다. */
      const typing = ph && ph.why === "phone";
      const todo = typing
        ? (gaps.length === 1 ? "연락처를 끝까지 입력하면 등록할 수 있습니다." : "연락처를 끝까지 입력하고 남은 칸을 채우면 등록할 수 있습니다.")
        : `${COUNT_WORD[gaps.length] || gaps.length} 칸을 채우면 등록할 수 있습니다.`;
      return {
        head: `필수 ${gaps.length}건: ${names}`,
        text: `${todo}${ph ? " 배송완료 알림이 주문자 연락처로 발송됩니다." : ""}`,
        tone: "dirty",
      };
    };

    /* 셸은 B2B 등록 창(시안 O-01)과 같은 짜임이다(시안 O-02 — 푸터는 본문 열 아래 · 레일은 창 바닥까지 · 굵은 첫 줄 + 요약 글 ·
       '주문 등록' 이 그 글을 읽어 준다). 밀도 · 머리 · 레일 · 푸터 글 규칙이 `.ordnew--b2b` 스코프라 같은 클래스를 넘긴다. */
    createModal = openOrderCreate({
      title: "B2C 주문 등록",
      subtitle: "주문경로와 결제 상태를 기준으로 접수합니다",
      autofill: true,
      autofillIcon: "sparkle",
      panelClass: "ordnew--b2b ordnew--b2c",
      railLabel: "주문경로와 알림 요약",
      footInMain: true,
      toast,
      steps: [
        /* entryFocus — 셸 '이전' 으로 돌아오면 고른 주문경로 카드에(없으면 첫 카드). 예전엔 셸 기본값이라 늘 첫 카드였다(2026-10-19). */
        { key: "s1", title: "주문경로 · 결제", cap: "주문의 성격을 정합니다",
          render: step1Body, bind: () => [], required: missing1, block: block1, status: status1,
          entryFocus: (el) => qs(el, "[data-cchan][aria-pressed='true']") || qs(el, "[data-cchan]") },
        { key: "s2", title: "주문서 작성", cap: "화원에 전달되는 내용",
          render: step2Body, bind: bindCreateControls, required: missing2, status: status2 },
      ],
      rail: railBody,
      submitLabel: "주문 등록",
      onSubmit: submitCreate,
      onClose: () => {
        cDestroy();
        if (cOffPress) { cOffPress(); cOffPress = null; }
        createModal = null; cDraft = null; cOver = null; cImm = null; cImmKeep = { filled: null }; cPhoneBad = false;
      },
    });
    bindCreateDelegates(createModal.panel);
  }

  /* step2 의 드롭다운·피커 — 셸이 스텝을 버리지 않으므로 한 번만 만든다. */
  /* 등록 모달 전용 위임 — 셸 패널에 1회. 슬롯 부분 갱신에도 생존한다. */
  function bindCreateDelegates(panel) {
    /* 주문경로·결제 상태 — **1단계를 다시 그리지 않는다.** 예전엔 고를 때마다 `rerenderStep("s1")` 로 1단계를 통째로 갈아
       누른 버튼이 DOM 에서 떨어졌다 — 초점이 body 로 빠져 다음 Tab 이 창 맨 앞 '자동작성' 부터 다시 시작했다(실측 1440·1280 ·
       Enter·Space 모두 · 결제 상태도 같다). 1단계에서 이 둘에 매인 칸은 없으니(접수일시·담당자는 따로 산다) 표시(클래스·aria)만
       바꾸고, 따라 바뀌는 곳 — 레일 · 푸터 · 2단계 카드 캡션 — 만 고친다. 그래서 초점은 누른 그 버튼에 그대로 있다
       (담당자 칩 `[data-cmgr]` 과 같은 수법). */
    const afterPick = () => {
      const cap = qs(panel, ".ordnew-paycard .ord-card__cap");
      if (cap) cap.textContent = payCap();
      createModal.rerenderRail(); createModal.syncFooter(); createModal.markTouched();
    };
    /* 주문경로가 하나도 없을 때의 'B2C 유입설정 열기' — 그 화면으로 간다(라우터가 이 창을 닫는다 · 고를 것이 없어 잃을 입력이 없다). */
    on(panel, "click", "[data-action='go-channels']", () => nav("#/admin/b2c-channels"));
    on(panel, "click", "[data-cchan]", (e, t) => {
      const v = t.dataset.cchan;
      if (cDraft.channelId === v) return;
      cDraft.channelId = v; // 값 = 주문경로 번호
      qsa(panel, "[data-cchan]").forEach((b) => {
        const on2 = b.dataset.cchan === v;
        b.classList.toggle("is-on", on2);
        b.setAttribute("aria-pressed", on2 ? "true" : "false");
      });
      afterPick();
    });
    /* 결제 상태 — `role="radio"` 의 약속(화살표·Home·End 로 옮기면 그 칸이 골라진다 · 끝에서 감긴다 · Tab 은 그룹 한 정거장)은
       공용 `bindRadioGroup`(util/dialog.js)이 지킨다. 예전엔 여기서 손으로 짰다(2026-10-19 4차) — 담당자 칩·거래처 창 매출 채널도
       같은 약속이 필요해 한 벌로 모았다. 이 세그먼트(`.seg-pill`)는 `is-on` 으로 칠한다. onPick 은 값이 바뀔 때만 온다. */
    bindRadioGroup(panel, {
      item: "[data-cpay]", selClass: "is-on",
      onPick: (t) => { cDraft.payStatus = t.dataset.cpay; afterPick(); },
    });
    /* 자동작성 — 채우는 대상은 **발주정보**(step2)다. 1단계에서 눌러도 값은 들어가고
       레일·푸터가 따라오므로, 스텝을 강제로 넘기지 않는다(사용자의 자리를 뺏지 않는다). */
    on(panel, "click", "[data-action='autofill']", () => {
      /* 링크·문자 어느 쪽이든 **매핑은 한 곳**(data/order-text.js)이다 —
         화면마다 적으면 같은 입력이 화면마다 다르게 채워진다.
         ⚠️ 읽은 것만 덮는다(빈 값으로 기존 입력을 지우지 않는다). */
      /* 금액: 문자가 금액을 적어 왔으면 그 값(덮지 않는다), 아니면 상품 · 배송지가 바뀐 만큼 다시 채운다(B2B 등록 창과 같은 규칙 · O-11).
         2단계를 다시 그리므로 알림 · 주문금액 오른쪽 글 · 아래 한 줄도 새 값으로 그려진다. */
      openAutofill({ toast, onApply: (r) => {
        const prev = { product: cDraft.product, address: cDraft.address };
        applyOrderText(cDraft, r);
        if (r.amount) cOver = null;
        else if (cDraft.product && (cDraft.product !== prev.product
          || surchargeChanged(surOf(prev.address), surOf(cDraft.address), "create"))) {
          cRefill(prev, cDraft.product !== prev.product ? "상품" : "배송지");
        }
        /* 자동작성이 채운 번호가 맞지 않으면 바로 알린다(칸을 떠난 것과 같다) — 2단계를 다시 그리며 오류 줄도 그려진다. */
        cPhoneBad = !!String(cDraft.ordererPhone || "").trim() && !phoneOk(cDraft.ordererPhone);
        createModal.rerenderStep("s2"); createModal.rerenderRail();
        createModal.syncFooter(); createModal.markTouched();
      } });
    });
    /* 담당자 칩 — 카드를 다시 그리지 않고 클래스·aria 만 바꾼다(접수일시 칸의 커서 보호). `role="radio"` 라 화살표로 옮긴다
       (공용 `bindRadioGroup` — 예전엔 선언만 있고 키가 없어 칩 6개가 Tab 6정거장이었다). 화살표로 골라도 ESC 이중 확인이
       켜지게 markTouched 를 여기서 부른다(셸은 클릭만 센다). 값이 그대로면 onPick 이 오지 않는다. */
    bindRadioGroup(panel, {
      item: "[data-cmgr]", selClass: "is-sel",
      onPick: (t) => { cDraft.manager = t.dataset.cmgr; createModal.syncFooter(); createModal.markTouched(); },
    });
    /* 값 입력은 draft 로 write-through — 행을 다시 그리지 않는다(커서 유지). */
    on(panel, "input", "[data-cf]", (e, t) => { cDraft[t.dataset.cf] = t.value; });
    on(panel, "input", "[data-f]", (e, t) => {
      const k = t.dataset.f;
      if (k === "amount") {
        const n = readWonInput(t);
        if (n === null) return; /* 거부 — draft 는 마지막으로 받은 값 그대로 */
        cDraft.amount = n;
        cOver = null; // 손대면 '다시 채움' 표시를 걷는다(B2B 등록 창과 같다)
        cSyncRegion();
        createModal.rerenderRail();
        return;
      }
      if (k === "address") {
        /* 배송지 — 알림 칸 · 주문금액 오른쪽 글 · 아래 한 줄을 제자리에서 고치고, 추가 배송비가 달라지면 금액을 다시 채운다(같은 범위 안의 주소 수정은 그대로).
           칸 · 스텝은 다시 그리지 않는다(알림 칸은 이 textarea 의 형제 — 커서 · 한글 조합에 닿지 않는다). */
        const prev = { product: cDraft.product, address: cDraft.address };
        cDraft.address = t.value;
        autosize(t);
        if (cDraft.product && surchargeChanged(surOf(prev.address), surOf(cDraft.address), "create")) {
          cRefill(prev, "배송지");
          createModal.rerenderRail();
        }
        cSyncRegion();
        return;
      }
      cDraft[k] = (k === "ordererPhone" || k === "recipientPhone") ? onPhoneInput(t) : t.value;
      if (t.tagName === "TEXTAREA") autosize(t);
      /* 주문자 연락처 — 틀렸다고 알린 뒤 맞는 번호가 되거나 비우면 그 자리에서 걷는다(칸만 고친다 · 스텝을 다시 그리지 않는다). */
      if (k === "ordererPhone" && cPhoneBad && (phoneOk(cDraft.ordererPhone) || !String(cDraft.ordererPhone || "").trim())) { cPhoneBad = false; cSyncPhone(); }
      /* 레일의 '배송완료 알림' 상자(받는 번호 · 보내는분)가 따라온다 — 레일에는 조작 · live 칸이 없다. */
      if (k === "product" || k === "ordererPhone" || k === "ribbonSender") createModal.rerenderRail();
    });
    /* 주문자 연락처 칸을 떠날 때 번호 꼴을 본다 — 글자가 있는데 맞는 번호가 아니면 칸 빨간 테두리 + 오류 줄, 아래쪽 줄도 같은 이유(빨강).
       푸터는 제자리에서 고친다(셸 syncFooter — 버튼을 갈지 않아 칸을 떠나며 누른 '주문 등록' · '이전' 클릭이 사라지지 않는다). */
    const settlePhone = () => {
      if (!cDraft || !createModal) return;
      const bad = !!String(cDraft.ordererPhone || "").trim() && !phoneOk(cDraft.ordererPhone);
      if (bad === cPhoneBad) return;
      cPhoneBad = bad;
      cSyncPhone();
      createModal.syncFooter();
    };
    /* ⚠️ 마우스로 다른 조작을 누르며 칸을 떠나면(focusout 은 mousedown 에서 온다) 그 자리에서 오류 줄을 세우지 않는다 — 한 줄 도움말이
       두 줄 오류 줄로 바뀌며 아래 줄들이 밀려(1280x720 실측 17px), 누른 '되돌리기' · 주문상품 트리거가 mouseup 전에 움직여 그 클릭이
       사라졌다(2026-12-04 검토). 누름 중의 focusout 이면 pointerup 다음 틱(click 처리 뒤)에 세운다 — B2C 유입설정 옮기기 모드 ·
       전용 주문 사이트 계정 고르기와 같은 처방. Tab 으로 떠나면 바로 세운다. */
    let pressed = false;
    let phonePending = false;
    const onDown = () => { pressed = true; };
    const onUp = () => { pressed = false; if (phonePending) { phonePending = false; setTimeout(settlePhone, 0); } };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("pointerup", onUp, true);
    document.addEventListener("pointercancel", onUp, true);
    cOffPress = () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointerup", onUp, true);
      document.removeEventListener("pointercancel", onUp, true);
      phonePending = false;
    };
    on(panel, "focusout", "input[data-f='ordererPhone']", () => {
      if (pressed) phonePending = true;
      else settlePhone();
    });
    /* 칸을 떠나면 칸 글자만 받은 값으로 다시 쓴다(금액 아래 한 줄은 건드리지 않는다 — 칸을 떠나며 누른 '되돌리기' · '주문 등록' 클릭이 사라지지 않게). */
    on(panel, "focusout", "input[data-f='amount']", (e, t) => { if (cDraft) settleWonInput(t, cDraft.amount); });
    /* '직접 입력한 X원으로 되돌리기' — 덮이기 전 금액을 살린다. 버튼이 사라지니 초점은 금액 칸으로(B2B 등록 창과 같다). */
    on(panel, "click", "[data-action='camt-restore']", () => {
      if (!cDraft || !cOver) return;
      cDraft.amount = cOver.from; cOver = null;
      const amt = qs(panel, "input[data-f='amount']");
      if (amt) settleWonInput(amt, cDraft.amount);
      cSyncRegion();
      createModal.rerenderRail(); createModal.syncFooter(); createModal.markTouched();
      if (amt) amt.focus();
    });
    on(panel, "keydown", "[data-action='camt-restore']", dropRepeatEnter);
  }

  /** 주문자 연락처 칸의 오류 표시를 제자리에서 고친다 — 칸 `.is-bad` · aria-invalid · 도움말 ↔ 오류 줄(설명도 보이는 쪽으로 잇는다). */
  function cSyncPhone() {
    const p = createModal && createModal.panel;
    if (!p) return;
    const inp = qs(p, "#cb2c-ophone"), help = qs(p, "#cb2c-ophone-help"), err = qs(p, "#cb2c-ophone-err");
    if (inp) {
      inp.classList.toggle("is-bad", cPhoneBad);
      inp.setAttribute("aria-invalid", cPhoneBad ? "true" : "false");
      inp.setAttribute("aria-describedby", cPhoneBad ? "cb2c-ophone-err" : "cb2c-ophone-help");
    }
    if (help) help.hidden = cPhoneBad;
    if (err) err.hidden = !cPhoneBad;
  }

  function bindCreateControls(pane) {
    cDestroy();
    const prod = qs(pane, "[data-dd-f='product']");
    if (prod) cDds.push(makeDropdown(prod, {
      options: () => B2C_PRODUCTS.map((p) => p.name),
      label: (v) => v || "상품을 선택하세요",
      get: () => cDraft.product,
      set: (v) => {
        if (cDraft.product === v) return; /* 동일값 재선택이 금액을 덮지 않게 */
        const prev = { product: cDraft.product, address: cDraft.address };
        cDraft.product = v;
        /* 금액 = 정가 + 추가 배송비(O-11 · store.autoAmount) — 직원이 입력해 둔 금액을 덮으면 주문금액 아래 한 줄이 말하고 되돌리기를 준다 */
        cRefill(prev, "상품");
        cSyncRegion();
        createModal && createModal.rerenderRail();
        createModal && createModal.syncFooter();
      },
    }));
    /* 칸 설명(금액 칸 → 오른쪽 글 · 아래 한 줄 · 배송지 칸 → 알림 칸)은 마크업에 있다(step2Body — 막는 알림이 아니라 aria-invalid 는 걸지 않는다). */
    const dtp = qs(pane, "[data-dtp]");
    if (dtp) {
      /* 칸 이름 + 값을 함께 읽힌다(라벨이 span 이라 묶을 수 없다) · 칸 아래 한 줄(시안 O-3)을 설명으로. */
      const tr = qs(dtp, ".ord-dtp__trigger");
      if (tr) { tr.id = "cb2c-dt"; tr.setAttribute("aria-labelledby", "cb2c-dt-k cb2c-dt"); tr.setAttribute("aria-describedby", "cb2c-dtnote"); }
      /* 빈 값이면 트리거 글자를 자리표시 톤으로(B2B 등록 창과 같은 `.ordnew-dtw.is-empty`). */
      const dtw = dtp.closest(".ordnew-dtw");
      const dtSet = (v) => {
        cDraft.deliverAt = v;
        if (dtw) dtw.classList.toggle("is-empty", !v);
        createModal && createModal.syncFooter(); if (cImm) cImm.sync();
      };
      /* 칸 아래 한 줄은 피커가 닫힌 뒤에 맞춘다(onClose — B2B 등록 창과 같은 고침 A1). */
      const picker = makeDateTimePicker(dtp, { get: () => cDraft.deliverAt, set: dtSet, min: DP_MIN, max: DP_MAX, onClose: () => { if (cImm) cImm.sync(); } });
      cDds.push(picker);
      /* 즉시배송 버튼 — B2B 등록 창과 같은 조각(util/imm-deliver.js). 1분 타이머는 destroy 가 푼다. */
      const reqEl = qs(pane, "textarea[data-f='request']");
      cImm = bindImmDeliver(pane, {
        slot: qs(pane, "#cb2c-dtnote"), keep: cImmKeep, picker, set: dtSet, watch: reqEl,
        get: () => cDraft.deliverAt,
        request: () => (reqEl ? reqEl.value : cDraft.request),
      });
      cDds.push(cImm);
    }
    qsa(pane, "textarea.ord-in").forEach(autosize);
    return cDds.slice();
  }

  /* 채번·이력·목록 복귀는 **호출부 책임**(셸은 데이터 계약을 모른다). */
  function submitCreate() {
    const rec = {
      ...cDraft,
      id: b2cNewId(), orderNo: b2cNextOrderNo(),
      amount: Number(cDraft.amount) || 0,
    };
    delete rec.history;
    /* 지역 규칙 알림(배송 불가 · 허용 상품 아님)이 선 채 등록하면 '주문 접수' 바로 다음에 같은 시각으로 한 줄 + 확인 기록 regionAck(같은 쓰기 —
       상세의 셋째 줄 '알림을 보고 등록한 주문입니다' 가 이것을 본다 · data/region-alert regionSaveOf). 등록은 막지 않는다. */
    const at = nowStamp();
    const { line, ack } = regionSaveOf({ mode: "create", stored: null, next: rec, at });
    rec.regionAck = ack;
    b2cUpsert(rec);
    const stored = findOrder(rec.id);
    /* 첫 이력은 '주문 접수'다 — 예전엔 '주문 정보 수정 N건'으로 시작했다. */
    /* 이력은 접수 그 순간의 주문경로 이름 글자로 남는다(이름을 나중에 수정해도 이 줄은 그대로 — 명세 10.4 Q47). */
    if (stored) pushHistory(stored, "created", `주문 접수 · ${b2cChannelName(rec.channelId)}`, at);
    if (stored && line) pushHistory(stored, "region", line, at);
    createModal && createModal.close();
    ensureVisible(rec);
  }

  /* 목록이 현재 탭·기간을 그대로 적용하므로 방금 등록한 주문이 안 보일 수 있다.
     말없이 사라지는 것도, 말없이 필터를 푸는 것도 나쁘다 — 안 보일 때만 풀고 알린다. */
  function ensureVisible(rec) {
    refreshList();
    if (filtered().some((o) => o.id === rec.id)) {
      toast(`${rec.orderNo} 주문을 등록했습니다`, "ok");
      return;
    }
    state.tab = "all"; state.dateQuick = "전체"; state.dateStart = ""; state.dateEnd = "";
    /* 다른 화면이 켜 준 주문경로 정확 조건(channelId — 제휴기업 'B2C 주문 보기')도 푼다. 그때 검색칸에 함께 넣은 이름도 비운다
       (B2B ensureVisible 이 거래처 검색칸을 비우는 선례) — 안 풀면 '필터를 초기화했습니다' 라고 하고 새 주문은 그대로 걸러졌다.
       사람이 직접 입력한 주문경로 검색어는 예전처럼 둔다(그 경우 channelId 는 이미 비어 있다). */
    if (state.channelId) {
      state.channelId = ""; state.qChannel = "";
      const inp = qs(root, "[data-search='qChannel']");
      if (inp) inp.value = "";
    }
    /* 화면을 통째로 다시 그리지 않는다 — 등록 창이 닫히며 초점을 돌려준 '신규 주문 등록' 이 갈려 초점이 body 로 빠졌고, 예전 render()
       뒤에는 기간 피커를 다시 붙이지 않아 시작일·종료일 트리거가 빈 글자로 눌러도 열리지 않았다(2026-10-19 실측). */
    refreshFilters();
    toast(`${rec.orderNo} 등록 · 보이도록 목록 필터를 초기화했습니다`, "ok");
  }

  /* ── 드롭다운·피커 수명주기 ───────────────────────────── */
  function destroyDds() { dds.forEach((d) => d.destroy()); dds.length = 0; }
  function bindControls(panel) {
    destroyDds();
    const prod = qs(panel, "[data-dd-f='product']");
    if (prod) dds.push(makeDropdown(prod, {
      options: () => B2C_PRODUCTS.map((p) => p.name),
      /* 금액은 바로 옆 '주문금액/적용 단가' 칸에 이미 있다 — 상품명만 보여 준다 */
      label: (v) => v || "상품을 선택하세요",
      get: () => editing.product,
      set: (v) => {
        /* ⚠️ 같은 상품을 다시 눌러도 이 set 이 돈다(makeDropdown 에 동일값 가드가 없다) — 가드가 없으면
           고쳐 둔 주문금액이 정가로 조용히 덮인다(등록 모달·B2B 상세에는 이미 있던 가드다). */
        if (editing.product === v) return;
        editing.product = v;
        /* 금액 = 정가 + 추가 배송비로 다시 채운다(O-11 · 취소 주문은 채우지 않는다). 금액이 달라지면 주문금액 아래 한 줄에
           '상품이 변경되어 금액을 다시 채웠습니다(…)' + 되돌리기(syncDirty → syncRegion). */
        dRefill("상품");
        renderSum();
        syncDirty();
      },
    }));
    const dtp = qs(panel, "[data-dtp]");
    if (dtp) dds.push(makeDateTimePicker(dtp, {
      get: () => editing.deliverAt,
      set: (v) => { editing.deliverAt = v; renderHd(); renderSum(); syncDirty(); },
      min: DP_MIN, max: DP_MAX,
    }));
    qsa(panel, "textarea.ord-in").forEach(autosize);
  }

  /* 저장 — 모달은 유지한다. 신규만 등록 후 닫힘. */
  function saveOrder() {
    if (!editing) return;
    /* 비울 수 없는 칸이 비었으면 저장하지 않는다(시안 O-04 · 서버 400 ORDER_FIELD_REQUIRED 의 데모 대역) — 저장 줄이 이미 막지만 누르는 순간 한 번 더. */
    const gaps = requiredGapsOf(editing, "B2C");
    if (gaps.length) { syncDirty(); toast(`저장하지 못했습니다. ${requiredLineOf(gaps).head}`, "warn"); focusAfterSave(panelOf()); return; }
    const n = dirtyCount();
    const merged = { ...editing, amount: Number(editing.amount) || 0 };
    /* 취소한 주문의 금액 < 수수료(서버 400 대역) — 푸터가 이미 막지만 누르는 순간 한 번 더 본다(b2cUpsert 도 같은 판정으로 막는다). */
    const feeLow = orderFeeError(merged, findOrder(merged.id));
    if (feeLow) { syncDirty(); toast(`저장하지 못했습니다. ${feeLow.message}`, "warn"); focusAfterSave(panelOf()); return; }
    /* 지역 규칙 — 배송지 · 상품을 바꾼 저장이 주의 알림(배송 불가 · 허용 상품 아님)에 걸려 있고 저장본의 확인 기록과 다를 때만 이력 한 줄 +
       regionAck(같은 쓰기). 판정은 직원이 본 상태(아래 자동 배송완료 전)로 한다 — 화면의 '이대로 저장하면 …' 과 같은 판정. 저장은 막지 않는다. */
    const at = nowStamp();
    const region = regionSaveOf({ mode: "save", stored: findOrder(merged.id), next: merged, at });
    merged.regionAck = region.ack;
    let autoDone = false;
    /* 자동 배송완료 — 주문접수 + 사진 + 인수자 */
    if (merged.status === "주문접수" && merged.image && String(merged.receiver || "").trim()) {
      merged.status = "배송완료";
      merged.notified = b2cNotifyOk(merged); // 주문자 번호가 맞을 때만 알림 발송을 요청한 것으로 친다(시안 O-04 · 명세 5.3 · M58)
      autoDone = true;
    }
    delete merged.history; // ⚠️ draft 의 history 는 넘기지 않는다(참조 공유 방지)
    if (!b2cUpsert(merged)) { toast("저장하지 못했습니다", "warn"); syncDirty(); return; } // 위 판정을 지났으면 닿지 않는다
    const stored = findOrder(merged.id);
    if (stored && n) pushHistory(stored, "edit", `주문 정보 수정 ${n}건`, at);
    if (stored && region.line) pushHistory(stored, "region", region.line, at); // '주문 정보 수정' 다음 · 배송완료 줄보다 앞(B2B 상세와 같은 차례)
    /* 배송완료 이력은 B2B 와 같은 꼴 두 줄(전환 줄 + 알림 줄 · 사람 이름 없음 — 약관 v0.3 P2). */
    if (stored && autoDone) { pushHistory(stored, "delivered", DELIVERED_LINE, at); pushHistory(stored, "delivered", b2cNotifyLine(merged), at); }
    refreshList();
    editing = { ...merged, history: stored ? stored.history : [] };
    baseline = { ...editing };
    dOver = null; dTouched = false; // 저장했으니 '다시 채움' 표시를 걷는다(다음 syncDirty 가 칸을 고친다)
    const d = new Date();
    savedAt = `${d.getHours() < 12 ? "오전" : "오후"} ${d.getHours() % 12 || 12}:${pad2(d.getMinutes())}`;
    renderHd(); renderSum(); renderHist(); syncDirty();
    /* 알림을 '발송된다' 고 단정하지 않는다(시안 O-04 — 발송을 요청한 것이고 결과는 따로 정해진다). */
    toast(autoDone ? deliveredToast(merged.notified) : "주문 정보를 저장했습니다");
    focusAfterSave(panelOf()); // 잠긴 저장 버튼에 있던 초점 → '닫기'(order-screen)
  }

  function openManagerModal() {
    if (!editing) return;
    openStaffPicker({
      current: editing.manager,
      names: staffOptions,
      eyebrow: editing.orderNo, // 시안: 어느 주문의 담당자인지 헤더가 먼저 말한다
      toast,
      onPick: (v) => {
        if (!editing) return false;
        editing.manager = v;
        b2cSetManager(editing.id, v); // 담당자만 즉시 반영 + 이력 기록
        const stored = findOrder(editing.id);
        if (stored) editing.history = stored.history;
        if (baseline) baseline.manager = v; // 담당자는 즉시 저장이라 dirty 가 아니다
        refreshList();
        renderHd(); renderSum(); renderHist();
      },
    });
  }

  /* 스테퍼 — 앞으로만. 배송완료는 사진·인수자가 있어야 한다. */
  function stepTo(next) {
    if (!editing) return;
    const flow = B2C_STATUSES.filter((s) => s !== "취소");
    const cur = flow.indexOf(editing.status);
    const to = flow.indexOf(next);
    if (to < 0 || to === cur) return;
    if (to < cur) { toast("상태는 되돌릴 수 없습니다. 잘못 눌렀다면 주문취소를 사용하세요", "warn"); return; }
    if (next === "배송완료" && !canComplete()) {
      toast("현장사진과 인수자를 먼저 입력하세요", "warn"); return;
    }
    editing.status = next;
    b2cSetStatus(editing.id, next); // 배송완료면 이력 두 줄 + notified(주문자 번호가 맞을 때만 — b2c-mock)
    const stored = findOrder(editing.id);
    if (stored) { editing.history = stored.history; editing.notified = stored.notified; }
    refreshList();
    renderHd(); renderSum(); renderHist(); // 요약 머리가 배송완료면 '배송 완료' 라고 말한다(order-screen summaryBodyV2)
    syncRegion(); // 배송완료가 되면 지역 규칙 알림은 회색 '기록' 상자다
    toast(next === "배송완료" ? deliveredToast(editing.notified) : `${next}로 변경했습니다`);
    focusAfterStep(panelOf()); // 재렌더로 사라진 버튼의 포커스 복구 — 새 '지금' 단계는 disabled 라 다음 단계로(order-screen)
  }

  function openEditor(order) {
    closeModal();
    editIdx = editIndexOf(root, order.id);
    const { history: _h, ...draft } = order; // ⚠️ history 는 draft 에 싣지 않는다
    editing = { ...draft, history: order.history || [] };
    baseline = { ...editing };
    savedAt = "";
    menuOpen = false;
    dOver = null; dTouched = false;
    let menu = null; // ··· 메뉴 키보드(order-screen bindOrdMenu) — 열려 있으면 ESC 는 메뉴만 닫는다
    activeModal = openModal({
      panelClass: "modal-panel--ord",
      body: modalBody(),
      onEsc: () => (menu ? menu.escape() : true),
      onClose: () => {
        destroyDds(); activeModal = null; editing = null; baseline = null;
        if (alive) focusAfterClose(root, order.id, editIdx); // 연필이 다시 그려졌으면 같은 주문의 새 연필로 · 빠졌으면 그 자리 줄로
      },
    });
    const panel = activeModal.panel;
    bindControls(panel);
    histScrollEnd(panel); // 최신 이력이 맨 아래라 처음부터 끝을 보여 준다
    /* 칸 설명 잇기(O-11 · W8) — 금액 칸 → 오른쪽 글 · 아래 한 줄 · 배송지 칸 → 지역 규칙 알림 칸. 칸이 비어 있으면 읽을 것이 없다(모양 변화 없음).
       금액 < 수수료 막힘의 이유 잇기(linkAmtWhy → linkReason)는 자기 id 만 넣고 빼서 이 설명은 그대로 남는다. */
    { const a = qs(panel, "input[data-f='amount']"); if (a) a.setAttribute("aria-describedby", "b2c-amtside b2c-amtnote"); }
    { const a = qs(panel, "textarea[data-f='address']"); if (a) a.setAttribute("aria-describedby", "b2c-ralert"); }
    syncDirty(); // 칸 표시(필수 칸의 aria-required · 빈 채 들어온 칸의 경고 표지)를 처음부터 맞춘다 — 글 · 속성만 고친다

    /* 이벤트는 panel 위임으로 1회만 — 슬롯 재렌더에도 전부 생존 */
    on(panel, "click", "[data-action='close']", () => closeModal());
    on(panel, "click", "[data-action='save']", () => saveOrder());
    on(panel, "click", "[data-action='step']", (e, t) => stepTo(t.dataset.v));
    /* ··· 메뉴 — 열면 첫 항목에 초점, ↑↓·Home·End 로 옮기고 ESC·Tab 은 메뉴를 닫는다(B2B 상세와 같은 셸). */
    menu = bindOrdMenu(panel, { isOpen: () => menuOpen, setOpen: (v) => { menuOpen = v; renderHd(); } });
    on(panel, "click", "[data-action='delete']", () => {
      /* 메뉴를 닫는다(예전엔 상태만 끄고 다시 그리지 않아 확인 창 뒤에 메뉴가 열린 채 남았다) — 초점은 ··· 로 */
      menu.close();
      openDeleteConfirm({
        orderNo: editing.orderNo,
        onConfirm: () => {
          const name = editing.orderNo;
          const idx = editIndexOf(root, editing.id); // 지우기 전 순번 — 그 자리에 올라온 줄로 초점을 옮긴다
          b2cRemove(editing.id);
          closeModal();
          refreshList();
          focusAfterDelete(root, idx); // 창이 돌려준 연필이 다시 그린 목록에서 사라졌다(body) — order-screen
          toast(`${name} 주문을 삭제했습니다`, "warn");
        },
      });
    });
    on(panel, "click", "[data-action='order-cancel']", () => {
      menu.close(); // 주문취소 창이 닫히면 초점이 ··· 로 돌아온다
      if (!editing || editing.status === "취소") return;
      /* 주문취소는 작성 중인 수정을 함께 저장한다 — 필수 칸을 비운 채면 빈 값이 저장되므로 받지 않는다(저장과 같은 판정 · 시안 O-04). */
      { const g = dirtyCount() ? requiredGapsOf(editing, "B2C") : [];
        if (g.length) { toast(`취소하지 못했습니다. ${requiredLineOf(g).head}`, "warn"); return; } }
      openCancelModal({
        orderNo: editing.orderNo,
        amount: editing.amount,
        /* 확정하면 아래에서 머리를 다시 그려 창이 돌려줄 ··· 가 사라진다(초점이 body 로 빠졌다) — 새 ··· 로. */
        onClose: () => menu.refocus(),
        onConfirm: ({ reason, fee }) => {
          const { history: _x, ...rec } = editing;
          /* 수수료 상한(명세 6.4 `400 CANCEL_FEE_INVALID` — 0원부터 이 주문 금액까지 · B2B 와 같은 규칙). 창이 이미 막지만 쓰기 전에 한 번 더 —
             기준은 곧 저장될 작업본 금액(창에 보인 금액)이다. */
          const feeErr = cancelFeeError(rec.amount, fee);
          if (feeErr) { toast(`취소하지 못했습니다. ${feeErr.message}`, "warn"); return; }
          /* 작성 중인 수정은 상태를 바꾸지 않은 채 먼저 저장하고, 취소는 b2cCancel 이 사유·수수료·이력을 한 번에 남긴다(B2B 와 같은 순서).
             ⚠️ 예전엔 상태를 '취소' 로 바꾼 작업본을 b2cUpsert 한 뒤 b2cSetStatus 를 불러 '값이 그대로' 로 건너뛰어 **취소 이력이 한 줄도
             남지 않았다**(2026-10-19 실측 — B2B 가 먼저 고친 함정). */
          /* 앞 쓰기에 바꾼 배송지 · 상품이 실려 주의 알림에 걸리면 저장과 같은 규칙으로 이력 한 줄 + regionAck(취소 줄보다 앞 · B2B 와 같은 방식). */
          const at = nowStamp();
          const region = regionSaveOf({ mode: "save", stored: findOrder(editing.id), next: rec, at });
          rec.regionAck = region.ack;
          if (!b2cUpsert(rec)) { toast("주문을 취소하지 못했습니다", "warn"); return; }
          if (region.line) pushHistory(findOrder(editing.id), "region", region.line, at);
          if (!b2cCancel(editing.id, { reason, fee })) { toast("주문을 취소하지 못했습니다", "warn"); return; }
          const stored = findOrder(editing.id);
          if (stored) {
            Object.assign(editing, {
              status: stored.status, cancelReason: stored.cancelReason, cancelFee: stored.cancelFee, history: stored.history,
              regionAck: stored.regionAck,
            });
          }
          dOver = null; dTouched = false;
          baseline = { ...editing }; // 작성 중이던 수정도 방금 함께 저장됐다(예전엔 '수정한 항목 N개' 가 남았다)
          refreshList();
          syncDirty(); renderHd(); renderSum(); renderHist();
          toast("주문을 취소 처리했습니다", "warn");
        },
      });
    });
    imgBox.bind(panel, () => { renderHd(); renderSum(); syncDirty(); }); // 업로드 후 스테퍼 조건이 바뀐다
    on(panel, "click", "[data-action='pick-manager']", () => openManagerModal());
    /* 상시 편집 — 값은 write-through 하고 **재렌더하지 않는다** */
    on(panel, "input", "input[data-f], textarea[data-f]", (e, t) => {
      if (!editing) return;
      const k = t.dataset.f;
      if (k === "ordererPhone" || k === "recipientPhone") editing[k] = onPhoneInput(t);
      else if (k === "amount") {
        /* 숫자 외 문자를 지우지 않고 거부한다(order-fields.js parseWon) — 예전엔 원문을 그대로 담았다가
           저장 때 `replace(/[^0-9]/g,"")` 로 읽어 `12,345.67` 이 1,234,567원이 됐다. */
        const n = readWonInput(t);
        if (n === null) return;
        editing.amount = n;
        dOver = null; dTouched = true; // 손대면 '다시 채움' 표시를 걷고, 그 뒤 다름은 '직접 입력한 금액이라 …' 로 말한다
        renderSum();
      } else if (k === "address") {
        /* 배송지 — 그 주소의 규칙 배송비(금액 · 지역)가 달라지면 금액을 다시 채운다(O-11 · 같은 범위 안의 주소 수정은 그대로).
           알림 · 주문금액 오른쪽 글 · 아래 한 줄은 아래 syncDirty → syncRegion 이 제자리에서 고친다(카드를 다시 그리지 않는다). */
        const prevSur = surOf(editing.address);
        editing.address = t.value;
        if (dAddressRefill(prevSur, surOf(editing.address))) renderSum();
      } else editing[k] = t.value;
      if (t.tagName === "TEXTAREA") autosize(t);
      if (k === "receiver" || k === "image") renderHd(); // 배송완료 조건이 바뀐다
      syncDirty();
    });
    on(panel, "focusout", "input[data-f='amount']", (e, t) => { if (editing) { settleWonInput(t, editing.amount); linkAmtWhy(); } });
    /* '{X}원으로 되돌리기'(O-11) — 다시 채우기 전 금액을 살린다. 버튼이 사라지니 초점은 금액 칸으로. 반복 Enter 는 버린다. */
    on(panel, "click", "[data-action='amt-restore']", () => {
      if (!editing || !dOver) return;
      editing.amount = dOver.from; dOver = null;
      const a = qs(panel, "input[data-f='amount']");
      if (a) settleWonInput(a, editing.amount);
      renderSum(); syncDirty();
      if (a) a.focus();
    });
    on(panel, "keydown", "[data-action='amt-restore']", dropRepeatEnter);
    /* API 자동등록(담당자 미지정) 주문을 열면 담당자 지정을 우선 노출 */
    if (!editing.manager) openManagerModal();
  }

  /* ── 다른 화면이 넘겨준 '이 주문경로의 주문'(커스텀 제휴기업 ④ 'B2C 주문 보기') ──
     takeFocusSection("b2c") = "route:chN". 주문경로는 정확히 그 하나로(state.channelId — 검색칸에도 지금 이름을 보인다),
     상태 탭 '전체' · 날짜는 기본값('접수일' · '전체')이라 그 주문경로 주문 전부다. 지운 주문경로면 평소 화면.
     꺼내면 지워지므로 새로고침하면 평소 화면이다. */
  (function takeFocus() {
    const m = /^route:(ch\d+)$/.exec(takeFocusSection("b2c") || "");
    const r = m ? b2cChannelById(m[1]) : null;
    if (!r) return;
    state.channelId = r.id;
    state.qChannel = r.name;
    state.detailOpen = true; // 주문경로 검색칸이 상세 필터 안에 있다 — 무엇으로 걸렀는지 보이게 편다
    state.tab = "all";
  })();

  render();
  dateRange.bind(); // 초기 렌더 후 기간 datepicker 연결

  /* ── 목록 이벤트 (위임 · root 유지) ────────────────────── */
  const offList = on(root, "click", "[data-action]", (e, t) => {
    const a = t.dataset.action;
    if (a === "tab") { state.tab = t.dataset.v; refreshFilters(); return; }
    if (a === "datebasis") { state.dateBasis = t.dataset.v; refreshFilters(); return; }
    if (a === "date") {
      const label = t.dataset.v;
      state.dateQuick = label;
      if (label === "전체") { state.dateStart = ""; state.dateEnd = ""; }
      else { const [rs, re] = getDateRange(label); state.dateStart = formatDateLabel(rs); state.dateEnd = formatDateLabel(re); }
      refreshFilters();
      return;
    }
    if (a === "photofilter" || a === "notifilter") {
      const key = a === "photofilter" ? "photo" : "noti";
      const v = t.dataset.v;
      state[key] = state[key].includes(v) ? state[key].filter((x) => x !== v) : [...state[key], v];
      refreshFilters();
      return;
    }
    if (a === "detail-toggle") { state.detailOpen = !state.detailOpen; refreshFilters(); return; }
    if (a === "new") return openCreate();
    if (a === "edit") { const o = findOrder(t.dataset.id); if (o) openEditor(o); return; }
  });
  /* ⚠️ 필터 버튼은 이제 누른 뒤에도 초점을 지키므로 Enter 를 누른 채로 두면 자동 반복 keydown 마다 같은 버튼이 다시 눌린다 —
     사진·알림 칩과 '상세 필터' 는 반복 수만큼 켜졌다 꺼졌다(실측). 반복 keydown 의 Enter 를 버린다(거래처 주문관리와 같은 처리 —
     기간 달력 안 '이전 달'·'다음 달' 은 꾹 눌러 여러 달을 넘기던 예전 동작 그대로 둔다). */
  const offKey = on(root, "keydown", "[data-slot='filters'] button", (e, t) => {
    if (e.repeat && e.key === "Enter" && !t.closest(".cal-panel")) e.preventDefault();
  });
  /* 행 아무 데나 눌러도 열린다 — 연필은 같은 일을 하는 명시적 버튼으로 남는다 */
  const offRow = onRowOpen(root, (id) => { const o = findOrder(id); if (o) openEditor(o, false); });
  const offSearch = on(root, "input", "[data-search]", (e, t) => {
    state[t.dataset.search] = t.value;
    if (t.dataset.search === "qChannel") state.channelId = ""; // 사람이 주문경로 검색칸을 고치면 정확 조건은 풀린다
    const sum = qs(root, "[data-slot='summary']");
    const tbl = qs(root, "[data-slot='table']");
    if (sum) setHTML(sum, summaryBody());
    if (tbl) setHTML(tbl, tableBody());
  });

  return () => {
    alive = false;
    offList(); offRow(); offSearch(); offKey();
    dateRange.destroy();
    closeModal();
    toast.destroy();
  };
}
