/* ============================================================
   admin-mock.js — ADMIN console mock datasets.
   - INITIAL_CLIENTS: 거래처(client companies) — persisted/editable via store.
   - CLIENT_SETTLEMENTS: static read-only mock, keyed by client id.
   Dates are generated RELATIVE TO NOW so the date / year-month filters
   always have current data regardless of when the demo is viewed.
   ============================================================ */

const NOW = new Date();
const pad = (n) => String(n).padStart(2, "0");
const won = (n) => Number(n).toLocaleString("ko-KR") + "원";

// "YYYY년 MM월" for `monthsAgo` before this month
const ymLabel = (monthsAgo) => {
  const d = new Date(NOW.getFullYear(), NOW.getMonth() - monthsAgo, 1);
  return `${d.getFullYear()}년 ${pad(d.getMonth() + 1)}월`;
};
const fmtDot = (d) => `${d.getFullYear()}. ${pad(d.getMonth() + 1)}. ${pad(d.getDate())}`;

/* ── 거래처 (client companies) ──────────────────────────────
   회사명은 실제 거래처. 사업자번호·연락처·이메일·주소·담당자 등 세부값은
   데모용 플레이스홀더(실제 정보 아님). */
export const INITIAL_CLIENTS = [
  { id: "C001", accountId: "saebom",  password: "demo01!",  companyName: "새봄푸드(주)",            bizNumber: "000-00-90009", ceoName: "김새봄", managerName: "정수민", department: "총무팀",   contact: "010-0000-6008", email: "chong3@example.com",  address: "서울 송파구 법원로 11 문정역테라타워 8층",          status: "활성",    joinDate: "2023-04-18" },
  { id: "C002", accountId: "hanbit",  password: "demo02!",  companyName: "한빛과학(주)",          bizNumber: "000-00-90015", ceoName: "이한빛", managerName: "한지훈", department: "구매팀",   contact: "010-0000-6003", email: "sales2@example.com",    address: "경기 안양시 동안구 시민대로 327 안양무역센터 12층", status: "활성",    joinDate: "2022-09-05" },
  { id: "C003", accountId: "donghaeng",    password: "demo03!",  companyName: "(주)동행코퍼레이션",     bizNumber: "000-00-90004", ceoName: "김동행", managerName: "김사원", department: "총무팀",   contact: "010-1234-5678", email: "chong2@example.com",    address: "서울 강남구 테헤란로 152 강남파이낸스센터 18층",   status: "활성",    joinDate: "2024-03-12" },
  { id: "C004", accountId: "nuri",     password: "demo04!",  companyName: "푸른누리협회",         bizNumber: "000-00-90012", ceoName: "정문수", managerName: "오현경", department: "사무국",   contact: "010-0000-6016", email: "office3@example.com", address: "서울 영등포구 국회대로76길 22 기계회관 신관 5층",  status: "활성",    joinDate: "2023-11-22" },
  { id: "C005", accountId: "badahyang",    password: "demo05!",  companyName: "(주)바다향",         bizNumber: "000-00-90023", ceoName: "한바른", managerName: "문선호", department: "영업팀",   contact: "010-0000-3005", email: "order@example.com",  address: "부산 서구 충무대로 380 부산공동어시장 3층",        status: "활성",    joinDate: "2024-01-30" },
  { id: "C006", accountId: "matkkal",  password: "demo06!",  companyName: "(주)맛깔채",            bizNumber: "000-00-90005", ceoName: "윤맛깔", managerName: "배수진", department: "운영팀",   contact: "010-0000-6012", email: "mgr@example.com",       address: "경기 광주시 곤지암읍 경충대로 33 맛깔물류센터",    status: "활성",    joinDate: "2024-08-14" },
  { id: "C007", accountId: "goimemorial", password: "demo07!",  companyName: "고이메모리얼",         bizNumber: "000-00-90018", ceoName: "고영진", managerName: "임가람", department: "관리부",   contact: "010-0000-3006", email: "info@example.com",         address: "서울 서초구 효령로 304 국제전자센터 12층",         status: "활성",    joinDate: "2023-06-09" },
  { id: "C008", accountId: "hangyeol-jms", password: "demo08!",  companyName: "법무법인 한결(정민수)",   bizNumber: "000-00-90001", ceoName: "정민수", managerName: "류현우", department: "송무팀",   contact: "010-0000-6017", email: "kds@example.com",      address: "서울 종로구 사직로8길 39 세양빌딩",               status: "활성",    joinDate: "2022-05-17" },
  { id: "C009", accountId: "demoflower",password: "demo09!",  companyName: "꽃집 C",             bizNumber: "000-00-90003", ceoName: "오온기", managerName: "신보라", department: "운영팀",   contact: "010-0000-3104", email: "hello2@example.com",   address: "서울 마포구 양화로 45 메세나폴리스 1층",           status: "활성",    joinDate: "2025-02-11" },
  { id: "C010", accountId: "singsing", password: "demo10!",  companyName: "(주)싱싱마켓",          bizNumber: "000-00-90016", ceoName: "신선우", managerName: "강민재", department: "구매팀",   contact: "010-0000-6009", email: "md@example.com",    address: "경기 용인시 기흥구 흥덕중앙로 120 흥덕IT밸리",     status: "활성",    joinDate: "2024-10-03" },
  { id: "C011", accountId: "daesung",    password: "demo11!",  companyName: "(주)대성금속",          bizNumber: "000-00-90007", ceoName: "강철민", managerName: "조성광", department: "자재팀",   contact: "010-0000-6015", email: "biz@example.com",      address: "인천 서구 백범로 707 대성금속 인천공장",          status: "활성",    joinDate: "2022-12-01" },
  { id: "C012", accountId: "onnuri",     password: "demo12!",  companyName: "(주)온누리헬스",            bizNumber: "000-00-90019", ceoName: "남보영", managerName: "한가은", department: "마케팅팀", contact: "010-0000-6007", email: "cs@example.com",        address: "충북 청주시 흥덕구 오송읍 오송생명1로 194",        status: "활성",    joinDate: "2023-03-27" },
  { id: "C013", accountId: "bareun",    password: "demo13!",  companyName: "법무법인 바른길",            bizNumber: "000-00-90013", ceoName: "황필립", managerName: "정다해", department: "사무국",   contact: "010-0000-3004", email: "office@example.com",      address: "서울 서초구 서초중앙로 160 법조타워 8층",         status: "활성",    joinDate: "2024-04-22" },
  { id: "C014", accountId: "daon",   password: "demo14!",  companyName: "(주)다온유통",          bizNumber: "000-00-90021", ceoName: "조대향", managerName: "윤석진", department: "물류팀",   contact: "010-0000-6004", email: "sales@example.com",   address: "광주 광산구 하남산단6번로 107",                  status: "활성",    joinDate: "2023-08-19" },
  { id: "C015", accountId: "parancode",      password: "demo15!",  companyName: "(주)파란코드",     bizNumber: "000-00-90010", ceoName: "황보라", managerName: "이서연", department: "경영지원", contact: "010-0000-6010", email: "partner@example.com",       address: "서울 강남구 테헤란로 131 한국타이어빌딩 16층",     status: "활성",    joinDate: "2025-05-08" },
  { id: "C016", accountId: "hangyeol-yja", password: "demo16!",  companyName: "법무법인 한결(윤지아)",   bizNumber: "000-00-90002", ceoName: "윤지아", managerName: "박준영", department: "자문팀",   contact: "010-0000-6018", email: "lbh@example.com",      address: "서울 종로구 사직로8길 39 세양빌딩",               status: "활성",    joinDate: "2024-02-14" },
  { id: "C017", accountId: "layered",    password: "demo17!",  companyName: "주식회사 레이어드",       bizNumber: "000-00-90024", ceoName: "정현우", managerName: "김태희", department: "운영팀",   contact: "010-0000-3105", email: "contact@example.com",   address: "서울 성동구 아차산로7길 18 성수SK V1 1동",         status: "승인대기", joinDate: "2026-06-09" },
  { id: "C018", accountId: "homebox",   password: "demo18!",  companyName: "(주)홈박스",              bizNumber: "000-00-90008", ceoName: "한정수", managerName: "서지원", department: "구매팀",   contact: "010-0000-6006", email: "order2@example.com",   address: "경기 김포시 양촌읍 황금로 124 홈박스물류센터",       status: "활성",    joinDate: "2023-10-11" },
  { id: "C019", accountId: "coretech",   password: "demo19!",  companyName: "(주)코어테크",        bizNumber: "000-00-90014", ceoName: "이상헌", managerName: "노태경", department: "경영지원", contact: "010-0000-6014", email: "admin@example.com",   address: "서울 금천구 가산디지털1로 168 우림라이온스밸리 A동", status: "활성",   joinDate: "2022-07-26" },
  { id: "C020", accountId: "hnbros",     password: "demo20!",  companyName: "주식회사 하늘브라더스",   bizNumber: "000-00-00020", ceoName: "박지훈", managerName: "최유진", department: "마케팅팀", contact: "010-0000-0120", email: "hello@example.com",        address: "서울 마포구 예시로29길 18",                    status: "승인대기", joinDate: "2026-06-15" },
];

/* ── per-client SETTLEMENTS (settlement.js fields + 3 checks) ── */
function settlementsFor(client, ci) {
  return [0, 1, 2, 3, 4, 5].map((m) => {
    const complete = m >= 2;   // older months: fully settled
    const inProgress = m === 1; // last month: agreed + issued, not paid yet
    const issueD = new Date(NOW.getFullYear(), NOW.getMonth() - m + 1, 1);
    const dueD = new Date(NOW.getFullYear(), NOW.getMonth() - m + 2, 0);
    const amount = 300000 + ci * 50000 + (5 - m) * 30000;
    return {
      id: `${client.id}-${ymLabel(m).replace(/[년월\s]/g, "")}`,
      발행일: fmtDot(issueD),
      정산기한: fmtDot(dueD),
      청구내역: `${ymLabel(m)} 꽃배달 이용금 청구`,
      청구년월: ymLabel(m),
      정산금액: won(amount),
      입금자: client.companyName,
      거래명세서동의: complete || inProgress ? "동의완료" : "동의대기",
      계산서발급: complete || inProgress ? "발급완료" : "동의하기",
      입금완료: complete ? "입금완료" : "미입금",
    };
  });
}

export const CLIENT_SETTLEMENTS = {};
INITIAL_CLIENTS.forEach((c, ci) => {
  CLIENT_SETTLEMENTS[c.id] = settlementsFor(c, ci);
});

/** Available billing year/month options (for the settlement selector). */
export const SETTLEMENT_YEARS = (() => {
  const ys = new Set();
  for (let m = 0; m <= 5; m++) ys.add(new Date(NOW.getFullYear(), NOW.getMonth() - m, 1).getFullYear());
  return [...ys].sort((a, b) => b - a);
})();
