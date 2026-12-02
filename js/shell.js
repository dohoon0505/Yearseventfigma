/* ============================================================
   shell.js — app chrome (header + sidebar + main slot).
   Ports Layout.tsx. Mounted once and reused across /app routes.
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "./dom.js";
import { nav } from "./router.js";
import { clearRole } from "./session.js";
import { leaveOrAsk } from "./util/leave-guard.js";
import { currentClientName } from "./util/client.js";
import { mountSiteSection } from "./util/site-info-ui.js";
import { makeToast } from "./toast.js";
/* 커스텀 제휴기업 메뉴 이름의 유일한 출처(import 0) — 첫 줄은 실제 거래처 이름이라 글자를 그 파일 한 곳에만 둔다. */
import { PARTNER_SEED, partnerHash } from "./data/partner-seed.js";

const MENU = [
  {
    group: "사용자 메뉴",
    items: [
      { label: "경조상품 주문", hash: "#/app", icon: "nav-order.png" },
      { label: "실시간 주문내역", hash: "#/app/orders", icon: "nav-realtime.png" },
    ],
  },
  {
    group: "정산관련메뉴",
    items: [
      { label: "거래명세서 조회", hash: "#/app/invoice", icon: "nav-invoice.png" },
      { label: "정산회계 조회", hash: "#/app/settlement", icon: "nav-accounting.png" },
    ],
  },
  {
    group: "회사관련메뉴",
    items: [
      { label: "프로필 저장공간", hash: "#/app/profile", icon: "nav-profile.png" },
      { label: "상품 규격 안내", hash: "#/app/products", icon: "nav-product.png" },
    ],
  },
];

// Admin console menu — reuses existing nav PNG icons.
/* 구성은 2026-12-01 사용자 지시 '사이드패널 조정' 그대로다(묶음 이름 · 순서 · 메뉴 이름) — 예전 묶음은 B2C 관리 · B2B 관리 · 시스템 관리,
   이름은 대쉬보드 · 통합주문관리 · 기업별 상품단가 · 담당자 관련설정이었다. 주소(hash)는 그대로이고, 이름이 바뀐 네 화면은 **화면 제목도 메뉴와
   같은 글자**로 맞췄다(같은 날 사용자 답 '네 화면 모두 맞추기' — 대시보드 · B2C 주문관리 · 거래처 상품단가 · 관리자 담당설정). 메뉴 이름을 바꾸면
   그 화면의 pageTitle 도 함께 바꿀 것.
   '커스텀 제휴기업' 묶음은 2026-12-02 결정 카드 답으로 다시 짰다 — 대학교 줄을 뺐고(P10 '커스텀 제휴기업에서 제거'), 매출 채널 '고이'
   거래처를 한 줄로 더했다(P11 '올린다' · 글자는 거래처 정보 창 · 대시보드가 이미 쓰는 채널 이름 그대로).
   첫 줄은 **실제 거래처 이름**이다 — '실제 회사를 데모에 넣지 않는다' 규칙(2026-09-29)의 예외로 사용자가 2026-12-01 확인하고
   정했다('적어 주신 이름 그대로'). 이름 말고 사업자번호·연락처·사람 이름 같은 실제 정보는 여전히 넣지 않는다.
   두 줄은 data/partner-seed.js 의 `PARTNER_SEED` 에서 만든다(이름의 유일한 출처 — 그 글자는 그 파일에만 있다). 시안 X-5 이식(2026-12-02)으로
   화면이 생겨 기업마다 주소 `#/admin/partner/{기업 id}` 를 갖는다(같은 화면 모듈 admin-partner.js 가 주소로 기업을 고른다).
   '지역별 반입설정' 도 같은 날 시안 X-3 이식으로 화면(`#/admin/region-rules`)이 생겼다 — 지금은 준비 중 메뉴가 없다.
   `hash` 가 없는 항목(`soon`)은 **아직 화면이 없는 메뉴**다 — 화면은 디자인 요청서 → 시안을 받아 만든다(Claude 가 화면을 지어내지 않는다).
   그때까지는 같은 모양의 버튼으로 두고, 누르면 '준비 중' 토스트만 띄운다(눌러도 아무 일 없는 메뉴를 두지 않는다 — 예전 사이트 정보 칸의
   약관 링크가 화면이 생기기 전에 쓰던 방식). 화면이 생기면 `soon` 을 지우고 `hash` 와 router.js 의 줄을 더한다. 이 장치는 다음 메뉴를 위해 남겨 둔다. */
const ADMIN_MENU = [
  /* 대시보드는 그룹 없이 최상단 단독 — 진입 기본 화면이라 분류 아래 묻히면 안 된다. */
  {
    items: [{ label: "대시보드", hash: "#/admin/dashboard", icon: "nav-accounting.png" }],
  },
  {
    group: "B2C 영역",
    items: [
      { label: "B2C 주문관리", hash: "#/admin/b2c", icon: "nav-realtime.png" },
      { label: "B2C 유입설정", hash: "#/admin/b2c-channels", icon: "nav-order.png" }, // 시안 X-4 이식(2026-12-02)
    ],
  },
  {
    group: "B2B 영역",
    items: [
      { label: "거래처 주문관리", hash: "#/admin/orders", icon: "nav-realtime.png" },
      { label: "거래처 정산회계", hash: "#/admin/settlement", icon: "nav-accounting.png" },
      { label: "거래처 정보관리", hash: "#/admin", icon: "nav-profile.png" },
      { label: "거래처 상품단가", hash: "#/admin/pricing", icon: "nav-product.png" },
    ],
  },
  {
    group: "커스텀 제휴기업",
    // 시안 X-5 이식(2026-12-02) — 이름 · 순서는 data/partner-seed.js(첫 줄 = 제휴기업 첫 줄 · 둘째 줄 = 고이)
    items: PARTNER_SEED.map((p) => ({ label: p.name, hash: partnerHash(p.id), icon: "company.png" })),
  },
  {
    group: "시스템 관리",
    items: [
      { label: "관리자 담당설정", hash: "#/admin/staff", icon: "nav-profile.png" },
      { label: "지역별 반입설정", hash: "#/admin/region-rules", icon: "nav-invoice.png" }, // 시안 X-3 이식(2026-12-02)
    ],
  },
];

let shellEl = null; // <div class="shell">
let offClick = null;
let offSite = null; // 포털 사이드바 맨 아래 '사이트 정보' 칸(K-1) — 관리자 셸에는 없다
let soonToast = null; // '준비 중' 메뉴의 토스트 — 처음 누를 때 만들고 셸을 걷을 때 치운다(makeToast 수명주기)
const dropSoonToast = () => { if (soonToast) { soonToast.destroy(); soonToast = null; } };
let currentVariant = null;
let deadlineTimer = null;

/* 영업시간 — 향후 테넌트별 설정으로 이전 예정. 정책 변경 시 이 두 값만 수정.
   대쉬보드가 B2B 주문의 도착 기준(마감 시각)으로도 쓰므로 export 한다 —
   같은 숫자를 두 곳에 적으면 정책이 바뀔 때 한쪽만 고쳐진다. */
const BIZ_OPEN_MIN = 9 * 60;        // 09:00 접수 시작
const BIZ_CLOSE_MIN = 18 * 60 + 30; // 18:30 당일배송 마감
export const BIZ_HOURS = { openMin: BIZ_OPEN_MIN, closeMin: BIZ_CLOSE_MIN };

/* 당일배송 마감(18:30) 안내 — 헤더 배지.
   영업시간(09:00~18:30) 내엔 마감 카운트다운, 그 외엔 마감 안내. */
function deadlineInfo() {
  const now = new Date();
  const t = now.getHours() * 60 + now.getMinutes();
  if (t >= BIZ_OPEN_MIN && t < BIZ_CLOSE_MIN) {
    const r = BIZ_CLOSE_MIN - t;
    const h = Math.floor(r / 60), m = r % 60;
    return { open: true, body: html`당일배송 마감까지 <b>${h > 0 ? `${h}시간 ${m}분` : `${m}분`}</b>` };
  }
  return { open: false, body: html`당일배송이 마감되었습니다` };
}
function renderDeadline() {
  if (!shellEl) return;
  const badge = qs(shellEl, ".badge--deadline");
  if (!badge) return; // 관리자 콘솔엔 미표시
  const info = deadlineInfo();
  badge.classList.toggle("is-closed", !info.open);
  setHTML(qs(badge, "[data-deadline-text]"), info.body);
}
function stopDeadlineTimer() { if (deadlineTimer) { clearInterval(deadlineTimer); deadlineTimer = null; } }

function buildShell(variant = "enterprise") {
  const menu = variant === "admin" ? ADMIN_MENU : MENU;
  const brand =
    variant === "admin"
      ? { company: "관리자 콘솔" }
      : { company: currentClientName() || "거래처 미지정" };

  const wrap = document.createElement("div");
  wrap.className = "shell";
  setHTML(
    wrap,
    html`
      <header class="shell__header">
        <div class="shell__brand">
          <img class="shell__logo" src="./assets/logo.png" alt="올해의경조사" />
          <span class="shell__sep"></span>
          <div class="badge badge--company">
            <img src="./assets/company.png" alt="" />
            <span data-company>${brand.company}</span>
          </div>
          ${variant === "admin"
            ? ""
            : html`<div class="badge badge--deadline"><span class="badge__dot"></span><span data-deadline-text></span></div>`}
        </div>
      </header>

      <div class="shell__body">
        <aside class="shell__sidebar">
          <nav class="shell__nav" aria-label="주 메뉴">
            ${menu.map(
              (g) => html`
                <div class="shell__group">
                  ${g.group ? html`<p class="shell__group-title">${g.group}</p>` : ""}
                  <div class="shell__group-items">
                    ${g.items.map(
                      (it) => it.soon
                        ? html`
                        <button type="button" class="shell__link" data-soon="${it.label}">
                          <img src="./assets/${it.icon}" alt="" />
                          <span>${it.label}</span>
                        </button>
                      `
                        : html`
                        <a
                          class="shell__link"
                          href="${it.hash}"
                          data-nav="${it.hash}"
                        >
                          <img src="./assets/${it.icon}" alt="" />
                          <span>${it.label}</span>
                        </a>
                      `
                    )}
                  </div>
                </div>
              `
            )}
          </nav>
          <div class="shell__logout-wrap">
            <button type="button" class="shell__logout" data-action="logout">
              <img src="./assets/nav-logout.png" alt="" />
              <span>서비스 로그아웃</span>
            </button>
          </div>
        </aside>

        <main class="shell__main" tabindex="-1"></main>
      </div>
    `
  );

  /* 저장하지 않은 변경이 있는 화면이면 역할을 지우기 **전에** 묻는다(X06-leave — 라우터에서 물으면 '계속 수정' 을 골라도
     이미 로그아웃된 채 남는다). 등록한 화면이 없으면 leaveOrAsk 가 곧바로 부른다 — 예전과 같다. */
  const offLogout = on(wrap, "click", "[data-action='logout']", () => {
    leaveOrAsk(() => {
      clearRole();
      nav("#/login");
    });
  });
  /* 아직 화면이 없는 메뉴(ADMIN_MENU 의 soon) — 누르면 그 사실을 말한다. 조사는 정해진 낱말 '화면' 에 붙인다(메뉴 이름 뒤에 붙이면 받침에 따라 틀린다). */
  const offSoon = on(wrap, "click", "[data-soon]", (e, t) => {
    if (!soonToast) soonToast = makeToast();
    soonToast(`${t.dataset.soon} 화면은 준비 중입니다.`, "warn");
  });
  /* 다른 메뉴로 옮기면 '준비 중' 안내를 바로 걷는다 — 안 그러면 새 화면 위에 남의 메뉴 이름이 2.6초 떠 있다.
     여기는 지금 화면의 메뉴를 다시 누른 경우(주소가 그대로라 라우터가 돌지 않는다)를 맡고, 화면이 실제로 바뀌는 길
     (메뉴 · 뒤로 가기 · 화면 안 버튼)은 라우터가 부르는 setActiveNav 가 걷는다. */
  const offNav = on(wrap, "click", "[data-nav]", () => { if (soonToast) soonToast.dismiss(); });
  offClick = () => { offLogout(); offSoon(); offNav(); };
  /* 사이트 정보 칸 — 로그아웃 아래(시안 'K-01 사이트 아래 사업자 정보' 2026-11-11). 관리자 콘솔은 같은 셸이지만 두지 않는다(요청서 K-1). */
  if (variant !== "admin") offSite = mountSiteSection(qs(wrap, ".shell__sidebar"));
  return wrap;
}

/** Ensure the shell exists in appRoot for the given variant; return the
 *  <main> content slot. Rebuilds when the variant changes (admin↔enterprise). */
export function mountShell(appRoot, variant = "enterprise") {
  if (!shellEl || !appRoot.contains(shellEl) || currentVariant !== variant) {
    if (offClick) { offClick(); offClick = null; }
    if (offSite) { offSite(); offSite = null; }
    dropSoonToast();
    stopDeadlineTimer();
    appRoot.innerHTML = "";
    shellEl = buildShell(variant);
    currentVariant = variant;
    appRoot.appendChild(shellEl);
    if (variant !== "admin") { renderDeadline(); deadlineTimer = setInterval(renderDeadline, 60000); }
  }
  // 셸은 /app/* 라우트 간 재사용되므로 배지는 마운트마다 갱신한다
  // (로그인 직후·거래처 정보 수정 후에도 회사명이 따라오게).
  refreshClientBadge();
  return qs(shellEl, ".shell__main");
}

/** 셸 상단 거래처 배지를 현재 로그인 거래처 이름으로 다시 칠한다.
 *  마운트마다 부르고, 화면 안에서 회사명을 고친 직후에도 부른다
 *  (정산회계 조회의 회사정보 수정 — 안 부르면 헤더만 옛 이름으로 남는다). */
export function refreshClientBadge() {
  if (!shellEl || currentVariant === "admin") return;
  const badge = qs(shellEl, "[data-company]");
  if (badge) badge.textContent = currentClientName() || "거래처 미지정";
}

export function unmountShell() {
  if (offClick) {
    offClick();
    offClick = null;
  }
  if (offSite) { offSite(); offSite = null; }
  dropSoonToast();
  stopDeadlineTimer();
  shellEl = null;
  currentVariant = null;
}

/** Highlight the active sidebar link by its canonical nav hash. */
export function setActiveNav(navHash) {
  if (!shellEl) return;
  /* 라우터가 화면을 바꿀 때마다 부른다 — '준비 중' 안내가 새 화면 위에 남지 않게 여기서 걷는다
     (메뉴를 누르지 않고 뒤로 가기 · 화면 안 버튼으로 옮겨도 · 2026-12-01). */
  if (soonToast) soonToast.dismiss();
  qsa(shellEl, ".shell__link").forEach((a) => {
    a.classList.toggle("is-active", a.dataset.nav === navHash);
    if (a.dataset.nav === navHash) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
