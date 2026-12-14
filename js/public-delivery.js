/* ============================================================
   public-delivery.js — 공개 배송완료 리포트(`delivery/?t=토큰`) · 시안 L-01(2026-12-03 이식) · 명세 6.4
   로그인 없이 연다. 배송완료 알림(T2)의 '배송 사진 보기' 버튼이 싣는 주소다. 토큰 자체가 열람 권한이다(capability URL).

   ES 모듈이다(2026-12-03 — 예전엔 비모듈 IIFE 라 앱 ui.js 의 라이트박스 · 눌린 키 반복 규칙을 복제해 갖고 있었다. 그 복제는 걷고
   공용 `openLightbox` 를 쓴다 · 고객센터 번호는 data/contact.js 단일 소스). 공개 명세서(invoice/ · public-invoice.js)와 같은 꼴 —
   store.hydrate() 뒤 데이터 대역(data/delivery-links.js `loadDelivery`)을 부르고 그 결과로 그린다.

   상태 다섯(시안 L01-*): 불러오는 중(0.3초가 넘을 때만 뼈대 · 반짝임 없음) · 정상 · 사진만 못 불러옴('사진 다시 불러오기') ·
   링크를 열 수 없음(404 — 토큰 없음 · 틀림 · 만료 · 삭제 · 배송 전 모두 한 화면) · 일시적 오류('다시 시도').
   예전의 쿼리스트링 7개(order · date · place · …)와 샘플 값 채우기는 걷었다 — 토큰이 없거나 틀리면 반드시 404 화면이다.

   이 화면에는 **상품명과 연락처를 보이지 않는다**(약관 제23조 ③ · 처리방침 제15조 ② · 명세 6.4) — 시안의 '상품' 줄과
   제목 속 상품명은 옮기지 않았다(제목은 '경조상품의'). 화면 이름은 약관 · 처리방침이 부르는 '배송완료 리포트' 다(시안 '배송 완료 안내').
   ============================================================ */
import { html, setHTML, on, qs } from "./dom.js";
import { icon, buildSprite } from "./icons.js";
import { openLightbox } from "./ui.js";
import { CS_PHONE, CS_TEL, CS_HOURS } from "./data/contact.js";
import { store } from "./store.js";
import { loadDelivery, DELIVERY_LINK_DAYS } from "./data/delivery-links.js";
import { fmtKoShortTimeY } from "./data/settlement-rules.js";

const root = document.getElementById("app");
const token = (new URLSearchParams(location.search).get("t") || "").trim();
const SKELETON_AFTER = 300; // 0.3초 안에 오면 뼈대를 그리지 않는다(깜박임 방지 · 사이트 정보 칸 K-1 과 같은 약속)

buildSprite(); // 전화 · 닫기 아이콘(<use href="#i-…">)
store.hydrate(); // 주문은 그 브라우저의 저장소에 있다(데모 — 실서비스는 서버가 토큰으로 조회)

const pad = (n) => String(n).padStart(2, "0");
/** 만료 시각 — 늘 연도를 붙인다(60일이라 해를 넘길 수 있고, 같은 화면에 'YYYY-MM-DD' 꼴을 섞지 않는다). */
const fmtLong = (d) => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dateOf = (s) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? null : d; };

const header = () => html`
  <header class="dc-head">
    <span class="dc-head__brand">올해의경조사</span>
    <span class="dc-head__name">배송완료 리포트</span>
  </header>
`;
const callBlock = () => html`
  <a class="dc-call" href="${CS_TEL}">${icon("phone", { size: 18 })}<span>고객센터 ${CS_PHONE} 전화 걸기</span></a>
  <p class="dc-hours">운영 시간 ${CS_HOURS}</p>
`;

/* ── 화면들 ─────────────────────────────────────────────── */
function loadingView() {
  return html`
    ${header()}
    <main class="dc-main" role="status" aria-label="배송 내용을 불러오는 중입니다">
      <p class="dc-loading">배송 내용을 불러오는 중입니다.</p>
      <div class="dc-skel dc-skel--title" aria-hidden="true"></div>
      <div class="dc-skel dc-skel--photo" aria-hidden="true"></div>
      <div class="dc-skel dc-skel--line" aria-hidden="true"></div>
      <div class="dc-skel dc-skel--line dc-skel--w80" aria-hidden="true"></div>
      <div class="dc-skel dc-skel--line dc-skel--w90" aria-hidden="true"></div>
    </main>
  `;
}

function notFoundView() {
  return html`
    ${header()}
    <main class="dc-main dc-main--center">
      <h1 class="dc-title" tabindex="-1">링크를 열 수 없습니다</h1>
      <p class="dc-msg">링크를 열 수 있는 기간(발급 후 ${DELIVERY_LINK_DAYS}일)이 경과했거나 주소가 올바르지 않습니다. 배송 사진을 다시 보시려면 고객센터로 문의해 주세요.</p>
      ${callBlock()}
    </main>
  `;
}

function errorView() {
  return html`
    ${header()}
    <main class="dc-main dc-main--center">
      <h1 class="dc-title" tabindex="-1">잠시 불러오지 못했습니다</h1>
      <p class="dc-msg">통신이 불안정하거나 접속이 집중되어 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
      <button type="button" class="dc-line-btn dc-line-btn--wide" data-act="retry">다시 시도</button>
      ${callBlock()}
    </main>
  `;
}

/** 사진 칸 안쪽 — 사진 버튼(불러오기 전에는 그림을 숨겨 깨진 그림이 보이지 않는다) 또는 '못 불러옴' 상자. */
const photoButton = (url) => html`
  <button type="button" class="dc-photo__btn" data-act="zoom" aria-label="현장 사진 크게 보기">
    <img class="dc-photo__img" src="${url}" alt="배송 현장 사진" />
  </button>
`;
const photoFailBox = () => html`
  <div class="dc-photo__fail">
    <p class="dc-photo__fail-t">사진을 불러오지 못했습니다</p>
    <p class="dc-photo__fail-s">배송 내용은 아래에서 확인할 수 있습니다.</p>
    <button type="button" class="dc-line-btn" data-act="reload-photo">사진 다시 불러오기</button>
  </div>
`;

function okView(d) {
  const now = new Date();
  const done = dateOf(d.deliveredAt);
  const until = dateOf(d.expiresAt);
  const sender = String(d.ribbonSender || "").trim();
  const rows = [
    ["받는 분", d.recipientName],
    ["배송지", d.address],
    ["완료 시각", done ? fmtKoShortTimeY(done, now) : ""],
    ["인수자", d.receiver],
    ["보내는 분", sender],
    ["주문번호", d.orderNo],
  ];
  return html`
    ${header()}
    <main class="dc-main">
      <h1 class="dc-title" tabindex="-1">${sender ? `${sender} 명의의 경조상품 배송이 완료되었습니다.` : "배송이 완료되었습니다."}</h1>
      <div class="dc-photo" data-slot="photo"></div>
      <p class="sr-only" role="status" data-slot="photo-live"></p>
      <dl class="dc-info" aria-label="배송 내용">
        ${rows.map(([k, v]) => html`<div class="dc-info__row"><dt>${k}</dt><dd>${String(v || "").trim() || "-"}</dd></div>`)}
      </dl>
      ${until
        ? html`<p class="dc-note">이 링크는 ${fmtLong(until)}까지 열람할 수 있습니다(발급 후 ${DELIVERY_LINK_DAYS}일). 사진을 보관하려면 사진을 길게 눌러 저장해 주세요.</p>`
        : ""}
      <section class="dc-help" aria-label="고객센터">
        <p class="dc-help__t">궁금한 점은 고객센터로 문의해 주세요. 주문번호를 함께 전달해 주시면 신속하게 확인해 드립니다.</p>
        ${callBlock()}
      </section>
    </main>
  `;
}

/* ── 그리기 · 불러오기 ─────────────────────────────────── */
let data = null; // 정상 화면의 지금 값(사진 다시 불러오기 · 크게 보기)
let photoUrl = "";

function focusTitle() {
  const h = qs(root, ".dc-title");
  if (h) h.focus({ preventScroll: false });
}

/** 사진 칸만 갈아 끼운다(이름-값 줄 · 아래 버튼의 초점 · 스크롤을 지킨다). `refocus` — 그 버튼으로 바뀐 경우에만 초점을 옮긴다. */
function putPhoto(url, { refocus = false } = {}) {
  const slot = qs(root, "[data-slot='photo']");
  const live = qs(root, "[data-slot='photo-live']");
  if (!slot) return;
  photoUrl = url || "";
  const fail = () => {
    setHTML(slot, photoFailBox());
    if (live && live.textContent !== "사진을 불러오지 못했습니다.") live.textContent = "사진을 불러오지 못했습니다.";
    if (refocus) { const b = qs(slot, "[data-act='reload-photo']"); if (b) b.focus(); }
  };
  if (!photoUrl) { fail(); return; }
  setHTML(slot, photoButton(photoUrl));
  const img = qs(slot, "img");
  const shown = () => {
    img.classList.add("is-on");
    if (live && live.textContent) live.textContent = "";
    if (refocus) { const b = qs(slot, "[data-act='zoom']"); if (b && !b.contains(document.activeElement)) b.focus(); }
  };
  img.addEventListener("load", shown, { once: true });
  img.addEventListener("error", fail, { once: true });
  if (img.complete && img.naturalWidth) shown();
}

function show(view) { setHTML(root, view); }

/** 같은 토큰으로 부른다. 0.3초가 넘으면 뼈대. `refocus` — '다시 시도' 로 화면이 바뀔 때만 새 화면 제목으로 초점. */
async function load({ refocus = false } = {}) {
  if (!token) { show(notFoundView()); if (refocus) focusTitle(); return; } // 토큰이 없으면 요청하지 않는다
  const skel = setTimeout(() => show(loadingView()), SKELETON_AFTER);
  let res = null;
  try { res = await loadDelivery(token); } catch { res = null; }
  clearTimeout(skel);
  if (!res) { data = null; show(errorView()); }
  else if (res.status === 200 && res.data) { data = res.data; show(okView(data)); putPhoto(data.photoUrl); }
  else { data = null; show(notFoundView()); }
  if (refocus) focusTitle();
}

/** '사진 다시 불러오기' — 서명 주소는 10분이면 만료되므로(명세 9.5) API 를 다시 불러 새 photoUrl 로 그린다. */
async function reloadPhoto(btn) {
  btn.disabled = true;
  let res = null;
  try { res = await loadDelivery(token); } catch { res = null; }
  if (!res) { btn.disabled = false; btn.focus(); return; } // 통신 실패면 상자 그대로
  if (res.status !== 200 || !res.data) { data = null; show(notFoundView()); focusTitle(); return; }
  data = res.data;
  putPhoto(data.photoUrl, { refocus: true });
}

/* ── 이벤트(위임 — 다시 그려도 산다) ───────────────────── */
on(root, "click", "[data-act='zoom']", () => {
  if (!photoUrl) return;
  /* 큰 사진 주소가 깨지면 열자마자 닫는다(closeOnError — 그때 눌린 Enter · Space 반복도 넘겨 버린다). */
  openLightbox({ src: photoUrl, alt: "배송 현장 사진", closeOnError: true });
});
on(root, "click", "[data-act='retry']", (e, btn) => {
  btn.disabled = true;
  load({ refocus: true });
});
on(root, "click", "[data-act='reload-photo']", (e, btn) => { reloadPhoto(btn); });
/* 누르면 그 버튼이 사라지는 두 버튼 — 꾹 누른 Enter 의 반복을 버린다(앱 공통 · e.repeat). */
on(root, "keydown", "[data-act='retry'], [data-act='reload-photo']", (e) => {
  if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
});

load();
