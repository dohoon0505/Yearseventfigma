/* ============================================================
   delivery-links.js — 공개 배송완료 리포트(`delivery/?t=토큰`)의 데이터 대역(DEMO) · 명세 6.4 · 시안 L-01(2026-12-03)

   실서비스에서는 서버가 `GET /api/public/delivery/{token}` 으로 이 모양을 돌려준다(명세 6.4 · 토큰 = DeliveryLink · 만료 60일).
   서버가 붙으면 **`loadDelivery` 안만** 그 호출로 갈아 끼운다 — 페이지(js/public-delivery.js)는 이 계약만 안다
   (공개 명세서 invoice-links.js · 주문 문자 파서와 같은 '안만 갈아끼운다' 약속).

   계약: loadDelivery(token) → Promise<{ status: 200, data } | { status: 404 }> · 통신 실패(서버 전환 뒤 5xx · 끊김)는 throw.
   data 는 명세 6.4 응답의 8칸뿐이다 —
     { orderNo, recipientName, address, ribbonSender, deliveredAt, receiver, photoUrl, expiresAt }
   **상품명 · 전화번호 칸은 만들지 않는다**(약관 제23조 ③ · 처리방침 제15조 ② · 명세 6.4 — 2026-11-05 운영자 답 B7).
   열람 권한은 토큰 하나다(로그인 · 거래처 구분 없음 — capability URL).

   데모 판정: 그 브라우저의 저장소(호출 전에 페이지가 store.hydrate())에서 **배송완료** B2B · B2C 주문만 찾는다.
     · 토큰 = 주문의 종류 · id 에서 만든 고정 10자(`deliveryTokenOf`) — 주문번호 · 이름 글자가 비치지 않는다.
     · deliveredAt = 처리 이력의 **첫** 배송완료(`delivered`) 줄 시각(명세 9.4 변수표 '데모는 이력 delivered 줄의 at') ·
       그 줄이 없으면 배송일시.
     · expiresAt = deliveredAt + 60일. 지금이 그 뒤면 404(명세 DeliveryLink.expires_at).
     · 배송 전 · 취소 · 지운 주문 · 모르는 토큰 · 빈 토큰은 모두 404(원인을 가르지 않는다 — 시안 L01-404).
     · 사진: 주문의 현장사진(관리자 상세가 dataUrl 로 담는다). 시드 배송완료 주문은 사진이 비어 있어(시드가 '배송완료 = 사진 있음'
       불변식을 어긴다) **이 대역 안에서만** delivery/sample.png 를 준다. 페이지가 값을 못 받았을 때 채우는 폴백이 아니다 —
       토큰이 없거나 틀리면 반드시 404 다(요청서 L-1 '샘플로 채우는 동작을 없앤다').
   데모 한계(invoice/ 와 같다): 그 브라우저의 저장소만 본다 · B2C 주문은 새로고침에 시드로 돌아간다.

   시험 · 검증 갈고리 `setDeliverySource(fn)` — fn(token, demo) 가 같은 모양을 돌려주거나(Promise 가능 · 느린 응답) throw 한다(일시적 오류).
   `demo(token)` 은 위 데모 판정이다. null 을 넘기면 되돌린다. ⚠️ 페이지와 **같은 모듈 주소**로 import 해야 같은 인스턴스다
   (`/js/data/delivery-links.js` — `?v=` 를 붙이면 별도 인스턴스).
   ============================================================ */
import { b2bList } from "./b2b-mock.js";
import { b2cList } from "./b2c-mock.js";

/** 링크가 열리는 기간(발급 = 배송완료 시각부터) — 명세 DeliveryLink · 화면 만료 안내 '(발급 후 60일)'. */
export const DELIVERY_LINK_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 데모 사진 — 이 모듈 기준 절대 주소(페이지 위치와 무관하게 같은 파일). */
const DEMO_PHOTO = new URL("../../delivery/sample.png", import.meta.url).href;

/* FNV-1a 32비트 — 씨앗만 다르게 두 번 돌려 10자를 만든다(암호용이 아니다 · 데모 토큰의 겉모양). */
function fnv(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
/** 주문 하나의 데모 토큰(영문 대문자 · 숫자 10자). 같은 주문은 늘 같은 토큰이다. */
export function deliveryTokenOf(order) {
  if (!order || !order.id) return "";
  const kind = String(order.orderNo || "").startsWith("B2C") ? "c" : "b";
  const key = `dl:${kind}:${order.id}`;
  const a = fnv(key, 2166136261).toString(36).toUpperCase().padStart(7, "0").slice(-5);
  const b = fnv(key, 3323198485).toString(36).toUpperCase().padStart(7, "0").slice(-5);
  return a + b;
}

/** "YYYY-MM-DD HH:mm" · "YYYY/MM/DD HH:mm" · "YYYY-MM-DDTHH:mm" → Date(지역 시각) · 모양이 틀리면 null. */
function parseLocal(s) {
  const m = String(s || "").match(/^(\d{4})[-/](\d{2})[-/](\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return Number.isNaN(d.getTime()) ? null : d;
}
/** 배송완료 시각 — 이력의 첫 delivered 줄(B2B 상세 스테퍼는 그 줄을 둘 쓴다 · 첫 줄이 완료 순간). 없으면 배송일시. */
export function deliveredAtOf(order) {
  const h = (order.history || []).find((x) => x && x.type === "delivered");
  return (h && parseLocal(h.at)) || parseLocal(order.deliverAt) || null;
}

/** 이미지 주소 — dataUrl(데모 저장소) · 같은 출처 · http/https 만. 그 밖이면 빈 값(페이지가 '사진을 불러오지 못했습니다'). */
function safePhoto(src) {
  const s = String(src || "");
  if (/^data:image\//i.test(s)) return s;
  try {
    const u = new URL(s, location.href);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
  } catch { /* 주소가 아니다 */ }
  return "";
}

/** 데모 판정(동기) — 토큰 → 명세 6.4 응답 모양. */
function demoResolve(token, now = new Date()) {
  const t = String(token || "").trim();
  if (!t) return { status: 404 };
  const all = [...b2bList(), ...b2cList()];
  const order = all.find((o) => deliveryTokenOf(o) === t);
  if (!order || order.status !== "배송완료") return { status: 404 };
  const done = deliveredAtOf(order);
  if (!done) return { status: 404 };
  const expires = new Date(done.getTime() + DELIVERY_LINK_DAYS * DAY_MS);
  if (now.getTime() > expires.getTime()) return { status: 404 };
  return {
    status: 200,
    data: {
      orderNo: order.orderNo || "",
      recipientName: order.recipientName || "",
      address: order.address || "",
      ribbonSender: order.ribbonSender || "",
      deliveredAt: done.toISOString(),
      receiver: order.receiver || "",
      photoUrl: order.image ? safePhoto(order.image) : DEMO_PHOTO,
      expiresAt: expires.toISOString(),
    },
  };
}

let source = null;
/** 시험 · 검증 갈고리 — 위 머리 주석. */
export function setDeliverySource(fn) { source = typeof fn === "function" ? fn : null; }

/** 공개 페이지가 부르는 단 하나의 입구. */
export async function loadDelivery(token, now = new Date()) {
  if (source) return source(token, (tk, at = now) => demoResolve(tk, at));
  return demoResolve(token, now);
}
