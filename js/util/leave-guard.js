/* ============================================================
   util/leave-guard.js — 저장하지 않은 변경이 있을 때 화면을 떠나는 것을 붙잡는 장치(시안 X06-leave · 2026-12-03).
   import 0 · DOM 을 그리지 않는다(창은 화면이 연다).

   쓰는 법(화면):
     const offLeave = setLeaveGuard({
       dirty: () => 작업본이 저장본과 다른가,          // 참일 때만 떠남을 멈춘다
       ask: (go, stay) => { 떠남 알림 창을 연다 },      // '변경 사항 버리고 이동' → go() · '계속 수정' · ✕ · ESC → stay()
     });
     cleanup 에서 offLeave()  (또는 clearLeaveGuard(같은 객체) — 자기 것이 등록돼 있을 때만 해제한다)

   붙잡는 길: 라우터가 받는 모든 해시 바꿈(사이드패널 메뉴 · 다른 화면 주소 · 같은 모듈의 다른 주소 · 뒤로/앞으로 ·
   nav() — 같은 해시로 다시 그리기 포함) · 셸의 로그아웃(역할을 지우기 전에) · 새로고침/탭 닫기(beforeunload — 브라우저
   고유 창). 화면 안 '가는 길' 버튼은 세션 1회 전달(setFocusClient 등)을 쓰기 **전에** 묻도록 leaveOrAsk(go) 로 감싼다:
     leaveOrAsk(() => { setFocusClient("orders", id); nav("#/admin/orders"); });
   막을 것이 없으면 go() 를 곧바로(같은 틱에) 부른다 — 등록하지 않은 화면은 예전과 똑같이 돈다.

   go() 는 한 번만 통한다: 다음 라우터 화면 전환 한 번은 묻지 않는다(그 전환이 이전 화면을 걷을 때 표가 사라진다).
   stay() 는 '묻는 중' 표를 내린다 — 부르지 않으면 다음 떠남 시도에 창이 다시 뜨지 않으니 창의 onClose 에서 꼭 부를 것
   (go 를 고른 뒤 onClose 가 stay 를 또 불러도 해는 없다).
   ============================================================ */

let guard = null;    // { dirty, ask } — 앱에 하나만(화면 하나가 등록한다)
let pass = false;    // '버리고 이동' 뒤 다음 화면 전환 한 번은 묻지 않는다
let asking = false;  // 물음 창이 떠 있는 동안 두 번째 창을 열지 않는다
let pendingGo = null; // 묻는 중에 다시 떠나려 하면 가장 나중 목적지로 바꿔 둔다

function onBeforeUnload(e) {
  if (!leaveBlocked()) return;
  e.preventDefault();
  e.returnValue = "";
}

/** 화면이 mount 에서 부른다. 돌려주는 함수가 해제(자기 것일 때만). */
export function setLeaveGuard(g) {
  if (guard && guard !== g) clearLeaveGuard(guard);
  guard = g;
  pass = false;
  asking = false;
  pendingGo = null;
  window.addEventListener("beforeunload", onBeforeUnload);
  return () => clearLeaveGuard(g);
}

/** 해제 — 등록된 것이 g 일 때만(다른 화면이 이미 새로 등록했으면 건드리지 않는다). */
export function clearLeaveGuard(g) {
  if (!guard || guard !== g) return;
  guard = null;
  asking = false;
  pendingGo = null;
  window.removeEventListener("beforeunload", onBeforeUnload);
}

/** 지금 떠나면 묻어야 하는가. 등록이 없거나 '버리고 이동' 표가 있으면 false. */
export function leaveBlocked() {
  if (!guard || pass) return false;
  try {
    return !!guard.dirty();
  } catch (e) {
    console.error("[leave-guard] dirty() failed", e);
    return false;
  }
}

/** 다음 화면 전환 한 번은 묻지 않게 한다(라우터가 스스로 보내는 이동 — 세션이 끊겨 로그인으로 등). */
export function allowNextLeave() {
  pass = true;
}

/** 라우터가 이전 화면을 실제로 걷기 직전에 부른다 — 표를 쓴다. */
export function consumeLeavePass() {
  pass = false;
}

/** 막을 것이 없으면 go() 를 곧바로 부르고 true. 막히면 화면의 ask 로 묻고 false(묻는 중이면 목적지만 바꾼다). */
export function leaveOrAsk(go) {
  if (!leaveBlocked()) {
    go();
    return true;
  }
  pendingGo = go;
  if (asking) return false;
  asking = true;
  const g = guard;
  let settled = false;
  const proceed = () => {
    if (settled) return;
    settled = true;
    asking = false;
    const fn = pendingGo;
    pendingGo = null;
    pass = true;
    if (fn) fn();
  };
  const stay = () => {
    if (settled) return;
    settled = true;
    asking = false;
    pendingGo = null;
  };
  try {
    g.ask(proceed, stay);
  } catch (e) {
    console.error("[leave-guard] ask() failed", e);
    stay();
  }
  return false;
}
