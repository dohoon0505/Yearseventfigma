/* ============================================================
   staff-mock.js — 시스템 관리 > 담당자 계정·권한.
   주문(B2C·B2B)을 처리하는 내부 담당자의 마스터 목록이자,
   B2C 담당자 지정 피커가 참조하는 이름 풀의 소스(staffNames).
   모듈 레벨 가변 배열이라 세션 내 편집·추가·삭제가 유지된다(재import 없음).
   실서비스에서는 서버 API로 대체.

   notify = 카카오 알림톡 수신 허용 여부(단일 ON/OFF).
     직원이 받는 알림톡은 T15 운영 실패 알림 하나이고(2026-11-30 운영자 결정 — T13 주문 배정 · T14 담당 주문
     배송완료 폐기), notify 가 곧 '실패 알림 받기' 다(2026-12-01 운영자 답 N19 ③). 받는 사람은 notify 가 켜지고
     번호가 있는 계정 전원이다 — 권한(role)과 접속 아이디(accountId)는 따지지 않는다(명세 4.5 · 9.4 ·
     2026-11-30 의 '최고관리자 + 접속 아이디' 조건은 걷었다). 시드 notify 값은 그대로 둔다 — 켜진 현장 담당 넷도 받는다.
     운영 계정(s3)은 번호가 비어 있어 켜도 받지 못한다(화면이 그 사실을 말한다 — admin-staff.js `opsReceiver`).

   accountId / role = 구 시스템 '사용자 리스트(101)'에서 이관.
     ─ 운영 계정(s3)의 이름 · 아이디는 가상 값이다(2026-12-11 운영자 답 W1 — 옮겨 온 값이 실제 상호였다 ·
       공개 저장소 · 공개 사이트라 실제 회사 · 사람 · 연락처 · 계정을 두지 않는다. 실제 값으로 되돌리지 말 것).
     ─ 최근 로그인은 화면에 두지 않는다 — 목데이터에서는 갱신되지 않아 늘 같은
       값을 보여주게 되고, 실서비스에서는 감사 로그가 더 정확한 출처다(명세서 8.4).
     ─ accountId 가 빈 값이면 로그인하지 않는 현장 담당이다 — 콘솔에 들어오지 않고 주문 담당자로 지정되며,
       notify 가 켜지고 번호가 있으면 T15 를 받는다(2026-12-01 · 2026-11-30 하루는 알림톡을 받지 않는다고 보았고,
       그 전엔 T13·T14 를 받는 수신자였다).
     ─ system:true 는 사람이 아닌 운영 계정 → staffNames() 에서 제외해
       B2C 주문의 담당자 피커에 'admin' 같은 항목이 뜨지 않게 한다.
     ─ 비밀번호는 이관하지 않는다(임시비밀번호 발급 방식).
   ============================================================ */

export const STAFF_ROLES = ["최고관리자", "담당자"];

export const STAFF = [
  /* 구 시스템 이관 — 최근 1년 내 로그인 계정만(나머지 4계정은 폐기). 연락처는 자리표시(2026-10-03 · 알림 체계 M61). */
  { id: "s1", name: "최고관리자", dept: "시스템",     phone: "010-0000-0201", notify: true,  accountId: "admin",     role: "최고관리자", system: true },
  { id: "s2", name: "개발",       dept: "시스템",     phone: "010-0000-0202", notify: false, accountId: "dev",       role: "최고관리자", system: true },
  { id: "s3", name: "예시운영",   dept: "운영",       phone: "",              notify: false, accountId: "ops",       role: "담당자", system: true },
  /* 주문 처리 담당자 — 로그인 계정 없이 주문 담당자로 지정된다(notify 가 켜져 있으면 T15 를 받는다 · 구 시스템에 대응 없음). */
  { id: "s4", name: "김총무", dept: "총무팀",     phone: "010-0000-0203", notify: true,  accountId: "", role: "담당자" },
  { id: "s5", name: "박사원", dept: "영업1팀",    phone: "010-0000-0204", notify: true,  accountId: "", role: "담당자" },
  { id: "s6", name: "이대리", dept: "물류팀",     phone: "010-0000-0205", notify: false, accountId: "", role: "담당자" },
  { id: "s7", name: "최과장", dept: "고객지원팀", phone: "010-0000-0206", notify: true,  accountId: "", role: "담당자" },
  { id: "s8", name: "오임찬", dept: "영업2팀",    phone: "010-0000-0207", notify: true,  accountId: "", role: "담당자" },
];

let idSeq = STAFF.length;

/** 직원 레코드 → 기록의 '누가'(정산 금액 변경 기록 · 계산서 다시 시도·직접 입력 · 입금 확인의 `by`).
 *  모양은 `{ type: "staff", id, name, dept }` — util/actor.js `currentActor()` 와 같은 꼴이다. */
export const staffActor = (s) => (s ? { type: "staff", id: s.id, name: s.name, dept: s.dept || "" } : null);
/** 시드 기록의 처리자 — 운영 계정 예시운영(운영). 이름을 손으로 적지 않게 여기서 파생한다(store 시드 입금 ·
 *  b2b-mock 시드 변경 기록이 같이 쓴다). 모듈 평가 시점의 값으로 굳힌다 — 담당자 설정 화면에서 이 계정을 고쳐도
 *  지난 기록의 처리자는 바뀌지 않는다(기록은 그때의 사실이다). */
export const SEED_ACTOR = Object.freeze(staffActor(STAFF.find((s) => s.id === "s3")));

export function staffList() { return STAFF; }
/* B2C 담당자 피커 등에서 쓰는 라이브 이름 목록 — 디렉터리 편집이 즉시 반영된다.
   운영 계정(system)은 사람이 아니므로 배정 대상에서 뺀다. */
export function staffOptions() { return STAFF.filter((s) => !s.system).map((s) => ({ name: s.name, dept: s.dept })); }
export function staffNames() { return staffOptions().map((s) => s.name); }
export function staffNewId() { return "s" + String(++idSeq) + "_" + Date.now().toString(36); }
export function staffAdd(rec) { STAFF.push({ ...rec }); }
export function staffUpdate(rec) {
  const i = STAFF.findIndex((s) => s.id === rec.id);
  if (i >= 0) STAFF[i] = { ...rec };
}
export function staffRemove(id) {
  const i = STAFF.findIndex((s) => s.id === id);
  if (i >= 0) STAFF.splice(i, 1);
}
export function staffSetNotify(id, on) {
  const s = STAFF.find((x) => x.id === id);
  if (s) s.notify = !!on;
}
