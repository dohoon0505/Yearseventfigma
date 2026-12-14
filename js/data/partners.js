/* ============================================================
   partners.js — 커스텀 제휴기업 공통 구역의 읽기 · 검사 · 쓰기(시안 X-5 · 명세 4.9 · 5.11 · 6.11).
   화면(admin-partner · util/partner-dialogs)은 **이 모듈만** 부른다 — store.partners/setPartners 를 직접 부르지 말 것
   (한 계정은 한 제휴기업에만 · 탈퇴/감춘 계정 · 계약 날짜 · 주소 꼴 검사가 여기 있다 · b2c-channels.js 와 같은 약속).

   기업 목록 · 이름 · 글자 수 한도는 data/partner-seed.js(import 0)가 정본이다. 제휴기업 첫 줄의 이름은 실제 거래처 이름이라
   이 파일에는 글자로 적지 않는다(늘 partnerName(id) 로 읽는다).

   쓰기 함수는 모두 결과 객체를 돌려준다: 성공 `{ ok: true, … }` · 실패 `{ ok: false, error, errors?, takenBy? }`.
     error = 아래 PARTNER_ERR 의 값 하나 또는 store STORAGE_FULL(저장 공간 — store 가 되돌렸다. 화면은 창을 닫지 않는다).
   '오늘'(계약 상태)은 호출부가 넘긴 now 의 **달력일**이다 — 계약 날짜는 사람이 입력한 절대 날짜라 데모 시드 시계(DATA_NOW)가
   아니라 지금 시각을 쓴다(화면은 기본값 new Date()). 날짜는 'YYYY-MM-DD' 문자열끼리 비교하고 날 수는 UTC 정수로 잰다
   (Date 로 비교하면 자정 · 시간대 경계에서 하루가 밀린다).
   import 방향: 이 모듈 → store · partner-seed · admin-mock · settlement-rules · util/client · util/biz · util/actor · b2c-channels ·
   b2c-channel-seed. 그 어느 것도 이 모듈을 부르지 않는다(순환 없음).
   ============================================================ */
import { store, STORAGE_FULL, newPartnerContractId, newPartnerNoteId } from "../store.js";
import {
  PARTNER_SEED, PARTNER_IDS, partnerName, partnerHash, partnerIdOfHash, partnerHasSite,
  PARTNER_CONTRACT_NAME_MAX, PARTNER_CONTRACT_MEMO_MAX, PARTNER_NOTE_NAME_MAX, PARTNER_NOTE_URL_MAX, PARTNER_NOTE_MEMO_MAX,
  CONTRACT_SOON_DAYS, isYmd, isPartnerUrl,
} from "./partner-seed.js";
import { CLIENT_CHANNELS, channelOf, DATA_NOW } from "./admin-mock.js";
import { fmtAt, periodOf, shiftPeriod } from "./settlement-rules.js";
import { charLen } from "./b2c-channel-seed.js";
import { b2cChannelList } from "./b2c-channels.js";
import { isWithdrawn, termsPending } from "../util/client.js";
import { sharedBizKeys, displayName } from "../util/biz.js";
import { currentActor, actorLabel } from "../util/actor.js";

export {
  partnerName, partnerHash, partnerIdOfHash, partnerHasSite, charLen, STORAGE_FULL,
  PARTNER_CONTRACT_NAME_MAX, PARTNER_CONTRACT_MEMO_MAX, PARTNER_NOTE_NAME_MAX, PARTNER_NOTE_URL_MAX, PARTNER_NOTE_MEMO_MAX,
  CONTRACT_SOON_DAYS,
};

/** 오류 코드 — 앞 여섯은 명세 6.11 의 응답 코드와 같은 낱말(서버 400 · 409 의 데모 대역). 뒤 여섯은 명세가 이름을 짓지 않은 경우에
 *  데모가 지은 낱말이다(X-4 `B2C_CHANNEL_NOT_FOUND` 선례). */
export const PARTNER_ERR = Object.freeze({
  CLIENT_UNAVAILABLE: "PARTNER_CLIENT_UNAVAILABLE",       // 409 · 새로 잇는 계정이 탈퇴 · 목록에서 감춤
  CLIENT_TAKEN: "PARTNER_CLIENT_TAKEN",                   // 409 · 다른 제휴기업에 이미 딸린 계정(takenBy = { id, name })
  CLIENT_IN_USE: "PARTNER_CLIENT_IN_USE",                 // 409 · 기업별 구역(X-6 전용 주문 사이트 — 저장된 회사 선택지)이 쓰는 계정
  CONTRACT_INVALID: "PARTNER_CONTRACT_INVALID",           // 400 · 계약 이름 · 시작일 · 끝나는 날이 빔 · 글자 수 초과(field)
  CONTRACT_DATE_INVALID: "PARTNER_CONTRACT_DATE_INVALID", // 400 · 날짜 꼴이 아님 · 시작일 > 끝나는 날
  NOTE_URL_INVALID: "PARTNER_NOTE_URL_INVALID",           // 400 · 여는 주소가 https:// 주소가 아님 · 500자 초과(field url)
  NOT_FOUND: "PARTNER_NOT_FOUND",                         // 데모 · 모르는 기업 id
  CLIENT_NOT_FOUND: "PARTNER_CLIENT_NOT_FOUND",           // 데모 · 없는 거래처 id · 이 기업에 딸리지 않은 계정을 끊기
  CLIENT_LINKED: "PARTNER_CLIENT_LINKED",                 // 데모 · 이미 이 기업에 딸린 계정을 다시 잇기(화면에서는 후보에서 빠져 닿지 않는다)
  CONTRACT_NOT_FOUND: "PARTNER_CONTRACT_NOT_FOUND",       // 데모 · 없는 계약(창을 연 사이 지워졌다 등)
  NOTE_INVALID: "PARTNER_NOTE_INVALID",                   // 데모 · 다른 점 이름이 빔 · 이름 · 메모 글자 수 초과(명세에 이름 없음)
  NOTE_NOT_FOUND: "PARTNER_NOTE_NOT_FOUND",               // 데모 · 없는 다른 점 줄
});

/* ── 날짜 · 계약 상태 ────────────────────────────────────── */

const pad = (n) => String(n).padStart(2, "0");
/** Date(또는 'YYYY-MM-DD')의 **로컬 달력일** 'YYYY-MM-DD'. */
export function todayYmd(now = new Date()) {
  if (typeof now === "string") return now.slice(0, 10);
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const dayNo = (ymd) => {
  const [y, m, d] = String(ymd).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 864e5);
};
/** 두 'YYYY-MM-DD' 사이 날 수(b − a) — 시간대 · 자정과 무관한 정수. */
export const daysBetween = (a, b) => dayNo(b) - dayNo(a);

/** 계약 상태 넷 — 표시 순서(목록 정렬)와 칩 글자. */
export const CONTRACT_STATES = Object.freeze(["before", "active", "soon", "ended"]);
export const CONTRACT_STATE_WORD = Object.freeze({ before: "시작 전", active: "진행 중", soon: "종료 임박", ended: "종료" });

/** 계약 한 줄의 상태 — `today` 는 Date 또는 'YYYY-MM-DD'.
 *  → { state, word, daysLeft(끝나는 날 − 오늘 · 끝났으면 음수), daysToStart(시작일 − 오늘 · 시작했으면 0 이하) }
 *  시작 전: 오늘 < 시작일(짧은 계약이 30일 안에 끝나도 시작 전이 이긴다) · 끝남: 오늘 > 끝나는 날(다음 날부터) ·
 *  곧 끝남: 끝나는 날 − 오늘 ≤ 30(당일 포함 — CONTRACT_SOON_DAYS) · 그 밖 진행 중. */
export function contractStateOf(c, today = new Date()) {
  const t = todayYmd(today);
  const daysLeft = daysBetween(t, c.endsOn);
  const daysToStart = daysBetween(t, c.startsOn);
  let state;
  if (t < c.startsOn) state = "before";
  else if (t > c.endsOn) state = "ended";
  else if (daysLeft <= CONTRACT_SOON_DAYS) state = "soon";
  else state = "active";
  return { state, word: CONTRACT_STATE_WORD[state], daysLeft, daysToStart };
}
/** 계약 줄 셋째 줄의 글(시안 con-states) — 곧 끝남 '끝나는 날까지 18일 남았습니다(2026-12-20).' · 당일 '오늘 끝납니다(2026-12-20).'
 *  (당일은 시안에 없어 가장 짧게 지은 글) · 끝남 '끝남(2026-11-30)' · 시작 전 · 진행 중은 "". */
export function contractStateLine(c, st) {
  if (st.state === "soon") return st.daysLeft === 0 ? `오늘 종료됩니다(${c.endsOn}).` : `종료일까지 잔여 ${st.daysLeft}일입니다(${c.endsOn}).`;
  if (st.state === "ended") return `종료(${c.endsOn})`;
  return "";
}
/** 계약 목록 순서 — 상태 순(시작 전 → 진행 중 → 곧 끝남 → 끝남 · 시안 con-states 의 줄 순서) → 같은 상태 안에서 끝나는 날 순
 *  (끝남은 최근에 끝난 것이 위) → 시작일 → 번호. 저장 순서는 바꾸지 않는다(화면만 정렬). */
const contractCmp = (a, b) => {
  const s = CONTRACT_STATES.indexOf(a.state) - CONTRACT_STATES.indexOf(b.state);
  if (s) return s;
  if (a.endsOn !== b.endsOn) return (a.state === "ended" ? -1 : 1) * (a.endsOn < b.endsOn ? -1 : 1);
  if (a.startsOn !== b.startsOn) return a.startsOn < b.startsOn ? -1 : 1;
  return Number(a.id.slice(2)) - Number(b.id.slice(2));
};

/* ── 계정 줄 ─────────────────────────────────────────────── */

/** 계정 상태 칩의 색 갈래 — 거래처 목록(admin-clients `PILL`)과 같은 대응: 활성 success · 승인대기 warn · 반려 gray · 탈퇴 danger.
 *  화면은 `pill pill--{tone}` 으로 그린다(모르는 상태는 gray). */
export const STATUS_TONE = Object.freeze({ "활성": "success", "승인대기": "warn", "반려": "gray", "탈퇴": "danger" });
/** 계정 줄 안내 한 줄 — 하나만 보인다. 우선순위: 목록에서 감춤 > 탈퇴 > 반려 > 승인대기 > 약관 동의 전.
 *  감춘 계정의 글은 시안('거래처 정보를 열 수 없습니다')을 넓혔다 — 단가 화면도 감춘 거래처를 받지 않아 '단가' 길도 잠근다. */
export const ACCOUNT_NOTE = Object.freeze({
  hidden: "목록 미노출 처리된 계정이라 거래처 정보와 단가를 열 수 없습니다.",
  withdrawn: "탈퇴한 계정입니다. 지난 주문 · 정산 기록은 조회할 수 있습니다.",
  rejected: "반려된 계정이라 주문이 접수되지 않습니다.",
  pending: "승인 전이라 이 계정으로는 주문이 접수되지 않습니다.",
  terms: "약관 동의 전이라 정산이 자동 동의되지 않습니다.",
});
/** 계정 줄 안내의 종류 — "hidden" | "withdrawn" | "rejected" | "pending" | "terms" | null. */
export function accountNoteKind(client) {
  if (!client) return null;
  if (client.hiddenAt) return "hidden";
  if (isWithdrawn(client)) return "withdrawn";
  if (client.status === "반려") return "rejected";
  if (client.status === "승인대기") return "pending";
  if (termsPending(client)) return "terms";
  return null;
}
/** 추가 배송비 칸 글(A-12 화면 글자). */
export const surchargeWord = (excluded) => (excluded ? "미합산" : "합산");

const allClients = () => store.get().clients;
const clientById = (id) => allClients().find((c) => c.id === id) || null;
const entryOf = (pid) => store.partners()[pid] || null;
/** 정산 보기의 달 — 거래처 정산회계 기본 달(DATA_NOW 기준 지난달)과 같은 계산(admin-settlement mount). */
export const partnerSettlementYm = () => shiftPeriod(periodOf(DATA_NOW), -1);

function accountRow(link, client, shared) {
  const noteKind = accountNoteKind(client);
  const hidden = !!client.hiddenAt;
  const note = String(client.clientNote ?? "").trim();
  return {
    id: client.id,
    companyName: client.companyName || "",
    department: String(client.department ?? "").trim(),
    accountId: client.accountId || "",
    /* 버튼 이름 · 토스트에 쓰는 이름 — 사업자번호를 공유하는 계정만 계정 구분을 붙인다(관리자 정산회계 rowName 과 같은 규칙) */
    label: displayName(client, shared),
    status: client.status || "",
    statusTone: STATUS_TONE[client.status] || "gray",
    withdrawn: isWithdrawn(client),
    withdrawnDay: isWithdrawn(client) ? String(client.withdrawnAt || "").slice(0, 10) : "",
    termsPending: termsPending(client),
    hidden,
    noteKind,
    noteText: noteKind ? ACCOUNT_NOTE[noteKind] : "",
    /* 가는 길 잠금 — 감춘 계정은 거래처 정보 창(받는 쪽이 열지 않는다)과 단가 화면(감춘 거래처를 모르고 첫 거래처를 연다)을 잠근다.
       주문 보기 · 정산 보기는 열린다(지난 기록 보기). lockWhy 는 잠긴 버튼의 이유(= 안내 한 줄). */
    lockInfo: hidden,
    lockPricing: hidden,
    lockWhy: hidden ? ACCOUNT_NOTE.hidden : "",
    /* 읽기 값(다른 화면에 있는 값 · 저장하지 않는다) */
    clientNote: note,                                   // 앞뒤 공백만 던 글 · 줄바꿈 그대로 · "" 이면 화면이 '없음'
    customPrices: store.contractCount(client.id),       // 정가와 다른 단가가 걸린 상품 수(거래처 상품단가 '맞춤' 과 같은 판정) · 0 이면 '없음'
    excludeSurcharge: !!client.excludeSurcharge,
    surchargeWord: surchargeWord(!!client.excludeSurcharge),
    channel: channelOf(client),
    linkedAt: link.at || null,
    linkedBy: link.by ? { ...link.by } : null,
  };
}

/* ── 읽기 ─────────────────────────────────────────────── */

/** 기업 목록(메뉴 순서) — [{ id, name, hash }]. */
export function partnerList() {
  return PARTNER_SEED.map((p) => ({ id: p.id, name: p.name, hash: partnerHash(p.id) }));
}
/** 그 계정이 딸린 기업 — { id, name } | null. */
export function partnerOfClient(clientId) {
  const all = store.partners();
  const pid = PARTNER_IDS.find((id) => (all[id]?.clients || []).some((c) => c.id === clientId));
  return pid ? { id: pid, name: partnerName(pid) } : null;
}
/** 그 계정을 기업별 구역(X-6 전용 주문 사이트의 회사 선택지)이 쓰는가 — **저장된** 사이트의 회사 선택지가 그 계정을 가리키면 true
 *  (명세 409 PARTNER_CLIENT_IN_USE · 작업본은 보지 않는다 — 저장하지 않은 선택 때문에 끊기가 막히면 이유를 찾을 수 없다 · 서버도 저장값만 안다).
 *  사이트가 없는 기업은 늘 false. store 를 직접 읽는다 — data/partner-sites.js 가 이 모듈을 부르므로 거꾸로 부르면 순환이 된다. */
export function partnerClientInUse(partnerId, clientId) {
  if (!clientId) return false;
  return store.partnerSiteCompanies(partnerId).some((c) => c.clientId === clientId);
}

/** 기업 하나의 화면 자료(명세 6.11 GET /api/partners/{id} 꼴) — 모르는 기업이면 null.
 *  → { id, name, hash,
 *      accounts: [계정 줄](이은 순서 · 저장소에 없는 거래처 id 는 거른다),
 *      contracts: [{ id, name, startsOn, endsOn, memo, updatedAt, updatedBy, state, word, daysLeft, daysToStart, line, period }](정렬),
 *      notes: [{ id, name, url, memo, updatedAt, updatedBy, edited }](추가한 순서),
 *      channels: [{ channel, accountIds, routes: [{ id, name, enabled, order }] }](딸린 계정의 매출 채널이 '일반' 이 아닐 때만 ·
 *                CLIENT_CHANNELS 순서 · routes = B2C 유입설정 순서 · 사용을 끈 주문경로도 넣는다 · 비면 nochan),
 *      settlementYm }(정산 보기의 달) */
export function partnerView(id, now = new Date()) {
  if (!PARTNER_IDS.includes(id)) return null;
  const e = entryOf(id) || { clients: [], contracts: [], notes: [] };
  const clients = allClients();
  const shared = sharedBizKeys(clients); // 감춘 거래처까지 전체로(관리자 정산회계와 같다)
  const accounts = e.clients
    .map((l) => { const c = clients.find((x) => x.id === l.id); return c ? accountRow(l, c, shared) : null; })
    .filter(Boolean);
  const contracts = e.contracts.map((c) => {
    const st = contractStateOf(c, now);
    return { ...c, ...st, line: contractStateLine(c, st), period: `${c.startsOn} ~ ${c.endsOn}` };
  }).sort(contractCmp);
  const notes = e.notes.map((n) => ({
    ...n,
    edited: n.updatedAt ? `${n.updatedAt} · ${actorLabel(n.updatedBy) || "처리자 기록 없음"} 수정` : "",
  }));
  const routes = b2cChannelList();
  const channels = CLIENT_CHANNELS.filter((ch) => ch !== "일반")
    .map((ch) => ({
      channel: ch,
      accountIds: accounts.filter((a) => a.channel === ch).map((a) => a.id),
      routes: routes.filter((r) => r.salesChannel === ch).map((r) => ({ id: r.id, name: r.name, enabled: !!r.enabled, order: r.order })),
    }))
    .filter((g) => g.accountIds.length > 0);
  return { id, name: partnerName(id), hash: partnerHash(id), accounts, contracts, notes, channels, settlementYm: partnerSettlementYm() };
}

/** 계정 잇기 창의 후보 찾기 — 회사명 · 계정 구분 · 접속 아이디에 `q`(앞뒤 공백을 덜고 · 대소문자 무시)가 들어 있는 거래처.
 *  탈퇴 · 목록에서 감춘 계정 · 이미 이 기업에 딸린 계정은 뺀다. 다른 제휴기업에 딸린 계정은 **잠긴 줄**로 남긴다(takenBy · why).
 *  → { query, empty(검색어 없음 — 찾지 않았다), rows: [{ id, companyName, department, accountId, label, status, statusTone,
 *        locked, takenBy: { id, name } | null, why }] } — 이을 수 있는 줄(회사명 가나다) → 잠긴 줄(회사명 가나다). */
export function partnerLinkCandidates(partnerId, q) {
  const query = String(q ?? "").trim();
  if (!query) return { query, empty: true, rows: [] };
  const needle = query.toLowerCase();
  const all = store.partners();
  const owner = new Map();
  PARTNER_IDS.forEach((pid) => (all[pid]?.clients || []).forEach((c) => owner.set(c.id, pid)));
  const clients = allClients();
  const shared = sharedBizKeys(clients);
  const rows = clients
    .filter((c) => !isWithdrawn(c) && !c.hiddenAt && owner.get(c.id) !== partnerId)
    .filter((c) => [c.companyName, c.department, c.accountId].some((s) => String(s ?? "").toLowerCase().includes(needle)))
    .map((c) => {
      const tp = owner.get(c.id) || null;
      const takenBy = tp ? { id: tp, name: partnerName(tp) } : null;
      return {
        id: c.id, companyName: c.companyName || "", department: String(c.department ?? "").trim(), accountId: c.accountId || "",
        label: displayName(c, shared), status: c.status || "", statusTone: STATUS_TONE[c.status] || "gray",
        locked: !!takenBy, takenBy, why: takenBy ? takenText(takenBy.name) : "",
      };
    });
  const ko = (a, b) => a.companyName.localeCompare(b.companyName, "ko") || a.label.localeCompare(b.label, "ko") || a.id.localeCompare(b.id);
  return { query, empty: false, rows: [...rows.filter((r) => !r.locked).sort(ko), ...rows.filter((r) => r.locked).sort(ko)] };
}
/** 잠긴 후보의 이유(시안 link-result) — 괄호 안은 그 계정이 딸린 제휴기업 이름(메뉴 이름). */
export const takenText = (name) => `이미 다른 제휴기업(${name})에 연결된 계정입니다. 커스텀 제휴기업의 해당 기업 화면에서 먼저 연결을 해제해야 연결할 수 있습니다.`;
/** 찾은 것이 없을 때(시안 link-zero — 검색어 바로 뒤에 조사를 붙이지 않는 꼴로 고쳐 옮김). */
export const linkZeroText = (q) => `‘${q}’ 검색 결과가 없습니다. 이름이나 아이디를 다시 확인해 주세요.`;
/** 결과 수(화면낭독기 status 칸 — 지은 글). */
export const linkCountText = (n) => `검색 결과 ${n}건입니다.`;

/** 끊기 전 판정(확인 창 갈래) — { linked, last(끊으면 0개가 된다), inUse(저장된 전용 주문 사이트의 회사 선택지가 쓴다 — '끊을 수 없는 계정' 창) }. */
export function partnerUnlinkInfo(partnerId, clientId) {
  const e = entryOf(partnerId);
  const linked = !!e && e.clients.some((c) => c.id === clientId);
  const live = e ? e.clients.filter((c) => clientById(c.id)) : [];
  return { linked, last: linked && live.filter((c) => c.id !== clientId).length === 0, inUse: linked && partnerClientInUse(partnerId, clientId) };
}

/* ── 검사 ─────────────────────────────────────────────── */

/** 칸 이름(오류 글 · 푸터) — 조사는 이 정해진 낱말에 붙인다. */
export const CONTRACT_FIELD_WORD = Object.freeze({ name: "계약 이름", startsOn: "시작일", endsOn: "종료일", memo: "메모" });
export const NOTE_FIELD_WORD = Object.freeze({ name: "이름", url: "링크 주소", memo: "메모" });

/** 계약 작업본 검사 — `draft = { name, startsOn, endsOn, memo }`.
 *  → { ok, errors, value: { name, startsOn, endsOn, memo }(저장할 값 — 앞뒤 공백을 던 글), nameLen, memoLen }
 *    errors = 칸 순서(name → startsOn → endsOn → memo)대로 [{ field, code, kind, max? }] · 한 칸에 오류는 하나.
 *      kind: "required"(빔 · 공백뿐) · "tooLong"(이름 50 · 메모 200 초과 — max) · "date"(날짜 꼴이 아님 · 달력에 없는 날) ·
 *            "order"(끝나는 날 < 시작일 — 오류는 끝나는 날 칸에 · 같은 날은 받는다)
 *      code: required · tooLong → PARTNER_CONTRACT_INVALID · date · order → PARTNER_CONTRACT_DATE_INVALID */
export function partnerContractCheck(draft = {}) {
  const name = String(draft.name ?? "").trim();
  const startsOn = String(draft.startsOn ?? "").trim();
  const endsOn = String(draft.endsOn ?? "").trim();
  const memo = String(draft.memo ?? "").trim();
  const nameLen = charLen(name);
  const memoLen = charLen(memo);
  const errors = [];
  const E = PARTNER_ERR;
  if (!name) errors.push({ field: "name", code: E.CONTRACT_INVALID, kind: "required" });
  else if (nameLen > PARTNER_CONTRACT_NAME_MAX) errors.push({ field: "name", code: E.CONTRACT_INVALID, kind: "tooLong", max: PARTNER_CONTRACT_NAME_MAX });
  const sOk = isYmd(startsOn);
  if (!startsOn) errors.push({ field: "startsOn", code: E.CONTRACT_INVALID, kind: "required" });
  else if (!sOk) errors.push({ field: "startsOn", code: E.CONTRACT_DATE_INVALID, kind: "date" });
  if (!endsOn) errors.push({ field: "endsOn", code: E.CONTRACT_INVALID, kind: "required" });
  else if (!isYmd(endsOn)) errors.push({ field: "endsOn", code: E.CONTRACT_DATE_INVALID, kind: "date" });
  else if (sOk && endsOn < startsOn) errors.push({ field: "endsOn", code: E.CONTRACT_DATE_INVALID, kind: "order" });
  if (memoLen > PARTNER_CONTRACT_MEMO_MAX) errors.push({ field: "memo", code: E.CONTRACT_INVALID, kind: "tooLong", max: PARTNER_CONTRACT_MEMO_MAX });
  return { ok: errors.length === 0, errors, value: { name, startsOn, endsOn, memo }, nameLen, memoLen };
}

/** 다른 점 작업본 검사 — `draft = { name, url, memo }`.
 *  → { ok, errors, value: { name, url, memo }, nameLen, urlLen, memoLen }
 *    errors(name → url → memo): name required · tooLong(30) → PARTNER_NOTE_INVALID ·
 *      url(비면 통과 · 선택 칸) "tooLong"(500) · "scheme"(https:// 로 시작하지 않음 — 시안 문장) · "form"(https:// 로 시작하지만
 *      주소로 읽히지 않음 · 공백 · 호스트 없음) → PARTNER_NOTE_URL_INVALID · memo tooLong(500) → PARTNER_NOTE_INVALID */
export function partnerNoteCheck(draft = {}) {
  const name = String(draft.name ?? "").trim();
  const url = String(draft.url ?? "").trim();
  const memo = String(draft.memo ?? "").trim();
  const nameLen = charLen(name);
  const urlLen = charLen(url);
  const memoLen = charLen(memo);
  const errors = [];
  const E = PARTNER_ERR;
  if (!name) errors.push({ field: "name", code: E.NOTE_INVALID, kind: "required" });
  else if (nameLen > PARTNER_NOTE_NAME_MAX) errors.push({ field: "name", code: E.NOTE_INVALID, kind: "tooLong", max: PARTNER_NOTE_NAME_MAX });
  if (url) {
    if (urlLen > PARTNER_NOTE_URL_MAX) errors.push({ field: "url", code: E.NOTE_URL_INVALID, kind: "tooLong", max: PARTNER_NOTE_URL_MAX });
    else if (!/^https:\/\//i.test(url)) errors.push({ field: "url", code: E.NOTE_URL_INVALID, kind: "scheme" });
    else if (!isPartnerUrl(url)) errors.push({ field: "url", code: E.NOTE_URL_INVALID, kind: "form" });
  }
  if (memoLen > PARTNER_NOTE_MEMO_MAX) errors.push({ field: "memo", code: E.NOTE_INVALID, kind: "tooLong", max: PARTNER_NOTE_MEMO_MAX });
  return { ok: errors.length === 0, errors, value: { name, url, memo }, nameLen, urlLen, memoLen };
}

/** 칸 아래 오류 줄의 글 — 검사 오류 하나 → 문장(시안 글 · 없는 것은 같은 꼴로 지은 글). */
export function partnerErrorText(err, kind = "contract") {
  if (!err) return "";
  const word = (kind === "note" ? NOTE_FIELD_WORD : CONTRACT_FIELD_WORD)[err.field] || "";
  /* 조사는 정해진 칸 이름에만 붙는다 — 받침 없는 낱말('메모' · '링크 주소')만 는/를 */
  const soft = err.field === "memo" || err.field === "url";
  if (err.kind === "required") return `${word}${soft ? "를" : "을"} 입력해 주세요.`;
  if (err.kind === "tooLong") return `${word}${soft ? "는" : "은"} ${err.max}자까지 입력할 수 있습니다.`;
  if (err.kind === "date") return "날짜를 YYYY-MM-DD 형식으로 입력해 주세요.";
  if (err.kind === "order") return "종료일은 시작일보다 앞설 수 없습니다.";
  if (err.kind === "scheme") return "주소는 https:// 로 시작해야 합니다.";
  if (err.kind === "form") return "주소 형식을 확인해 주세요(예: https://order.example.com).";
  return "";
}
/** 계약 창 푸터 — 빈 필수 칸만 남았을 때의 한 문장(시안 '계약 이름과 시작일, 끝나는 날을 입력해 주세요.' 꼴 · 조사는 정해진 낱말에).
 *  `fields` = 빈 필수 칸 이름 배열(name · startsOn · endsOn 순서로 거른다) · 비면 "". */
export function contractMissingText(fields) {
  const words = ["name", "startsOn", "endsOn"].filter((f) => (fields || []).includes(f)).map((f) => CONTRACT_FIELD_WORD[f]);
  if (!words.length) return "";
  if (words.length === 1) return `${words[0]}을 입력해 주세요.`;
  if (words.length === 2) return `${words[0]}과 ${words[1]}을 입력해 주세요.`;
  return `${words[0]}과 ${words[1]}, ${words[2]}을 입력해 주세요.`;
}

/* ── 쓰기 ─────────────────────────────────────────────── */

const fail = (error, more = {}) => ({ ok: false, error, ...more });
const write = (fn) => (store.setPartners(fn) ? null : fail(STORAGE_FULL));
const stamp = (now) => ({ updatedAt: fmtAt(now instanceof Date ? now : new Date()), updatedBy: currentActor() });

/** 계정 잇기 — 이 기업의 맨 끝에 붙인다(명세 6.11 PUT clients 의 한 건짜리). 승인대기 · 반려 계정도 이을 수 있다(막는 것은 탈퇴 · 감춤뿐).
 *  → { ok: true, account(partnerView 의 계정 줄) } | { ok: false, error, takenBy? } */
export function partnerLink(partnerId, clientId, now = new Date()) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  const c = clientById(clientId);
  if (!c) return fail(PARTNER_ERR.CLIENT_NOT_FOUND);
  const all = store.partners();
  if ((all[partnerId]?.clients || []).some((x) => x.id === clientId)) return fail(PARTNER_ERR.CLIENT_LINKED);
  const other = partnerOfClient(clientId);
  if (other) return fail(PARTNER_ERR.CLIENT_TAKEN, { takenBy: other });
  if (isWithdrawn(c) || c.hiddenAt) return fail(PARTNER_ERR.CLIENT_UNAVAILABLE);
  const link = { id: clientId, at: fmtAt(now instanceof Date ? now : new Date()), by: currentActor() };
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], clients: [...(p[partnerId]?.clients || []), link] } }));
  if (bad) return bad;
  const account = (partnerView(partnerId, now)?.accounts || []).find((a) => a.id === clientId) || null;
  return { ok: true, account };
}

/** 계정 끊기 — 계정의 주문 · 단가 · 정산 기록은 그대로다. 마지막 계정도 끊을 수 있다(0개 허용).
 *  → { ok: true, last(남은 계정 0), remaining } | { ok: false, error } */
export function partnerUnlink(partnerId, clientId) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  const e = entryOf(partnerId);
  if (!e || !e.clients.some((c) => c.id === clientId)) return fail(PARTNER_ERR.CLIENT_NOT_FOUND);
  if (partnerClientInUse(partnerId, clientId)) return fail(PARTNER_ERR.CLIENT_IN_USE);
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], clients: p[partnerId].clients.filter((c) => c.id !== clientId) } }));
  if (bad) return bad;
  const remaining = (partnerView(partnerId)?.accounts || []).length;
  return { ok: true, last: remaining === 0, remaining };
}

/** 계약 추가 — `draft = { name, startsOn, endsOn, memo? }`. → { ok: true, contract(상태 붙은 줄) } | { ok: false, error, errors? } */
export function partnerContractAdd(partnerId, draft = {}, now = new Date()) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  const chk = partnerContractCheck(draft);
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  const row = { id: newPartnerContractId(), ...chk.value, ...stamp(now) };
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], contracts: [...(p[partnerId]?.contracts || []), row] } }));
  if (bad) return bad;
  return { ok: true, contract: viewContract(partnerId, row.id, now) };
}
/** 계약 수정 — `patch` 의 칸만(name · startsOn · endsOn · memo). 값이 그대로면 쓰지 않고(수정 기록이 쌓이지 않게) 성공 · changed:false.
 *  → { ok: true, contract, changed } | { ok: false, error, errors? } */
export function partnerContractUpdate(partnerId, contractId, patch = {}, now = new Date()) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  const cur = (entryOf(partnerId)?.contracts || []).find((c) => c.id === contractId);
  if (!cur) return fail(PARTNER_ERR.CONTRACT_NOT_FOUND);
  const chk = partnerContractCheck({ ...cur, ...patch });
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  const v = chk.value;
  if (v.name === cur.name && v.startsOn === cur.startsOn && v.endsOn === cur.endsOn && v.memo === (cur.memo || "")) {
    return { ok: true, changed: false, contract: viewContract(partnerId, contractId, now) };
  }
  const next = { ...cur, ...v, ...stamp(now) };
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], contracts: p[partnerId].contracts.map((c) => (c.id === contractId ? next : c)) } }));
  if (bad) return bad;
  return { ok: true, changed: true, contract: viewContract(partnerId, contractId, now) };
}
/** 계약 삭제(잘못 입력한 것만 — 끝난 계약은 지우지 않아도 '끝남' 으로 남는다). → { ok: true } | { ok: false, error } */
export function partnerContractRemove(partnerId, contractId) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  if (!(entryOf(partnerId)?.contracts || []).some((c) => c.id === contractId)) return fail(PARTNER_ERR.CONTRACT_NOT_FOUND);
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], contracts: p[partnerId].contracts.filter((c) => c.id !== contractId) } }));
  return bad || { ok: true };
}

/** 다른 점 추가 — `draft = { name, url?, memo? }` · 맨 끝에. → { ok: true, note } | { ok: false, error, errors? } */
export function partnerNoteAdd(partnerId, draft = {}, now = new Date()) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  const chk = partnerNoteCheck(draft);
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  const row = { id: newPartnerNoteId(), ...chk.value, ...stamp(now) };
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], notes: [...(p[partnerId]?.notes || []), row] } }));
  if (bad) return bad;
  return { ok: true, note: viewNote(partnerId, row.id) };
}
/** 다른 점 수정 — `patch` 의 칸만(name · url · memo). 값이 그대로면 쓰지 않고 성공 · changed:false. */
export function partnerNoteUpdate(partnerId, noteId, patch = {}, now = new Date()) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  const cur = (entryOf(partnerId)?.notes || []).find((n) => n.id === noteId);
  if (!cur) return fail(PARTNER_ERR.NOTE_NOT_FOUND);
  const chk = partnerNoteCheck({ ...cur, ...patch });
  if (!chk.ok) return fail(chk.errors[0].code, { errors: chk.errors });
  const v = chk.value;
  if (v.name === cur.name && v.url === (cur.url || "") && v.memo === (cur.memo || "")) {
    return { ok: true, changed: false, note: viewNote(partnerId, noteId) };
  }
  const next = { ...cur, ...v, ...stamp(now) };
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], notes: p[partnerId].notes.map((n) => (n.id === noteId ? next : n)) } }));
  if (bad) return bad;
  return { ok: true, changed: true, note: viewNote(partnerId, noteId) };
}
/** 다른 점 삭제. → { ok: true } | { ok: false, error } */
export function partnerNoteRemove(partnerId, noteId) {
  if (!PARTNER_IDS.includes(partnerId)) return fail(PARTNER_ERR.NOT_FOUND);
  if (!(entryOf(partnerId)?.notes || []).some((n) => n.id === noteId)) return fail(PARTNER_ERR.NOTE_NOT_FOUND);
  const bad = write((p) => ({ ...p, [partnerId]: { ...p[partnerId], notes: p[partnerId].notes.filter((n) => n.id !== noteId) } }));
  return bad || { ok: true };
}

const viewContract = (pid, id, now) => (partnerView(pid, now)?.contracts || []).find((c) => c.id === id) || null;
const viewNote = (pid, id) => (partnerView(pid)?.notes || []).find((n) => n.id === id) || null;
