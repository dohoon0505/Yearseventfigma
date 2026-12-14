/* ============================================================
   notify-roster.js — 배송완료 알림 명단 판정 (순수 함수 · DOM 없음)

   포털 4단계(order.js — 시안 O-07 · 2026-12-03)와 관리자 B2B 등록 명단(admin-orders.js `rosterOf` — 시안 O-01)이
   **같은 판정 · 같은 낱말**을 써야 한다(요청서 O-7 · 명세 3.2 · 5.3 'T2 발송 규칙' · M48 · M49 · M03).
   규칙은 admin-orders.js `rosterOf`(2026-11-12) 를 한 글자도 바꾸지 않고 옮겼다. 두 화면 모두 이 모듈을 부른다 — 관리자
   `rosterOf` 는 줄 목록과 켜짐(on)만 만들고 `rosterStates` 에 넘기며, 레일 꼬리표(`rosterNote`) · 같은 번호 낱말(`dupWord`) ·
   0명 이유(`ZERO_NOTIFY`) · 머리 숫자(`notifyCountText`)도 여기서 가져간다(2026-12-03 · 화면 글 · 저장 명단은 옮기기 전과 같다 —
   tools/test-notify-roster.mjs 가 이 모듈을, 옛 관리자 식과의 대조는 같은 시험의 ⑫ 가 박아 둔다).

   입력 줄(호출부가 만든다 · 명단 순서 = 대표를 고르는 순서): { key, kind, name, phone, on, extra?, locked?, ...그 밖 }
     key    — 줄을 가리키는 키(받는분 'recipient' · 보내는분 'sender' · 담당자 'ct:{id}' · 추가 수신자 'x:{id}' — 표시 순번이 아니다)
     kind   — 줄 이름('받는분' · '보내는분' · '담당자' · '추가 수신자' · '주문 요청자')
     name   — 사람 이름(추가 수신자는 앞뒤 공백을 던 글자 — 빈 글자면 EMPTY/대표 이름 판정에 쓰인다)
     phone  — 입력된 그대로의 번호(형식 판정은 phoneOk · 같은 번호 판정은 숫자만)
     on     — 사람의 의사(스위치) — 번호가 없어도 그대로 둔다(명세 5.3 규칙 2 · false 로 굳히지 말 것)
     extra  — 추가 수신자 줄이면 truthy(관리자는 추가 수신자 객체를 그대로 싣는다)
     locked — 관리자 B2B 등록의 '발송 프로필 고르기 전' 보내는분(포털에는 없다)
   돌려주는 값: { rows: 입력 줄의 사본 + st · dupOf, count }
     st: EMPTY(추가 수신자 이름 · 번호 모두 빔 — 저장하지 않는다 · N16 ⓓ) · LOCK · NONUM(번호 없음 · 발송 안 함 · M48) ·
         BAD(번호 형식 오류 · 발송 안 함 — 접수 · 등록은 막지 않는다) · OFF(이 주문에서 끔) · SEND(보냄) ·
         DUP(같은 번호의 대표 줄이 따로 있어 한 번만 · M49)
     count = 번호가 맞고(phoneOk) 켜진 줄의 **서로 다른 번호** 수. 같은 번호는 그 가운데 하나라도 켜져 있으면 1명이고,
             명단 순서에서 **켜진 첫 줄**이 대표(SEND) · 나머지가 DUP(뒷줄에 표시 — 시안 O07-dup 의 '앞 줄 표시' 는 따르지 않았다).
     0명이면 접수 · 등록을 막는다(M03 · 서버 422 ORDER_NO_NOTIFY_RECIPIENT).
   ============================================================ */
import { phoneOk } from "../util/phone.js";

/** 같은 번호 판정은 숫자만 본다 — '010-0000-1101' 과 '01000001101' 은 같은 번호다. */
export const digitsOf = (p) => String(p || "").replace(/\D/g, "");
const trim = (v) => String(v == null ? "" : v).trim();

/** 줄 상태를 매기고 같은 번호를 묶는다. 입력 배열 · 줄은 고치지 않는다(사본에 st · dupOf 를 단다). */
export function rosterStates(input) {
  const rows = (input || []).map((r) => ({ ...r }));
  rows.forEach((r) => {
    const ph = trim(r.phone);
    r.on = !!r.on;
    r.st = r.extra && !trim(r.name) && !ph ? "EMPTY" : r.locked ? "LOCK" : !ph ? "NONUM" : !phoneOk(ph) ? "BAD" : !r.on ? "OFF" : "SEND";
  });
  const groups = new Map();
  rows.filter((r) => r.st === "SEND" || r.st === "OFF").forEach((r) => {
    const d = digitsOf(r.phone);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(r);
  });
  let count = 0;
  groups.forEach((list) => {
    const ons = list.filter((r) => r.on);
    if (ons.length) count++;
    const first = ons[0] || list[0];
    list.forEach((r) => { if (r !== first) { r.dupOf = first.name || first.kind; if (r.st === "SEND") r.st = "DUP"; } });
  });
  return { rows, count };
}

/** 보낼 수 없는 줄 — 번호가 없거나 형식이 틀렸다(포털은 이 줄의 스위치를 꺼진 모양으로 잠근다 · 저장 on 은 그대로). */
export const rosterUnsendable = (r) => r.st === "NONUM" || r.st === "BAD";
/** 실제로 알림이 가는 줄 — 서로 다른 번호마다 하나(count 와 같은 수). */
export const rosterSending = (R) => R.rows.filter((r) => r.st === "SEND");

/* ── 낱말(관리자 레일 · 포털 명단이 같은 글) ── */
/** 같은 번호 표시 — '할다운 비서 줄과 같은 번호'. 사람이 적은 이름 바로 뒤에 조사를 붙이지 않는다(받침에 따라 틀린 말) · 조사는 '줄' 에. */
export const dupWord = (r) => `${r.dupOf} 항목과 동일 번호`;
/** 0명 막힘 이유(관리자 푸터 · 칸 글은 끝 마침표 없이 쓴다 — 앱 전체 끝 마침표 미결 · 포털 이유 줄은 '.' 을 붙여 쓴다). */
export const ZERO_NOTIFY = "배송완료 알림을 수신할 연락처가 없습니다. 수신자를 1명 이상 수신으로 설정해 주세요";
export const notifyCountText = (n) => (n ? `${n}명에게 발송` : "미수신");
/** 줄 꼬리표 글(관리자 레일 `railRowBody` 의 낱말 그대로). `send` 는 보내는 줄에 쓸 글(포털 '발송' · 관리자 레일은 빈 글). */
export function rosterNote(r, { send = "" } = {}) {
  return ({
    NONUM: "번호 없음 · 미발송",
    BAD: "번호 형식 오류 · 미발송",
    OFF: "이 주문에서 수신 해제",
    DUP: r.dupOf ? `${dupWord(r)} · 1회만` : "",
    LOCK: "발송 프로필을 선택하면 포함됩니다",
    SEND: send,
  })[r.st] || "";
}
/** 보내지 않는 줄의 이유 낱말(완료 화면 '발송 안 함' 줄). */
export const unsentWhy = (r) => (r.st === "BAD" ? "번호 형식 오류" : "번호 없음");
/** 추가 수신자 번호 형식 오류 줄 — 관리자 '배송완료 알림 명단' 창과 포털 4단계가 같은 글을 쓴다(글은 관리자 O-01 것 그대로). */
export const BAD_PHONE_TEXT = "번호 형식이 올바르지 않습니다 · 미발송(010-0000-0000 처럼 입력해 주세요)";
