/* ============================================================
   order-required.js — 주문의 '비울 수 없는 칸' 판정과 그 이유 글 (시안 O-02 · O-04 · 2026-12-04)

   등록할 때 꼭 입력하게 한 칸은 수정할 때도 비울 수 없다(명세 4.3 '비울 수 없는 칸' · 6.4 `400 ORDER_FIELD_REQUIRED` · M34 · M22 · M32 · M03).
   B2C 등록 창 2단계와 두 주문 상세 창(B2B · B2C)이 **이 판정 하나**를 쓴다 — 등록에서 막은 칸을 상세에서 비울 수 없어야 하고,
   아래쪽 줄 글과 저장 버튼 잠금이 같은 판정에서 나와야 한다(요청서 O-2 · O-4 '지켜야 할 조건').

   - 빈 칸 = 앞뒤 공백을 덜고 글자가 없다(공백뿐인 글도 빈 칸).
   - 배송일시는 날짜와 시각 모두(util/date.js deliverAtState — 날짜만이면 남은 것은 '배송 시각').
   - B2C 주문자 연락처는 배송완료 알림을 받는 유일한 번호라 **꼴이 틀려도** 막는다(util/phone.js phoneOk — B2B 등록 창 요청자 연락처와
     같은 판정 · 명세 4.4 는 '필수' 로만 적혀 있어 서버 검사에 꼴 검사를 더해야 맞는다 — 개발 확인).
   - B2B '주문 요청자' 칸(거래명세서 '발송인' 값)은 넣지 않는다(명세 6.4 필수값 표에 없다 — 표의 요청자 행은 접수 · 취소 안내를 받는
     요청자 기록으로 이 칸과 다른 값이다). B2B 거래처는 상세에서 바꿀 수 없어 판정에 없다.
   - B2B 등록 창은 보내는분 대신 발송 프로필 · 알림 명단을 보므로 자기 판정(admin-orders missing2)을 그대로 쓴다.

   DOM 없음 · import 는 phoneOk · deliverAtState 둘. 시험 tools/test-order-required.mjs.
   ============================================================ */
import { phoneOk } from "../util/phone.js";
import { deliverAtState } from "../util/date.js";

/** 칸 키와 화면 이름(아래쪽 줄이 부르는 이름) — 배열 순서가 이유 글의 순서다(화면의 칸 차례). */
export const REQUIRED_FIELDS = Object.freeze({
  B2B: Object.freeze([
    ["product", "주문상품"], ["deliverAt", "배송일시"], ["address", "배송지"],
    ["recipientName", "받는분"], ["ribbonPhrase", "리본문구"], ["ribbonSender", "보내는분"],
  ]),
  B2C: Object.freeze([
    ["ordererName", "주문자"], ["ordererPhone", "주문자 연락처"], ["product", "주문상품"], ["deliverAt", "배송일시"],
    ["address", "배송지"], ["recipientName", "받는분"], ["ribbonPhrase", "리본문구"], ["ribbonSender", "보내는분"],
  ]),
});
/** 그 종류에서 비울 수 없는 칸의 키 목록. */
export const requiredKeysOf = (kind) => (REQUIRED_FIELDS[kind] || []).map(([k]) => k);

const blank = (v) => !String(v ?? "").trim();

/** 비었거나 받을 수 없는 필수 칸 — `[{ k, label, why }]`(why: "empty" 비어 있음 · "notime" 날짜만 있음 · "phone" 번호 꼴이 틀림).
 *  `kind` = "B2B" | "B2C". 주문이 없으면 빈 배열. */
export function requiredGapsOf(order, kind) {
  if (!order) return [];
  const out = [];
  for (const [k, label] of REQUIRED_FIELDS[kind] || []) {
    const v = order[k];
    if (k === "deliverAt") {
      const st = deliverAtState(v);
      if (st === "date") out.push({ k, label: "배송 시각", why: "notime" });
      else if (st !== "full") out.push({ k, label, why: "empty" });
      continue;
    }
    if (blank(v)) { out.push({ k, label, why: "empty" }); continue; }
    if (k === "ordererPhone" && !phoneOk(v)) out.push({ k, label, why: "phone" });
  }
  return out;
}

/** 번호 꼴 안내(B2B 등록 창 요청자 요약 줄과 같은 글). */
export const PHONE_SHAPE_TEXT = "번호 형식이 맞지 않습니다";
export const PHONE_SHAPE_HELP = "010-0000-0000 처럼 입력해 주세요";
/** B2C 주문자 연락처가 왜 필요한지 — 등록 창의 칸 도움말 · 상세 창 저장 줄이 같은 낱말을 쓴다. */
export const ORDERER_PHONE_WHY = "배송완료 알림을 받는 번호입니다.";

/** 저장 줄 · 아래쪽 줄의 이유 — `{ head, tail }`. head 는 굵게 보일 앞마디('필수 2건: 받는분 · 보내는분'), tail 은 뒤에 붙는 보통 글
 *  (자기 구분 글자를 앞에 달고 온다 · 없으면 ""). 빈 칸이 없으면 둘 다 "".
 *  - 번호 꼴이 틀리면 head 끝에 ' · 번호 형식이 맞지 않습니다', tail '. 010-0000-0000 처럼 입력해 주세요. 배송완료 알림을 받는 번호입니다.'
 *    (완결 문장 둘은 ' · ' 가 아니라 마침표로 잇는다 — 화면 글 규칙 ①)
 *  - 주문자 연락처가 비었으면 tail '. 주문자 연락처는 배송완료 알림을 받는 번호입니다.'(왜 필요한지가 막힌 이유 안에 읽히게 — 요청서 O-4) */
export function requiredLineOf(gaps) {
  if (!gaps || !gaps.length) return { head: "", tail: "" };
  const ph = gaps.find((g) => g.k === "ordererPhone");
  const base = `필수 ${gaps.length}건: ${gaps.map((g) => g.label).join(" · ")}`;
  if (ph && ph.why === "phone") return { head: `${base} · ${PHONE_SHAPE_TEXT}`, tail: `. ${PHONE_SHAPE_HELP}. ${ORDERER_PHONE_WHY}` };
  if (ph) return { head: base, tail: `. 주문자 연락처는 ${ORDERER_PHONE_WHY}` };
  return { head: base, tail: "" };
}
/** 한 줄 글(굵기 없이) — 토스트 · 시험용. */
export const requiredText = (gaps) => { const { head, tail } = requiredLineOf(gaps); return `${head}${tail}`; };

/** 빈 필수 칸의 자리표시(칸 자리에서 알린다 — 시안 O-04). */
export const MISSING_PLACEHOLDER = "비어 있음 · 필수";
/** 칸 옆 짧은 꼬리표 — 수정한 칸 · 번호 꼴이 틀린 칸. */
export const EDITED_TAG = "수정함";
export const PHONE_BAD_TAG = "형식 틀림";

/** B2C 배송완료 알림을 받을 번호가 있는가 — 주문자 연락처가 맞는 번호일 때만(B2C 는 주문자에게만 보낸다 · 명세 5.3 · M58).
 *  없으면 알림을 보낸 것으로 치지 않는다(`notified` false · 이력 '배송완료 알림 · 받을 사람 없음'). */
export const b2cNotifyOk = (order) => !!order && phoneOk(order.ordererPhone);
/** B2C 배송완료 처리 이력 두 줄의 글 — B2B 와 같은 꼴(전환 줄 + 알림 줄 · 사람 이름 없음 — 약관 v0.3 P2). */
export const DELIVERED_LINE = "배송완료로 변경";
export const b2cNotifyLine = (order) => (b2cNotifyOk(order) ? "배송완료 알림 · 주문자" : "배송완료 알림 · 받을 사람 없음");
/** 배송완료 토스트(두 창 공용 — B2B 는 뒤에 정산 안내가 이어진다). 알림을 '보냈다' 고 단정하지 않는다(M58 ⓒ · N16 ⓓ). */
export const deliveredToast = (notified) => (notified
  ? "배송완료로 변경했습니다. 배송완료 알림 발송을 요청했습니다."
  : "배송완료로 변경했습니다. 받을 사람이 없어 배송완료 알림은 발송되지 않습니다.");
