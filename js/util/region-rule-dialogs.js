/* ============================================================
   region-rule-dialogs.js — '지역별 반입설정'(#/admin/region-rules · 시안 X-3)의 작은 창.
   모두 공용 작은 창 규격(util/dialog.js `openDialog` · `.dlg-*` · 가운데 창)이고 폭은 시안 창 폭 600 이다.
   창은 document.body 에 붙어 화면 스코프(.page-regrule)가 닿지 않는다 — 이 창들에만 쓰는 조각은
   패널 클래스 `modal-panel--regrule`(REGRULE_PANEL) 스코프로 css/pages/admin-region-rules.css 아래쪽 '작은 창' 블록에 둔다.

   - openRuleToggleConfirm(o)  사용 끄기 · 다시 켜기 확인(X03-off-confirm · X03-on-confirm)
   - openRuleForm(o)           추가 · 수정 창(X03-add-* · edit-* · err-* · warn-*) — 저장 전 확인 · 삭제 확인을 위에 스택한다
   - warnBoxes(boxes, o)       경고 상자(맨 위 호박 상자 A) 묶음 Html — 추가 · 수정 · 저장 전 확인 · 삭제 창도 같이 쓴다
   - ruleNote(o)               상자 하나(호박 warn · 파랑 info · 빨강 danger) Html

   ⚠️ 확인 창은 확인만 받고 쓰기 · 토스트 · 표 갱신은 화면(admin-region-rules.js)이 한다 — 실패했을 때 표를 되돌릴 수 있는 쪽이 화면이다.
   ⚠️ 스택될 수 있으니(수정 창 위의 저장 전 확인 · 삭제 확인 등) 핸들을 화면의 단일 슬롯에 담지 말 것(CLAUDE.md).
   ============================================================ */
import { html, on, qs, qsa, setHTML } from "../dom.js";
import { icon } from "../icons.js";
import { openDialog, dlgActions, dlgRow, bindRadioGroup, linkReason, openDeleteConfirm } from "./dialog.js";
import { chipInput, chipValues, bindChipInputs } from "./chip-input.js";
import { autosize } from "./order-fields.js";
import {
  ruleWarningText, regionRuleCheck, regionRuleConfirm, regionRuleRemoveInfo, regionRuleAdd, regionRuleUpdate, regionRuleRemove,
  surchargeExcluded, placeRulesBefore, ruleLastEdit, parseFee, feeText, firstMore,
  RULE_TYPES, TYPE_WORD, SIDO_LIST, NOTICE_MAX, REGION_NAME_MAX, REGION_RULE_ERR, STORAGE_FULL,
} from "../data/region-rules.js";
import { wonText } from "../data/intake-rules.js";

/** 이 화면 작은 창의 패널 클래스 — 창 전용 CSS 는 이 스코프 아래에 둔다(추가 · 수정 · 저장 전 확인 · 삭제 창도 같은 이름을 쓸 것). */
export const REGRULE_PANEL = "modal-panel--regrule";
export const REGRULE_EYEBROW = "지역별 반입설정";
export const REGRULE_WIDTH = 600;

/**
 * 상자 하나 — 시안의 맨 위 상자(A 호박 경고 · B 파랑 정보 · C 빨강 위험).
 * 마크업: <div class="rgr-dnote rgr-dnote--{tone}"> 아이콘 + <div class="rgr-dnote__c"><b class="rgr-dnote__t">제목</b><p class="rgr-dnote__l">줄</p>…</div></div>
 * @param {{ tone?: "warn"|"info"|"danger", title?: string, lines?: Array<string|Html> }} o
 */
export function ruleNote({ tone = "warn", title = "", lines = [] } = {}) {
  const ic = tone === "info" ? "info" : "alert-circle"; // 세모 느낌표 아이콘이 icons.js 에 없다 — X-4 선례대로 원 느낌표
  return html`<div class="rgr-dnote rgr-dnote--${tone}">
    ${icon(ic, { size: 16 })}
    <div class="rgr-dnote__c">
      ${title ? html`<b class="rgr-dnote__t">${title}</b>` : ""}
      ${lines.filter(Boolean).map((l) => html`<p class="rgr-dnote__l">${l}</p>`)}
    </div>
  </div>`;
}

/**
 * 경고 상자 묶음 — 자료 층 경고 객체(hidden · hides · overlap · placeChange · portal — region-rules ruleWarningText)를 차례대로 상자로.
 * long: 포털 경고에 긴 판 꼬리(' 포털은 3단화환 3종만 판매합니다. …')를 붙인다(시안 warn-portal · 수정 창 쪽이 정한다). 기본은 짧은 판.
 * 칸 경고(aliasGap · wideRegion · wideAllow — title 이 "")는 칸 아래 줄 몫이라 여기서 거르지 않는다(넘기지 말 것).
 */
export function warnBoxes(boxes = [], { long = false } = {}) {
  const list = (boxes || []).map((w) => {
    const t = ruleWarningText(w);
    const lines = [...t.lines];
    if (long && t.more && lines.length) lines[lines.length - 1] += t.more;
    return ruleNote({ tone: "warn", title: t.title, lines });
  });
  return list.length ? html`<div class="rgr-dnotes">${list}</div>` : "";
}

/* ── 사용 끄기 · 다시 켜기 확인 (X03-off-confirm · X03-on-confirm) ──
   약속(화면이 이렇게 부른다):
     openRuleToggleConfirm({ rule, on, info, onConfirm, onClose })
       rule   규칙 한 줄(region-rules regionRuleById — label 칸이 있다)
       on     true = 다시 켜기 창 · false = 끄기 창
       info   region-rules regionRuleToggleInfo(id, on) — warnings(상자 재료) 를 쓴다(없으면 상자 없음)
       onConfirm()  주 버튼 → 창을 닫은 **뒤** 부른다(쓰기 · 토스트 · 줄 갱신은 화면)
       onClose()    창이 닫히고 공용 셸이 연 버튼(스위치)으로 초점을 돌려준 뒤
   제목은 짧게('규칙 사용 끄기' · '규칙 다시 켜기') · 대상 규칙은 푸터 힌트(ruleLabel)가 말한다(design-X03-warns 6절 권고 · X-4 선례 —
   시안 제목 '규칙 사용 끄기 · 경남 밀양 · 밀양농협' 은 600 창 22px 제목에서 두 줄로 꺾인다). 첫 문장은 시안 글 그대로.
   상자: 끄기 = 장소 규칙 결과 변화(placeChange) · 켜기 = 겹침 · 가림 · 포털(자료 층 ruleWarnings 가 정한다). */
export function openRuleToggleConfirm({ rule, on: turnOn, info, onConfirm, onClose } = {}) {
  const lead = turnOn
    ? "이 규칙의 사용을 재개하면 신규 접수 주문부터 적용됩니다."
    : "이 규칙의 사용을 중지하면 주문할 때 적용되지 않습니다. 규칙은 삭제되지 않으며 다시 사용할 수 있습니다.";
  const d = openDialog({
    width: REGRULE_WIDTH,
    panelClass: REGRULE_PANEL,
    eyebrow: REGRULE_EYEBROW,
    title: turnOn ? "규칙 사용 재개" : "규칙 사용 중지",
    bodyClass: "rgr-dbody",
    body: html`
      <p class="rgr-dtext">${lead}</p>
      ${warnBoxes(info && info.warnings)}`,
    hint: rule ? rule.label : "",
    actions: dlgActions({ ok: turnOn ? "사용 재개" : "사용 중지" }),
    onClose,
  });
  on(d.panel, "click", "[data-action='ok']", () => { d.close(); if (onConfirm) onConfirm(); });
  return d;
}

/* ── 추가 · 수정 창 (X03-add-* · edit-* · err-* · warn-* · confirm · delete · savefail) ──
   약속(화면 admin-region-rules.js 가 이미 이렇게 부른다 — 바꾸면 화면도 같이):
     openRuleForm({ rule, onSaved, onClose }) → openDialog 핸들(늘)
       rule     null 이면 추가 · 규칙 한 줄(regionRuleById 의 값)이면 수정
       onSaved(res)  쓰기에 성공했을 때 **창을 닫기 전에** 한 번 부른다. res 는 둘 중 하나:
                       { rule }               추가 · 수정(regionRuleAdd/Update 결과의 rule — changed:false 로 쓰지 않은 저장이면 부르지 않아도 된다)
                       { removed: true, id }  창 안 '규칙 삭제' 를 확정해 지웠을 때(regionRuleRemove 성공 뒤)
                     화면이 표를 다시 그리고 토스트를 띄운다(저장 '규칙을 저장했습니다. 새로 들어오는 주문부터 적용됩니다.' · 삭제 '규칙을 삭제했습니다.') —
                     창은 토스트를 띄우지 않는다.
       onClose()  창이 닫히고 공용 셸이 연 버튼으로 초점을 돌려준 **뒤** 부른다(✕ · 취소 · ESC · 저장 · 삭제 모두).
                  화면이 그때 초점을 바로잡는다(초점을 잃었을 때만: 수정 → 같은 줄의 '수정' · 새 규칙 → 그 줄의 '수정'(늘) ·
                  삭제 → 그 자리에 올라온 줄의 '수정' → '규칙 추가') · 고치는 줄 강조(rgrrow--edit)도 그때 걷는다.
     저장 전 확인 · 삭제 확인 창은 이 창 위에 스택한다(panelClass REGRULE_PANEL · 상자는 warnBoxes · ruleNote).

   창 모양(시안 X03-add-* · edit-* · err-* · warn-*을 공용 부품으로):
     규칙 종류(.seg-pill 세 칸 + bindRadioGroup) → 맨 위 상자 칸(role=status — 관계 · 경고 · 더하지 않는 거래처) →
     칸 줄(dlgRow + 공용 .dlg-fld — 시·도 네이티브 select · 시도 별칭 · 시군구 · 장소 · 허용상품(칩 입력 util/chip-input.js) ·
     맞는 상품 상자 · 금액 + '원' · 지역 표시명 · 안내 문구) → 거래처에게 그대로 보이는 문장 → 사용(.pf-set + .toggle) → (수정) 마지막 수정.
     종류를 고르면 **창을 다시 그리지 않고** 그 종류에 없는 줄에 hidden 만 건다(값은 남겨 두고 저장할 때 자료 층이 종류 밖 칸을 비운다).
     시안의 세로 쌓기 줄 · 테두리 입력 · 인디고 버튼 · 초록 스위치는 옮기지 않았다(브리프 0절 1 — X-4 와 같은 판단).
   ⚠️ 입력 중에는 창을 다시 그리지 않는다 — sync() 가 글자 수 · 오류 줄 · 경고 줄 · 상자 · 미리보기 · 푸터 힌트 · 버튼 잠금만 제자리에서 고친다.
      live 칸(맨 위 상자 · 칸 아래 경고 줄)은 글이 바뀔 때만 쓴다(같은 글로 덮으면 되풀이해 읽는다).
   ⚠️ 경고는 막지 않는다(주 버튼이 그대로 열린다) · 막는 것은 regionRuleCheck 의 errors 뿐(푸터는 위 칸부터 첫 이유 하나 · linkReason). */
const FIELDS = ["sido", "sidoKw", "regionKw", "placeKw", "allow", "fee", "region", "notice"];
const CHIP_FIELDS = ["sidoKw", "regionKw", "placeKw", "allow"];
/** 종류마다 보이는 줄(시안 칸 사전 — design-X03-forms 2.2). */
const ROWS_OF = {
  blocked: ["sido", "sidoKw", "regionKw", "notice"],
  allowlist: ["sido", "sidoKw", "regionKw", "placeKw", "allow", "notice"],
  surcharge: ["sido", "sidoKw", "regionKw", "fee", "region"],
};
const PV_EMPTY = "항목을 입력하면 거래처에 표시될 문장이 여기에 나타납니다.";
const FEE_HELP = "주문 금액에 합산되어 거래명세서 · 계산서에도 포함됩니다.";
const EXCL_BODY = "이 거래처의 주문에는 이 금액이 합산되지 않습니다. 거래처별 설정은 거래처 정보관리 메뉴에서 변경할 수 있습니다.";
const excludedNote = (n) => ruleNote({ tone: "info", title: `추가 배송비를 주문 금액에 합산하지 않는 거래처가 ${n}개사 있습니다.`, lines: [EXCL_BODY] });

let formSeq = 0;

/** 글이 바뀔 때만 쓴다(live 칸이 같은 글을 되풀이해 읽지 않게). */
const putText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
const putHtml = (el, key, h) => {
  if (!el || el.dataset.k === key) return;
  el.dataset.k = key;
  setHTML(el, h || "");
};
/** aria-describedby 에 id 하나를 넣고 뺀다(aria-invalid 는 건드리지 않는다 — 그건 linkReason 몫). */
function describe(field, id, yes) {
  if (!field || !id) return;
  const ids = (field.getAttribute("aria-describedby") || "").split(/\s+/).filter((x) => x && x !== id);
  if (yes) ids.unshift(id);
  if (ids.length) field.setAttribute("aria-describedby", ids.join(" "));
  else field.removeAttribute("aria-describedby");
}

export function openRuleForm({ rule = null, onSaved, onClose } = {}) {
  const isEdit = !!rule;
  const n = ++formSeq;
  const id = (k) => `rgr-f${n}-${k}`;
  const form = {
    type: isEdit ? rule.type : "",
    sido: isEdit ? rule.sido || "" : "",
    fee: isEdit && rule.type === "surcharge" && Number.isFinite(rule.fee) ? feeText(rule.fee) : "",
    region: isEdit ? rule.region || "" : "",
    notice: isEdit ? rule.notice || "" : "",
    enabled: isEdit ? rule.enabled !== false : true,
  };
  const touched = Object.fromEntries(FIELDS.map((f) => [f, false]));
  const excluded = surchargeExcluded().count; // 창을 연 때(열어 둔 사이 거래처 설정은 이 창 밖에서 바뀌지 않는다)

  /* 칸 하나의 값 칸 — 입력 + 칸 아래 경고 줄(호박 · live) + 도움말/오류 줄/글자 수 */
  const fld = (k, control, { help, cnt, warn } = {}) => html`
    <div class="dlg-fld">
      ${control}
      ${warn ? html`<div class="rgr-fwarn" role="status" data-slot="${k}-warn" id="${id(`${k}-warn`)}"></div>` : ""}
      <div class="dlg-fld__meta">
        <span class="dlg-fld__help" id="${id(`${k}-help`)}" data-slot="${k}-help">${help}</span>
        <span class="dlg-fld__err" role="alert" data-slot="${k}-err" id="${id(`${k}-err`)}" hidden></span>
        ${cnt ? html`<span class="dlg-fld__cnt" data-slot="${k}-cnt">${cnt}</span>` : ""}
      </div>
    </div>`;
  const chipRow = (k, label, { req = true, ph, help, warn = false }) => dlgRow({
    k: label, req, htmlFor: id(k), top: true, slot: `row-${k}`,
    v: html`${fld(k, chipInput({ name: k, id: id(k), values: isEdit ? rule[k] || [] : [], placeholder: ph, describedBy: id(`${k}-help`) }), { help, warn })}
      ${k === "allow" ? html`<div class="rgr-match" data-slot="matches" id="${id("matches")}" hidden></div>` : ""}`,
  });
  const kindBtn = (t) => html`<button type="button" class="seg-pill__btn ${form.type === t ? "is-on" : ""}" role="radio"
    aria-checked="${form.type === t ? "true" : "false"}" data-kind="${t}">${TYPE_WORD[t]}</button>`;

  const body = html`
    <div class="dlg-frows">
      ${dlgRow({
        k: "규칙 종류", req: true, top: true,
        v: html`<div class="rgr-fkind">
          <div class="seg-pill rgr-kind" role="radiogroup" aria-label="규칙 종류" aria-required="true">${RULE_TYPES.map(kindBtn)}</div>
          <p class="rgr-fkind__help" data-slot="kind-help" ${form.type ? "hidden" : ""}>종류를 선택하면 해당 종류에 필요한 항목만 표시됩니다.</p>
        </div>`,
      })}
    </div>
    <div class="rgr-fnotes" role="status" data-slot="notes"></div>
    <div class="rgr-fmore" data-slot="more" ${form.type ? "" : "hidden"}>
      <div class="dlg-frows">
        ${dlgRow({
          k: "시·도", req: true, htmlFor: id("sido"), top: true, slot: "row-sido",
          v: fld("sido", html`<select class="ord-in rgr-fsel" id="${id("sido")}" data-f="sido" aria-describedby="${id("sido-help")}">
            <option value="">17개 시·도 중 선택</option>
            ${SIDO_LIST.map((s) => html`<option value="${s}" ${form.sido === s ? "selected" : ""}>${s}</option>`)}
          </select>`, { help: "목록에 표시되는 이름입니다." }),
        })}
        ${chipRow("sidoKw", "시도 별칭", { ph: "예) 전남, 전라남도", help: "주소에 이 입력값이 포함되어 있으면 일치로 판정합니다. 주소에 사용되는 표기를 모두 입력해 주세요.", warn: true })}
        ${chipRow("regionKw", "시군구", { ph: "예) 밀양", help: "여러 개를 입력할 수 있습니다. 짧은 입력값은 다른 주소에도 적용될 수 있습니다.", warn: true })}
        ${chipRow("placeKw", html`장소 <span class="dlg-opt">(선택)</span>`, { req: false, ph: "예) 밀양농협", help: "입력하지 않으면 이 지역 전체에 적용됩니다(3번 단계). 입력하면 그 장소에만 적용됩니다(2번 단계)." })}
        ${chipRow("allow", "허용상품", { ph: "예) 3단화환", help: "상품 이름에 이 글자가 포함되어 있으면 허용합니다(공백은 제외하고 비교합니다)." })}
        ${dlgRow({
          k: "금액", req: true, htmlFor: id("fee"), top: true, slot: "row-fee",
          v: fld("fee", html`<div class="rgr-fee"><input class="ord-in" id="${id("fee")}" data-f="fee" type="text" inputmode="numeric" autocomplete="off"
              placeholder="10,000" value="${form.fee}" aria-describedby="${id("fee-help")}" /><span class="dlg-row__unit">원</span></div>`, { help: FEE_HELP }),
        })}
        ${dlgRow({
          k: "지역 표시명", req: true, htmlFor: id("region"), top: true, slot: "row-region",
          v: fld("region", html`<input class="ord-in" id="${id("region")}" data-f="region" type="text" autocomplete="off" placeholder="예) 완도군"
              value="${form.region}" aria-describedby="${id("region-help")}" />`,
          { help: "안내 문구는 지역 표시명과 금액으로 자동으로 생성됩니다.", cnt: `0/${REGION_NAME_MAX}` }),
        })}
        ${dlgRow({
          k: "안내 문구", req: true, htmlFor: id("notice"), top: true, slot: "row-notice",
          v: fld("notice", html`<textarea class="ord-in rgr-fnotice" id="${id("notice")}" data-f="notice" rows="2"
              placeholder="예) 이 장례식장은 근조오브제만 반입할 수 있습니다." aria-describedby="${id("notice-help")}">${form.notice}</textarea>`,
          { help: "입력한 문구가 거래처 화면에 표시됩니다.", cnt: `0/${NOTICE_MAX}` }),
        })}
      </div>
      <div class="rgr-fpv">
        <p class="rgr-fpv__h">${icon("eye", { size: 14 })}<span>거래처 화면에 표시되는 문구</span></p>
        <p class="rgr-fpv__b is-empty" data-slot="pv">${PV_EMPTY}</p>
      </div>
      <div class="pf-set rgr-use-set">
        <span class="pf-set__l">
          <b>사용</b>
          <span>사용을 중지하면 삭제하지 않고 주문 판정에서만 제외합니다.</span>
        </span>
        <span class="rgr-dsw">
          <button type="button" class="toggle" role="switch" data-action="use"
                  aria-checked="${form.enabled ? "true" : "false"}" aria-label="이 규칙 사용"><span class="toggle__knob"></span></button>
          <span class="rgr-dsw__t" data-slot="use-t" aria-hidden="true">${form.enabled ? "사용" : "미사용"}</span>
        </span>
      </div>
      ${isEdit ? html`<p class="rgr-flast">마지막 수정 · ${ruleLastEdit(rule).text}</p>` : ""}
    </div>`;

  const d = openDialog({
    width: REGRULE_WIDTH,
    panelClass: `${REGRULE_PANEL} rgr-form`,
    eyebrow: REGRULE_EYEBROW,
    title: isEdit ? "규칙 수정" : "규칙 추가",
    bodyClass: "rgr-fbody",
    body,
    hint: "",
    actions: html`${isEdit ? html`<button type="button" class="hm-btn rgr-delbtn" data-action="delete">규칙 삭제</button>` : ""}${dlgActions({ ok: "저장 전 확인" })}`,
    onClose,
  });
  const p = d.panel;
  const $ = (slot) => qs(p, `[data-slot='${slot}']`);
  const okBtn = qs(p, ".dlg-ft [data-action='ok']");
  const hintEl = $("dlghint");
  const sw = qs(p, "[data-action='use']");
  const ctl = {
    sido: qs(p, `#${id("sido")}`), fee: qs(p, `#${id("fee")}`), region: qs(p, `#${id("region")}`), notice: qs(p, `#${id("notice")}`),
  };
  CHIP_FIELDS.forEach((k) => { ctl[k] = qs(p, `#${id(k)}`); });
  const boxOf = (k) => qs(p, `[data-chipin='${k}']`);

  const draft = () => ({
    type: form.type, sido: form.sido,
    sidoKw: chipValues(boxOf("sidoKw")), regionKw: chipValues(boxOf("regionKw")),
    placeKw: chipValues(boxOf("placeKw")), allow: chipValues(boxOf("allow")),
    fee: form.fee, region: form.region, notice: form.notice, enabled: form.enabled,
  });

  /* 칸 하나 — 오류 줄(건드린 뒤부터 · 빈 칸이 아닌 오류는 바로) · 칸 표시 · 이유 잇기 · 도움말은 보일 때만 설명으로 */
  function syncField(k, err, first) {
    const show = !!err && (touched[k] || err.kind !== "required");
    const errEl = $(`${k}-err`);
    const helpEl = $(`${k}-help`);
    putText(errEl, show ? err.text : "");
    errEl.hidden = !show;
    helpEl.hidden = show;
    const input = ctl[k];
    const face = CHIP_FIELDS.includes(k) ? boxOf(k) : input;
    face.classList.toggle("is-bad", show);
    /* 푸터 이유를 먼저 잇고 오류 줄을 나중에 — 칩 칸은 .is-bad 가 입력이 아니라 상자에 붙어, 순서가 거꾸로면 둘째 호출이
       aria-invalid 를 false 로 되돌렸다(시군구 칸 실측) */
    linkReason(input, hintEl, show && !!first && first.field === k);
    linkReason(input, errEl, show);
    describe(input, helpEl.id, !show);
  }
  /* 칸 아래 경고 줄(시도 별칭 · 시군구) — 막지 않는다 · 칸 테두리는 그대로 */
  function syncWarn(k, list) {
    const el = $(`${k}-warn`);
    if (!el) return;
    const lines = list.flatMap((w) => ruleWarningText(w).lines);
    putHtml(el, lines.join("\n"), lines.length ? html`${icon("alert-circle", { size: 14 })}<span>${lines.map((l) => html`<span class="rgr-fwarn__l">${l}</span>`)}</span>` : "");
    describe(ctl[k], el.id, lines.length > 0);
  }
  /* 허용상품 — 지금 상품 목록에서 맞는 상품(칩마다 한 줄 · 0개 = 막음 · 너무 넓음 = 경고) */
  function syncMatches(chk) {
    const box = $("matches");
    const on_ = chk.rule.type === "allowlist" && chk.matches.length > 0;
    box.hidden = !on_;
    describe(ctl.allow, box.id, on_);
    if (!on_) return;
    const wide = new Map((chk.warnings.field.allow || []).map((w) => [w.word, w]));
    const rows = chk.matches.map((m) => {
      if (m.none) return { tone: "bad", word: m.word, text: "일치하는 상품 없음" };
      if (wide.has(m.word)) return { tone: "warn", word: m.word, text: ruleWarningText(wide.get(m.word)).lines[0] };
      return { tone: "ok", word: m.word, text: m.products.join(" · ") };
    });
    putHtml(box, JSON.stringify(rows), html`
      <p class="rgr-match__h">현재 상품 목록에서 일치하는 상품</p>
      <ul class="rgr-match__list">${rows.map((r) => html`<li class="rgr-match__r is-${r.tone}">
        ${icon(r.tone === "ok" ? "check" : r.tone === "bad" ? "x" : "alert-circle", { size: 14 })}
        <b class="rgr-match__w">${r.word}</b>${icon("arrow-right", { size: 14 })}<span class="sr-only">:</span>
        <span class="rgr-match__t">${r.text}</span></li>`)}</ul>`);
    /* 0개 맞는 글자 · 너무 긴 글자의 칩은 빨갛게 */
    const bad = new Set([...chk.matches.filter((m) => m.none).map((m) => m.word)]);
    qsa(boxOf("allow"), ".chipin__chip").forEach((c) => c.classList.toggle("is-bad", bad.has(c.dataset.v)));
  }
  /* 맨 위 상자 — 다른 규칙과의 관계(정보) · 경고(가림 · 겹침 · 결과 변화 · 포털) · 더하지 않는 거래처(정보) */
  function syncNotes(chk) {
    const r = chk.rule;
    const parts = [];
    const keys = [];
    /* '…에만 적용됩니다' 는 이 규칙이 실제로 적용될 때만 맞는 말이다 — 끈 작업본 · 배송 불가에 가려진 규칙 ·
       같은 단계에서 먼저 등록한 규칙과 겹치는 규칙(그쪽이 이긴다)이면 관계 상자를 세우지 않는다(겹침 · 가림 상자가 사실을 말한다) */
    const loses = chk.warnings.boxes.some((w) => w.kind === "hidden" || (w.kind === "overlap" && w.others.some((o) => o.earlier)));
    if (r.type === "allowlist" && r.enabled && !loses && !r.placeKw.length && r.sidoKw.length && r.regionKw.length) {
      const before = placeRulesBefore({ ...r, id: isEdit ? rule.id : "__draft" });
      if (before.length) {
        const lines = before.map((P) => `${firstMore(P.placeKw)} 주소에는 ‘${P.label}’ 규칙(${P.allow.join(" · ")})이 우선 적용됩니다.`);
        lines.push(`이 규칙은 그 밖의 ${r.regionKw[0]} 주소에만 적용됩니다.`);
        parts.push(ruleNote({ tone: "info", title: "다른 규칙과의 관계: 정상", lines }));
        keys.push(lines.join("|"));
      }
    }
    /* 결과 경고(가림 · 겹침 · 결과 변화 · 포털)는 '어디에 걸리는지' 가 정해진 뒤에만 — 시도 별칭 · 시군구가 비면 엔진은 '조건 없음'(전국)으로
       보아 빈 창을 열자마자 규칙 수십 건과 겹친다고 말했다(실측). 포털 경고는 허용상품을 하나 넣은 뒤부터. */
    const placed = r.sidoKw.length > 0 && r.regionKw.length > 0;
    const boxes = placed ? chk.warnings.boxes.filter((w) => w.kind !== "portal" || r.allow.length > 0) : [];
    if (boxes.length) {
      parts.push(warnBoxes(boxes));
      keys.push(boxes.map((w) => JSON.stringify(ruleWarningText(w))).join("|"));
    }
    if (r.type === "surcharge" && excluded > 0) { parts.push(excludedNote(excluded)); keys.push(`excl${excluded}`); }
    const el = $("notes");
    putHtml(el, keys.join("#"), parts.length ? html`${parts}` : "");
  }

  function sync() {
    const chk = regionRuleCheck(draft(), { exceptId: isEdit ? rule.id : null });
    const t = chk.rule.type;
    /* 종류에 따라 줄을 넣고 뺀다(hidden — 숨긴 줄의 칸에는 Tab 이 닿지 않는다) */
    $("kind-help").hidden = !!t;
    $("more").hidden = !t;
    FIELDS.forEach((k) => { const row = $(`row-${k}`); if (row) row.hidden = !t || !ROWS_OF[t].includes(k); });
    const first = chk.errors[0] || null;
    FIELDS.forEach((k) => syncField(k, chk.errors.find((e) => e.field === k) || null, first));
    /* 너무 긴 칩(한 값 20자 넘음)도 빨갛게 */
    CHIP_FIELDS.forEach((k) => {
      const long = new Set((chk.errors.find((e) => e.field === k && e.kind === "tooLong") || { words: [] }).words);
      if (k !== "allow") qsa(boxOf(k), ".chipin__chip").forEach((c) => c.classList.toggle("is-bad", long.has(c.dataset.v)));
    });
    syncWarn("sidoKw", chk.warnings.field.sidoKw || []);
    syncWarn("regionKw", chk.warnings.field.regionKw || []);
    syncMatches(chk);
    if (t === "allowlist") {
      const long = new Set((chk.errors.find((e) => e.field === "allow" && e.kind === "tooLong") || { words: [] }).words);
      qsa(boxOf("allow"), ".chipin__chip").forEach((c) => { if (long.has(c.dataset.v)) c.classList.add("is-bad"); });
    }
    syncNotes(chk);
    /* 글자 수 */
    [["notice", chk.lengths.notice, NOTICE_MAX], ["region", chk.lengths.region, REGION_NAME_MAX]].forEach(([k, len, max]) => {
      const c = $(`${k}-cnt`);
      putText(c, `${len}/${max}`);
      c.classList.toggle("is-over", len > max);
    });
    ctl.sido.classList.toggle("is-empty", !form.sido);
    /* 거래처에게 그대로 보이는 문장 — 미리보기는 입력을 따라 바뀌어 live 로 두지 않는다(입력마다 같은 글을 읽는다) */
    const pv = $("pv");
    putText(pv, chk.sentence || PV_EMPTY);
    pv.classList.toggle("is-empty", !chk.sentence);
    /* 푸터 — 막는 이유 하나(위 칸부터). 수정 창에서 바꾼 값이 없어도 잠그지 않는다(시안 edit-page · X-4 선례 —
       예전엔 열자마자 빨간 '수정한 내용이 없습니다' 로 잠가 오류처럼 보였다 · 그대로 저장하면 자료 층이 쓰지 않는다) */
    okBtn.disabled = !chk.ok;
    if (!chk.ok) d.setHint(chk.footer, true);
    else d.setHint("", false);
    return chk;
  }

  /* ── 입력 ── */
  bindRadioGroup(p, { item: "[data-kind]", selClass: "is-on", onPick: (el) => { form.type = el.dataset.kind; sync(); } });
  bindChipInputs(p, {
    onChange: (k, vals, how) => { if (how !== "add") touched[k] = true; sync(); },
    onBlur: (k) => { touched[k] = true; sync(); },
  });
  on(p, "change", "[data-f='sido']", (e, t) => { form.sido = t.value; touched.sido = true; sync(); });
  on(p, "focusout", "[data-f='sido']", () => { if (!touched.sido) { touched.sido = true; sync(); } });
  on(p, "input", "input[data-f], textarea[data-f]", (e, t) => {
    const k = t.dataset.f;
    form[k] = t.value;
    touched[k] = true;
    if (k === "notice") autosize(t);
    sync();
  });
  /* 떠날 때: 금액은 받은 값이면 '10,000' 꼴로 다시 쓰고(거부한 글자는 그대로 둔다 — 시안 err-fee-cases) · 글은 앞뒤 공백을 던다 */
  on(p, "focusout", "input[data-f], textarea[data-f]", (e, t) => {
    const k = t.dataset.f;
    touched[k] = true;
    if (k === "fee") {
      const f = parseFee(t.value);
      if (f.ok && t.value !== feeText(f.n)) { t.value = feeText(f.n); form.fee = t.value; }
    } else if (t.value.trim() !== t.value) {
      t.value = t.value.trim(); form[k] = t.value;
      if (k === "notice") autosize(t);
    }
    sync();
  });
  on(p, "click", "[data-action='use']", (e, t) => {
    form.enabled = !form.enabled;
    t.setAttribute("aria-checked", form.enabled ? "true" : "false");
    putText($("use-t"), form.enabled ? "사용" : "미사용");
    sync();
  });
  /* 누른 채 둔 Enter 의 자동 반복은 버린다 — 스위치는 반복마다 뒤집히고, '저장 전 확인' · '규칙 삭제' 는 반복마다 창을 다시 연다 */
  on(p, "keydown", "[data-action='use'], .dlg-ft [data-action='ok'], [data-action='delete'], [data-kind]", (e) => {
    if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
  });

  /* ── 저장 전 확인 → 규칙 저장 ── */
  on(p, "click", ".dlg-ft [data-action='ok']", () => {
    if (okBtn.disabled) return;
    const chk = sync();
    if (!chk.ok) return;
    /* 수정 창에서 바꾼 값이 없으면 확인 창을 띄우지 않고 쓰지 않은 채 닫는다(B2C 유입설정 주문경로 수정 창 선례 —
       예전엔 바뀐 것이 없는데도 '변경 내용 · …' 확인 창이 떴다) */
    if (isEdit && !chk.changed) { d.close(); return; }
    openSaveConfirm({
      id: isEdit ? rule.id : null,
      draft: draft(),
      save: () => (isEdit ? regionRuleUpdate(rule.id, draft()) : regionRuleAdd(draft())),
      onDone: (res) => {
        if (res.changed !== false && onSaved) onSaved({ rule: res.rule });
        d.close();
      },
      onInvalid: () => { FIELDS.forEach((k) => { touched[k] = true; }); sync(); },
    });
  });

  /* ── 규칙 삭제(수정 창만) — 공용 체크 게이트 위에 스택 · 쓰기는 확정하는 순간(guard) · 실패하면 그 창 안에서 말한다 ── */
  on(p, "click", "[data-action='delete']", () => {
    const info = regionRuleRemoveInfo(rule.id);
    if (!info) { if (onSaved) onSaved({ removed: true, id: rule.id }); d.close(); return; } // 그사이 지워졌다
    let removed = false;
    const dd = openDeleteConfirm({
      eyebrow: REGRULE_EYEBROW,
      title: "규칙 삭제",
      width: REGRULE_WIDTH,
      okLabel: "규칙 삭제",
      body: html`<div class="rgr-dbody">
        <div class="dlg-box dlg-box--err rgr-cfail" role="alert" data-slot="delfail" hidden></div>
        <p class="rgr-dtext">‘${info.rule.label}’ 규칙을 삭제합니다.</p>
        ${warnBoxes(info.warnings)}
        ${ruleNote({ tone: "danger", lines: ["삭제하면 복구할 수 없습니다. 잠시 제외하려면 삭제하지 말고 사용을 중지해 주세요."] })}
      </div>`,
      guard: (dd2) => {
        const res = regionRuleRemove(rule.id);
        if (res.ok || res.error === REGION_RULE_ERR.NOT_FOUND) { removed = true; return true; }
        const box = qs(dd2.panel, "[data-slot='delfail']");
        box.hidden = true;
        setHTML(box, html`<b class="dlg-box__t">삭제하지 못했습니다.</b><p class="dlg-box__b">브라우저 저장 공간이 부족합니다. 잠시 후 다시 삭제해 주세요.</p>`);
        requestAnimationFrame(() => { if (box.isConnected) { box.hidden = false; box.scrollIntoView({ block: "nearest" }); } });
        return false;
      },
      onConfirm: () => {
        if (!removed) return;
        if (onSaved) onSaved({ removed: true, id: rule.id });
        d.close();
      },
    });
    dd.panel.classList.add(REGRULE_PANEL);
  });

  /* 처음 모양 — 수정 창이면 안내 문구 칸 높이를 내용에 맞추고, 추가 창이면 첫 종류 칸에 초점(시안 add-kind · 공용 기본은 ✕) */
  autosize(ctl.notice);
  sync();
  if (!isEdit) { const b = qs(p, "[data-kind]"); if (b) b.focus(); }
  else requestAnimationFrame(() => { if (p.isConnected) autosize(ctl.notice); }); // 숨은 줄은 처음 잰 높이가 0 이라 보인 뒤 한 번 더
  return d;
}

/* ── 저장 전 확인 (X03-confirm · savefail) ─────────────────
   추가 · 수정 창 위에 스택된다(핸들을 담아 두지 않는다). '돌아가서 수정' · ✕ · ESC 는 이 창만 닫고 초점은 공용 셸이 '저장 전 확인' 으로 돌려준다.
   '규칙 저장' 은 이 창 안에서 쓴다 — 실패하면 창을 닫지 않고 맨 위 빨간 상자 + 주 버튼 '다시 저장'(시안 savefail — X-4 는 상자를 본문 끝에 두었다).
   성공이면 onDone(res) — 아래 창이 onSaved 를 부르고 두 창을 닫는다(이 창을 먼저 닫는다 — 아래 창을 먼저 닫으면 스택 순서가 엉킨다).
   바뀐 칸을 '전 → 뒤' 로 나열하지 않는다(시안에 없다) · 금액만 '10,000원 → 20,000원 · +10,000원 오름'. */
function openSaveConfirm({ id, draft, save, onDone, onInvalid }) {
  const conf = regionRuleConfirm(id, draft);
  const fc = conf.feeChange;
  const isFee = !!fc;
  const feeLine = !fc || fc.dir === "same"
    ? (fc ? html`<p class="rgr-chg__amt"><b class="rgr-chg__to">${wonText(fc.to)}</b></p>` : "")
    : fc.dir === "new"
      ? html`<p class="rgr-chg__amt"><b class="rgr-chg__to">${wonText(fc.to)}</b></p>`
      : html`<p class="rgr-chg__amt"><del class="rgr-chg__from">${wonText(fc.from)}</del>
          <span class="rgr-chg__arr">${icon("arrow-right", { size: 18 })}<span class="sr-only">에서</span></span>
          <b class="rgr-chg__to">${wonText(fc.to)}</b><span class="sr-only">으로 변경</span>
          <span class="rgr-chg__pill">${fc.pill}</span></p>`;
  const when = isFee
    ? "저장 후 신규 접수 주문과, 주문의 상품 · 배송지를 변경해 금액을 다시 계산할 때부터 적용됩니다. 이미 접수된 주문의 금액은 변경되지 않으며, 거래처에 별도로 안내하지 않습니다."
    : "저장 후 신규 접수 주문부터 적용됩니다. 이미 접수된 주문은 변경되지 않으며, 거래처에 별도로 안내하지 않습니다.";
  const d = openDialog({
    width: REGRULE_WIDTH,
    panelClass: REGRULE_PANEL,
    eyebrow: REGRULE_EYEBROW,
    title: "저장 전 확인",
    bodyClass: "rgr-dbody",
    body: html`
      <div class="dlg-box dlg-box--err rgr-cfail" role="alert" data-slot="fail" hidden></div>
      <div class="rgr-chg">
        <p class="rgr-chg__h">${conf.head}</p>
        ${feeLine}
        ${isFee ? html`<p class="rgr-chg__note">이 금액은 ${FEE_HELP}</p>` : ""}
      </div>
      <div class="rgr-fpv">
        <p class="rgr-fpv__h">${icon("eye", { size: 14 })}<span>거래처 화면에 표시되는 문구</span></p>
        <p class="rgr-fpv__b">${conf.sentence}</p>
      </div>
      ${warnBoxes(conf.warnings, { long: true })}
      ${conf.excluded && conf.excluded.count > 0 ? excludedNote(conf.excluded.count) : ""}
      ${ruleNote({ tone: "info", title: "적용 시점", lines: [when] })}`,
    hint: "",
    actions: dlgActions({ cancel: "돌아가서 수정", ok: "규칙 저장" }),
  });
  const p = d.panel;
  const okBtn = qs(p, "[data-action='ok']");
  function showFail(lead, rest, lock = false) {
    const box = qs(p, "[data-slot='fail']");
    box.hidden = true;
    setHTML(box, html`<b class="dlg-box__t">${lead}</b><p class="dlg-box__b">${rest}</p>`);
    /* 다시 실패해도 읽히게 한 프레임 뒤에 다시 보인다(role=alert 는 보이는 순간의 글을 읽는다) · 맨 위라 본문만 맨 위로 굴린다 */
    requestAnimationFrame(() => { if (p.isConnected) { box.hidden = false; box.scrollIntoView({ block: "nearest" }); } });
    if (lock) okBtn.disabled = true;
    else putText(okBtn, "다시 저장");
  }
  on(p, "click", "[data-action='ok']", () => {
    if (okBtn.disabled) return;
    const res = save();
    if (res.ok) { d.close(); onDone(res); return; }
    if (res.error === STORAGE_FULL) showFail("저장하지 못했습니다.", "입력한 내용은 유지됩니다. 잠시 후 다시 저장해 주세요.");
    else if (res.error === REGION_RULE_ERR.NOT_FOUND) showFail("저장하지 못했습니다.", "그사이 이 규칙이 삭제되었습니다. 창을 닫고 목록을 확인해 주세요.", true);
    else { d.close(); if (onInvalid) onInvalid(); } // 검사가 그사이 달라졌다 — 아래 창이 칸 오류로 말한다
  });
  on(p, "keydown", "[data-action='ok']", (e) => { if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault(); });
  return d;
}
