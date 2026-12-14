/* ============================================================
   admin-partner.js — 관리자 '커스텀 제휴기업' 기업 화면(#/admin/partner/{기업 id} · 시안 X-5 '공통 구역' · 명세 4.9 · 5.11 · 6.11).
   기업마다 주소가 따로이고 이 모듈 하나가 `location.hash` 로 기업을 고른다(legal.js 선례 — 라우터는 해시 완전 일치라 기업마다 줄 하나).
   화면 제목 = 메뉴 이름 = data/partner-seed.js 의 이름(그 글자는 그 파일에만 있다 — 여기에 적지 않는다).
   읽기 · 쓰기는 data/partners.js 만 부른다(store 를 직접 부르지 않는다). 작은 창은 util/partner-dialogs.js.
   ⚠️ 같은 모듈이 두 주소를 오가며 라우터가 cleanup → 새 mount 를 하므로 **모듈 전역 상태를 두지 않는다**(모든 상태는 mount 안).

   구성(시안 X05-A · B · 1366 · empty · nochan · acct-states · con-states · read-states):
     머리글(pageTitle + 설명 한 줄) → '공통 구역' 나눔 줄 →
     ① 딸린 거래처 계정 · ② 계약(두 장 나란히 — 늘 시안 1366 배치: .admin-inner 상한 1300px 안이라 세 장 나란히(1920)는 나오지 않는다) →
     ③ 이 기업에만 다른 점(직원이 입력한 줄 · 전폭) → ③ 다른 화면에 있는 값(읽기 표 · 계정이 0개면 없다) →
     ④ 이어진 B2C 주문경로(딸린 계정의 매출 채널이 '일반' 이 아닐 때만).
   기업별 구역(시안 X-6 '전용 주문 사이트 관리' · 2026-12-03)은 **사이트가 있는 기업만**(partnerHasSite — 지금은 제휴기업 첫 줄 하나) 그린다:
   그 화면에서는 공통 구역이 요약 한 줄('공통 구역 펼치기' · aria-expanded)로 접혀 시작하고, 그 아래 '기업별 구역' 나눔 줄 + 사이트 구역
   (pages/admin-partner-site.js mountPartnerSite — 자기 칸만 그리고 자기 칸에만 위임 · 버튼은 data-action 이 아니라 data-sf/data-sa).
   사이트가 없는 기업('고이')은 예전 화면 그대로다(접기 없음 · 나눔 줄 '공통 구역').

   저장 방식(시안): 화면 아래 저장 버튼은 없다 — 작은 창마다 따로 저장한다(계정 잇기 · 끊기 · 계약 · 다른 점).
   쓰기 뒤에는 **그 카드만** 다시 그린다(data-slot — acc · con · note · read · route). 계정을 잇고 끊으면 ① · 읽기 표 · ④ 가 함께 바뀐다.
   다시 그리면 누른 버튼(또는 창을 연 버튼)이 DOM 에서 떨어진다 — **초점을 잃었을 때만** 같은 줄의 같은 버튼 → 그 자리에 올라온 줄 →
   그 카드의 추가 버튼으로 옮긴다(순번은 다시 그리기 **전에** 잰다 · B2C 유입설정 · 담당자 설정 focusRow 와 같은 규칙).
   ⚠️ 버튼(줄 버튼 · 추가 · 가는 길)의 반복 Enter(e.repeat)는 버린다 — 끊기 · 삭제는 확인 창을 거치지만 가는 길은 바로 화면을 옮긴다.
   가는 길(session 1회 전달): 거래처 정보 · 단가 · 주문 보기 · 정산 보기(지난달 그 줄) · B2C 주문 보기(그 주문경로로 걸러) · B2C 유입설정.
   목록에서 감춘 계정은 '거래처 정보' 와 '단가'(읽기 표의 두 길 포함)를 aria-disabled 로 잠근다 — 받는 두 화면이 감춘 거래처를 받지 않는다
   (거래처 정보 창은 열지 않고 · 단가 화면은 첫 거래처를 조용히 연다). 누르면 이유 토스트.
   끊을 수 없는 계정(X05-cut-no): **저장된** 사이트의 회사 선택지가 쓰는 계정(partnerUnlinkInfo().inUse)은 확인 창 대신 그 창을 연다 —
   '전용 주문 사이트 관리로 가기' 는 같은 화면 아래 신청인 선택지 구역(그 계정을 쓰는 회사 줄의 '수정')으로.
   가는 길은 leaveOrAsk 로 감싼다 — 사이트 작업본이 저장되지 않았으면 세션 전달을 쓰기 **전에** 떠남을 묻는다(util/leave-guard.js).
   보기 전용(최고관리자가 아닌 직원 — 시안 X05-readonly) · 저장 중 · 작은 창 입력으로 떠남(X05-leave)은 데모에서 닿지 않거나 범위 밖이라 만들지 않았다.
   페이지 규약: mount(root, { nav }) → cleanup.
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { makeToast } from "../toast.js";
import { icon } from "../icons.js";
import { pageTitle, tableGrid } from "../ui.js";
import { setFocusClient, setFocusSection } from "../session.js";
import {
  partnerIdOfHash, partnerView, partnerUnlinkInfo, partnerUnlink,
  partnerContractRemove, partnerNoteRemove, todayYmd, STORAGE_FULL, partnerHasSite, PARTNER_ERR,
} from "../data/partners.js";
import {
  openLinkDialog, openUnlinkConfirm, openContractForm, openContractDeleteConfirm, openNoteForm, openNoteDeleteConfirm,
} from "../util/partner-dialogs.js";
import { openUnlinkBlocked } from "../util/partner-site-dialogs.js";
import { mountPartnerSite } from "./admin-partner-site.js";
import { leaveOrAsk } from "../util/leave-guard.js";

const SAVE_FAIL = "저장하지 못했습니다. 브라우저 저장 공간이 부족합니다"; // 공용 저장 실패 문구(admin-b2c-channels 와 같은 글)
const CHANGED = "그사이 목록이 변경되었습니다.";
const LEAD = "이 기업의 특이사항을 모아 확인합니다. 주문과 정산은 거래처 주문관리와 거래처 정산회계 메뉴에서 처리합니다.";
/* 계약 칩 색 — 시작 전 · 끝남 회색 · 진행 중 초록 · 곧 끝남 호박(시안 con-states · 칩에는 점이 없다) */
const CON_TONE = { before: "gray", active: "success", soon: "warn", ended: "gray" };

export function mount(root, { nav } = {}) {
  const pid = partnerIdOfHash(location.hash);
  /* 없는 기업 주소(#/admin/partner/p9 등)는 라우터가 해시 완전 일치로 로그인 화면으로 보내 여기 닿지 않는다(앱 전체의 모르는 주소와 같다).
     아래는 안전판일 뿐 — 화면 글을 두지 않는다. */
  if (!pid) return () => {};

  const go = (hash) => { if (nav) nav(hash); else location.hash = hash; };
  const toast = makeToast();
  let alive = true;
  let v = partnerView(pid);
  const reload = () => { v = partnerView(pid) || v; };
  /* ② 계약 상태(시작 전 · 진행 중 · 곧 끝남 · 끝남)는 그린 날의 달력일로 정해진다. 화면을 연 채 자정을 넘기면 다음에 어느 카드를
     다시 그리든(또는 계약 창을 열든) ② 도 함께 오늘로 다시 그린다 — 같은 화면의 계약 창 달력 '오늘' 과 어긋나지 않게. */
  let conDay = todayYmd();

  /* ── 조각 ─────────────────────────────────────────────── */
  /** 카드 머리 — 번호 표 · 제목 · 캡션(비면 자리만) · (있으면) 추가 버튼. 제목 id 와 캡션 id 를 카드 aria-labelledby 에 함께 묶는다
   *  (③ 두 카드가 같은 제목이라 캡션으로 가른다 — 디자인 명세 10절 4). */
  const cardHead = ({ key, num, title, cap = "", action = "" }) => html`
    <div class="ptn-card__hd">
      <span class="ptn-num" aria-hidden="true">${num}</span>
      <h2 class="ptn-card__t" id="ptn-${key}-t">${title}</h2>
      <span class="ptn-card__cap" id="ptn-${key}-c">${cap}</span>
      ${action}
    </div>`;
  const addBtn = (action, label) => html`<button type="button" class="btn btn-ghost ptn-add" data-action="${action}">${icon("plus", { size: 16 })}${label}</button>`;
  const goBtn = ({ action, id, label, aria, locked = false, why = "" }) => html`
    <button type="button" class="ptn-go" data-action="${action}" data-id="${id}" aria-label="${aria}"
      aria-disabled="${locked ? "true" : "false"}" ${locked && why ? html`aria-describedby="${why}"` : ""}>${label}${icon("arrow-right", { size: 13 })}</button>`;

  /* ① 딸린 거래처 계정 */
  function accRow(a) {
    const whyId = a.noteText ? `ptn-why-${a.id}` : "";
    return html`<li class="ptn-acc" data-row="${a.id}">
      <div class="ptn-acc__top">
        <span class="ptn-acc__name">${a.companyName}</span>
        ${a.department ? html`<span class="ptn-acc__dept">계정 구분 · ${a.department}</span>` : ""}
        <span class="pill pill--${a.statusTone}">${a.status}</span>
        ${/* 약관 동의 전 칩은 활성 계정에서만 — 승인대기 · 반려 계정은 약관 기록이 없는 것이 당연해 같은 칩이 소음이 된다(안내 줄도 상태 안내가 먼저다) */
          a.termsPending && a.status === "활성" ? html`<span class="cli-tbadge">약관 동의 전</span>` : ""}
        ${a.hidden ? html`<span class="pill pill--gray">목록 미노출</span>` : ""}
        <span class="ptn-fill"></span>
        <button type="button" class="tbl-del ptn-txtbtn" data-action="unlink" data-id="${a.id}" aria-label="${a.label} 연결 해제">연결 해제</button>
      </div>
      ${a.noteText ? html`<p class="ptn-note" id="${whyId}">${icon("info", { size: 13 })}<span>${a.noteText}</span></p>` : ""}
      <div class="ptn-gos">
        ${goBtn({ action: "go-info", id: a.id, label: "거래처 정보", aria: `${a.label} 거래처 정보`, locked: a.lockInfo, why: whyId })}
        ${goBtn({ action: "go-price", id: a.id, label: "단가", aria: `${a.label} 단가`, locked: a.lockPricing, why: whyId })}
        ${goBtn({ action: "go-orders", id: a.id, label: "주문 보기", aria: `${a.label} 주문 보기` })}
        ${goBtn({ action: "go-settle", id: a.id, label: "정산 보기", aria: `${a.label} 정산 보기` })}
      </div>
    </li>`;
  }
  function accBody() {
    const n = v.accounts.length;
    return html`<section class="ptn-card" aria-labelledby="ptn-acc-t ptn-acc-c">
      ${cardHead({ key: "acc", num: 1, title: "연결된 거래처 계정", cap: n ? `${n}개` : "", action: n ? addBtn("link", "계정 연결") : "" })}
      ${n
        ? html`<ul class="ptn-list">${v.accounts.map(accRow)}</ul>`
        : html`<div class="ptn-empty">
            <p>연결된 거래처 계정이 없습니다. 이 기업의 주문은 거래처 계정으로 접수되므로 계정을 1개 이상 연결해 주세요.</p>
            <button type="button" class="btn btn-secondary ptn-add ptn-add--lg" data-action="link">${icon("plus", { size: 16 })}계정 연결</button>
          </div>`}
    </section>`;
  }

  /* ② 계약 */
  function conRow(c) {
    return html`<li class="ptn-con ${c.state === "ended" ? "is-ended" : ""}" data-row="${c.id}">
      <div class="ptn-row__top">
        <span class="ptn-con__name">${c.name}</span>
        <span class="pill pill--${CON_TONE[c.state] || "gray"}">${c.word}</span>
        <span class="ptn-fill"></span>
        <button type="button" class="tbl-edit ptn-txtbtn" data-action="con-edit" data-id="${c.id}" aria-label="${c.name} 계약 수정">수정</button>
        <button type="button" class="tbl-del ptn-txtbtn" data-action="con-del" data-id="${c.id}" aria-label="${c.name} 계약 삭제">삭제</button>
      </div>
      <p class="ptn-con__period">${c.period}</p>
      ${c.line ? html`<p class="ptn-note ptn-note--strong ${c.state === "soon" ? "ptn-note--warn" : ""}">${icon(c.state === "soon" ? "alert-circle" : "info", { size: 14 })}<span>${c.line}</span></p>` : ""}
      ${c.memo ? html`<p class="ptn-memo">메모 · ${c.memo}</p>` : ""}
    </li>`;
  }
  function conBody() {
    const n = v.contracts.length;
    return html`<section class="ptn-card" aria-labelledby="ptn-con-t ptn-con-c">
      ${cardHead({ key: "con", num: 2, title: "계약", cap: n ? `${n}건 · 상태는 날짜에 따라 정해집니다` : "", action: n ? addBtn("con-add", "계약 추가") : "" })}
      ${n
        ? html`<ul class="ptn-list">${v.contracts.map(conRow)}</ul>`
        : html`<div class="ptn-empty">
            <p>등록된 계약이 없습니다.</p>
            <button type="button" class="btn btn-ghost ptn-add ptn-add--lg" data-action="con-add">${icon("plus", { size: 16 })}계약 추가</button>
          </div>`}
    </section>`;
  }

  /* ③ 이 기업에만 다른 점 — 직원이 입력한 줄 */
  function noteRow(n) {
    return html`<li class="ptn-dif" data-row="${n.id}">
      <div class="ptn-row__top ptn-row__top--nowrap">
        <span class="ptn-dif__name">${n.name}</span>
        <span class="ptn-fill"></span>
        <button type="button" class="tbl-edit ptn-txtbtn" data-action="note-edit" data-id="${n.id}" aria-label="${n.name} 수정">수정</button>
        <button type="button" class="tbl-del ptn-txtbtn" data-action="note-del" data-id="${n.id}" aria-label="${n.name} 삭제">삭제</button>
      </div>
      ${n.url ? html`<a class="ptn-url" href="${n.url}" target="_blank" rel="noopener noreferrer" aria-label="${n.url} (새 창)"><span>${n.url}</span>${icon("external-link", { size: 13 })}</a>` : ""}
      ${n.memo ? html`<p class="ptn-dif__memo">${n.memo}</p>` : ""}
      ${n.edited ? html`<p class="ptn-dif__log">${n.edited}</p>` : ""}
    </li>`;
  }
  function noteBody() {
    const n = v.notes.length;
    return html`<section class="ptn-card" aria-labelledby="ptn-note-t ptn-note-c">
      ${cardHead({ key: "note", num: 3, title: "이 기업의 특이사항", cap: "직원이 입력한 항목", action: n ? addBtn("note-add", "특이사항 추가") : "" })}
      ${n
        ? html`<ul class="ptn-list">${v.notes.map(noteRow)}</ul>`
        : html`<div class="ptn-empty">
            <p>등록된 특이사항이 없습니다. 이 기업에만 적용되는 약속이나 조건을 입력하면 모든 직원이 동일한 내용을 확인할 수 있습니다.</p>
            <button type="button" class="btn btn-ghost ptn-add ptn-add--lg" data-action="note-add">${icon("plus", { size: 16 })}특이사항 추가</button>
          </div>`}
    </section>`;
  }

  /* ③ 이 기업에만 다른 점 — 다른 화면에 있는 값(읽기 표) · 계정이 0개면 없다 */
  function readBody() {
    if (!v.accounts.length) return "";
    const none = html`<span class="ptn-none">없음</span>`;
    const columns = [
      {
        label: "계정", width: "var(--ptn-w-acc, 150px)",
        render: (a) => html`<span class="ptn-rd__acc"><b>${a.companyName}</b>${a.department ? html`<span>계정 구분 · ${a.department}</span>` : ""}</span>`,
      },
      { label: "거래 조건", width: "var(--ptn-w-note, minmax(0, 1fr))", render: (a) => (a.clientNote ? html`<span class="ptn-rd__note">${a.clientNote}</span>` : none) },
      { label: "정가와 상이한 단가", width: "var(--ptn-w-price, 112px)", render: (a) => (a.customPrices ? html`<b class="ptn-rd__v">${a.customPrices}개 상품</b>` : none) },
      { label: "추가 배송비", width: "var(--ptn-w-fee, 100px)", render: (a) => html`<b class="ptn-rd__v">${a.surchargeWord}</b>` },
      {
        label: "수정 메뉴", width: "var(--ptn-w-go, 188px)",
        /* 링크 둘을 늘 둔다(시안 1366 · 1280 은 하나를 뺐지만 그러면 단가를 수정할 곳이 없다 — 세로로 쌓는다 · 브리프) */
        render: (a) => html`<div class="ptn-gos ptn-gos--col">
          ${goBtn({ action: "go-info", id: a.id, label: "거래처 정보에서 수정", aria: `${a.label} 거래처 정보에서 수정`, locked: a.lockInfo, why: a.noteText ? `ptn-why-${a.id}` : "" })}
          ${goBtn({ action: "go-price", id: a.id, label: "거래처 상품단가에서 수정", aria: `${a.label} 거래처 상품단가에서 수정`, locked: a.lockPricing, why: a.noteText ? `ptn-why-${a.id}` : "" })}
        </div>`,
      },
    ];
    return html`<section class="ptn-card" aria-labelledby="ptn-read-t ptn-read-c">
      ${cardHead({ key: "read", num: 3, title: "이 기업의 특이사항", cap: "다른 메뉴에 등록된 정보 · 여기서는 조회만 합니다" })}
      <div class="ptn-read" role="group" aria-label="계정별 상이한 정보">${tableGrid({ columns, rows: v.accounts, rowKey: (a) => a.id })}</div>
    </section>`;
  }

  /* ④ 이어진 B2C 주문경로 — 딸린 계정의 매출 채널이 '일반' 이 아닐 때만(그 채널마다 한 덩어리 · 지금 채널은 '고이' 하나) */
  function routeGroup(g) {
    const chip = html`<span class="ptn-rt__k">매출 채널</span><span class="ptn-chip">${g.channel}</span>`;
    const change = html`<button type="button" class="ptn-go" data-action="go-b2cch" aria-label="B2C 유입설정에서 변경">B2C 유입설정에서 변경${icon("arrow-right", { size: 13 })}</button>`;
    if (!g.routes.length) {
      return html`<div class="ptn-rt">
        ${chip}
        <span class="ptn-rt__warn">${icon("alert-circle", { size: 16 })}<span>매출 채널(‘${g.channel}’)에 연결된 B2C 주문경로가 없습니다. B2C 유입설정 메뉴에서 연결할 수 있습니다.</span></span>
        ${change}
      </div>`;
    }
    /* 여러 주문경로는 B2C 유입설정 순서대로 한 줄씩(시안은 하나만 그렸다) · 사용을 끈 주문경로도 보인다(대시보드 숫자에 든다) */
    return html`<div class="ptn-rt">
      ${chip}
      <span class="ptn-rt__ic" aria-hidden="true">${icon("link", { size: 16 })}</span>
      <span class="ptn-rt__k">연결된 주문경로</span>
      <ul class="ptn-rt__list">
        ${g.routes.map((r) => html`<li class="ptn-rt__item">
          <b class="ptn-rt__name">${r.name}</b>
          ${r.enabled ? "" : html`<span class="pill pill--gray">미사용</span>`}
          <button type="button" class="ptn-go" data-action="go-b2c" data-id="${r.id}" aria-label="${r.name} B2C 주문 보기">B2C 주문 보기${icon("arrow-right", { size: 13 })}</button>
        </li>`)}
      </ul>
      <span class="ptn-fill"></span>
      ${change}
    </div>`;
  }
  function routeBody() {
    if (!v.channels.length) return "";
    return html`<section class="ptn-card" aria-labelledby="ptn-route-t ptn-route-c">
      ${cardHead({ key: "route", num: 4, title: "연결된 B2C 주문경로", cap: "연결된 계정의 매출 채널 기준으로 표시됩니다. 여기서는 조회만 합니다" })}
      ${v.channels.map(routeGroup)}
    </section>`;
  }

  const SLOTS = { acc: accBody, con: conBody, note: noteBody, read: readBody, route: routeBody };

  /* ── 공통 구역 접기(사이트가 있는 기업만 · 시안 X-6 — 처음엔 요약 한 줄 · 펼치면 X-5 카드 그대로) ── */
  const hasSite = partnerHasSite(pid);
  const commonId = `ptn-common-${pid}`;
  let commonOpen = false;
  let site = null;
  const foldText = () => {
    const live = v.contracts.filter((c) => c.state === "active" || c.state === "soon").length;
    return `연결된 거래처 계정 ${v.accounts.length}개 · 계약 ${live}건 진행 중 · 특이사항 ${v.notes.length}개`;
  };
  const foldBtnBody = () => html`${icon(commonOpen ? "chevron-up" : "chevron-down", { size: 16 })}${commonOpen ? "공통 구역 접기" : "공통 구역 펼치기"}`;
  const commonCards = html`
    <div class="ptn-pair">
      <div data-slot="acc">${accBody()}</div>
      <div data-slot="con">${conBody()}</div>
    </div>
    <div data-slot="note">${noteBody()}</div>
    <div data-slot="read"></div>
    <div data-slot="route"></div>`;

  function render() {
    setHTML(root, html`
      <div class="page-admin page-partner">
        <div class="admin-inner">
          ${pageTitle({ imgSrc: "./assets/company.png", title: v.name, desc: LEAD })}
          ${hasSite
            ? html`
              <div class="ptn-fold">
                <b class="ptn-fold__t">공통 구역</b>
                <span class="ptn-fold__sum" data-fold-sum>${foldText()}</span>
                <span class="ptn-fill"></span>
                <button type="button" class="ptn-fold__btn" data-fold aria-expanded="false" aria-controls="${commonId}">${foldBtnBody()}</button>
              </div>
              <div class="ptn-common" id="${commonId}" hidden>${commonCards}</div>
              <div class="ptn-sep ptn-sep--site">
                <b class="ptn-sep__t">기업별 구역</b>
                <span class="ptn-sep__c">이 기업 전용 구역 · 공통 구역과 별도로 저장합니다</span>
              </div>
              <div data-site></div>`
            : html`
              <div class="ptn-sep">
                <b class="ptn-sep__t">공통 구역</b>
                <span class="ptn-sep__c">모든 제휴기업 화면에 동일하게 표시됩니다</span>
                <span class="ptn-sep__line" aria-hidden="true"></span>
              </div>
              ${commonCards}`}
        </div>
      </div>
    `);
    refresh(["read", "route"]);
    if (hasSite) site = mountPartnerSite(qs(root, "[data-site]"), { pid, nav: go, toast });
  }
  function toggleCommon(btn) {
    commonOpen = !commonOpen;
    const box = qs(root, `#${commonId}`);
    if (box) box.hidden = !commonOpen;
    btn.setAttribute("aria-expanded", commonOpen ? "true" : "false");
    setHTML(btn, foldBtnBody());
  }
  /** 카드 슬롯만 다시 그린다. 빈 슬롯(읽기 표 · ④)은 hidden — .admin-inner gap 을 한 번 더 먹지 않게(유령 간격). */
  function refresh(keys) {
    reload();
    const day = todayYmd();
    if (day !== conDay) { conDay = day; if (!keys.includes("con")) keys = [...keys, "con"]; }
    keys.forEach((k) => {
      const el = qs(root, `[data-slot='${k}']`);
      if (!el) return;
      const body = SLOTS[k]();
      setHTML(el, body || html``);
      el.hidden = !body;
    });
    const sum = qs(root, "[data-fold-sum]");
    if (sum) { const t = foldText(); if (sum.textContent !== t) sum.textContent = t; }
    if (keys.includes("acc") && site) site.syncAccounts();
  }
  const ACC_SLOTS = ["acc", "read", "route"];

  /* ── 초점 ─────────────────────────────────────────────────
     다시 그리면 창을 연 버튼이 떨어진다. **초점을 잃었을 때만** 같은 줄의 같은 버튼 → 그 자리에 올라온 줄(마지막이었으면 새 마지막 줄) →
     그 카드의 추가 버튼(빈 몸이면 빈 몸의 버튼). */
  const focusLost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected; };
  const rowIndex = (action, id) => qsa(root, `[data-action='${action}']`).findIndex((b) => b.dataset.id === id);
  function focusRow(action, id, idx, addAction, { force = false } = {}) {
    if (!alive || (!force && !focusLost())) return;
    const btns = qsa(root, `[data-action='${action}']`).filter((b) => b.dataset.id);
    const b = btns.find((x) => x.dataset.id === id)
      || (idx >= 0 && btns[Math.min(idx, btns.length - 1)])
      || qs(root, `[data-action='${addAction}']`);
    if (b) b.focus();
  }

  /* ── 계정 잇기 · 끊기 ─────────────────────────────────────── */
  function openLink() {
    let linkedId = null;
    openLinkDialog({
      partnerId: pid,
      onLinked: (acc) => {
        if (!alive || !acc) return;
        linkedId = acc.id;
        refresh(ACC_SLOTS);
        toast(`‘${acc.label}’ 계정을 연결했습니다.`);
      },
      onClose: () => {
        if (!alive) return;
        /* 빈 카드의 '계정 잇기' 는 다시 그려져 사라진다 — 그때는 새 계정 줄의 '끊기'(없으면 머리 '계정 잇기') */
        if (linkedId) focusRow("unlink", linkedId, -1, "link");
      },
    });
  }
  /** 끊을 수 없는 계정(X05-cut-no) — '전용 주문 사이트 관리로 가기' 는 신청인 선택지 구역의 그 계정을 쓰는 회사 줄로. */
  function blocked(a) {
    openUnlinkBlocked({
      pid,
      account: a,
      onGo: () => { if (alive && site) site.focusGroup("people", { clientId: a.id }); },
    });
  }
  function askUnlink(id) {
    const a = v.accounts.find((x) => x.id === id);
    const info = partnerUnlinkInfo(pid, id);
    if (!a || !info.linked) { refresh(ACC_SLOTS); toast(CHANGED, "warn"); focusRow("unlink", id, -1, "link"); return; }
    if (info.inUse) { blocked(a); return; }
    openUnlinkConfirm({
      partnerId: pid,
      account: a,
      last: info.last,
      onConfirm: () => {
        if (!alive) return;
        const idx = rowIndex("unlink", id); // 다시 그리기 **전에** 잰다
        const res = partnerUnlink(pid, id);
        if (!res.ok) {
          if (res.error === STORAGE_FULL) { toast(SAVE_FAIL, "warn"); return; }
          if (res.error === PARTNER_ERR.CLIENT_IN_USE) { blocked(a); return; } // 그사이 사이트가 이 계정을 쓰게 저장됐다(409 대역)
          refresh(ACC_SLOTS);
          focusRow("unlink", id, idx, "link");
          toast(CHANGED, "warn");
          return;
        }
        refresh(ACC_SLOTS);
        focusRow("unlink", id, idx, "link"); // 그 자리에 올라온 줄의 '끊기' · 비면 '계정 잇기'
        toast(`‘${a.label}’ 계정의 연결을 해제했습니다.`);
      },
    });
  }

  /* ── 계약 · 다른 점 추가 · 수정(창은 util/partner-dialogs.js — 저장은 창이 하고 onSaved 로 알린다) ──
     onSaved(saved): 그 카드만 다시 그리고 토스트. onClose(): 초점 — 수정이면 같은 줄의 '수정'(다시 그려져 떨어졌으면),
     새 줄이면 그 줄의 '수정'(연 '추가' 버튼이 남아 있어도 새 줄로 옮긴다 · 빈 카드의 버튼은 다시 그려져 사라진다). */
  function openContract(id) {
    if (todayYmd() !== conDay) refresh([]); // 자정이 지났으면 ② 를 오늘로(창의 달력 '오늘' 과 같은 날)
    const contract = id ? v.contracts.find((c) => c.id === id) || null : null;
    if (id && !contract) { refresh(["con"]); toast(CHANGED, "warn"); return; }
    let savedId = null;
    const idx = id ? rowIndex("con-edit", id) : -1;
    openContractForm({
      partnerId: pid,
      contract,
      onSaved: (saved) => {
        if (!alive || !saved) return;
        savedId = saved.id;
        refresh(["con"]);
        toast("계약을 저장했습니다.");
      },
      onClose: () => {
        if (!alive) return;
        if (savedId && !contract) { focusRow("con-edit", savedId, -1, "con-add", { force: true }); return; }
        if (contract) focusRow("con-edit", contract.id, idx, "con-add");
      },
    });
  }
  function openNote(id) {
    const note = id ? v.notes.find((n) => n.id === id) || null : null;
    if (id && !note) { refresh(["note"]); toast(CHANGED, "warn"); return; }
    let savedId = null;
    const idx = id ? rowIndex("note-edit", id) : -1;
    openNoteForm({
      partnerId: pid,
      note,
      onSaved: (saved) => {
        if (!alive || !saved) return;
        savedId = saved.id;
        refresh(["note"]);
        toast("특이사항을 저장했습니다.");
      },
      onClose: () => {
        if (!alive) return;
        if (savedId && !note) { focusRow("note-edit", savedId, -1, "note-add", { force: true }); return; }
        if (note) focusRow("note-edit", note.id, idx, "note-add");
      },
    });
  }

  /* ── 계약 · 다른 점 삭제(공용 openDeleteConfirm 체크 게이트 — 창은 확인만 받고 쓰기 · 토스트 · 카드 갱신은 여기서) ──
     openDeleteConfirm 은 닫으며 연 버튼으로 초점을 돌려준 **뒤** onConfirm 을 부른다 → 순번은 그 안에서 다시 그리기 전에 잰다. */
  function askConDelete(id) {
    const c = v.contracts.find((x) => x.id === id);
    if (!c) { refresh(["con"]); toast(CHANGED, "warn"); return; }
    openContractDeleteConfirm({
      partnerId: pid,
      contract: c,
      onConfirm: () => {
        if (!alive) return;
        const idx = rowIndex("con-del", id);
        const res = partnerContractRemove(pid, id);
        if (!res.ok && res.error === STORAGE_FULL) { toast(SAVE_FAIL, "warn"); return; }
        refresh(["con"]);
        focusRow("con-del", id, idx, "con-add");
        toast(res.ok ? "계약을 삭제했습니다." : CHANGED, "warn");
      },
    });
  }
  function askNoteDelete(id) {
    const n = v.notes.find((x) => x.id === id);
    if (!n) { refresh(["note"]); toast(CHANGED, "warn"); return; }
    openNoteDeleteConfirm({
      partnerId: pid,
      note: n,
      onConfirm: () => {
        if (!alive) return;
        const idx = rowIndex("note-del", id);
        const res = partnerNoteRemove(pid, id);
        if (!res.ok && res.error === STORAGE_FULL) { toast(SAVE_FAIL, "warn"); return; }
        refresh(["note"]);
        focusRow("note-del", id, idx, "note-add");
        toast(res.ok ? "특이사항을 삭제했습니다." : CHANGED, "warn");
      },
    });
  }

  /* ── 가는 길(session 1회 전달 → 화면 이동) ──────────────── */
  function goTo(action, id, btn) {
    if (btn.getAttribute("aria-disabled") === "true") {
      const a = v.accounts.find((x) => x.id === id);
      toast((a && a.lockWhy) || "열 수 없습니다.", "warn");
      return;
    }
    /* 세션 1회 전달은 떠남을 물은 **뒤**에 쓴다 — 사이트 작업본이 저장되지 않았는데 '계속 수정' 을 고르면 전달이 남아 다음 화면이 엉뚱하게 걸러진다 */
    leaveOrAsk(() => {
      if (action === "go-info") { setFocusClient("clients", id); go("#/admin"); }
      else if (action === "go-price") { setFocusClient("pricing", id); go("#/admin/pricing"); }
      else if (action === "go-orders") { setFocusClient("orders", id); go("#/admin/orders"); }
      else if (action === "go-settle") {
        setFocusClient("admin-settlement", id);
        setFocusSection("admin-settlement", `period:${v.settlementYm}`);
        go("#/admin/settlement");
      } else if (action === "go-b2c") { setFocusSection("b2c", `route:${id}`); go("#/admin/b2c"); }
      else if (action === "go-b2cch") go("#/admin/b2c-channels");
    });
  }

  render();

  /* ── 이벤트(위임 · root 에 1회 — setHTML 재렌더에도 산다) ──── */
  const offClick = on(root, "click", "button[data-action]", (e, t) => {
    const a = t.dataset.action;
    const id = t.dataset.id;
    if (a.startsWith("go-")) { goTo(a, id, t); return; }
    if (a === "link") openLink();
    else if (a === "unlink" && id) askUnlink(id);
    else if (a === "con-add") openContract(null);
    else if (a === "con-edit" && id) openContract(id);
    else if (a === "con-del" && id) askConDelete(id);
    else if (a === "note-add") openNote(null);
    else if (a === "note-edit" && id) openNote(id);
    else if (a === "note-del" && id) askNoteDelete(id);
  });
  const offKey = on(root, "keydown", "button[data-action], [data-fold]", (e) => {
    /* 반복 Enter 버리기(머리 주석) — 떼었다 다시 누르면 그대로 눌린다. */
    if (e.repeat && e.key === "Enter") e.preventDefault();
  });
  const offFold = on(root, "click", "[data-fold]", (e, t) => toggleCommon(t));

  return () => {
    alive = false;
    offClick(); offKey(); offFold();
    if (site) { site.destroy(); site = null; }
    toast.destroy();
    // 이 화면이 연 작은 창은 라우터가 화면 전환 때 closeAllModals() 로 닫는다
  };
}
