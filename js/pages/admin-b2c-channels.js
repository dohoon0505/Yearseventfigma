/* ============================================================
   admin-b2c-channels.js — B2C 영역 > B2C 유입설정(#/admin/b2c-channels · 시안 X-4 · 명세 5.6a · 6.4 '주문경로 목록')
   B2C 주문을 등록할 때 고르는 **주문경로 목록**을 관리한다(추가 · 수정 · 사용 켜고 끄기 · 순서 · 삭제).
   목록의 순서가 곧 B2C 주문 등록 창 1단계 주문경로 카드의 순서이고, '사용' 인 것만 카드로 나온다.
   읽기 · 쓰기는 data/b2c-channels.js 만 부른다(store 를 직접 부르지 않는다).

   저장 방식(시안): 사용 끄기 = 확인 창을 지나 바로 저장 · 켜기 = 바로 저장 + 토스트 · 순서 = 바로 저장 ·
   추가 · 수정 = 작은 창의 저장(util/b2c-channel-dialogs.js openChannelForm) → 토스트 '주문경로를 저장했습니다.' · 새 줄은 맨 끝.
   바로 저장이 실패하면(브라우저 저장 공간) 표를 바꾸지 않고 경고 토스트(자료 층이 이미 되돌렸다).

   ⚠️ 스위치 · 순서 조작 때 표를 통째로 다시 그리지 않는다 — 그 줄의 aria-checked · 글자 · 클래스와 개수 줄 · 띠만 고친다.
      순서는 **옮겨지는 이웃 줄**을 DOM 에서 옮긴다(초점을 쥔 줄을 떼면 초점이 body 로 빠진다).
      표를 다시 그리는 것은 줄 수가 바뀔 때(추가 · 삭제)와 수정 저장 뒤뿐이고, 그때는 초점을 잃었을 때만 같은 줄 · 같은 버튼으로 돌려준다.
   ⚠️ 줄 버튼(위 · 아래 · 스위치 · 손잡이 · 수정 · 삭제)의 반복 Enter(e.repeat)는 버린다 — 위 · 아래는 초점이 옮겨 간 줄의 같은 버튼에
      남아 꾹 누르면 줄이 끝까지 가고, 스위치는 켬 · 끔이 되풀이된다(담당자 설정 토글과 같은 처리).
   순서 옮기기 모드(시안 X04-reorder): 손잡이는 진짜 버튼이다 — Enter · Space · 클릭으로 집고 ↑ ↓ 로 옮기고 Enter(또는 손잡이 다시 누름)로
   놓으면 저장, Esc 로 취소(집기 전 순서로). 초점이 손잡이를 떠나도 취소다. 마우스 끌기는 넣지 않았다(이 코드에 끌기 부품이 없다 — 브리프).
   보기 전용(최고관리자가 아닌 직원 — 시안 X04-readonly)은 데모에 그 로그인이 없어 만들지 않았다(브리프).
   페이지 규약: mount(root, { nav }) → cleanup.
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { makeToast } from "../toast.js";
import { icon } from "../icons.js";
import { pageTitle, tableGrid } from "../ui.js";
import {
  b2cChannelList, b2cChannelById, b2cChannelSummary, b2cChannelOrderCounts, b2cChannelOrderCount,
  b2cChannelSetEnabled, b2cChannelMove, b2cChannelMoveTo, b2cChannelReorder, b2cChannelRemove, B2C_CHANNEL_ERR,
} from "../data/b2c-channels.js";
import {
  openChannelForm, openChannelOffConfirm, openChannelDeleteConfirm, openChannelDeleteBlocked,
} from "../util/b2c-channel-dialogs.js";

const SAVE_FAIL = "저장하지 못했습니다. 브라우저 저장 공간이 부족합니다"; // 공용 저장 실패 문구(admin-orders · settle-dialogs 와 같은 글)
const ROW_ACTIONS = ["up", "down", "grab", "toggle", "edit", "del"];

export function mount(root) {
  const toast = makeToast();
  /** 순서 옮기기 모드 — { id, orig: [id…] } | null. orig 는 집기 전 순서(Esc · 초점 떠남이면 이 순서로 되돌린다). */
  let grab = null;
  let alive = true;

  /* ── 조각 ─────────────────────────────────────────────── */
  const countText = () => {
    const { total, enabled } = b2cChannelSummary();
    return total ? `주문경로 ${total}개 · 사용 ${enabled} · 미사용 ${total - enabled}` : "";
  };
  const useText = (on_) => (on_ ? "사용" : "미사용");
  const ordersText = (n) => (n ? `${n}건` : "없음");
  const grabText = (name) => `‘${name}’ 주문경로를 이동하는 중입니다. ↑ ↓ 로 이동하고 Enter 로 놓습니다. Esc 로 취소합니다.`;

  const NONE_ON = "사용 중인 주문경로가 없습니다. B2C 주문을 등록하려면 주문경로를 1개 이상 ‘사용’으로 변경해 주세요.";
  /* 띠는 보이는 안내일 뿐 live 칸이 아니다 — 숨긴 칸에 새로 넣은 role=status 는 읽히지 않는 경우가 있고, 옮기기 띠는 say() 와 같은 말을
     두 번 읽게 했다. 상태 변화는 화면낭독기용 live 칸(say) 한 곳에서 말한다(옮기기 시작 · 마지막 주문경로 끄기). */
  function bandsBody() {
    const { total, enabled } = b2cChannelSummary();
    const out = [];
    if (grab) {
      const c = b2cChannelById(grab.id);
      if (c) out.push(html`<div class="b2cch-band b2cch-band--move">${icon("info", { size: 18 })}<span>${grabText(c.name)}</span></div>`);
    }
    if (total && !enabled) {
      out.push(html`<div class="b2cch-band b2cch-band--warn">${icon("alert-circle", { size: 18 })}<span>${NONE_ON}</span></div>`);
    }
    return out;
  }

  /** 순서 칸 — 손잡이(버튼) · 순번 · 위 · 아래. 끝 줄의 위/아래는 aria-disabled(초점은 남는다 · disabled 를 쓰지 않는다). */
  const orderCell = (r, i, n) => html`<div class="b2cch-ord">
    <button type="button" class="b2cch-grip" data-action="grab" data-id="${r.id}" aria-pressed="false"
      aria-label="${r.name} 순서 이동" title="눌러서 집고 ↑ ↓ 로 이동합니다">${icon("grip-vertical", { size: 18 })}</button>
    <span class="b2cch-no" aria-hidden="true">${i + 1}</span>
    <button type="button" class="b2cch-mv" data-action="up" data-id="${r.id}" aria-label="${r.name} 위로 이동"
      aria-disabled="${i === 0 ? "true" : "false"}">${icon("chevron-up", { size: 16 })}</button>
    <button type="button" class="b2cch-mv" data-action="down" data-id="${r.id}" aria-label="${r.name} 아래로 이동"
      aria-disabled="${i === n - 1 ? "true" : "false"}">${icon("chevron-down", { size: 16 })}</button>
  </div>`;

  const salesCell = (r) => (r.salesChannel
    ? html`<span class="b2cch-sc"><span class="b2cch-badge">${icon("link", { size: 14 })}${r.salesChannel}</span><span class="b2cch-sub">‘${r.salesChannel}’ 매출에 포함</span></span>`
    : html`<span class="b2cch-sc"><span class="b2cch-sc__none">없음</span><span class="b2cch-sub">B2C 매출에 포함</span></span>`);

  const useCell = (r) => html`<span class="b2cch-use">
    <button type="button" class="toggle" role="switch" data-action="toggle" data-id="${r.id}"
      aria-checked="${r.enabled ? "true" : "false"}" aria-label="${r.name} 사용"><span class="toggle__knob"></span></button>
    <span class="b2cch-use__t" aria-hidden="true">${useText(r.enabled)}</span>
  </span>`;

  function listBody() {
    const rows = b2cChannelList();
    if (!rows.length) {
      return html`<div class="b2cch-empty">
        <span class="b2cch-empty__ic">${icon("map-pin", { size: 22 })}</span>
        <p class="b2cch-empty__t">등록된 주문경로가 없습니다.</p>
        <p class="b2cch-empty__d">주문경로를 추가하면 B2C 주문 등록에서 선택할 수 있습니다.</p>
        <button type="button" class="btn btn-secondary" data-action="new">${icon("plus", { size: 14 })} 주문경로 추가</button>
      </div>`;
    }
    const counts = b2cChannelOrderCounts();
    const n = rows.length;
    const columns = [
      { label: "순서", width: "var(--b2cch-w-ord, 124px)", render: (r, i) => orderCell(r, i, n) },
      /* 두 fr 칸에는 바닥 폭이 있다 — 0 이면 1024 창에서 7~8px 로 눌려 이름이 한 글자씩 세로로 섰다. 그보다 좁으면 표가 가로로 굴러간다(CSS .b2cch-scroll) */
      { label: "주문경로", width: "minmax(var(--b2cch-min-name, 96px), var(--b2cch-w-name, 1.1fr))", render: (r) => html`<span class="b2cch-name">${r.name}</span>` },
      { label: "설명", width: "minmax(var(--b2cch-min-desc, 110px), var(--b2cch-w-desc, 1.3fr))", render: (r) => html`<span class="b2cch-desc-t">${r.description || "-"}</span>` },
      { label: "연결된 매출 채널", width: "var(--b2cch-w-sc, 210px)", render: salesCell },
      { label: "사용", width: "var(--b2cch-w-use, 150px)", render: useCell },
      { label: "접수 주문", width: "var(--b2cch-w-cnt, 100px)", render: (r) => html`<span class="b2cch-cnt">${ordersText(counts[r.id] || 0)}</span>` },
      {
        label: "관리", width: "var(--b2cch-w-act, 132px)",
        render: (r) => html`<div class="b2cch-act">
          <button type="button" class="tbl-edit" data-action="edit" data-id="${r.id}" aria-label="${r.name} 수정">수정</button>
          <button type="button" class="tbl-del" data-action="del" data-id="${r.id}" aria-label="${r.name} 삭제">삭제</button>
        </div>`,
      },
    ];
    return html`<div class="b2cch-table" role="group" aria-label="주문경로 목록">
      <div class="b2cch-scroll">${tableGrid({ columns, rows, rowKey: (r) => r.id, rowClass: (r) => (r.enabled ? "" : "b2cchrow--off") })}</div>
      <p class="b2cch-foot">${icon("info", { size: 16 })}<span>이 순서가 B2C 주문 등록 창의 주문경로 카드 순서입니다. 위 · 아래 버튼으로 변경하거나 손잡이를 누르고 ↑ ↓ 로 이동합니다.</span></p>
    </div>`;
  }

  function render() {
    setHTML(root, html`
      <div class="page-admin page-b2cch">
        <div class="admin-inner">
          ${pageTitle({
            imgSrc: "./assets/nav-order.png",
            title: "B2C 유입설정", // 메뉴 이름과 같은 글자
            action: html`<div class="b2cch-hdr">
              <span class="b2cch-count" data-slot="count">${countText()}</span>
              <button type="button" class="btn btn-secondary" data-action="new">${icon("plus", { size: 14 })} 주문경로 추가</button>
            </div>`,
          })}
          <p class="b2cch-lead">B2C 주문을 등록할 때 선택하는 주문경로를 관리합니다. 거래처 정보의 유입 경로 · 매출 채널과는 별도의 항목입니다.</p>
          <div class="b2cch-bands" data-slot="bands"></div>
          <div data-slot="list">${listBody()}</div>
          <p class="sr-only" role="status" aria-live="polite" data-slot="live"></p>
        </div>
      </div>
    `);
    syncBands();
  }

  /* ── 부분 갱신 ──────────────────────────────────────────── */
  function syncCount() {
    const el = qs(root, "[data-slot='count']");
    const t = countText();
    if (el && el.textContent !== t) el.textContent = t;
  }
  function syncBands() {
    const el = qs(root, "[data-slot='bands']");
    if (!el) return;
    const body = bandsBody();
    setHTML(el, html`${body}`);
    el.hidden = !body.length; // 빈 자리가 .admin-inner gap 을 한 번 더 먹지 않게(유령 간격)
  }
  function refreshList() {
    const el = qs(root, "[data-slot='list']");
    if (el) setHTML(el, listBody());
    syncCount();
    syncBands();
  }
  /** 화면낭독기에 한 마디(순서 저장 등 — 보이는 토스트를 띄우지 않는 조작). */
  let liveTimer = 0;
  function say(text) {
    const el = qs(root, "[data-slot='live']");
    if (!el) return;
    el.textContent = "";
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => { if (alive) el.textContent = text; }, 30);
  }

  /* ── 초점 ─────────────────────────────────────────────────
     표를 다시 그리면 누른 버튼(또는 창을 연 버튼)이 DOM 에서 떨어진다. **초점을 잃었을 때만** 같은 줄의 같은 버튼으로,
     그 줄이 빠졌으면 그 자리에 올라온 줄(마지막이었으면 새 마지막 줄)의 같은 버튼으로, 표가 비면 '주문경로 추가' 로 옮긴다
     (담당자 설정 `focusRow` 와 같은 규칙 · 순번은 다시 그리기 **전에** 잰다). */
  const focusLost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected; };
  const rowIndex = (id, action) => qsa(root, `[data-action='${action}']`).findIndex((b) => b.dataset.id === id);
  function focusRow(id, action, idx, { force = false } = {}) {
    if (!force && !focusLost()) return;
    const btns = qsa(root, `[data-action='${action}']`).filter((b) => b.dataset.id);
    const b = btns.find((x) => x.dataset.id === id)
      || (idx >= 0 && btns[Math.min(idx, btns.length - 1)])
      || qs(root, "[data-action='new']");
    if (b) b.focus();
  }

  /* ── 줄 하나만 고치기 ───────────────────────────────────── */
  const rowEl = (id) => qsa(root, ".table-grid__row[data-rowkey]").find((r) => r.dataset.rowkey === id) || null;
  function paintUse(c) {
    const row = rowEl(c.id);
    if (!row) return;
    row.classList.toggle("b2cchrow--off", !c.enabled);
    const sw = qs(row, "[data-action='toggle']");
    if (sw) sw.setAttribute("aria-checked", c.enabled ? "true" : "false");
    const t = qs(row, ".b2cch-use__t");
    if (t) t.textContent = useText(c.enabled);
    syncCount();
    syncBands();
  }
  /** 줄 순번과 끝 줄의 위/아래 잠금을 지금 DOM 순서로 다시 쓴다(줄을 옮긴 뒤). */
  function renumber() {
    const rows = qsa(root, ".table-grid__row[data-rowkey]");
    rows.forEach((row, i) => {
      const no = qs(row, ".b2cch-no");
      if (no) no.textContent = String(i + 1);
      const up = qs(row, "[data-action='up']");
      const dn = qs(row, "[data-action='down']");
      if (up) up.setAttribute("aria-disabled", i === 0 ? "true" : "false");
      if (dn) dn.setAttribute("aria-disabled", i === rows.length - 1 ? "true" : "false");
    });
  }
  /** 그 줄을 한 칸 위(-1) · 아래(+1)로 — 그 줄이 아니라 **이웃 줄**을 옮긴다(초점을 쥔 줄을 떼지 않는다). 옮겼으면 true. */
  function shiftRow(row, delta) {
    if (!row) return false;
    const other = delta < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (!other || !other.matches(".table-grid__row[data-rowkey]")) return false;
    if (delta < 0) row.parentNode.insertBefore(other, row.nextSibling);
    else row.parentNode.insertBefore(other, row);
    return true;
  }
  const domOrder = () => qsa(root, ".table-grid__row[data-rowkey]").map((r) => r.dataset.rowkey);
  const posText = (id) => { const i = domOrder().indexOf(id); return `${i + 1}번째`; };

  /* ── 순서: 위 · 아래 버튼 ──────────────────────────────── */
  /* 옮기는 중(손잡이로 집은 채) 위 · 아래를 누르면 사용자가 **보고 있는 순서**에서 한 칸이다 — 그래서 자리 p 는 취소하기 **전에**
     지금 DOM 순서에서 잰다(취소한 뒤 저장된 자리에서 한 칸 옮기면 누른 줄이 제자리에 남거나 두 칸 뛰었다). 취소로 DOM 이 저장된
     순서가 된 뒤 b2cChannelMoveTo(p + delta) 로 저장하고, DOM 은 저장된 순서에 맞춘다(누른 줄은 떼지 않는다 — 초점을 지킨다). */
  function moveBy(id, delta, btn) {
    if (btn.getAttribute("aria-disabled") === "true") return;
    const p = domOrder().indexOf(id);
    const hadGrab = !!grab;
    if (grab) cancelGrab({ refocus: false });
    const res = p < 0 ? b2cChannelMove(id, delta) : b2cChannelMoveTo(id, p + (delta < 0 ? -1 : 1));
    if (!res.ok) { toast(res.error === B2C_CHANNEL_ERR.NOT_FOUND ? "그사이 목록이 변경되었습니다." : SAVE_FAIL, "warn"); if (res.error === B2C_CHANNEL_ERR.NOT_FOUND) refreshList(); return; }
    if (!res.moved && !hadGrab) return;
    if (!hadGrab) shiftRow(rowEl(id), delta);
    else placeRows(b2cChannelList().map((c) => c.id), id);
    renumber();
    const c = b2cChannelById(id);
    if (c) say(`‘${c.name}’ 주문경로를 ${posText(id)}로 이동했습니다.`);
  }
  /** DOM 줄을 `ids` 순서로 맞춘다 — `keepId` 줄은 떼지 않고 나머지 줄을 그 앞뒤로 붙인다(그 줄 안 초점이 body 로 빠지지 않게). */
  function placeRows(ids, keepId) {
    const keep = rowEl(keepId);
    const k = ids.indexOf(keepId);
    if (!keep || k < 0) return;
    const parent = keep.parentNode;
    ids.slice(0, k).forEach((x) => { const r = rowEl(x); if (r) parent.insertBefore(r, keep); });
    let anchor = keep;
    ids.slice(k + 1).forEach((x) => { const r = rowEl(x); if (r) { parent.insertBefore(r, anchor.nextSibling); anchor = r; } });
  }

  /* ── 순서: 옮기기 모드(손잡이) ─────────────────────────── */
  function setGrabUi(on_) {
    const row = grab && rowEl(grab.id);
    if (row) {
      row.classList.toggle("b2cchrow--grab", on_);
      const g = qs(row, "[data-action='grab']");
      if (g) g.setAttribute("aria-pressed", on_ ? "true" : "false");
    }
  }
  function startGrab(id) {
    if (grab && grab.id !== id) cancelGrab({ refocus: false });
    grab = { id, orig: domOrder() };
    setGrabUi(true);
    syncBands();
    const c = b2cChannelById(id);
    if (c) say(grabText(c.name));
  }
  function endGrab() {
    setGrabUi(false);
    grab = null;
    syncBands();
  }
  /** 놓기 — 지금 DOM 순서를 저장한다. 같으면 쓰지 않는다. 실패하면 집기 전 순서로 되돌린다. */
  function dropGrab() {
    if (!grab) return;
    const { id, orig } = grab;
    const ids = domOrder();
    endGrab();
    if (ids.join() === orig.join()) { say("순서가 변경되지 않았습니다."); return; }
    const res = b2cChannelReorder(ids);
    if (!res.ok) {
      restoreOrder(orig, id, true);
      if (res.error === B2C_CHANNEL_ERR.ORDER_INVALID) { refreshList(); focusRow(id, "grab", -1); toast("그사이 목록이 변경되었습니다.", "warn"); return; }
      toast(SAVE_FAIL, "warn");
      return;
    }
    const c = b2cChannelById(id);
    if (c) say(`‘${c.name}’ 주문경로를 ${posText(id)}로 이동해 저장했습니다.`);
  }
  /** 취소 — 집기 전 순서로 DOM 을 되돌린다(저장하지 않았으니 자료는 그대로다). */
  function cancelGrab({ refocus = true } = {}) {
    if (!grab) return;
    const { id, orig } = grab;
    endGrab();
    restoreOrder(orig, id, refocus);
    if (refocus) say("순서 이동을 취소했습니다.");
  }
  /** 집은 줄 **하나만** 원래 자리로 돌린다 — 옮기기 모드는 집은 줄만 움직이므로(이웃 줄의 서로 순서는 그대로) 이것으로 원래 순서가 된다.
   *  순서가 그대로면 DOM 을 건드리지 않는다. ⚠️ 다른 줄을 떼었다 붙이면 그 줄에 있던 초점이 body 로 빠진다(예전엔 모든 줄을 다시 붙였다).
   *  집은 줄 안에 초점이 있었으면(그 줄의 위 · 아래 등) 옮긴 뒤 같은 요소로 되돌린다. */
  function restoreOrder(orig, id, refocus) {
    const row = rowEl(id);
    if (row && domOrder().join() !== orig.join()) {
      const act = document.activeElement;
      const hadFocus = !!act && row.contains(act);
      const nextId = orig[orig.indexOf(id) + 1];
      const next = nextId ? rowEl(nextId) : null;
      if (next) row.parentNode.insertBefore(row, next);
      else {
        const others = qsa(root, ".table-grid__row[data-rowkey]").filter((r) => r !== row);
        const last = others[others.length - 1];
        if (last) row.parentNode.insertBefore(row, last.nextSibling);
      }
      if (hadFocus && document.activeElement !== act && act.isConnected) act.focus({ preventScroll: true });
    }
    renumber();
    if (refocus) { const g = qs(rowEl(id) || root, "[data-action='grab']"); if (g) g.focus({ preventScroll: true }); }
  }

  /* ── 사용 스위치 ───────────────────────────────────────── */
  function setUse(c, on_) {
    const res = b2cChannelSetEnabled(c.id, on_);
    if (!res.ok) {
      if (res.error === B2C_CHANNEL_ERR.NOT_FOUND) { refreshList(); toast("그사이 목록이 변경되었습니다.", "warn"); return false; }
      toast(SAVE_FAIL, "warn");
      return false;
    }
    paintUse(res.channel);
    return true;
  }
  function toggleUse(id) {
    const c = b2cChannelById(id);
    if (!c) return;
    if (!c.enabled) {
      /* 켜기는 확인 없이 바로(시안 X04-reon) */
      if (setUse(c, true)) toast(`‘${c.name}’ 주문경로를 다시 사용합니다.`);
      return;
    }
    turnOff(c);
  }
  /** 끄기는 확인 창을 지난다(시안 X04-off-confirm). 확인하면 창이 닫힌 뒤 그 줄만 고친다 — 초점은 셸이 연 버튼에 돌려준다. */
  function turnOff(c) {
    openChannelOffConfirm({
      channel: c,
      onConfirm: () => {
        if (!alive) return;
        const cur = b2cChannelById(c.id);
        if (!cur || !cur.enabled) return;
        if (setUse(cur, false)) {
          const { total, enabled } = b2cChannelSummary();
          say(`‘${cur.name}’ 주문경로를 미사용으로 변경했습니다.${total && !enabled ? ` ${NONE_ON}` : ""}`);
        }
      },
    });
  }

  /* ── 삭제 ──────────────────────────────────────────────── */
  function openBlocked(c, orders) {
    openChannelDeleteBlocked({
      channel: c,
      orders,
      onTurnOff: () => {
        if (!alive) return;
        const cur = b2cChannelById(c.id);
        if (cur && cur.enabled) turnOff(cur);
      },
    });
  }
  function askDelete(id) {
    const c = b2cChannelById(id);
    if (!c) return;
    const orders = b2cChannelOrderCount(id);
    if (orders > 0) { openBlocked(c, orders); return; }
    let blockedAfter = 0;
    openChannelDeleteConfirm({
      channel: c,
      /* 확정하는 순간 다시 센다 — 창을 연 사이 주문이 생겼으면 이 창을 닫고 이유 창으로(서버 409 의 대역) */
      guard: (d) => {
        const n = b2cChannelOrderCount(id);
        if (n > 0) { blockedAfter = n; d.close(); return false; }
        return true;
      },
      onConfirm: () => {
        if (!alive) return;
        const idx = rowIndex(id, "del");
        const res = b2cChannelRemove(id);
        if (!res.ok) {
          if (res.error === B2C_CHANNEL_ERR.IN_USE) { openBlocked(b2cChannelById(id) || c, res.orders); return; }
          if (res.error === B2C_CHANNEL_ERR.NOT_FOUND) { refreshList(); focusRow(id, "del", idx); return; }
          toast(SAVE_FAIL, "warn");
          return;
        }
        if (grab && grab.id === id) grab = null;
        refreshList();
        focusRow(id, "del", idx); // 그 자리에 올라온 줄의 '삭제' · 표가 비면 '주문경로 추가'
        toast(`‘${c.name}’ 주문경로를 삭제했습니다.`, "warn");
      },
      onClose: () => {
        if (!alive || !blockedAfter) return;
        const n = blockedAfter;
        blockedAfter = 0;
        openBlocked(b2cChannelById(id) || c, n);
      },
    });
  }

  /* ── 추가 · 수정(창은 util/b2c-channel-dialogs.js openChannelForm) ──
     onSaved(saved): 표를 다시 그리고 토스트. onClose(): 초점을 바로잡는다 — 수정이면 같은 줄의 '수정'(다시 그려져 연 버튼이 떨어졌으면),
     새 줄이면 그 줄의 '수정'(연 버튼 '주문경로 추가' 가 남아 있어도 새 줄로 옮긴다 · 빈 목록 카드의 버튼은 다시 그려져 사라진다). */
  function openForm(id) {
    const channel = id ? b2cChannelById(id) : null;
    if (id && !channel) { refreshList(); return; }
    if (grab) cancelGrab({ refocus: false });
    let savedId = null;
    const idx = id ? rowIndex(id, "edit") : -1;
    openChannelForm({
      channel,
      onSaved: (saved) => {
        if (!alive || !saved) return;
        savedId = saved.id;
        refreshList();
        toast("주문경로를 저장했습니다.");
      },
      onClose: () => {
        if (!alive) return;
        if (savedId && !channel) { focusRow(savedId, "edit", -1, { force: true }); return; }
        if (channel) focusRow(channel.id, "edit", idx);
      },
    });
  }

  render();

  /* ── 이벤트(위임 · root 에 1회) ──────────────────────────── */
  const offClick = on(root, "click", "[data-action]", (e, t) => {
    const a = t.dataset.action;
    const id = t.dataset.id;
    if (a === "new") { openForm(null); return; }
    if (!id) return;
    if (a === "up") moveBy(id, -1, t);
    else if (a === "down") moveBy(id, +1, t);
    else if (a === "grab") { if (grab && grab.id === id) dropGrab(); else startGrab(id); }
    else if (a === "toggle") { if (grab) cancelGrab({ refocus: false }); toggleUse(id); }
    else if (a === "edit") openForm(id);
    else if (a === "del") { if (grab) cancelGrab({ refocus: false }); askDelete(id); }
  });
  const offKey = on(root, "keydown", "button[data-action]", (e, t) => {
    /* 반복 Enter 버리기(머리 주석) — 떼었다 다시 누르면 그대로 눌린다. Space 는 뗄 때 한 번만 눌려 해당 없다. */
    if (e.repeat && e.key === "Enter" && (ROW_ACTIONS.includes(t.dataset.action) || t.dataset.action === "new")) { e.preventDefault(); return; }
    if (t.dataset.action !== "grab" || !grab || grab.id !== t.dataset.id) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault(); // 화면 스크롤이 아니라 줄을 옮긴다
      const d = e.key === "ArrowUp" ? -1 : 1;
      if (shiftRow(rowEl(grab.id), d)) {
        renumber();
        t.scrollIntoView({ block: "nearest" });
        say(posText(grab.id));
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelGrab();
    }
  });
  /* 초점이 손잡이를 떠나면(Tab · 다른 곳 누름) 옮기기를 취소한다 — 놓지 않은 순서는 저장하지 않는다.
     ⚠️ 마우스로 다른 버튼을 누를 때는 focusout 이 mousedown 에서 오므로 그 자리에서 취소하지 않는다 — 취소가 줄을 옮기고 띠를 걷어
        mousedown 과 mouseup 사이에 누른 버튼이 움직이면 크롬이 click 을 보내지 않아 첫 클릭이 사라졌다(스위치 · 수정 · 삭제 · 위/아래).
        누름이 끝난 뒤(pointerup 다음 틱 — click 처리 뒤)에 아직 모드가 남아 있으면 그때 취소한다. 줄 버튼의 click 처리는 이미 먼저 취소한다. */
  let pointerDown = false;
  let pendingCancel = false;
  const onPointerDown = () => { pointerDown = true; };
  const onPointerUp = () => {
    pointerDown = false;
    if (!pendingCancel) return;
    pendingCancel = false;
    setTimeout(() => {
      if (!alive || !grab) return;
      const g = rowEl(grab.id) && qs(rowEl(grab.id), "[data-action='grab']");
      if (g && document.activeElement === g) return; // 손잡이를 다시 눌러 초점이 돌아왔다(그 click 이 이미 놓았거나 집었다)
      cancelGrab({ refocus: false });
    }, 0);
  };
  document.addEventListener("pointerdown", onPointerDown, true);
  document.addEventListener("pointerup", onPointerUp, true);
  document.addEventListener("pointercancel", onPointerUp, true);
  const offOut = on(root, "focusout", "[data-action='grab']", (e, t) => {
    if (!grab || grab.id !== t.dataset.id) return;
    if (e.relatedTarget === t) return;
    if (!document.hasFocus()) return; // 브라우저 창 자체가 초점을 잃은 것(Alt+Tab)은 그대로 둔다
    if (pointerDown) { pendingCancel = true; return; }
    cancelGrab({ refocus: false });
  });

  return () => {
    alive = false;
    clearTimeout(liveTimer);
    document.removeEventListener("pointerdown", onPointerDown, true);
    document.removeEventListener("pointerup", onPointerUp, true);
    document.removeEventListener("pointercancel", onPointerUp, true);
    offClick(); offKey(); offOut();
    toast.destroy();
    // 이 화면이 연 작은 창은 라우터가 화면 전환 때 closeAllModals() 로 닫는다
  };
}
