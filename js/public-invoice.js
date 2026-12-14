/* ============================================================
   public-invoice.js — 공개 거래명세서 페이지 (/invoice/?link=토큰).
   로그인 불필요. 링크 토큰 자체가 비밀값(capability URL)이므로, 유효한 토큰이면
   바로 invoice-doc 노출 + PDF 다운로드. 거래처×귀속년월별로 토큰이 분리됨.

   ⚠️ 별도 본인확인 단계가 없다 — 링크를 가진 사람이 곧 열람 권한자다.
   기존의 사업자번호 입력 게이트는 사업자번호가 비밀이 아니라 실질 방어력이 없었고,
   같은 법인의 다른 부서 링크를 입수하면 그대로 통과해 부서 간 격리도 못 했다.
   실서비스 전환 시에는 서버측 토큰 만료·접근로그가 이 자리를 대신해야 한다.

   ── 열 때의 지금 값 (2026-10-16 DATA.md 3.2 · 명세 3.5) ──
   토큰 레코드에 귀속월(`ym`)이 있으면 문서를 **열 때** util/invoice-data `invoiceDocData` 로 만든다(store.hydrate 뒤 —
   주문을 고친 금액 · 동의 뒤 '계산서 발행' 칸 · 동의 전 표기와 출력 시각이 지금 값이다). PDF 는 누르는 순간 다시 만든다.
   거래처가 지워졌으면 '유효하지 않은 링크'. `ym` 이 없는 옛 레코드·시드 토큰은 저장된 본문(`doc`)으로 연다.
   ============================================================ */
import { html, raw, setHTML, on, qs } from "./dom.js";
import { icon } from "./icons.js";
import { invoiceDoc, printInvoiceDoc } from "./invoice-doc.js";
import { resolveLink } from "./data/invoice-links.js";
import { store } from "./store.js";
import { invoiceDocData } from "./util/invoice-data.js";

// 흰색 PDF 아이콘(SVG Repo, CC0). 문서 본체+접힌 모서리+'PDF' 글자를 단일 path로
// 합치고 fill-rule:evenodd 로 글자를 도려내(knockout) — currentColor(흰색) 문서에
// 주황 버튼 배경이 글자 자리로 비쳐 가독성 유지.
const PDF_ICON = `<svg class="pubinv__dl-ico" viewBox="0 0 309.267 309.267" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false" style="flex-shrink:0"><path fill-rule="evenodd" clip-rule="evenodd" d="M38.658,0h164.23l87.049,86.711v203.227c0,10.679-8.659,19.329-19.329,19.329H38.658c-10.67,0-19.329-8.65-19.329-19.329V19.329C19.329,8.65,27.989,0,38.658,0z M289.658,86.981h-67.372c-10.67,0-19.329-8.659-19.329-19.329V0.193L289.658,86.981z M217.434,146.544c3.238,0,4.823-2.822,4.823-5.557c0-2.832-1.653-5.567-4.823-5.567h-18.44c-3.605,0-5.615,2.986-5.615,6.282v45.317c0,4.04,2.3,6.282,5.412,6.282c3.093,0,5.403-2.242,5.403-6.282v-12.438h11.153c3.46,0,5.19-2.832,5.19-5.644c0-2.754-1.73-5.49-5.19-5.49h-11.153v-16.903C204.194,146.544,217.434,146.544,217.434,146.544z M155.107,135.42h-13.492c-3.663,0-6.263,2.513-6.263,6.243v45.395c0,4.629,3.74,6.079,6.417,6.079h14.159c16.758,0,27.824-11.027,27.824-28.047C183.743,147.095,173.325,135.42,155.107,135.42z M155.755,181.946h-8.225v-35.334h7.413c11.221,0,16.101,7.529,16.101,17.918C171.044,174.253,166.25,181.946,155.755,181.946z M106.33,135.42H92.964c-3.779,0-5.886,2.493-5.886,6.282v45.317c0,4.04,2.416,6.282,5.663,6.282s5.663-2.242,5.663-6.282v-13.231h8.379c10.341,0,18.875-7.326,18.875-19.107C125.659,143.152,117.425,135.42,106.33,135.42z M106.108,163.158h-7.703v-17.097h7.703c4.755,0,7.78,3.711,7.78,8.553C113.878,159.447,110.863,163.158,106.108,163.158z"/></svg>`;

const ASSET_BASE = "../assets/"; // 공개 페이지는 /invoice/ 하위 → 루트 assets는 ../
const root = document.getElementById("app");
const token = new URLSearchParams(location.search).get("link");
const record = resolveLink(token);
store.hydrate(); // 주문·동의 기록·거래처는 그 브라우저의 저장소에 있다(데모 — 실서비스는 서버가 토큰으로 조회)
/** 지금 시각의 문서 데이터. 귀속월이 있는 토큰은 열 때(누를 때) 만들고, 옛 토큰은 저장된 본문. 열 수 없으면 null. */
function docOf(now = new Date()) {
  if (!record) return null;
  if (record.ym) {
    const client = store.get().clients.find((c) => c.id === record.clientId);
    if (!client) return null;
    try { return invoiceDocData(client, record.ym, now); } catch { return null; }
  }
  return record.doc || null;
}

const headerBar = (withDownload = false) => html`
  <header class="pubinv__header">
    <img class="pubinv__logo" src="../assets/Black_Logo_Simbol.png" alt="올해의경조사" />
    <span class="pubinv__brand">올해의경조사 · 거래명세서</span>
    ${withDownload
      ? html`<button class="pubinv__dl" data-action="download">${raw(PDF_ICON)} PDF 다운로드</button>`
      : ""}
  </header>
`;

function renderInvalid() {
  setHTML(
    root,
    html`
      <div class="pubinv">
        ${headerBar()}
        <div class="pubinv__card pubinv__card--error">
          <div class="pubinv__icon pubinv__icon--error">${icon("alert-circle", { size: 30 })}</div>
          <h1 class="pubinv__title">유효하지 않은 링크입니다</h1>
          <p class="pubinv__sub">명세서 링크가 만료되었거나 올바르지 않습니다.<br />발급처에서 수신한 링크를 다시 확인해 주세요.</p>
        </div>
      </div>
    `
  );
}

function renderDoc(d) {
  setHTML(
    root,
    html`
      <div class="pubinv pubinv--doc">
        ${headerBar(true)}
        <div class="pubinv__docwrap">${invoiceDoc(d, ASSET_BASE)}</div>
      </div>
    `
  );
  on(root, "click", "[data-action='download']", () => {
    /* 누르는 순간의 값으로 다시 만든다 — 연 뒤에 출력 시각·금액이 달라졌을 수 있다(동의 전 표기의 출력 시각). */
    const cur = docOf(new Date()) || d;
    const holder = document.createElement("div");
    setHTML(holder, invoiceDoc(cur, ASSET_BASE));
    const doc = qs(holder, ".invoice-doc");
    if (doc) printInvoiceDoc(doc, "거래명세서_" + cur.buyer.company + "_" + cur.period.replace(/\s/g, ""));
  });
}

const first = docOf();
if (!first) renderInvalid();
else renderDoc(first);
