/* ============================================================
   router.js — hash router. Mounts the shell for /app/* routes,
   renders standalone pages for login/register.
   Page module contract:  export function mount(container, ctx) -> cleanup
   ============================================================ */
import { mountShell, unmountShell, setActiveNav } from "./shell.js";
import { getRole, setReturnTo, getClientId, clearRole, setLoginNotice } from "./session.js";
import { closeAllModals } from "./ui.js";
import { store } from "./store.js";
import { portalBlock } from "./util/client.js";
/* 떠남 붙잡기(X06-leave · 2026-12-03) — 저장하지 않은 변경이 있는 화면만 등록한다. 등록이 없으면 leaveBlocked() 가 false 라
   아래 render() 는 예전과 똑같이 돈다. */
import { leaveBlocked, leaveOrAsk, allowNextLeave, consumeLeavePass } from "./util/leave-guard.js";

const routes = [
  { hash: "#/", redirect: "#/login" },
  { hash: "#/login",          load: () => import("./pages/login.js"),      shell: false },
  { hash: "#/register",       load: () => import("./pages/register.js"),   shell: false },
  // ── 공개 읽는 화면 — 이용약관 · 개인정보 처리방침(시안 K-03 · 2026-11-12). 로그인 셸 밖이고 역할 없이 열린다(requiresAuth 없음).
  //    사이트 아래 칸·포털 메뉴 아래·동의 창의 링크가 새 창으로 연다. 두 문서는 주소가 따로다(같은 페이지 모듈이 해시로 고른다). ──
  { hash: "#/legal/terms",    load: () => import("./pages/legal.js"),      shell: false },
  { hash: "#/legal/privacy",  load: () => import("./pages/legal.js"),      shell: false },
  // ── Enterprise — 역할이 있어야 열린다(requiresAuth). 비로그인 딥링크는 로그인 뒤 원래 주소로 돌아온다(2026-09-17).
  //    예전엔 가드가 없어 주소만 치면 util/client.js 폴백으로 첫 거래처(한빛과학)의 명세서가 보였다 — 공개 사이트다. ──
  { hash: "#/app",            load: () => import("./pages/order.js"),      shell: true, nav: "#/app",            requiresAuth: true },
  { hash: "#/app/orders",     load: () => import("./pages/orders.js"),     shell: true, nav: "#/app/orders",     requiresAuth: true },
  { hash: "#/app/invoice",    load: () => import("./pages/invoice.js"),    shell: true, nav: "#/app/invoice",    requiresAuth: true },
  { hash: "#/app/settlement", load: () => import("./pages/settlement.js"), shell: true, nav: "#/app/settlement", requiresAuth: true },
  { hash: "#/app/profile",    load: () => import("./pages/profile.js"),    shell: true, nav: "#/app/profile",    requiresAuth: true },
  { hash: "#/app/products",   load: () => import("./pages/products.js"),   shell: true, nav: "#/app/products",   requiresAuth: true },
  // ── Admin (requires admin role; admin shell variant) ──
  { hash: "#/admin/dashboard",  load: () => import("./pages/admin-dashboard.js"),  shell: true, nav: "#/admin/dashboard",  variant: "admin", requiresRole: "admin" },
  { hash: "#/admin/orders",     load: () => import("./pages/admin-orders.js"),     shell: true, nav: "#/admin/orders",     variant: "admin", requiresRole: "admin" },
  { hash: "#/admin/b2c",        load: () => import("./pages/admin-b2c.js"),        shell: true, nav: "#/admin/b2c",        variant: "admin", requiresRole: "admin" },
  { hash: "#/admin/b2c-channels", load: () => import("./pages/admin-b2c-channels.js"), shell: true, nav: "#/admin/b2c-channels", variant: "admin", requiresRole: "admin" },
  { hash: "#/admin",            load: () => import("./pages/admin-clients.js"),    shell: true, nav: "#/admin",            variant: "admin", requiresRole: "admin" },
  { hash: "#/admin/settlement", load: () => import("./pages/admin-settlement.js"), shell: true, nav: "#/admin/settlement", variant: "admin", requiresRole: "admin" },
  { hash: "#/admin/pricing",    load: () => import("./pages/admin-pricing.js"),    shell: true, nav: "#/admin/pricing",    variant: "admin", requiresRole: "admin" },
  { hash: "#/admin/staff",      load: () => import("./pages/admin-staff.js"),      shell: true, nav: "#/admin/staff",      variant: "admin", requiresRole: "admin" },
  // 시안 X-3 '지역별 반입설정'(2026-12-02)
  { hash: "#/admin/region-rules", load: () => import("./pages/admin-region-rules.js"), shell: true, nav: "#/admin/region-rules", variant: "admin", requiresRole: "admin" },
  // 시안 X-5 커스텀 제휴기업(2026-12-02) — 기업마다 주소 하나 · 같은 모듈이 주소로 기업을 고른다(legal.js 선례). 라우터는 해시 완전 일치라
  // 기업마다 한 줄이다 — 주소 꼴은 data/partner-seed.js `partnerHash` 와 같아야 한다(라우터가 data 모듈을 끌어오지 않게 손으로 적는다).
  { hash: "#/admin/partner/p1", load: () => import("./pages/admin-partner.js"), shell: true, nav: "#/admin/partner/p1", variant: "admin", requiresRole: "admin" },
  { hash: "#/admin/partner/p2", load: () => import("./pages/admin-partner.js"), shell: true, nav: "#/admin/partner/p2", variant: "admin", requiresRole: "admin" },
];

let appRoot = null;
let cleanup = null;
let token = 0; // guards against out-of-order async imports
let mountedHash = null; // 지금 걸려 있는 화면의 해시 — 떠남을 붙잡았을 때 주소를 이리로 되돌린다
/* 방문 기록 줄 순번 — 그린 화면의 기록 줄마다 history.state.__ri 에 순번을 단다(떠남을 붙잡았을 때 기록 줄을 덮지 않고
   **원래 줄로 이동해** 되돌리려고). 링크로 새로 생긴 줄은 state 가 비어 있고, 뒤로/앞으로 간 줄은 순번이 있다. */
let mountedIdx = null;
let carryIdx = null;  // location.replace 로 줄을 갈아 끼울 때 그 줄의 순번을 다음 그리기로 넘긴다
let restoring = false; // 떠남을 붙잡고 원래 줄로 이동하는 중 — 그 이동이 부르는 hashchange 한 번은 묻지 않는다

function entryIdx() {
  const st = history.state;
  return st && typeof st.__ri === "number" ? st.__ri : null;
}
function stampEntry(idx) {
  const st = history.state;
  if (st && st.__ri === idx) return;
  history.replaceState({ ...(st && typeof st === "object" ? st : {}), __ri: idx }, "");
}
function replaceTo(hash) {
  const cur = entryIdx();
  carryIdx = cur != null ? cur : (mountedIdx != null ? mountedIdx + 1 : 0);
  location.replace(hash);
}

/** Programmatic navigation (replaces react-router's useNavigate). */
export function nav(hash) {
  if (location.hash === hash) render();
  else location.hash = hash;
}

function findRoute(hash) {
  return routes.find((r) => r.hash === hash);
}

async function render() {
  const hash = location.hash || "#/";

  /* 떠남 붙잡기 — 지금 화면이 '저장하지 않은 변경 있음' 이면 아무것도 걷지 않고 묻는다. 기록 줄은 덮지 않고 **원래 줄로
     이동해** 되돌린다(예전엔 replaceState 로 새 줄을 지금 화면 주소로 덮어, '계속 수정' 뒤 같은 화면 줄이 쌓이거나
     뒤로 간 줄의 앞 화면이 기록에서 사라졌다 — 2026-12-03 검토):
       · 링크 · 메뉴로 새로 생긴 줄(순번 없음) → history.back() · '버리고 이동' 이면 가려던 주소로 다시 간다(새 줄)
       · 뒤로/앞으로 간 줄(순번 있음) → history.go(원래 − 새) · '버리고 이동' 이면 같은 거리만큼 다시 간다(기록 그대로)
       · 같은 줄(nav() 의 같은 해시 다시 그리기) → 되돌릴 것 없음 · '버리고 이동' 이면 다시 그린다
     되돌리는 이동이 부르는 hashchange 한 번은 묻지 않는다(restoring). */
  if (leaveBlocked()) {
    if (restoring && hash === mountedHash) { restoring = false; return; }
    const cur = entryIdx();
    let goAgain;
    if (cur != null && mountedIdx != null && cur !== mountedIdx) {
      const delta = cur - mountedIdx;
      restoring = true;
      history.go(-delta);
      goAgain = () => { restoring = false; history.go(delta); };
    } else if (cur == null && mountedHash && hash !== mountedHash) {
      /* 순번 없는 줄 = 링크로 지금 줄 바로 다음에 새로 생긴 줄 — 그 사실은 지금만 확실하다. 되돌아가기 전에 순번을 달아 둔다
         ('계속 수정' 으로 앞으로 기록에 남은 이 줄에 나중에 여러 칸을 건너뛰어 닿아도 '앞 줄 + 1' 로 짐작하지 않게 · 2026-12-03 2차 검토) */
      if (mountedIdx != null) stampEntry(mountedIdx + 1);
      restoring = true;
      history.back();
      goAgain = () => {
        restoring = false;
        if ((location.hash || "#/") === hash) render();
        else location.hash = hash;
      };
    } else {
      goAgain = () => { restoring = false; render(); };
    }
    leaveOrAsk(goAgain);
    return;
  }
  restoring = false;

  const route = findRoute(hash);

  if (route && route.redirect) {
    replaceTo(route.redirect);
    return;
  }
  if (!route) {
    replaceTo("#/login"); // unknown hash → login (matches old "/" guard)
    return;
  }

  // Role guard (DEMO gate — see session.js).
  //  requiresAuth: 역할이 있으면 된다(관리자도 포털을 볼 수 있다 — util/client.js 가 첫 거래처로 폴백).
  //  requiresRole: 그 역할이어야 한다. 둘 다 막힐 때 원래 주소를 남겨 로그인 뒤 돌아오게 한다.
  if ((route.requiresAuth && !getRole()) || (route.requiresRole && getRole() !== route.requiresRole)) {
    setReturnTo(hash);
    replaceTo("#/login");
    return;
  }
  /* 거래처 세션은 그 거래처가 **지금도 활성**이어야 한다(2026-09-25 결정 — 승인대기·반려·탈퇴는 로그인 불가 · 탈퇴는 2026-10-22 결정 A).
     로그인 뒤에 관리자가 탈퇴 처리·반려했거나 거래처를 지웠으면 여기서 끊는다. 끊지 않으면 util/client.js 의
     첫 거래처 폴백(관리자 몫)으로 떨어져 남의 명세서가 보인다. 판정·문구는 login.js 와 같은 portalBlock. */
  if (route.requiresAuth && getRole() === "enterprise") {
    const block = portalBlock(store.get().clients.find((c) => c.id === getClientId()));
    if (block) {
      allowNextLeave(); // 세션이 끊겨 보내는 이동은 붙잡지 않는다(막을 수 없다)
      clearRole();
      setLoginNotice(block);
      replaceTo("#/login");
      return;
    }
  }

  const my = ++token;
  consumeLeavePass();
  mountedHash = hash;
  {
    const cur = entryIdx();
    mountedIdx = cur != null ? cur : (carryIdx != null ? carryIdx : (mountedIdx != null ? mountedIdx + 1 : 0));
    carryIdx = null;
    stampEntry(mountedIdx);
  }

  // Tear down the previous page (timers, listeners, modals).
  if (cleanup) {
    try {
      cleanup();
    } catch (e) {
      console.error("[router] cleanup failed", e);
    }
    cleanup = null;
  }
  /* 페이지가 모르는 스택 모달(담당자 피커 등)이 다음 화면을 덮지 않도록 */
  closeAllModals();

  let target;
  if (route.shell) {
    target = mountShell(appRoot, route.variant || "enterprise");
    setActiveNav(route.nav);
  } else {
    unmountShell();
    appRoot.innerHTML = "";
    target = appRoot;
  }

  let mod;
  try {
    mod = await route.load();
  } catch (e) {
    console.error("[router] failed to load", hash, e);
    target.innerHTML =
      '<div style="padding:40px;color:var(--c-text-3)">페이지를 불러오지 못했습니다.</div>';
    return;
  }
  if (my !== token) return; // superseded by a newer navigation

  target.innerHTML = "";
  cleanup = mod.mount(target, { nav }) || null;
  target.scrollTop = 0;
}

export function start() {
  appRoot = document.getElementById("app");
  window.addEventListener("hashchange", render);
  render();
}
