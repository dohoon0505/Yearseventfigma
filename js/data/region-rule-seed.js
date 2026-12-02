/* ============================================================
   region-rule-seed.js — 지역 규칙의 **시드**(처음 값) · import 0.

   구 시스템 '지역별 반입 리스트(503)' 25건과 기존 배송비 할증 13건을 합친 38건이다(flowerdel.pe.kr/adm2 · 2026-09-15 이관).
   ⚠️ **옮겨 온 실데이터다** — 맞추는 글자(sidoKw · regionKw · placeKw) · 허용 상품(allow) · 금액(fee) · 지역 표시명(region) ·
      안내 문구(notice)는 임의로 바꾸지 않는다(tools/test-region-rules.mjs 가 고치기 전 엔진의 판정과 한 글자씩 대조한다).
      운영 중 규칙 수정은 관리자 '지역별 반입설정' 화면으로 하고, 그 목록은 store `regionRules` 에 저장된다(처음 고칠 때부터 —
      그 전에는 이 시드를 그대로 읽는다). 판정 엔진은 data/intake-rules.js 이고 store 가 '지금 목록' 을 출처로 등록한다.

   규칙 한 줄(명세 5.6 RegionRule 의 데모 칸):
     id        "rN" — 등록 순서대로 매긴 번호(시드 r1~r38 은 옛 표의 배열 순서 · 밀양농협 r8). 지운 번호는 다시 쓰지 않는다(store regionRuleSeq)
     type      "blocked"(배송 불가) | "allowlist"(상품 제한 규칙) | "surcharge"(추가 배송비)
     sido      목록 표시용 시·도 — SIDO_LIST 17개 짧은 이름 가운데 하나(**판정에 쓰지 않는다**)
     sidoKw    시도 별칭 — 주소에 이 가운데 하나가 들어 있어야 맞는다(1개 이상)
     regionKw  시군구 — 주소에 이 가운데 하나가 들어 있어야 맞는다(1개 이상)
     placeKw   장소 — 상품 제한 규칙만 · 있으면 '장소를 정한 규칙'(2단계) · 비면 지역 전체(3단계)
     allow     허용 상품 — 상품 제한 규칙만 · 상품 이름에 (띄어쓰기를 빼고) 들어 있으면 맞는다(matchesProduct)
     notice    거래처에게 그대로 보이는 안내 문장 — 배송 불가 · 상품 제한 규칙만(추가 배송비는 "" — 문장은 region · fee 로 짓는다)
     fee       추가 배송비(원) — 추가 배송비만(그 밖 null)
     region    지역 표시명 — 추가 배송비만(그 밖 "")
     enabled   사용 여부 — 끈 규칙은 판정에서 빠진다(삭제와 별개)
     updatedBy / updatedAt  마지막으로 수정한 사람({ type, id, name, dept } — util/actor currentActor) · 시각("YYYY-MM-DD HH:mm") · 시드는 null(수정한 적 없음)

   같은 단계 안의 순서 = 배열 순서(= 등록 순서 · 새 규칙은 맨 끝). 평가 순서(정책)는 엔진 머리 주석.
   ============================================================ */

/** 17개 시·도 — 짧은 이름(저장값 · 목록 표시)과 주소에 쓰이는 표기들(경고 판정 재료). 순서는 행정 표준 순서. */
export const SIDO_FORMS = Object.freeze([
  ["서울", ["서울", "서울특별시"]],
  ["부산", ["부산", "부산광역시"]],
  ["대구", ["대구", "대구광역시"]],
  ["인천", ["인천", "인천광역시"]],
  ["광주", ["광주", "광주광역시"]],
  ["대전", ["대전", "대전광역시"]],
  ["울산", ["울산", "울산광역시"]],
  ["세종", ["세종", "세종특별자치시"]],
  ["경기", ["경기", "경기도"]],
  ["강원", ["강원", "강원도", "강원특별자치도"]],
  ["충북", ["충북", "충청북도"]],
  ["충남", ["충남", "충청남도"]],
  ["전북", ["전북", "전라북도", "전북특별자치도"]],
  ["전남", ["전남", "전라남도"]],
  ["경북", ["경북", "경상북도"]],
  ["경남", ["경남", "경상남도"]],
  ["제주", ["제주", "제주도", "제주특별자치도"]],
].map(([name, forms]) => Object.freeze([name, Object.freeze(forms)])));
/** 17개 시·도 짧은 이름(저장값). */
export const SIDO_LIST = Object.freeze(SIDO_FORMS.map(([n]) => n));
/** 옛 표기 → 17개 짧은 이름(옛 표의 sido · 옛 저장본을 읽을 때). 긴 표기(경상북도 · 제주특별자치도 …)는 SIDO_FORMS 에서 찾는다. */
export const SIDO_OF_LEGACY = Object.freeze({ "경기/인천": "경기", "제주도": "제주" });
/** 표기 하나 → 17개 짧은 이름 | "" — 짧은 이름 · 긴 표기 · 옛 표기('경기/인천') 모두 받는다. */
export function sidoNameOf(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (SIDO_OF_LEGACY[s]) return SIDO_OF_LEGACY[s];
  const hit = SIDO_FORMS.find(([, forms]) => forms.includes(s));
  return hit ? hit[0] : "";
}

/* 깊게 얼린다 — 읽는 쪽이 고쳐도 시드가 바뀌지 않게(사본은 store.regionRules() 가 준다). */
const freeze = (r) => Object.freeze({ ...r, sidoKw: Object.freeze(r.sidoKw), regionKw: Object.freeze(r.regionKw), placeKw: Object.freeze(r.placeKw), allow: Object.freeze(r.allow) });

/** 시드 38건 — 등록 순서(= 같은 단계 안의 적용 순서). */
export const REGION_RULE_SEED = Object.freeze([
  /* ── 배송 불가 ── */
  { id: "r1", type: "blocked", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["신안"], placeKw: [], allow: [], notice: "배송이 불가한 지역입니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r2", type: "blocked", sido: "충남", sidoKw: ["충남", "충청남도"], regionKw: ["계룡"], placeKw: [], allow: [], notice: "배송이 불가한 지역입니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  /* ── 상품 제한 · 장소를 정한 규칙(2단계) ── */
  { id: "r3", type: "allowlist", sido: "서울", sidoKw: ["서울"], regionKw: ["노원"], placeKw: ["더조은요양병원"], allow: ["근조오브제"], notice: "더조은요양병원은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r4", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["창녕"], placeKw: ["공설장례식장"], allow: ["근조바구니"], notice: "창녕 공설장례식장은 근조바구니만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r5", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["거제"], placeKw: ["거붕백병원"], allow: ["근조오브제"], notice: "거붕백병원은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r6", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["함안"], placeKw: ["하늘공원"], allow: ["근조바구니"], notice: "함안 하늘공원은 근조바구니만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r7", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["사천"], placeKw: ["공설장례식장"], allow: ["근조바구니"], notice: "사천 공설장례식장은 근조바구니만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r8", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["밀양"], placeKw: ["밀양농협"], allow: ["3단화환", "근조바구니", "쌀화환"], notice: "밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r9", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["양산"], placeKw: ["양산장례", "시민장례", "신세계병원"], allow: ["근조오브제"], notice: "이 장례식장은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r10", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["창원", "마산"], placeKw: ["상복고", "마산의료원", "동마산병원"], allow: ["근조바구니"], notice: "이 장례식장은 근조바구니만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r11", type: "allowlist", sido: "충남", sidoKw: ["충남", "충청남도"], regionKw: ["예산"], placeKw: ["중앙장례식장"], allow: ["쌀화환"], notice: "예산 중앙장례식장은 쌀화환만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r12", type: "allowlist", sido: "경기", sidoKw: ["경기", "인천"], regionKw: ["수원"], placeKw: ["연화장"], allow: ["근조오브제"], notice: "수원 연화장은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r13", type: "allowlist", sido: "세종", sidoKw: ["세종"], regionKw: ["세종"], placeKw: ["은하수공원"], allow: ["근조오브제"], notice: "세종 은하수공원은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r14", type: "allowlist", sido: "울산", sidoKw: ["울산"], regionKw: ["울주"], placeKw: ["하늘공원"], allow: ["근조오브제"], notice: "울주 하늘공원은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r15", type: "allowlist", sido: "대구", sidoKw: ["대구"], regionKw: ["북구"], placeKw: ["가톨릭병원", "경북요양병원"], allow: ["근조바구니"], notice: "이 장례식장은 근조바구니만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r16", type: "allowlist", sido: "부산", sidoKw: ["부산"], regionKw: ["부산"], placeKw: ["영락공원", "원자력병원", "착한전문장례식장", "빌리브세웅병원", "좌천봉생병원", "중앙U병원", "중앙 U병원"], allow: ["근조오브제"], notice: "이 장례식장은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  /* ── 상품 제한 · 지역 전체(3단계) ── */
  { id: "r17", type: "allowlist", sido: "경북", sidoKw: ["경북", "경상북도"], regionKw: ["청도"], placeKw: [], allow: ["쌀화환"], notice: "청도 지역은 쌀화환만 제작·반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r18", type: "allowlist", sido: "경북", sidoKw: ["경북", "경상북도"], regionKw: ["고령"], placeKw: [], allow: ["근조바구니"], notice: "고령 지역은 근조바구니만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r19", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["거창"], placeKw: [], allow: ["근조오브제"], notice: "거창 지역은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r20", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["산청"], placeKw: [], allow: ["쌀화환"], notice: "산청 지역은 쌀화환만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r21", type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["밀양"], placeKw: [], allow: ["쌀화환"], notice: "밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r22", type: "allowlist", sido: "전북", sidoKw: ["전북", "전라북도", "전북특별자치도"], regionKw: ["부안"], placeKw: [], allow: ["근조오브제"], notice: "부안 지역은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r23", type: "allowlist", sido: "전북", sidoKw: ["전북", "전라북도", "전북특별자치도"], regionKw: ["정읍", "남원"], placeKw: [], allow: ["근조오브제"], notice: "이 지역은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r24", type: "allowlist", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["완도"], placeKw: [], allow: ["쌀화환"], notice: "완도 지역은 쌀화환만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r25", type: "allowlist", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["여수"], placeKw: [], allow: ["근조오브제"], notice: "여수 지역은 근조오브제만 반입할 수 있습니다.", fee: null, region: "", enabled: true, updatedBy: null, updatedAt: null },
  /* ── 추가 배송비 ── */
  { id: "r26", type: "surcharge", sido: "제주", sidoKw: ["제주"], regionKw: ["제주시"], placeKw: [], allow: [], notice: "", fee: 10000, region: "제주시", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r27", type: "surcharge", sido: "제주", sidoKw: ["제주"], regionKw: ["서귀포시"], placeKw: [], allow: [], notice: "", fee: 20000, region: "서귀포시", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r28", type: "surcharge", sido: "경북", sidoKw: ["경북", "경상북도"], regionKw: ["울릉군"], placeKw: [], allow: [], notice: "", fee: 20000, region: "울릉군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r29", type: "surcharge", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["진도군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "진도군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r30", type: "surcharge", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["완도군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "완도군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r31", type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["철원군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "철원군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r32", type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["화천군"], placeKw: [], allow: [], notice: "", fee: 20000, region: "화천군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r33", type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["양구군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "양구군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r34", type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["인제군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "인제군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r35", type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["평창군"], placeKw: [], allow: [], notice: "", fee: 20000, region: "평창군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r36", type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["태백시"], placeKw: [], allow: [], notice: "", fee: 20000, region: "태백시", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r37", type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["고성군"], placeKw: [], allow: [], notice: "", fee: 20000, region: "고성군", enabled: true, updatedBy: null, updatedAt: null },
  { id: "r38", type: "surcharge", sido: "경기", sidoKw: ["경기"], regionKw: ["연천군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "연천군", enabled: true, updatedBy: null, updatedAt: null },
].map(freeze));

/** 시드 번호의 최댓값(38) — store 의 새 번호는 이 뒤부터(r39 …). */
export const REGION_RULE_SEED_MAX = REGION_RULE_SEED.reduce((m, r) => Math.max(m, Number(/^r(\d+)$/.exec(r.id)?.[1] || 0)), 0);

/** 시드 사본 — 줄마다 새 객체 · 배열 칸도 사본(얼린 시드를 고칠 수 있는 모양으로). */
export const seedRegionRules = () => REGION_RULE_SEED.map((r) => ({
  ...r, sidoKw: [...r.sidoKw], regionKw: [...r.regionKw], placeKw: [...r.placeKw], allow: [...r.allow],
}));
