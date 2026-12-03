/* ============================================================
   order-autofill.js — 부고장·청첩장 링크 자동입력 (데모)

   ⚠️ **실제 파싱은 없다.** 도메인이 포함돼 있으면 미리 적어 둔 값을 돌려주는
   하드코딩 데모다. 실 API 가 붙으면 `parseOrderUrl` 의 **내부만** 갈아끼운다 —
   호출부(포털 주문 퍼널·관리자 주문서 등록 모달)는 이 계약만 안다.

   kind: "obit"(부고) — 장례식장 주소 · 고인명 · 즉시배송 전제
         "wed" (청첩) — 예식장 주소 · 혼주 · 예식 일시(dayOffset 일 뒤 hour:min)
   ============================================================ */

/** 링크(부고장 · 청첩장) 자동작성을 화면에 보일지 — **이 값 하나**가 정한다.
 *  2026-10-04 운영자 답 N24 ② · 2026-12-03 시안 O-9: 서비스를 열 때는 감추고(텍스트 인식만 남긴다)
 *  AI 연동 때 `parseOrderUrl` 안을 갈아 끼우고 다시 켠다.
 *  false 면 ① 관리자 자동작성 창(`util/order-dialogs.js::openAutofill`)이 세그먼트 없이 텍스트 인식 칸 하나
 *  ② 포털 1단계(`pages/order.js`)에 링크 상자 · '링크 없이 직접 작성하기' 가 없고 경조사를 고르면 곧바로 상품
 *  ③ 포털 2단계 '링크에서 자동입력' 표시가 없다. true 로 바꾸면 예전 화면이 그대로 돌아온다.
 *  ⚠️ 두 화면이 각자 상수를 두지 말 것 — 한쪽만 켜진다. 링크 갈래 코드 · `AUTOFILL_DB` · CSS 는 지우지 않는다. */
export const LINK_AUTOFILL_ON = false;

export const AUTOFILL_DB = {
  obit: {
    "kakao.com":    { addr: "서울특별시 종로구 대학로 101 서울대학교병원 장례식장 3호실", toName: "故 김영수", toPhone: "010-0000-4001" },
    "naeil.com":    { addr: "경기도 성남시 분당구 야탑로 59 분당차병원 장례식장 특2호실",  toName: "故 이정호", toPhone: "010-0000-4002" },
    "mobile.co.kr": { addr: "서울특별시 서초구 반포대로 222 서울성모병원 장례식장 7호실",  toName: "故 박순자", toPhone: "010-0000-4003" },
  },
  wed: {
    "wedding.me":      { addr: "서울특별시 서초구 강남대로 373 홀리데이인 서울 강남 3층 그랜드볼룸", toName: "혼주 최영호", toPhone: "010-0000-4004", dayOffset: 14, hour: "11", min: "00" },
    "weddingbook.com": { addr: "서울특별시 마포구 백범로 235 서울가든호텔 2층 다이아몬드홀",       toName: "혼주 정미경", toPhone: "010-0000-4005", dayOffset: 21, hour: "13", min: "30" },
  },
};

/** 인식 실패 안내에 쓰는 데모 도메인 목록 — 두 화면이 같은 문구를 쓰도록 여기서 만든다. */
export const AUTOFILL_HINT = Object.values(AUTOFILL_DB)
  .flatMap((m) => Object.keys(m))
  .join(" · ");

/**
 * 링크에서 배송 정보를 읽는다.
 * @returns {{kind:"obit"|"wed", addr, toName, toPhone, dayOffset?, hour?, min?}|null}
 *          인식하지 못하면 null — 호출부가 안내 문구를 띄운다.
 */
export function parseOrderUrl(raw) {
  const url = String(raw == null ? "" : raw).trim().toLowerCase();
  if (!url) return null;
  for (const kind of ["obit", "wed"]) {
    const hit = Object.keys(AUTOFILL_DB[kind]).find((d) => url.includes(d));
    if (hit) return { kind, ...AUTOFILL_DB[kind][hit] };
  }
  return null;
}
