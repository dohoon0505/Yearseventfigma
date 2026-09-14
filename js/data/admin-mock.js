/* ============================================================
   admin-mock.js — ADMIN console mock datasets.
   - INITIAL_CLIENTS: 거래처(client companies) — persisted/editable via store.
   - usageFor(client) / settlementsFor(client): 호출 시점에 client 레코드에서
     파생하는 lazy 목데이터(id 기준 메모이제이션). 정적 맵을 미리 굽지 않으므로
     UI로 새로 등록한 거래처도 정산 표·리포트에 즉시 나타난다.
   Dates are generated RELATIVE TO NOW so the date / year-month filters
   always have current data regardless of when the demo is viewed.
   ============================================================ */

const NOW = new Date();
/** 목데이터 생성 기준 시각. 화면의 '이번달/저번달' 기본값은 반드시 이 값을 써야
 *  자정·월 전환 후에도(모듈은 재평가되지 않으므로) 데이터 창과 어긋나지 않는다. */
export const DATA_NOW = NOW;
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
  { id: "C001", accountId: "saebom",  password: "demo01!",  companyName: "새봄푸드(주)",            bizNumber: "000-00-90009", ceoName: "김새봄", managerName: "정수민", department: "총무팀",   contact: "010-0000-6008", email: "chong3@example.com",  address: "서울 송파구 법원로 11 문정역테라타워 8층",          status: "활성",    joinDate: "2023-04-18", invoiceDay: "1" },
  { id: "C002", accountId: "hanbit",  password: "demo02!",  companyName: "한빛과학(주)",          bizNumber: "000-00-90015", ceoName: "이한빛", managerName: "한지훈", department: "구매팀",   contact: "010-0000-6003", email: "sales2@example.com",    address: "경기 안양시 동안구 시민대로 327 안양무역센터 12층", status: "활성",    joinDate: "2022-09-05", invoiceDay: "1" },
  { id: "C003", accountId: "donghaeng",    password: "demo03!",  companyName: "(주)동행코퍼레이션",     bizNumber: "000-00-90004", ceoName: "김동행", managerName: "김사원", department: "총무팀",   contact: "010-1234-5678", email: "chong2@example.com",    address: "서울 강남구 테헤란로 152 강남파이낸스센터 18층",   status: "활성",    joinDate: "2024-03-12", invoiceDay: "1" },
  { id: "C004", accountId: "nuri",     password: "demo04!",  companyName: "푸른누리협회",         bizNumber: "000-00-90012", ceoName: "정문수", managerName: "오현경", department: "사무국",   contact: "010-0000-6016", email: "office3@example.com", address: "서울 영등포구 국회대로76길 22 기계회관 신관 5층",  status: "활성",    joinDate: "2023-11-22", invoiceDay: "1" },
  { id: "C005", accountId: "badahyang",    password: "demo05!",  companyName: "(주)바다향",         bizNumber: "000-00-90023", ceoName: "한바른", managerName: "문선호", department: "영업팀",   contact: "010-0000-3005", email: "order@example.com",  address: "부산 서구 충무대로 380 부산공동어시장 3층",        status: "활성",    joinDate: "2024-01-30", invoiceDay: "1" },
  { id: "C006", accountId: "matkkal",  password: "demo06!",  companyName: "(주)맛깔채",            bizNumber: "000-00-90005", ceoName: "윤맛깔", managerName: "배수진", department: "운영팀",   contact: "010-0000-6012", email: "mgr@example.com",       address: "경기 광주시 곤지암읍 경충대로 33 맛깔물류센터",    status: "활성",    joinDate: "2024-08-14", invoiceDay: "1" },
  { id: "C007", accountId: "goimemorial", password: "demo07!",  companyName: "고이메모리얼",         bizNumber: "000-00-90018", ceoName: "고영진", managerName: "임가람", department: "관리부",   contact: "010-0000-3006", email: "info@example.com",         address: "서울 서초구 효령로 304 국제전자센터 12층",         status: "활성",    joinDate: "2023-06-09", invoiceDay: "1" },
  { id: "C008", accountId: "hangyeol-jms", password: "demo08!",  companyName: "법무법인 한결(정민수)",   bizNumber: "000-00-90001", ceoName: "정민수", managerName: "류현우", department: "송무팀",   contact: "010-0000-6017", email: "kds@example.com",      address: "서울 종로구 사직로8길 39 세양빌딩",               status: "활성",    joinDate: "2022-05-17", invoiceDay: "1" },
  { id: "C009", accountId: "demoflower",password: "demo09!",  companyName: "꽃집 C",             bizNumber: "000-00-90003", ceoName: "오온기", managerName: "신보라", department: "운영팀",   contact: "010-0000-3104", email: "hello2@example.com",   address: "서울 마포구 양화로 45 메세나폴리스 1층",           status: "활성",    joinDate: "2025-02-11", invoiceDay: "1" },
  { id: "C010", accountId: "singsing", password: "demo10!",  companyName: "(주)싱싱마켓",          bizNumber: "000-00-90016", ceoName: "신선우", managerName: "강민재", department: "구매팀",   contact: "010-0000-6009", email: "md@example.com",    address: "경기 용인시 기흥구 흥덕중앙로 120 흥덕IT밸리",     status: "활성",    joinDate: "2024-10-03", invoiceDay: "1" },
  { id: "C011", accountId: "daesung",    password: "demo11!",  companyName: "(주)대성금속",          bizNumber: "000-00-90007", ceoName: "강철민", managerName: "조성광", department: "자재팀",   contact: "010-0000-6015", email: "biz@example.com",      address: "인천 서구 백범로 707 대성금속 인천공장",          status: "활성",    joinDate: "2022-12-01", invoiceDay: "1" },
  { id: "C012", accountId: "onnuri",     password: "demo12!",  companyName: "(주)온누리헬스",            bizNumber: "000-00-90019", ceoName: "남보영", managerName: "한가은", department: "마케팅팀", contact: "010-0000-6007", email: "cs@example.com",        address: "충북 청주시 흥덕구 오송읍 오송생명1로 194",        status: "활성",    joinDate: "2023-03-27", invoiceDay: "1" },
  { id: "C013", accountId: "bareun",    password: "demo13!",  companyName: "법무법인 바른길",            bizNumber: "000-00-90013", ceoName: "황필립", managerName: "정다해", department: "사무국",   contact: "010-0000-3004", email: "office@example.com",      address: "서울 서초구 서초중앙로 160 법조타워 8층",         status: "활성",    joinDate: "2024-04-22", invoiceDay: "1" },
  { id: "C014", accountId: "daon",   password: "demo14!",  companyName: "(주)다온유통",          bizNumber: "000-00-90021", ceoName: "조대향", managerName: "윤석진", department: "물류팀",   contact: "010-0000-6004", email: "sales@example.com",   address: "광주 광산구 하남산단6번로 107",                  status: "활성",    joinDate: "2023-08-19", invoiceDay: "1" },
  { id: "C015", accountId: "parancode",      password: "demo15!",  companyName: "(주)파란코드",     bizNumber: "000-00-90010", ceoName: "황보라", managerName: "이서연", department: "경영지원", contact: "010-0000-6010", email: "partner@example.com",       address: "서울 강남구 테헤란로 131 한국타이어빌딩 16층",     status: "활성",    joinDate: "2025-05-08", invoiceDay: "1" },
  { id: "C016", accountId: "hangyeol-yja", password: "demo16!",  companyName: "법무법인 한결(윤지아)",   bizNumber: "000-00-90002", ceoName: "윤지아", managerName: "박준영", department: "자문팀",   contact: "010-0000-6018", email: "lbh@example.com",      address: "서울 종로구 사직로8길 39 세양빌딩",               status: "활성",    joinDate: "2024-02-14", invoiceDay: "1" },
  { id: "C017", accountId: "layered",    password: "demo17!",  companyName: "주식회사 레이어드",       bizNumber: "000-00-90024", ceoName: "정현우", managerName: "김태희", department: "운영팀",   contact: "010-0000-3105", email: "contact@example.com",   address: "서울 성동구 아차산로7길 18 성수SK V1 1동",         status: "승인대기", joinDate: "2026-06-09", invoiceDay: "1" },
  { id: "C018", accountId: "homebox",   password: "demo18!",  companyName: "(주)홈박스",              bizNumber: "000-00-90008", ceoName: "한정수", managerName: "서지원", department: "구매팀",   contact: "010-0000-6006", email: "order2@example.com",   address: "경기 김포시 양촌읍 황금로 124 홈박스물류센터",       status: "활성",    joinDate: "2023-10-11", invoiceDay: "1" },
  { id: "C019", accountId: "coretech",   password: "demo19!",  companyName: "(주)코어테크",        bizNumber: "000-00-90014", ceoName: "이상헌", managerName: "노태경", department: "경영지원", contact: "010-0000-6014", email: "admin@example.com",   address: "서울 금천구 가산디지털1로 168 우림라이온스밸리 A동", status: "활성",   joinDate: "2022-07-26", invoiceDay: "1" },
  { id: "C020", accountId: "hnbros",     password: "demo20!",  companyName: "주식회사 하늘브라더스",   bizNumber: "000-00-00020", ceoName: "박지훈", managerName: "최유진", department: "마케팅팀", contact: "010-0000-0120", email: "hello@example.com",        address: "서울 마포구 예시로29길 18",                    status: "승인대기", joinDate: "2026-06-15", invoiceDay: "1" },
  { id: "C021", accountId: "samplecorp",  password: "demo21!",  companyName: "주식회사 예시상사",      bizNumber: "000-00-00021", ceoName: "홍길동", managerName: "홍길동", department: "경영지원", contact: "010-0000-0201", email: "admin3@example.com",    address: "서울 중구 예시로 100 예시타워 3층 (주)올해의경조사", status: "활성", joinDate: "2023-02-01", invoiceDay: "1" },
  /* 대구가톨릭대 2건 — 동일 사업자번호·부서별 분리(기업B). 사업자번호 중복은 정상 시나리오다. */
  { id: "C022", accountId: "univ-secretary", password: "demo23!", companyName: "대구가톨릭대학교",      bizNumber: "000-00-00022", ceoName: "홍재근", managerName: "김가온", department: "비서팀",   contact: "010-0000-0122", email: "secretary@example.com",     address: "대구광역시 중구 예시로 112",                  status: "활성", joinDate: "2024-05-20", invoiceDay: "1" },
  { id: "C023", accountId: "univ-pr",        password: "demo24!", companyName: "대구가톨릭대학교",      bizNumber: "000-00-00022", ceoName: "홍재근", managerName: "정나윤", department: "홍보팀",   contact: "010-0000-0123", email: "pr@example.com",            address: "대구광역시 중구 예시로 112",                  status: "활성", joinDate: "2024-05-20", invoiceDay: "1" },
];

/* ── 거래처별·월별 이용 내역 (항목 카테고리 단위) ──────────────
   대시보드 인포그래픽·월간 분석 리포트의 원천 데이터.
   시드 고정 PRNG(mulberry32)로 결정적 생성 → 새로고침해도 값이 흔들리지 않는다.
   정산금액(settlementsFor)은 이 이용 내역의 합계에서 파생 → 표·차트·리포트 정합. */
/* 항목별 이용 비중은 개별 상품 단위(상품 규격 안내 = store.js ALL_PRODUCTS 와 동일). */
export const USAGE_CATEGORIES = [
  { key: "3단화환(기본형)",  unit: 50000 },
  { key: "3단화환(고급형)",  unit: 60000 },
  { key: "3단화환(특대형)",  unit: 75000 },
  { key: "4단화환(표준형)",  unit: 95000 },
  { key: "근조오브제(1단형)", unit: 50000 },
  { key: "근조바구니",       unit: 50000 },
  { key: "쌀화환(10kg)",     unit: 75000 },
  { key: "동양란(기본형)",   unit: 50000 },
  { key: "중형 꽃바구니",    unit: 80000 },
];
const CAT_WEIGHTS = [0.2, 0.1, 0.28, 0.14, 0.04, 0.03, 0.03, 0.11, 0.07]; // 상품별 이용 비중(대략, 합=1)

const mulberry32 = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** 거래처 id → 0-based 시퀀스. 배열 인덱스 대신 id를 쓰므로 목록에서 한 건을 지워도
 *  나머지 거래처의 과거 데이터가 흔들리지 않는다. */
const idNum = (id) => parseInt(String(id).replace(/\D/g, ""), 10) || 0;
/** 규모 계수는 20주기로 순환 — 21번째 이후 신규 거래처가 랭킹·도넛을 지배하지 않게. */
const scaleIdx = (ci) => ci % 20;

function usageMonth(ci, m) {
  const rnd = mulberry32(97 + ci * 131 + m * 17);
  const scale = 1 + scaleIdx(ci) * 0.35; // 거래처 규모 차이
  const growth = 1 + (5 - m) * 0.09;  // 최근 월일수록 이용 증가 추세
  const items = {};
  let orders = 0, total = 0;
  USAGE_CATEGORIES.forEach((cat, i) => {
    const base = 4 * scale * growth * CAT_WEIGHTS[i];
    const count = Math.max(0, Math.round(base + (rnd() - 0.35) * 3));
    items[cat.key] = { count, amount: count * cat.unit };
    orders += count;
    total += count * cat.unit;
  });
  if (orders === 0) { // 최소 1건 보장(빈 월 방지) — 3단화환(특대형)
    const f = USAGE_CATEGORIES[2];
    items[f.key] = { count: 1, amount: f.unit };
    orders = 1; total = f.unit;
  }
  return { items, orders, total };
}

/* ── lazy 파생 + 메모이제이션 ────────────────────────────────
   시드 배열을 미리 순회해 굽지 않고, 호출 시점에 client 레코드에서 파생한다.
   → UI로 새로 등록한 거래처도 정산 표·리포트에 즉시 나타난다(예전엔 통째로 누락).
   메모 키에는 "출력에 영향을 주는 필드"를 모두 넣어, 개명·발급일 변경이
   stale 캐시로 남지 않게 한다. */
const usageCache = new Map();
const settleCache = new Map();

/** usageFor(client)["YYYY년 MM월"] = { items:{카테고리:{count,amount}}, orders, total } */
export function usageFor(client) {
  const id = client.id;
  if (usageCache.has(id)) return usageCache.get(id);
  const ci = idNum(id) - 1;
  const byMonth = {};
  for (let m = 0; m <= 5; m++) byMonth[ymLabel(m)] = usageMonth(ci, m);
  usageCache.set(id, byMonth);
  return byMonth;
}

/** 거래처별 계산서 발급일(매월 N일, 1~28). 미설정·범위 밖이면 1일. */
export const INVOICE_DAYS = Array.from({ length: 28 }, (_, i) => String(i + 1));
export function invoiceDayOf(client) {
  const n = Number(client && client.invoiceDay);
  return n >= 1 && n <= 28 ? n : 1;
}

/* ── per-client SETTLEMENTS (settlement.js fields + 3 checks) ── */
export function settlementsFor(client) {
  const key = `${client.id}|${invoiceDayOf(client)}|${client.companyName}`;
  if (settleCache.has(key)) return settleCache.get(key);
  const day = invoiceDayOf(client);
  const usage = usageFor(client);
  const rows = [0, 1, 2, 3, 4, 5].map((m) => {
    const complete = m >= 2;   // older months: fully settled
    const inProgress = m === 1; // last month: agreed + issued, not paid yet
    // 발행일 = 귀속월 다음 달의 거래처 지정일. 정산기한 = 그 발행일이 속한 달의 말일.
    const issueD = new Date(NOW.getFullYear(), NOW.getMonth() - m + 1, day);
    const dueD = new Date(NOW.getFullYear(), NOW.getMonth() - m + 2, 0);
    const amount = usage[ymLabel(m)].total; // 이용 내역 합계에서 파생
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
  settleCache.set(key, rows);
  return rows;
}

/** report.js 계약 유지용 — { [clientId]: … } 맵으로 묶어 넘긴다. */
export const usageMap = (clients) => Object.fromEntries(clients.map((c) => [c.id, usageFor(c)]));
export const settlementsMap = (clients) => Object.fromEntries(clients.map((c) => [c.id, settlementsFor(c)]));

/** Available billing year/month options (for the settlement selector). */
export const SETTLEMENT_YEARS = (() => {
  const ys = new Set();
  for (let m = 0; m <= 5; m++) ys.add(new Date(NOW.getFullYear(), NOW.getMonth() - m, 1).getFullYear());
  return [...ys].sort((a, b) => b - a);
})();
