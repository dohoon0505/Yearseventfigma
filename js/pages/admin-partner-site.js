/* ============================================================
   admin-partner-site.js — 제휴기업 화면(#/admin/partner/{id})의 **기업별 구역 '전용 주문 사이트 관리'**(시안 X-6 · 명세 4.10 · 5.12 · 6.12).
   사이트가 있는 제휴기업(지금은 제휴기업 첫 줄 하나 — partner-seed `site: true`)에서만 admin-partner.js 가 이 모듈을 꽂는다.
   읽기 · 검사 · 저장은 data/partner-sites.js 만 부른다(store 를 직접 부르지 않는다). 작은 창은 util/partner-site-dialogs.js.

   mountPartnerSite(el, { pid, nav, toast }) → { destroy(), syncAccounts(), focusGroup(sectionKey, { clientId }), isDirty() } | null
     el     기업별 구역 칸(admin-partner 가 '기업별 구역' 나눔 줄 아래에 둔 빈 div) — 이 모듈은 이 칸 안만 그리고, 이벤트도 이 칸에만 위임한다.
     nav    페이지 ctx 의 nav · toast 화면의 makeToast(공통 구역과 같은 것)
     ⚠️ 모듈 전역 상태를 두지 않는다(같은 모듈이 p1 ↔ p2 를 오간다 — 모든 상태는 이 호출 안).
     ⚠️ 버튼은 data-action 을 쓰지 않는다 — 공통 구역 위임(admin-partner root 의 `button[data-action]`)이 함께 잡는다.
        뼈대 버튼은 `data-sf`(site frame), 구역 모듈의 버튼은 `data-sa`(site action — 구역이 자기 칸에 위임).

   저장 방식(앞선 화면들과 다르다 · 브리프 2.3): 화면 한 벌 **작업본**(draft — siteDraftOf 의 깊은 사본)에 모든 수정이 쓰이고
   머리 줄 '저장' 한 번(partnerSiteSave)으로 사이트 전체를 쓴다(= 곧 공개). 작은 창은 작업본만 고친다.
   머리 줄 상태 넷(저장됨 · 공개 중 / 저장됨 · 닫힘 / 변경 있음 / 저장 실패 — siteBarState) · 필수 칩 · 목차 빨간 점 · 막힘 띠가 같은 siteCheck 를 본다.
   만들지 않은 상태(브리프 0절 7): 보기만 가능 · 저장 중 · 다른 관리자가 먼저 저장(시안 X06-copied 장은 그리지 않았다 — 데모 시드는 주소가 없어
   주소 글자 · '주소 복사' · '사이트 열기' 를 줄째 뺀다. 주소가 있는 자료에서는 서고, 복사하면 줄 안 role=status 가 '주소를 복사했습니다.'
   라고 말한다 — 브리프 2.3).

   ── 구역 약속(구역 모듈 — util/partner-site-sections.js(① ② ⑦) · util/partner-site-display.js(③ ④ ⑤ ⑥)) ──
   구역 하나 = {
     key,                     SITE_SECTIONS 의 key(basic · people · display · banner · faq · ribbon · status) — 제목 글은 SITE_SECTIONS.label
     previewTab,              그 구역을 열 때 미리보기가 고를 탭(home · list · who · closed — partner-site-preview PREVIEW_TABS)
     head(ctx) → { caption, action },  구역 머리 오른쪽 — caption(회색 글 · 문자열) · action(보조 버튼 Html — `data-sa` · 없으면 "")
     render(ctx) → Html,      구역 몸(머리 아래 전부). 사람이 입력한 글은 html`` 보간으로만(이스케이프)
     bind(ctx, secEl) → off,  그린 뒤 한 번(다시 그릴 때마다 off → render → bind). secEl = 머리 + 몸을 담은 칸 — 위임은 여기에
     sync(ctx, secEl),        (선택) **값만 바뀐 뒤** 제자리 고치기 — 칸 오류 줄 · 글자 · 칩. 입력 중에는 다시 그리지 않는다
     focus(ctx, secEl, target) → bool,  (선택) '채우러 가기'(target = SITE_REQUIRED.field) · 끊을 수 없는 계정({ clientId }) 의 초점 —
                              false 면 뼈대가 구역 제목에 초점을 둔다
   }
   ctx(뼈대가 주는 것 — 이 호출 안에서 늘 같은 객체):
     pid · name(제휴기업 이름 — 작은 창 에어브로) · panel(작은 창 패널 클래스 SITE_PANEL)
     draft()  작업본(그 자리에서 고치는 유일한 값 — data/partner-sites.js 작업본 도우미 siteAdd · siteUpdate · siteRemove · siteMove ·
              siteSetVisible · siteSetHome · siteSetDefaultPhrase · siteSetField · siteSetStatus · siteSetCompanyAccount · siteImagePut 로만 고친다)
     saved()  저장본 · view() partnerSiteView 결과(주소 · 마지막 수정)
     check()  마지막 siteCheck(pid, draft) 결과 · states() 마지막 siteCompanyStates(pid, draft) · accounts() siteAccountChoices(pid)(활성만)
     attempted()  저장을 눌러 막힌 뒤인가(공개 필수의 빈 칸 오류 줄을 이때부터 보인다 · 저장 · 되돌리기에서 풀린다)
     local(key)   구역마다 이 화면이 사는 동안 남는 작은 객체(건드린 칸 표시 등) — 저장 성공 · 되돌리기에서 비운다
     changed()    **값만 바뀜** — siteCheck 를 다시 재고 머리 줄 · 필수 칩 · 목차 점 · 막힘 띠 · 지금 구역 sync · 미리보기(한 프레임으로 묶음)만 고친다
     rerender({ focus })  **구조가 바뀜**(줄 추가 · 삭제 · 순서 밖 큰 변경) — 지금 구역만 다시 그리고 changed() 를 부른다.
                  focus: () => 요소 | null — 다시 그린 뒤 **초점을 잃었을 때만** 그 요소로(순번은 다시 그리기 전에 재 둘 것)
     go(key, target)  다른 구역으로(목차와 같은 길 · 초점은 그 구역 focus(target) 또는 제목)
     current()    지금 구역 key · setPreviewTab(key) · previewTab()
     toast(text, tone) · say(text)(화면낭독기만 · 숨긴 role=status 한 마디) · focusLost()
     pickImage(slot) → Promise<{ ok: true, id, image } | { ok: false, kind: "cancel" | "type" | "size" | "fail", text }>
                  그림 올리기 도우미 — 파일 고르기 → 형식 · 용량 검사(siteImageCheck — 올리기 전에 막는다) → util/image.js 로 줄이기
                  (SITE_IMAGE_SIDE · SITE_IMAGE_QUALITY) → siteImagePut(작업본 · 그 칸 교체). slot = "share" · "banner:{분류 id}" · "photo:{분류 id}".
                  성공해도 changed() 는 부르지 않는다 — 부른 구역이 자기 칸을 고친 뒤 부른다. 파일 고르기 창을 그냥 닫으면 kind "cancel"(오류 아님).
     putImageFile(slot, file) → 같은 Promise(파일을 이미 가진 경우 — 끌어 놓기 · 시험)
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { icon } from "../icons.js";
import { setFocusClient } from "../session.js";
import { attachmentOf } from "../util/image.js";
import { setLeaveGuard, leaveOrAsk } from "../util/leave-guard.js";
import {
  SITE_SECTIONS, SITE_IMAGE_SIDE, SITE_IMAGE_QUALITY, STORAGE_FULL,
  partnerSiteView, siteDraftOf, siteRevertDraft, siteSame, siteCheck, siteCompanyStates, siteAccountChoices,
  siteFirstSection, siteBarState, siteStatusWord, siteRequiredChip, siteSaveBlockText, siteSaveErrorText,
  siteOrderAccounts, accountWord, siteImageCheck, siteImageErrorText, siteImagePut, siteImageOf, partnerSiteSave,
} from "../data/partner-sites.js";
import { openRevertConfirm, openLeaveConfirm, SITE_PANEL } from "../util/partner-site-dialogs.js";
import { SECTION_BASIC, SECTION_PEOPLE, SECTION_STATUS } from "../util/partner-site-sections.js";
import { SECTION_DISPLAY, SECTION_BANNER, SECTION_FAQ, SECTION_RIBBON } from "../util/partner-site-display.js";
import { mountPreview, openPreviewDialog } from "../util/partner-site-preview.js";

const SECTIONS = {
  basic: SECTION_BASIC, people: SECTION_PEOPLE, display: SECTION_DISPLAY, banner: SECTION_BANNER,
  faq: SECTION_FAQ, ribbon: SECTION_RIBBON, status: SECTION_STATUS,
};
/** 머리 줄 상태 아이콘(시안 bar-* — 세모 느낌표는 icons.js alert-triangle) */
const BAR_ICON = { savedOpen: "check", savedClosed: "info", dirty: "alert-triangle", failed: "alert-triangle" };
const ROADS_TEXT = "이 사이트의 신청은 신청인이 고른 회사에 이어진 거래처 계정의 주문으로 접수되고, 그 계정의 달마다 정산에 포함됩니다.";

export function mountPartnerSite(el, { pid, nav, toast } = {}) {
  if (!el) return null;
  let view = partnerSiteView(pid);
  if (!view) return null;
  let alive = true;
  let saved = view.site;
  let draft = siteDraftOf(pid);
  let failed = false;     // 바로 앞 저장이 STORAGE_FULL 이고 그 뒤로 작업본을 고치지 않았다
  let attempted = false;  // 저장을 눌렀는데 막혔다(띠 · 칸 오류 줄)
  let chk = siteCheck(pid, draft);
  let states = siteCompanyStates(pid, draft);
  let cur = siteFirstSection(pid, draft);
  let secOff = null;
  let locals = {};
  let pvTab = (SECTIONS[cur] || {}).previewTab || "home";
  let pvRaf = 0;
  const go = (hash) => { if (nav) nav(hash); else location.hash = hash; };
  const uid = `pst-${pid}`;

  /* ── 뼈대 그리기(한 번) ── 머리 줄 · 목차 · 가는 길 · 구역 칸 · 미리보기 칸 · 막힘 띠 · 숨긴 status */
  const barHtml = () => html`
    <h2 class="pst-bar__t" id="${uid}-t">전용 주문 사이트 관리</h2>
    <span class="pill pill--gray pst-chip" data-sf-slot="status"></span>
    <span class="pill pill--danger pst-chip" data-sf-slot="req" hidden></span>
    ${view.address ? html`
      <span class="pst-bar__addr">${view.address}</span>
      <button type="button" class="pst-txtbtn" data-sf="copy">주소 복사</button>
      <a class="pst-txtbtn" href="${/^https?:\/\//.test(view.address) ? view.address : `https://${view.address}`}" target="_blank" rel="noopener noreferrer" aria-label="사이트 열기 (새 창)">사이트 열기</a>
      <span class="pst-bar__copied" role="status" data-sf-slot="copied"></span>` : ""}
    <span class="pst-bar__fill"></span>
    <span class="pst-bar__state" aria-live="polite" data-sf-slot="state"></span>
    <span class="pst-bar__acts">
      <span class="pst-bar__edit" data-sf-slot="edit" hidden></span>
      <button type="button" class="btn btn-ghost pst-bar__btn" data-sf="revert" aria-disabled="true">마지막으로 저장한 값으로 되돌리기</button>
      <button type="button" class="btn btn-primary pst-bar__btn" data-sf="save" aria-disabled="true">저장</button>
    </span>`;
  const tocHtml = () => html`<ul class="pst-toc__list">${SITE_SECTIONS.map((s) => html`
    <li><button type="button" class="pst-toc__a" data-sf="toc" data-key="${s.key}" aria-current="${s.key === cur ? "true" : "false"}">
      <span class="pst-toc__n" aria-hidden="true">${s.num}</span><span class="pst-toc__l">${s.label}</span>
      <span class="pst-dot" role="img" aria-label="필수 항목 남음" data-dot="${s.key}" hidden></span>
    </button></li>`)}</ul>`;
  function roadsHtml() {
    const accs = siteOrderAccounts(pid);
    const orderBtn = (a, label) => html`<button type="button" class="ptn-go pst-road" data-sf="road" data-road="orders" data-id="${a.id}">${label}${icon("arrow-right", { size: 13 })}</button>`;
    return html`
      <p class="pst-roads__t">${ROADS_TEXT}</p>
      <div class="pst-roads__b">
        ${accs.length === 1 ? orderBtn(accs[0], "이 사이트에서 접수된 주문 보기") : accs.map((a) => orderBtn(a, `${accountWord(a.label)} 주문 보기`))}
        <button type="button" class="ptn-go pst-road" data-sf="road" data-road="pricing">거래처 상품단가에서 가격 수정${icon("arrow-right", { size: 13 })}</button>
        <button type="button" class="ptn-go pst-road" data-sf="road" data-road="region">지역별 반입설정 열기${icon("arrow-right", { size: 13 })}</button>
      </div>`;
  }

  setHTML(el, html`
    <div class="pst" data-site-root>
      <div class="pst-band" role="alert" data-sf-slot="band"></div>
      <section class="pst-box" aria-labelledby="${uid}-t">
        <div class="pst-bar" data-sf-slot="bar">${barHtml()}</div>
        <div class="pst-body">
          <div class="pst-side">
            <nav aria-label="사이트 관리 구역">${tocHtml()}</nav>
            <div class="pst-roads" data-sf-slot="roads">${roadsHtml()}</div>
          </div>
          <div class="pst-sec" data-sf-slot="sec"></div>
          <aside class="pst-pv" aria-label="사이트 미리보기" data-sf-slot="pv"></aside>
        </div>
      </section>
      <p class="sr-only" role="status" data-sf-slot="say"></p>
    </div>`);
  const $ = (slot) => qs(el, `[data-sf-slot='${slot}']`);
  const box = qs(el, ".pst-box");
  const secEl = $("sec");

  /* sticky 머리 줄의 높이(1366 · 1280 에서 두 줄로 꺾인다)를 목차 · 미리보기 · 초점 여백이 따라가게 */
  const barRo = typeof ResizeObserver === "function"
    ? new ResizeObserver(() => { const b = $("bar"); if (b) box.style.setProperty("--pst-bar-h", `${Math.ceil(b.getBoundingClientRect().height)}px`); })
    : null;
  if (barRo) barRo.observe($("bar"));

  /* ── 글이 바뀔 때만 쓰기(live 칸이 같은 글을 되풀이해 읽지 않게) ── */
  const putText = (node, text) => { if (node && node.textContent !== text) node.textContent = text; };
  const putKey = (node, key, h) => { if (!node || node.dataset.k === key) return; node.dataset.k = key; setHTML(node, h); };

  function say(text) {
    const s = $("say");
    if (!s) return;
    s.textContent = "";
    setTimeout(() => { if (alive && s.isConnected) s.textContent = text; }, 30);
  }
  const focusLost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected; };

  /* ── 머리 줄 · 목차 점 · 막힘 띠(값이 바뀔 때마다 제자리에서) ── */
  function syncFrame() {
    const bar = siteBarState(saved, draft, { failed });
    putText($("status"), siteStatusWord(saved.status));
    const st = $("status");
    st.classList.toggle("pill--success", saved.status === "OPEN");
    st.classList.toggle("pill--gray", saved.status !== "OPEN");
    const req = $("req");
    putText(req, siteRequiredChip(chk.missing.length));
    req.hidden = !chk.missing.length;
    putKey($("state"), bar.key, html`${icon(BAR_ICON[bar.key], { size: 16 })}<span>${bar.text}</span>`);
    $("state").className = `pst-bar__state is-${bar.key}`;
    const ed = $("edit");
    putText(ed, view.lastEdit ? `마지막 수정: ${view.lastEdit.text}` : "");
    ed.hidden = !view.lastEdit;
    const rv = qs(el, "[data-sf='revert']");
    const sv = qs(el, "[data-sf='save']");
    rv.setAttribute("aria-disabled", bar.dirty ? "false" : "true");
    sv.setAttribute("aria-disabled", bar.dirty ? "false" : "true");
    putText(sv, bar.key === "failed" ? "다시 저장" : "저장");
    SITE_SECTIONS.forEach((s) => {
      const dot = qs(el, `[data-dot='${s.key}']`);
      const b = chk.bySection[s.key] || { errors: 0, missing: 0 };
      if (dot) dot.hidden = !b.missing; // 점은 '필수 항목 남음' 일 때만(브리프 2.2 · 오류는 칸 오류 줄과 막힘 띠가 말한다)
    });
    /* 막힘 띠 — 저장을 누른 뒤에만 · 풀리면 걷는다 */
    let band = "";
    if (attempted) {
      if (chk.errors.length) band = siteSaveErrorText(chk.errors);
      else if (draft.status === "OPEN" && chk.missing.length) band = siteSaveBlockText(chk.missing);
    }
    putKey($("band"), band, band ? html`${icon("alert-triangle", { size: 18 })}<span>${band}</span>` : html``);
  }

  /* ── 구역 그리기 ── */
  const titleOf = (key) => (SITE_SECTIONS.find((s) => s.key === key) || {}).label || "";
  function recheck() {
    chk = siteCheck(pid, draft);
    states = siteCompanyStates(pid, draft);
  }
  function renderSection() {
    const sec = SECTIONS[cur];
    recheck(); // 구역이 그릴 때 지금 작업본의 판정을 본다(새 줄의 계정 상태 등)
    if (secOff) { try { secOff(); } catch (e) { console.error(e); } secOff = null; }
    const hd = sec.head ? sec.head(ctx) || {} : {};
    setHTML(secEl, html`
      <div class="pst-pvopen-row"><button type="button" class="btn btn-ghost pst-pvopen" data-sf="preview-open">${icon("eye", { size: 16 })}미리보기 열기</button></div>
      <div class="pst-sechd">
        <h3 class="pst-sechd__t" id="${uid}-sec-t" tabindex="-1">${titleOf(cur)}</h3>
        ${hd.caption ? html`<span class="pst-sechd__cap">${hd.caption}</span>` : ""}
        ${hd.action ? html`<span class="pst-sechd__act">${hd.action}</span>` : ""}
      </div>
      <div class="pst-secbody">${sec.render(ctx)}</div>`);
    secEl.setAttribute("aria-labelledby", `${uid}-sec-t`);
    secOff = sec.bind ? sec.bind(ctx, secEl) || null : null;
  }
  function refresh() {
    recheck();
    syncFrame();
    const sec = SECTIONS[cur];
    if (sec.sync) sec.sync(ctx, secEl);
    schedulePreview();
  }
  /** 초점을 보이는 자리로 — sticky 머리 줄 밑에 서지 않게 굴린다(키보드 · '채우러 가기' · 목차). */
  function reveal(node) {
    if (!node) return;
    const main = node.closest(".shell__main") || document.scrollingElement;
    const bar = $("bar");
    const top = node.getBoundingClientRect().top;
    const barBottom = bar ? bar.getBoundingClientRect().bottom : 0;
    const vh = (main === document.scrollingElement ? window.innerHeight : main.getBoundingClientRect().bottom);
    if (top < barBottom + 8) main.scrollTop -= barBottom + 12 - top;
    else if (top > vh - 40) main.scrollTop += top - (vh - 40) + 40;
  }
  function focusEl(node) {
    if (!node) return;
    node.focus({ preventScroll: true });
    reveal(node);
  }
  function show(key, { target = null, focus = true } = {}) {
    if (!SECTIONS[key]) return;
    cur = key;
    qsa(el, "[data-sf='toc']").forEach((b) => b.setAttribute("aria-current", b.dataset.key === key ? "true" : "false"));
    renderSection();
    refresh();
    setPreviewTab(SECTIONS[key].previewTab || "home");
    if (!focus) return;
    const sec = SECTIONS[key];
    requestAnimationFrame(() => {
      if (!alive) return;
      const ok = target != null && sec.focus ? sec.focus(ctx, secEl, target) : false;
      if (ok) { reveal(document.activeElement); return; }
      focusEl(qs(secEl, ".pst-sechd__t"));
    });
  }

  /* ── 미리보기(창 폭 1600px 이상에서만 칸이 보인다 — CSS · 그 아래는 '미리보기 열기' → 같은 미리보기를 작은 창에) ── */
  let preview = null; // ctx 를 만든 뒤 붙인다(아래)
  function schedulePreview() {
    if (pvRaf) return;
    pvRaf = requestAnimationFrame(() => { pvRaf = 0; if (alive && preview && preview.update) preview.update(); });
  }
  function setPreviewTab(key) {
    pvTab = key;
    if (preview && preview.setTab) preview.setTab(key);
  }

  /* ── 그림 올리기 도우미(ctx.pickImage · putImageFile) ── */
  const sizeOf = (url) => new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve({ w: im.naturalWidth, h: im.naturalHeight });
    im.onerror = () => resolve({ w: 0, h: 0 });
    im.src = url;
  });
  async function putImageFile(slot, file) {
    const bad = siteImageCheck(file);
    if (bad) return { ok: false, kind: bad.kind, text: bad.text };
    let rec = null;
    try { rec = await attachmentOf(file, { maxSide: SITE_IMAGE_SIDE, quality: SITE_IMAGE_QUALITY }); } catch { rec = null; }
    if (!alive) return { ok: false, kind: "cancel", text: "" };
    if (!rec || !rec.dataUrl) return { ok: false, kind: "fail", text: siteImageErrorText("fail") };
    const { w, h } = await sizeOf(rec.dataUrl);
    if (!alive) return { ok: false, kind: "cancel", text: "" };
    const bytes = Math.round((rec.dataUrl.length - rec.dataUrl.indexOf(",") - 1) * 0.75);
    const put = siteImagePut(draft, slot, { dataUrl: rec.dataUrl, name: file.name, size: bytes, w, h });
    if (!put.ok) return { ok: false, kind: "fail", text: siteImageErrorText("fail") };
    failed = false;
    return { ok: true, id: put.id, image: siteImageOf(draft, slot) };
  }
  function pickImage(slot) {
    return new Promise((resolve) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/jpeg,image/png";
      inp.hidden = true;
      inp.tabIndex = -1;
      el.appendChild(inp);
      let done = false;
      const finish = (r) => { if (done) return; done = true; inp.remove(); resolve(r); };
      inp.addEventListener("cancel", () => finish({ ok: false, kind: "cancel", text: "" }));
      inp.addEventListener("change", async () => {
        const file = inp.files && inp.files[0];
        if (!file) { finish({ ok: false, kind: "cancel", text: "" }); return; }
        finish(await putImageFile(slot, file));
      });
      inp.click();
    });
  }

  /* ── ctx(구역 약속 — 머리 주석) ── */
  const ctx = {
    pid,
    name: view.name,
    panel: SITE_PANEL,
    draft: () => draft,
    saved: () => saved,
    view: () => view,
    check: () => chk,
    states: () => states,
    accounts: () => siteAccountChoices(pid),
    attempted: () => attempted,
    local: (key) => (locals[key] = locals[key] || {}),
    changed() { if (!alive) return; failed = false; refresh(); },
    rerender({ focus } = {}) {
      if (!alive) return;
      failed = false;
      renderSection();
      refresh();
      if (focus && focusLost()) { const t = focus(); if (t) focusEl(t); }
    },
    go: (key, target) => show(key, { target }),
    current: () => cur,
    setPreviewTab,
    previewTab: () => pvTab,
    toast: (t, tone) => { if (toast) toast(t, tone); },
    say,
    focusLost,
    pickImage,
    putImageFile,
  };

  /* ── 저장 · 되돌리기 ── */
  function resetAfterWrite() {
    failed = false;
    attempted = false;
    locals = {};
  }
  function save(btn) {
    if (btn.getAttribute("aria-disabled") === "true") return;
    const res = partnerSiteSave(pid, draft, { now: new Date() });
    if (res.ok) {
      resetAfterWrite();
      view = partnerSiteView(pid) || view;
      saved = view.site;
      draft = siteDraftOf(pid);
      renderSection(); // 다듬은 값(앞뒤 공백)으로 칸을 맞춘다 — 초점은 머리 줄 '저장' 그대로
      setHTML($("roads"), roadsHtml()); // 주문 보기 계정은 저장된 회사 선택지에서
      refresh();
      return;
    }
    if (res.error === STORAGE_FULL) { failed = true; chk = siteCheck(pid, draft); syncFrame(); return; }
    attempted = true;
    refresh();
  }
  function revert() {
    openRevertConfirm({
      pid,
      onConfirm: () => {
        if (!alive) return;
        resetAfterWrite();
        view = partnerSiteView(pid) || view;
        saved = view.site;
        draft = siteRevertDraft(pid);
        renderSection();
        refresh();
      },
    });
  }

  /* ── 가는 길(목차 아래) — 세션 1회 전달은 떠남을 물은 **뒤**에 쓴다(leaveOrAsk) ── */
  function road(btn) {
    const kind = btn.dataset.road;
    if (kind === "orders") leaveOrAsk(() => { setFocusClient("orders", btn.dataset.id); go("#/admin/orders"); });
    else if (kind === "pricing") {
      const first = siteOrderAccounts(pid).find((a) => !a.hidden);
      leaveOrAsk(() => { if (first) setFocusClient("pricing", first.id); go("#/admin/pricing"); });
    } else if (kind === "region") leaveOrAsk(() => go("#/admin/region-rules"));
  }
  async function copyAddress() {
    const cp = $("copied");
    try {
      await navigator.clipboard.writeText(view.address);
      putText(cp, "주소를 복사했습니다.");
    } catch {
      putText(cp, "");
      ctx.toast("주소를 복사하지 못했습니다.", "warn");
    }
  }

  /* ── 이벤트(이 칸에만 위임) ── */
  const offClick = on(el, "click", "[data-sf]", (e, t) => {
    const a = t.dataset.sf;
    if (a === "toc") show(t.dataset.key);
    else if (a === "save") save(t);
    else if (a === "revert") { if (t.getAttribute("aria-disabled") !== "true") revert(); }
    else if (a === "road") road(t);
    else if (a === "copy") copyAddress();
    else if (a === "preview-open") openPreviewDialog(ctx);
  });
  const offKey = on(el, "keydown", "[data-sf]", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });

  /* ── 떠날 때 알림(작업본이 저장본과 다를 때만) ── */
  const offLeave = setLeaveGuard({
    dirty: () => alive && !siteSame(saved, draft),
    ask: (goNow, stay) => openLeaveConfirm({ pid, onGo: goNow, onStay: stay }),
  });

  try { preview = mountPreview($("pv"), ctx); } catch (e) { console.error("[partner-site] preview", e); }
  renderSection();
  refresh();
  setPreviewTab(pvTab);

  return {
    destroy() {
      alive = false;
      offLeave();
      offClick(); offKey();
      if (secOff) { try { secOff(); } catch (e) { console.error(e); } secOff = null; }
      if (pvRaf) cancelAnimationFrame(pvRaf);
      if (barRo) barRo.disconnect();
      if (preview && preview.destroy) preview.destroy();
    },
    /** 공통 구역에서 계정을 잇고 끊은 뒤 — 회사 선택지의 계정 판정 · 후보를 다시 잰다(작업본은 덮지 않는다). */
    syncAccounts() {
      if (!alive) return;
      if (cur === "people") ctx.rerender();
      else refresh();
    },
    /** 다른 데서 이 구역의 한 묶음으로(끊을 수 없는 계정 창 '전용 주문 사이트 관리로 가기') */
    focusGroup(key, target = null) { show(key, { target }); },
    isDirty: () => !siteSame(saved, draft),
  };
}
