/* ============================================================
   b2c-channel-seed.js — B2C 주문경로 목록의 처음 값(import 0).
   명세 5.6a '처음 값은 지금 여섯'(2026-12-02 운영자 답 U3 ② — 실제 주문경로는 운영자가 'B2C 유입설정' 화면에서 더한다).
   이름 · 설명은 예전 `B2C_CHANNELS` · `B2C_CHANNEL_META` 글 그대로다. 모두 사용 · 이어진 매출 채널 없음.

   왜 따로 두는가: store 는 b2c-mock 을 import 할 수 없다(b2c-mock → store 방향). store(저장 칸의 시드)와
   b2c-mock(시드 주문의 처리 이력 첫 줄 '주문 접수 · {이름}')이 같은 값을 읽으려고 import 0 인 이 파일 하나에 둔다.
   ⚠️ 시안의 '예시몰A' · '부고장 연결(예시)' 는 시안의 상태 그림일 뿐 시드에 넣지 않는다.
   ============================================================ */
/** 글자 수 한도(명세 5.6a · 6.4) — 이름 1~20자 · 설명 0~30자. store(저장본 읽기)와 data/b2c-channels.js(검사)가 같은 값을 쓴다. */
export const B2C_CHANNEL_NAME_MAX = 20;
export const B2C_CHANNEL_DESC_MAX = 30;
/** 글자 수 — 띄어쓰기를 넣어 글자 하나를 1 로 센다(코드 포인트 · 이모지 하나도 1 · 시안 카운터 'n/20'). */
export const charLen = (s) => [...String(s ?? "")].length;

export const B2C_CHANNEL_SEED = Object.freeze([
  { id: "ch1", name: "네이버 스토어", description: "스마트스토어 주문 유입", enabled: true, salesChannel: null },
  { id: "ch2", name: "카카오톡 채널", description: "상담 후 수동 접수", enabled: true, salesChannel: null },
  { id: "ch3", name: "전화 주문", description: "유선 상담 · 계좌 입금", enabled: true, salesChannel: null },
  { id: "ch4", name: "자사몰", description: "직접 결제 · PG 정산", enabled: true, salesChannel: null },
  { id: "ch5", name: "인스타그램 DM", description: "DM 상담 · 송금 확인", enabled: true, salesChannel: null },
  { id: "ch6", name: "거래처 직접", description: "거래처가 직접 접수", enabled: true, salesChannel: null },
].map((c) => Object.freeze(c)));

/** 새 배열(줄마다 새 객체) — 저장 칸이 시드를 직접 고치지 않게. */
export const seedB2cChannels = () => B2C_CHANNEL_SEED.map((c) => ({ ...c }));
/** 시드 주문경로의 처음 이름(없으면 "") — 시드 주문의 처리 이력 첫 줄이 '접수 때의 이름' 으로 쓴다. */
export const seedB2cChannelName = (id) => (B2C_CHANNEL_SEED.find((c) => c.id === id) || {}).name || "";
