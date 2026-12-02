/* ============================================================
   b2c-channel-dialogs.js — 'B2C 유입설정'(#/admin/b2c-channels · 시안 X-4)의 작은 창.
   모두 공용 작은 창 규격(util/dialog.js `openDialog` · `.dlg-*`)이고 폭은 시안대로 520 이다.
   창은 document.body 에 붙어 화면 스코프(.page-b2cch)가 닿지 않는다 — 이 창들에만 쓰는 조각은
   패널 클래스 `modal-panel--b2cch` 스코프로 css/pages/admin-b2c-channels.css 에 둔다.

   - openChannelForm(o)          추가 · 수정 창(X04-add-empty · edit · longname · ch-pick · err-* · savefail — 매출 채널을 바꾼 저장은 확인 창을 위에 스택)
   - openChannelOffConfirm(o)    사용 끄기 확인(X04-off-confirm)
   - openChannelDeleteConfirm(o) 삭제 확인(X04-del-ok — 공용 openDeleteConfirm 의 체크 게이트)
   - openChannelDeleteBlocked(o) 삭제할 수 없음 안내(X04-del-no) — "'사용 안 함'으로 변경" 은 끄기 확인으로 잇는다

   ⚠️ 창이 쓰기를 하지 않는다(추가 · 수정 창만 예외 — 그 창은 자기 저장을 하고 onSaved 로 알린다). 확인 창은 확인만 받고
      쓰기 · 토스트 · 표 갱신은 화면(admin-b2c-channels.js)이 한다 — 실패했을 때 표를 되돌릴 수 있는 쪽이 화면이다.
   ⚠️ 스택될 수 있으니(추가 · 수정 창 위의 매출 채널 확인 등) 핸들을 화면의 단일 슬롯에 담지 말 것(CLAUDE.md).
   ============================================================ */
import { html, on, qs, setHTML } from "../dom.js";
import { icon } from "../icons.js";
import { openDialog, dlgActions, dlgRule, dlgRow, dlgPick, bindPick, linkReason, openDeleteConfirm } from "./dialog.js";
import {
  b2cChannelCheck, b2cChannelAdd, b2cChannelUpdate, b2cChannelOrderCount, b2cSalesChannelImpact, salesChannelOptions,
  B2C_CHANNEL_NAME_MAX, B2C_CHANNEL_DESC_MAX, B2C_CHANNEL_ERR, STORAGE_FULL,
} from "../data/b2c-channels.js";

/** 이 화면 작은 창의 패널 클래스 — 창 전용 CSS 는 이 스코프 아래에 둔다(추가 · 수정 창도 같은 이름을 쓸 것). */
export const B2CCH_PANEL = "modal-panel--b2cch";
const EYEBROW = "B2C 유입설정";
const WIDTH = 520;

/** 안내 면 한 줄(아이콘 + 글) — 시안의 파란 정보 면 · 빨간 경고 면. */
const note = (text, tone = "info") => html`
  <div class="b2cch-dnote ${tone === "danger" ? "b2cch-dnote--danger" : ""}">
    ${icon(tone === "danger" ? "alert-circle" : "info", { size: 16 })}
    <span>${text}</span>
  </div>`;

/* ── 추가 · 수정 창 (X04-add-empty · edit · longname · ch-pick · err-* · savefail) ──
   약속(화면 admin-b2c-channels.js 가 이렇게 부른다):
     openChannelForm({ channel, onSaved, onClose })
       channel   null 이면 추가, 주문경로 객체(b2cChannelList 의 한 줄)면 수정
       onSaved(saved)  저장에 성공했을 때 **창을 닫기 전에** 한 번 부른다 — saved = b2cChannelAdd/Update 결과의 channel.
                       화면이 표를 다시 그리고 토스트 '주문경로를 저장했습니다.' 를 띄운다(창은 토스트를 띄우지 않는다).
       onClose()  창이 닫히고 공용 셸이 연 버튼으로 초점을 돌려준 **뒤** 부른다(✕ · 취소 · ESC · 저장 모두).
                  화면이 그때 초점을 바로잡는다(연 버튼이 다시 그려졌으면 같은 줄의 같은 버튼 · 새 줄이면 그 줄의 '수정').
     돌려주는 값: openDialog 의 핸들({ panel, close, setHint }) — 화면은 이 값을 담아 두지 않는다(스택될 수 있다).

   모양은 공용 규격이다(dlgRule · dlgRow · .ord-in · dlgPick + bindPick · .pf-set + .toggle · .dlg-box--err) — 시안의 세로 쌓기 줄 ·
   테두리 입력 · 인디고 버튼은 옮기지 않았다(브리프 0절 1). 글자 수 · 도움말 · 오류 줄은 값 칸 안(입력 아래 한 줄)에 둔다.
   ⚠️ 입력 중에는 창을 다시 그리지 않는다 — 글자 수 · 오류 줄 · 칸 표시 · 푸터 힌트 · 버튼 잠금 · 안내 · 미리보기만 제자리에서(sync).
   ⚠️ maxlength 를 걸지 않는다(시안 22/20 · 34/30 상태 — 넘치게 입력되고 저장을 막는다).
   검사는 자료 층 b2cChannelCheck 하나다(같은 이름 · 글자 수 · 앞뒤 공백 · 위 칸부터 순서). 화면 글은 여기서 짓는다. */

/** 칸 오류 줄의 글(시안 err-*) · 푸터가 말하는 이유(위 칸부터 첫 오류 하나). */
const FIELD_MSG = {
  "name:required": "주문경로 이름을 입력해 주세요.",
  "name:tooLong": `이름은 ${B2C_CHANNEL_NAME_MAX}자까지 입력할 수 있습니다.`,
  "name:taken": "같은 이름의 주문경로가 이미 있습니다.",
  "description:tooLong": `설명은 ${B2C_CHANNEL_DESC_MAX}자까지 입력할 수 있습니다.`,
};
const FOOT_MSG = {
  "name:required": "이름을 입력하면 저장할 수 있습니다.",
  "name:tooLong": `이름을 ${B2C_CHANNEL_NAME_MAX}자 안으로 줄이면 저장할 수 있습니다.`,
  "name:taken": "다른 이름으로 변경하면 저장할 수 있습니다.", // 시안 '바꾸면' → 화면 글 규칙 ③
  "description:tooLong": `설명을 ${B2C_CHANNEL_DESC_MAX}자 안으로 줄이면 저장할 수 있습니다.`,
};
const FOOT_EMPTY = "주문경로 이름을 입력해 주세요."; // 추가 창을 막 열었을 때(아직 칸을 건드리지 않음 — 시안 add-empty)
const FOOT_SC = "저장하면 매출 채널 변경을 한 번 더 확인합니다."; // 시안 ch-pick
const NONE = "none"; // '없음' 줄의 data-pickrow 값(salesChannel null)

/* 긴 이름 미리보기의 판정(시안 longname · 브리프 '이름이 길어 B2C 주문관리 목록 첫 칸(108px)에서 말줄임될 때').
   기준은 글자 수가 아니라 **글자 폭**이다 — 미리보기 견본 칸(108px · 테두리 1 · 좌우 여백 8 → 글 자리 90px · 13px/600)에
   그 이름을 그렸을 때 넘치는지를 캔버스로 잰다(견본이 숨어 있어도 잴 수 있다 · 글꼴은 견본 칸의 계산된 글꼴).
   B2C 주문관리 목록의 주문경로 칸도 폭 108px 이다(admin-b2c.js) — 견본은 시안이 정한 모양이라 그 칸과 글꼴이 같지는 않다. */
const LIST_TEXT_W = 108 - 2 - 16;
let measureCtx = null;
function textWidth(text, fontEl) {
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  const cs = getComputedStyle(fontEl);
  measureCtx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  return measureCtx.measureText(text).width;
}
const LINES_WORD = ["", "한 줄로", "두 줄로", "세 줄로", "네 줄로"];

let formSeq = 0;

export function openChannelForm({ channel = null, onSaved, onClose } = {}) {
  const isEdit = !!channel;
  const n = ++formSeq;
  const ID = { name: `b2cch-f${n}-name`, desc: `b2cch-f${n}-desc`, help: `b2cch-f${n}-nhelp`, dhelp: `b2cch-f${n}-dhelp`, sc: `b2cch-f${n}-sc` };
  const orig = isEdit
    ? { name: channel.name, description: channel.description || "", salesChannel: channel.salesChannel || null, enabled: !!channel.enabled }
    : { name: "", description: "", salesChannel: null, enabled: true };
  const form = { ...orig };
  const touched = { name: false, description: false };
  const orders = isEdit ? b2cChannelOrderCount(channel.id) : 0; // 이름 변경 안내 · 매출 채널 확인의 건수(창을 연 때 — 열어 둔 사이 B2C 주문은 이 창 밖에서 생기지 않는다)
  let failed = false; // 저장 실패 뒤 — 주 버튼 '다시 저장'
  const scOpts = salesChannelOptions();
  /* 지금 값이 목록에 없는 채널이면(값이 줄었을 때) 그 줄도 남겨 둔다 — 조용히 '없음' 으로 바꾸지 않는다(담당자 '목록에 없음' 선례). */
  if (form.salesChannel && !scOpts.includes(form.salesChannel)) scOpts.push(form.salesChannel);

  const check = () => b2cChannelCheck(
    { name: form.name, description: form.description, salesChannel: form.salesChannel },
    { exceptId: isEdit ? channel.id : null },
  );
  const scChanged = () => isEdit && (form.salesChannel || null) !== orig.salesChannel;

  const fld = (k, { id, helpId, help, ph, value, max }) => html`
    <div class="b2cch-fld">
      <input class="ord-in" id="${id}" data-f="${k}" type="text" value="${value}" placeholder="${ph}"
             autocomplete="off" aria-describedby="${helpId}" />
      <div class="b2cch-fld__meta">
        <span class="b2cch-fld__help" id="${helpId}" data-slot="${k}-help">${help}</span>
        <span class="b2cch-fld__err" role="alert" data-slot="${k}-err" hidden></span>
        <span class="b2cch-fld__cnt" data-slot="${k}-cnt">0/${max}</span>
      </div>
    </div>`;

  const body = html`
    ${dlgRule({ t: "기본 정보", cap: "이름은 필수입니다" })}
    <div class="b2cch-frows">
      ${dlgRow({
        k: "이름", req: true, htmlFor: ID.name, top: true,
        v: fld("name", { id: ID.name, helpId: ID.help, help: "B2C 주문 목록과 주문 등록 카드에 그대로 보입니다.", ph: "예) 예시몰A", value: form.name, max: B2C_CHANNEL_NAME_MAX }),
      })}
      <div class="b2cch-fextra" data-slot="rename" hidden></div>
      <div class="b2cch-pv" data-slot="preview" hidden>
        <span class="b2cch-pv__h">다른 화면에서 보이는 모습</span>
        <div class="b2cch-pv__r">
          <span class="b2cch-pv__k">B2C 주문 목록 첫 칸</span>
          <span class="b2cch-pv__list" data-slot="pv-list" aria-hidden="true"></span>
          <span class="b2cch-pv__t is-warn">말줄임됩니다</span>
        </div>
        <div class="b2cch-pv__r">
          <span class="b2cch-pv__k">주문 등록 카드</span>
          <span class="b2cch-pv__card" data-slot="pv-card" aria-hidden="true"></span>
          <span class="b2cch-pv__t" data-slot="pv-lines"></span>
        </div>
      </div>
      ${dlgRow({
        k: html`설명 <span class="b2cch-opt">(선택)</span>`, htmlFor: ID.desc, top: true,
        v: fld("description", { id: ID.desc, helpId: ID.dhelp, help: "주문 등록 창 주문경로 카드의 둘째 줄에 보입니다.", ph: "예) 쇼핑몰 주문", value: form.description, max: B2C_CHANNEL_DESC_MAX }),
      })}
    </div>
    ${dlgRule({ t: "매출 채널 · 사용", cap: "대시보드 집계와 주문 등록에 쓰입니다" })}
    <div class="b2cch-scf">
      <span class="b2cch-scf__k" id="${ID.sc}">이어진 매출 채널</span>
      <div class="b2cch-picks" role="radiogroup" aria-labelledby="${ID.sc}">
        ${dlgPick({ v: NONE, name: "없음", sub: "이 주문경로의 B2C 주문은 대시보드 ‘B2C 매출’에 포함됩니다.", sel: !form.salesChannel })}
        ${scOpts.map((ch) => dlgPick({ v: ch, name: ch, sub: `대시보드 ‘${ch}’ 매출에 포함되고 B2C 매출에서는 제외됩니다.`, sel: form.salesChannel === ch }))}
      </div>
      <p class="b2cch-scf__note">매출 채널을 선택하면 이 주문경로로 접수된 B2C 주문이 대시보드에서 그 채널 매출에 포함되고 B2C 매출에서는 제외됩니다. 거래처 정보의 매출 채널과는 다른 값입니다.</p>
    </div>
    <div class="pf-set b2cch-use-set">
      <span class="pf-set__l">
        <b>사용</b>
        <span>끄면 B2C 주문 등록에서 선택할 수 없습니다.</span>
      </span>
      <span class="b2cch-dsw">
        <button type="button" class="toggle" role="switch" data-action="use"
                aria-checked="${form.enabled ? "true" : "false"}" aria-label="${form.name.trim() || "주문경로"} 사용"><span class="toggle__knob"></span></button>
        <span class="b2cch-dsw__t" data-slot="use-t" aria-hidden="true">${form.enabled ? "사용" : "사용 안 함"}</span>
      </span>
    </div>
    <div class="dlg-box dlg-box--err b2cch-fail" role="alert" data-slot="fail" hidden></div>`;

  const d = openDialog({
    width: WIDTH,
    panelClass: `${B2CCH_PANEL} b2cch-form`,
    eyebrow: EYEBROW,
    title: isEdit ? "주문경로 수정" : "주문경로 추가",
    bodyClass: "dlg-body--sections",
    body,
    hint: "",
    actions: dlgActions({ ok: "저장" }),
    onClose,
  });
  const p = d.panel;
  const $ = (slot) => qs(p, `[data-slot='${slot}']`);
  const inName = qs(p, `#${ID.name}`);
  const inDesc = qs(p, `#${ID.desc}`);
  const okBtn = qs(p, "[data-action='ok']");
  const hintEl = $("dlghint");
  const sw = qs(p, "[data-action='use']");

  /* 글이 바뀔 때만 쓴다 — role=alert 줄을 같은 글로 다시 쓰면 한 글자 칠 때마다 같은 문장을 되풀이해 읽는다. */
  const put = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };

  function syncField(k, input, len, max, err, firstErr) {
    const show = !!err && (touched[k] || err.kind !== "required");
    const msg = show ? FIELD_MSG[`${k}:${err.kind}`] || "" : "";
    const errEl = $(`${k}-err`);
    const helpEl = $(`${k}-help`);
    put(errEl, msg);
    errEl.hidden = !show;
    helpEl.hidden = show; /* 오류가 서면 도움말 자리를 오류 줄이 대신한다(시안) */
    input.classList.toggle("is-bad", show);
    const cnt = $(`${k}-cnt`);
    put(cnt, `${len}/${max}`);
    cnt.classList.toggle("is-over", len > max);
    /* 칸에 이유를 잇는다 — 칸 아래 오류 줄 + (그 칸이 첫 오류이고 오류 줄이 보일 때만) 푸터 이유.
       보이지 않는 오류(아직 건드리지 않은 빈 이름)로 칸을 aria-invalid 로 만들지 않는다 — 빈 창을 열자마자 '잘못된 입력' 이라 읽혔다. */
    linkReason(input, errEl, show);
    linkReason(input, hintEl, show && !!firstErr && firstErr.field === k);
    /* 도움말은 보일 때만 설명으로 잇는다 — hidden 이어도 aria-describedby 는 읽혀 '도움말 + 오류' 가 함께 들렸다 */
    describe(input, helpEl.id, !show);
  }
  /** aria-describedby 에 id 하나를 넣고 뺀다(aria-invalid 는 건드리지 않는다 — 그건 linkReason 몫). */
  function describe(field, id, on_) {
    const ids = (field.getAttribute("aria-describedby") || "").split(/\s+/).filter((x) => x && x !== id);
    if (on_) ids.unshift(id);
    if (ids.length) field.setAttribute("aria-describedby", ids.join(" "));
    else field.removeAttribute("aria-describedby");
  }

  function syncRename(chk) {
    const box = $("rename");
    const on_ = isEdit && orders > 0 && !!chk.name && chk.name !== orig.name.trim();
    if (on_) {
      const text = `이름을 변경하면 이미 접수된 주문 ${orders}건에도 새 이름이 표기됩니다.`;
      if (box.textContent.trim() !== text) setHTML(box, note(text));
    }
    box.hidden = !on_;
  }

  function syncPreview(chk) {
    const box = $("preview");
    const listEl = $("pv-list");
    const show = !!chk.name && textWidth(chk.name, listEl) > LIST_TEXT_W;
    if (show) {
      put(listEl, chk.name);
      put($("pv-card"), chk.name);
    }
    box.hidden = !show;
    if (show) {
      /* 카드 견본은 보일 때 실제로 그려진 줄 수를 잰다(낱말 단위 줄바꿈이라 폭 계산으로는 맞지 않는다). */
      const card = $("pv-card");
      const cs = getComputedStyle(card);
      const lh = parseFloat(cs.lineHeight) || 17.55;
      const lines = Math.max(1, Math.round((card.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh));
      put($("pv-lines"), `${LINES_WORD[lines] || `${lines}줄로`} 보입니다`);
    }
  }

  function sync() {
    const chk = check();
    const first = chk.errors[0] || null;
    const errOf = (f) => chk.errors.find((e) => e.field === f) || null;
    syncField("name", inName, chk.nameLen, B2C_CHANNEL_NAME_MAX, errOf("name"), first);
    syncField("description", inDesc, chk.descLen, B2C_CHANNEL_DESC_MAX, errOf("description"), first);
    syncRename(chk);
    syncPreview(chk);
    okBtn.disabled = !chk.ok;
    /* 버튼만 흐려 두지 않는다 — 왜 못 누르는지 푸터가 말한다(위 칸부터 첫 오류 하나). */
    if (first) {
      const untouchedEmpty = first.kind === "required" && !touched.name;
      d.setHint(untouchedEmpty ? FOOT_EMPTY : FOOT_MSG[`${first.field}:${first.kind}`] || "저장할 수 없습니다.", true);
    } else {
      d.setHint(scChanged() ? FOOT_SC : "", false);
    }
    sw.setAttribute("aria-label", `${chk.name || "주문경로"} 사용`);
    return chk;
  }

  on(p, "input", "[data-f]", (e, t) => {
    const k = t.dataset.f;
    form[k] = t.value;
    touched[k] = true;
    sync();
  });
  /* 떠날 때 앞뒤 공백을 덜어 칸도 저장될 값과 맞춘다(입력 중에 덜면 커서가 튄다 — 담당자 이름 선례). */
  on(p, "focusout", "[data-f]", (e, t) => {
    const v = t.value.trim();
    if (v !== t.value) { t.value = v; form[t.dataset.f] = v; sync(); }
  });

  bindPick(p, (v) => {
    form.salesChannel = v === NONE ? null : v;
    sync();
  });

  on(p, "click", "[data-action='use']", (e, t) => {
    form.enabled = !form.enabled;
    t.setAttribute("aria-checked", form.enabled ? "true" : "false");
    put($("use-t"), form.enabled ? "사용" : "사용 안 함");
  });
  /* 누른 채 둔 Enter 의 자동 반복은 버린다 — 스위치는 반복마다 켜졌다 꺼졌다 하고, 저장 실패 뒤 '다시 저장' 은 반복마다 다시 쓴다. */
  on(p, "keydown", "[data-action='use'], [data-action='ok']", (e) => {
    if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
  });

  function showFail(lead, rest) {
    const box = $("fail");
    box.hidden = true;
    setHTML(box, html`<b class="dlg-box__t">${lead}</b><p class="dlg-box__b">${rest}</p>`);
    /* 다시 실패해도 읽히게 한 프레임 뒤에 다시 보인다(role=alert 는 보이는 순간의 글을 읽는다). */
    requestAnimationFrame(() => {
      if (!p.isConnected) return;
      box.hidden = false;
      /* 상자는 본문 맨 끝이라 짧은 화면(1280x720)에서는 굴러야 보인다 — 본문 칸만 굴려 보이게 한다(초점은 '다시 저장' 그대로). */
      box.scrollIntoView({ block: "nearest" });
    });
    failed = true;
    put(okBtn, "다시 저장");
  }

  function doSave() {
    const chk = sync();
    if (!chk.ok) return;
    const payload = { name: chk.name, description: chk.description, enabled: form.enabled, salesChannel: form.salesChannel || null };
    const res = isEdit ? b2cChannelUpdate(channel.id, payload) : b2cChannelAdd(payload);
    if (!res.ok) {
      if (res.error === STORAGE_FULL) {
        showFail("저장하지 못했습니다.", "입력한 내용은 그대로 있습니다. 잠시 후 다시 저장해 주세요.");
      } else if (res.error === B2C_CHANNEL_ERR.NOT_FOUND) {
        showFail("저장하지 못했습니다.", "그사이 이 주문경로가 삭제되었습니다. 창을 닫고 목록을 확인해 주세요.");
      } else {
        /* 창을 연 사이 같은 이름이 생긴 경우 등 — 칸 오류로 말한다(검사는 다시 돌려 위 칸부터) */
        touched.name = true; touched.description = true;
        sync();
      }
      return;
    }
    if (failed) $("fail").hidden = true;
    if (onSaved) onSaved(res.channel);
    d.close();
  }

  on(p, "click", "[data-action='ok']", () => {
    if (okBtn.disabled) return;
    const chk = sync();
    if (!chk.ok) return;
    if (scChanged()) {
      /* 이어진 매출 채널을 바꾼 저장은 한 번 더 묻는다(시안 ch-to-goi · ch-to-none) — 이 창 위에 스택. 취소하면 이 창 · 입력이 그대로이고
         초점은 공용 셸이 연 버튼(저장)으로 돌려준다. 주문이 0건이어도 묻는다(앞으로의 주문이 달라진다 — 브리프). */
      openSalesChannelConfirm({
        name: chk.name,
        impact: b2cSalesChannelImpact(channel.id, form.salesChannel),
        onConfirm: doSave,
      });
      return;
    }
    doSave();
  });

  sync();
  return d;
}

/* ── 매출 채널 변경 확인 (X04-ch-to-goi · ch-to-none) ──────
   추가 · 수정 창 위에 스택된다(핸들을 담아 두지 않는다). onConfirm() 은 이 창을 닫은 **뒤** 부른다(초점이 아래 창 '저장' 으로 돌아온 다음 —
   저장이 실패하면 아래 창이 그 자리에서 실패 상자를 보인다).
   요약 두 칸은 시안 순서 그대로 [B2C 매출][‘채널’ 매출] · 값은 −N / +N(유니코드 빼기). 0건이면 '0건 · 변경 없음'. */
function openSalesChannelConfirm({ name, impact, onConfirm }) {
  const { from, to, orders } = impact;
  const label = (ch) => (ch ? `‘${ch}’ 매출` : "B2C 매출");
  const word = (ch) => ch || "없음";
  /* 화면낭독기용 조사 '로/으로' — 낱말은 사람이 입력한 글자가 아니라 정해진 값('없음' · 거래처 매출 채널 목록)이다. */
  const ro = (w) => {
    const c = w.charCodeAt(w.length - 1) - 0xac00;
    const jong = c >= 0 && c < 11172 ? c % 28 : 0;
    return jong === 0 || jong === 8 ? "로" : "으로";
  };
  /* 칸: B2C 매출이 먼저, 그다음 채널(옛 → 새). 각 칸에서 그 주문들이 빠지는지(−) 들어오는지(+). */
  const cells = [];
  if (!from || !to) cells.push({ ch: null, sign: from ? +1 : -1 });
  if (from) cells.push({ ch: from, sign: -1 });
  if (to) cells.push({ ch: to, sign: +1 });
  const cellHtml = ({ ch, sign }) => html`
    <div class="b2cch-imp__c">
      <span class="b2cch-imp__k">대시보드 · ${label(ch)}</span>
      <b class="b2cch-imp__v">${orders ? `${sign < 0 ? "−" : "+"}${orders}건` : "0건"}</b>
      <span class="b2cch-imp__s">${orders ? (sign < 0 ? "줄어듭니다" : "늘어납니다") : "변경 없음"}</span>
    </div>`;
  const text = orders
    ? `이 주문경로로 접수된 B2C 주문 ${orders}건이 대시보드에서 ${label(from)}이 아니라 ${label(to)}에 포함됩니다. 지난달 숫자도 함께 변경됩니다.`
    : `이 주문경로로 접수된 B2C 주문은 아직 없습니다. 앞으로 접수되는 주문은 대시보드에서 ${label(from)}이 아니라 ${label(to)}에 포함됩니다.`;
  let go = false;
  const d = openDialog({
    width: WIDTH,
    panelClass: B2CCH_PANEL,
    eyebrow: EYEBROW,
    title: "매출 채널 변경",
    bodyClass: "b2cch-dbody",
    body: html`
      <div class="b2cch-imp__line">
        <span class="b2cch-imp__lk">이어진 매출 채널</span>
        <span class="b2cch-pill">${word(from)}</span>
        <span class="b2cch-imp__arr">${icon("arrow-right", { size: 18 })}<span class="sr-only">에서</span></span>
        <span class="b2cch-pill b2cch-pill--new">${word(to)}</span><span class="sr-only">${ro(word(to))} 변경</span>
      </div>
      <div class="b2cch-imp">${cells.map(cellHtml)}</div>
      <p class="b2cch-dtext">${text}</p>`,
    hint: html`‘${name}’ 주문경로`,
    actions: dlgActions({ ok: "매출 채널 변경" }),
    onClose: () => { if (go && onConfirm) { go = false; onConfirm(); } },
  });
  on(d.panel, "click", "[data-action='ok']", () => { go = true; d.close(); });
  on(d.panel, "keydown", "[data-action='ok']", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  return d;
}

/* ── 사용 끄기 확인 (X04-off-confirm) ─────────────────────
   onConfirm() 은 창을 닫은 **뒤** 부른다(공용 셸이 연 스위치로 초점을 돌려준 다음 — 화면이 그 스위치만 고친다).
   시안의 파란 안내 '이어진 매출 채널은 그대로 두며 …' 는 이어진 매출 채널이 있는 주문경로에서만 보인다
   (없는 주문경로에서는 말할 채널이 없다 — 시안 대상 줄은 채널이 없는데도 보였다 · 구현 판단). */
export function openChannelOffConfirm({ channel, onConfirm, onClose } = {}) {
  const d = openDialog({
    width: WIDTH,
    panelClass: B2CCH_PANEL,
    eyebrow: EYEBROW,
    title: "주문경로 사용 안 함",
    bodyClass: "b2cch-dbody",
    body: html`
      <p class="b2cch-dtext">이 주문경로를 ‘사용 안 함’으로 변경하면 B2C 주문 등록에서 선택할 수 없습니다. 지난 주문의 주문경로 표기는 그대로 남습니다.</p>
      ${channel.salesChannel
        ? note(html`이어진 매출 채널(‘${channel.salesChannel}’)은 그대로 두며, 지난 주문은 계속 그 채널 매출에 포함됩니다.`)
        : ""}`,
    hint: html`‘${channel.name}’ 주문경로`,
    actions: dlgActions({ ok: "‘사용 안 함’으로 변경" }),
    onClose,
  });
  on(d.panel, "click", "[data-action='ok']", () => { d.close(); if (onConfirm) onConfirm(); });
  return d;
}

/* ── 삭제 확인 (X04-del-ok) ───────────────────────────────
   공용 openDeleteConfirm(체크 게이트 · 빨간 '주문경로 삭제')에 시안 글을 싣는다. 시안에는 체크가 없지만 브리프가 공용을 쓰라고
   정했다(되돌릴 수 없는 삭제는 이 앱에서 늘 체크를 지난다).
   guard() → false 면 창을 닫지 않고 onConfirm 도 부르지 않는다(확정하는 순간 다시 센다 — 화면이 넘긴다). */
export function openChannelDeleteConfirm({ channel, guard, onConfirm, onClose } = {}) {
  const d = openDeleteConfirm({
    eyebrow: EYEBROW,
    title: "주문경로 삭제",
    width: WIDTH,
    body: html`
      <p class="dlg-desc b2cch-dtext">‘${channel.name}’ 주문경로를 삭제합니다. 한 번도 쓰이지 않은 주문경로입니다.</p>
      <div class="b2cch-dgap">${note("삭제하면 되돌릴 수 없습니다.", "danger")}</div>`,
    okLabel: "주문경로 삭제",
    guard,
    onConfirm,
    onClose,
  });
  d.panel.classList.add(B2CCH_PANEL); // openDeleteConfirm 은 panelClass 를 받지 않는다 — 이 창 조각(글 · 빨간 면)의 스코프
  return d;
}

/* ── 삭제할 수 없음 (X04-del-no) ──────────────────────────
   주문에 쓰인 주문경로(명세 409 B2C_CHANNEL_IN_USE 의 데모 대역). orders = 그 주문경로의 주문 수(취소 포함).
   "‘사용 안 함’으로 변경" 은 이 창을 닫고 onTurnOff() 를 부른다 — 화면이 사용 끄기 확인 창을 연다(바로 끄지 않는다).
   이미 꺼진 주문경로면 그 버튼을 빼고 '닫기' 하나만 둔다(시안에 없는 상태 · 브리프). */
export function openChannelDeleteBlocked({ channel, orders, onTurnOff, onClose } = {}) {
  const canOff = !!channel.enabled;
  let next = null; // 닫힌 뒤 할 일 — 끄기 확인은 이 창의 onClose(초점 복원) 뒤에 연다
  const d = openDialog({
    width: WIDTH,
    panelClass: B2CCH_PANEL,
    eyebrow: EYEBROW,
    title: "삭제할 수 없는 주문경로",
    bodyClass: "b2cch-dbody",
    body: html`
      <p class="b2cch-dtext">이 주문경로로 접수된 주문이 ${orders}건 있어 삭제할 수 없습니다. ${canOff
        ? "‘사용 안 함’으로 변경할 수 있습니다."
        : "이미 ‘사용 안 함’ 상태입니다."}</p>
      <div class="b2cch-dsum">
        <b class="b2cch-dsum__n">${channel.name}</b>
        <span class="b2cch-dsum__v">접수된 주문 ${orders}건</span>
      </div>`,
    actions: canOff
      ? dlgActions({ cancel: "닫기", ok: "‘사용 안 함’으로 변경" })
      : html`<button class="hm-btn hm-btn--secondary" data-action="close">닫기</button>`,
    onClose: () => {
      if (onClose) onClose();
      if (next) { const f = next; next = null; f(); }
    },
  });
  if (canOff) {
    on(d.panel, "click", "[data-action='ok']", () => { next = onTurnOff || null; d.close(); });
  }
  return d; // '닫기' · ✕ · ESC 는 공용 셸이 위임받아 처리한다
}
