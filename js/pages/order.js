/* ============================================================
   order.js — 경조상품 간편주문 (#/app) · 시안 mockups/order/08-brand.html 이식
   4단계 플로우: 경조사·상품 선택(단계적 공개) → 배송지·일시 → 리본문구·보내는분 → 확인·접수.
   데이터는 store(ALL_PRODUCTS·contacts·profiles) 연동. 드롭다운/데이트피커는 ui.js 공용 헬퍼.
   페이지 규약: mount(root, { nav }) → cleanup. dom.js html``/on() 사용.
   ============================================================ */
import { html, raw, setHTML, on, qs, qsa, escapeHtml } from "../dom.js";
import { store, ALL_PRODUCTS, productKey, receivingContacts } from "../store.js";
import { currentClient } from "../util/client.js";
import { pageTitle, makeDropdown, makeDatepicker } from "../ui.js";
import { openDialog, dlgRule, dlgRow, dlgActions } from "../util/dialog.js";
import { openRowPicker } from "../util/order-dialogs.js";
import { evaluateAddress, matchesProduct, regionSentences } from "../data/intake-rules.js";
import { portalProductsOf } from "../data/portal-products.js";
import { ensurePostcode, openPostcode } from "../util/postcode.js";
import { BIZ, hourOptions, minOptions, IMM_HOURS, IMM_NEXT, immPhase, immBizSlot as immBizSlotAt } from "../util/date.js";
import { fmtPhone } from "../util/phone.js";
import { RIBBON_GROUPS } from "../data/ribbon-phrases.js";
import { parseOrderUrl, AUTOFILL_HINT, LINK_AUTOFILL_ON } from "../data/order-autofill.js";
import { CS_PHONE, CS_KAKAO_NAME, CS_KAKAO_URL } from "../data/contact.js";
import { icon } from "../icons.js";
import { b2bUpsert, b2bNewId, b2bNextOrderNo } from "../data/b2b-mock.js";
import { intakeBlockOf } from "../util/settlement.js";
import { histEntry } from "../data/order-history.js";
import { rosterStates, rosterNote, rosterUnsendable, rosterSending, notifyCountText, ZERO_NOTIFY, unsentWhy, BAD_PHONE_TEXT } from "../data/notify-roster.js";
import { putIfChanged } from "../util/region-alert-ui.js";

/* 숫자 → 금액 문자열("70,000원"). (예전 짝 `parseWon` — 숫자 외 글자를 **지워** 읽던 모양 — 은 쓰는 곳이 없어 지웠다.
   금액을 읽어야 하면 지우지 않고 거부하는 util/order-fields.js 의 parseWon·readWonInput 을 쓸 것.) */
const won = (n) => Number(n).toLocaleString("ko-KR") + "원";
/* 주문 담당자 표기 '이름 · 직위' — 직위(부서)는 담당자 등록 창에서 비워 둘 수 있어 빈 조각은 뺀다(예전엔 '이름 · ' 로 끝났다).
   드롭다운 트리거 글 · 펼친 줄 · 접수 확인 창 '주문 담당자' 줄이 같이 쓴다. */
const mgrLabel = (c) => [c.name, c.role].filter(Boolean).join(" · ");

/* 적용 단가 — 카탈로그 정가(`p.price`)가 아니라 **이 거래처의 계약 단가**를 쓴다.
   예전엔 이 화면만 정가를 써서, 같은 거래처가 '상품 규격 안내'에서는 계약가를
   보고 주문 확인 화면에서는 정가를 보는 어긋남이 있었다(관리자 기업별 상품단가 참조). */
const appliedOf = (p) => store.appliedPrice((currentClient() || {}).id || null, p);
/* 이 거래처 · 이 배송지의 추가 배송비 — 거래처가 '추가 배송비를 주문 금액에 더하지 않음'(관리자 거래처 정보 창 · 시안 A-12 ·
   운영자 답 R6 ①)이면 fee 는 0 이다. 금액(확인 창 · 4단계 · 접수 저장 · 완료 화면)은 store.autoAmount 한 곳에서 낸다. */
const feeOf = (addr) => store.surchargeOf((currentClient() || {}).id || null, addr);
const amountOf = (p, addr) => store.autoAmount((currentClient() || {}).id || null, p, addr);
/* 발송인 프로필이 리본에 찍히는 글자. 고정문구는 2026-09-17 부터 **저장 시점 필수**라 새 프로필은 늘
   값이 있고, 이 폴백은 그 이전에 저장된 레코드(빈 고정문구)가 빈 이름으로 찍히는 것만 막는다.
   ⚠️ 이 문자열이 곧 `state.sender` 이고 역조회 키이기도 하다 — 두 곳이 같은 규칙을 써야 짝이 맞는다. */
const senderTextOf = (p) => (p && p.greeting && p.greeting.trim()) || (p ? `${p.role} ${p.name}` : "");

/* 합동 발송 시 함께 알림받을 추가 수신자 상한 */
const NT_MAX = 5;

/* ── 경조사 정의 (배너 · 카테고리 · 링크 안내문구) ───────────── */
/* Y 카탈로그의 3단화환은 목(축)·근조 겸용이라 두 경조사가 같은 카테고리를 공유한다. */
/* 카드 보조 문구는 두 벌 — `sub` 는 링크 자동작성을 감춘 동안(시안 O-9), `subLink` 는 켰을 때(`LINK_AUTOFILL_ON`). */
const OCC = {
  obit: { label: "근조 · 부고", cat: "경조화환", sub: "장례식장 · 추모", subLink: "부고장 간편접수 지원",
    urlTitle: "부고장 링크가 있으면 붙여 넣어 주세요.", urlPh: "https:// 부고장 링크 붙여넣기" },
  wed:  { label: "축하 · 행사", cat: "경조화환", sub: "결혼 · 개업 · 승진", subLink: "청첩장 · 초대장 간편접수 지원",
    urlTitle: "청첩장 또는 초대장 링크가 있으면 붙여 넣어 주세요.", urlPh: "https:// 청첩장 · 초대장 링크 붙여넣기" },
};
const occSub = (occ) => (LINK_AUTOFILL_ON ? OCC[occ].subLink : OCC[occ].sub);
/* 해당 경조사 3단화환 (기존 카탈로그 재사용 — 기본/고급/특대). 정의는 data/portal-products.js 한 곳(지역 규칙 경고도 같은 정의를 쓴다). */
const occProducts = (occ) => portalProductsOf(ALL_PRODUCTS, OCC[occ].cat);

/* 배송 가능 시간 규정(09:00~18:30)은 관리자 주문 모달의 배송일시 피커와 공유한다
   → util/date.js. 한쪽만 고치면 포털에서 받은 시각을 관리자가 못 고른다. */
const pad2 = (n) => String(n).padStart(2, "0");
/* 배송 시간대 구분:
   beforeOpen 00:00~09:00 · biz 09:00~18:30 · afterClose 18:30~24:00
   즉시배송 버튼은 biz/beforeOpen 에는 '즉시배송', afterClose 에는 '익일 빠른배송'으로 전환.
   ※ 야간배송을 없애면서 18:30~20:00(evening)과 20:00~(night)을 나눌 이유가 사라졌다 —
     둘 다 '오늘은 마감, 내일 배송'으로 동일하게 처리된다.
   판정은 util/date.js immPhase 한 곳이다(2026-12-03 시안 O-3 — 관리자 등록 창의 즉시배송 버튼과 같은 규칙). */
const timePhase = immPhase;
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const fmtYMD = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/* 즉시배송 목표 — 영업시간 접수는 접수 + IMM_HOURS 시간, 영업 전·뒤 접수는 (오늘 · 다음 날) IMM_NEXT.
   피커 자동입력(applyImmSlot) · 안내문(renderDelivNote) · 확인 줄(dateLabel)이 같은 값을 쓴다 — 문장에 숫자를 손으로 적지 말 것.
   IMM_HOURS · IMM_NEXT 는 util/date.js 에서 온다(2026-12-03 시안 O-3 — 관리자 등록 창과 한 벌). */
const hhmm = (h, m) => `${pad2(h)}:${pad2(m)}`;
/* 시각 → 안내 낱말('낮 12시 30분' · '오전 11시' · '오후 1시 30분'). */
const koClock = (h, m) => `${h < 12 ? "오전" : h === 12 ? "낮" : "오후"} ${h > 12 ? h - 12 : h}시${m ? ` ${m}분` : ""}`;
/* 영업시간(biz) 즉시배송 예상 슬롯: 접수시각 + 4시간(분 30분 단위 반올림), 마감(18:30) 초과 시 마감으로 클램프.
   드롭다운·안내문구·확인화면이 모두 이 값을 공유한다. 계산은 util/date.js immBizSlot(지금 시각을 인자로). */
const immBizSlot = () => immBizSlotAt(new Date());

const DONE_SVG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/* 추가 수신자 행 삭제 (icons.js trash2 와 동일 형태) */
const TRASH_SVG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/* 간편선택 버튼 아이콘 (목록) */
const PICK_SVG = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="4.5" cy="6" r="1.4" fill="currentColor"/><circle cx="4.5" cy="12" r="1.4" fill="currentColor"/><circle cx="4.5" cy="18" r="1.4" fill="currentColor"/></svg>`;

function markup() {
  return html`
    <div class="page-order">
      ${pageTitle({ imgSrc: "./assets/nav-order.png", title: "경조상품 주문" })}
      <div class="sheet">
        <div class="sheet-head">
          <b>경조상품 간편주문</b>
          <span class="sub">경조상품을 간편하게 주문할 수 있습니다.</span>
        </div>

        <nav class="tabs">
          <button class="tab active" data-tab="1"><span class="done-dot">●</span>경조사 및 상품 선택</button>
          <button class="tab" data-tab="2"><span class="done-dot">●</span>배송지 정보 입력</button>
          <button class="tab" data-tab="3"><span class="done-dot">●</span>리본문구 입력</button>
          <button class="tab" data-tab="4"><span class="done-dot">●</span>작성내용 확인</button>
        </nav>

        <!-- STEP 1 · 경조사 및 상품 -->
        <section class="panel on" data-panel="1">
          <h2 class="q">경조사 및 상품 선택</h2>
          ${LINK_AUTOFILL_ON ? html`<p class="q-sub">경조사를 선택하면 알맞은 주문 방법을 안내해 드립니다.</p>` : ""}
          <div class="sec-gap" style="margin-top:24px;">
            <div class="sec-label" style="justify-content:space-between;">경조사 구분 <small>상황에 따른 상품선택</small></div>
            <div class="occ-stack">
              <button class="intake-card intake-obit" data-occ="obit">
                <span class="lbl"><b>근조 · 부고</b><span>${occSub("obit")}</span></span>
                <span class="occ-right"><span class="ck">✓</span><span class="arrow">›</span></span>
              </button>
              <button class="intake-card intake-wedding" data-occ="wed">
                <span class="lbl"><b>축하 · 행사</b><span>${occSub("wed")}</span></span>
                <span class="occ-right"><span class="ck">✓</span><span class="arrow">›</span></span>
              </button>
            </div>
          </div>
          ${LINK_AUTOFILL_ON ? html`<div class="reveal" data-reveal="url">
            <div class="urlbox">
              <div class="ub-title"><span data-ub-title>부고장 링크가 있으면 붙여 넣어 주세요.</span> <span class="obadge">간편</span></div>
              <p class="ub-desc">링크 하나로 배송지 정보까지 자동으로 입력됩니다.</p>
              <div class="url-row">
                <input type="text" data-url-input placeholder="https:// 부고장 링크 붙여넣기" />
                <button data-url-btn>불러오기</button>
              </div>
              <div class="url-msg" data-url-msg></div>
              <button class="direct-btn" data-direct-btn>링크 없이 직접 작성하기 →</button>
            </div>
          </div>` : ""}
          <div class="reveal" data-reveal="prod">
            <div class="sec-gap" style="margin-top:32px;">
              <div class="sec-label">상품 선택 <small data-prod-hint></small></div>
              <div class="prod-list" data-prod-list></div>
            </div>
          </div>
          <div class="cta-row">
            <button class="btn-next" data-next="1" disabled>다음</button>
          </div>
        </section>

        <!-- STEP 2 · 배송지 -->
        <section class="panel" data-panel="2">
          <h2 class="q">배송지 정보 입력</h2>
          <p class="q-sub">화환을 배송할 장소와 일시를 입력해 주세요.</p>
          <div class="sec-gap">
            <div class="ofield">
              <label>배송지 주소${LINK_AUTOFILL_ON ? html` <span class="auto-chip" data-auto-chip>링크에서 자동입력</span>` : ""}</label>
              <div class="addr-row">
                <input type="text" data-f-addr placeholder="장례식장 · 예식장 주소를 입력해 주세요" />
                <button type="button" class="addr-find" data-addr-find hidden>주소검색</button>
              </div>
              <p class="deliv-fee-note" data-deliv-fee></p>
            </div>
            <div class="grid2">
              <div class="ofield">
                <label>받는분 성함 <span class="side-req" data-side-req hidden>측근 필수</span></label>
                <div class="toname-row">
                  <input type="text" data-f-toname placeholder="예) 故 김○○ · 혼주 김○○" />
                  <!-- 청첩(wed) 전용: 측근(신랑측/신부측) 필수선택 -->
                  <div class="dd side-dd" data-dd-side hidden>
                    <button type="button" class="dd-trigger" aria-haspopup="listbox" aria-expanded="false"></button>
                    <div class="dd-panel" role="listbox"></div>
                  </div>
                </div>
              </div>
              <div class="ofield">
                <label>받는분 연락처 <span class="opt-chip">선택</span></label>
                <input type="text" data-f-tophone placeholder="010-0000-0000 (선택)" inputmode="numeric" />
              </div>
            </div>
          </div>
          <div class="sec-gap">
            <div class="sec-label">배송 일시</div>
            <div class="seg seg--deliv">
              <button data-seg="sched" class="sel">날짜 · 시간 지정</button>
              <button data-seg="imm">즉시배송</button>
            </div>
            <div class="dt-row" data-dt-row>
              <div class="dd datepick" data-dd-date>
                <button type="button" class="dd-trigger" aria-haspopup="dialog" aria-expanded="false"></button>
                <div class="dd-panel cal-panel" role="dialog" aria-label="배송 날짜 선택">
                  <div class="cal-head">
                    <button type="button" class="cal-nav cal-prev" aria-label="이전 월">‹</button>
                    <b class="cal-title"></b>
                    <button type="button" class="cal-nav cal-next" aria-label="다음 월">›</button>
                  </div>
                  <div class="cal-grid"></div>
                  <p class="cal-note">오늘부터 최대 30일까지 예약할 수 있습니다</p>
                </div>
              </div>
              <div class="dd" data-dd-hour>
                <button type="button" class="dd-trigger" aria-haspopup="listbox" aria-expanded="false"></button>
                <div class="dd-panel" role="listbox"></div>
              </div>
              <div class="dd" data-dd-min>
                <button type="button" class="dd-trigger" aria-haspopup="listbox" aria-expanded="false"></button>
                <div class="dd-panel" role="listbox"></div>
              </div>
            </div>
            <div class="imm-note" data-imm-note></div>
            <p class="dt-info" data-dt-info>배송 시간은 <b>09:00 ~ 18:30</b> 사이에서 지정할 수 있습니다</p>
          </div>
          <div class="cta-row">
            <button class="btn-back" data-goto="1">이전</button>
            <button class="btn-next" data-next="2" disabled>다음</button>
          </div>
        </section>

        <!-- STEP 3 · 리본문구 -->
        <section class="panel" data-panel="3">
          <h2 class="q">리본문구 입력</h2>
          <p class="q-sub">왼쪽 리본에는 문구가, 오른쪽 리본에는 보내는분이 표기됩니다.</p>
          <div class="sec-gap">
            <div class="sec-label">리본 문구</div>
            <div class="rib-field">
              <div class="ribbon-wrap">
                <input type="text" data-ribbon-input maxlength="20" placeholder="문구를 직접 입력해 주세요" />
                <span class="cnt num" data-ribbon-cnt>0/20</span>
              </div>
              <button class="pick-btn" data-ribbon-pick type="button">${raw(PICK_SVG)}간편선택</button>
            </div>
            <!-- V16 · 2026-11-11: 리본 문구는 배송이 출발한 뒤에도 바꿀 수 있고 비용은 협의 — '청구될'이 아니라 '생길 수 있어요(금액은 협의)'. 아래 cta-hint 도 같은 말. -->
            <p class="warn-line"><b>배송 시작 후 문구변경 시 비용이 발생할 수 있습니다(금액은 협의).</b> 한 번 더 확인해 주세요.</p>
          </div>
          <div class="sec-gap">
            <div class="sec-label">보내는분</div>
            <div class="rib-field">
              <div class="ribbon-wrap">
                <input type="text" data-sender-input maxlength="30" placeholder="보내는분을 직접 입력해 주세요" />
                <span class="cnt num" data-sender-cnt>0/30</span>
              </div>
              <button class="pick-btn" data-sender-pick type="button">${raw(PICK_SVG)}간편선택</button>
            </div>
            <p class="rib-hint">저장된 프로필에서 불러오거나, 직접 입력할 수 있습니다.</p>
          </div>
          <div class="cta-row">
            <button class="btn-back" data-goto="2">이전</button>
            <button class="btn-next" data-next="3" disabled>다음</button>
          </div>
        </section>

        <!-- STEP 4 · 작성내용 확인 -->
        <section class="panel" data-panel="4">
          <h2 class="q">작성하신 내용을 확인해 주세요</h2>
          <p class="q-sub">잘못된 부분이 있다면 각 항목에서 바로 수정할 수 있습니다.</p>
          <div class="confirm-list" data-cf-list></div>
          <div class="cf-amount" data-cf-pay></div>
          <div class="opt-box">
            <div class="opt-row">
              <div class="ol">주문 담당자<small>주문 처리 상황을 안내받을 담당자입니다</small></div>
              <div class="dd dd--mgr" data-dd-mgr>
                <button type="button" class="dd-trigger" aria-haspopup="listbox" aria-expanded="false"></button>
                <div class="dd-panel" role="listbox"></div>
              </div>
            </div>
            <!-- 배송완료 알림 수신자 — 받는분·보내는분·담당자·추가 수신자를 한 명단으로.
                 누구에게 실제로 가는지 번호까지 보여야 오발송을 주문 전에 잡을 수 있다.
                 행 슬롯은 renderNotifyList()가 채운다(클릭 경로에서만 재렌더 — 입력 포커스 보호).
                 동적 행은 data-nte-* 접두사: 고정 행의 [data-nt] 핸들러와 겹치지 않게. -->
            <!-- 시안 O-07(2026-12-03): 줄마다 상태 꼬리표 · 같은 번호 한 번만 · 0명이면 접수 막힘. 판정은 data/notify-roster.js
                 (관리자 B2B 등록 명단과 같은 식). 0명 이유는 두 곳 — 명단 아래 role=alert 하나(늘 있는 칸 · 안쪽만 넣고 뺀다)와
                 버튼 위 같은 글(live 아님 · 버튼의 aria-describedby). -->
            <div class="nt-extra" data-nt-box>
              <div class="nt-head">
                <div class="ol">배송완료 알림<small>배송이 완료되면 문자로 안내해 드립니다</small></div>
                <span class="nt-count" data-nt-count aria-live="polite"></span>
              </div>
              <div class="nt-rows" data-nt-rows></div>
              <button type="button" class="nt-add" data-nte-add>
                <span class="nt-add__plus">+</span> 수신자 추가 <b data-nte-cnt>(0/${NT_MAX})</b>
              </button>
              <p class="nt-max" data-nte-max hidden>추가 수신자는 최대 ${NT_MAX}명까지 등록할 수 있습니다.</p>
              <p class="nt-note" data-nte-note hidden>이름과 번호가 모두 입력되지 않은 항목은 저장하지 않습니다.</p>
              <p class="nt-why" data-nt-zero role="alert"></p>
            </div>
          </div>
          <p class="nt-why nt-why--cta" id="ord-submit-why" data-submit-why></p>
          <div class="cta-row">
            <button class="btn-back" data-goto="3">이전</button>
            <button class="btn-next" data-submit>주문 접수하기</button>
          </div>
          <p class="cta-hint">배송 시작 후 문구변경 시 비용이 발생할 수 있습니다(금액은 협의) · 문의 ${CS_PHONE}</p>
        </section>

        <!-- 완료 -->
        <section class="panel panel-done" data-panel="done">
          <div class="done-ic">${raw(DONE_SVG)}</div>
          <h2>주문이 접수되었습니다</h2>
          <!-- V22 · 2026-11-11: '배송 시작' 알림은 없다 — 주문은 회사가 확인할 때(주문접수) 맺어지고 그때 T1 주문 접수 알림이 간다.
               4단계 '배송이 끝나면 문자로 알려드려요'는 그대로 둔다(M67). -->
          <p class="d-sub">회사가 주문을 확인하면 주문 접수 알림을 발송해 드립니다.<br />진행 상황은 실시간 주문내역에서 확인할 수 있습니다.</p>
          <div class="done-box" data-done-box></div>
          <div class="done-redirect" data-redirect>
            <p class="done-redirect__label"><b class="num" data-redirect-n>5</b>초 후 <b>실시간 주문내역</b>으로 이동합니다</p>
            <div class="done-progress"><span class="done-progress__fill" data-redirect-bar></span></div>
          </div>
          <div class="done-cta">
            <button class="btn-back" data-done-new>신규 주문 작성하기</button>
            <button class="btn-next" data-done-orders>지금 주문내역 보기</button>
          </div>
        </section>
      </div>
      <div class="o-toast" data-toast></div>
    </div>
  `;
}

export function mount(root, { nav }) {
  const state = {
    step: 1, maxStep: 1,
    occ: null, viaUrl: false,
    product: null, ribbon: "", sender: "",
    addr: "", toName: "", toPhone: "", side: "", // side: 측근(신랑측/신부측) — 청첩 전용 필수
    deliv: "sched", date: "", hour: "09", min: "00",
    /* 주문 담당자 — **Contact.id** 로 기억한다(명세 M01). 예전엔 목록 순번(0·1·2)이라, 주문을 쓰는 사이에
       담당자를 지우거나 순서가 바뀌면 같은 번호에 다른 사람이 앉았다. null 이면 첫 담당자. */
    manager: null,
    notify: { recipient: true, sender: true },
    /* 담당자는 담당자 저장공간(store.contacts)의 수신 설정에서 자동 편입된다.
       이 주문에서만 끈 담당자의 번호(no)를 여기 담는다 — 저장공간 설정은 건드리지 않는다. */
    /* 이 주문에서만 끈 담당자 — **Contact.id** 로 지목한다. `no` 는 조회마다
       배열 인덱스로 파생돼, 담당자 1명을 지우면 다른 사람 알림이 꺼진다. */
    managerOff: new Set(),
    notifyExtra: [], // [{ id, name, phone, on }] — 합동 발송 추가 수신자(최대 NT_MAX)
  };
  let ntSeq = 0;
  /* 데이트피커 선택 범위: 오늘 00:00 ~ +30일. 기본값 = 내일. (in-place 갱신) */
  const dpMin = new Date(); dpMin.setHours(0, 0, 0, 0);
  const dpMax = new Date(dpMin); dpMax.setDate(dpMax.getDate() + 30);
  state.date = fmtYMD(new Date(dpMin.getTime() + 864e5));

  setHTML(root, markup());
  const $ = (s) => qs(root, s);
  const $$ = (s) => qsa(root, s);
  const scrollTop = () => (root.closest(".shell__main") || window).scrollTo({ top: 0, behavior: "smooth" });

  const valid = {
    1: () => !!(state.occ && state.product),
    /* 지역 규칙(구 시스템 503)을 여기서 막는다 — 주소를 다 적고 마지막에 반려되는
       것보다 입력 즉시 막는 편이 낫다. 배송불가 지역이거나, 고른 상품이 그 배송지의
       반입 허용 목록 밖이면 진행할 수 없다(안내만으로는 그냥 넘어가 버린다). */
    2: () => {
      if (!(state.addr && state.toName && (state.deliv !== "sched" || state.date) && (state.occ !== "wed" || state.side))) return false;
      const r = evaluateAddress(state.addr);
      if (r.blocked) return false;
      if (r.allowOnly.length && state.product && !matchesProduct(r.allowOnly, state.product.product)) return false;
      return true;
    },
    3: () => !!(state.ribbon && state.sender),
  };

  /* ── 단계 이동 ── */
  function go(n) {
    state.step = n;
    state.maxStep = Math.max(state.maxStep, n);
    $$("[data-panel]").forEach((p) => p.classList.toggle("on", p.dataset.panel === String(n)));
    $$(".tab").forEach((t) => {
      const s = +t.dataset.tab;
      t.classList.toggle("active", s === n);
      t.classList.toggle("reach", s <= state.maxStep && s !== n);
      t.classList.toggle("complete", s < 4 && valid[s] && valid[s]());
    });
    /* 4단계 진입마다 알림 명단을 다시 그린다 — 받는분·보내는분·담당자 값이
       앞 단계에서 바뀌었을 수 있고, 명단에 실제 번호가 보여야 의미가 있다. */
    if (n === 4) { renderConfirm(); renderNotifyList(); ddMgr.renderTrigger(); }
    scrollTop();
  }
  function refreshCtas() {
    $('[data-next="1"]').disabled = !valid[1]();
    $('[data-next="2"]').disabled = !valid[2]();
    $('[data-next="3"]').disabled = !valid[3]();
    $$(".tab").forEach((t) => {
      const s = +t.dataset.tab;
      if (s < 4 && valid[s]) t.classList.toggle("complete", valid[s]());
    });
  }

  /* ── STEP 1 · 단계적 공개 ── */
  function reveal(name) {
    const el = $(`[data-reveal="${name}"]`);
    if (el.classList.contains("show")) return;
    el.classList.add("show");
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function revealProducts() { reveal("prod"); refreshCtas(); }

  function setOcc(occ) {
    if (state.occ !== occ) {
      state.occ = occ;
      state.product = null;
      state.ribbon = "";
      state.side = "";
      $("[data-ribbon-input]").value = "";
      updateCnt();
      ddSide.renderTrigger();
    }
    $$("[data-occ]").forEach((b) => b.classList.toggle("sel", b.dataset.occ === occ));
    $("[data-prod-hint]").textContent = OCC[occ].label + " 상품";
    /* 링크 상자는 `LINK_AUTOFILL_ON` 일 때만 있다(시안 O-9) — 꺼져 있으면 그리지 않았으니 건드리지 않는다. */
    const ubTitle = $("[data-ub-title]");
    if (ubTitle) ubTitle.textContent = OCC[occ].urlTitle;
    const urlIn = $("[data-url-input]");
    if (urlIn) urlIn.placeholder = OCC[occ].urlPh;
    /* 청첩(wed) 전용: 받는분 성함 우측 측근(신랑측/신부측) 선택 노출 */
    const isWed = occ === "wed";
    $("[data-dd-side]").toggleAttribute("hidden", !isWed);
    $("[data-side-req]").toggleAttribute("hidden", !isWed);
    renderProducts(); refreshCtas();
    /* 링크를 감춘 동안에는 경조사를 고르면 곧바로 상품 목록이 선다('링크 없이 직접 작성하기' 를 거치지 않는다). */
    reveal(LINK_AUTOFILL_ON ? "url" : "prod");
  }
  function renderProducts() {
    if (!state.occ) return;
    setHTML($("[data-prod-list]"), html`
      ${occProducts(state.occ).map((p) => html`
        <button class="prod-row ${state.product && productKey(state.product) === productKey(p) ? "sel" : ""}" data-prod="${productKey(p)}">
          <span class="radio"></span>
          <span class="pi"><b>${p.product}</b><span>${p.category} · 표준 규격 · 당일배송 가능</span></span>
          <span class="pp num">${won(appliedOf(p))}</span>
        </button>
      `)}
    `);
  }
  function onUrlLoad() {
    const url = $("[data-url-input]").value.trim().toLowerCase();
    const msg = $("[data-url-msg]");
    if (!url) { msg.className = "url-msg err"; msg.textContent = "링크를 입력해 주세요."; return; }
    /* 인식은 js/data/order-autofill.js 단일 소스 — 관리자 등록 모달도 같은 파서를 쓴다 */
    const d = parseOrderUrl(url);
    if (d) {
      {
        const occ = d.kind;
        setOcc(occ);
        /* 배송지·받는분·연락처 자동입력 (실 AI 파싱 도입 전 임의값) */
        state.addr = d.addr; state.toName = d.toName; state.toPhone = d.toPhone; state.viaUrl = true;
        $("[data-f-addr]").value = d.addr;
        $("[data-f-toname]").value = d.toName;
        $("[data-f-tophone]").value = d.toPhone;
        $("[data-auto-chip]").classList.add("show");
        renderDelivFeeNote();
        /* 상품 미선택 시 표준 3단화환 기본 선택(데모) */
        if (!state.product) { state.product = occProducts(occ)[0] || null; renderProducts(); }
        msg.className = "url-msg ok";
        msg.textContent = (occ === "obit" ? "부고장" : "청첩장") + "을 확인했습니다. 정보를 자동으로 입력했습니다.";
        if (occ === "obit") {
          /* 부고: 즉시배송 세팅 → 바로 리본문구(STEP 3) 이동 */
          setDeliv("imm");
          refreshCtas();
          showToast("부고장 정보를 성공적으로 불러왔습니다");
          go(3);
        } else {
          /* 청첩: 예식 시간으로 배송일시 세팅 → 측근 선택 위해 배송지(STEP 2) 이동 */
          const base = new Date(dpMin); base.setDate(base.getDate() + d.dayOffset);
          state.date = fmtYMD(base); state.hour = d.hour; state.min = d.min;
          setDeliv("sched");
          dpDate.renderTrigger(); ddHour.renderTrigger(); ddMin.renderTrigger();
          refreshCtas();
          showToast("청첩장 정보를 성공적으로 불러왔습니다");
          go(2);
        }
        return;
      }
    }
    msg.className = "url-msg err";
    msg.textContent = `확인할 수 없는 링크입니다. (데모: ${AUTOFILL_HINT})`;
  }

  /* ── STEP 2 · 배송지 · 일시 ── */
  function onPhone(t) {
    t.value = fmtPhone(t.value);
    state.toPhone = t.value;
    refreshCtas();
  }
  const ddHour = makeDropdown($("[data-dd-hour]"), {
    unit: "시", options: hourOptions,
    get: () => state.hour,
    set: (v) => {
      state.hour = v;
      if (!minOptions(v).includes(state.min)) { state.min = "30"; ddMin.renderTrigger(); }
    },
  });
  const ddMin = makeDropdown($("[data-dd-min]"), {
    unit: "분", options: () => minOptions(state.hour),
    get: () => state.min,
    set: (v) => { state.min = v; },
  });
  const dpDate = makeDatepicker($("[data-dd-date]"), {
    get: () => state.date, set: (v) => { state.date = v; refreshCtas(); },
    min: dpMin, max: dpMax,
  });
  /* 주문 담당자 — 공용 커스텀 드롭다운(id → "이름 · 직위" label 매핑).
     고른 사람이 목록에서 사라졌으면 첫 담당자로 돌아간다 — 4단계에 들어올 때마다 트리거를 다시 그려(go) 접수 전에
     누가 담당자인지 화면에 보이게 한다(조용히 바뀐 채 접수되지 않게). */
  const managerOf = () => {
    const list = store.contactsOf();
    return list.find((c) => c.id === state.manager) || list[0] || null;
  };
  const ddMgr = makeDropdown($("[data-dd-mgr]"), {
    options: () => store.contactsOf().map((c) => c.id),
    get: () => (managerOf() || {}).id || "",
    set: (v) => { state.manager = v; },
    label: (v) => { const c = store.contactsOf().find((x) => x.id === v); return c ? mgrLabel(c) : "담당자 없음"; },
    /* 펼친 목록 — 알림 수신을 꺼 둔 담당자 줄 오른쪽에 '알림 수신 꺼짐'(시안 O07-drop). 후보는 그대로 담당자 전원이다(주문 접수 ·
       취소 안내(T1 · T11)는 수신 설정과 관계없다 · M15). 이스케이프한 HTML 문자열(공용 makeDropdown 약속). */
    optHtml: (v) => {
      const c = store.contactsOf().find((x) => x.id === v);
      const lbl = escapeHtml(c ? mgrLabel(c) : "담당자 없음");
      const off = c && !receivingContacts([c]).length;
      return `<span class="dd-opt__l">${lbl}</span>${off ? ` <span class="dd-opt__r">알림 수신 해제</span>` : ""}`;
    },
  });
  /* 측근(신랑측/신부측) — 청첩 전용 필수선택(빈 값이면 "측근 선택" placeholder) */
  const SIDES = ["신랑측", "신부측"];
  const ddSide = makeDropdown($("[data-dd-side]"), {
    options: () => SIDES,
    get: () => state.side,
    set: (v) => { state.side = v; refreshCtas(); },
    label: (v) => v || "측근 선택",
  });

  /* 안내 토스트(불러오기 결과 등) */
  let toastTimer = null;
  function showToast(text) {
    const el = $("[data-toast]");
    if (!el) return;
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3400);
  }

  function setDeliv(mode) {
    state.deliv = mode;
    $$("[data-seg]").forEach((b) => b.classList.toggle("sel", b.dataset.seg === mode));
    $("[data-dt-row]").classList.toggle("dim", mode !== "sched");
    $("[data-dt-info]").classList.toggle("hide", mode !== "sched");
    if (mode === "imm") applyImmSlot();
    renderDelivNote();
    refreshCtas();
  }
  /* 즉시/익일 빠른배송 선택 시 날짜·시간 픽커를 실제 배송 슬롯으로 동기화:
     영업시간(biz) → 접수시각 + 4시간(분 30분 단위 반올림), 마감(18:30) 초과 시 마감으로 클램프.
       예) 13:23 접수 → 17:30. · 영업 후(afterClose) → 익일 12:30 · 영업 전(beforeOpen) → 당일 12:30. */
  function applyImmSlot() {
    const ph = timePhase(new Date());
    const base = new Date();
    if (ph === "biz") {
      const slot = immBizSlot();
      state.date = fmtYMD(slot);
      state.hour = pad2(slot.getHours());
      state.min = pad2(slot.getMinutes());
      dpDate.renderTrigger(); ddHour.renderTrigger(); ddMin.renderTrigger();
      return;
    }
    if (ph === "afterClose") base.setDate(base.getDate() + 1);
    state.date = fmtYMD(base);
    state.hour = pad2(IMM_NEXT.h);
    state.min = pad2(IMM_NEXT.m);
    dpDate.renderTrigger(); ddHour.renderTrigger(); ddMin.renderTrigger();
  }
  /* 선택한 배송 모드의 안내문구 (모드·시간대별) */
  function renderDelivNote() {
    const note = $("[data-imm-note]");
    const ph = timePhase(new Date());
    let lines = [], tone = "ok";
    if (state.deliv === "imm") {
      /* '목표' 말로 적는다(T10 · T25 · 2026-11-11 — 배송 시각은 목표이며 보장하지 않는다). 영업시간 접수에
         '접수 뒤 약 4시간'만 적으면 마감 4시간 전 뒤 접수가 마감으로 당겨지는 것(immBizSlot)과 어긋나 '늦어도'
         마감 시각을 함께 적는다. 영업 뒤의 옛 '다음 날 오전'은 실제 자동입력 시각(IMM_NEXT)과 달랐다. */
      const next = koClock(IMM_NEXT.h, IMM_NEXT.m);
      if (ph === "afterClose") lines = [`오늘 영업시간이 종료되어 익일 ${next}경 도착을 목표로 합니다.`];
      else if (ph === "beforeOpen") lines = [`영업 시작(${hhmm(BIZ.openH, 0)}) 후 순차적으로 배송하여 오늘 ${next}경 도착을 목표로 합니다.`];
      else {
        const d = immBizSlot();
        lines = [`영업시간에 접수한 주문은 오늘 ${hhmm(d.getHours(), d.getMinutes())}경 도착을 목표로 합니다(접수 후 약 ${IMM_HOURS}시간 · 늦어도 ${hhmm(BIZ.closeH, BIZ.closeM)}).`];
      }
    }
    if (!lines.length) { note.classList.remove("show"); setHTML(note, ""); return; }
    note.className = `imm-note imm-note--${tone} show`;
    setHTML(note, html`${lines.map((l, i) => html`<span class="imm-note__line ${i ? "is-sub" : ""}">${l}</span>`)}`);
  }
  /* 시간대에 따라 즉시배송 라벨을 전환한다 (1분 주기).
     영업시간(09:00~18:30)에는 '즉시배송', 마감 후에는 '익일 빠른배송' — 같은 버튼이고
     접수 시각에 따라 실제 배송 슬롯이 달라진다는 사실을 라벨로 알린다.
     ※ 긴급배송·야간배송은 요금·가용성 정책이 확정되지 않아 제거했다(구 시스템에도 없던 옵션). */
  function applyBizRule() {
    const ph = timePhase(new Date());
    $('[data-seg="imm"]').textContent = ph === "afterClose" ? "익일 빠른배송" : "즉시배송";
    if (state.deliv === "imm") applyImmSlot();
    renderDelivNote();
  }

  /* ── STEP 3 · 리본문구 · 보내는분 (텍스트 입력 + 간편선택 모달) ── */
  function updateCnt() { $("[data-ribbon-cnt]").textContent = $("[data-ribbon-input]").value.length + "/20"; }
  function updateSenderCnt() { $("[data-sender-cnt]").textContent = $("[data-sender-input]").value.length + "/30"; }

  let pickModal = null;
  const closePick = () => { if (pickModal) { pickModal.close(); pickModal = null; } };

  /* 리본 문구 간편선택 — 추천 문구 가이드(직접입력과 병행). 공용 다이얼로그 규격(util/dialog.js)이고
     2026-09-26 에 옮겼다 — 예전엔 simpleModal 에 손수 짠 본문이라 제목·버튼 규격이 관리자 다이얼로그와 달랐다.
     칩은 **누르면 바로 채우고 닫는** 동작 버튼이다(선택 목록이 아니라 role=radio 를 달지 않는다). */
  function openRibbonPick() {
    closePick();
    pickModal = openDialog({
      eyebrow: "리본 문구",
      title: "추천 문구 선택",
      width: 480,
      panelClass: "modal-panel--pick",
      bodyClass: "dlg-body--sections",
      body: html`
        <p class="dlg-desc">선택하면 입력란에 자동 입력되며, 이후 자유롭게 수정할 수 있습니다.</p>
        ${RIBBON_GROUPS.map((g) => html`
          <section class="pick-group">
            ${dlgRule({ t: g.group })}
            <div class="pick-opts">
              ${g.phrases.map((ph) => html`<button class="pick-opt ${state.ribbon === ph ? "sel" : ""}" type="button"
                data-pick-phrase="${ph}" aria-current="${state.ribbon === ph ? "true" : "false"}">${ph}</button>`)}
            </div>
          </section>`)}`,
      hint: "리본 문구는 20자까지 입력할 수 있습니다",
      actions: html`<button class="hm-btn hm-btn--secondary" data-action="close">닫기</button>`,
      onClose: () => { pickModal = null; },
    });
    on(pickModal.panel, "click", "[data-pick-phrase]", (e, t) => {
      state.ribbon = t.dataset.pickPhrase;
      $("[data-ribbon-input]").value = state.ribbon;
      updateCnt(); refreshCtas(); closePick();
    });
  }

  /* 보내는분 간편선택 — 저장된 발송 프로필에서 불러오기(직접입력과 병행).
     관리자 B2B 등록 모달의 '발송 프로필' 과 **같은 행 목록**(openRowPicker)이다 — 화살표로 옮기고
     '불러오기' 로 확정한다. 로그인 거래처의 프로필만 보인다(store.profilesOf). */
  function openSenderPick() {
    closePick();
    const profiles = store.profilesOf();
    const cur = profiles.find((p) => senderTextOf(p) === state.sender);
    pickModal = openRowPicker({
      eyebrow: "발송 프로필",
      title: "리본 보내는분 명의",
      width: 500,
      listH: 272,
      rows: profiles.map((p) => ({ v: p.id, name: senderTextOf(p), sub: `${p.name} · ${p.role}`, meta: p.phone || "" })),
      current: cur ? cur.id : "",
      confirmLabel: "불러오기",
      hint: "선택한 명의가 보내는분 항목에 입력됩니다",
      empty: "저장된 발송 프로필이 없습니다.",
      after: html`<div class="dlg-after"><button type="button" class="dlg-minibtn" data-action="new-profile">＋ 신규 명의 등록하기</button></div>`,
      onPick: (v) => {
        const pf = profiles.find((x) => x.id === v);
        state.sender = senderTextOf(pf);
        $("[data-sender-input]").value = state.sender;
        updateSenderCnt(); refreshCtas();
        return false; /* 토스트 없이 닫기만 — 칸이 채워진 것이 곧 결과다 */
      },
      onClose: () => { pickModal = null; },
    });
    on(pickModal.panel, "click", "[data-action='new-profile']", () => { closePick(); nav("#/app/profile"); });
  }

  /* ── STEP 4 · 확인 · 접수 ── */
  function dateLabel() {
    if (state.deliv === "sched") {
      const d = new Date(state.date + "T00:00:00");
      return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]}) ${state.hour}:${state.min}`;
    }
    const ph = timePhase(new Date()); // imm
    if (ph === "afterClose") {
      const t = new Date(); t.setDate(t.getDate() + 1);
      return `익일 빠른배송 · ${t.getMonth() + 1}월 ${t.getDate()}일 (${DOW[t.getDay()]}) ${hhmm(IMM_NEXT.h, IMM_NEXT.m)}`;
    }
    if (ph === "beforeOpen") return `즉시배송 · 오늘 ${hhmm(IMM_NEXT.h, IMM_NEXT.m)}`;
    return `즉시배송 · 오늘 ${state.hour}:${state.min}`;
  }
  /* 주문 접수 확인 창(시안 'K-02 주문 접수 확인 창' 2026-11-11 · 요청서 K-2 · 명세 3.2 — 전자상거래법 제17조 제6항 · 약관 제26조 제4항).
     960px 두 칸 — 왼쪽 '접수 내용' 여섯 줄(창이 묻는 '이대로' 를 먼저 본다), 오른쪽 '주문 전에 확인해 주세요' 세 묶음(물릴 수 없음과 그 예외 ·
     고치거나 취소하는 길 · 취소 수수료)과 확인 체크 하나. 읽는 순서 = 내용 → 조건 → 체크 → 버튼. 창 폭이 1040px 아래면 480 한 칸으로 접는다(order.css).
     체크는 창을 열 때마다 꺼진 채로 시작하고, 켜기 전에는 '주문 접수하기' 가 잠기고 푸터가 빨간 글씨로 이유를 말한다(공용 다이얼로그 규격 '푸터 힌트').
     ⚠️ 확인한 사실(시각)을 주문에 남기지 않는다 — 운영자가 아직 정하지 않았다(시안 '운영자 확인' · 명세 3.2). 정하면 createOrder 의 레코드에 더한다.
     ⚠️ 거래 조건(물리는 방법·기한 · 불만·분쟁 처리)은 창에 다시 적지 않고 '이용약관 전문'(읽는 화면 #/legal/terms · 새 창)으로 보낸다 — 시안. */
  const SUBMIT_HINT_OFF = "안내를 확인하고 체크해야 접수할 수 있습니다";
  const SUBMIT_HINT_ON = "리본 문구와 보내는분을 한 번 더 확인하세요";
  let submitModal = null;
  let submitSeq = 0; /* 푸터 이유 문장 id — 체크의 aria-describedby 가 가리킨다 */
  function openSubmitConfirm() {
    if (submitModal) return;
    /* 접수 게이트: 미완료·무효 스텝이 있으면(예: 청첩 측근 미선택, 상품 미선택) 접수를 막고
       해당 스텝으로 이동 + 안내. 비정상 경로(탭 점프 등)로 무효 접수/크래시 방지. */
    for (const s of [1, 2, 3]) {
      if (!valid[s]()) {
        go(s);
        showToast(s === 2 && state.occ === "wed" && !state.side
          ? "신랑측/신부측 측근을 선택해 주세요"
          : "필수 항목을 모두 입력해 주세요");
        return;
      }
    }
    /* 그 배송일의 달로 주문을 받을 수 없으면(명세서 발행이 지난 거래 없는 달 · 잠긴 달 — 2026-10-16 사용자 답 3) 접수하지 않고
       배송 단계로 돌려보낸다. 판정·문구는 util/settlement `intakeBlockOf`(이유는 규칙 모듈 상수)다. 이 화면은 오늘~30일 뒤만
       고르게 하므로 평소엔 걸리지 않는다 — 날짜 제한이 바뀌어도 이 문이 지킨다. */
    const blk = intakeBlockOf(currentClient(), deliverAtOf(), new Date());
    if (blk) { go(2); showToast(blk.reason); return; }
    /* 배송완료 알림을 받을 번호가 0명이면 창을 열지 않는다(시안 O-07 · M03 · 서버 422 ORDER_NO_NOTIFY_RECIPIENT). 버튼이 잠겨 평소엔
       여기 오지 않는다 — 다른 길로 와도 막고 명단으로 데려간다. 그래서 확인 창의 체크 이유와 순서가 겹치지 않는다. */
    if (!portalRoster().count) { focusRoster(); return; }
    const mgr = managerOf();
    /* 접수하면 포털에서 직접 고칠 수 없다 — 그래서 확인 창이 접수 내용을 **다시 보여 준다**(2026-09-26, 공용 다이얼로그로 옮기며 —
       예전엔 상품·금액 한 줄만 보여 줘 마지막 확인이 이름뿐이었다). 캡션은 K-02 에서 '접수한 뒤에는 포털에서 직접 고칠 수 없어요' 로
       바꿨다 — 오른쪽 '출발하기 전에 알려 주면 고칠 수 있음' 과 부딪히지 않게(예전 '리본 문구·보내는분을 고칠 수 없어요'). */
    const val = (v, cls = "") => html`<span class="dlg-val ${cls}">${v || "-"}</span>`;
    const ext = (size) => icon("external-link", { size, cls: "site-ext" });
    let ack = false;
    submitModal = openDialog({
      eyebrow: state.product.product,
      title: "이대로 주문을 접수하시겠습니까?",
      width: 960,
      panelClass: "modal-panel--ordsubmit",
      bodyClass: "ordsub",
      body: html`
        <section class="ordsub__col">
          ${dlgRule({ t: "접수 내용", cap: "접수 후에는 포털에서 직접 수정할 수 없습니다" })}
          <div class="dlg-rows">
            ${dlgRow({ k: "주문 금액", v: val(won(amountOf(state.product, state.addr)), "dlg-val--won") })}
            ${dlgRow({ k: "배송", v: val(dateLabel()) })}
            ${dlgRow({ k: "배송지", top: true, v: val(state.addr) })}
            ${dlgRow({ k: "받는분", v: val(state.toName) })}
            ${dlgRow({ k: "리본 문구", top: true, v: val(state.ribbon) })}
            ${dlgRow({ k: "보내는분", top: true, v: val(state.sender) })}
            ${/* 시안 K-02 합본 프레임이 그리고 O-7 때로 미룬 두 줄(2026-12-03 이식) — 접수 전 마지막으로 누가 주문 담당자이고 몇 명이 알림을 받는지 */ ""}
            ${dlgRow({ k: "주문 담당자", v: val(mgr ? mgrLabel(mgr) : "") })}
            ${dlgRow({ k: "배송완료 알림", v: val(notifyCountText(portalRoster().count)) })}
          </div>
        </section>
        <section class="ordsub__col">
          ${/* 이용약관 읽는 화면을 새 창으로 — 쓰던 주문과 이 창이 그대로 남는다. ⚠️ rel="opener": 데모 로그인이 sessionStorage 라 크롬은
               opener 없이 연 새 창에 넘기지 않아 읽는 화면이 '로그인' 만 보인다(포털 메뉴 아래 두 링크와 같은 까닭 — util/site-info-ui.js 머리). */ ""}
          ${dlgRule({ t: "주문 전에 확인해 주세요", cap: html`<a class="ordsub-terms" href="#/legal/terms" target="_blank" rel="opener" aria-label="이용약관 전문 (새 창)">이용약관 전문${ext(11)}</a>` })}
          <div class="ordsub-info">
            <div class="ordsub-grp">
              <p class="ordsub-grp__t">접수 후에는 청약철회가 제한됩니다</p>
              <p class="ordsub-grp__p">주문 접수 후 제작하는 상품으로, 시간이 경과하면 재판매할 수 없습니다. 따라서 전자상거래법에 따라 청약철회가 제한됩니다.</p>
              <p class="ordsub-grp__p ordsub-grp__p--but"><b>다만</b> 수령한 상품이 안내나 주문 내용과 다르면 청약을 철회할 수 있습니다(수령일부터 3개월, 그 사실을 안 날부터 30일 이내).</p>
            </div>
            <p class="ordsub-line"><b>수정하거나 취소하려면</b> 배송이 출발하기 전에 카카오톡 채널 <a class="ordsub-kakao" href="${CS_KAKAO_URL}" target="_blank" rel="noopener" aria-label="${`카카오톡 채널 ${CS_KAKAO_NAME} 1:1 채팅 (새 창)`}">${CS_KAKAO_NAME}${ext(10)}</a> 또는 고객센터 <b class="ordsub-num">${CS_PHONE}</b>로 문의해 주세요. 리본 문구는 출발 후에도 변경할 수 있습니다(비용은 협의).</p>
            <p class="ordsub-line ordsub-line--last"><b>취소 수수료</b>는 제작·배송이 진행된 정도에 따라 0원부터 주문 금액까지입니다. 상품 품절이나 업체 사정으로 취소하면 부과하지 않습니다. 배송이 완료된 주문은 취소할 수 없습니다.</p>
          </div>
          <button type="button" class="dlg-check" role="checkbox" aria-checked="false" data-action="ack-submit">
            <span class="dlg-check__box" aria-hidden="true"></span>
            <span>주문 제작 상품으로 접수 후 청약철회가 제한된다는 점과 취소 수수료 안내를 확인했습니다</span>
          </button>
        </section>`,
      hint: SUBMIT_HINT_OFF,
      hintBlock: true,
      actions: dlgActions({ cancel: "돌아가기", ok: "주문 접수하기", disabled: true }),
      onClose: () => { submitModal = null; },
    });
    const p = submitModal.panel;
    const chk = qs(p, "[data-action='ack-submit']");
    const okBtn = qs(p, "[data-action='ok']");
    /* 체크는 푸터 이유 문장으로 설명된다(시안 aria-describedby) — 켜고 끌 때 그 문장이 바뀐다. */
    const hintEl = qs(p, "[data-slot='dlghint']");
    hintEl.id = `ordsub-hint-${++submitSeq}`;
    chk.setAttribute("aria-describedby", hintEl.id);
    /* 다시 그리지 않고 클래스·aria 만 바꾼다 — 누른 체크에 초점이 남는다(동의 창 terms-dialog 와 같은 수법). */
    on(p, "click", "[data-action='ack-submit']", () => {
      ack = !ack;
      chk.classList.toggle("is-on", ack);
      chk.setAttribute("aria-checked", ack ? "true" : "false");
      okBtn.disabled = !ack;
      submitModal.setHint(ack ? SUBMIT_HINT_ON : SUBMIT_HINT_OFF, !ack);
    });
    /* 누른 채 둔 Enter 의 자동 반복은 버린다 — 버튼은 Enter keydown 마다 눌려 꾹 누르면 반복마다 켜졌다 꺼졌다 한다
       (동의 창과 같은 막기 · 떼었다 누르면 그대로 먹힌다 · Space 는 뗄 때 한 번이라 해당 없다). */
    on(p, "keydown", "[data-action='ack-submit']", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
    on(p, "click", "[data-action='ok']", () => {
      if (!ack) return;
      submitModal.close();
      submit();
    });
  }

  /* 접수 완료 후 프로그래스바(n초) → 실시간 주문내역 자동 이동. */
  const REDIRECT_SEC = 5;
  let redirectTimer = null, redirectTick = null;
  function cancelRedirect() {
    if (redirectTimer) { clearTimeout(redirectTimer); redirectTimer = null; }
    if (redirectTick) { clearInterval(redirectTick); redirectTick = null; }
  }
  function startRedirect() {
    cancelRedirect();
    const bar = $("[data-redirect-bar]"), nEl = $("[data-redirect-n]");
    let remain = REDIRECT_SEC;
    if (nEl) nEl.textContent = String(remain);
    if (bar) {
      bar.style.transition = "none"; bar.style.width = "0%";
      void bar.offsetWidth; // reflow → 0%에서 트랜지션 시작
      bar.style.transition = `width ${REDIRECT_SEC}s linear`;
      bar.style.width = "100%";
    }
    redirectTick = setInterval(() => {
      remain -= 1;
      if (nEl) nEl.textContent = String(Math.max(0, remain));
      if (remain <= 0) { clearInterval(redirectTick); redirectTick = null; }
    }, 1000);
    redirectTimer = setTimeout(() => { cancelRedirect(); nav("#/app/orders"); }, REDIRECT_SEC * 1000);
  }

  /* 배송지에 따른 추가 배송비 안내(STEP2). 해당 지역이면 노출, 아니면 숨김. */
  function renderDelivFeeNote() {
    const el = $("[data-deliv-fee]");
    if (!el) return;
    /* 한 주소에 세 가지 규칙이 동시에 걸릴 수 있다 — 배송불가 / 반입 가능 상품 제한 /
       추가 배송비. 우선순위대로 한 번에 판정해 붙여 보여준다(intake-rules). */
    const r = evaluateAddress(state.addr);
    let tone = "";
    /* 문장은 intake-rules `regionSentences` 한 곳에서 짓는다(관리자 '주소로 미리 확인' 과 같은 글). 추가 배송비 줄은 금액에 더하는
       값으로 말한다 — '추가 배송비를 더하지 않음' 거래처는 더하지 않으므로(feeOf 의 fee 0) 그 줄을 내지 않는다(대신할 문구는
       포털 요청서 몫이라 넣지 않았다 · 시안 A-12 · 명세 3.2). 배송 불가 · 반입 제한 줄은 그대로다. */
    const lines = regionSentences(r, r.blocked ? null : feeOf(state.addr));
    if (r.blocked) {
      tone = "deliv-fee-note--block";
    } else {
      /* 이미 고른 상품이 허용 목록 밖이면 그 사실을 분명히 알린다 — 상품은 1단계에서
         골랐고 주소는 2단계라 순서상 뒤늦게 드러난다. */
      if (r.allowOnly.length && state.product && !matchesProduct(r.allowOnly, state.product.product)) {
        lines.push(`선택한 상품(${state.product.product})은 이 배송지에 반입할 수 없습니다. 상품을 다시 선택해 주세요.`);
        tone = "deliv-fee-note--block";
      }
    }
    if (!lines.length) { el.textContent = ""; el.className = "deliv-fee-note"; return; }
    el.className = `deliv-fee-note show ${tone}`.trim();
    el.textContent = lines.join(" ");
  }

  /* ── 배송완료 알림 명단(시안 O-07 · 2026-12-03 · 명세 3.2 · 5.3 'T2 발송 규칙' · M48 · M49 · M03) ──────────────────
     판정은 data/notify-roster.js `rosterStates` 하나다(관리자 B2B 등록 명단 `rosterOf` 와 같은 식) — 4단계 명단 꼬리표 · 머리 숫자 ·
     확인 목록 요약 · 확인 창 · 완료 화면 · 0명 막힘 · 저장(notifySnapshot)이 모두 portalRoster() 를 본다.
     줄 순서(= 같은 번호의 대표를 고르는 순서): 받는분 → 보내는분 → 자동 담당자(수신 ON) → 추가 수신자.
     행 슬롯은 추가 · 삭제 · 4단계 진입(클릭 경로)에서만 다시 그린다 — 입력 · 스위치는 syncRoster() 가 제자리에서 고친다(커서 · 초점 보호). */
  const findExtra = (id) => state.notifyExtra.find((r) => r.id === id);
  /* 형식 오류 줄은 그 연락처 칸을 떠난 뒤부터 보인다(입력 중 '010' 단계마다 오류가 서지 않게 — 작은 창 '오류 줄은 칸을 수정한 뒤부터' 와 같은 생각).
     칸에 다시 입력하면 걷고, 떠날 때 다시 판정한다. */
  const errShown = new Set();

  /* 발송인 프로필에 저장된 번호 — 프로필은 언제든 꺼내 쓰는 값이라 주문 시 여기서 당겨온다. */
  const senderPhone = () => {
    const p = store.profilesOf().find((x) => senderTextOf(x) === state.sender);
    return p ? p.phone : "";
  };
  /* 담당자 저장공간에서 수신함으로 설정된 담당자 — 주문서에 자동 편입된다. */
  const autoManagers = () => receivingContacts(store.contactsOf());
  /* 명단 줄의 사람 이름 — 담당자는 '이름 직위'(시안 '할다운 비서'). 같은 번호 꼬리표('… 줄과 같은 번호')도 이 이름을 부른다. */
  const ctName = (c) => [c.name, c.role].filter(Boolean).join(" ");

  function portalRoster() {
    return rosterStates([
      { key: "recipient", kind: "받는분", name: state.toName, phone: state.toPhone, on: state.notify.recipient },
      { key: "sender", kind: "보내는분", name: state.sender, phone: senderPhone(), on: state.notify.sender },
      ...autoManagers().map((c) => ({ key: `ct:${c.id}`, kind: "담당자", name: ctName(c), phone: c.phone, on: !state.managerOff.has(c.id), contact: c })),
      ...state.notifyExtra.map((x) => ({ key: `x:${x.id}`, kind: "추가 수신자", name: x.name.trim(), phone: x.phone, on: x.on, extra: x })),
    ]);
  }

  /* 고정 줄(받는분 · 보내는분 · 자동 담당자) — 이름 위 · 번호(없으면 '번호 없음') 아래 두 줄 · 꼬리표 · 스위치.
     스위치 이름은 사람만 부르고(상태는 aria-checked · 이유는 꼬리표를 aria-describedby 로) 토글해도 바뀌지 않는다. */
  const fixedRow = (key, kindLabel, name, phone, attr) => {
    const tid = `nt-tag-${key.replace(/[^\w-]/g, "-")}`;
    return html`
    <div class="nt-row nt-row--fixed" data-ntr="${key}">
      <span class="nt-kind">${kindLabel}</span>
      <span class="nt-who"><b>${name || "미입력"}</b><span>${String(phone || "").trim() || "번호 없음"}</span></span>
      <span class="nt-tag" data-ntr-tag id="${tid}"></span>
      <button type="button" class="toggle" role="switch" aria-checked="false" ${raw(attr)}
              aria-label="${`${kindLabel === "담당자(자동)" ? "담당자" : kindLabel} ${name || ""} 배송완료 알림 수신`}" aria-describedby="${tid}">
        <span class="toggle__knob"></span>
      </button>
    </div>`;
  };
  const delName = (x) => `${x.name.trim() || "추가 수신자"} 삭제`;
  const togName = (x) => `${x.name.trim() || "추가 수신자"} 배송완료 알림 수신`;

  function renderNotifyList() {
    setHTML($("[data-nt-rows]"), html`
      ${fixedRow("recipient", "받는분", state.toName, state.toPhone, `data-nt="recipient"`)}
      ${fixedRow("sender", "보내는분", state.sender, senderPhone(), `data-nt="sender"`)}
      ${autoManagers().map((c) => fixedRow(`ct:${c.id}`, "담당자(자동)", ctName(c), c.phone, `data-ntm="${escapeHtml(c.id)}"`))}
      ${state.notifyExtra.map((r) => html`
        <div class="nt-row nt-row--x" data-nte-row="${r.id}" data-ntr="x:${r.id}">
          <span class="nt-kind">추가 수신자</span>
          <input class="nt-in nt-in--name" type="text" maxlength="20" data-nte-name data-nte-id="${r.id}"
                 value="${r.name}" placeholder="이름 (예: 김과장)" aria-label="추가 수신자 이름" />
          <input class="nt-in nt-in--phone" type="text" inputmode="numeric" data-nte-phone data-nte-id="${r.id}"
                 value="${r.phone}" placeholder="010-0000-0000" aria-label="추가 수신자 연락처" aria-describedby="nt-err-${r.id}" />
          <span class="nt-tag" data-ntr-tag id="nt-tag-x-${r.id}"></span>
          <button type="button" class="toggle" role="switch" aria-checked="false"
                  data-nte-toggle data-nte-id="${r.id}" aria-label="${togName(r)}" aria-describedby="${`nt-tag-x-${r.id} nt-err-${r.id}`}">
            <span class="toggle__knob"></span>
          </button>
          <button type="button" class="nt-del" data-nte-del data-nte-id="${r.id}" aria-label="${delName(r)}">${raw(TRASH_SVG)}</button>
          <p class="nt-err" data-nt-err id="nt-err-${r.id}"></p>
        </div>
      `)}
    `);
    syncAddBtn();
    syncRoster();
  }
  /* 하위호환 별칭 — 추가·삭제 경로가 부르던 이름. */
  const renderNotifyExtra = renderNotifyList;
  /* 카운터·비활성은 DOM 직접 조작 — 행 슬롯은 건드리지 않는다. */
  function syncAddBtn() {
    const n = state.notifyExtra.length;
    const full = n >= NT_MAX;
    const cnt = $("[data-nte-cnt]"); if (cnt) cnt.textContent = `(${n}/${NT_MAX})`;
    const add = $("[data-nte-add]"); if (add) add.disabled = full;
    const max = $("[data-nte-max]"); if (max) max.toggleAttribute("hidden", !full);
    const note = $("[data-nte-note]"); if (note) note.toggleAttribute("hidden", !n);
  }

  const ZERO_WHY = `${ZERO_NOTIFY}.`; /* 포털 이유 줄은 홀로 선 완결 문장이라 끝 마침표(시안 · 요청서 · 명세 3.2 — 관리자 푸터 글은 그대로) */
  const zeroWhyBody = () => html`${icon("alert-triangle", { size: 15, cls: "nt-why__ic" })}<span>${ZERO_WHY}</span>`;
  const setIf = (el, name, v) => { if (el && el.getAttribute(name) !== v) el.setAttribute(name, v); };
  const textIf = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };

  /* 명단 제자리 갱신 — 다시 그리지 않고 줄마다 꼬리표 · 흐림 · 스위치 상태 · 형식 오류 줄, 머리 숫자, 확인 목록 요약, 0명 막힘을 고친다.
     글 · 속성은 바뀔 때만 쓴다(머리 숫자 · 0명 이유는 live 칸이라 같은 글을 다시 쓰면 되풀이해 읽힌다). 입력 칸의 값은 건드리지 않는다.
     같은 번호 판정은 다른 줄의 입력으로도 바뀌므로 줄 전부를 훑는다. */
  function syncRoster() {
    const R = portalRoster();
    R.rows.forEach((r) => {
      const row = $(`[data-ntr="${r.key}"]`);
      if (!row) return;
      const lock = rosterUnsendable(r);
      /* 보낼 수 없는 줄(번호 없음 · 형식 오류)의 스위치는 꺼진 모양으로 잠근다(시안 O07-nonum) — 그래도 저장하는 on 은 사람의 의사 그대로다
         (명세 5.3 규칙 2 · false 로 굳히지 않는다 · 번호가 생기면 잠금이 풀리고 원래 값이 다시 보인다). */
      const sw = qs(row, ".toggle");
      if (sw) {
        setIf(sw, "aria-checked", !lock && r.on ? "true" : "false");
        if (lock) setIf(sw, "aria-disabled", "true"); else if (sw.hasAttribute("aria-disabled")) sw.removeAttribute("aria-disabled");
      }
      /* 추가 수신자의 형식 오류는 꼬리표 대신 줄 아래 오류 한 줄(시안 O07-extra) — 칸을 떠난 뒤부터. */
      const badX = r.extra && r.st === "BAD";
      const tagText = badX ? "" : rosterNote(r, { send: "발송" });
      const tag = qs(row, "[data-ntr-tag]");
      textIf(tag, tagText);
      if (tag) tag.className = `nt-tag${r.st === "SEND" ? " is-send" : r.st === "DUP" ? " is-dup" : ""}`;
      row.classList.toggle("is-dim", r.st === "NONUM" || r.st === "BAD" || r.st === "OFF");
      if (r.extra) {
        const showErr = badX && errShown.has(r.extra.id);
        /* 글은 관리자 명단 창과 같은 BAD_PHONE_TEXT(notify-roster.js 한 곳 — 브리프 '관리자 명단 창에 같은 뜻의 문장이 있으면 그 문장'). */
        textIf(qs(row, "[data-nt-err]"), showErr ? BAD_PHONE_TEXT : "");
        const ph = qs(row, "[data-nte-phone]");
        setIf(ph, "aria-invalid", showErr ? "true" : "false");
      }
    });
    const zero = !R.count;
    const cnt = $("[data-nt-count]");
    textIf(cnt, notifyCountText(R.count));
    if (cnt) cnt.classList.toggle("is-zero", zero);
    textIf($("[data-cf-notify]"), notifyCountText(R.count)); // go(4) 전에는 아직 없다
    const box = $("[data-nt-box]"); if (box) box.classList.toggle("is-zero", zero);
    const z = $("[data-nt-zero]"), w = $("[data-submit-why]");
    if (zero) { if (z) putIfChanged(z, zeroWhyBody()); if (w) putIfChanged(w, zeroWhyBody()); }
    else { if (z && z.childNodes.length) z.replaceChildren(); if (w && w.childNodes.length) w.replaceChildren(); }
    /* 접수 버튼은 aria-disabled(초점은 간다) — 누르면 명단으로 데려간다. 이유는 버튼 위 줄을 aria-describedby 로 잇는다. */
    const sb = $("[data-submit]");
    if (sb) {
      if (zero) { setIf(sb, "aria-disabled", "true"); setIf(sb, "aria-describedby", "ord-submit-why"); }
      else { sb.removeAttribute("aria-disabled"); sb.removeAttribute("aria-describedby"); }
    }
    return R;
  }
  /* 0명으로 막혔을 때 — 명단으로 굴리고 첫 조작(켤 수 있는 첫 스위치 → '수신자 추가' → 첫 스위치)에 초점. 토스트는 띄우지 않는다(이유가 이미 두 곳에 있다). */
  function focusRoster() {
    const box = $("[data-nt-box]");
    if (!box) return;
    const sws = qsa(box, ".toggle");
    const add = $("[data-nte-add]");
    const target = sws.find((s) => s.getAttribute("aria-disabled") !== "true") || (add && !add.disabled ? add : null) || sws[0];
    box.scrollIntoView({ block: "center", behavior: "smooth" });
    if (target) target.focus({ preventScroll: true });
  }

  /* 확인 목록 · 완료 화면의 '발송 안 함' 줄 — 보낼 수 없는 줄(번호 없음 · 형식 오류)을 '{줄 이름} {이름}' 으로 잇고 이유는 괄호로.
     이유가 모두 같으면 끝에 한 번, 섞이면 줄마다(시안 O07-done '받는분 故 김예시 · 보내는분 예시상사 임직원 일동(번호 없음)'). */
  function unsentLine(R) {
    const list = R.rows.filter(rosterUnsendable);
    if (!list.length) return "";
    const who = (r) => `${r.kind} ${r.name || ""}`.trim();
    const whys = new Set(list.map(unsentWhy));
    return whys.size === 1
      ? `${list.map(who).join(" · ")}(${[...whys][0]})`
      : list.map((r) => `${who(r)}(${unsentWhy(r)})`).join(" · ");
  }
  /* 완료 화면의 작은 줄 — 실제로 알림이 가는 사람(서로 다른 번호마다 한 줄 · 시안 O07-done 은 이름만). 이름 없는 추가 수신자는 번호. */
  const sendingNames = (R) => rosterSending(R).map((r) => r.name || String(r.phone || "").trim()).join(" · ");

  function renderConfirm() {
    const p = state.product;
    if (!p) return; // 상품 미선택 방어(경조사 전환 후 탭 점프 등 비정상 경로)
    const df = feeOf(state.addr); // 배송지 추가 배송비(더하지 않는 거래처는 0 — 내역 줄도 그리지 않는다)
    setHTML($("[data-cf-list]"), html`
      <div class="cf-row"><span class="cl">선택상품</span>
        <span class="cv">${p.product}</span>
        <button class="edit" data-goto="1">변경</button></div>
      <div class="cf-row"><span class="cl">배송지</span>
        <span class="cv">${state.addr}</span>
        <button class="edit" data-goto="2">변경</button></div>
      <div class="cf-row"><span class="cl">받는분</span>
        <span class="cv">${state.toName}${state.occ === "wed" && state.side ? ` (${state.side})` : ""}${state.toPhone ? ` · ${state.toPhone}` : ""}</span>
        <button class="edit" data-goto="2">변경</button></div>
      <div class="cf-row"><span class="cl">배송 일시</span>
        <span class="cv">${dateLabel()}</span>
        <button class="edit" data-goto="2">변경</button></div>
      <div class="cf-row"><span class="cl">리본문구</span>
        <span class="cv">${state.ribbon}</span>
        <button class="edit" data-goto="3">변경</button></div>
      <div class="cf-row"><span class="cl">보내는분</span>
        <span class="cv">${state.sender}</span>
        <button class="edit" data-goto="3">변경</button></div>
      <!-- 알림 수신자: 컨트롤이 바로 아래 .opt-box 에 있어 '변경' 버튼은 두지 않는다 -->
      <div class="cf-row"><span class="cl">배송완료 알림</span>
        <span class="cv" data-cf-notify>${notifyCountText(portalRoster().count)}</span>
        <span class="cf-noedit"></span></div>
    `);
    /* 주문 금액: 추가 배송비가 있으면 상품/배송비 내역을 함께 표기.
       화면 낱말은 '결제 금액'이 아니라 '주문 금액'이다(T25 · 2026-11-11 — 주문할 때 돈을 내지 않는다.
       확인 창 · 완료 화면 · 실시간 주문내역 표 머리도 같은 낱말). */
    const total = amountOf(p, state.addr);
    setHTML($("[data-cf-pay]"), html`
      ${df.fee > 0
        ? html`<div class="cf-brk">
            <div class="cf-brk__row"><span class="k">상품 금액</span><span class="v num">${won(appliedOf(p))}</span></div>
            <div class="cf-brk__row"><span class="k">추가 배송비 <em>${df.region} 지역</em></span><span class="v num">+${won(df.fee)}</span></div>
          </div>`
        : ""}
      <div class="cf-amount__total"><span>주문 금액</span><b class="num">${won(total)}</b></div>
    `);
  }
  /* 배송완료 알림 명단 — 관리자 등록 모달의 notifySnapshot 과 **같은 모양**으로 남긴다(명세 5.3):
     recipient / sender / contact / extra. 끈 줄은 on:false, 번호 없는 줄은 phone:null — 끈 것인지 처음부터
     없던 것인지 나중에 가를 수 있어야 한다. 번호 없는 줄의 on 은 사람의 의사 그대로다(관리자 쪽 주석 참조). */
  /* 2026-12-03(시안 O-07): 화면에 보인 그 명단(portalRoster) 그대로 — 빈 추가 수신자(EMPTY · N16 ⓓ)만 뺀다. 화면이 잠가 꺼진 모양으로
     보이는 번호 없는 · 형식 오류 줄도 on 은 사람의 의사 그대로 남긴다(명세 5.3 규칙 2). 담당자 줄의 name 은 이름만(직위 없이 — 예전 그대로). */
  function notifySnapshot() {
    const ph = (v) => String(v || "").trim() || null;
    const pf = store.profilesOf().find((x) => senderTextOf(x) === state.sender) || null;
    return portalRoster().rows.filter((r) => r.st !== "EMPTY").map((r) => {
      if (r.key === "recipient") return { kind: "recipient", name: state.toName, phone: ph(r.phone), on: r.on };
      if (r.key === "sender") return { kind: "sender", profileId: pf ? pf.id : null, name: pf ? pf.name : state.sender, phone: ph(r.phone), on: r.on };
      if (r.extra) return { kind: "extra", name: r.name, phone: ph(r.phone), on: r.on };
      return { kind: "contact", contactId: r.contact.id, name: r.contact.name, phone: ph(r.phone), on: r.on };
    });
  }
  /* 접수 = **실제 B2B 주문을 만든다**(2026-10-16 운영자 결정 — 포털 접수가 관리자 주문관리·실시간 주문내역·
     정산에 모두 나타난다). 금액은 화면에 보인 주문 금액(적용 단가 + 추가 배송비) 그대로다.
     담당자(우리 직원)는 미지정으로 둔다 — 관리자가 열면 지정 다이얼로그가 자동으로 뜬다(자동 배정 금지). */
  /** 주문의 배송일시 문자열("YYYY-MM-DDTHH:mm") — 접수 레코드와 접수 막기(intakeBlockOf)가 같은 값을 본다. */
  function deliverAtOf() { return `${state.date}T${state.hour}:${state.min}`; }
  function createOrder(contact) {
    const cl = currentClient();
    const now = new Date();
    const rec = {
      id: b2bNewId(), orderNo: b2bNextOrderNo(), clientId: cl ? cl.id : "",
      date: `${now.getFullYear()}/${pad2(now.getMonth() + 1)}/${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`,
      ordererName: contact ? contact.name : "",
      requesterId: contact ? contact.id : "", requesterName: contact ? contact.name : "", requesterPhone: contact ? contact.phone || "" : "",
      address: state.addr, deliverAt: deliverAtOf(),
      recipientName: state.toName, recipientPhone: state.toPhone,
      ribbonPhrase: state.ribbon, ribbonSender: state.sender,
      image: "", notified: false,
      product: state.product.product,
      amount: amountOf(state.product, state.addr),
      status: "접수대기", receiver: "", manager: "",
      /* 청첩 측근은 주문서에 칸이 없다 — 화원이 알아야 하므로 요청사항으로 넘긴다. */
      request: state.occ === "wed" && state.side ? `측근: ${state.side}` : "",
      memo: "", cancelFee: 0, cancelReason: "",
      notifyList: notifySnapshot(),
      history: [histEntry("created", "주문 접수 · 포털")],
    };
    /* 저장이 실패하면(브라우저 저장 공간 한도) null — 접수됐다고 말하면 안 된다. */
    return b2bUpsert(rec) ? rec : null;
  }
  function submit() {
    /* 확인 창을 띄워 둔 사이 막혔을 수 있다 — 접수하는 순간 한 번 더 본다(서버 409 의 데모 대역). */
    const blk = intakeBlockOf(currentClient(), deliverAtOf(), new Date());
    if (blk) { go(2); showToast(blk.reason); return; }
    /* 0명 막힘의 마지막 문(서버 422 ORDER_NO_NOTIFY_RECIPIENT 의 데모 대역) — 창을 띄워 둔 사이 바뀔 길은 없지만 같은 판정을 둔다. */
    const R = portalRoster();
    if (!R.count) { focusRoster(); return; }
    const c = managerOf();
    const rec = createOrder(c);
    if (!rec) { showToast("주문을 접수하지 못했습니다. 브라우저 저장 공간이 부족합니다."); return; }
    /* 시안 O-07 완료 요약: '주문 담당자'(이름 직위 · 번호) · '배송완료 알림'(N명에게 발송 + 작은 줄에 실제로 받는 사람 이름) ·
       '발송 안 함'(보낼 수 없는 줄이 있을 때만). 시안의 '—' 잇기는 쓰지 않는다(화면 글 규칙 ①) — 이름은 작은 줄로 나눈다. */
    const names = sendingNames(R);
    const unsent = unsentLine(R);
    const mgrText = c ? [ctName(c), String(c.phone || "").trim()].filter(Boolean).join(" · ") : "담당자 없음";
    setHTML($("[data-done-box]"), html`
      <div class="cf-row"><span class="cl">주문번호</span><span class="cv num">${rec.orderNo}</span></div>
      <div class="cf-row"><span class="cl">상품</span><span class="cv">${state.product.product}</span></div>
      <div class="cf-row"><span class="cl">리본 문구</span><span class="cv">${state.ribbon}</span></div>
      <div class="cf-row"><span class="cl">배송</span><span class="cv">${dateLabel()}<small>${state.addr}</small></span></div>
      <div class="cf-row"><span class="cl">주문 담당자</span><span class="cv">${mgrText}</span></div>
      <div class="cf-row"><span class="cl">배송완료 알림</span><span class="cv">${notifyCountText(R.count)}${names ? html`<small>${names}</small>` : ""}</span></div>
      ${unsent ? html`<div class="cf-row"><span class="cl">미발송</span><span class="cv">${unsent}</span></div>` : ""}
      <div class="cf-row"><span class="cl">주문 금액</span><span class="cv num done-amount">${won(amountOf(state.product, state.addr))}</span></div>
    `);
    $$("[data-panel]").forEach((p) => p.classList.remove("on"));
    $('[data-panel="done"]').classList.add("on");
    scrollTop();
    startRedirect();
  }

  /* ── 새 주문 작성하기: 페이지 재로드 없이 초기화 ── */
  function resetAll() {
    cancelRedirect();
    Object.assign(state, {
      step: 1, maxStep: 1, occ: null, viaUrl: false, product: null, ribbon: "", sender: "",
      addr: "", toName: "", toPhone: "", side: "", deliv: "sched", hour: "09", min: "00", manager: null,
      notify: { recipient: true, sender: true },
      managerOff: new Set(),
      notifyExtra: [],
    });
    dpMin.setTime(Date.now()); dpMin.setHours(0, 0, 0, 0);
    dpMax.setTime(dpMin.getTime()); dpMax.setDate(dpMax.getDate() + 30);
    state.date = fmtYMD(new Date(dpMin.getTime() + 864e5));
    /* 링크 칸 · 메시지 · 칩은 `LINK_AUTOFILL_ON` 일 때만 있다(시안 O-9) — 없으면 건너뛴다(null 이면 초기화가 멈춘다). */
    ["[data-url-input]", "[data-f-addr]", "[data-f-toname]", "[data-f-tophone]", "[data-ribbon-input]", "[data-sender-input]"].forEach((s) => { const el = $(s); if (el) el.value = ""; });
    const msg = $("[data-url-msg]"); if (msg) { msg.className = "url-msg"; msg.textContent = ""; }
    $("[data-auto-chip]")?.classList.remove("show");
    $$("[data-reveal]").forEach((r) => r.classList.remove("show"));
    $$("[data-occ]").forEach((b) => b.classList.remove("sel"));
    $("[data-dd-side]").setAttribute("hidden", "");
    $("[data-side-req]").setAttribute("hidden", "");
    setHTML($("[data-prod-list]"), "");
    ntSeq = 0; errShown.clear(); renderNotifyList();
    setDeliv("sched");
    ddHour.renderTrigger(); ddMin.renderTrigger(); dpDate.renderTrigger(); ddMgr.renderTrigger(); ddSide.renderTrigger();
    updateCnt(); updateSenderCnt(); applyBizRule();
    go(1);
  }

  /* ── 이벤트 바인딩 (위임 · cleanup 시 해제) ── */
  const offs = [];
  const bind = (type, sel, fn) => offs.push(on(root, type, sel, fn));

  bind("click", ".tab.reach", (e, t) => go(+t.dataset.tab));
  bind("click", "[data-goto]", (e, t) => go(+t.dataset.goto));
  bind("click", '[data-next="1"]', () => go(2));
  bind("click", '[data-next="2"]', () => go(3));
  bind("click", '[data-next="3"]', () => go(4));
  bind("click", "[data-occ]", (e, t) => setOcc(t.dataset.occ));
  bind("click", "[data-url-btn]", onUrlLoad);
  bind("click", "[data-direct-btn]", revealProducts);
  bind("click", "[data-prod]", (e, t) => {
    state.product = occProducts(state.occ).find((p) => productKey(p) === t.dataset.prod) || null;
    renderProducts(); refreshCtas();
  });
  /* 주소검색 — 표준 주소를 넣고 상세주소만 직접 잇게 한다. 스크립트가 없는 환경에서는
     버튼 자체를 감춰 직접 입력을 그대로 쓴다(주문이 막히면 안 된다). */
  ensurePostcode().then((ok) => { const b = $("[data-addr-find]"); if (b && ok) b.hidden = false; });
  bind("click", "[data-addr-find]", () => {
    openPostcode(({ road }) => {
      const el = $("[data-f-addr]");
      el.value = road + " ";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length); // 상세주소 이어 적기
    });
  });
  bind("input", "[data-f-addr]", (e, t) => {
    state.addr = t.value.trim();
    if (state.viaUrl) { state.viaUrl = false; $("[data-auto-chip]")?.classList.remove("show"); }
    renderDelivFeeNote();
    refreshCtas();
  });
  bind("input", "[data-f-toname]", (e, t) => { state.toName = t.value.trim(); refreshCtas(); });
  bind("input", "[data-f-tophone]", (e, t) => onPhone(t));
  bind("click", "[data-seg]", (e, t) => { if (!t.disabled) setDeliv(t.dataset.seg); });
  bind("click", "[data-ribbon-pick]", openRibbonPick);
  bind("input", "[data-ribbon-input]", (e, t) => {
    state.ribbon = t.value.trim();
    updateCnt(); refreshCtas();
  });
  bind("click", "[data-sender-pick]", openSenderPick);
  bind("input", "[data-sender-input]", (e, t) => {
    state.sender = t.value.trim();
    updateSenderCnt(); refreshCtas();
  });
  /* 명단 스위치 — 보낼 수 없는 줄(번호 없음 · 형식 오류)은 aria-disabled 로 잠겨 있다: 누르면 아무 일도 없다(이유는 꼬리표 · 오류 줄).
     상태는 aria-checked 가 아니라 state 를 뒤집는다(잠긴 줄은 꺼진 모양이어도 저장값은 사람의 의사 그대로라서). */
  const locked = (t) => t.getAttribute("aria-disabled") === "true";
  bind("click", "[data-ntm]", (e, t) => {
    if (locked(t)) return;
    /* 담당자 행은 이 주문에서만 끈다 — 담당자 저장공간 설정은 건드리지 않는다. */
    const id = t.dataset.ntm; /* Contact.id — 표시 순번(no)이 아니다 */
    if (state.managerOff.has(id)) state.managerOff.delete(id); else state.managerOff.add(id);
    syncRoster();
  });
  bind("click", "[data-nt]", (e, t) => {
    if (locked(t)) return;
    const k = t.dataset.nt;
    state.notify[k] = !state.notify[k];
    syncRoster();
  });
  /* 추가 수신자 — 행 재렌더는 추가/삭제(클릭) 경로에서만. */
  bind("click", "[data-nte-add]", () => {
    if (state.notifyExtra.length >= NT_MAX) return;
    const id = "nt" + ++ntSeq;
    state.notifyExtra.push({ id, name: "", phone: "", on: true });
    renderNotifyExtra();
    const el = $(`[data-nte-row="${id}"] [data-nte-name]`);
    if (el) el.focus();
  });
  bind("click", "[data-nte-del]", (e, t) => {
    /* 순번은 다시 그리기 **전에** 잰다. 초점을 잃었을 때만 그 자리에 올라온 줄의 삭제 → 위 줄의 삭제 → '수신자 추가' 로
       (관리자 명단 창 · 담당자 관리 창과 같은 생각 — 예전엔 body 로 빠졌다). */
    const idx = state.notifyExtra.findIndex((r) => r.id === t.dataset.nteId);
    state.notifyExtra = state.notifyExtra.filter((r) => r.id !== t.dataset.nteId);
    errShown.delete(t.dataset.nteId);
    renderNotifyExtra();
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    const dels = $$("[data-nte-del]");
    const next = dels[idx] || dels[idx - 1] || $("[data-nte-add]");
    if (next) next.focus();
  });
  bind("click", "[data-nte-toggle]", (e, t) => {
    if (locked(t)) return;
    const r = findExtra(t.dataset.nteId);
    if (!r) return;
    r.on = !r.on;
    syncRoster();
  });
  /* 입력 핸들러는 state 갱신 + 제자리 갱신만 — renderNotifyExtra 를 부르면 포커스가 날아간다. 이름이 바뀌면 그 줄의 스위치 · 삭제 이름만 고친다. */
  bind("input", "[data-nte-name]", (e, t) => {
    const r = findExtra(t.dataset.nteId);
    if (!r) return;
    r.name = t.value;
    const row = t.closest("[data-nte-row]");
    const sw = row && qs(row, "[data-nte-toggle]"), del = row && qs(row, "[data-nte-del]");
    if (sw && sw.getAttribute("aria-label") !== togName(r)) sw.setAttribute("aria-label", togName(r));
    if (del && del.getAttribute("aria-label") !== delName(r)) del.setAttribute("aria-label", delName(r));
    syncRoster();
  });
  bind("input", "[data-nte-phone]", (e, t) => {
    const r = findExtra(t.dataset.nteId);
    if (!r) return;
    t.value = fmtPhone(t.value);
    r.phone = t.value;
    errShown.delete(r.id); /* 다시 입력하는 동안은 오류 줄을 걷는다 — 떠날 때 다시 판정 */
    syncRoster();
  });
  bind("focusout", "[data-nte-phone]", (e, t) => {
    const r = findExtra(t.dataset.nteId);
    if (!r) return;
    errShown.add(r.id);
    syncRoster();
  });
  /* 누른 채 둔 Enter 의 자동 반복은 버린다 — 스위치는 반복마다 켜졌다 꺼졌다 하고, 추가는 빈 줄을 다섯 개까지 만들고, 삭제는 초점이 다음 줄
     삭제로 옮겨 가 줄을 모두 지우고, 접수는 막힌 채 명단으로 데려간 뒤 그 첫 스위치를 눌렀다(떼었다 누르면 그대로 먹힌다). */
  bind("keydown", "[data-nt], [data-ntm], [data-nte-toggle], [data-nte-add], [data-nte-del], [data-submit]", (e) => {
    if (e.repeat && e.key === "Enter") e.preventDefault();
  });
  /* 0명이면 접수 버튼이 aria-disabled 다(초점은 간다) — 누르면 확인 창 대신 명단으로 데려간다(시안 O07-zero). */
  bind("click", "[data-submit]", (e, t) => {
    if (t.getAttribute("aria-disabled") === "true") { focusRoster(); return; }
    openSubmitConfirm();
  });
  bind("click", "[data-done-new]", resetAll);
  bind("click", "[data-done-orders]", () => { cancelRedirect(); nav("#/app/orders"); });

  /* ── 초기 렌더 ── */
  updateCnt();
  updateSenderCnt();
  refreshCtas();
  applyBizRule();
  const bizTimer = setInterval(applyBizRule, 60 * 1000);

  return () => {
    clearInterval(bizTimer);
    cancelRedirect();
    clearTimeout(toastTimer);
    closePick();
    if (submitModal) submitModal.close();
    ddHour.destroy(); ddMin.destroy(); dpDate.destroy(); ddMgr.destroy(); ddSide.destroy();
    offs.forEach((off) => off());
  };
}
