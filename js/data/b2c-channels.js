/* ============================================================
   b2c-channels.js — B2C 주문경로 목록의 읽기 · 쓰기 · 검사(시안 X-4 'B2C 유입설정' · 명세 5.6a · 6.4 '주문경로 목록').
   화면(B2C 유입설정 · B2C 주문관리 · 대시보드)은 **이 모듈만** 부른다 — store.b2cChannels/setB2cChannels 를 직접 부르지 말 것
   (검사와 '주문에 쓰였는지' 판정이 여기 있다 · b2b-mock 의 쓰기 함수와 같은 약속).

   주문경로 한 줄(읽을 때 모양): { id("chN"), name(1~20자), description(0~30자), enabled(boolean), salesChannel(null | '일반' 이 아닌
   거래처 매출 채널), order(1부터 — 배열 순서에서 붙인다 · 저장하지 않는다) }.
   B2C 주문은 이 줄을 번호 `channelId` 로 가리킨다. 이름은 번호로 찾은 **지금 이름**이다(이름을 수정하면 지난 주문도 새 이름 —
   단 처리 이력 첫 줄 '주문 접수 · {이름}' 은 접수 때의 글자로 남는다 · 명세 10.4 Q47).

   쓰기 함수는 모두 결과 객체를 돌려준다: 성공 `{ ok: true, channel? }` · 실패 `{ ok: false, error, errors?, orders? }`.
     error = 아래 B2C_CHANNEL_ERR 의 값 하나 또는 store STORAGE_FULL(저장 공간 — store 가 목록을 되돌렸다. 화면은 창을 닫지 않는다).
   순환: store ← 이 모듈 → b2c-mock(주문 수를 세려고). b2c-mock 은 이 모듈을 부르지 않는다(시드 이름은 b2c-channel-seed.js 에서).
   ============================================================ */
import { store, STORAGE_FULL, newB2cChannelId } from "../store.js";
import { CLIENT_CHANNELS } from "./admin-mock.js";
import { b2cList } from "./b2c-mock.js";
import { B2C_CHANNEL_NAME_MAX, B2C_CHANNEL_DESC_MAX, charLen } from "./b2c-channel-seed.js";
import { salesChannelOfOrder } from "./b2c-sales.js";

export { B2C_CHANNEL_NAME_MAX, B2C_CHANNEL_DESC_MAX, charLen, STORAGE_FULL };

/** 오류 코드 — 명세 6.4 '주문경로 목록' 의 응답 코드와 같은 낱말(서버 400 · 409 의 데모 대역). */
export const B2C_CHANNEL_ERR = Object.freeze({
  NAME_INVALID: "B2C_CHANNEL_NAME_INVALID",                   // 이름이 비었거나 공백뿐 · 20자 초과(field name)
  DESCRIPTION_INVALID: "B2C_CHANNEL_DESCRIPTION_INVALID",     // 설명 30자 초과(field description)
  SALES_CHANNEL_INVALID: "B2C_CHANNEL_SALES_CHANNEL_INVALID", // 이어진 매출 채널이 '일반' 이거나 없는 값(field salesChannel)
  NAME_TAKEN: "B2C_CHANNEL_NAME_TAKEN",                       // 같은 이름이 이미 있음(앞뒤 공백을 덜고 비교 · field name)
  IN_USE: "B2C_CHANNEL_IN_USE",                               // 주문에 쓰인 주문경로 삭제(orders = 쓰인 주문 수)
  NOT_FOUND: "B2C_CHANNEL_NOT_FOUND",                         // 없는 번호(창을 연 사이 지워졌다 등)
  ORDER_INVALID: "B2C_CHANNEL_ORDER_INVALID",                 // 순서 바꾸기의 ids 가 지금 목록과 맞지 않음
});

/* ── 읽기 ─────────────────────────────────────────────── */

/** 목록(순서대로 · 줄마다 새 객체 · order 붙임). `{ enabled: true }` 면 사용 중인 것만(B2C 등록 창 1단계 카드). */
export function b2cChannelList({ enabled } = {}) {
  const all = store.b2cChannels().map((c, i) => ({ ...c, order: i + 1 }));
  return enabled === true ? all.filter((c) => c.enabled) : enabled === false ? all.filter((c) => !c.enabled) : all;
}
/** 번호로 한 줄(없으면 null). */
export function b2cChannelById(id) {
  return b2cChannelList().find((c) => c.id === id) || null;
}
/** 번호로 지금 이름(없으면 ""). 빈 값을 채우는지는 화면마다 다르다 — 상세 창 머리 한 줄은 '경로 미상', 요약은 '-'(dash),
 *  B2C 주문 목록 첫 칸은 빈 칸 그대로다(예전에도 channel 이 비면 빈 칸). 사용을 끈 주문경로도 이름을 돌려준다(지난 주문 표시). */
export function b2cChannelName(id) {
  const c = id ? store.b2cChannels().find((x) => x.id === id) : null;
  return c ? c.name : "";
}
/** 개수 줄의 재료 — { total, enabled }. 화면 글은 시안 글 '주문경로 N개 · 사용 M · 사용 안 함 K'(admin-b2c-channels.js countText). */
export function b2cChannelSummary() {
  const all = store.b2cChannels();
  return { total: all.length, enabled: all.filter((c) => c.enabled).length };
}
/** 그 주문경로를 가리키는 B2C 주문 수 — **취소한 주문도 센다**(명세 6.4 `orderCount` · 삭제 가능 여부 · 이름 수정 안내 · 매출 채널 변경 확인).
 *  ⚠️ 데모의 B2C 주문은 새로고침하면 시드 6건으로 돌아간다(예전부터의 한계) — 그때 이 수도 다시 센다. */
export function b2cChannelOrderCount(id) {
  return b2cList().filter((o) => o.channelId === id).length;
}
/** 모든 주문경로의 주문 수 — { [id]: n }(목록 화면이 한 번에 그릴 때 · 0 인 주문경로도 칸이 있다). */
export function b2cChannelOrderCounts() {
  const out = Object.fromEntries(store.b2cChannels().map((c) => [c.id, 0]));
  b2cList().forEach((o) => { if (o.channelId in out) out[o.channelId] += 1; });
  return out;
}
/** 이어진 매출 채널로 고를 수 있는 값 — 거래처 매출 채널 가운데 '일반' 이 아닌 것(지금 '고이' 하나 · CLIENT_CHANNELS 를 따라온다). */
export function salesChannelOptions() {
  return CLIENT_CHANNELS.filter((ch) => ch !== "일반");
}
/** B2C 주문 한 건의 이어진 매출 채널(없으면 null) — 지금 주문경로 값으로(대시보드). */
export function b2cSalesChannelOf(order) {
  return salesChannelOfOrder(order, store.b2cChannels());
}
/** 이어진 매출 채널을 from → to 로 변경할 때 영향받는 주문 — { from, to, orders, changed }. orders = 그 주문경로의 B2C 주문 전부(취소 포함 ·
 *  지난달도 · orderCount 와 같은 수). 시안 ch-to-goi / ch-to-none 의 '−N건 / +N건'. 0건이어도 돌려준다(확인 창은 띄운다 — 브리프). */
export function b2cSalesChannelImpact(id, to) {
  const c = b2cChannelById(id);
  const from = c ? c.salesChannel || null : null;
  const next = to || null;
  return { from, to: next, orders: c ? b2cChannelOrderCount(id) : 0, changed: from !== next };
}
/** 주문경로를 삭제할 수 있는가 — 주문에 한 번도 쓰이지 않았을 때만(쓰였으면 끄기만 · 명세 5.6a). */
export const b2cChannelRemovable = (id) => b2cChannelOrderCount(id) === 0;

/* ── 검사 ─────────────────────────────────────────────── */

/** 작업본 검사 — `draft = { name, description, salesChannel }`(빠진 칸은 검사하지 않는다 — 단 name 은 늘 본다), `exceptId` = 자기 자신(수정).
 *  → { ok, errors, name, description, nameLen, descLen }
 *    name · description = 앞뒤 공백을 던 값(저장할 값) · nameLen · descLen = 그 글자 수([...s].length)
 *    errors = 위 칸부터 순서대로 [{ field: "name"|"description"|"salesChannel", code: B2C_CHANNEL_ERR 값, kind }]
 *      kind: "required"(이름이 비었거나 공백뿐) · "tooLong"(이름 20자 · 설명 30자 초과 — max 를 함께 준다) · "taken"(같은 이름) · "invalid"(매출 채널)
 *    한 칸에 오류는 하나다(이름: required → tooLong → taken 순). 화면은 errors[0] 으로 푸터를, field 로 칸 표시를 고른다. */
export function b2cChannelCheck(draft = {}, { exceptId = null } = {}) {
  const name = String(draft.name ?? "").trim();
  const description = String(draft.description ?? "").trim();
  const nameLen = charLen(name);
  const descLen = charLen(description);
  const errors = [];
  if (!name) errors.push({ field: "name", code: B2C_CHANNEL_ERR.NAME_INVALID, kind: "required" });
  else if (nameLen > B2C_CHANNEL_NAME_MAX) errors.push({ field: "name", code: B2C_CHANNEL_ERR.NAME_INVALID, kind: "tooLong", max: B2C_CHANNEL_NAME_MAX });
  else if (store.b2cChannels().some((c) => c.id !== exceptId && c.name.trim() === name)) {
    errors.push({ field: "name", code: B2C_CHANNEL_ERR.NAME_TAKEN, kind: "taken" });
  }
  if ("description" in draft && descLen > B2C_CHANNEL_DESC_MAX) {
    errors.push({ field: "description", code: B2C_CHANNEL_ERR.DESCRIPTION_INVALID, kind: "tooLong", max: B2C_CHANNEL_DESC_MAX });
  }
  if ("salesChannel" in draft && draft.salesChannel != null && draft.salesChannel !== "" && !salesChannelOptions().includes(draft.salesChannel)) {
    errors.push({ field: "salesChannel", code: B2C_CHANNEL_ERR.SALES_CHANNEL_INVALID, kind: "invalid" });
  }
  return { ok: errors.length === 0, errors, name, description, nameLen, descLen };
}

/* ── 쓰기 ─────────────────────────────────────────────── */

const fail = (error, more = {}) => ({ ok: false, error, ...more });
const write = (next) => (store.setB2cChannels(next) ? null : fail(STORAGE_FULL));

/** 추가 — 목록 **맨 끝**에 붙인다(명세 6.4). `draft = { name, description?, enabled?(기본 true), salesChannel?(기본 null) }`.
 *  → { ok: true, channel } | { ok: false, error, errors? } */
export function b2cChannelAdd(draft = {}) {
  const chk = b2cChannelCheck({ description: "", salesChannel: null, ...draft });
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  const channel = {
    id: newB2cChannelId(),
    name: chk.name,
    description: chk.description,
    enabled: draft.enabled === undefined ? true : !!draft.enabled,
    salesChannel: draft.salesChannel || null,
  };
  const bad = write((prev) => [...prev, channel]);
  if (bad) return bad;
  return { ok: true, channel: b2cChannelById(channel.id) };
}

/** 수정 — `patch` 의 칸만(name · description · enabled · salesChannel). → { ok: true, channel } | { ok: false, error, errors? }.
 *  매출 채널 변경 확인 창은 화면 몫이다(b2cSalesChannelImpact) — 여기는 그대로 쓴다. */
export function b2cChannelUpdate(id, patch = {}) {
  const cur = store.b2cChannels().find((c) => c.id === id);
  if (!cur) return fail(B2C_CHANNEL_ERR.NOT_FOUND);
  const merged = { ...cur, ...patch };
  const chk = b2cChannelCheck(
    { name: merged.name, description: merged.description, salesChannel: merged.salesChannel },
    { exceptId: id },
  );
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  const next = {
    id, name: chk.name, description: chk.description,
    enabled: !!merged.enabled,
    salesChannel: merged.salesChannel || null,
  };
  const bad = write((prev) => prev.map((c) => (c.id === id ? next : c)));
  if (bad) return bad;
  return { ok: true, channel: b2cChannelById(id) };
}

/** 사용 켜기 / 끄기(즉시 저장). 값이 그대로면 쓰지 않고 성공. → { ok: true, channel } | { ok: false, error } */
export function b2cChannelSetEnabled(id, on) {
  const cur = store.b2cChannels().find((c) => c.id === id);
  if (!cur) return fail(B2C_CHANNEL_ERR.NOT_FOUND);
  if (cur.enabled === !!on) return { ok: true, channel: b2cChannelById(id) };
  const bad = write((prev) => prev.map((c) => (c.id === id ? { ...c, enabled: !!on } : c)));
  if (bad) return bad;
  return { ok: true, channel: b2cChannelById(id) };
}

/** 순서 — 그 줄을 `index`(0부터 · 범위 밖이면 끝으로 당긴다) 자리로 옮긴다. 자리가 그대로면 쓰지 않는다.
 *  → { ok: true, moved(boolean), index(옮긴 뒤 0부터) } | { ok: false, error } */
export function b2cChannelMoveTo(id, index) {
  const list = store.b2cChannels();
  const from = list.findIndex((c) => c.id === id);
  if (from < 0) return fail(B2C_CHANNEL_ERR.NOT_FOUND);
  const to = Math.max(0, Math.min(list.length - 1, Math.trunc(Number(index) || 0)));
  if (to === from) return { ok: true, moved: false, index: from };
  const next = list.slice();
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  const bad = write(next);
  if (bad) return bad;
  return { ok: true, moved: true, index: to };
}
/** 순서 — 위(-1) · 아래(+1)로 한 칸(끝 줄에서 더 가면 moved:false). */
export function b2cChannelMove(id, delta) {
  const from = store.b2cChannels().findIndex((c) => c.id === id);
  if (from < 0) return fail(B2C_CHANNEL_ERR.NOT_FOUND);
  return b2cChannelMoveTo(id, from + (delta < 0 ? -1 : delta > 0 ? 1 : 0));
}
/** 순서 — 통째로(명세 6.4 PUT order). `ids` 는 지금 목록의 id 를 빠짐없이 한 번씩 — 아니면 ORDER_INVALID. → { ok } | { ok: false, error } */
export function b2cChannelReorder(ids) {
  const list = store.b2cChannels();
  const set = new Set(Array.isArray(ids) ? ids : []);
  if (!Array.isArray(ids) || ids.length !== list.length || set.size !== ids.length || list.some((c) => !set.has(c.id))) {
    return fail(B2C_CHANNEL_ERR.ORDER_INVALID);
  }
  const byId = new Map(list.map((c) => [c.id, c]));
  const bad = write(ids.map((id) => byId.get(id)));
  if (bad) return bad;
  return { ok: true };
}

/** 삭제 — **주문에 한 번도 쓰이지 않았을 때만**(명세 5.6a · 6.4 `409 B2C_CHANNEL_IN_USE` — 쓰였으면 끄기만 된다).
 *  확정하는 순간 다시 센다. → { ok: true } | { ok: false, error: IN_USE, orders } | { ok: false, error } */
export function b2cChannelRemove(id) {
  const cur = store.b2cChannels().find((c) => c.id === id);
  if (!cur) return fail(B2C_CHANNEL_ERR.NOT_FOUND);
  const orders = b2cChannelOrderCount(id);
  if (orders > 0) return fail(B2C_CHANNEL_ERR.IN_USE, { orders });
  const bad = write((prev) => prev.filter((c) => c.id !== id));
  if (bad) return bad;
  return { ok: true };
}
