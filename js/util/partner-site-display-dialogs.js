/* ============================================================
   partner-site-display-dialogs.js — 전용 주문 사이트 관리의 구역 ③ 진열 · ⑤ 자주 묻는 질문 · ⑥ 리본 문구 안내의 작은 창
   (시안 X06-pick · faq-edit · ribbon-block · 브리프 2.5 — 시안에 버튼만 있고 창이 없는 것은 공용 openDialog + dlgRow 로만).
   모두 util/partner-site-dialogs.js 의 openSiteRowForm(줄 추가 · 수정 공용 틀 — 칸 · 글자 수 · 오류 줄 · 푸터 막힘 · 창 안 삭제 버튼)
   위에 칸만 얹는다. 저장소에 쓰지 않는다 — 주 버튼('확인' · '이 상품 싣기')은 화면 콜백(onOk)이 작업본 도우미를 부른다.
   삭제 확인은 openSiteDeleteConfirm(같은 파일 · 모든 줄 공용)이고, 이 파일에는 '삭제할 수 없는 문구' 안내 창만 더 있다.

   - openCategoryForm(o)   분류 추가 · 수정(이름 · 한 줄 설명 · 수정 창 안 '분류 삭제')
   - openSectionForm(o)    섹션 추가 · 수정(제목 · 표지 글 · 수정 창 안 '섹션 삭제')
   - openItemForm(o)       진열 칸 수정(사이트에 보일 이름 · 대체상품 글 · 창 안 '진열에서 빼기')
   - openPickProduct(o)    상품 싣기(X06-pick — 카탈로그 전부 · 같은 섹션에 있는 상품은 고를 수 없다)
   - openFaqForm(o)        질문 추가 · 수정(X06-faq-edit — 질문 · 답 · 홈에 보이기)
   - openPhraseForm(o)     문구 추가 · 수정(문구)
   - openRibbonBlocked(o)  삭제할 수 없는 문구(X06-ribbon-block — '닫기' 하나)
   ⚠️ 스택될 수 있으니 핸들을 화면의 단일 슬롯에 담지 말 것.
   ============================================================ */
import { html, on, qs } from "../dom.js";
import { icon } from "../icons.js";
import { openDialog, dlgRule, dlgList, dlgPick, bindPick } from "./dialog.js";
import { openSiteRowForm, SITE_PANEL } from "./partner-site-dialogs.js";
import { siteRibbonBlockText, accountWord } from "../data/partner-sites.js";
import { partnerName } from "../data/partners.js";

const won = (n) => `${Number(n).toLocaleString("ko-KR")}원`;

/* ── 분류 ── openCategoryForm({ pid, category, onOk({ name, blurb }), onDelete, onClose }) */
export function openCategoryForm({ pid, category = null, onOk, onDelete, onClose } = {}) {
  return openSiteRowForm({
    pid, kind: "category",
    title: category ? "분류 수정" : "분류 추가",
    values: { name: category ? category.name : "", blurb: category ? category.blurb : "" },
    fields: [
      { key: "name", label: "분류 이름", placeholder: "예) 근조화환" },
      { key: "blurb", label: "한 줄 설명", placeholder: "예) 장례식장 · 애도 현장으로" },
    ],
    okLabel: "확인",
    onOk,
    deleteLabel: category ? "분류 삭제" : "",
    onDelete: category ? onDelete : null,
    onClose,
  });
}

/* ── 섹션 ── openSectionForm({ pid, section, onOk({ title, tag }), onDelete, onClose }) */
export function openSectionForm({ pid, section = null, onOk, onDelete, onClose } = {}) {
  return openSiteRowForm({
    pid, kind: "section",
    title: section ? "섹션 수정" : "섹션 추가",
    values: { title: section ? section.title : "", tag: section ? section.tag : "" },
    fields: [
      { key: "title", label: "섹션 제목", placeholder: "예) 격식을 갖춘 기본 근조화환" },
      { key: "tag", label: "표지 문구", placeholder: "예) 임원·이사" },
    ],
    okLabel: "확인",
    onOk,
    deleteLabel: section ? "섹션 삭제" : "",
    onDelete: section ? onDelete : null,
    onClose,
  });
}

/** '주문에는 관리자 사이트 상품 이름(…)으로 기록됩니다.' — 시안 X06-pick 도움말(상품 줄 수정 창도 같은 글). */
const recordHelp = (name) => `주문에는 관리자 사이트 상품 이름(${name})으로 기록됩니다.`;

/* ── 진열 상품 수정 ── openItemForm({ pid, item, catalogName, onOk({ label, substitute }), onDelete, onClose }) */
export function openItemForm({ pid, item, catalogName = "", onOk, onDelete, onClose } = {}) {
  return openSiteRowForm({
    pid, kind: "item",
    title: "진열 상품 수정",
    values: { label: item ? item.label : "", substitute: item ? item.substitute : "" },
    fields: [
      { key: "label", label: "사이트 표시 이름", help: recordHelp(catalogName) },
      { key: "substitute", label: "대체상품 문구", placeholder: "예) 근조바구니" },
    ],
    okLabel: "확인",
    onOk,
    deleteLabel: "진열 제외",
    onDelete,
    onClose,
  });
}

/* ── 상품 싣기 (X06-pick) ──
   openPickProduct({ pid, sectionTitle, list, onOk({ productKey, label }), onClose })
     list   data/partner-sites.js sitePickList(pid, draft, sectionId) — 카탈로그 전부(분류 차례) · taken = 그 섹션에 이미 있음
   목록은 공용 dlgList + dlgPick + bindPick(다시 그리지 않고 is-sel · aria-checked 만) · 이미 있는 상품은 data-pickrow 없는 흐린 줄
   (화살표 · 누름이 건너뛴다). 고른 상품이 바뀌면 이름 칸이 비었거나 직전 카탈로그 이름 그대로일 때만 새 카탈로그 이름을 넣는다
   (사람이 입력한 이름을 덮지 않는다). 주 버튼 '이 상품 싣기' — 고르지 않았거나 이름이 비면 잠기고 푸터가 이유를 말한다. */
const PICK_NONE = "추가할 상품을 선택해 주세요."; // 지은 글(푸터 막힘 이유 — 시안 푸터 힌트 자리는 비어 있다)
export function openPickProduct({ pid, sectionTitle = "", list = [], onOk, onClose } = {}) {
  let picked = null;
  let lastAuto = "";
  const byKey = new Map(list.map((p) => [p.productKey, p]));
  const sub = (p) => (p.price == null ? "적용 단가 없음(연결된 계정 없음)" : `적용 단가 ${won(p.price)} · ${accountWord(p.accountLabel)}`);
  const cats = [...new Set(list.map((p) => p.category))];
  const rows = cats.map((c) => html`
    <div class="pst-pick__cat" aria-hidden="true">${c}</div>
    ${list.filter((p) => p.category === c).map((p) => (p.taken
      ? html`<div class="dlg-pick pst-pick__taken" role="radio" aria-checked="false" aria-disabled="true">
          <span class="dlg-tick" aria-hidden="true"></span>
          <span class="dlg-pick__main"><b class="dlg-pick__name">${p.name}</b><span class="dlg-pick__sub">이 섹션에 이미 진열된 상품입니다</span></span>
        </div>`
      : dlgPick({ v: p.productKey, name: p.name, sub: sub(p) })))}`);
  const top = html`
    <p class="ptn-dtext pst-pick__intro">관리자 사이트 상품 목록 ${list.length}종에서 선택합니다. 가격은 연결된 계정의 적용 단가이며, 거래처 상품단가 메뉴에서 수정할 수 있습니다.</p>
    ${dlgRule({ t: "상품", cap: sectionTitle ? `‘${sectionTitle}’ 섹션` : "" })}
    ${dlgList({ rows, label: "관리자 사이트 상품", h: 240 })}`;
  const after = html`
    <div class="pst-note pst-note--info">${icon("info", { size: 16 })}<div>
      <b>추가할 상품이 목록에 없는 경우</b>
      <span>관리자 사이트 상품 목록에 없는 상품은 상품 관리에서 먼저 등록해야 진열할 수 있습니다.</span>
    </div></div>`;
  const api = openSiteRowForm({
    pid, kind: "item",
    title: "상품 추가",
    values: { label: "" },
    fields: [{ key: "label", label: "사이트 표시 이름", help: "상품을 선택하면 관리자 사이트 상품 이름이 자동 입력됩니다." }],
    top,
    after,
    okLabel: "이 상품 추가",
    validate: () => (picked ? null : { key: "productKey", text: PICK_NONE, lead: true }),
    onOk: (v) => (onOk ? onOk({ productKey: picked, label: v.label }) : true),
    onClose,
  });
  const p = api.panel;
  p.classList.add("pst-pickdlg");
  const help = qs(p, "[data-slot='f-label-help']");
  bindPick(p, (key) => {
    const prod = byKey.get(key);
    if (!prod) return;
    picked = key;
    const cur = (api.values().label || "").trim();
    if (!cur || cur === lastAuto) api.setValue("label", prod.name);
    lastAuto = prod.name;
    if (help) help.textContent = recordHelp(prod.name);
    api.sync();
  });
  /* 첫 초점은 목록(고를 것이 먼저다 · 틀은 첫 칸에 초점을 둔다) — 고를 수 있는 첫 줄 */
  const first = qs(p, "[data-pickrow]");
  if (first) first.focus();
  return api;
}

/* ── 질문 (X06-faq-edit) ── openFaqForm({ pid, faq, onOk({ q, a, home }), onClose }) — 삭제는 줄의 '삭제'(시안 faq) */
export function openFaqForm({ pid, faq = null, onOk, onClose } = {}) {
  return openSiteRowForm({
    pid, kind: "faq",
    title: faq ? "질문 수정" : "질문 추가",
    values: { q: faq ? faq.q : "", a: faq ? faq.a : "", home: faq ? !!faq.home : false },
    fields: [
      { key: "q", label: "질문" },
      { key: "a", label: "답", type: "textarea" },
      { key: "home", label: "홈 노출", type: "check" },
    ],
    okLabel: "확인",
    onOk,
    onClose,
  });
}

/* ── 리본 문구 ── openPhraseForm({ pid, phrase, groupName, onOk({ text }), onClose }) — 삭제는 줄의 '삭제' */
export function openPhraseForm({ pid, phrase = null, groupName = "", onOk, onClose } = {}) {
  return openSiteRowForm({
    pid, kind: "phrase",
    title: phrase ? "문구 수정" : "문구 추가",
    values: { text: phrase ? phrase.text : "" },
    fields: [{ key: "text", label: "문구", help: groupName ? `${groupName} 분류의 안내 목록에 포함됩니다.` : "" }],
    okLabel: "확인",
    onOk,
    onClose,
  });
}

/* ── 삭제할 수 없는 문구 (X06-ribbon-block) ── openRibbonBlocked({ pid, group, onClose }) — '닫기' 하나(X-4 '삭제할 수 없는 주문경로' 선례) */
export function openRibbonBlocked({ pid, group = "", onClose } = {}) {
  const d = openDialog({
    width: 520,
    panelClass: SITE_PANEL,
    eyebrow: partnerName(pid),
    title: "삭제할 수 없는 문구",
    bodyClass: "ptn-dbody",
    body: html`<p class="ptn-dtext">${siteRibbonBlockText(group)}</p>`,
    actions: html`<button type="button" class="hm-btn hm-btn--secondary" data-action="close">닫기</button>`,
    onClose,
  });
  on(d.panel, "keydown", "[data-action='close']", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  return d;
}
