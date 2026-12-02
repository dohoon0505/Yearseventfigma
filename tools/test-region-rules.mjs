/* ============================================================
   test-region-rules.mjs — 지역 규칙 엔진 · 저장소 토대(시안 X-3 '지역별 반입설정' · 명세 5.6 · 6.5) 회귀 테스트
   실행:  node tools/test-region-rules.mjs   (의존성 없음 · 실패하면 exit 1)

   저장소는 메모리 대역이다(setItem 을 일부러 실패시켜 '저장 공간 부족' 도 본다). 다루는 것:
     ① 황금값 — 고치기 전(HEAD) 엔진으로 뽑은 판정(시드 38건마다 그 규칙의 글자로 만든 주소 + 밀양농협 · 밀양 일반 · 신안 · 계룡 ·
        제주시 · 서귀포시 · 완도 겹침 · 부산 영락공원 · 규칙 없는 주소 · 빈 주소) · surchargeFor · deliveryFeeFor · matchesProduct ·
        포털 안내 문장 · 포털이 파는 상품. **기대값은 손으로 고치지 않는다** — 다르면 엔진이 바뀐 것이다.
     ② 시드 모양 — 38건 · 번호 r1~r38 · 밀양농협 r8 · 모두 사용 · 표시용 sido 17개 · 판정 칸은 옛 표 그대로
     ③ 엔진 새 칸 — ruleIds · 단계별 규칙 · 가려진 규칙과 그 이유
     ④ 끈 규칙 — 판정에서 빠지고 같은 단계 다음 규칙이 대신 걸림
     ⑤ 출처 등록 — store 가 등록한 목록으로 판정 · 다른 출처 등록 · 금액 경로(surchargeOf · autoAmount)까지
     ⑥ 저장 — 처음 고칠 때부터 저장(다른 쓰기에 시드가 굳지 않음) · 새 번호 · 지운 번호 다시 안 씀 · 저장 실패 되돌림
     ⑦ 옛 저장본 — 칸 없음 · null → 시드 · 빈 배열 → 빈 목록 · 깨진 줄 버림 · 옛 sido 표기
   자료 층(data/region-rules.js · region-rule-check.js · kr-districts.js):
     ⑧ 행정구역 표 — 시·도 17개 · 시·도마다 개수 · 시드 시군구가 표에 있음
     ⑨ 검사 — 칸마다 오류 · 푸터 차례 · 금액 파서(거부 다섯) · 정리(같은 값 · 안쪽 띄어쓰기 · 종류 밖 칸) · 결과 문장 · changed
     ⑩ 쓰기 — 추가는 맨 끝 · 수정은 자리 유지(종류 변경 포함) · 같은 값은 쓰지 않음 · 끄기 · 삭제 · 번호 다시 쓰지 않음 · 저장 실패
     ⑪ 목록 · 찾기 · 규칙을 부르는 글 · 더하지 않는 거래처(탈퇴 · 감춤 제외)
     ⑫ 경고 일곱 가지 — 서는 예와 서지 않는 예(강원 · 대구 = 안 섬 · 전남만 = 섬 · 북구 · 고성군 · 완도 겹침 · 신안 가림 · 밀양농협 · 포털 22건 · 바구니)
     ⑬ 주소 미리 확인 6종 · 저장 전 작업본으로
     ⑭ 저장 전 확인 재료(금액 오름 · 내림 · 새 규칙)
   주문 창의 지역 규칙 알림(시안 O-11 · data/region-alert.js — 엔진은 고치지 않는다):
     ⑮ 알림 갈래 · '{곳}' 글 두 꼴 · 이력 글 · 확인 기록(regionAck) 판정 · 상자 세 줄 · 금액 구성 글(옛 위저드 글자 그대로) ·
        다시 채움 판정 · B2C 자동 금액(서귀포 70,000 · 신안 50,000)
   ============================================================ */
process.env.TZ = "Asia/Seoul";
let failSet = false;
const mem = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (failSet) throw new Error("QuotaExceededError"); m.set(k, String(v)); },
    removeItem: (k) => m.delete(k),
    _m: m,
  };
};
globalThis.localStorage = mem();
globalThis.sessionStorage = mem();
/* ⑦ 의 자식 프로세스 갈래 — 넘겨받은 저장본을 넣고 store 를 띄워(hydrate) 결과만 찍고 끝난다. */
if (process.env.REGION_DUMP) {
  localStorage.setItem("yeop.store.v5", process.env.REGION_DUMP);
  const R0 = new URL("../js/", import.meta.url).href;
  const S0 = await import(R0 + "store.js");
  const E0 = await import(R0 + "data/intake-rules.js");
  S0.store.hydrate(); // 앱은 main.js 가 부른다
  const list = S0.store.regionRules();
  console.log("DUMP" + JSON.stringify({
    isSeed: S0.store.regionRulesIsSeed(), ids: list.map((r) => r.id), sido: list.map((r) => r.sido), enabled: list.map((r) => r.enabled),
    wando: E0.evaluateAddress("전남 완도군 완도읍").fee, sinan: E0.evaluateAddress("전남 신안군 압해읍").blocked, nextId: S0.newRegionRuleId(),
  }));
  process.exit(0);
}

const R = new URL("../js/", import.meta.url).href;
/* store 를 먼저 — 엔진 출처를 등록한다(같은 모듈 주소여야 같은 인스턴스다) */
const S = await import(R + "store.js");
const { store } = S;
const ENG = await import(R + "data/intake-rules.js");
const FEES = await import(R + "data/delivery-fees.js");

let pass = 0, fail = 0;
const bad = [];
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; bad.push(`${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)}`); }
};
const OLD5 = (r) => ({ blocked: r.blocked, notice: r.notice, fee: r.fee, region: r.region, allowOnly: r.allowOnly });

/* ── 황금값 — 고치기 전(HEAD 9001f435) 엔진으로 뽑았다. 손으로 고치지 말 것 ───────────────── */
/* 옛 REGION_RULES 38건의 판정 칸(type · sidoKw · regionKw · placeKw · allow · notice · fee · region) — 배열 순서 그대로 */
const GOLD_RULES = [
  {"type":"blocked","sido":"전남","sidoKw":["전남","전라남도"],"regionKw":["신안"],"notice":"배송이 불가한 지역입니다."},
  {"type":"blocked","sido":"충남","sidoKw":["충남","충청남도"],"regionKw":["계룡"],"notice":"배송이 불가한 지역입니다."},
  {"type":"allowlist","sido":"서울","sidoKw":["서울"],"regionKw":["노원"],"placeKw":["더조은요양병원"],"allow":["근조오브제"],"notice":"더조은요양병원은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["창녕"],"placeKw":["공설장례식장"],"allow":["근조바구니"],"notice":"창녕 공설장례식장은 근조바구니만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["거제"],"placeKw":["거붕백병원"],"allow":["근조오브제"],"notice":"거붕백병원은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["함안"],"placeKw":["하늘공원"],"allow":["근조바구니"],"notice":"함안 하늘공원은 근조바구니만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["사천"],"placeKw":["공설장례식장"],"allow":["근조바구니"],"notice":"사천 공설장례식장은 근조바구니만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["밀양"],"placeKw":["밀양농협"],"allow":["3단화환","근조바구니","쌀화환"],"notice":"밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["양산"],"placeKw":["양산장례","시민장례","신세계병원"],"allow":["근조오브제"],"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["창원","마산"],"placeKw":["상복고","마산의료원","동마산병원"],"allow":["근조바구니"],"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"충남","sidoKw":["충남","충청남도"],"regionKw":["예산"],"placeKw":["중앙장례식장"],"allow":["쌀화환"],"notice":"예산 중앙장례식장은 쌀화환만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경기/인천","sidoKw":["경기","인천"],"regionKw":["수원"],"placeKw":["연화장"],"allow":["근조오브제"],"notice":"수원 연화장은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"세종","sidoKw":["세종"],"regionKw":["세종"],"placeKw":["은하수공원"],"allow":["근조오브제"],"notice":"세종 은하수공원은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"울산","sidoKw":["울산"],"regionKw":["울주"],"placeKw":["하늘공원"],"allow":["근조오브제"],"notice":"울주 하늘공원은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"대구","sidoKw":["대구"],"regionKw":["북구"],"placeKw":["가톨릭병원","경북요양병원"],"allow":["근조바구니"],"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"부산","sidoKw":["부산"],"regionKw":["부산"],"placeKw":["영락공원","원자력병원","착한전문장례식장","빌리브세웅병원","좌천봉생병원","중앙U병원","중앙 U병원"],"allow":["근조오브제"],"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경북","sidoKw":["경북","경상북도"],"regionKw":["청도"],"allow":["쌀화환"],"notice":"청도 지역은 쌀화환만 제작·반입할 수 있습니다."},
  {"type":"allowlist","sido":"경북","sidoKw":["경북","경상북도"],"regionKw":["고령"],"allow":["근조바구니"],"notice":"고령 지역은 근조바구니만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["거창"],"allow":["근조오브제"],"notice":"거창 지역은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["산청"],"allow":["쌀화환"],"notice":"산청 지역은 쌀화환만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"경남","sidoKw":["경남","경상남도"],"regionKw":["밀양"],"allow":["쌀화환"],"notice":"밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"전북","sidoKw":["전북","전라북도","전북특별자치도"],"regionKw":["부안"],"allow":["근조오브제"],"notice":"부안 지역은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"전북","sidoKw":["전북","전라북도","전북특별자치도"],"regionKw":["정읍","남원"],"allow":["근조오브제"],"notice":"이 지역은 근조오브제만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"전남","sidoKw":["전남","전라남도"],"regionKw":["완도"],"allow":["쌀화환"],"notice":"완도 지역은 쌀화환만 반입할 수 있습니다."},
  {"type":"allowlist","sido":"전남","sidoKw":["전남","전라남도"],"regionKw":["여수"],"allow":["근조오브제"],"notice":"여수 지역은 근조오브제만 반입할 수 있습니다."},
  {"type":"surcharge","sido":"제주도","sidoKw":["제주"],"regionKw":["제주시"],"fee":10000,"region":"제주시"},
  {"type":"surcharge","sido":"제주도","sidoKw":["제주"],"regionKw":["서귀포시"],"fee":20000,"region":"서귀포시"},
  {"type":"surcharge","sido":"경상북도","sidoKw":["경북","경상북도"],"regionKw":["울릉군"],"fee":20000,"region":"울릉군"},
  {"type":"surcharge","sido":"전라남도","sidoKw":["전남","전라남도"],"regionKw":["진도군"],"fee":10000,"region":"진도군"},
  {"type":"surcharge","sido":"전라남도","sidoKw":["전남","전라남도"],"regionKw":["완도군"],"fee":10000,"region":"완도군"},
  {"type":"surcharge","sido":"강원도","sidoKw":["강원"],"regionKw":["철원군"],"fee":10000,"region":"철원군"},
  {"type":"surcharge","sido":"강원도","sidoKw":["강원"],"regionKw":["화천군"],"fee":20000,"region":"화천군"},
  {"type":"surcharge","sido":"강원도","sidoKw":["강원"],"regionKw":["양구군"],"fee":10000,"region":"양구군"},
  {"type":"surcharge","sido":"강원도","sidoKw":["강원"],"regionKw":["인제군"],"fee":10000,"region":"인제군"},
  {"type":"surcharge","sido":"강원도","sidoKw":["강원"],"regionKw":["평창군"],"fee":20000,"region":"평창군"},
  {"type":"surcharge","sido":"강원도","sidoKw":["강원"],"regionKw":["태백시"],"fee":20000,"region":"태백시"},
  {"type":"surcharge","sido":"강원도","sidoKw":["강원"],"regionKw":["고성군"],"fee":20000,"region":"고성군"},
  {"type":"surcharge","sido":"경기도","sidoKw":["경기"],"regionKw":["연천군"],"fee":10000,"region":"연천군"},
];
/* 주소 → evaluateAddress(옛 다섯 칸) */
const GOLD_EVAL = [
  ["전남 신안", {"blocked":true,"notice":"배송이 불가한 지역입니다.","fee":0,"region":"신안","allowOnly":[]}],
  ["전라남도 신안", {"blocked":true,"notice":"배송이 불가한 지역입니다.","fee":0,"region":"신안","allowOnly":[]}],
  ["충남 계룡", {"blocked":true,"notice":"배송이 불가한 지역입니다.","fee":0,"region":"계룡","allowOnly":[]}],
  ["충청남도 계룡", {"blocked":true,"notice":"배송이 불가한 지역입니다.","fee":0,"region":"계룡","allowOnly":[]}],
  ["서울 노원 더조은요양병원", {"blocked":false,"notice":"더조은요양병원은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"노원","allowOnly":["근조오브제"]}],
  ["경남 창녕 공설장례식장", {"blocked":false,"notice":"창녕 공설장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창녕","allowOnly":["근조바구니"]}],
  ["경상남도 창녕 공설장례식장", {"blocked":false,"notice":"창녕 공설장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창녕","allowOnly":["근조바구니"]}],
  ["경남 거제 거붕백병원", {"blocked":false,"notice":"거붕백병원은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"거제","allowOnly":["근조오브제"]}],
  ["경상남도 거제 거붕백병원", {"blocked":false,"notice":"거붕백병원은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"거제","allowOnly":["근조오브제"]}],
  ["경남 함안 하늘공원", {"blocked":false,"notice":"함안 하늘공원은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"함안","allowOnly":["근조바구니"]}],
  ["경상남도 함안 하늘공원", {"blocked":false,"notice":"함안 하늘공원은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"함안","allowOnly":["근조바구니"]}],
  ["경남 사천 공설장례식장", {"blocked":false,"notice":"사천 공설장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"사천","allowOnly":["근조바구니"]}],
  ["경상남도 사천 공설장례식장", {"blocked":false,"notice":"사천 공설장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"사천","allowOnly":["근조바구니"]}],
  ["경남 밀양 밀양농협", {"blocked":false,"notice":"밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다.","fee":0,"region":"밀양","allowOnly":["3단화환","근조바구니","쌀화환"]}],
  ["경상남도 밀양 밀양농협", {"blocked":false,"notice":"밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다.","fee":0,"region":"밀양","allowOnly":["3단화환","근조바구니","쌀화환"]}],
  ["경남 양산 양산장례", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"양산","allowOnly":["근조오브제"]}],
  ["경남 양산 시민장례", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"양산","allowOnly":["근조오브제"]}],
  ["경남 양산 신세계병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"양산","allowOnly":["근조오브제"]}],
  ["경상남도 양산 양산장례", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"양산","allowOnly":["근조오브제"]}],
  ["경상남도 양산 시민장례", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"양산","allowOnly":["근조오브제"]}],
  ["경상남도 양산 신세계병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"양산","allowOnly":["근조오브제"]}],
  ["경남 창원 상복고", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경남 창원 마산의료원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경남 창원 동마산병원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경남 마산 상복고", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경남 마산 마산의료원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경남 마산 동마산병원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경상남도 창원 상복고", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경상남도 창원 마산의료원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경상남도 창원 동마산병원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경상남도 마산 상복고", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경상남도 마산 마산의료원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["경상남도 마산 동마산병원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"창원","allowOnly":["근조바구니"]}],
  ["충남 예산 중앙장례식장", {"blocked":false,"notice":"예산 중앙장례식장은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"예산","allowOnly":["쌀화환"]}],
  ["충청남도 예산 중앙장례식장", {"blocked":false,"notice":"예산 중앙장례식장은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"예산","allowOnly":["쌀화환"]}],
  ["경기 수원 연화장", {"blocked":false,"notice":"수원 연화장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"수원","allowOnly":["근조오브제"]}],
  ["인천 수원 연화장", {"blocked":false,"notice":"수원 연화장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"수원","allowOnly":["근조오브제"]}],
  ["세종 세종 은하수공원", {"blocked":false,"notice":"세종 은하수공원은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"세종","allowOnly":["근조오브제"]}],
  ["울산 울주 하늘공원", {"blocked":false,"notice":"울주 하늘공원은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"울주","allowOnly":["근조오브제"]}],
  ["대구 북구 가톨릭병원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"북구","allowOnly":["근조바구니"]}],
  ["대구 북구 경북요양병원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"북구","allowOnly":["근조바구니"]}],
  ["부산 부산 영락공원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산 부산 원자력병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산 부산 착한전문장례식장", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산 부산 빌리브세웅병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산 부산 좌천봉생병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산 부산 중앙U병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산 부산 중앙 U병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["경북 청도", {"blocked":false,"notice":"청도 지역은 쌀화환만 제작·반입할 수 있습니다.","fee":0,"region":"청도","allowOnly":["쌀화환"]}],
  ["경상북도 청도", {"blocked":false,"notice":"청도 지역은 쌀화환만 제작·반입할 수 있습니다.","fee":0,"region":"청도","allowOnly":["쌀화환"]}],
  ["경북 고령", {"blocked":false,"notice":"고령 지역은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"고령","allowOnly":["근조바구니"]}],
  ["경상북도 고령", {"blocked":false,"notice":"고령 지역은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"고령","allowOnly":["근조바구니"]}],
  ["경남 거창", {"blocked":false,"notice":"거창 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"거창","allowOnly":["근조오브제"]}],
  ["경상남도 거창", {"blocked":false,"notice":"거창 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"거창","allowOnly":["근조오브제"]}],
  ["경남 산청", {"blocked":false,"notice":"산청 지역은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"산청","allowOnly":["쌀화환"]}],
  ["경상남도 산청", {"blocked":false,"notice":"산청 지역은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"산청","allowOnly":["쌀화환"]}],
  ["경남 밀양", {"blocked":false,"notice":"밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"밀양","allowOnly":["쌀화환"]}],
  ["경상남도 밀양", {"blocked":false,"notice":"밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"밀양","allowOnly":["쌀화환"]}],
  ["전북 부안", {"blocked":false,"notice":"부안 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부안","allowOnly":["근조오브제"]}],
  ["전라북도 부안", {"blocked":false,"notice":"부안 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부안","allowOnly":["근조오브제"]}],
  ["전북특별자치도 부안", {"blocked":false,"notice":"부안 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부안","allowOnly":["근조오브제"]}],
  ["전북 정읍", {"blocked":false,"notice":"이 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"정읍","allowOnly":["근조오브제"]}],
  ["전북 남원", {"blocked":false,"notice":"이 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"정읍","allowOnly":["근조오브제"]}],
  ["전라북도 정읍", {"blocked":false,"notice":"이 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"정읍","allowOnly":["근조오브제"]}],
  ["전라북도 남원", {"blocked":false,"notice":"이 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"정읍","allowOnly":["근조오브제"]}],
  ["전북특별자치도 정읍", {"blocked":false,"notice":"이 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"정읍","allowOnly":["근조오브제"]}],
  ["전북특별자치도 남원", {"blocked":false,"notice":"이 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"정읍","allowOnly":["근조오브제"]}],
  ["전남 완도", {"blocked":false,"notice":"완도 지역은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"완도","allowOnly":["쌀화환"]}],
  ["전라남도 완도", {"blocked":false,"notice":"완도 지역은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"완도","allowOnly":["쌀화환"]}],
  ["전남 여수", {"blocked":false,"notice":"여수 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"여수","allowOnly":["근조오브제"]}],
  ["전라남도 여수", {"blocked":false,"notice":"여수 지역은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"여수","allowOnly":["근조오브제"]}],
  ["제주 제주시", {"blocked":false,"notice":"","fee":10000,"region":"제주시","allowOnly":[]}],
  ["제주 서귀포시", {"blocked":false,"notice":"","fee":20000,"region":"서귀포시","allowOnly":[]}],
  ["경북 울릉군", {"blocked":false,"notice":"","fee":20000,"region":"울릉군","allowOnly":[]}],
  ["경상북도 울릉군", {"blocked":false,"notice":"","fee":20000,"region":"울릉군","allowOnly":[]}],
  ["전남 진도군", {"blocked":false,"notice":"","fee":10000,"region":"진도군","allowOnly":[]}],
  ["전라남도 진도군", {"blocked":false,"notice":"","fee":10000,"region":"진도군","allowOnly":[]}],
  ["전남 완도군", {"blocked":false,"notice":"완도 지역은 쌀화환만 반입할 수 있습니다.","fee":10000,"region":"완도군","allowOnly":["쌀화환"]}],
  ["전라남도 완도군", {"blocked":false,"notice":"완도 지역은 쌀화환만 반입할 수 있습니다.","fee":10000,"region":"완도군","allowOnly":["쌀화환"]}],
  ["강원 철원군", {"blocked":false,"notice":"","fee":10000,"region":"철원군","allowOnly":[]}],
  ["강원 화천군", {"blocked":false,"notice":"","fee":20000,"region":"화천군","allowOnly":[]}],
  ["강원 양구군", {"blocked":false,"notice":"","fee":10000,"region":"양구군","allowOnly":[]}],
  ["강원 인제군", {"blocked":false,"notice":"","fee":10000,"region":"인제군","allowOnly":[]}],
  ["강원 평창군", {"blocked":false,"notice":"","fee":20000,"region":"평창군","allowOnly":[]}],
  ["강원 태백시", {"blocked":false,"notice":"","fee":20000,"region":"태백시","allowOnly":[]}],
  ["강원 고성군", {"blocked":false,"notice":"","fee":20000,"region":"고성군","allowOnly":[]}],
  ["경기 연천군", {"blocked":false,"notice":"","fee":10000,"region":"연천군","allowOnly":[]}],
  ["경남 밀양시 삼문동 밀양농협 장례식장", {"blocked":false,"notice":"밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다.","fee":0,"region":"밀양","allowOnly":["3단화환","근조바구니","쌀화환"]}],
  ["경남 밀양시 내이동 밀양병원 장례식장", {"blocked":false,"notice":"밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다.","fee":0,"region":"밀양","allowOnly":["쌀화환"]}],
  ["경상남도 밀양시 밀양농협", {"blocked":false,"notice":"밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다.","fee":0,"region":"밀양","allowOnly":["3단화환","근조바구니","쌀화환"]}],
  ["전남 신안군 압해읍", {"blocked":true,"notice":"배송이 불가한 지역입니다.","fee":0,"region":"신안","allowOnly":[]}],
  ["전라남도 신안군 지도읍", {"blocked":true,"notice":"배송이 불가한 지역입니다.","fee":0,"region":"신안","allowOnly":[]}],
  ["충남 계룡시 엄사면", {"blocked":true,"notice":"배송이 불가한 지역입니다.","fee":0,"region":"계룡","allowOnly":[]}],
  ["제주특별자치도 제주시 연동", {"blocked":false,"notice":"","fee":10000,"region":"제주시","allowOnly":[]}],
  ["제주특별자치도 서귀포시 중문동", {"blocked":false,"notice":"","fee":20000,"region":"서귀포시","allowOnly":[]}],
  ["제주 제주시 노형동 123", {"blocked":false,"notice":"","fee":10000,"region":"제주시","allowOnly":[]}],
  ["전남 완도군 완도읍", {"blocked":false,"notice":"완도 지역은 쌀화환만 반입할 수 있습니다.","fee":10000,"region":"완도군","allowOnly":["쌀화환"]}],
  ["전라남도 완도군 노화읍", {"blocked":false,"notice":"완도 지역은 쌀화환만 반입할 수 있습니다.","fee":10000,"region":"완도군","allowOnly":["쌀화환"]}],
  ["부산 사하구 영락공원 장례식장", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산광역시 금정구 영락공원로 22", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["부산 기장군 좌천봉생병원", {"blocked":false,"notice":"이 장례식장은 근조오브제만 반입할 수 있습니다.","fee":0,"region":"부산","allowOnly":["근조오브제"]}],
  ["경남 고성군 고성읍", {"blocked":false,"notice":"","fee":0,"region":"","allowOnly":[]}],
  ["강원도 고성군 간성읍", {"blocked":false,"notice":"","fee":20000,"region":"고성군","allowOnly":[]}],
  ["강원특별자치도 철원군 갈말읍", {"blocked":false,"notice":"","fee":10000,"region":"철원군","allowOnly":[]}],
  ["대구 북구 침산동 가톨릭병원", {"blocked":false,"notice":"이 장례식장은 근조바구니만 반입할 수 있습니다.","fee":0,"region":"북구","allowOnly":["근조바구니"]}],
  ["부산 북구 구포동", {"blocked":false,"notice":"","fee":0,"region":"","allowOnly":[]}],
  ["서울 종로구 세종대로 175", {"blocked":false,"notice":"","fee":0,"region":"","allowOnly":[]}],
  ["서울 강남구 테헤란로 152", {"blocked":false,"notice":"","fee":0,"region":"","allowOnly":[]}],
  ["경기 성남시 분당구 정자동", {"blocked":false,"notice":"","fee":0,"region":"","allowOnly":[]}],
  ["", {"blocked":false,"notice":"","fee":0,"region":"","allowOnly":[]}],
];
/* 주소 → 포털 2단계 안내 줄(거래처 설정 없음 — 옛 order.js renderDelivFeeNote 의 글 그대로) */
const GOLD_SENTENCES = [
  ["전남 신안", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."]],
  ["전라남도 신안", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."]],
  ["충남 계룡", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."]],
  ["충청남도 계룡", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."]],
  ["서울 노원 더조은요양병원", ["더조은요양병원은 근조오브제만 반입할 수 있습니다."]],
  ["경남 창녕 공설장례식장", ["창녕 공설장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 창녕 공설장례식장", ["창녕 공설장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경남 거제 거붕백병원", ["거붕백병원은 근조오브제만 반입할 수 있습니다."]],
  ["경상남도 거제 거붕백병원", ["거붕백병원은 근조오브제만 반입할 수 있습니다."]],
  ["경남 함안 하늘공원", ["함안 하늘공원은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 함안 하늘공원", ["함안 하늘공원은 근조바구니만 반입할 수 있습니다."]],
  ["경남 사천 공설장례식장", ["사천 공설장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 사천 공설장례식장", ["사천 공설장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경남 밀양 밀양농협", ["밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다."]],
  ["경상남도 밀양 밀양농협", ["밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다."]],
  ["경남 양산 양산장례", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경남 양산 시민장례", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경남 양산 신세계병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경상남도 양산 양산장례", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경상남도 양산 시민장례", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경상남도 양산 신세계병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경남 창원 상복고", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경남 창원 마산의료원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경남 창원 동마산병원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경남 마산 상복고", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경남 마산 마산의료원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경남 마산 동마산병원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 창원 상복고", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 창원 마산의료원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 창원 동마산병원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 마산 상복고", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 마산 마산의료원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["경상남도 마산 동마산병원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["충남 예산 중앙장례식장", ["예산 중앙장례식장은 쌀화환만 반입할 수 있습니다."]],
  ["충청남도 예산 중앙장례식장", ["예산 중앙장례식장은 쌀화환만 반입할 수 있습니다."]],
  ["경기 수원 연화장", ["수원 연화장은 근조오브제만 반입할 수 있습니다."]],
  ["인천 수원 연화장", ["수원 연화장은 근조오브제만 반입할 수 있습니다."]],
  ["세종 세종 은하수공원", ["세종 은하수공원은 근조오브제만 반입할 수 있습니다."]],
  ["울산 울주 하늘공원", ["울주 하늘공원은 근조오브제만 반입할 수 있습니다."]],
  ["대구 북구 가톨릭병원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["대구 북구 경북요양병원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["부산 부산 영락공원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산 부산 원자력병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산 부산 착한전문장례식장", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산 부산 빌리브세웅병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산 부산 좌천봉생병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산 부산 중앙U병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산 부산 중앙 U병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경북 청도", ["청도 지역은 쌀화환만 제작·반입할 수 있습니다."]],
  ["경상북도 청도", ["청도 지역은 쌀화환만 제작·반입할 수 있습니다."]],
  ["경북 고령", ["고령 지역은 근조바구니만 반입할 수 있습니다."]],
  ["경상북도 고령", ["고령 지역은 근조바구니만 반입할 수 있습니다."]],
  ["경남 거창", ["거창 지역은 근조오브제만 반입할 수 있습니다."]],
  ["경상남도 거창", ["거창 지역은 근조오브제만 반입할 수 있습니다."]],
  ["경남 산청", ["산청 지역은 쌀화환만 반입할 수 있습니다."]],
  ["경상남도 산청", ["산청 지역은 쌀화환만 반입할 수 있습니다."]],
  ["경남 밀양", ["밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다."]],
  ["경상남도 밀양", ["밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다."]],
  ["전북 부안", ["부안 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전라북도 부안", ["부안 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전북특별자치도 부안", ["부안 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전북 정읍", ["이 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전북 남원", ["이 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전라북도 정읍", ["이 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전라북도 남원", ["이 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전북특별자치도 정읍", ["이 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전북특별자치도 남원", ["이 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전남 완도", ["완도 지역은 쌀화환만 반입할 수 있습니다."]],
  ["전라남도 완도", ["완도 지역은 쌀화환만 반입할 수 있습니다."]],
  ["전남 여수", ["여수 지역은 근조오브제만 반입할 수 있습니다."]],
  ["전라남도 여수", ["여수 지역은 근조오브제만 반입할 수 있습니다."]],
  ["제주 제주시", ["제주시 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["제주 서귀포시", ["서귀포시 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["경북 울릉군", ["울릉군 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["경상북도 울릉군", ["울릉군 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["전남 진도군", ["진도군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["전라남도 진도군", ["진도군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["전남 완도군", ["완도 지역은 쌀화환만 반입할 수 있습니다.","완도군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["전라남도 완도군", ["완도 지역은 쌀화환만 반입할 수 있습니다.","완도군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["강원 철원군", ["철원군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["강원 화천군", ["화천군 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["강원 양구군", ["양구군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["강원 인제군", ["인제군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["강원 평창군", ["평창군 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["강원 태백시", ["태백시 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["강원 고성군", ["고성군 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["경기 연천군", ["연천군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["경남 밀양시 삼문동 밀양농협 장례식장", ["밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다."]],
  ["경남 밀양시 내이동 밀양병원 장례식장", ["밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다."]],
  ["경상남도 밀양시 밀양농협", ["밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다."]],
  ["전남 신안군 압해읍", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."]],
  ["전라남도 신안군 지도읍", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."]],
  ["충남 계룡시 엄사면", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."]],
  ["제주특별자치도 제주시 연동", ["제주시 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["제주특별자치도 서귀포시 중문동", ["서귀포시 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["제주 제주시 노형동 123", ["제주시 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["전남 완도군 완도읍", ["완도 지역은 쌀화환만 반입할 수 있습니다.","완도군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["전라남도 완도군 노화읍", ["완도 지역은 쌀화환만 반입할 수 있습니다.","완도군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["부산 사하구 영락공원 장례식장", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산광역시 금정구 영락공원로 22", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["부산 기장군 좌천봉생병원", ["이 장례식장은 근조오브제만 반입할 수 있습니다."]],
  ["경남 고성군 고성읍", []],
  ["강원도 고성군 간성읍", ["고성군 지역은 추가 배송비 +20,000원이 적용됩니다."]],
  ["강원특별자치도 철원군 갈말읍", ["철원군 지역은 추가 배송비 +10,000원이 적용됩니다."]],
  ["대구 북구 침산동 가톨릭병원", ["이 장례식장은 근조바구니만 반입할 수 있습니다."]],
  ["부산 북구 구포동", []],
  ["서울 종로구 세종대로 175", []],
  ["서울 강남구 테헤란로 152", []],
  ["경기 성남시 분당구 정자동", []],
  ["", []],
];
/* 허용 상품 글자 → 카탈로그에서 맞는 상품(matchesProduct) */
const GOLD_MATCHES = [
  [["근조오브제"], ["근조오브제(1단형)","근조오브제(2단형)"]],
  [["근조바구니"], ["근조바구니"]],
  [["3단화환","근조바구니","쌀화환"], ["근조바구니","3단화환(기본형)","3단화환(고급형)","3단화환(특대형)","쌀화환(10kg)","쌀화환(20kg)"]],
  [["쌀화환"], ["쌀화환(10kg)","쌀화환(20kg)"]],
  [[], ["근조바구니","근조오브제(1단형)","근조오브제(2단형)","3단화환(기본형)","3단화환(고급형)","3단화환(특대형)","4단화환(표준형)","쌀화환(10kg)","쌀화환(20kg)","탁상용 미니화분","탁상용 중형화분","탁상용 대형화분","동양란(기본형)","동양란(고급형)","서양란(기본형)","서양란(고급형)","서양란(특대형)","소형 꽃바구니","중형 꽃바구니","대형 꽃바구니","특대 꽃바구니"]],
  [["바구니"], ["근조바구니","소형 꽃바구니","중형 꽃바구니","대형 꽃바구니","특대 꽃바구니"]],
  [["화환"], ["3단화환(기본형)","3단화환(고급형)","3단화환(특대형)","4단화환(표준형)","쌀화환(10kg)","쌀화환(20kg)"]],
  [["3단 화환"], ["3단화환(기본형)","3단화환(고급형)","3단화환(특대형)"]],
  [["근조 오브제"], ["근조오브제(1단형)","근조오브제(2단형)"]],
];
/* 포털이 파는 상품(옛 order.js occProducts) */
const GOLD_PORTAL = ["3단화환(기본형)","3단화환(고급형)","3단화환(특대형)"];

/* ── ① 황금값과 지금 판정 ─────────────────────────────────── */
eq("① 황금값 주소 수", GOLD_EVAL.length, 110);
GOLD_EVAL.forEach(([a, want]) => eq(`① evaluateAddress ${JSON.stringify(a)}`, OLD5(ENG.evaluateAddress(a)), want));
GOLD_EVAL.forEach(([a, want]) => {
  const ruleFee = want.fee > 0 ? want.fee : 0;
  const ruleRegion = ruleFee ? want.region : "";
  eq(`① surchargeFor(null) ${JSON.stringify(a)}`, FEES.surchargeFor(null, a), { fee: ruleFee, region: ruleRegion, ruleFee, ruleRegion, excluded: false });
  eq(`① surchargeFor(더하지 않음) ${JSON.stringify(a)}`, FEES.surchargeFor({ excludeSurcharge: true }, a), { fee: 0, region: "", ruleFee, ruleRegion, excluded: ruleFee > 0 });
  eq(`① deliveryFeeFor ${JSON.stringify(a)}`, FEES.deliveryFeeFor(a), { fee: ruleFee, region: ruleRegion });
});
const CATALOG = S.ALL_PRODUCTS.map((p) => p.product);
GOLD_MATCHES.forEach(([al, want]) => eq(`① matchesProduct ${JSON.stringify(al)}`, CATALOG.filter((n) => ENG.matchesProduct(al, n)), want));
eq("① matchesProduct 빈 목록은 제한 없음 · 이름 없음", [ENG.matchesProduct([], "아무거나"), ENG.matchesProduct(undefined, "x"), ENG.matchesProduct(["쌀화환"], "")], [true, true, false]);
eq("① 시드 판정 칸이 옛 표와 같다(38건 · 배열 순서)", ENG.REGION_RULES.length, GOLD_RULES.length);
const PICK = (r) => {
  const o = { type: r.type, sidoKw: r.sidoKw, regionKw: r.regionKw };
  if (r.placeKw && r.placeKw.length) o.placeKw = r.placeKw;
  if (r.type === "allowlist") o.allow = r.allow;
  if (r.type !== "surcharge") o.notice = r.notice; else { o.fee = r.fee; o.region = r.region; }
  return o;
};
ENG.REGION_RULES.forEach((r, i) => eq(`① 시드 ${i + 1} 판정 칸`, PICK(r), PICK(GOLD_RULES[i])));
const PP = await import(R + "data/portal-products.js");
GOLD_SENTENCES.forEach(([a, want]) => eq(`① 안내 문장 ${JSON.stringify(a)}`, ENG.regionSentences(ENG.evaluateAddress(a)), want));
GOLD_SENTENCES.forEach(([a, want]) => {
  const r = ENG.evaluateAddress(a);
  // 포털 꼴: 배송 불가면 추가 배송비를 보지 않고, 아니면 거래처 설정을 반영한 값(더하지 않는 거래처는 그 줄이 없다)
  const off = ENG.regionSentences(r, r.blocked ? null : FEES.surchargeFor({ excludeSurcharge: true }, a));
  eq(`① 안내 문장(더하지 않는 거래처) ${JSON.stringify(a)}`, off, want.filter((s) => !s.includes("추가 배송비 +")));
});
eq("① 포털이 파는 상품", PP.portalProductsOf(S.ALL_PRODUCTS).map((p) => p.product), GOLD_PORTAL);
eq("① 포털 상품 — 분류를 넘겨도 같다(근조 · 축하 모두 경조화환)", PP.portalProductsOf(S.ALL_PRODUCTS, "경조화환").map((p) => p.product), GOLD_PORTAL);
eq("① 포털 상품 — 카탈로그 아님 · 빈 목록", [PP.portalProductsOf(null), PP.portalProductsOf([])], [[], []]);
eq("① 금액 글자", [ENG.wonText(10000), ENG.wonText(1234567), ENG.wonText(0)], ["10,000원", "1,234,567원", "0원"]);
eq("① 문장 조각", [ENG.blockedSentence("배송이 불가한 지역입니다."), ENG.surchargeSentence("제주시", 10000)],
  ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요.", "제주시 지역은 추가 배송비 +10,000원이 적용됩니다."]);
eq("① 문장 — 결과 없음", [ENG.regionSentences(null), ENG.regionSentences(ENG.evaluateAddress(""))], [[], []]);

/* ── ② 시드 모양 ───────────────────────────────────────── */
const SEEDM = await import(R + "data/region-rule-seed.js");
const SEED = SEEDM.REGION_RULE_SEED;
eq("② 38건", SEED.length, 38);
eq("② 번호 r1~r38(배열 순서)", SEED.map((r) => r.id), Array.from({ length: 38 }, (_, i) => `r${i + 1}`));
eq("② 밀양농협 = r8", SEED.find((r) => r.placeKw.includes("밀양농협")).id, "r8");
eq("② 종류 2 · 장소 14 · 지역 전체 9 · 추가 배송비 13", [1, 2, 3, 4].map((s) => SEED.filter((r) => ENG.stageOf(r) === s).length), [2, 14, 9, 13]);
eq("② 모두 사용 · 수정 기록 없음", SEED.every((r) => r.enabled === true && r.updatedBy === null && r.updatedAt === null), true);
eq("② 17개 시·도", SEEDM.SIDO_LIST, ["서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종", "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주"]);
eq("② sido 가 모두 17개 안", SEED.every((r) => SEEDM.SIDO_LIST.includes(r.sido)), true);
eq("② 완도 두 규칙의 sido 가 같다", SEED.filter((r) => r.regionKw.some((k) => k.startsWith("완도"))).map((r) => r.sido), ["전남", "전남"]);
eq("② 경기/인천 → 경기(시도 별칭은 그대로)", (({ sido, sidoKw }) => ({ sido, sidoKw }))(SEED.find((r) => r.placeKw.includes("연화장"))), { sido: "경기", sidoKw: ["경기", "인천"] });
eq("② 옛 표기 → 짧은 이름", ["경기/인천", "제주도", "경상북도", "전라남도", "강원도", "경기도", "강원특별자치도", "서울", "", "없는곳"].map(SEEDM.sidoNameOf),
  ["경기", "제주", "경북", "전남", "강원", "경기", "강원", "서울", "", ""]);
eq("② 칸 모양 — 장소 · 허용 · 안내 · 금액 · 지역 표시명", SEED.every((r) =>
  Array.isArray(r.placeKw) && Array.isArray(r.allow)
  && (r.type === "allowlist" ? r.allow.length > 0 : r.allow.length === 0)
  && (r.type === "surcharge" ? r.notice === "" && r.fee > 0 && r.region : r.notice && r.fee === null && r.region === "")
  && (r.type === "allowlist" || r.placeKw.length === 0)), true);
eq("② 시드는 얼려 있다", Object.isFrozen(SEED) && Object.isFrozen(SEED[0]) && Object.isFrozen(SEED[7].placeKw), true);
eq("② 시드 사본은 고칠 수 있다", (() => { const c = SEEDM.seedRegionRules(); c[0].regionKw.push("x"); return SEED[0].regionKw.length; })(), 1);
eq("② 옛 이름 REGION_RULES = 시드", ENG.REGION_RULES === SEED, true);
eq("② 시드 최댓값", SEEDM.REGION_RULE_SEED_MAX, 38);

/* ── ③ 엔진 새 칸 ──────────────────────────────────────── */
const ev = (a) => ENG.evaluateAddress(a);
const MILYANG_NH = "경남 밀양시 삼문동 밀양농협 장례식장";
const MILYANG = "경남 밀양시 내이동 밀양병원 장례식장";
const WANDO = "전남 완도군 완도읍";
const SINAN = "전남 신안군 압해읍";
eq("③ ruleIds", [MILYANG_NH, MILYANG, WANDO, SINAN, "제주특별자치도 제주시 연동", "서울 강남구 테헤란로 152", ""].map((a) => ev(a).ruleIds),
  [["r8"], ["r21"], ["r24", "r30"], ["r1"], ["r26"], [], []]);
eq("③ 단계별로 적용된 규칙", ev(WANDO).applied.map((x) => [x.stage, x.id]), [[3, "r24"], [4, "r30"]]);
eq("③ 적용된 규칙 사본", [ev(WANDO).allowRule.id, ev(WANDO).feeRule.id, ev(WANDO).blockRule, ev(SINAN).blockRule.id], ["r24", "r30", null, "r1"]);
eq("③ 상품 제한 지역은 따로(region 은 추가 배송비로 덮인다)", [ev(WANDO).region, ev(WANDO).allowRegion, ev(MILYANG_NH).allowRegion, ev(SINAN).allowRegion], ["완도군", "완도", "밀양", ""]);
eq("③ 가려진 규칙 — 밀양농협은 장소 규칙이 지역 전체 규칙(r21)을 가린다", ev(MILYANG_NH).shadowed.map((x) => [x.id, x.stage, x.reason, x.by]), [["r21", 3, ENG.SHADOW_REASON.PLACE, "r8"]]);
eq("③ 가려진 규칙 — 없을 때", [ev(MILYANG).shadowed, ev(WANDO).shadowed, ev("").shadowed], [[], [], []]);
eq("③ 사본을 고쳐도 시드가 그대로", (() => { ev(WANDO).allowRule.allow.push("x"); return SEED[23].allow; })(), ["쌀화환"]);
eq("③ 단계", ["blocked", "allowlist", "surcharge", "모름"].map((type) => ENG.stageOf({ type, placeKw: [] })).concat([ENG.stageOf({ type: "allowlist", placeKw: ["a"] }), ENG.stageOf(null)]), [1, 3, 4, 0, 2, 0]);
eq("③ matchesRule — 주소 비교는 띄어쓰기를 지우지 않는다", [ENG.matchesRule("부산 진구 중앙 U병원", SEED[15]), ENG.matchesRule("부산 진구 중앙U병원", SEED[15]), ENG.matchesRule("부산 진구 중앙병원", SEED[15])], [true, true, false]);
// 작업본 판정(순수): 배송 불가가 가리는 규칙 · 같은 단계 먼저 등록한 규칙
const W = SEEDM.seedRegionRules();
W.push({ id: "r90", type: "allowlist", sido: "전남", sidoKw: ["전남"], regionKw: ["신안"], placeKw: [], allow: ["쌀화환"], notice: "신안은 쌀화환만", fee: null, region: "", enabled: true });
W.push({ id: "r91", type: "surcharge", sido: "전남", sidoKw: ["전남"], regionKw: ["완도"], placeKw: [], allow: [], notice: "", fee: 15000, region: "완도", enabled: true });
const ws = (a) => ENG.evaluateRules(W, a);
eq("③ 작업본 — 배송 불가가 상품 제한을 가린다", ws(SINAN).shadowed.map((x) => [x.id, x.reason, x.by]), [["r90", ENG.SHADOW_REASON.BLOCKED, "r1"]]);
eq("③ 작업본 — 같은 단계는 먼저 등록한 규칙(완도군 10,000원)", [ws(WANDO).fee, ws(WANDO).shadowed.map((x) => [x.id, x.reason, x.by])], [10000, [["r91", ENG.SHADOW_REASON.EARLIER, "r30"]]]);
eq("③ 작업본 — '완도군' 이 없는 주소에만 새 규칙", [ws("전남 완도읍").fee, ws("전남 완도읍").ruleIds], [15000, ["r24", "r91"]]);
eq("③ 작업본은 지금 출처를 바꾸지 않는다", ev(WANDO).fee, 10000);
eq("③ 목록이 아닌 값", [ENG.evaluateRules(null, WANDO).ruleIds, ENG.evaluateRules(undefined, WANDO).blocked], [[], false]);
eq("③ enabled 칸이 없는 옛 모양은 켠 것", ENG.evaluateRules(GOLD_RULES.map((r, i) => ({ ...r, id: `r${i + 1}` })), MILYANG_NH).ruleIds, ["r8"]);
// 배송 불가 아래의 추가 배송비 — 금액을 더하지 않고 '배송 불가가 먼저' 로 가려진다
const WB = [...SEEDM.seedRegionRules(), { id: "r92", type: "surcharge", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["신안군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "신안군", enabled: true }];
eq("③ 작업본 — 배송 불가 주소의 추가 배송비는 가려진다(이유 BLOCKED)", [ENG.evaluateRules(WB, SINAN).fee, ENG.evaluateRules(WB, SINAN).ruleIds, ENG.evaluateRules(WB, SINAN).shadowed.map((x) => [x.id, x.reason, x.by])],
  [0, ["r1"], [["r92", ENG.SHADOW_REASON.BLOCKED, "r1"]]]);
eq("③ 주소 비교는 띄어쓰기를 지우지 않는다 — '밀양 농협' 은 밀양농협 장소 규칙이 아니다", [ev("경남 밀양 농협").ruleIds, ev("경남 밀양 밀양농협").ruleIds], [["r21"], ["r8"]]);

/* ── ④ 끈 규칙 ─────────────────────────────────────────── */
const off = (ids) => SEEDM.seedRegionRules().map((r) => (ids.includes(r.id) ? { ...r, enabled: false } : r));
eq("④ 밀양농협(r8)을 끄면 밀양 일반 규칙(쌀화환만)", OLD5(ENG.evaluateRules(off(["r8"]), MILYANG_NH)), OLD5(ev(MILYANG)));
eq("④ 끈 규칙은 '사용 안 함' 으로 가려진 규칙에", ENG.evaluateRules(off(["r8"]), MILYANG_NH).shadowed.map((x) => [x.id, x.reason]), [["r8", ENG.SHADOW_REASON.OFF]]);
eq("④ 신안(r1)을 끄면 아무 규칙 없음", [OLD5(ENG.evaluateRules(off(["r1"]), SINAN)), ENG.evaluateRules(off(["r1"]), SINAN).ruleIds],
  [{ blocked: false, notice: "", fee: 0, region: "", allowOnly: [] }, []]);
eq("④ 완도 추가 배송비(r30)만 끄면 상품 제한만 남는다", [ENG.evaluateRules(off(["r30"]), WANDO).fee, ENG.evaluateRules(off(["r30"]), WANDO).ruleIds], [0, ["r24"]]);
eq("④ 다시 켜면 원래대로", OLD5(ENG.evaluateRules(off([]), MILYANG_NH)), OLD5(ev(MILYANG_NH)));

/* ── ⑤ 출처 등록 · 저장 · 금액 경로 ──────────────────────── */
eq("⑤ 처음엔 시드를 읽는다(저장본 없음)", [store.regionRulesIsSeed(), store.regionRules().length, store.regionRules()[7].id], [true, 38, "r8"]);
eq("⑤ 읽기는 사본", (() => { store.regionRules()[0].regionKw.push("x"); return store.regionRules()[0].regionKw; })(), ["신안"]);
const KEY = "yeop.store.v5";
const saved = () => JSON.parse(localStorage.getItem(KEY) || "{}");
store.setFavorites(new Set(["x"])); // 다른 쓰기
eq("⑤ 다른 쓰기에 시드가 굳지 않는다(regionRules: null)", [saved().regionRules, saved().regionRuleSeq], [null, 38]);
eq("⑤ 금액 경로 — 시드", [store.surchargeOf("C001", WANDO).fee, store.surchargeOf("C014", WANDO).fee], [10000, 0]);
const C001_PRICE = store.appliedPrice("C001", "3단화환(기본형)");
eq("⑤ autoAmount — 시드", store.autoAmount("C001", "3단화환(기본형)", WANDO), C001_PRICE + 10000);
// 완도군 금액을 20,000 원으로 · 밀양농협 끄기
eq("⑤ 쓰기 성공", store.setRegionRules((list) => list.map((r) => (r.id === "r30" ? { ...r, fee: 20000 } : r.id === "r8" ? { ...r, enabled: false } : r))), true);
eq("⑤ 쓴 뒤부터 저장된 목록", [store.regionRulesIsSeed(), saved().regionRules.length, saved().regionRules[29].fee], [false, 38, 20000]);
eq("⑤ 판정이 새 규칙을 따른다", [ev(WANDO).fee, ev(MILYANG_NH).ruleIds, FEES.deliveryFeeFor(WANDO).fee], [20000, ["r21"], 20000]);
eq("⑤ 금액 경로가 새 규칙을 따른다", [store.surchargeOf("C001", WANDO).fee, store.autoAmount("C001", "3단화환(기본형)", WANDO), store.surchargeOf("C014", WANDO)],
  [20000, C001_PRICE + 20000, { fee: 0, region: "", ruleFee: 20000, ruleRegion: "완도군", excluded: true }]);
eq("⑤ 시드는 그대로", SEED[29].fee, 10000);
eq("⑤ 엔진의 지금 목록 = store 목록", ENG.currentRegionRules().map((r) => r.id).join(), store.regionRules().map((r) => r.id).join());
// 새 번호 · 지운 번호
const id39 = S.newRegionRuleId();
eq("⑤ 새 번호는 r39", id39, "r39");
store.setRegionRules((list) => [...list, { id: id39, type: "surcharge", sido: "경기", sidoKw: ["경기"], regionKw: ["가평군"], placeKw: [], allow: [], notice: "", fee: 10000, region: "가평군", enabled: true, updatedBy: { type: "admin", id: "admin", name: "최고관리자", dept: "시스템" }, updatedAt: "2026-12-02 10:00" }]);
eq("⑤ 새 규칙은 맨 끝 · 판정에 들어간다", [store.regionRules().at(-1).id, ev("경기 가평군 청평면").ruleIds], ["r39", ["r39"]]);
store.setRegionRules((list) => list.filter((r) => r.id !== "r39"));
eq("⑤ 지운 번호는 다시 쓰지 않는다", [saved().regionRuleSeq, S.newRegionRuleId()], [39, "r40"]);
// 다른 출처 등록(시험 · 되돌리기)
ENG.setRegionRuleSource(() => []);
eq("⑤ 출처를 빈 목록으로", ev(SINAN).ruleIds, []);
ENG.setRegionRuleSource(null);
eq("⑤ 함수가 아니면 시드로", [ev(WANDO).fee, ev(MILYANG_NH).ruleIds], [10000, ["r8"]]);
ENG.setRegionRuleSource(() => "목록 아님");
eq("⑤ 출처가 배열이 아니면 빈 목록", ENG.currentRegionRules(), []);
ENG.setRegionRuleSource(() => store.regionRules());
eq("⑤ store 목록으로 다시", ev(WANDO).fee, 20000);

/* ── ⑥ 저장 실패 ───────────────────────────────────────── */
const before = JSON.stringify(store.regionRules());
failSet = true;
const okFail = store.setRegionRules((list) => list.map((r) => (r.id === "r30" ? { ...r, fee: 50000 } : r)));
failSet = false;
eq("⑥ 저장 실패면 false · 목록 되돌림", [okFail, JSON.stringify(store.regionRules()) === before], [false, true]);
eq("⑥ 판정 출처도 되돌린 목록", ev(WANDO).fee, 20000);
eq("⑥ 저장본도 예전 그대로", saved().regionRules[29].fee, 20000);
eq("⑥ 빈 목록 쓰기 · 다시 쓰기", [store.setRegionRules([]), ev(SINAN).blocked, store.regionRules().length], [true, false, 0]);

/* ── ⑦ 옛 저장본 · 깨진 줄(새로 띄운 store 로) ─────────────── */
const { spawnSync } = await import("node:child_process");
const { fileURLToPath } = await import("node:url");
/** 이 저장본(JSON 으로 쓸 값)으로 store 를 새로 띄운 결과 — 자식 프로세스가 맨 위 REGION_DUMP 갈래로 찍는다. */
const boot = (data) => {
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
    env: { ...process.env, REGION_DUMP: JSON.stringify(data) }, encoding: "utf8",
  });
  const line = (r.stdout || "").split("\n").find((l) => l.startsWith("DUMP"));
  return { ...(line ? JSON.parse(line.slice(4)) : { error: r.stderr }), warned: /지역 규칙 \d+건/.test(r.stderr || "") };
};
const SEED_IDS = SEED.map((r) => r.id);
const b0 = boot({ favorites: [] });
eq("⑦ 칸이 없는 옛 저장본 → 시드", [b0.isSeed, b0.ids.join() === SEED_IDS.join(), b0.wando, b0.sinan, b0.nextId, b0.warned], [true, true, 10000, true, "r39", false]);
const b1 = boot({ regionRules: null, regionRuleSeq: 45 });
eq("⑦ null → 시드 · 저장된 순번 뒤로", [b1.isSeed, b1.ids.length, b1.nextId], [true, 38, "r46"]);
const b2 = boot({ regionRules: [], regionRuleSeq: 38 });
eq("⑦ 빈 배열 → 빈 목록(판정 전부 없음)", [b2.isSeed, b2.ids, b2.wando, b2.sinan], [false, [], 0, false]);
const good = { id: "r41", type: "surcharge", sido: "전라남도", sidoKw: [" 전남 ", "전라남도"], regionKw: ["완도군"], placeKw: [], allow: [], notice: "", fee: 30000, region: "완도군", enabled: false, updatedBy: { type: "admin", id: "admin", name: "최고관리자", dept: "시스템" }, updatedAt: "2026-12-02 10:00" };
const b3 = boot({ regionRules: [
  good,
  { ...good, id: "r41" },                               // 같은 id — 뒤 줄 버림
  { ...good, id: "x1" },                                // 번호 꼴 아님
  { ...good, id: "r42", type: "모름" },                 // 종류 모름
  { ...good, id: "r43", sidoKw: [] },                   // 시도 별칭 빔
  { ...good, id: "r44", regionKw: ["  "] },             // 시군구 공백뿐
  { ...good, id: "r45", fee: 0 },                       // 금액 0
  { ...good, id: "r46", fee: 10000001 },                // 금액 상한 밖
  { ...good, id: "r47", region: "" },                   // 지역 표시명 빔
  { ...good, id: "r48", placeKw: ["병원"] },             // 추가 배송비에 장소
  { id: "r49", type: "allowlist", sido: "경남", sidoKw: ["경남"], regionKw: ["밀양"], placeKw: [], allow: [], notice: "x" },  // 허용 상품 빔
  { id: "r50", type: "blocked", sido: "전남", sidoKw: ["전남"], regionKw: ["신안"], placeKw: [], notice: "" },               // 안내 빔
  { id: "r51", type: "blocked", sido: "모름", sidoKw: ["모름"], regionKw: ["신안"], notice: "x" },                          // 시·도를 알 수 없음
  { id: "r52", type: "blocked", sido: "모름", sidoKw: ["충청남도"], regionKw: ["계룡"], notice: "배송이 불가한 지역입니다." }, // 별칭에서 시·도를 찾는다 · 장소 칸 없음
  "깨진 줄", null,
], regionRuleSeq: 52 });
eq("⑦ 깨진 줄만 버리고 경고", [b3.ids, b3.warned, b3.nextId], [["r41", "r52"], true, "r53"]);
eq("⑦ 옛 sido 표기 · 별칭에서 찾은 시·도", b3.sido, ["전남", "충남"]);
eq("⑦ 저장된 사용 여부 · 끈 규칙은 판정에서 빠짐", [b3.enabled, b3.wando], [[false, true], 0]);

/* ══ 자료 층(data/region-rules.js · region-rule-check.js · kr-districts.js) ═════════════════════════════
   위 ⑤~⑥ 이 목록을 비웠으므로 시드로 다시 채우고 시작한다(번호 순번은 이어진다 — 지운 번호는 다시 쓰지 않는다). */
const RR = await import(R + "data/region-rules.js");
const CK = await import(R + "data/region-rule-check.js");
const KD = await import(R + "data/kr-districts.js");
const SESS = await import(R + "session.js");
SESS.setRole("admin");
store.setRegionRules(SEEDM.seedRegionRules());
const NOW = new Date(2026, 11, 2, 14, 31);
const kinds = (c) => c.warnings.list.map((w) => w.kind);
const boxKinds = (c) => c.warnings.boxes.map((w) => w.kind);
const txt = (w) => RR.ruleWarningText(w);

/* ── ⑧ 행정구역 표 ─────────────────────────────────────── */
eq("⑧ 시·도 17개 = 시드 SIDO_LIST · 표기도 같다", [KD.KR_SIDO_FORMS.map(([n]) => n), JSON.stringify(KD.KR_SIDO_FORMS) === JSON.stringify(SEEDM.SIDO_FORMS)], [SEEDM.SIDO_LIST, true]);
eq("⑧ 시·도마다 시·군·구 개수(머리 주석)", SEEDM.SIDO_LIST.map((s) => KD.KR_DISTRICTS[s].length), [25, 16, 9, 11, 5, 5, 5, 0, 31, 18, 11, 15, 14, 22, 22, 18, 2]);
eq("⑧ 합계 229 · 일반구 39", [Object.values(KD.KR_DISTRICTS).reduce((n, a) => n + a.length, 0),
  Object.values(KD.KR_GENERAL_GU).reduce((n, c) => n + Object.values(c).reduce((m, a) => m + a.length, 0), 0)], [229, 39]);
eq("⑧ 한 시·도 안에 같은 이름 없음", SEEDM.SIDO_LIST.every((s) => new Set(KD.KR_DISTRICTS[s]).size === KD.KR_DISTRICTS[s].length), true);
eq("⑧ 일반구가 달린 시는 그 시·도에 있다", Object.entries(KD.KR_GENERAL_GU).every(([s, c]) => Object.keys(c).every((city) => KD.KR_DISTRICTS[s].includes(city))), true);
eq("⑧ 시드의 시군구 글자는 그 시·도 이름에 들어 있다(마산 · 부산 · 세종 빼고)", SEED.flatMap((r) => r.regionKw.filter((k) => !["마산", "부산", "세종"].includes(k))
  .filter((k) => !KD.KR_DISTRICTS[r.sido].some((n) => n.includes(k))).map((k) => `${r.sido} ${k}`)), []);
eq("⑧ 단계 함수가 엔진과 같다", SEED.every((r) => CK.ruleStage(r) === ENG.stageOf(r)), true);

/* ── ⑨ 검사 ───────────────────────────────────────────── */
const SUR = { type: "surcharge", sido: "경기", sidoKw: ["경기"], regionKw: ["가평"], fee: "10,000", region: "가평" };
const LIM = { type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["함양"], placeKw: [], allow: ["쌀화환"], notice: "함양 지역은 쌀화환만 반입할 수 있습니다." };
const BLK = { type: "blocked", sido: "경북", sidoKw: ["경북", "경상북도"], regionKw: ["영양"], notice: "배송이 불가한 지역입니다." };
const chk = (d, o) => RR.regionRuleCheck(d, o);
const errs = (c) => c.errors.map((e) => `${e.field}:${e.kind}`);
eq("⑨ 맞는 셋", [chk(SUR).ok, chk(LIM).ok, chk(BLK).ok], [true, true, true]);
eq("⑨ 종류 없음", [errs(chk({})), chk({}).footer], [["type:required"], "규칙 종류를 먼저 골라 주세요."]);
const e1 = chk({ ...LIM, sido: "", sidoKw: [], regionKw: ["  "], allow: [], notice: "" });
eq("⑨ 빈 칸 — 위 칸부터 · 푸터는 하나", [errs(e1), e1.footer],
  [["sidoKw:required", "regionKw:required", "sido:required", "allow:required", "notice:required"], "시도 별칭과 시군구를 각각 1개 이상 입력해 주세요."]);
eq("⑨ 칸 오류 글", e1.errors.map((e) => e.text), ["시도 별칭을 1개 이상 입력해 주세요. 비우면 전국 주소에 걸립니다.", "시군구를 1개 이상 입력해 주세요. 비우면 이 시·도의 모든 주소에 걸립니다.",
  "시·도를 골라 주세요.", "허용상품을 1개 이상 입력해 주세요.", "안내 문구를 입력해 주세요. 거래처에게 그대로 보이는 문장입니다."]);
eq("⑨ 17개 밖 시·도", errs(chk({ ...LIM, sido: "경상남도" })), ["sido:invalid"]);
const e2 = chk({ ...LIM, allow: ["3단 화한", "3단 근조화환", "쌀화환"] });
eq("⑨ 맞는 상품 없는 허용상품은 막는다", [errs(e2), e2.errors[0].words, e2.footer, e2.matches.map((m) => [m.word, m.count, m.none])],
  [["allow:noMatch"], ["3단 화한", "3단 근조화환"], "맞는 상품이 없는 허용상품을 수정해 주세요.", [["3단 화한", 0, true], ["3단 근조화환", 0, true], ["쌀화환", 2, false]]]);
eq("⑨ '3단 화환' 은 띄어쓰기를 빼고 맞는다", chk({ ...LIM, allow: ["3단 화환"] }).matches[0].products, ["3단화환(기본형)", "3단화환(고급형)", "3단화환(특대형)"]);
const FEE_BAD = ["1만원", "10000.5", "0", "007", "20000000"].map((f) => chk({ ...SUR, fee: f }));
eq("⑨ 금액 거부 다섯", FEE_BAD.map((c) => [errs(c)[0], c.fee.why]),
  [["fee:invalid", "format"], ["fee:invalid", "format"], ["fee:invalid", "format"], ["fee:invalid", "format"], ["fee:tooBig", "over"]]);
eq("⑨ 금액 거부 글 · 푸터", [FEE_BAD[0].errors[0].text, FEE_BAD[4].errors[0].text, FEE_BAD[0].footer],
  ["금액은 숫자로만 입력해 주세요(예: 10,000). 0원과 0으로 시작하는 수는 받지 않습니다.", "금액은 1,000만원을 넘을 수 없습니다.", "금액을 수정하면 저장 전 확인으로 넘어갈 수 있습니다."]);
eq("⑨ 금액 파서", ["10,000", "10000", " 1 000 ", "10000000", "10,000,001", "-1", "10000원", "1e4", ""].map((x) => { const p = RR.parseFee(x); return p.ok ? p.n : p.why; }),
  [10000, 10000, 1000, 10000000, "over", "format", "format", "format", "empty"]);
eq("⑨ 빈 금액 · 숫자로 넘긴 금액", [errs(chk({ ...SUR, fee: "" })), chk({ ...SUR, fee: "" }).footer, chk({ ...SUR, fee: 20000 }).rule.fee, errs(chk({ ...SUR, fee: 0 })), errs(chk({ ...SUR, fee: 1.5 }))],
  [["fee:required"], "금액을 입력해 주세요.", 20000, ["fee:invalid"], ["fee:invalid"]]);
eq("⑨ 지역 표시명", [errs(chk({ ...SUR, region: " " })), errs(chk({ ...SUR, region: "가".repeat(21) })), chk({ ...SUR, region: "가".repeat(20) }).ok],
  [["region:required"], ["region:tooLong"], true]);
eq("⑨ 안내 문구 60자", [chk({ ...LIM, notice: "가".repeat(60) }).ok, errs(chk({ ...LIM, notice: "가".repeat(61) })), chk({ ...LIM, notice: "가".repeat(61) }).lengths.notice],
  [true, ["notice:tooLong"], 61]);
eq("⑨ 칩 한 값 20자", [chk({ ...LIM, placeKw: ["가".repeat(20)] }).ok, errs(chk({ ...LIM, placeKw: ["가".repeat(21)] }))], [true, ["placeKw:tooLong"]]);
const n1 = chk({ ...LIM, sidoKw: [" 경남 ", "경남", "", "경상남도"], placeKw: ["중앙U병원", "중앙 U병원", "중앙U병원"], fee: 5000, region: "x" }).rule;
eq("⑨ 정리 — 공백 덜고 같은 값 빼기 · 안쪽 띄어쓰기는 지킨다 · 종류 밖 칸은 비운다", [n1.sidoKw, n1.placeKw, n1.fee, n1.region], [["경남", "경상남도"], ["중앙U병원", "중앙 U병원"], null, ""]);
const n2 = chk({ ...BLK, placeKw: ["병원"], allow: ["쌀화환"] }).rule;
eq("⑨ 배송 불가에는 장소 · 허용상품이 없다", [n2.placeKw, n2.allow, chk({ ...BLK, placeKw: ["병원"] }).ok], [[], [], true]);
eq("⑨ 결과 문장(미리보기)", [chk(BLK).sentence, chk(LIM).sentence, chk(SUR).sentence, chk({ ...SUR, fee: "1만원" }).sentence, chk({ ...LIM, notice: "" }).sentence],
  ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요.", "함양 지역은 쌀화환만 반입할 수 있습니다.", "가평 지역은 추가 배송비 +10,000원이 적용됩니다.", "", ""]);
eq("⑨ 수정 창 — 바꾼 것이 없으면 changed false", [chk(RR.regionRuleById("r30"), { exceptId: "r30" }).changed, chk({ ...RR.regionRuleById("r30"), fee: "20,000" }, { exceptId: "r30" }).changed, chk(SUR).changed], [false, true, true]);

/* ── ⑩ 쓰기 ───────────────────────────────────────────── */
const a1 = RR.regionRuleAdd(SUR, { now: NOW });
eq("⑩ 추가 — 맨 끝 · 새 번호(지운 번호 다음) · 수정 기록", [a1.ok, a1.rule.id, a1.rule.seq, RR.regionRuleAll().at(-1).id, a1.rule.updatedAt, a1.rule.updatedBy.name, a1.rule.enabled, a1.rule.fee],
  [true, "r41", 39, "r41", "2026-12-02 14:31", "최고관리자", true, 10000]);
eq("⑩ 추가 — 판정에 바로 들어간다", ev("경기 가평군 청평면").ruleIds, ["r41"]);
const a2 = RR.regionRuleAdd({ ...SUR, regionKw: [] });
eq("⑩ 추가 — 검사에 걸리면 쓰지 않는다", [a2.ok, a2.error, a2.errors[0].field, RR.regionRuleAll().length], [false, "REGION_RULE_INVALID", "regionKw", 39]);
eq("⑩ 마지막 수정 글", [RR.ruleLastEdit(RR.regionRuleById("r1")).text, RR.ruleLastEdit(a1.rule).text], ["수정한 적 없음", "최고관리자 · 12-02 14:31"]);
const u1 = RR.regionRuleUpdate("r30", { fee: "20,000" }, { now: NOW });
eq("⑩ 수정 — 자리 유지 · 금액 · 판정", [u1.ok, u1.changed, RR.regionRuleAll().findIndex((r) => r.id === "r30"), u1.rule.fee, ev(WANDO).fee, u1.rule.updatedAt], [true, true, 29, 20000, 20000, "2026-12-02 14:31"]);
const u2 = RR.regionRuleUpdate("r30", { fee: 20000 }, { now: new Date(2026, 11, 3, 9, 0) });
eq("⑩ 수정 — 같은 값이면 쓰지 않음(수정 기록 그대로)", [u2.ok, u2.changed, RR.regionRuleById("r30").updatedAt], [true, false, "2026-12-02 14:31"]);
const u3 = RR.regionRuleUpdate("r3", { type: "surcharge", fee: "5,000", region: "노원구" }, { now: NOW });
eq("⑩ 수정 — 종류 변경(자리 유지 · 다른 종류 칸은 비움 · 새 단계)", [u3.ok, RR.regionRuleAll().findIndex((r) => r.id === "r3"), u3.rule.stage, u3.rule.placeKw, u3.rule.allow, u3.rule.notice],
  [true, 2, 4, [], [], ""]);
eq("⑩ 수정 — 종류를 바꾼 규칙은 새 단계에서도 처음 등록한 자리(가평 r41 보다 앞)", ev("서울 노원구 상계동").ruleIds, ["r3"]);
eq("⑩ 수정 — 없는 번호 · 검사", [RR.regionRuleUpdate("r999", {}).error, RR.regionRuleUpdate("r3", { region: "" }).error], ["REGION_RULE_NOT_FOUND", "REGION_RULE_INVALID"]);
const t1 = RR.regionRuleSetEnabled("r8", false, { now: NOW });
eq("⑩ 끄기 — 판정에서 빠짐 · 개수에는 센다 · 수정 기록", [t1.ok, t1.changed, ev(MILYANG_NH).ruleIds, RR.regionRuleSummary().total, RR.regionRuleSummary().off, RR.regionRuleById("r8").updatedAt],
  [true, true, ["r21"], 39, 1, "2026-12-02 14:31"]);
eq("⑩ 끄기 — 같은 값이면 쓰지 않음 · 켜기", [RR.regionRuleSetEnabled("r8", false).changed, RR.regionRuleSetEnabled("r8", true, { now: NOW }).changed, ev(MILYANG_NH).ruleIds], [false, true, ["r8"]]);
const r1 = RR.regionRuleRemove("r41");
eq("⑩ 삭제 · 번호 다시 쓰지 않음", [r1.ok, RR.regionRuleById("r41"), ev("경기 가평군 청평면").ruleIds, S.newRegionRuleId(), RR.regionRuleRemove("r41").error], [true, null, [], "r42", "REGION_RULE_NOT_FOUND"]);
// 저장 실패 — 넷 다 STORAGE_FULL · 목록 · 판정 되돌림
const snap = JSON.stringify(store.regionRules());
failSet = true;
const fails = [RR.regionRuleAdd(SUR), RR.regionRuleUpdate("r30", { fee: "30,000" }), RR.regionRuleSetEnabled("r1", false), RR.regionRuleRemove("r2")].map((x) => x.error);
failSet = false;
eq("⑩ 저장 실패 — STORAGE_FULL · 되돌림", [fails, JSON.stringify(store.regionRules()) === snap, ev(WANDO).fee, ev(SINAN).blocked],
  [["STORAGE_FULL", "STORAGE_FULL", "STORAGE_FULL", "STORAGE_FULL"], true, 20000, true]);
// 시드로 되돌려 경고 · 미리 확인을 본다
store.setRegionRules(SEEDM.seedRegionRules());

/* ── ⑪ 목록 · 찾기 · 이름 ─────────────────────────────── */
eq("⑪ 단계 묶음", RR.regionRuleStages().map((g) => [g.stage, g.name, g.count]), [[1, "배송 불가", 2], [2, "장소를 정한 상품 제한", 14], [3, "지역 전체 상품 제한", 9], [4, "추가 배송비", 13]]);
eq("⑪ 찾기 '밀양' — 시군구 · 장소 글자", RR.regionRuleList({ q: "밀양" }).map((r) => r.id), ["r8", "r21"]);
eq("⑪ 찾기 — 종류 · 시·도 · 사용 여부 · 띄어쓰기 무시", [RR.regionRuleList({ type: "surcharge", sido: "강원" }).length, RR.regionRuleList({ q: "중앙 U" }).map((r) => r.id), RR.regionRuleList({ enabled: false }).length, RR.regionRuleList({ q: "예시동" }).length],
  [7, ["r16"], 0, 0]);
eq("⑪ 칩 숫자는 다른 조건 기준", [RR.regionRuleCounts(), RR.regionRuleCounts({ q: "밀양" })],
  [{ all: 38, blocked: 2, allowlist: 23, surcharge: 13 }, { all: 2, blocked: 0, allowlist: 2, surcharge: 0 }]);
eq("⑪ 거른 목록도 등록 순서 · seq 그대로", RR.regionRuleList({ sido: "전남" }).map((r) => [r.id, r.seq]), [["r1", 1], ["r24", 24], ["r25", 25], ["r29", 29], ["r30", 30]]);
eq("⑪ 규칙을 부르는 글", ["r1", "r8", "r21", "r30", "r16", "r10", "r26"].map((id) => RR.regionRuleById(id).label),
  ["배송 불가 · 전남 신안", "장소를 정한 상품 제한 · 경남 밀양 · 밀양농협", "지역 전체 상품 제한 · 경남 밀양", "추가 배송비 · 전남 완도군 · 10,000원",
    "장소를 정한 상품 제한 · 부산 부산 · 영락공원 외 6곳", "장소를 정한 상품 제한 · 경남 창원 외 1곳 · 상복고 외 2곳", "추가 배송비 · 제주 제주시 · 10,000원"]);
eq("⑪ 줄 이름 · 시·도 칸 · 안내 칸", [RR.ruleShortName(RR.regionRuleById("r8")), RR.ruleWhere(RR.regionRuleById("r10")), RR.ruleNoticeText(RR.regionRuleById("r30")), RR.ruleNoticeText(RR.regionRuleById("r1"))],
  ["경남 밀양 밀양농협", "경남 창원 · 마산", "완도군 지역은 추가 배송비 +10,000원이 적용됩니다.", "배송이 불가한 지역입니다."]);
eq("⑪ 지역 전체 규칙에 먼저 적용되는 장소 규칙(밀양만)", RR.regionRuleAll().filter((r) => r.stage === 3).map((r) => [r.id, RR.placeRulesBefore(r.id).map((p) => p.id)]).filter(([, p]) => p.length),
  [["r21", ["r8"]]]);
eq("⑪ 더하지 않는 거래처 3곳(시드)", [RR.surchargeExcluded().count, RR.surchargeExcluded().clients.map((c) => c.id)], [3, ["C014", "C017", "C018"]]);
const cl = store.get().clients;
store.updateClient({ ...cl.find((c) => c.id === "C028"), excludeSurcharge: true }); // 탈퇴한 거래처
store.updateClient({ ...cl.find((c) => c.id === "C020"), excludeSurcharge: true, hiddenAt: "2026-12-01 10:00" }); // 목록에서 감춘 거래처
store.updateClient({ ...cl.find((c) => c.id === "C001"), excludeSurcharge: true });
eq("⑪ 탈퇴 · 목록에서 감춘 거래처는 세지 않는다", RR.surchargeExcluded().clients.map((c) => c.id), ["C001", "C014", "C017", "C018"]);
store.updateClient({ ...store.get().clients.find((c) => c.id === "C001"), excludeSurcharge: false });

/* ── ⑫ 경고 ───────────────────────────────────────────── */
const editChk = (id, patch = {}) => chk({ ...RR.regionRuleById(id), ...patch }, { exceptId: id });
const seedKinds = RR.regionRuleAll().map((r) => [r.id, kinds(editChk(r.id))]).filter(([, k]) => k.length);
eq("⑫ 시드 — 포털 경고 22건(밀양농협만 3단화환을 허용)", seedKinds.filter(([, k]) => k.includes("portal")).length, 22);
eq("⑫ 시드 — 포털 밖의 경고는 북구 · 고성군뿐", seedKinds.map(([id, k]) => [id, k.filter((x) => x !== "portal")]).filter(([, k]) => k.length), [["r15", ["wideRegion"]], ["r37", ["wideRegion"]]]);
// ① 시도 별칭 표기 빠짐 — 실제로 피해 가는 경우만
eq("⑫ 강원 · 대구 · 제주 · 서울 = 서지 않음(짧은 이름이 긴 표기에 들어 있다)",
  [["강원", ["강원"]], ["대구", ["대구"]], ["제주", ["제주"]], ["서울", ["서울"]], ["전북", ["전북", "전라북도"]]].map(([sido, sidoKw]) => kinds(chk({ ...SUR, sido, sidoKw })).includes("aliasGap")),
  [false, false, false, false, false]);
const g1 = chk({ ...SUR, sido: "전남", sidoKw: ["전남"], regionKw: ["목포"] });
eq("⑫ 전남만 있고 전라남도 없음 = 섬", [g1.warnings.field.sidoKw.map((w) => w.missing), txt(g1.warnings.field.sidoKw[0]).lines],
  [[["전라남도"]], ["‘전남’만 있고 ‘전라남도’가 없습니다. 표기가 빠지면 그 주소는 규칙을 피해 갑니다."]]);
eq("⑫ 전라남도만 있고 전남 없음(받침 → '이') · 전북만(두 표기 빠짐)", [txt(chk({ ...SUR, sido: "전남", sidoKw: ["전라남도"], regionKw: ["목포"] }).warnings.field.sidoKw[0]).lines[0],
  txt(chk({ ...SUR, sido: "전북", sidoKw: ["전북"], regionKw: ["군산"] }).warnings.field.sidoKw[0]).lines[0]],
  ["‘전라남도’만 있고 ‘전남’이 없습니다. 표기가 빠지면 그 주소는 규칙을 피해 갑니다.", "‘전북’만 있고 ‘전라북도’가 없습니다. 표기가 빠지면 그 주소는 규칙을 피해 갑니다."]);
// ② 시군구 글자가 다른 곳에도
const w15 = editChk("r15").warnings.field.regionKw[0];
eq("⑫ 북구(대구) — 여러 시·도 · 별칭으로 좁혀 걸리지 않음", [w15.value, w15.reached.length, [...new Set(w15.outside.map((e) => e.sido))], txt(w15).lines],
  ["북구", 0, ["서울", "부산", "광주", "울산", "충남", "경북"], ["시군구 ‘북구’ 글자는 여러 시·도에 있는 이름입니다. 시도 별칭(‘대구’)이 함께 맞을 때만 걸립니다. 시도 별칭을 비우면 전국의 모든 ‘북구’ 주소에 걸립니다."]]);
eq("⑫ 고성군(강원) — 경남 고성군", txt(editChk("r37").warnings.field.regionKw[0]).lines,
  ["시군구 ‘고성군’ 글자는 경남 고성군 주소에도 들어 있습니다. 시도 별칭(‘강원’)으로 좁혀 경남 고성군에는 걸리지 않습니다."]);
const wReach = chk({ ...SUR, sido: "경기", sidoKw: ["경기", "인천"], regionKw: ["서구"], region: "서구" }).warnings.field.regionKw[0];
eq("⑫ 별칭이 닿으면 실제로 함께 걸린다(경기 · 인천 + 서구 → 인천 서구)", [wReach.reached.map((e) => `${e.sido} ${e.name}`), txt(wReach).lines[0]],
  [["인천 서구"], "시군구 ‘서구’ 글자는 인천 서구 주소에도 들어 있어 시도 별칭(‘경기’ · ‘인천’)과 함께 그곳에도 걸립니다."]);
const wSame = chk({ ...SUR, sido: "대구", sidoKw: ["대구"], regionKw: ["서구"], region: "서구" }).warnings.field.regionKw[0];
eq("⑫ 같은 시·도 안의 다른 이름(대구 서구 → 달서구)", [wSame.same.map((e) => e.name), txt(wSame).lines[0]], [["달서구"], "시군구 ‘서구’ 글자는 같은 시·도의 달서구 주소에도 들어 있어 그곳에도 걸립니다."]);
eq("⑫ 겹치는 이름이 없는 시군구 · 시·도 전체 글자는 서지 않음", [kinds(chk({ ...SUR, regionKw: ["가평"] })), kinds(chk({ ...SUR, sido: "부산", sidoKw: ["부산"], regionKw: ["부산"] }))], [[], []]);
// ③ 같은 단계 겹침 — 완도
const dup = chk({ type: "surcharge", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["완도"], fee: "15,000", region: "완도" });
eq("⑫ 완도 겹침 — 먼저 등록한 완도군 10,000원이 이긴다", [boxKinds(dup), dup.warnings.boxes[0].others.map((o) => [o.rule.id, o.earlier]), txt(dup.warnings.boxes[0])],
  [["overlap"], [["r30", true]], { title: "같은 단계 겹침", lines: ["이 주소에는 같은 종류의 규칙이 이미 있습니다. 먼저 등록한 규칙 하나만 적용됩니다.", "먼저 등록한 규칙: 추가 배송비 · 전남 완도군 · 10,000원"] }]);
eq("⑫ 다른 단계는 겹쳐도 서지 않음(완도 상품 제한 ↔ 완도군 추가 배송비)", boxKinds(editChk("r24")), ["portal"]);
eq("⑫ 끈 규칙과는 겹침을 보지 않음 · 사용을 끈 채 저장하면 결과 경고 없음", [(() => { RR.regionRuleSetEnabled("r30", false); const k = boxKinds(chk({ ...dup.rule, fee: 15000 })); RR.regionRuleSetEnabled("r30", true); return k; })(),
  boxKinds(chk({ ...dup.rule, enabled: false }))], [[], []]);
// 다시 켜기 — 수정한 뒤 먼저 등록된 쪽이 이 규칙
const lateId = RR.regionRuleAdd({ type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["화천군 예시면"], fee: "10,000", region: "화천군 예시면" }).rule.id;
RR.regionRuleSetEnabled("r32", false);
const on32 = RR.regionRuleToggleInfo("r32", true);
eq("⑫ 다시 켜기 — 이 규칙이 먼저 등록되어 이긴다(글의 방향)", [on32.warnings.map((w) => w.kind), txt(on32.warnings[0]).lines],
  [["overlap"], ["이 규칙이 먼저 등록되어 ‘추가 배송비 · 강원 화천군 예시면 · 10,000원’ 규칙은 겹치는 주소에 적용되지 않습니다."]]);
RR.regionRuleSetEnabled("r32", true); RR.regionRuleRemove(lateId);
// ④ 배송 불가에 가려짐 — 신안
const hid = chk({ type: "allowlist", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["신안"], allow: ["쌀화환"], notice: "신안 지역은 쌀화환만 반입할 수 있습니다." });
eq("⑫ 신안 가림 — 포털 · 겹침 경고는 내지 않는다", [boxKinds(hid), txt(hid.warnings.boxes[0])],
  [["hidden"], { title: "가려지는 규칙", lines: ["‘배송 불가 · 전남 신안’ 규칙이 먼저 막으므로 이 규칙은 적용되지 않습니다."] }]);
eq("⑫ 일부만 가려지면 서지 않음(신안 · 목포)", boxKinds(chk({ ...hid.rule, regionKw: ["신안", "목포"] })), ["portal"]);
const hides = chk({ type: "blocked", sido: "전남", sidoKw: ["전남", "전라남도"], regionKw: ["완도"], notice: "배송이 불가한 지역입니다." });
eq("⑫ 새 배송 불가가 기존 규칙을 가림", [boxKinds(hides), hides.warnings.boxes[0].rules.map((r) => r.id), txt(hides.warnings.boxes[0]).lines[0]],
  [["hides"], ["r24", "r30"], "이 규칙이 먼저 막으므로 ‘지역 전체 상품 제한 · 전남 완도’ 규칙은 적용되지 않습니다."]);
eq("⑫ 별칭이 '전남' 하나뿐인 배송 불가는 '전라남도' 주소를 덮지 못해 가리지 않는다", boxKinds(chk({ ...hides.rule, sidoKw: ["전남"] })), []);
// ⑤ 포털 주문 불가
eq("⑫ 포털 — 3단화환이 없는 허용상품 · '3단' · '화환' 은 맞는다", [boxKinds(chk({ ...LIM })), boxKinds(chk({ ...LIM, allow: ["3단"] })), boxKinds(chk({ ...LIM, allow: ["화환"] }))],
  [["portal"], [], []]);
const pw = chk(LIM).warnings.boxes[0];
eq("⑫ 포털 글 — 짧은 판 · 긴 판 꼬리(숫자는 목록 길이)", [txt(pw).lines[0], txt(pw).more],
  ["허용상품에 3단화환이 없어 이 규칙에 걸리는 주소는 포털에서 주문할 수 없습니다.", " 포털은 3단화환 3종만 판매합니다. 관리자 주문은 21종을 고를 수 있습니다."]);
// ⑥ 밀양농협 결과 변화
const m1 = editChk("r8", { allow: ["쌀화환"] });
eq("⑫ 밀양농협 허용에서 3단화환 · 근조바구니 뺌 — 결과 변화(포털 경고는 합친다)", [boxKinds(m1), txt(m1.warnings.boxes[0])],
  [["placeChange"], { title: "밀양농협 주문의 결과가 달라집니다.", lines: ["허용상품에서 ‘3단화환’ · ‘근조바구니’ 글자를 빼면 밀양농협 주소는 쌀화환만 허용됩니다. 포털에서는 주문할 수 없게 됩니다."] }]);
const offTxt = "이 규칙을 끄거나 삭제하면 밀양농협 주소가 ‘지역 전체 상품 제한 · 경남 밀양’ 규칙에 걸려 쌀화환만 허용됩니다. 지금은 3단화환 · 근조바구니 · 쌀화환 상품을 허용합니다.";
eq("⑫ 밀양농협 끄기 · 삭제 — 같은 글", [txt(RR.regionRuleToggleInfo("r8", false).warnings[0]).lines[0], txt(RR.regionRuleRemoveInfo("r8").warnings[0]).lines[0]], [offTxt, offTxt]);
eq("⑫ 밀양농협 장소를 지움 — 밀양 다른 주소까지 3종 허용(먼저 등록된 지역 전체 규칙이 된다)", txt(editChk("r8", { placeKw: [] }).warnings.boxes.find((w) => w.kind === "placeChange")),
  { title: "경남 밀양 주문의 결과가 달라집니다.", lines: ["이 규칙을 이대로 저장하면 밀양농협 밖의 경남 밀양 주소도 이 규칙에 걸려 3단화환 · 근조바구니 · 쌀화환만 허용됩니다. 지금은 쌀화환 상품을 허용합니다."] });
eq("⑫ 밀양농협 장소를 다른 곳으로 · 사용을 끈 채 저장 — 이대로 저장하면", [txt(editChk("r8", { placeKw: ["예시농협"] }).warnings.boxes.find((w) => w.kind === "placeChange")).lines[0],
  boxKinds(editChk("r8", { enabled: false }))], ["이 규칙을 이대로 저장하면 밀양농협 주소가 ‘지역 전체 상품 제한 · 경남 밀양’ 규칙에 걸려 쌀화환만 허용됩니다. 지금은 3단화환 · 근조바구니 · 쌀화환 상품을 허용합니다. 포털에서는 주문할 수 없게 됩니다.", ["placeChange"]]);
eq("⑫ 밀양농협 허용을 더함 — 변경 안내 · 안내 문구만 수정 — 없음", [txt(editChk("r8", { allow: ["3단화환", "근조바구니", "쌀화환", "근조오브제"] }).warnings.boxes[0]).lines[0], boxKinds(editChk("r8", { notice: "밀양농협 안내" }))],
  ["밀양농협 주소의 허용상품이 변경됩니다(지금 3단화환 · 근조바구니 · 쌀화환 → 저장 후 3단화환 · 근조바구니 · 쌀화환 · 근조오브제).", []]);
eq("⑫ 밀양농협 종류를 배송 불가로 — 빈 괄호 없이 '배송할 수 없게 됩니다' · 지역 전체", txt(editChk("r8", { type: "blocked" }).warnings.boxes.find((w) => w.kind === "placeChange")).lines[0],
  "이 규칙을 이대로 저장하면 밀양농협 주소는 배송할 수 없게 됩니다. 배송 불가 규칙은 장소를 정하지 않아 경남 밀양 주소 전체에 적용됩니다. 지금은 3단화환 · 근조바구니 · 쌀화환 상품을 허용합니다.");
eq("⑫ 시군구를 '밀양시' 로 — 실제 주소 꼴('경남 밀양시 … 밀양농협')은 그대로라 결과 변화 없음 · 장소를 '밀양농협 장례식장' 으로 좁히면 '밀양농협' 만 적힌 주소는 실제로 달라져 선다",
  [boxKinds(editChk("r8", { regionKw: ["밀양시"] })), boxKinds(editChk("r8", { placeKw: ["밀양농협 장례식장"] }))], [[], ["placeChange"]]);
eq("⑫ 시군구를 다른 곳으로 — 밀양 주소가 일반 규칙에 걸려 결과 변화", boxKinds(editChk("r8", { regionKw: ["창원"] })).includes("placeChange"), true);
eq("⑫ 먼저 등록한 같은 장소 규칙에 완전히 덮이면 포털 경고 없이 겹침만",
  boxKinds(chk({ type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["밀양"], placeKw: ["밀양농협"], allow: ["근조오브제"], notice: "x." })), ["overlap"]);
eq("⑫ 일부만 덮이면 포털 경고는 그대로", boxKinds(chk({ type: "allowlist", sido: "경남", sidoKw: ["경남", "경상남도"], regionKw: ["밀양", "창녕"], placeKw: ["밀양농협"], allow: ["근조오브제"], notice: "x." })), ["overlap", "portal"]);
eq("⑫ 옛 이름 '경북 군위군' — 대구 군위군 규칙이 옛 주소를 피해 가면 알린다", kinds(chk({ type: "surcharge", sido: "대구", sidoKw: ["대구", "대구광역시"], regionKw: ["군위군"], fee: "10,000", region: "군위군" })), ["wideRegion"]);
eq("⑫ 지역 전체 규칙이 없는 장소 규칙(노원) 끄기 — 서지 않음 · 영향은 있다", [RR.regionRuleToggleInfo("r3", false).warnings, RR.regionRuleToggleInfo("r3", false).impact.length > 0], [[], true]);
eq("⑫ 끄기 영향 — 밀양농협 주소가 r8 → r21", RR.regionRuleToggleInfo("r8", false).impact.filter((x) => x.address === MILYANG_NH).map((x) => [x.before.ruleIds, x.after.ruleIds, x.after.allowOnly]),
  [[["r8"], ["r21"], ["쌀화환"]]]);
// ⑦ 허용상품 너무 넓음
const wide = chk({ ...LIM, allow: ["바구니", "화환", "쌀화환"] });
eq("⑫ 바구니(5개 · 생화 포함) · 화환(6개) = 경고 · 쌀화환 = 아님 · 저장은 막지 않는다", [wide.ok, wide.warnings.field.allow.map((w) => [w.word, w.count, w.outside]), wide.warnings.field.allow.map((w) => txt(w).lines[0])],
  [true, [["바구니", 5, true], ["화환", 6, false]], ["근조바구니 · 꽃바구니 4종(5개 상품)에 맞습니다. 뜻한 상품만 맞는지 확인해 주세요.", "3단화환 3종 · 4단화환(표준형) · 쌀화환 2종(6개 상품)에 맞습니다. 뜻한 상품만 맞는지 확인해 주세요."]]);
eq("⑫ 경고 순수 함수 — 재료 없이 불러도 던지지 않는다", [CK.ruleWarnings({}, { type: "blocked", sidoKw: ["x"], regionKw: ["y"] }).list, CK.impactOf([], [], null)], [[], []]);
eq("⑫ 겹침 판정 바탕", [CK.kwMeet(["완도"], ["완도군"]), CK.kwMeet(["창원"], ["마산"]), CK.covers({ sidoKw: ["전남", "전라남도"], regionKw: ["신안"], placeKw: [] }, { sidoKw: ["전남", "전라남도"], regionKw: ["신안군"] }),
  CK.covers({ sidoKw: ["전남"], regionKw: ["신안"], placeKw: [] }, { sidoKw: ["전남"], regionKw: ["신안", "목포"] })], [true, false, true, false]);

/* ── ⑬ 주소 미리 확인 6종 · 작업본 ─────────────────────── */
const pv = (a, o) => RR.regionRulePreview(a, o);
const PV = [
  ["서울 예시구 예시로 12 예시장례식장", "none", [], [], []],
  ["전남 신안군 예시읍 예시로 12", "block", ["배송이 불가한 지역입니다. 다른 배송지를 입력해 주세요."], ["배송 불가 · 전남 신안"], []],
  ["경남 밀양시 예시로 12 밀양농협 장례식장", "place", ["밀양농협은 3단화환·근조바구니·쌀화환만 반입할 수 있습니다."], ["장소를 정한 상품 제한 · 경남 밀양 · 밀양농협"], [["지역 전체 상품 제한 · 경남 밀양", "장소를 정한 규칙이 먼저라 적용되지 않음"]]],
  ["경남 밀양시 예시로 34 예시장례식장", "area", ["밀양농협 외 장례식장은 쌀화환만 반입할 수 있습니다."], ["지역 전체 상품 제한 · 경남 밀양"], []],
  ["전남 완도군 예시읍 예시로 12", "both", ["완도 지역은 쌀화환만 반입할 수 있습니다.", "완도군 지역은 추가 배송비 +10,000원이 적용됩니다."], ["지역 전체 상품 제한 · 전남 완도", "추가 배송비 · 전남 완도군 · 10,000원"], []],
  ["제주특별자치도 제주시 예시로 12", "fee", ["제주시 지역은 추가 배송비 +10,000원이 적용됩니다."], ["추가 배송비 · 제주 제주시 · 10,000원"], []],
];
PV.forEach(([a, status, sentences, applied, shadowed]) => {
  const p = pv(a);
  eq(`⑬ 미리 확인 ${status}`, [p.status, p.sentences, p.applied.map((x) => x.label), p.shadowed.map((x) => [x.label, x.text])], [status, sentences, applied, shadowed]);
});
eq("⑬ 미리 확인 — 적용된 규칙 번호 · 빈 주소", [pv(PV[4][0]).applied.map((x) => [x.stage, x.id]), pv("  ")], [[[3, "r24"], [4, "r30"]], { empty: true }]);
const r30 = RR.regionRuleById("r30");
eq("⑬ 작업본 — 저장 전 20,000원 · 저장본은 10,000원 그대로", [pv(PV[4][0], { draft: { ...r30, fee: "20,000" }, exceptId: "r30" }).fee, pv(PV[4][0]).fee, store.regionRules()[29].fee], [20000, 10000, 10000]);
eq("⑬ 작업본 — 새 규칙 · 끄기 · 삭제", [pv("경기 가평군 청평면", { draft: SUR }).applied.map((x) => x.id), pv(PV[2][0], { toggle: { id: "r8", enabled: false } }).status,
  pv(PV[1][0], { removeId: "r1" }).status, pv(PV[2][0], { toggle: { id: "r8", enabled: false }, includeOff: true }).shadowed.map((x) => [x.id, x.text])],
  [["__draft"], "area", "none", [["r8", "사용 안 함이라 지금은 적용되지 않음"]]]);

/* ── ⑭ 저장 전 확인 재료 ─────────────────────────────────── */
const cf1 = RR.regionRuleConfirm("r30", { ...r30, fee: "20,000" });
eq("⑭ 금액 오름", [cf1.head, cf1.feeChange, cf1.sentence, cf1.excluded.count, cf1.changed],
  ["변경 내용 · 추가 배송비 · 전남 완도군 · 20,000원", { from: 10000, to: 20000, delta: 10000, dir: "up", pill: "+10,000원 오름" }, "완도군 지역은 추가 배송비 +20,000원이 적용됩니다.", 3, true]);
eq("⑭ 금액 내림 · 같음", [RR.regionRuleConfirm("r30", { ...r30, fee: "5,000" }).feeChange.pill, RR.regionRuleConfirm("r30", r30).feeChange.pill], ["−5,000원 내림", null]);
const cf2 = RR.regionRuleConfirm(null, LIM);
eq("⑭ 새 규칙 — 금액 없음 · 더하지 않는 거래처는 추가 배송비만 · 경고 상자", [cf2.isNew, cf2.head, cf2.feeChange, cf2.excluded, cf2.warnings.map((w) => w.kind)],
  [true, "새 규칙 · 지역 전체 상품 제한 · 경남 함양", null, null, ["portal"]]);
eq("⑭ 머리는 ruleLabel — 지역 표시명에 시·도를 넣어도 겹치지 않는다", RR.regionRuleConfirm(null, { type: "surcharge", sido: "강원", sidoKw: ["강원"], regionKw: ["고성군"], fee: "20,000", region: "강원 고성" }).head,
  "새 규칙 · 추가 배송비 · 강원 고성군 · 20,000원");
eq("⑭ 새 추가 배송비 규칙 — 옛 금액 없음", RR.regionRuleConfirm(null, SUR).feeChange, { from: null, to: 10000, delta: null, dir: "new", pill: null });
eq("⑭ 영향 — 그 주소만", cf1.impact.every((x) => x.address.includes("완도")), true);

/* ── ⑮ 주문 창의 지역 규칙 알림(시안 O-11 · data/region-alert.js) ─────────────
   규칙은 시드 사본을 직접 넘긴다(위 ⑤ · ⑩ 이 store 목록을 고쳐 두었다). 엔진은 고치지 않는다 — ① 황금값이 그대로 통과하는 것이 그 확인이다. */
const RA = await import(R + "data/region-alert.js");
const SR = SEEDM.seedRegionRules();
const al = (address, product = "", status = "") => RA.regionAlertOf({ address, product, status, rules: SR });
const A_BUSAN = "부산광역시 예시로 3 영락공원 장례식장 2분향실";
const A_BUSAN2 = "부산광역시 예시로 99 원자력병원 장례식장";
const A_MIL_NH = "경상남도 밀양시 예시로 5 밀양농협 장례식장";
const A_MIL = "경상남도 밀양시 예시로 9 예시장례식장";
const A_WANDO = "전라남도 완도군 예시로 2 예시장례식장";
const A_SINAN = "전라남도 신안군 예시로 1";
const A_SGP = "제주특별자치도 서귀포시 예시로 7 예시장례식장";
const A_NAMWON = "전북특별자치도 남원시 예시로 4";
const P3 = "3단화환(기본형)", PRICE = "쌀화환(10kg)";
const pick = (a) => a && [a.kind, a.record, a.tone, a.ruleId, a.where, a.whereLog, a.allowText, a.allowed, a.caution, a.needsLog, a.logText];

eq("⑮ 알림 없음 — 규칙 없는 주소 · 빈 주소 · 추가 배송비만(서귀포시)", [al("서울특별시 예시구 예시로 12", P3), al("", P3), al("   "), al(A_SGP, P3)], [null, null, null, null]);
eq("⑮ 배송 불가(신안)", pick(al(A_SINAN, P3)), ["block", false, "block", "r1", "전남 신안", "전남 신안", "", null, true, true, "배송 불가(전남 신안)"]);
eq("⑮ 배송 불가 — 상품과 무관한 지문 · 안내 문구는 규칙 글자 그대로(포털 꼬리 없음)", [al(A_SINAN, P3).key === al(A_SINAN, PRICE).key, al(A_SINAN).kind, al(A_SINAN).notice], [true, "block", "배송이 불가한 지역입니다."]);
eq("⑮ 장소 규칙 — 시·도와 시군구 글자가 같으면 '{시·도} {장소}'", pick(al(A_BUSAN, P3)),
  ["notAllowed", false, "notAllowed", "r16", "부산 영락공원", "부산 영락공원", "근조오브제", false, true, true, "상품 제한(부산 영락공원) · 3단화환(기본형) 허용 상품 아님"]);
eq("⑮ 장소는 주소에 실제로 든 글자(규칙의 첫 값이 아니다)", [al(A_BUSAN2, P3).where, al(A_BUSAN2, P3).key === al(A_BUSAN, P3).key], ["부산 원자력병원", false]);
eq("⑮ 상품 고르기 전(pre) · 허용 상품(근조오브제)", [pick(al(A_BUSAN)), al(A_BUSAN, "근조오브제(1단형)").kind, al(A_BUSAN, "근조오브제(1단형)").needsLog],
  [["pre", false, "pre", "r16", "부산 영락공원", "부산 영락공원", "근조오브제", null, false, false, ""], "allowed", false]);
eq("⑮ 밀양농협 — 장소 규칙이 이긴다 · '{시·도} {시군구} · {장소}' · 이력 글은 띄어쓰기", pick(al(A_MIL_NH, P3)),
  ["allowed", false, "allowed", "r8", "경남 밀양 · 밀양농협", "경남 밀양 밀양농협", "3단화환 · 근조바구니 · 쌀화환", true, false, false, ""]);
eq("⑮ 밀양 일반 — 지역 규칙(r21) · 허용 상품 아님", pick(al(A_MIL, P3)), ["notAllowed", false, "notAllowed", "r21", "경남 밀양", "경남 밀양", "쌀화환", false, true, true, "상품 제한(경남 밀양) · 3단화환(기본형) 허용 상품 아님"]);
eq("⑮ 완도 — 상품 제한 알림만(추가 배송비는 알림에 없다) · 쌀화환은 허용", [al(A_WANDO, P3).where, al(A_WANDO, P3).ruleId, al(A_WANDO, P3).kind, al(A_WANDO, PRICE).kind], ["전남 완도", "r24", "notAllowed", "allowed"]);
eq("⑮ 시군구 둘인 규칙 — 주소에 든 낱말(남원)", al(A_NAMWON, P3).where, "전북 남원");
eq("⑮ 끈 규칙은 알림도 없다(r16 끔)", RA.regionAlertOf({ address: A_BUSAN, product: P3, rules: SR.map((r) => (r.id === "r16" ? { ...r, enabled: false } : r)) }), null);
eq("⑮ 결과를 넘기면 다시 판정하지 않는다 · 지금 출처로도(인자 없이)", [RA.regionAlertOf({ address: A_SINAN, result: ENG.evaluateRules(SR, A_SINAN) }).kind,
  (ENG.setRegionRuleSource(() => SR), RA.regionAlertOf({ address: A_MIL, product: P3 }).ruleId)], ["block", "r21"]);
ENG.setRegionRuleSource(() => store.regionRules());
eq("⑮ 배송완료 · 취소는 기록 상자(needsLog 없음)", [al(A_BUSAN, P3, "배송완료").tone, al(A_BUSAN, P3, "취소").record, al(A_BUSAN, P3, "배송완료").needsLog, al(A_SINAN, P3, "취소").tone, al(A_BUSAN, P3, "주문접수").record],
  ["record", true, false, "record", false]);
eq("⑮ 지문 — 같은 사실이면 같다(번지만 바뀜) · 상품이 바뀌면 다르다", [al(A_WANDO, P3).key === al("전라남도 완도군 예시로 88", P3).key, al(A_WANDO, P3).key === al(A_WANDO, "3단화환(고급형)").key], [true, false]);
eq("⑮ 지문 — 시군구 글자가 둘인 규칙(r23 정읍 · 남원)은 '{곳}' 이 다르면 다르다 · 같은 곳이면 같다", [
  al("전북특별자치도 정읍시 예시로 1", P3).ruleId === al(A_NAMWON, P3).ruleId,
  al("전북특별자치도 정읍시 예시로 1", P3).key === al(A_NAMWON, P3).key,
  al(A_NAMWON, P3).key === al("전북특별자치도 남원시 예시로 77", P3).key], [true, false, true]);
eq("⑮ 지문 — 한 벌 꼴('{종류}:{규칙}@{이력용 곳}:{상품}' · 배송 불가는 상품 없음)", [al(A_SINAN, P3).key, al(A_MIL_NH, P3).key, al(A_BUSAN).key],
  ["block:r1@전남 신안", "allowed:r8@경남 밀양 밀양농협:3단화환(기본형)", "pre:r16@부산 영락공원:"]);
eq("⑮ '{곳}' 글 — 규칙 없음 · 장소 없는 규칙", [RA.regionPlaceOf(null, "x").where, RA.regionPlaceOf(SR[0], A_SINAN)], ["", { where: "전남 신안", whereLog: "전남 신안", sido: "전남", region: "신안", place: "" }]);

// 이력 글 세 꼴(시안 d-hist-reg · d-hist-block · d-hist-save)
eq("⑮ 이력 글", [RA.regionLogLabel(al(A_BUSAN, P3), "create"), RA.regionLogLabel(al(A_SINAN, P3), "create"), RA.regionLogLabel(al(A_WANDO, P3), "save"), RA.regionLogLabel(al(A_MIL_NH, P3), "create")],
  ["지역 규칙 알림을 보고 등록 · 상품 제한(부산 영락공원) · 3단화환(기본형) 허용 상품 아님", "지역 규칙 알림을 보고 등록 · 배송 불가(전남 신안)",
   "지역 규칙 알림을 보고 저장 · 상품 제한(전남 완도) · 3단화환(기본형) 허용 상품 아님", ""]);
eq("⑮ 이력 글 — 장소 규칙의 이력 꼴에는 ' · ' 가 마디 구분에만(곳 안에는 없다)",
  RA.regionLogLabel(RA.regionAlertOf({ address: A_MIL_NH, product: "근조오브제(1단형)", rules: SR }), "create"), "지역 규칙 알림을 보고 등록 · 상품 제한(경남 밀양 밀양농협) · 근조오브제(1단형) 허용 상품 아님");

// 확인 기록(regionAck) · 이력 줄 판정
const AT = "2026-12-03 09:00";
const sv = (o) => RA.regionSaveOf({ at: AT, ...o });
const busan = { address: A_BUSAN, product: P3, status: "접수대기" };
const ackB = { at: "2026-12-01 10:00", how: "create", key: al(A_BUSAN, P3).key };
eq("⑮ 등록 — 주의 알림이면 한 줄 + 확인 기록", sv({ mode: "create", next: busan }), { line: "지역 규칙 알림을 보고 등록 · 상품 제한(부산 영락공원) · 3단화환(기본형) 허용 상품 아님", ack: { at: AT, how: "create", key: ackB.key } });
eq("⑮ 등록 — 허용 상품 · 추가 배송비만 · 규칙 없음은 줄 없음", [sv({ mode: "create", next: { address: A_MIL_NH, product: P3 } }), sv({ mode: "create", next: { address: A_SGP, product: P3 } })],
  [{ line: "", ack: null }, { line: "", ack: null }]);
eq("⑮ 저장 — 다른 칸만 수정(배송지 · 상품 그대로)은 줄 없음 · 기록 그대로", [sv({ stored: busan, next: { ...busan, ribbon: "x" } }), sv({ stored: { ...busan, regionAck: ackB }, next: busan })],
  [{ line: "", ack: null }, { line: "", ack: ackB }]);
const toWando = { ...busan, address: A_WANDO };
eq("⑮ 저장 — 배송지를 바꿔 새로 걸림 → 한 줄 + 새 기록", sv({ stored: busan, next: toWando }),
  { line: "지역 규칙 알림을 보고 저장 · 상품 제한(전남 완도) · 3단화환(기본형) 허용 상품 아님", ack: { at: AT, how: "save", key: al(A_WANDO, P3).key } });
eq("⑮ 저장 — 같은 알림 안의 주소 수정(기록과 같은 지문)은 줄 없음", sv({ stored: { ...busan, regionAck: ackB }, next: { ...busan, address: A_BUSAN + " 3호실" } }), { line: "", ack: ackB });
eq("⑮ 저장 — 기록 없는 주문(시드)의 주소 수정은 줄을 남긴다", sv({ stored: busan, next: { ...busan, address: A_BUSAN + " 3호실" } }).line !== "", true);
eq("⑮ 저장 — 걸렸다 풀림(서울)은 줄 없음 · 기록을 비운다", sv({ stored: { ...busan, regionAck: ackB }, next: { ...busan, address: "서울특별시 예시구 예시로 12" } }), { line: "", ack: null });
eq("⑮ 저장 — 허용 상품으로 바꿈 · 배송완료 주문은 줄 없음", [sv({ stored: busan, next: { ...busan, product: "근조오브제(1단형)" } }).line,
  sv({ stored: { ...busan, status: "배송완료", regionAck: ackB }, next: { ...toWando, status: "배송완료" } })], ["", { line: "", ack: ackB }]);

// 상자 글(세 줄)
const txt3 = (v) => v && [v.tone, v.tag, v.icon, v.head, v.notice, v.status];
eq("⑮ 상자 — 등록 창 · 허용 상품 아님", txt3(RA.regionAlertText({ alert: al(A_BUSAN, P3), mode: "create" })),
  ["notAllowed", "허용 상품 아님", "alert-triangle", "상품 제한 규칙이 있는 곳입니다(부산 영락공원). 들일 수 있는 상품: 근조오브제. 고른 상품(3단화환(기본형))은 허용 상품이 아닙니다.",
   "거래처에게 보이는 안내 · ‘이 장례식장은 근조오브제만 반입할 수 있습니다.’", "등록은 막지 않습니다. 이대로 등록하면 처리 이력에 한 줄이 남습니다."]);
eq("⑮ 상자 — 등록 창 · 배송 불가 · 상품 고르기 전 · 허용 상품", [txt3(RA.regionAlertText({ alert: al(A_SINAN, P3) })),
  txt3(RA.regionAlertText({ alert: al(A_BUSAN) })), txt3(RA.regionAlertText({ alert: al(A_MIL_NH, P3) }))],
  [["block", "배송 불가", "x", "배송 불가 지역입니다(전남 신안). 거래처 포털에서는 이 주소로 주문할 수 없습니다.", "거래처에게 보이는 안내 · ‘배송이 불가한 지역입니다.’", "등록은 막지 않습니다. 이대로 등록하면 처리 이력에 한 줄이 남습니다."],
   ["pre", "상품 고르기 전", "info", "상품 제한 규칙이 있는 곳입니다(부산 영락공원). 들일 수 있는 상품: 근조오브제.", "거래처에게 보이는 안내 · ‘이 장례식장은 근조오브제만 반입할 수 있습니다.’", ""],
   ["allowed", "허용 상품", "check", "상품 제한 규칙이 있는 곳입니다(경남 밀양 · 밀양농협). 들일 수 있는 상품: 3단화환 · 근조바구니 · 쌀화환. 고른 상품은 허용 상품입니다.", "", ""]]);
const dt = (stored, next, b2c = false) => RA.regionAlertText({ alert: al(next.address, next.product, next.status), mode: "detail", stored, next, b2c });
eq("⑮ 상세 — 연 순간 · 기록 없음(B2B · B2C)", [dt(busan, busan).head, dt(busan, busan).status, dt(busan, busan, true).status],
  ["상품 제한 규칙이 있는 곳입니다(부산 영락공원). 들일 수 있는 상품: 근조오브제. 이 주문의 상품(3단화환(기본형))은 허용 상품이 아닙니다.",
   "알림 없이 접수된 주문입니다. 배송 전에 거래처와 확인해 주세요.", "알림 없이 접수된 주문입니다. 배송 전에 주문자와 확인해 주세요."]);
eq("⑮ 상세 — 알림을 보고 등록 · 저장한 주문", [dt({ ...busan, regionAck: ackB }, { ...busan, regionAck: ackB }).status,
  dt({ ...toWando, regionAck: { at: AT, how: "save", key: al(A_WANDO, P3).key } }, toWando).status], ["알림을 보고 등록한 주문입니다.", "알림을 보고 저장한 주문입니다."]);
eq("⑮ 상세 — 이 창의 수정으로 새로 걸림 → '고른 상품' · '저장은 막지 않습니다'", [dt(busan, toWando).head.includes("고른 상품("), dt(busan, toWando).status],
  [true, "저장은 막지 않습니다. 이대로 저장하면 처리 이력에 한 줄이 남습니다."]);
eq("⑮ 상세 — 배송완료 · 취소는 기록 상자", [txt3(dt({ ...busan, status: "배송완료" }, { ...busan, status: "배송완료" })), dt({ ...busan, status: "취소" }, { ...busan, status: "취소" }).status],
  [["record", "기록", "info", "상품 제한 규칙이 있는 곳입니다(부산 영락공원). 들일 수 있는 상품: 근조오브제. 이 주문의 상품(3단화환(기본형))은 허용 상품이 아닙니다.",
    "거래처에게 보이는 안내 · ‘이 장례식장은 근조오브제만 반입할 수 있습니다.’", "배송완료 주문이라 기록으로만 보입니다."], "취소된 주문이라 기록으로만 보입니다."]);
eq("⑮ 기록 상자 — 허용 상품 · 상품 고르기 전 주문도 둘째 줄(거래처에게 보이는 안내)을 둔다", [
  txt3(dt({ address: A_BUSAN, product: "근조오브제(1단형)", status: "배송완료" }, { address: A_BUSAN, product: "근조오브제(1단형)", status: "배송완료" })),
  txt3(dt({ address: A_BUSAN, product: "", status: "취소" }, { address: A_BUSAN, product: "", status: "취소" }))],
  [["record", "기록", "info", "상품 제한 규칙이 있는 곳입니다(부산 영락공원). 들일 수 있는 상품: 근조오브제. 이 주문의 상품은 허용 상품입니다.",
    "거래처에게 보이는 안내 · ‘이 장례식장은 근조오브제만 반입할 수 있습니다.’", "배송완료 주문이라 기록으로만 보입니다."],
   ["record", "기록", "info", "상품 제한 규칙이 있는 곳입니다(부산 영락공원). 들일 수 있는 상품: 근조오브제.",
    "거래처에게 보이는 안내 · ‘이 장례식장은 근조오브제만 반입할 수 있습니다.’", "취소된 주문이라 기록으로만 보입니다."]]);
eq("⑮ 상자 — 허용 상품 상자에는 둘째 줄이 없다 · 상세의 상품 고르기 전 상자에는 있다(셋째 줄은 없다)", [
  RA.regionAlertText({ alert: al(A_BUSAN, "근조오브제(1단형)") }).notice,
  txt3(dt({ address: A_BUSAN, product: "", status: "접수대기" }, { address: A_BUSAN, product: "", status: "접수대기" })).slice(4)],
  ["", ["거래처에게 보이는 안내 · ‘이 장례식장은 근조오브제만 반입할 수 있습니다.’", ""]]);
eq("⑮ 상자 — 알림 없음 · 지문은 글이 바뀔 때만 다르다", [RA.regionAlertText({ alert: null }), RA.regionAlertText({ alert: al(A_WANDO, P3) }).key === RA.regionAlertText({ alert: al("전라남도 완도군 예시로 88", P3) }).key], [null, true]);

// 금액 구성('단가 기준' 줄)
const SUR0 = { fee: 0, region: "", ruleFee: 0, ruleRegion: "", excluded: false };
const SURW = { fee: 10000, region: "완도군", ruleFee: 10000, ruleRegion: "완도군", excluded: false };
const SURX = { fee: 0, region: "", ruleFee: 20000, ruleRegion: "서귀포시", excluded: true };
const ab = (o) => { const b = RA.amountBasisOf(o); return [b.text, b.tone, b.sub, b.refill]; };
/* 옛 위저드 cBasisOf(admin-orders · O-01) 글자 — 다시 채움(over)이 없는 갈래는 한 글자도 다르지 않아야 한다 */
const oldBasis = ({ product, unit, isCon, fee, region, bad, amount }) => {
  if (!product) return ["상품을 고르면 금액을 자동으로 채웁니다", ""];
  const auto = unit + fee;
  const comp = `${isCon ? "계약단가" : "기준단가"} ${ENG.wonText(unit)}${fee ? ` + 추가 배송비 ${ENG.wonText(fee)}(${region})` : ""}`;
  if (bad === "bad") return ["숫자만 입력할 수 있습니다. 금액에 쓸 수 없는 글자가 있습니다", "bad", `자동 금액 ${ENG.wonText(auto)}`];
  if (bad === "empty") return ["주문금액이 비어 있습니다", "bad", `자동 금액 ${ENG.wonText(auto)} = ${comp}`];
  if (bad === "over") return ["주문금액은 1,000만원까지 입력할 수 있습니다", "bad"];
  if (amount !== auto) return [`직접 입력한 금액이라 자동 금액(${ENG.wonText(auto)})과 다름`, "warn", `자동 금액 = ${comp}`];
  return [`${comp} 적용${isCon ? "" : " · 계약단가 미등록"}`, ""];
};
[[{ product: "" }], [{ product: P3, unit: 50000, isCon: false, fee: 0, amount: 50000 }], [{ product: P3, unit: 45000, isCon: true, fee: 10000, region: "완도군", amount: 55000 }],
 [{ product: P3, unit: 50000, isCon: false, fee: 10000, region: "완도군", amount: 0 }], ...["bad", "empty", "over"].map((bad) => [{ product: P3, unit: 50000, isCon: false, fee: 20000, region: "서귀포시", amount: 1, bad }])]
  .forEach(([o], i) => {
    const b = RA.amountBasisOf({ kind: "B2B", product: o.product, unit: o.unit, isContract: o.isCon, sur: o.fee ? { fee: o.fee, region: o.region, ruleFee: o.fee, ruleRegion: o.region, excluded: false } : SUR0, amount: o.amount, bad: o.bad || "" });
    const want = oldBasis({ ...o, fee: o.fee || 0 });
    eq(`⑮ 단가 기준 — 옛 위저드 글자 그대로 ${i}`, [b.text, b.tone, ...(want.length > 2 ? [b.sub] : [])], want);
  });
eq("⑮ 단가 기준 — B2B 더하지 않음(호박 면 문장)", ab({ kind: "B2B", product: P3, unit: 45000, isContract: true, sur: SURX, amount: 45000 }),
  ["계약단가 45,000원 적용. 이 거래처는 추가 배송비를 주문 금액에 더하지 않습니다(서귀포시 20,000원).", "note", "", null]);
eq("⑮ 단가 기준 — B2B 더하지 않음 · 기준단가", ab({ kind: "B2B", product: P3, unit: 50000, sur: { ...SURX, ruleFee: 10000, ruleRegion: "완도군" }, amount: 50000 })[0],
  "기준단가 50,000원 적용 · 계약단가 미등록. 이 거래처는 추가 배송비를 주문 금액에 더하지 않습니다(완도군 10,000원).");
eq("⑮ 단가 기준 — B2C(정가 · ' 적용' 꼬리 없음)", [ab({ kind: "B2C", product: P3, unit: 50000, sur: { fee: 20000, region: "서귀포시", ruleFee: 20000, ruleRegion: "서귀포시", excluded: false }, amount: 70000 })[0],
  ab({ kind: "B2C", product: P3, unit: 50000, sur: SUR0, amount: 50000 })[0], ab({ kind: "B2C", product: "", unit: 0, amount: 0 })[0],
  ab({ kind: "B2C", product: P3, unit: 50000, sur: SURW, amount: 0 })[0]],
  ["정가 50,000원 + 추가 배송비 20,000원(서귀포시)", "정가 50,000원", "상품을 고르면 금액을 자동으로 채웁니다", "직접 입력한 금액이라 자동 금액(60,000원)과 다름"]);
eq("⑮ 단가 기준 — 등록 창 다시 채움(구성 글이 먼저 · 아래 줄 '직접 입력한')", ab({ kind: "B2B", product: P3, unit: 50000, sur: SURW, amount: 60000, over: { from: 0, to: 60000, cause: "배송지" } }),
  ["기준단가 50,000원 + 추가 배송비 10,000원(완도군) 적용 · 계약단가 미등록", "", "", { text: "배송지가 변경되어 금액을 다시 채웠습니다(직접 입력한 0원 → 60,000원)", restore: "직접 입력한 0원으로 되돌리기" }]);
eq("⑮ 단가 기준 — 등록 창 처음 상품 고름 문장", ab({ kind: "B2B", product: P3, unit: 50000, sur: SUR0, amount: 50000, over: { from: 30000, to: 50000, cause: "상품선택" } })[3].text,
  "상품을 골라 금액을 채웠습니다(직접 입력한 30,000원 → 50,000원)");
eq("⑮ 단가 기준 — 상세 다시 채움('직접 입력한' 없음)", ab({ kind: "B2B", mode: "detail", product: P3, unit: 80000, sur: SURW, amount: 90000, over: { from: 80000, to: 90000, cause: "배송지" } })[3],
  { text: "배송지가 변경되어 금액을 다시 채웠습니다(80,000원 → 90,000원)", restore: "80,000원으로 되돌리기" });
eq("⑮ 단가 기준 — 상세 · 켜기 전 접수(단가 + 그 주소의 규칙 배송비)", ab({ kind: "B2B", mode: "detail", product: P3, unit: 45000, isContract: true, sur: SURX, amount: 65000 }),
  ["계약단가 45,000원 + 추가 배송비 20,000원(서귀포시) 적용. ‘더하지 않음’을 켜기 전에 접수된 금액이라 그대로입니다. 상품 · 배송지를 변경하면 단가만 다시 채웁니다.", "note", "", null]);
eq("⑮ 단가 기준 — 상세 · 접수된 금액이 다름 / 직원이 손댐", [ab({ kind: "B2B", mode: "detail", product: P3, unit: 50000, sur: SUR0, amount: 80000 }).slice(0, 3),
  ab({ kind: "B2B", mode: "detail", product: P3, unit: 50000, sur: SUR0, amount: 80000, touched: true })[0]],
  [["접수된 금액이 자동 금액(50,000원)과 다름", "", "자동 금액 = 기준단가 50,000원"], "직접 입력한 금액이라 자동 금액(50,000원)과 다름"]);
eq("⑮ 단가 기준 — 상세 · 직원이 손대면 호박 글자(warn) · 연 그대로는 보통 글자", [
  ab({ kind: "B2B", mode: "detail", product: P3, unit: 50000, sur: SUR0, amount: 80000, touched: true })[1],
  ab({ kind: "B2C", mode: "detail", product: P3, unit: 50000, sur: SURW, amount: 50000 })[1],
  ab({ kind: "B2C", mode: "detail", product: P3, unit: 50000, sur: SURW, amount: 50000, touched: true })[1]], ["warn", "", "warn"]);
eq("⑮ 단가 기준 — 상세 · 잠김(정본 이유 끝 마침표가 겹치지 않는다)", [
  ab({ kind: "B2B", mode: "detail", product: P3, unit: 50000, sur: SURW, amount: 50000, lock: { reason: "9월은 동의를 마친 달입니다. 금액 조정은 동의 뒤 수정계산서로 합니다", fee: 10000, region: "완도군" } })[0],
  ab({ kind: "B2B", mode: "detail", product: P3, unit: 50000, sur: SURW, amount: 50000, lock: { reason: "끝이 마침표입니다.", fee: 10000, region: "완도군" } })[0]],
  ["9월은 동의를 마친 달입니다. 금액 조정은 동의 뒤 수정계산서로 합니다. 변경한 배송지의 추가 배송비 10,000원(완도군)은 금액에 더하지 않았습니다.",
   "끝이 마침표입니다. 변경한 배송지의 추가 배송비 10,000원(완도군)은 금액에 더하지 않았습니다."]);
eq("⑮ 단가 기준 — 상세 · 잠김 · 배송비가 줄거나 없어진 곳으로 옮김(fee 0)", ab({ kind: "B2B", mode: "detail", product: P3, unit: 60000, sur: SUR0, amount: 70000,
  lock: { reason: "9월은 동의를 마친 달입니다. 금액 조정은 동의 뒤 수정계산서로 합니다", fee: 0, region: "" } }).slice(0, 2),
  ["9월은 동의를 마친 달입니다. 금액 조정은 동의 뒤 수정계산서로 합니다. 배송지를 변경했지만 금액은 그대로입니다.", "note"]);

// 다시 채움 판정
eq("⑮ 다시 채움 — 등록 창은 더하는 값(fee) · 상세는 규칙 배송비(ruleFee · ruleRegion)", [RA.surchargeChanged(SUR0, SURW), RA.surchargeChanged(SUR0, SURX), RA.surchargeChanged(SUR0, SURX, "detail"),
  RA.surchargeChanged(SURW, { ...SURW }, "detail"), RA.surchargeChanged(SURW, { ...SURW, ruleRegion: "제주시" }, "detail")], [true, false, true, false, true]);
eq("⑮ 다시 채움 — 등록 창(옛 cRefill 그대로)", [
  RA.regionRefillOf({ mode: "create", cur: 50000, to: 60000, prevAuto: 50000, over: null, cause: "배송지" }),           // 자동 금액 그대로였음 → 표시 없음
  RA.regionRefillOf({ mode: "create", cur: 0, to: 60000, prevAuto: 50000, over: null, cause: "배송지" }),               // 직원이 0원으로 고쳐 둠 → 표시
  RA.regionRefillOf({ mode: "create", cur: 60000, to: 50000, prevAuto: 60000, over: { from: 0, to: 60000, cause: "배송지" }, cause: "배송지" }), // 처음 값을 이어 감
  RA.regionRefillOf({ mode: "create", cur: 30000, to: 50000, prevAuto: 0, over: null, cause: "상품", hadProduct: false })],
  [{ amount: 60000, over: null }, { amount: 60000, over: { from: 0, to: 60000, cause: "배송지" } }, { amount: 50000, over: { from: 0, to: 50000, cause: "배송지" } },
   { amount: 50000, over: { from: 30000, to: 50000, cause: "상품선택" } }]);
eq("⑮ 다시 채움 — 상세(저장된 금액이라도 표시 · 처음 값을 이어 감 · 같으면 없음)", [
  RA.regionRefillOf({ mode: "detail", cur: 80000, to: 90000, cause: "배송지" }),
  RA.regionRefillOf({ mode: "detail", cur: 90000, to: 100000, over: { from: 80000, to: 90000, cause: "배송지" }, cause: "상품" }),
  RA.regionRefillOf({ mode: "detail", cur: 90000, to: 80000, over: { from: 80000, to: 90000, cause: "배송지" }, cause: "배송지" })],
  [{ amount: 90000, over: { from: 80000, to: 90000, cause: "배송지" } }, { amount: 100000, over: { from: 80000, to: 100000, cause: "상품" } }, { amount: 80000, over: null }]);
eq("⑮ 상세 '단가 기준' 줄이 서는가", [RA.detailBasisShown({}), RA.detailBasisShown({ alert: al(A_BUSAN, P3) }), RA.detailBasisShown({ sur: SURX }), RA.detailBasisShown({ sur: SUR0, over: { from: 1, to: 2 } }),
  RA.detailBasisShown({ lock: { reason: "잠김", fee: 10000 } }), RA.detailBasisShown({ sur: SUR0, lock: { reason: "잠김", fee: 0 } }), RA.detailBasisShown({ sur: SUR0, lock: null })],
  [false, true, true, true, true, true, false]);
// 상세 · '더하지 않음' 거래처의 배송지 변경 — 켜기 전에 접수된 금액(단가 + 바꾸기 전 주소의 규칙 배송비)일 때만 단가로 다시 채운다
const SURXW = { fee: 0, region: "", ruleFee: 10000, ruleRegion: "완도군", excluded: true };
// (surchargeOf 의 excluded 는 규칙 배송비가 있는 주소에서만 true — 규칙 밖 주소는 SUR0 꼴이다)
eq("⑮ 다시 채움 — 상세 · 더하지 않음 거래처의 배송지 변경", [
  RA.addressRefillAllowed({ prevSur: SURX, nextSur: SUR0, amount: 65000, unit: 45000 }),    // 켜기 전 접수(45,000 + 서귀포 20,000) → 규칙 밖 → 단가로
  RA.addressRefillAllowed({ prevSur: SURX, nextSur: SURXW, amount: 65000, unit: 45000 }),   // 켜기 전 접수 → 다른 배송비 지역 → 단가로
  RA.addressRefillAllowed({ prevSur: SUR0, nextSur: SURXW, amount: 80000, unit: 50000 }),   // 거래 조건으로 정한 금액(규칙 밖 → 완도) → 그대로
  RA.addressRefillAllowed({ prevSur: SURXW, nextSur: SUR0, amount: 80000, unit: 50000 }),   // 거래 조건으로 정한 금액(완도 → 규칙 밖) → 그대로
  RA.addressRefillAllowed({ prevSur: SURX, nextSur: SURXW, amount: 45000, unit: 45000 }),   // 단가 그대로 → 그대로(채워도 같다)
  RA.addressRefillAllowed({ prevSur: SUR0, nextSur: SURW, amount: 80000, unit: 50000 }),    // 더하는 거래처는 늘 다시 채운다
  RA.addressRefillAllowed({})], [true, true, false, false, false, true, true]);

// B2C 자동 금액 = 정가 + 추가 배송비(store.autoAmount(null, …) — 시드 규칙으로)
ENG.setRegionRuleSource(() => SR);
eq("⑮ B2C 자동 금액 — 서귀포 70,000 · 신안 50,000(배송 불가는 추가 배송비를 보지 않는다) · 서울 50,000",
  [store.autoAmount(null, P3, A_SGP), store.autoAmount(null, P3, A_SINAN), store.autoAmount(null, P3, "서울특별시 예시구 예시로 12")], [70000, 50000, 50000]);
ENG.setRegionRuleSource(() => store.regionRules());
eq("⑮ 엔진은 그대로 — 알림 모듈이 판정 결과를 바꾸지 않는다", OLD5(ENG.evaluateRules(SR, A_WANDO)), { blocked: false, notice: "완도 지역은 쌀화환만 반입할 수 있습니다.", fee: 10000, region: "완도군", allowOnly: ["쌀화환"] });

/* ── 결과 ───────────────────────────────────────────────── */
console.log(`test-region-rules: ${pass} 통과 · ${fail} 실패`);
if (fail) { bad.slice(0, 40).forEach((b) => console.log("  ✗ " + b)); process.exit(1); }
