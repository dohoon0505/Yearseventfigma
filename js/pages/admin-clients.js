/* ============================================================
   admin-clients.js — 거래처 정보관리
   상단 필터(상태 탭 + 검색 + '약관 동의 전만 보기' 칩) · 가입 승인/거부 워크플로 · 상세/수정/생성/삭제.
   store.clients(영속). 모달은 HModal 규격(hm-field/hm-btn) + 커스텀 드롭다운.
   S-04(2026-10-16): 관리자가 등록해 아직 약관에 동의하지 않은 거래처를 목록(회사명 아래 배지 + 첫 명세서 일정)과
   정보 창(머리 칩 + 배너 + 임시비밀번호 즉시 발급)에서 늘 보인다 — 아래 '약관 동의 전' 블록.
   약관 v0.3(2026-11-11): '거래처 삭제' 는 세 갈래다(바로 지움 · 잠김 · 목록에서 감추기 — 아래 deleteKindOf) · 계산서 이메일 필수(T27).
   ============================================================ */
import { html, setHTML, on, qs, qsa } from "../dom.js";
import { makeToast } from "../toast.js";
import { icon } from "../icons.js";
import { store, MSG_RECEIVE, newContactId } from "../store.js";
import { onContactPhoneInput, contactPhoneOk, contactPhoneNeed, contactPhoneOdd, contactPhoneLong } from "../util/phone.js";
import { pageTitle, tableGrid, openModal, makeDropdown, openLightbox } from "../ui.js";
import { openDialog, dlgRule, dlgRow, dlgActions, bindRadioGroup, linkReason } from "../util/dialog.js";
import { autosize, openDeleteConfirm, bindOrdMenu } from "../util/order-screen.js";
import { attachmentOf, fileSizeLabel } from "../util/image.js";
import { INVOICE_DAYS, CLIENT_CHANNELS, CLIENT_STATUSES } from "../data/admin-mock.js";
import { deadlineDayOf, invoiceDayOf, invoiceDayEffectiveFrom, periodLabel, shiftPeriod, MIN_CONSENT_DAYS, invoiceDayRangeLabel, fmtMdHm, fmtKoShortTime, fmtAt } from "../data/settlement-rules.js";
import { termsPending } from "../util/client.js";
import { withdrawBlockOf, WITHDRAWN, isWithdrawn, WITHDRAWN_LOCK, withdrawnDay } from "../util/withdraw.js";
import { termsWatchOf, noScheduleLeadOf } from "../util/settlement.js";
import { normalizeBiz, sharedBizKeys, onBizInput } from "../util/biz.js";
import { formatDateLabel } from "../util/date.js";
import { ensurePostcode, openPostcode } from "../util/postcode.js";
import { openContactsModal } from "../util/contacts-modal.js";
import { setFocusClient, takeFocusClient } from "../session.js";
import { b2bList } from "../data/b2b-mock.js";

/* 거래처 상태는 넷이다(2026-10-22 운영자 답 A — '정지' 를 없애고 '탈퇴' 를 뒀다). 활성·승인대기·반려 사이는 지금처럼 양방향이고,
   **탈퇴는 되돌리지 않는다**(다시 쓰려면 새로 가입) — 탈퇴한 거래처는 상태 칸이 모두 잠긴다. 탈퇴는 끝나지 않은 정산이 없을 때만
   누를 수 있다(판정 util/withdraw.js `withdrawBlockOf`). 순서·낱말은 data/admin-mock.js `CLIENT_STATUSES` 한 벌이다. */
const STATUS_OPTS = CLIENT_STATUSES;
/* 구 시스템 계약체결 리스트(302)의 '계약요청유형'. 별도 화면 대신 거래처 레코드에
   붙였다 — 승인대기 탭이 이미 파이프라인 역할을 하므로 화면을 하나 더 두지 않는다. */
const SALES_ROUTES = ["미지정", "우체국 문서발송", "업체 방문영업", "SNS", "셀프 가입", "지인 소개", "기타"];
const TABS = [{ value: "all", label: "전체" }, ...STATUS_OPTS.map((v) => ({ value: v, label: v }))];

/* ── 필드 서술자 — 시안의 원장 카드 단위로 나눈다 ──────────────
   서술자: { k, label, req, type, ph, options, ddLabel, help, num, find }
   type: (없음)=text · select · seg · textarea · attach · static
   ⚠️ `managerName`·`contact` 는 **없앴다**(시안). 이관 실데이터 19곳 전부 비어 있었고,
      연락 주체는 담당자 저장공간으로 일원화된다. `accountId`·`password` 는 레일,
      `status` 는 헤더 pill 로 옮겼다. */
const CARD_COMPANY = [
  { k: "companyName", label: "회사명", req: true },
  { k: "bizNumber", label: "사업자번호", req: true, num: true, biz: true },
  { k: "ceoName", label: "대표자명", req: true, ph: "사업자등록증 기준" },
  /* '부서·직위'가 아니라 **계정 구분**이다 — 같은 사업자번호를 가르는 라벨.
     구 시스템의 거래처도 그 용도로 썼다(데모는 법무법인 한결 C008 '정민수 변호사' / C015 '윤지아 변호사' 가 그 모양 — 회사·사람 이름은 가상). */
  { k: "department", label: "계정 구분", hint: true, ph: "예) 정민수 변호사 · 총무팀" },
  /* 사업장주소도 **필수**다(2026-10-30 운영자 결정 BB1) — 바로빌 계산서 발급 규격에서 공급받는자 주소가 필수 칸이라
     비어 있으면 자동 발급이 거부될 수 있다. 가입(register.js)은 이미 필수였다. */
  { k: "address", label: "사업장주소", req: true, find: true },
];
const CARD_BILL = [
  /* 아래로 연다 — 카드 첫 줄이라 위 공간이 113px 뿐이고 패널은 240px 다(유입 경로는 반대).
     선택지는 동의 기간이 3일 이상인 날뿐이다(2026-09-25 결정). 제한 전에 저장된 값(8~10·26~28)은 트리거에
     그대로 보여 주고 조용히 바꾸지 않는다 — 그 값으로 이미 발급된 달이 있다. */
  { k: "invoiceDay", label: "발급일", type: "select", down: true, options: () => INVOICE_DAYS,
    ddLabel: (v) => (INVOICE_DAYS.includes(String(v)) ? `매월 ${v}일` : `매월 ${v}일 · 현재 선택할 수 없는 일자`) },
  /* 계산서 이메일도 **필수**다(약관 v0.3 T27 · 2026-11-11) — 계산서가 이 주소로 가고, 거래 조건을 정하거나 바꾸면 이 주소로 정산·회계
     담당자에게 알린다(V10-19). 형식 검사는 포털 회사정보 수정·가입 3단계와 같다(EMAIL_RE). */
  { k: "email", label: "계산서 이메일", req: true, ph: "계산서를 수신할 이메일 주소" },
  { type: "static", label: "정산 일정" },
  { k: "channel", label: "매출 채널", type: "seg", options: CLIENT_CHANNELS,
    help: "'일반' 외 채널은 대시보드에서 B2B 합계와 분리되어 별도 매출 카드로 표시됩니다." },
];
const CARD_SALES = [
  { k: "bizLicense", label: "사업자등록증", type: "attach" },
  { k: "joinDate", label: "가입일", num: true },
  { k: "salesRoute", label: "유입 경로", type: "select", options: () => SALES_ROUTES },
  { k: "salesDate", label: "영업·요청일", num: true, ph: "2025-06-20" },
  { k: "salesMemo", label: "영업 메모", type: "textarea", ph: "예) 3월 방문 상담, 경조화환 월 20건 예상" },
];
/** 저장 게이트 — [키, 사람이 읽을 이름]. 중복 사업자번호가 있으면 계정 구분이 여기 붙는다.
 *  사업장주소는 2026-10-30 운영자 결정 BB1 로 더했다(바로빌 공급받는자 주소 필수) · 계산서 이메일은 2026-11-11 약관 v0.3 T27 로 더했다 —
 *  포털 회사정보 수정(settlement.js)과 같은 다섯이다. */
const REQUIRED = [["companyName", "회사명"], ["bizNumber", "사업자번호"], ["ceoName", "대표자명"], ["address", "사업장주소"], ["email", "계산서 이메일"]];
/* 포털 회사정보 수정(settlement.js)·가입 3단계와 같은 형식 검사 — 비어 있으면 위 필수가 먼저 말한다. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* 상태 점 색 — 화면마다 다르면 같은 상태를 다시 배워야 한다(주문 ORDER_STATUS_STYLE 과 같은 취지) */
const STATUS_DOT = {
  "활성": "var(--c-success-ink)",
  "승인대기": "var(--c-warn-soft-ink)",
  "반려": "var(--c-text-4)",
  /* 예전 '정지' 자리의 색을 그대로 물려받았다(새 모양 없음 · 탈퇴의 색은 디자이너 몫) */
  [WITHDRAWN]: "var(--c-danger-ink)",
};

/** 그 거래처에 등록된 담당자 수 — 목록 배지와 다이얼로그 제목이 같이 읽는다. */
const contactCount = (id) => store.contactsOf(id).length;

/* ── 거래처 삭제 = 감추기 (약관 v0.3 T20 · V23 · 2026-11-11) ─────────────────────────────
   보관 기간이 남은 기록(주문·정산 · 반려한 가입 신청서 6개월 — P4)은 지우지 않는다. 그래서 '거래처 삭제' 자리는 세 갈래다:
     delete — 보관할 기록이 하나도 없다(B2B 주문 0건 · 반려한 신청서 없음 · 탈퇴하지 않음) → 지금처럼 바로 지운다(store.removeClient)
     locked — 기록이 있는데 탈퇴하지 않았다 → 잠근다(⋯ 메뉴 잠긴 항목 · 목록 잠긴 휴지통 — 누르면 이유 토스트)
     hide   — 탈퇴했다(탈퇴한 계정의 아이디·사업자 정보도 보관 기록이다 — 아래 ⚠️) → '목록에서 감추기'(store.hideClient — 거래처 목록·단가 화면에서만 빠진다 ·
              정산회계·대쉬보드·주문 목록은 지난 기록을 그대로 보인다 · 감춘 기록은 화면 없이 서버 자료로만 본다 — V23 ①)
   판정은 이 함수 하나다 — 목록 휴지통 · 창의 ⋯ 메뉴 · 확인 창을 확정하는 순간이 같은 값을 본다. 주문은 취소한 주문도 센다(수수료 ·
   보관 기록). '반려한 신청서' 는 반려 상태인 레코드다.
   ⚠️ **탈퇴한 거래처는 주문이 없어도 늘 감춘다** — 탈퇴하면 접속 아이디·사업자 정보를 탈퇴한 날부터 5년 남기고 아이디는 다시 쓰지
   못하게 한다(개인정보 동의서 '보관 기간' · V8/P4 · V19). 바로 지우면 store.accountIdTaken 이 그 아이디를 놓아 다른 가입이 같은
   아이디를 쓸 수 있었다(검토 2026-11-11).
   `withOrders` 는 목록이 한 번 그릴 때 미리 센 거래처 id 집합(줄마다 주문 전체를 훑지 않게) — 없으면 여기서 센다. */
function deleteKindOf(client, withOrders) {
  if (isWithdrawn(client)) return { kind: "hide" };
  const hasOrders = withOrders ? withOrders.has(client.id) : b2bList().some((o) => o.clientId === client.id);
  const rejected = client.status === "반려";
  if (!hasOrders && !rejected) return { kind: "delete" };
  return {
    kind: "locked",
    reason: `${hasOrders ? "주문·정산 기록이" : "반려한 가입 신청서가"} 있어 바로 삭제할 수 없습니다. 탈퇴 처리 후 목록 미노출 처리할 수 있습니다`,
  };
}
const ordersClientIds = () => new Set(b2bList().map((o) => o.clientId));
/** 목록에 보이는 거래처 — 감춘 거래처(hiddenAt)를 뺀다. id 매기기(nextId)·아이디 중복·사업자번호 중복 안내는 감춘 거래처도 센다(지우지 않았다). */
const listedClients = () => store.get().clients.filter((c) => !c.hiddenAt);

/** 거래처 삭제·감추기 확인의 문구 — **모달 안(⋯ 메뉴)과 목록이 같은 말을 해야 한다.**
    예전엔 호출부가 둘인데 문구를 각자 넘겨, 한쪽만 고치면 조용히 갈렸다
    (실제로 제목이 `주문서를 삭제할까요?` 인 채로 남아 거래처를 지울 때도 그렇게 물었다).
    `kind` 는 deleteKindOf 의 delete | hide(locked 는 확인 창을 열지 않는다). 예전 두 문장('…정산·주문 정보가 모두 삭제되며' ·
    탈퇴한 거래처 '남겨 둔 지난 주문·정산 기록도 함께 사라집니다')은 기록을 지우던 때의 말이라 바꿨다(T20). */
const deleteCopy = (client, kind) => (kind === "hide"
  ? {
      eyebrow: client.accountId || client.companyName,
      title: `${client.companyName} 거래처를 목록 미노출 처리하시겠습니까?`,
      okLabel: "목록 미노출 처리",
      /* 지우지 않는 동작이라 기본 힌트('…삭제됩니다')를 쓰지 않는다 */
      hintOff: "확인에 체크해야 목록 미노출 처리됩니다",
      hintOn: "목록 미노출 처리할 수 있습니다",
      /* 탈퇴한 거래처는 주문이 없어도 감춘다(아이디·사업자 정보 보관 — deleteKindOf ⚠️) — 그래서 무엇이 남는지 계정부터 말한다 */
      desc: html`거래처 목록에서만 제외됩니다. 계정(아이디)·사업자 정보와 지난 주문·정산 기록은 보관 기간 동안 유지되며(아이디는 다시 사용할 수 없습니다), 거래처 정산회계의 이전 월 숫자도 변경되지 않습니다.`,
    }
  : {
      eyebrow: client.accountId || client.companyName,
      title: `${client.companyName} 거래처를 삭제하시겠습니까?`,
      okLabel: "거래처 삭제",
      desc: html`계정(아이디·비밀번호)과 단가가 삭제되며 복구할 수 없습니다. 이 거래처에는 보관할 주문·정산 기록이 없습니다.`,
    });

/** 정산 일정 안내문 — 초기 렌더와 부분 갱신이 **같은 문장**을 쓰게 한 곳에 둔다.
    사본이 둘이던 때, 발급일 드롭다운을 건드리는 순간 두 문장이 갈렸다.
    마감일(10일/28일)은 settlement-rules.js `deadlineDayOf` 단일 소스 — 여기서 숫자를 다시 적지 않는다.
    옛 문구의 "(최대 N일)" 은 **이번 달** 말일이라 거래처와 무관한 숫자였다(그 계산이 0-based 월
    함정으로 다음 달 말일이 나오던 결함까지 있었다). 뺐다. */
function invoiceHelpText(invoiceDay) {
  const day = invoiceDayOf({ invoiceDay });
  const dl = deadlineDayOf(day);
  /* 발급일 변경의 **적용 시점**을 같은 문단에서 말한다 — 안 적으면 관리자는 바꾸는 순간 과거 달까지
     다시 계산된다고 오해한다(실제로는 이미 발급된 달을 그대로 두는 것이 규칙이다). */
  const from = invoiceDayEffectiveFrom(new Date());
  return `매월 ${day}일 10:00에 전월 귀속 거래명세서가 발급됩니다. 계산서 발급 동의 마감은 동일 월 ${dl}일 13:00이며, `
    + `마감까지 동의가 없으면 그 시각에 자동 동의됩니다. 계산서 작성일자는 `
    + (day <= 10 ? "귀속월 말일" : `동의일(자동 동의면 ${dl}일)`)
    + `, 정산기한은 발급일이 속한 월의 말일입니다. `
    + `발급일을 변경하면 ${periodLabel(from)} 귀속분(${periodLabel(shiftPeriod(from, 1))} 발급)부터 적용되고, 이미 발급된 월은 변경되지 않습니다. `
    + `발급일은 동의 기간이 ${MIN_CONSENT_DAYS}일 이상 확보되는 ${invoiceDayRangeLabel()} 중에서 선택합니다. `
    /* 발급일은 거래처가 고르는 값이다(가입 4단계 · 포털 회사정보 수정) — 직원은 요청을 받았을 때만 바꾼다(약관 v0.3 T28 · 2026-11-11). */
    + `거래처가 요청한 경우에만 변경하세요.`;
}

const PILL = { "활성": "pill--success", "승인대기": "pill--warn", "반려": "pill--gray", [WITHDRAWN]: "pill--danger" };
const statusPill = (s) => html`<span class="pill ${PILL[s] ?? "pill--gray"}">${s}</span>`;

/** 지금 시각 "오후 2:53" — 변경 이력·저장 표시에 쓴다(주문 모달과 같은 포맷). */
const nowHM = () => new Date().toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });

/** 키보드 포커스를 잃었는가 — 누른 버튼이 다시 그려져 DOM 에서 떨어지면 브라우저가 포커스를 body 로 돌린다. */
const focusLost = () => { const a = document.activeElement; return !a || a === document.body || !a.isConnected; };

/* ── 약관 동의 전 (S-04 · 명세 3.1 · N18) ─────────────────────────────
   관리자가 등록한 거래처는 약관 기록 없이 '활성'으로 생기고, 첫 로그인 게이트에서 처음 동의한다. 첫 명세서 마감까지
   동의가 없으면 그 달은 자동 동의되지 않는다(명세 3.4 예외표) — 직원이 미리 연락하도록 목록·정보 창에 늘 보인다.
   판정은 util/client.js `termsPending`, 일정·상태는 util/settlement.js `termsWatchOf`(settlementOf 파생) 한 곳이다 —
   화면이 날짜로 상태를 짐작하지 않는다. 약관 버전이 올라 재동의를 기다리는 계정은 '약관 동의 전'이 아니다. */
/** 임시비밀번호 유효시간 — 명세 8.1 '유효기간 24시간'. ⚠️ 데모 로그인은 만료를 검사하지 않는다(HANDOFF). */
const TEMP_PW_TTL = 24 * 60 * 60 * 1000;
/** 귀속월 목록 → "9월분" · "8·9월분" */
const monthsShort = (list) => `${list.map((h) => Number(h.ym.slice(5))).join("·")}월분`;
/** "10-28 13:00" 을 **한 덩어리**로 — 1280 에서 회사명 칸이 ≈220px 라 줄이 접힌다. 날짜·시각 사이를 NBSP 로만 묶었더니
 *  이번엔 하이픈 뒤에서 '마감 10- / 28 13:00' 으로 갈렸다(하이픈 뒤도 줄바꿈 자리다 — 실측). nowrap 조각으로 감싼다. */
const mdHm = (d) => html`<span class="cli-tsched__dt">${fmtMdHm(d)}</span>`;
/** 발급까지 남은 날 — 오늘이면 '오늘 발급'(대쉬보드 경고와 같은 낱말) */
const ddayText = (n) => (n <= 0 ? "오늘 발급" : `D-${n}`);

/**
 * 목록 회사명 칸 아래 한 줄의 조각들 `[{ text, hot }]`. 약관에 동의한 거래처면 null.
 * hot(빨강)은 7일 이내 발급 · 발급 뒤 마감 전 · **마감이 지나도 약관 동의 전이면 남는다**(운영자 결정 6) —
 * 마감이 지난 달은 '9월분 마감 지남 · 자동 동의 안 함' 에 다음 명세서 일정을 잇는다.
 */
function termsLineParts(client, now) {
  if (!termsPending(client)) return null;
  const w = termsWatchOf(client, now);
  /* 일정이 없을 때의 문장은 정보 창 배너와 같은 판정(noScheduleLeadOf — 배송 전 주문만 있으면 '아직 배송완료된 주문이 없어' · 2026-10-23
     운영자 결정 F2). */
  if (!w) return [{ text: noScheduleLeadOf(client), hot: false }];
  const out = [];
  if (w.held.length) out.push({ text: `${monthsShort(w.held)} 마감 경과 · 자동 동의 미적용`, hot: true });
  const n = w.next;
  if (n) {
    out.push(n.phase === "open"
      ? { text: html`${n.first ? "" : monthsShort([n]) + " "}명세서 발급 완료 · 마감 ${mdHm(n.deadline)}`, hot: true }
      : { text: html`${n.first ? "첫" : "다음"} 명세서 ${mdHm(n.issueAt)} · ${ddayText(n.dDay)}`, hot: n.dDay <= 7 });
  }
  return out;
}
/** 목록 회사명 칸 아래 '탈퇴 · YYYY-MM-DD' — 탈퇴한 날을 상태 칸(92px) 대신 약관 일정 줄과 같은 글자 자리에 적는다(새 모양 없음).
 *  탈퇴한 시각이 없는 레코드(옛 기록)는 상태 칸의 '탈퇴' 로 충분해 아무것도 붙이지 않는다. */
function withdrawnLine(client) {
  const d = isWithdrawn(client) ? withdrawnDay(client) : "";
  return d ? html`<div class="cli-terms"><span class="cli-tsched">탈퇴 · ${d}</span></div>` : "";
}
/** 목록 회사명 칸의 '약관 동의 전' 배지 + 일정 한 줄. 약관에 동의한 거래처는 빈 문자열. */
function termsLine(client, now) {
  const parts = termsLineParts(client, now);
  if (!parts) return "";
  return html`<div class="cli-terms">
    <span class="cli-tbadge">약관 동의 전</span>
    ${parts.map((p) => html`<span class="cli-tsched ${p.hot ? "is-hot" : ""}">${p.text}</span>`)}
  </div>`;
}
/** 임시비밀번호 무작위 10자(헷갈리는 글자 I·l·O·0·1 제외) */
function makeTempPassword() {
  const CH = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let pw = "";
  for (let i = 0; i < 10; i++) pw += CH[Math.floor(Math.random() * CH.length)];
  return pw;
}

function nextId(clients) {
  const max = clients.reduce((m, c) => Math.max(m, parseInt(String(c.id).replace(/\D/g, ""), 10) || 0), 0);
  return "C" + String(max + 1).padStart(3, "0");
}

export function mount(root, { nav }) {
  // expanded: 펼쳐 둔 사업자번호(정규화) 집합. 재렌더로 DOM이 통째로 갈리므로
  // 접힘 상태는 반드시 state 에서 읽는다(클래스 토글 방식은 검색 한 글자에 초기화됨).
  // termsOnly: '약관 동의 전만 보기' 칩(S-04). 상태 탭과 **다른 축**이다 — '활성 + 약관 동의 전'이 함께 성립한다.
  const state = { tab: "all", search: "", expanded: new Set(), termsOnly: false };
  /* 목록 한 번 그리는 동안 같은 시각으로 판정한다(줄마다 new Date() 면 경계 시각에 줄끼리 갈린다). */
  let listNow = new Date();
  /* 목록 한 번 그리는 동안 주문이 있는 거래처 id — 휴지통 칸의 세 갈래(deleteKindOf)를 줄마다 주문 전체를 훑지 않고 가린다. */
  let listOrders = new Set();
  let activeModal = null;
  let saveTimer = null;
  const toast = makeToast();

  function closeModal() {
    if (activeModal) { activeModal.close(); activeModal = null; }
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  }
  /** 목록 표는 쓰기마다 refreshList 로 다시 그려진다 — 누른(또는 창을 연) 표 버튼이 DOM 에서 떨어져 포커스가 body 로 빠졌으면
   *  같은 거래처 줄의 버튼으로 옮긴다. 필터로 그 줄이 사라졌으면 그대로 둔다. */
  const focusRowBtn = (id, ...actions) => {
    if (!focusLost()) return;
    for (const a of actions) {
      const b = qs(root, `[data-action='${a}'][data-id='${id}']`);
      if (b) { b.focus(); return; }
    }
  };
  /** 삭제하면 그 줄이 통째로 사라져 같은 줄의 버튼이 없다 — 포커스가 body 로 빠지면(실측: 목록 휴지통 · 창의 ⋯ › 거래처 삭제)
   *  **그 자리에 올라온 줄**(지운 줄이 마지막이었으면 새 마지막 줄)의 연필로 옮긴다. 지운 줄이 목록에 없었거나 표가 비면
   *  '신규 거래처 등록'. 순번은 지우기 **전에** `editIndex` 로 잰다. */
  const editIndex = (id) => qsa(root, "[data-action='edit']").findIndex((b) => b.dataset.id === id);
  const focusAfterDelete = (idx) => {
    if (!focusLost()) return;
    const btns = qsa(root, "[data-action='edit']");
    const b = (idx >= 0 && btns[Math.min(idx, btns.length - 1)]) || qs(root, "[data-action='new']");
    if (b) b.focus();
  };

  /** 자식 필드(계정 구분) 매칭 — 이 경우에만 그룹을 자동으로 펼친다.
      담당자명은 더 이상 거래처 레코드에서 관리하지 않으므로 검색 대상에서 뺐다. */
  const matchesChild = (c, q) => (c.department || "").includes(q);
  const matchesParent = (c, q) => c.companyName.includes(q) || c.bizNumber.includes(q);

  /* 목록은 감춘 거래처를 뺀 것(listedClients — 약관 v0.3 T20 · 2026-11-11)에서 센다 — 표 · 탭 건수 · 약관 칩 · 사업자번호 묶음 모두. */
  function filtered() {
    const q = state.search.trim();
    return listedClients().filter((c) => {
      if (state.tab !== "all" && c.status !== state.tab) return false;
      if (state.termsOnly && !termsPending(c)) return false;
      if (q && !(matchesParent(c, q) || matchesChild(c, q))) return false;
      return true;
    });
  }

  /* 표에 실제로 그릴 행 목록.
     같은 사업자번호를 2곳 이상이 쓰면 부모(그룹) + 자식(부서) 구조로 접는다.
     ─ 그룹 성립은 전체 목록 기준 → 필터로 1건만 남아도 '부서 N' 배지가 맥락을 준다.
     ─ 자식 필드에 검색이 걸리면 자동으로 펼친다(비매칭 형제는 filtered()에서 이미 탈락).
     ─ 부모 필드(회사명·사업자번호) 매칭은 형제 전원이 살아남으므로 펼치지 않는다.
       접힌 부모 한 줄이 더 정확한 요약이다. */
  function displayRows() {
    const q = state.search.trim();
    const shared = sharedBizKeys(listedClients());
    const rows = filtered();
    const out = [];
    const seen = new Set();
    let no = 0;

    rows.forEach((c) => {
      const key = normalizeBiz(c.bizNumber);
      if (!shared.has(key)) { out.push({ kind: "flat", key: c.id, client: c, no: String(++no).padStart(2, "0") }); return; }
      if (seen.has(key)) return;
      seen.add(key);
      const members = rows.filter((x) => normalizeBiz(x.bizNumber) === key);
      const all = listedClients().filter((x) => normalizeBiz(x.bizNumber) === key);
      const total = all.length;
      const autoOpen = !!q && members.some((m) => matchesChild(m, q));
      const open = state.expanded.has(key) || autoOpen;
      const pno = String(++no).padStart(2, "0");
      /* 접힌 묶음도 '약관 동의 전' 계정이 있다는 것은 보여야 한다(시안) — 필터와 무관하게 묶음 전체에서 센다. */
      const pending = all.filter(termsPending).length;
      out.push({ kind: "group", key, client: members[0], count: total, open, no: pno, pending });
      if (open) members.forEach((m, i) => out.push({ kind: "child", key: m.id, client: m, no: `${pno}-${i + 1}` }));
    });
    return out;
  }

  const dash = html`<span class="cli-dash">—</span>`;
  /* 관리 열의 휴지통 — 세 갈래(deleteKindOf · 약관 v0.3 T20 · 2026-11-11). 지울 수 있으면 예전 그대로 '삭제', 탈퇴한 거래처에 기록이 있으면
     같은 자리의 '목록에서 감추기', 기록이 있는데 탈퇴하지 않았으면 **잠긴 칸**이다 — 정산담당 줄의 잠긴 삭제 칸(.tbl-lock)과 같은 모양이되
     초점이 가는 버튼이다(창의 상태 칸·⋯ 메뉴의 잠긴 항목과 같은 수법: aria-disabled + 이유를 aria-describedby·title 로 · 누르면 이유 토스트). */
  const delBtn = (c) => {
    const k = deleteKindOf(c, listOrders);
    if (k.kind === "locked") {
      const why = `cli-delwhy-${c.id}`;
      return html`<button type="button" class="tbl-lock" data-action="del-locked" data-id="${c.id}" aria-disabled="true"
          aria-label="${c.companyName} 삭제" aria-describedby="${why}" title="${k.reason}">${icon("trash2", { size: 14 })}</button>
        <span class="sr-only" id="${why}">${k.reason}</span>`;
    }
    return k.kind === "hide"
      ? html`<button class="tbl-del" data-action="del" data-id="${c.id}" aria-label="${c.companyName} 목록 미노출 처리" title="목록 미노출 처리">${icon("trash2", { size: 14 })}</button>`
      : html`<button class="tbl-del" data-action="del" data-id="${c.id}" aria-label="삭제">${icon("trash2", { size: 14 })}</button>`;
  };
  const columns = [
    { label: "순번", width: "56px", align: "center", render: (r) => r.no },
    {
      label: "회사명", width: "1fr",
      render: (r) => {
        const c = r.client;
        /* 약관 표시는 상태 칸이 아니라 **회사명 아래**에 붙는다(시안) — 상태(활성·탈퇴…)와 다른 종류의 사실이다.
           탈퇴한 날도 같은 자리에 적는다(withdrawnLine — 탈퇴한 거래처는 약관 동의 전이 아니다: util/client termsPending). */
        if (r.kind === "group") {
          return html`<div class="cli-name">
            <button type="button" class="cli-grp" data-action="grp" data-k="${r.key}" aria-expanded="${r.open ? "true" : "false"}">
              <span class="cli-grp__chev"></span>
              <b class="ellipsis">${c.companyName}</b>
              <span class="cli-badge">부서 ${r.count}</span>
            </button>
            ${!r.open && r.pending ? html`<p class="cli-grpnote">${r.pending}개사 약관 동의 전</p>` : ""}
          </div>`;
        }
        if (r.kind === "child") {
          return html`<div class="cli-name"><div class="cli-child ellipsis">${c.department || "계정 구분 없음"}</div>${termsLine(c, listNow)}${withdrawnLine(c)}</div>`;
        }
        return html`<div class="cli-name"><div class="ellipsis">${c.companyName}</div>${termsLine(c, listNow)}${withdrawnLine(c)}</div>`;
      },
    },
    { label: "사업자번호", width: "128px", align: "center", render: (r) => (r.kind === "child" ? dash : r.client.bizNumber) },
    { label: "대표자명", width: "84px", align: "center", render: (r) => (r.kind === "child" ? dash : r.client.ceoName) },
    /* 담당자·연락처 열은 뺐다 — 모달에서 더는 편집하지 않아 이관 19곳 전부 영구히
       빈 칸이 된다. 연락 주체는 거래처별 담당자 표로 일원화됐다. */
    { label: "계정 구분", width: "136px", align: "center", render: (r) => (r.kind === "group" ? dash : (r.client.department || dash)) },
    { label: "상태", width: "92px", align: "center", render: (r) => (r.kind === "group" ? dash : statusPill(r.client.status)) },
    { label: "가입일", width: "108px", align: "center", render: (r) => (r.kind === "group" ? dash : r.client.joinDate) },
    {
      label: "관리", width: "184px", align: "center",
      render: (r) => {
        if (r.kind === "group") return dash; // 개별 관리는 자식 행에서
        const c = r.client;
        /* 승인대기 행에도 상세를 연다 — 사업자등록증을 못 보고 승인하면 심사가 아니다. */
        return c.status === "승인대기"
          ? html`<div class="admin-rowact">
              <button class="tbl-edit" data-action="edit" data-id="${c.id}" aria-label="가입 정보 확인">${icon("search", { size: 14 })}</button>
              <button class="btn-approve" data-action="approve" data-id="${c.id}">승인</button>
              <button class="btn-reject" data-action="reject" data-id="${c.id}">거부</button>
            </div>`
          : html`<div class="admin-rowact">
              ${/* 담당자는 거래처 원장이 아니라 **별도 다이얼로그**에서 고친다(시안).
                   목록에서 바로 열 수 있어야 한다 — 담당자만 보러 원장을 열 이유가 없다.
                   배지는 등록 인원수, 0명이면 흐리게 두어 "비어 있다"가 보이게 한다. */ ""}
              <button class="tbl-users ${contactCount(c.id) ? "" : "is-empty"}" data-action="contacts" data-id="${c.id}"
                aria-label="${c.companyName} 담당자 관리" title="담당자 ${contactCount(c.id)}명">
                ${icon("users", { size: 14 })}<span class="tbl-users__n">${contactCount(c.id) || "0"}</span></button>
              <button class="tbl-edit" data-action="edit" data-id="${c.id}" aria-label="수정">${icon("pencil", { size: 14 })}</button>
              ${delBtn(c)}
            </div>`;
      },
    },
  ];

  function tableBody() {
    listNow = new Date();
    listOrders = ordersClientIds();
    const rows = displayRows();
    if (rows.length === 0) return html`<div class="admin-empty">조건에 해당하는 거래처가 없습니다.</div>`;
    return tableGrid({
      columns, rows, compact: true,
      rowKey: (r) => (r.kind === "group" ? `g:${r.key}` : r.key),
      rowClass: (r) => (r.kind === "group" ? "is-group" : r.kind === "child" ? "is-child" : ""),
    });
  }
  function summaryBody() {
    return html`조회 <strong>${filtered().length}</strong>개 거래처`;
  }
  const tabCount = (v) => {
    const clients = listedClients();
    return v === "all" ? clients.length : clients.filter((c) => c.status === v).length;
  };
  function tabsBody() {
    return TABS.map((t) => {
      const count = tabCount(t.value);
      const active = state.tab === t.value;
      const alert = t.value === "승인대기" && count > 0;
      return html`<button class="bf-tab ${active ? "is-active" : ""}" data-action="tab" data-v="${t.value}" aria-pressed="${active ? "true" : "false"}">${t.label}<span class="bf-tab__cnt ${alert ? "bf-tab__cnt--alert" : ""}">${count}</span></button>`;
    });
  }
  /** 탭은 다시 그리지 않고 선택·건수만 갈아 끼운다 — 다시 그리면 Enter 로 누른 탭이 DOM 에서 떨어져 초점이 body 로 빠졌다
   *  (2026-10-19 실측 · 관리자 정산회계 `syncFilters` 와 같은 수법). 탭 목록(TABS)은 고정이라 버튼 수가 바뀌지 않는다. */
  function syncTabs() {
    qsa(root, "[data-action='tab']").forEach((b) => {
      const v = b.dataset.v;
      const active = state.tab === v;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", active ? "true" : "false");
      const c = qs(b, ".bf-tab__cnt");
      if (!c) return;
      const count = tabCount(v);
      c.textContent = String(count);
      c.classList.toggle("bf-tab__cnt--alert", v === "승인대기" && count > 0);
    });
  }
  /* '약관 동의 전만 보기' — 상태 탭을 늘리지 않고 탭 줄 오른쪽에 칩으로 둔다(시안 · 공용 `.bf-chip`).
     건수는 탭과 같이 **전체 목록**에서 센다. 0건이면 칩을 숨긴다(누를 이유가 없다). */
  const termsCount = () => listedClients().filter(termsPending).length;
  function termsChipBody() {
    const n = termsCount();
    if (!n) return "";
    return html`<button type="button" class="bf-chip cli-termsonly ${state.termsOnly ? "is-on" : ""}" data-action="terms-only"
      aria-pressed="${state.termsOnly ? "true" : "false"}">약관 동의 전만 보기<b class="cli-termsonly__n">${n}</b></button>`;
  }

  function render() {
    setHTML(
      root,
      html`
        <div class="page-admin page-clients">
          <div class="admin-inner">
            ${pageTitle({
              imgSrc: "./assets/nav-profile.png",
              title: "거래처 정보관리",
              action: html`<button class="btn btn-secondary" data-action="new">${icon("user-plus", { size: 14 })} 신규 거래처 등록</button>`,
            })}
            <div class="bf-card">
              <div class="bf-row bf-row--tabs">
                <div class="bf-tabs" data-slot="tabs">${tabsBody()}</div>
                <div class="cli-termsslot" data-slot="termschip">${termsChipBody()}</div>
              </div>
              <div class="bf-row bf-row--main">
                <div class="bf-srch bf-srch--grow">
                  ${icon("search", { size: 13, cls: "bf-srch__ic" })}
                  <span class="bf-srch__lbl">거래처</span>
                  <span class="bf-srch__dv"></span>
                  <input type="text" data-search value="${state.search}" placeholder="회사명·사업자번호·담당자·부서 검색" />
                </div>
              </div>
            </div>
            <p class="admin-summary" data-slot="summary">${summaryBody()}</p>
            <div data-slot="table">${tableBody()}</div>
          </div>
        </div>
      `
    );
  }
  /* 검색은 탭 카운트에 영향이 없다(tabsBody 는 전체 목록을 센다) → 표·요약만 갱신.
     admin-b2c 의 refreshTableOnly 와 같은 이름·같은 구조. */
  const refreshTableOnly = () => {
    const sum = qs(root, "[data-slot='summary']");
    const tbl = qs(root, "[data-slot='table']");
    if (sum) setHTML(sum, summaryBody());
    if (tbl) setHTML(tbl, tableBody());
  };
  const refreshList = () => {
    syncTabs();
    /* 마지막 '약관 동의 전' 거래처가 사라지면(삭제 등) 칩이 숨으므로 필터도 함께 푼다 — 안 그러면 빈 표만 남는다. */
    if (state.termsOnly && !termsCount()) state.termsOnly = false;
    const chip = qs(root, "[data-slot='termschip']");
    if (chip) setHTML(chip, termsChipBody());
    refreshTableOnly();
  };

  /* ══════════════════════════════════════════════════════════
     거래처 정보 수정 모달 — 시안 1a(원장 + 좌측 다크 레일).
     주문 모달과 같은 언어다: 상시 편집 · 헤더에 정체성과 상태 · 카드로 묶은 원장.

     ⚠️ 입력 중에는 **절대 재렌더하지 않는다.** form 에 write-through 만 하고
        슬롯(data-slot)만 부분 갱신한다 — 재렌더하면 포커스와 커서가 날아간다.
     ══════════════════════════════════════════════════════════ */

  /** 한 필드 셀. 값은 항상 form 에서 읽는다. */
  function cliCell(f, form, lockId) {
    if (f.type === "static") {
      return html`<p class="cli-static">${invoiceHelpText(form.invoiceDay)}</p>`;
    }
    if (f.type === "seg") {
      return html`<div class="seg-pill" role="radiogroup" aria-label="${f.label}">
        ${f.options.map((v) => html`<button type="button" class="seg-pill__btn ${form[f.k] === v ? "is-on" : ""}"
          data-seg="${f.k}" data-v="${v}" role="radio" aria-checked="${form[f.k] === v ? "true" : "false"}">${v}</button>`)}
      </div>`;
    }
    if (f.type === "select") {
      return html`<div class="dd cli-fdd ${f.down ? "cli-fdd--down" : ""}" data-dd-cf="${f.k}">
        <button type="button" class="dd-trigger" aria-haspopup="listbox" aria-expanded="false"></button>
        <div class="dd-panel" role="listbox"></div>
      </div>`;
    }
    if (f.type === "textarea") {
      return html`<textarea class="ord-in" data-cf="${f.k}" rows="2" placeholder="${f.ph ?? ""}">${form[f.k] ?? ""}</textarea>`;
    }
    if (f.type === "attach") {
      const a = form.bizLicense;
      return html`<div class="cli-inline">
        <button type="button" class="cli-attachbtn" data-action="attach-zoom" ${a ? "" : "disabled"}>
          <span class="cli-attachbtn__n ${a ? "" : "is-empty"}">${a ? a.name : "첨부자료 없음"}</span>
          ${a ? html`<span class="cli-attachbtn__m">${fileSizeLabel(a.size)}</span>` : ""}
        </button>
        ${/* 시안: 붙이거나 바꾸는 버튼이 있어야 한다. 예전엔 미리보기뿐이라
             사업자등록증을 **관리자가 새로 붙일 방법이 아예 없었다** — 가입 심사의
             근거인데 이관 계정은 증빙이 없어 전부 '첨부자료 없음' 이다. */ ""}
        <button type="button" class="cli-minibtn" data-attach-pick>${a ? "변경" : "파일 선택"}</button>
        <input type="file" hidden data-attach-file accept="image/*,application/pdf" />
      </div>`;
    }
    const cls = "ord-in" + (f.num ? " ord-in--num" : "");
    const input = html`<input class="${cls}" data-cf="${f.k}" value="${form[f.k] ?? ""}" placeholder="${f.ph ?? ""}" />`;
    if (f.find) {
      return html`<div class="cli-inline">${input}
        <button type="button" class="cli-minibtn" data-addr-find hidden>주소검색</button></div>`;
    }
    if (lockId && f.k === "accountId") return input;
    return input;
  }

  /** 카드 하나 — 행마다 라벨 + 셀, 힌트가 붙는 필드는 아래에 한 줄 더. */
  function cliCard(title, cap, defs, form) {
    return html`<section class="ord-card">
      <div class="ord-card__head"><b class="ord-card__t">${title}</b>${cap ? html`<span class="ord-card__cap">${cap}</span>` : ""}</div>
      <div>
        ${/* 보조 문구는 **값 칸 안**에 둔다(시안) — 행 밖 형제로 두면 카드 폭 전체를
             차지해 입력 아래가 아니라 라벨 아래에서 시작한다. 라벨은 그때 위로 붙인다. */ ""}
        ${defs.map((f) => {
          const sub = f.hint || f.biz || f.help;
          return html`
          <div class="ord-row ord-row--full ${f.type === "textarea" || sub ? "ord-row--top" : ""}">
            <label class="ord-k">${f.label}${f.req ? html`<span class="req">*</span>` : ""}</label>
            <div class="cli-cell">
              ${f.type === "attach" ? html`<div data-attach-cell>${cliCell(f, form)}</div>` : cliCell(f, form)}
              ${f.hint || f.biz ? html`<p class="cli-hint" data-hint="${f.k}"></p>` : ""}
              ${f.help ? html`<p class="cli-hint cli-hint--mute">${f.help}</p>` : ""}
            </div>
          </div>`;
        })}
      </div>
    </section>`;
  }

  function openClientModal(client) {
    closeModal();
    /* 신규 등록은 저장하는 순간 **그 거래처의 수정 창**이 된다(아래 save 에서 true 로). 예전엔 상수라
       등록 뒤에도 버튼이 '등록'으로 남아, 한 번 더 누르면 같은 id 의 레코드가 하나 더 생겼다(실측 C020 ×2). */
    let isEdit = !!client;
    const form = client
      ? { salesRoute: "미지정", salesDate: "", salesMemo: "", bizLicense: null, clientNote: "", channel: "일반", ...client,
          /* 지역 추가 배송비(시안 A-12) — 옛 저장본·포털 가입 레코드에는 칸이 없다(없음 = 꺼짐 · 늘 불린으로 읽는다) */
          excludeSurcharge: !!client.excludeSurcharge }
      : {
          id: nextId(store.get().clients), accountId: "", password: "", companyName: "", bizNumber: "", ceoName: "",
          /* 모달에서 편집하지는 않지만 키는 남긴다 — 정산 명세서·주문 모달의 거래처 대표
             연락처가 계속 읽는다. 가입 폼(register.js)은 여전히 값을 채운다. */
          managerName: "", contact: "",
          department: "", email: "", address: "", status: "활성", joinDate: formatDateLabel(new Date()),
          invoiceDay: "1", clientNote: "", channel: "일반", bizLicense: null,
          salesRoute: "미지정", salesDate: "", salesMemo: "", excludeSurcharge: false,
        };
    let menuOpen = false;
    /* 이 창에서 발급한 임시비밀번호와 그 시각 — 레일·약관 배너가 '…까지 유효'를 같은 값으로 말한다.
       서버는 발급 API 가 한 번만 돌려준다(명세 6.3) — 그래서 창을 닫으면 다시 볼 수 없다(영속하지 않는다). */
    let pwShown = "";
    let pwAt = null;
    /* 방금 등록한 창인가 — 등록 버튼을 누르면 이 창이 그 거래처의 수정 창으로 바뀌는데, 그 순간부터
       '아이디·임시비밀번호를 전달하세요' 배너를 띄운다(S-04 시안). 창을 닫으면 끝난다. */
    let justCreated = false;
    let savedAt = "";
    const touched = {};
    /* 신규 등록의 정산·회계 담당자 — **필수**다(2026-09-29 사용자 결정 · 법무 답 '정산담당자는 필수 요소').
       가입 화면(register.js)은 2단계 담당자를 정산담당으로 만든다. 관리자 등록도 같은 불변식을 지켜야
       자동 동의의 알림(T3·T4)이 닿을 사람이 늘 있다. 레코드 키가 아니라 담당자 저장공간으로 가므로 form 밖에 둔다. */
    const bill = { name: "", phone: "" };
    const log = []; // 변경 이력 — 데모는 세션 한정. 서버에서는 감사 로그의 거래처 영역(명세 8.4)이 이 자리를 채운다(2026-09-17 결정). 레일은 최근 3건만 그린다(histBlock)

    /* 사업자번호 중복은 "같은 법인의 계정 분리"라는 정상 시나리오다 — 저장을 막지 않는다.
       대신 계정 구분을 비우면 목록에서 두 레코드를 구분할 수 없으므로 그때만 필수로 올린다. */
    const dupes = () => store.get().clients.filter(
      (c) => c.id !== form.id && normalizeBiz(c.bizNumber) && normalizeBiz(c.bizNumber) === normalizeBiz(form.bizNumber)
    );
    const missing = () => {
      const out = REQUIRED.filter(([k]) => !String(form[k] ?? "").trim()).map(([, l]) => l);
      if (isEdit ? false : !String(form.accountId ?? "").trim()) out.unshift("접속 아이디");
      if (!isEdit && !bill.name.trim()) out.push("정산담당자 이름");
      /* 정산 담당 연락처가 **빈 칸**일 때만 여기서 센다 — 적다 만 번호는 아래 billPhoneBad 가 따로 말한다. */
      if (!isEdit && !bill.phone.trim()) out.push("정산담당자 연락처");
      if (dupes().length && !String(form.department ?? "").trim()) out.push("계정 구분");
      return out;
    };
    /* 정산 담당 연락처는 담당자 연락처 기준(util/phone.js contactPhoneOk — 숫자 10~12자리 · 010 번호는 11자리 · 2026-10-19 사용자
       결정 ⓔ — 담당자 등록 창·담당자 관리 창·가입 2단계와 같은 판정)이다. 칸에 글자가 있는데 맞지 않으면 '비어 있음' 으로 세지 않고
       담당자 등록 창(util/contact-dialog.js)과 같은 말로 **무엇이 모자란지** 따로 말한다(2026-10-21 사용자 결정 — 예전엔 '필수 1개 비어
       있음 · 정산담당자 연락처(010 번호는 숫자 11자리)' 라고 칸이 찬 것을 빈 것으로 셌다). 앞말은 contactPhoneOdd/Long 이 고른다. */
    const billPhoneBad = () => !isEdit && !!bill.phone.trim() && !contactPhoneOk(bill.phone);
    const billPhoneWhy = () => {
      const lead = contactPhoneOdd(bill.phone) ? "정산담당자 연락처에 허용되지 않는 문자가 포함되었습니다"
        : contactPhoneLong(bill.phone) ? "정산담당자 연락처 숫자가 너무 많습니다" : "정산담당자 연락처를 모두 입력하세요";
      return `${lead}(${contactPhoneNeed(bill.phone)})`;
    };
    /* 접속 아이디는 유일해야 한다(2026-09-25 — 로그인이 아이디 하나로 거래처를 가린다 · 명세 5.2 UNIQUE).
       신규만 본다 — 등록한 뒤에는 아이디를 바꿀 수 없다(레일에서 읽기 전용). */
    const idTaken = () => !isEdit && store.accountIdTaken(form.accountId, form.id);
    /* 계산서 이메일 형식(약관 v0.3 T27 · 2026-11-11) — 비어 있으면 missing 이 '비어 있음' 으로 세고, 글자가 있는데 틀리면 여기서 따로
       말한다(포털 회사정보 수정과 같은 문장 · 수정 저장과 신규 등록이 같다). */
    const emailBad = () => !!String(form.email ?? "").trim() && !EMAIL_RE.test(String(form.email).trim());
    const EMAIL_WHY = "이메일 형식을 확인해 주세요(예: billing@company.com)";
    const dirty = () => Object.keys(touched).length;
    /* 이력 점 색 — 무슨 종류의 변경이었는지 색으로 먼저 읽힌다(주문 HIST_DOT 과 같은 취지).
       한 색으로 고정하면 목록이 길어질수록 "무엇이 중요한 줄인가"가 사라진다. */
    const push = (label, tone) => { log.push({ label, at: nowHM(), tone: tone || "info" }); };
    /** 이 창에서 발급한 임시비밀번호가 언제까지 유효한가 — "10월 17일 09:00" (발급 + 24시간 · 명세 8.1) */
    const pwUntil = () => (pwAt ? fmtKoShortTime(new Date(pwAt.getTime() + TEMP_PW_TTL)) : "");
    /** 레일 접속 아이디 카드의 발급 결과 한 줄. 등록 전이면 아직 레코드가 없어 등록할 때 함께 저장된다. */
    /* ⚠️ 두 줄을 넘기지 말 것 — 길어지는 만큼 짧은 화면에서 레일을 더 굴려야 이력·맨 아래 안내가 보인다(S-04 2차부터 레일이
       혼자 스크롤하고 이력은 눌리지 않는다 — 예전엔 레일이 고정 높이라 이 줄이 자라면 이력이 그만큼 눌렸다).
       '거래처 담당자에게만 전달' 은 레일 맨 아래 안내와 같은 말이라 뺐다. */
    const pwOutText = () => (isEdit
      ? `임시비밀번호 ${pwShown} · ${pwUntil()}까지 유효 · 창을 닫으면 다시 확인할 수 없습니다.`
      : `임시비밀번호 ${pwShown} · 등록하면 적용됩니다(${pwUntil()}까지 유효). 창을 닫으면 다시 확인할 수 없습니다.`);
    /** 지금 저장소의 이 거래처 레코드 — 정산 일정·약관 판정은 저장된 값으로 한다(원장에서 고치는 중인 값이 아니라). */
    const storedRec = () => store.get().clients.find((c) => c.id === form.id) || form;
    /** 이 창에서 원장을 저장하는 길('저장' 버튼). 상태 pill·승인·거부는 이 길이 아니라 아래 writeStatus 다. form 은 창을 연 순간의 사본이라, 발급일을 바꿔 저장하면
     *  저장소가 덧붙인 발급일 이력(`invoiceDayLog`)이 form 에는 없다 — 그 form 을 한 번 더 쓰면(두 번째 저장·상태 변경)
     *  발급일이 그대로라 `withInvoiceDayLog` 가 form 을 그대로 받아 **이력이 통째로 지워졌다**(실측: 20일 → 5일 저장 뒤
     *  한 번 더 저장하면 9월분이 5일 기준으로 다시 계산돼 '9월분 마감 지남 · 자동 동의 안 함' 으로 바뀌었다 — 작성일자가 걸린 값).
     *  그래서 쓸 때마다 저장소의 지금 이력을 실어 보내고, 쓴 뒤 form 에 되받는다. */
    const writeForm = () => {
      store.updateClient({ ...form, invoiceDayLog: storedRec().invoiceDayLog });
      form.invoiceDayLog = storedRec().invoiceDayLog;
    };
    /** 상태만 쓴다(상태 pill·승인·거부 — 누르는 즉시 반영). 저장소의 지금 레코드 위에 **상태·거부 사유만** 덮는다 — 임시비밀번호 발급이
     *  password 만 쓰는 것과 같은 수법이다(발급일 이력도 저장소의 것이 그대로 간다). 예전엔 writeForm 으로 form 전체를 써서 원장에서 고치던
     *  (아직 저장하지 않은) 칸까지 함께 저장됐다 — 실측: 회사명·이메일을 고친 채 상태 칸을 누르면 둘 다 저장소·목록에 들어갔는데 푸터는
     *  여전히 '수정한 항목 2개' 라고 했다. 원장 편집은 form·touched 에 그대로 남아 계속 센다.
     *  form 에도 같은 값을 넣는다 — 나중에 원장을 저장할 때(writeForm 은 form 전체를 쓴다) 옛 상태로 되돌아가지 않게.
     *  `extra` 는 상태와 함께 쓰는 사실 칸이다 — 탈퇴의 `withdrawnAt`("YYYY-MM-DD HH:mm" · 2026-10-22 결정 A)뿐이다. */
    const writeStatus = (status, rejectReason, extra = {}) => {
      form.status = status;
      form.rejectReason = rejectReason;
      Object.assign(form, extra);
      const rec = store.get().clients.find((c) => c.id === form.id);
      if (rec) store.updateClient({ ...rec, status, rejectReason, ...extra });
    };
    /** 상태 칸의 잠금 — 탈퇴한 거래처는 모두(되돌리지 않는다), 아니면 '탈퇴' 칸만 끝나지 않은 정산이 있을 때(util/withdraw.js).
     *  판정은 **저장된 레코드**로 한다(상태·정산은 저장소의 사실이다). 머리를 그릴 때마다 다시 잰다 — 누르는 순간에도 한 번 더 잰다. */
    const stLock = () => {
      if (!isEdit) return null;
      const rec = storedRec();
      if (isWithdrawn(rec)) return { all: true, text: WITHDRAWN_LOCK };
      const b = withdrawBlockOf(rec, new Date());
      return b ? { all: false, text: b.text } : null;
    };

    /** 거래처 삭제의 갈래(deleteKindOf) — 저장된 레코드로 잰다(상태·주문은 저장소의 사실이다). ⋯ 메뉴를 그릴 때와 누를 때·확정할 때 다시 잰다. */
    const delKind = () => deleteKindOf(storedRec());

    /* ── 헤더 ── */
    const hdBody = () => {
      const lk = stLock();
      const dk = isEdit && menuOpen ? delKind() : null; // ⋯ 메뉴의 거래처 삭제 갈래 — 열 때 한 번 잰다
      const shared = sharedBizKeys(store.get().clients);
      const showDept = isEdit && form.department && shared.has(normalizeBiz(form.bizNumber));
      const meta = [form.accountId || "아이디 미정", isEdit ? `가입 ${form.joinDate}` : "신규 등록",
        form.bizNumber ? `사업자 ${form.bizNumber}` : null, `명세서 매월 ${invoiceDayOf(form)}일 · 동의 마감 ${deadlineDayOf(invoiceDayOf(form))}일 13:00`,
        /* 시안 A-12 — **저장된** 값이 켜졌을 때만(저장 전 고른 값은 거래 조건 카드의 '수정됨' 표 · 안내 상자가 말한다) */
        isEdit && feeStored() ? "추가 배송비 미합산" : null]
        .filter(Boolean).join(" · ");
      return html`
        <div class="ord-hd__l">
          <div class="ord-hd__row">
            <h3 class="ord-hd__no" id="modal-title">${form.companyName || (isEdit ? "거래처" : "신규 거래처 등록")}</h3>
            ${/* 탈퇴한 거래처는 '탈퇴 · YYYY-MM-DD'(탈퇴한 날 — 2026-10-22 결정 A · 같은 자리에 날짜만 더한다) */ ""}
            ${isEdit ? html`<span class="ord-hd__pill" style="background:var(--c-surface-2);color:var(--c-text-strong)">
              <span class="ord-hd__dot" style="background:${STATUS_DOT[form.status] || "var(--c-text-4)"}"></span>${form.status}${isWithdrawn(form) && withdrawnDay(form) ? ` · ${withdrawnDay(form)}` : ""}</span>` : ""}
            ${/* 상태 pill 옆 — 상태와 다른 종류의 사실이라 따로 단다(시안). 약관에 동의하면 사라진다. */ ""}
            ${isEdit && termsPending(storedRec()) ? html`<span class="cli-termschip">약관 동의 전</span>` : ""}
            ${showDept ? html`<span class="cli-deptchip">${form.department}</span>` : ""}
          </div>
          <p class="ord-hd__meta ord-mono">${meta}</p>
        </div>
        <div class="ord-hd__r">
          ${isEdit ? html`<div class="cli-st">
            ${STATUS_OPTS.map((s) => {
              /* 잠긴 칸도 **초점이 가는 버튼**이다(aria-disabled + aria-describedby — ⋯ 메뉴의 잠긴 '주문서 삭제' 와 같은 수법) — 누르면
                 이유를 토스트로 말한다(주문 스테퍼의 잠긴 단계와 같은 모습 · .is-locked). 지금 상태 칸은 흐리게 하지 않는다. */
              const on = form.status === s;
              const locked = !!lk && (lk.all || s === WITHDRAWN);
              return html`<button type="button" class="cli-st__btn ${on ? "is-on" : ""} ${locked && !on ? "is-locked" : ""}" data-status="${s}"
                aria-disabled="${locked ? "true" : "false"}" aria-describedby="${locked ? "cli-st-why" : ""}" title="${locked ? lk.text : ""}">
                <span class="cli-st__dot" style="background:${STATUS_DOT[s]}"></span>${s}</button>`;
            })}
            ${lk ? html`<span class="sr-only" id="cli-st-why">${lk.text}</span>` : ""}
          </div>
          <span class="ord-hd__vdiv"></span>
          <div class="ord-more">
            <button class="ord-iconbtn ${menuOpen ? "is-on" : ""}" data-action="menu" aria-haspopup="menu"
              aria-expanded="${menuOpen ? "true" : "false"}" aria-label="더보기">⋯</button>
            ${/* 주문 상세 ⋯ 메뉴와 같은 마크업·같은 키보드(order-screen bindOrdMenu) — 항목은 tabindex=-1 이라 메뉴 안은
                 화살표로 옮기고 Tab 은 메뉴를 닫고 나간다. 열고 닫는 키는 아래 bindOrdMenu 가 준다. */ ""}
            ${menuOpen ? html`<div class="ord-menu ${dk.kind === "locked" ? "ord-menu--wide" : ""}" role="menu" aria-label="거래처 더보기">
              ${/* 탈퇴한 계정은 로그인할 수 없다(util/client portalBlock) — 임시비밀번호를 줘도 쓸 곳이 없어 잠근다(주문 메뉴의 잠긴 항목과 같은 모양) */ ""}
              ${isWithdrawn(storedRec())
                ? html`<button class="ord-menu__item ord-menu__item--off" role="menuitem" tabindex="-1" aria-disabled="true"
                    aria-describedby="cli-pw-why" data-action="reset-pw-locked">
                    <span class="ord-menu__row"><span>임시비밀번호 발급</span>${icon("lock", { size: 14 })}</span>
                    <span class="ord-menu__why" id="cli-pw-why">탈퇴한 계정은 로그인할 수 없습니다</span>
                  </button>`
                : html`<button class="ord-menu__item" role="menuitem" tabindex="-1" data-action="reset-pw">임시비밀번호 발급</button>`}
              ${/* 거래처 삭제의 세 갈래(deleteKindOf · 약관 v0.3 T20) — 잠긴 갈래는 주문 상세의 잠긴 '주문서 삭제' 와 같은 모양(넓은 메뉴 ·
                   자물쇠 + 아래 이유 · aria-disabled + aria-describedby · 누르면 이유 토스트) */ ""}
              ${dk.kind === "locked"
                ? html`<button class="ord-menu__item ord-menu__item--off" role="menuitem" tabindex="-1" aria-disabled="true"
                    aria-describedby="cli-del-why" data-action="delete-locked">
                    <span class="ord-menu__row"><span>거래처 삭제</span>${icon("lock", { size: 14 })}</span>
                    <span class="ord-menu__why" id="cli-del-why">${dk.reason}</span>
                  </button>`
                : html`<button class="ord-menu__item ord-menu__item--danger" role="menuitem" tabindex="-1" data-action="delete">${dk.kind === "hide" ? "목록 미노출 처리" : "거래처 삭제"}</button>`}
            </div>` : ""}
          </div>` : ""}
          <button class="ord-iconbtn hm__x" data-action="close" aria-label="닫기">${icon("x", { size: 14 })}</button>
        </div>`;
    };

    /* 레일 2번 카드 — 정산·회계 담당자. **읽기 전용**이다(시안).
       이 사람이 거래명세서·정산기한 알림을 받으므로 거래처 원장을 보는 자리에서
       "누구에게 청구가 가는가"가 보여야 한다. 고치는 곳은 담당자 관리 다이얼로그다
       (카드 자체가 그 다이얼로그를 연다 — util/contacts-modal.js).
       ⚠️ 이관 거래처 18곳은 담당자가 0명이라 **비어 있는 것이 정상**이다 —
          빈 카드를 숨기면 "없다"는 사실이 안 보여 아무도 채우지 않는다. */
    const billingCard = () => {
      const list = store.contactsOf(form.id);
      const b = list.find((c) => c.isBilling) || null;
      return html`
        <div class="rail-card">
          <div class="rail-card__hd">
            <p class="rail-card__k">정산·회계 담당자</p>
            <span class="rail-card__bdg">${list.length ? "거래처 지정" : "미등록"}</span>
          </div>
          ${b
            ? html`<p class="rail-card__v">${b.name || "이름 없음"}${b.role ? html` <em class="rail-card__sub">${b.role}</em>` : ""}</p>
              <p class="rail-card__v2">${b.phone || "연락처 미등록"}</p>`
            : html`<p class="rail-card__v rail-card__v--empty">담당자 없음</p>
              <p class="rail-card__out">명세서·정산기한 알림 수신자가 없습니다.</p>`}
          <button type="button" class="rail-card__btn rail-card__btn--ghost" data-action="go-contacts">
            담당자 관리</button>
        </div>`;
    };

    /* 신규 등록용 — 입력 두 칸. 등록하면 이 사람이 그 거래처의 첫 담당자이자 정산담당이 되고,
       카드는 위의 읽기 전용 billingCard 로 바뀐다. */
    const newBillingCard = () => html`
      <div class="rail-card">
        <div class="rail-card__hd">
          <p class="rail-card__k">정산·회계 담당자</p>
          <span class="rail-card__bdg">필수</span>
        </div>
        <input class="hm-input" data-bill="name" value="${bill.name}" placeholder="이름" aria-label="정산·회계 담당자 이름" />
        <input class="hm-input" data-bill="phone" value="${bill.phone}" placeholder="010-0000-0000" inputmode="numeric" aria-label="정산·회계 담당자 연락처" />
        <p class="rail-card__out">거래명세서 발급·동의 마감 알림을 수신하는 담당자입니다.</p>
      </div>`;

    /* 변경 이력 — **최근 3건만** 그린다(S-04 2차 시안 ⑪). 시간순이라 최신이 아래이고 그 줄에만 면을 칠한다.
       예전엔 전부 그려 336px 안에서 굴렸는데, 그 안쪽 스크롤러 때문에 목록이 줄어들 수 있어 1280x720 에서 높이 0 이 됐다.
       이제 묶음은 줄어들지 않고(.cli-hist flex 0 0 auto) 넘침은 레일이 받는다. 4건째부터의 옛 줄은 레일에 보이지 않지만
       'N건' 에는 센다 — 서버에서는 감사 로그 거래처 영역이 정본이다(명세 8.4 · '최근 3건 + 전체 건수'를 읽는다).
       캡션의 ' · 최근 3건' 은 **3건이 넘을 때만** 붙인다 — 1건뿐인데 '최근 3건' 이라 하면 화면이 사실과 다른 말을 한다
       (시안 등록 직후 프레임의 '1건 · 최근 3건' 은 따르지 않는다). */
    const HIST_SHOWN = 3;
    const histBlock = () => {
      const shown = log.slice(-HIST_SHOWN);
      const cap = log.length > HIST_SHOWN ? `${log.length}건 · 최근 ${HIST_SHOWN}건` : `${log.length}건`;
      return html`
        <div class="ord-side__h"><b class="ord-side__t">변경 이력</b><span class="ord-side__cap">${cap}</span></div>
        <div class="cli-hist">
          ${shown.length
            ? shown.map((h, i) => html`<div class="cli-hist__row ${i === shown.length - 1 ? "is-latest" : ""}">
                <span class="cli-hist__dot cli-hist__dot--${h.tone || "info"}"></span>
                <span class="cli-hist__lbl" title="${h.label}">${h.label}</span>
                <span class="cli-hist__at">${h.at}</span></div>`)
            : html`<p class="cli-hist__empty">이 창에서 변경한 내용이 여기에 기록됩니다. 이 목록은 창을 닫으면 사라집니다(별도로 보관하지 않습니다).</p>`}
        </div>`;
    };

    /* ── 지역 추가 배송비(시안 'A-12 거래처 정보 창' · 2026-12-02 운영자 답 R6 ①) ──
       거래 조건 카드 끝의 구역 하나. 값은 레코드 `excludeSurcharge`(불린 · 기본 false) — 켜면(더하지 않음) 관리자 B2B 등록 위저드 ·
       포털 주문 퍼널의 자동 금액에서 추가 배송비를 빼고 적용 단가만 채운다(store.surchargeOf · autoAmount). 배송 불가 · 상품 제한은 그대로다.
       원장 값이라 저장 버튼을 지난다(상태 pill 처럼 즉시 반영하지 않는다). 매출 채널과 같은 두 칸 고르기(.seg-pill + bindRadioGroup)지만
       `data-seg` 를 쓰지 않는다 — 매출 채널의 onPick 이 문자열을 그대로 써서 'false' 가 저장된다. `data-fee`("add"|"skip")로 따로 묶는다.
       저장 전(저장된 값과 다를 때)에만 라벨 옆 '수정됨' 표와 안내 상자(적용 시점 · 알릴 일)가 선다 — 신규 등록 창에는 없다(비교할 저장값이 없다).
       탈퇴한 거래처는 이 칸만 잠근다(aria-disabled — 초점은 간다 · 누르면 이유 토스트 · 원장의 다른 칸은 예전처럼 잠그지 않는다). */
    const FEE_LOCK = "탈퇴한 거래처라 변경할 수 없습니다.";
    const feeStored = () => !!storedRec().excludeSurcharge;
    const feeLocked = () => isEdit && isWithdrawn(storedRec());
    const feeChanged = () => isEdit && !!form.excludeSurcharge !== feeStored();
    /** 안내 상자 '알릴 일' 의 굵은 줄 — **저장된 레코드**의 계산서 이메일 · 정산·회계 담당자 이름 번호(없는 조각은 뺀다) */
    /* 조각 배열로 돌려준다 — 화면이 조각마다 nowrap 으로 감싸 번호가 하이픈 뒤에서 꺾이지 않게 하고 ' · ' 자리에서만 꺾는다 */
    const feeContactParts = () => {
      const mail = String(storedRec().email ?? "").trim();
      const b = store.getBillingContactOf(form.id);
      const who = b ? [b.name, b.phone].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ") : "";
      return [mail, who].filter(Boolean);
    };
    /** 상자 글의 지문 — 상자가 없으면 "" · 있으면 굵은 줄 조각(담당자 관리 창에서 정산 담당 이름 · 번호를 고치면 바뀐다) */
    const feeNoteKey = () => (feeChanged() ? `1|${feeContactParts().join("|")}` : "");
    const feeNoteBody = () => {
      if (!feeChanged()) return "";
      const parts = feeContactParts();
      return html`<div class="cli-fee__note">
        <p class="cli-fee__nr"><b class="cli-fee__nk">적용 시점</b><span>저장 후 신규 접수 주문과 금액을 다시 계산할 때부터 적용됩니다. 이미 접수된 주문의 금액은 변경되지 않습니다.</span></p>
        <p class="cli-fee__nr"><b class="cli-fee__nk">안내 사항</b><span>거래 조건이 변경되었으므로 정산·회계 담당자에게 이메일로 안내해 주세요.${parts.length
          ? html`<br /><b class="cli-fee__nv">${parts.map((x, i) => html`${i ? " · " : ""}<span class="cli-fee__nw">${x}</span>`)}</b>`
          : ""}</span></p>
      </div>`;
    };
    const feeBody = () => {
      const skip = !!form.excludeSurcharge;
      const lk = feeLocked();
      const opts = [["add", "주문 금액에 합산", !skip], ["skip", "미합산", skip]];
      return html`
        <div class="cli-fee__row">
          <span class="cli-fee__k"><span class="cli-fee__t" id="cli-fee-lbl">지역 추가 배송비</span>
            <span class="cli-fee__mark" data-fee-mark aria-hidden="true" ${feeChanged() ? "" : "hidden"}>수정됨</span></span>
          <div class="seg-pill" role="radiogroup" aria-labelledby="cli-fee-lbl" aria-describedby="cli-fee-help">
            ${opts.map(([v, label, sel]) => lk
              ? html`<button type="button" class="seg-pill__btn ${sel ? "is-on" : ""}" data-fee-locked="${v}" role="radio"
                  aria-checked="${sel ? "true" : "false"}" aria-disabled="true" aria-describedby="cli-fee-why" tabindex="${sel ? "0" : "-1"}">${label}</button>`
              : html`<button type="button" class="seg-pill__btn ${sel ? "is-on" : ""}" data-fee="${v}" role="radio"
                  aria-checked="${sel ? "true" : "false"}">${label}</button>`)}
          </div>
        </div>
        <p class="cli-fee__help" id="cli-fee-help">‘미합산’으로 설정하면 이 거래처의 주문 금액에 지역 추가 배송비를 합산하지 않습니다. 배송 불가와 상품 제한은 동일하게 적용됩니다.</p>
        ${lk ? html`<p class="cli-fee__lock" id="cli-fee-why">${icon("lock", { size: 15 })}<span>${FEE_LOCK}</span></p>` : ""}
        ${/* 상자를 감싼 칸은 늘 있다(role=status) — 안쪽을 넣고 빼야 화면낭독기가 나타난 글을 읽는다(숨긴 상자를 보이게 하는 것은 읽지 않는 경우가 있다) */ ""}
        <div class="cli-fee__live" role="status" data-fee-note data-k="${feeNoteKey()}">${feeNoteBody()}</div>`;
    };

    /* ── 레일 ── */
    const railBody = () => html`
      <div class="ord-side__h"><b class="ord-side__t">계정</b><span class="ord-side__cap">${isEdit ? "아이디 변경 불가" : "신규 계정"}</span></div>
      <div class="rail-card">
        <p class="rail-card__k">접속 아이디</p>
        ${isEdit
          ? html`<p class="rail-card__v">${form.accountId || "-"}</p>`
          : html`<input class="hm-input" data-cf="accountId" value="${form.accountId ?? ""}" placeholder="영문·숫자" />`}
        ${/* 탈퇴한 계정은 발급 버튼을 두지 않고 그 이유만 적는다 — 로그인할 수 없는 계정이다. 아이디는 다시 가입할 때도 쓸 수 없다
             (store.accountIdTaken 이 탈퇴한 계정도 '쓰는 중' 으로 친다 · 2026-10-22 결정 A). */ ""}
        ${isEdit && isWithdrawn(storedRec())
          ? html`<p class="rail-card__out">탈퇴한 계정이라 로그인할 수 없습니다. 이 아이디는 신규 가입 시에도 사용할 수 없습니다.</p>`
          : html`<button type="button" class="rail-card__btn" data-action="reset-pw">임시비밀번호 발급</button>
            ${/* 안내문은 **발급 후에만**(시안). 평소에도 띄워 두면 카드가 늘 3줄이라
                 정작 비밀번호가 찍혔을 때 눈에 들어오지 않는다. */ ""}
            ${pwShown ? html`<p class="rail-card__out">${pwOutText()}</p>` : ""}`}
      </div>
      ${isEdit ? billingCard() : newBillingCard()}
      ${isEdit ? histBlock() : ""}
      <p class="ord-side__note">아이디·비밀번호는 거래처 담당자에게만 전달합니다.</p>`;

    /* ── 푸터 ── */
    const ftBody = () => {
      const m = missing();
      const bad = billPhoneBad();
      const mailBad = emailBad();
      const taken = idTaken();
      const stat = m.length ? `필수 ${m.length}개 미입력 · ${m.join(" · ")}${bad ? ` · ${billPhoneWhy()}` : ""}${mailBad ? `${bad ? ". " : " · "}${EMAIL_WHY}` : ""}`
        : bad ? billPhoneWhy()
        : mailBad ? EMAIL_WHY
        : taken ? `접속 아이디(${String(form.accountId).trim()})는 이미 사용 중입니다`
        : savedAt && !dirty() ? `저장됨 · ${savedAt}`
        : dirty() ? `수정한 항목 ${dirty()}개` : "변경 없음";
      const blocked = m.length || bad || mailBad || taken;
      const cls = blocked ? "is-dirty" : savedAt && !dirty() ? "is-saved" : dirty() ? "is-dirty" : "";
      /* id — 막힌 이유를 이메일 칸에 잇는다(linkReason · 아래 syncEmailWhy). 창은 한 번에 하나라 겹치지 않는다. */
      return html`
        <span class="ord-ft__stat ${cls}" data-slot="stat" id="cli-ft-stat">${stat}</span>
        <button class="hm-btn hm-btn--secondary" data-action="close">취소</button>
        <button class="hm-btn hm-btn--primary" data-action="save" ${blocked ? "disabled" : ""}>
          ${!isEdit ? "등록" : dirty() ? "변경사항 저장" : "저장"}</button>`;
    };

    /* ── 배너 ── */
    /* 배너가 없을 때 슬롯을 **숨긴다** — `.cli-pane` 이 flex column + gap 이라
       높이 0 인 빈 자식도 gap 을 한 번 먹어 카드 위에 유령 간격이 남는다.
       `:empty` 로는 안 된다(템플릿이 공백 텍스트 노드를 남긴다). */
    const hasBanner = () => isEdit && (form.status === "승인대기" || (form.status === "반려" && !!form.rejectReason)
      || justCreated || termsPending(storedRec()));

    /* 약관 동의 전 배너(S-04 시안) — 사실(첫 로그인 때 동의해야 기록) · 일정(첫 명세서 발급·동의 마감) · 결과(마감까지
       동의가 없으면 그 달은 자동 동의되지 않는다) · 연락처 · 그리고 할 일(임시비밀번호 발급)을 한 자리에 둔다.
       ⚠️ 일정은 **저장된 레코드**로 계산한다(storedRec) — 원장에서 발급일을 고치는 중이어도 저장 전에는 바뀌지 않는다.
       마감이 지난 달(held)은 거래처가 약관에 동의할 때까지 남긴다(운영자 결정 6). */
    const termsBanner = () => {
      const rec = storedRec();
      if (!termsPending(rec)) return "";
      const w = termsWatchOf(rec, new Date());
      const b = store.getBillingContactOf(form.id);
      const contact = b
        ? html`<span>연락 <b>${b.name || "이름 없음"} ${b.phone || "· 연락처 미등록"}</b></span>`
        : html`<span>연락 <b class="cli-tb__dday">정산 담당자 없음</b></span>`;
      /* 탈퇴한 거래처는 이 배너가 없다 — termsPending 이 탈퇴 계정을 빼므로 위에서 돌아간다(2026-10-22 결정 A · 예전 '정지 중이라
         로그인할 수 없고 정지를 풀어야 약관 동의를 받을 수 있다' 문장(2026-10-16 결정 E)은 정지가 없어져 지웠다). */
      const pwCap = pwShown && isEdit ? `발급 완료 · ${pwUntil()}까지 유효` : "24시간 유효 · 연락할 때 재발급";
      const pwTail = "임시비밀번호는 24시간만 유효하므로 연락할 때 재발급하세요.";
      let facts = "";
      let foot;
      if (!w) {
        /* 귀속월 = 배송일의 달(2026-10-15 결정) — '첫 주문이 생기면 다음 달' 이 아니라 배송일 기준으로 말한다. 정산에는 배송완료 주문만
           들므로(2026-10-23 운영자 결정 D2) '주문이 생기면' 이 아니라 '주문이 배송완료되면' 이다(termsWatchOf 가 null · 예전 '주문이 생기면' 은
           주문이 있는데도 없다는 말로 읽혔다 · 2026-10-23 검증). 첫 마디는 목록 한 줄과 같은 판정이다(noScheduleLeadOf — 배송 전 주문만
           있으면 '아직 배송완료된 주문이 없어' · 주문 0건 · 0원 주문만이면 '아직 거래가 없어' · 2026-10-23 운영자 결정 F2). */
        foot = `${noScheduleLeadOf(rec)}. 주문이 배송완료되면 배송일이 속한 월의 익월 ${invoiceDayOf(rec)}일 10:00에 첫 명세서가 발급되고, `
          + "해당 월 마감까지 약관 동의가 없으면 자동 동의되지 않습니다. 임시비밀번호는 24시간만 유효합니다.";
      } else {
        const n = w.next;
        const heldOne = w.held.length === 1 ? w.held[0] : null;
        facts = html`
          ${/* 지난 달은 한 줄을 통째로 쓴다 — 다음 명세서의 '동의 마감'과 한 줄에 섞이면 어느 달의 마감인지 흐려진다. */ ""}
          ${w.held.length ? html`<span class="cli-tb__held"><b>${monthsShort(w.held)}</b>${heldOne ? html` 동의 마감 <b>${fmtKoShortTime(heldOne.deadline)}</b>` : ""}
            <b class="cli-tb__dday">마감 경과 · 자동 동의 미적용</b></span>` : ""}
          ${n ? html`<span>${n.first ? "첫" : "다음"} 명세서 <b>${fmtKoShortTime(n.issueAt)}</b>${n.phase === "open"
            ? html` <b class="cli-tb__dday">발급 완료</b>`
            : html` 발급 <b class="cli-tb__dday">${/* '발급 오늘 발급' 이 되지 않게(목록의 ddayText 는 앞에 '발급' 이 없다) */ n.dDay <= 0 ? "오늘" : `D-${n.dDay}`}</b>`}</span>
            <span>동의 마감 <b>${fmtKoShortTime(n.deadline)}</b></span>` : ""}
          ${contact}`;
        foot = w.held.length
          ? `${monthsShort(w.held)}은 약관 동의 전에 마감이 경과하여 자동 동의되지 않았습니다. 거래처가 약관에 동의한 후 거래명세서 조회에서 직접 동의해야 계산서가 발급됩니다. `
            + (n ? "다음 명세서도 마감까지 약관 동의가 없으면 자동 동의되지 않습니다. " : "")
            + pwTail
          /* 동의를 기다리는 달이 하나도 없는 경우 — 거래가 0원 주문뿐이라 발행과 함께 닫혔다(가입 혜택 '1회 무료').
             '이 달은' 이라고 하면 가리킬 달이 없다(실측) — 거래 없음 문구에서 '아직 거래가 없어'만 뺀 말로 잇는다. */
          : !n ? `주문이 배송완료되면 배송일이 속한 월의 익월 ${invoiceDayOf(rec)}일 10:00에 명세서가 발급되고, `
            + "해당 월 마감까지 약관 동의가 없으면 자동 동의되지 않습니다. " + pwTail
          : "마감까지 약관 동의가 없으면 해당 월은 자동 동의되지 않습니다. " + pwTail;
      }
      return html`
        <div class="cli-banner cli-banner--terms">
          <div class="cli-banner__msg">
            <p class="cli-tb__lead"><b>약관 동의 전</b> · 거래처가 첫 로그인 때 이용약관에 동의하면 기록됩니다.</p>
            ${facts ? html`<div class="cli-tb__facts">${facts}</div>` : ""}
            <p class="cli-tb__foot">${foot}</p>
          </div>
          <div class="cli-tb__act">
            <button type="button" class="cli-tb__btn" data-action="reset-pw">임시비밀번호 발급</button>
            <p class="cli-tb__cap">${pwCap}</p>
          </div>
        </div>`;
    };
    const banners = () => html`
      ${isEdit && form.status === "승인대기" ? html`
        <div class="cli-banner cli-banner--wait">
          ${/* ① 끝 괄호 — 사업자등록증에 주민등록번호가 보이면 가린 파일로 바꾼다(약관 v0.3 P6 · 2026-11-11 — 주민등록번호는 모으지 않는다) */ ""}
          <span class="cli-banner__msg"><b>가입 승인 심사</b> · ① 사업자등록증의 사업자번호·대표자명 확인(주민등록번호가 표시되어 있으면 가린 파일로 교체하세요)
            ② 단가 조정 <em class="cli-banner__state">${priceState(form.id)}</em> ③ 승인</span>
          <span class="cli-banner__acts">
            <button class="cli-banner__btn cli-banner__btn--rej" data-action="reject">거부</button>
            <button class="cli-banner__btn cli-banner__btn--sub" data-action="to-pricing">단가 조정</button>
            <button class="cli-banner__btn cli-banner__btn--ok" data-action="approve">승인</button>
          </span>
        </div>` : ""}
      ${isEdit && form.status === "반려" && form.rejectReason ? html`
        <div class="cli-banner cli-banner--rej"><span class="cli-banner__msg"><b>거부 사유</b> · ${form.rejectReason}</span></div>` : ""}
      ${/* 등록 직후 → 약관 동의 전 순(S-04 시안). 가입 심사 배너가 먼저다 — 그 거래처의 지금 할 일이 승인이다. */ ""}
      ${isEdit && justCreated ? html`
        <div class="cli-banner cli-banner--new" role="status"><span class="cli-banner__msg"><b>방금 등록했습니다.</b> 아이디(<b>${form.accountId}</b>)와
          임시비밀번호를 거래처 담당자에게 전달하세요. 첫 로그인 때 이용약관에 동의합니다.</span></div>` : ""}
      ${isEdit ? termsBanner() : ""}`;

    const body = () => html`
      <div class="hm__head ord-hd" data-slot="hd">${hdBody()}</div>
      <div class="cli-grid">
        <aside class="ord-side" data-slot="rail">${railBody()}</aside>
        <div class="cli-pane">
          <div class="cli-banners" data-slot="banner" ${hasBanner() ? "" : "hidden"}>${banners()}</div>
          ${/* 시안: 원장은 2열 2행이다. 위가 거래 조건과 회사 정보(주문에 실리는 것),
               아래가 계산서·정산과 증빙·영업(청구·심사에 쓰는 것). 전폭 카드를 세로로
               쌓으면 가로 공간이 남는데 세로로만 길어져 스크롤을 부른다. */ ""}
          <div class="cli-rows cli-rows--stretch">
            <div class="cli-note">
              <div class="cli-note__head"><b class="cli-note__t">거래 조건</b><span class="cli-note__cap">주문 화면 노출</span></div>
              <div class="cli-note__body">
                <textarea data-cf="clientNote" rows="8" placeholder="예) 상품금액 75,000원으로 기재, 무조건 특대상품 발송">${form.clientNote ?? ""}</textarea>
                ${/* 거래 조건은 개별 약정이라 정하거나 바꾸면 알린다(약관 v0.3 T34 · V10-19 — 계산서 이메일로 · 보낸 날은 영업 메모에 · 2026-11-11) */ ""}
                <p class="cli-note__help">메모가 아니라 이 거래처에만 적용되는 상품·금액·절차 규칙입니다. 한 줄에 한 규칙.
                  정하거나 변경하면 정산·회계 담당자에게 이메일로 안내해 주세요.</p>
              </div>
              <div class="cli-fee" data-slot="fee">${feeBody()}</div>
            </div>
            ${cliCard("회사 정보", "계산서 발행 기준", CARD_COMPANY, form)}
          </div>
          <div class="cli-rows">
            ${cliCard("계산서 · 정산", "월 후불", CARD_BILL, form)}
            ${cliCard("증빙 · 영업", "가입 심사 근거", CARD_SALES, form)}
          </div>
        </div>
      </div>
      <div class="hm__foot ord-ft" data-slot="ft">${ftBody()}</div>`;

    const ddCfs = [];
    const destroyDds = () => { ddCfs.forEach((d) => d.destroy()); ddCfs.length = 0; };
    let menu = null; // ⋯ 메뉴 키보드(order-screen bindOrdMenu) — 열려 있으면 ESC 는 메뉴만 닫는다
    activeModal = openModal({
      panelClass: "modal-panel--cli",
      body: body(),
      labelledBy: "modal-title",
      /* ⋯ 메뉴가 열려 있으면 ESC 는 메뉴만 닫는다(false — 창은 그대로). 예전엔 창이 통째로 닫혀 저장 안 한 원장 편집이 사라졌다.
         openModal 의 capture 핸들러가 먼저 받으므로 메뉴 쪽 keydown 으로는 못 막는다 — 이 훅이 유일한 길이다(주문 상세와 같다). */
      onEsc: () => {
        if (!menu) return true;
        /* 메뉴가 열린 채 초점이 머리의 **다른** 버튼(상태 pill·✕)에 있으면 escape 가 머리를 다시 그려 그 버튼이 DOM 에서 떨어진다 —
           초점이 body 로 빠졌다(실측: ⋯ 를 마우스로 연 채 '반려' → 거부 사유 창 ESC(초점은 '반려' 로 돌아온다) → ESC). 같은 버튼의
           새 요소로 돌려준다. 초점을 잃었을 때만 옮기므로(refocus) 본문 칸·⋯ 의 경우는 escape 가 정한 그대로다. */
        const a = document.activeElement;
        const inHd = a && a.closest && a.closest("[data-slot='hd']") && !a.closest(".ord-more");
        const key = !inHd ? "" : a.dataset.status ? `[data-status='${a.dataset.status}']` : a.dataset.action ? `[data-action='${a.dataset.action}']` : "";
        const r = menu.escape();
        if (r === false && key) refocus(`[data-slot='hd'] ${key}`, "[data-action='menu']");
        return r;
      },
      onClose: () => {
        destroyDds(); activeModal = null;
        /* 창을 연 목록 버튼(연필)은 저장·상태 변경 때 refreshList 가 다시 그려 DOM 에서 떨어져 있다 — openModal 이 그 버튼으로
           돌려준 포커스가 body 로 빠지므로 같은 거래처의 새 연필로 옮긴다(필터로 그 줄이 사라졌으면 그대로 둔다). */
        focusRowBtn(form.id, "edit");
      },
    });
    const panel = activeModal.panel;
    const slot = (n) => qs(panel, `[data-slot='${n}']`);
    /* 다시 그리면 누른 버튼이 DOM 에서 떨어져 키보드 포커스가 body 로 빠진다(실측 — 저장·등록·상태 pill·승인·거부·⋯ 메뉴·
       담당자 관리 창을 닫은 뒤·첨부). 그러면 Tab 이 창 맨 앞에서 다시 시작하고(openModal 의 트랩은 첫·끝 칸에서만 감는다) Shift+Tab 은
       창 밖으로 나간다. **포커스를 잃었을 때만** 그 자리를 대신하는 버튼으로 옮긴다 — 사람이 이미 다른 곳에 둔 포커스는 건드리지 않는다. */
    function refocus(...sels) {
      if (!focusLost()) return;
      for (const s of sels) {
        const b = qs(panel, s);
        if (b && !b.disabled) { b.focus(); return; }
      }
    }
    const renderHd = () => { const e = slot("hd"); if (e) setHTML(e, hdBody()); };
    /* 레일 슬롯(aside)이 곧 레일의 스크롤러다(S-04 2차 — `.modal-panel--cli .ord-side`). 다시 그릴 때 **굴려 둔 자리를 지킨다** —
       상태 pill·발급·첨부마다 레일이 맨 위로 튀면 이력을 보던 사람이 자리를 잃는다. 새 이력이 생겨도 저절로 굴리지 않는다
       (시안: '안 보이는 부분은 레일만 굴립니다' — 사람에게 맡긴다 · 변경은 토스트가 이미 알린다).
       예전의 `histEnd`(안쪽 336px 목록을 끝까지 내리기)는 안쪽 스크롤러가 없어져 지웠다. */
    const renderRail = () => {
      const e = slot("rail");
      if (!e) return;
      const top = e.scrollTop;
      setHTML(e, railBody());
      e.scrollTop = top;
    };
    /* 첨부 칸만 부분 갱신 — 카드를 통째로 다시 그리면 옆 입력의 커서가 날아간다 */
    const renderAttach = () => {
      const cell = qs(panel, "[data-attach-cell]");
      const def = CARD_SALES.find((x) => x.k === "bizLicense");
      if (cell && def) setHTML(cell, cliCell(def, form));
    };
    const renderFt = () => {
      const e = slot("ft");
      if (!e) return;
      /* 푸터 버튼(저장·등록)을 누른 뒤면 다시 그린 **같은 버튼**으로 돌려준다 — 잠겼으면 옆 '취소'로. 입력 중(포커스가 칸에 있을 때)은 건드리지 않는다. */
      const was = e.contains(document.activeElement) ? document.activeElement.dataset.action || "" : "";
      setHTML(e, ftBody());
      if (was) refocus(`[data-slot='ft'] [data-action='${was}']`, "[data-slot='ft'] [data-action='close']");
      syncEmailWhy();
    };
    /* 이메일 형식이 틀려 막혔으면 그 이유(푸터 저장 줄)를 이메일 칸에 잇는다 — 칸에 있는 화면낭독기 사용자가 이유를 듣게(linkReason ·
       모양은 바꾸지 않는다). 풀리면 걷는다. 비어 있을 때는 잇지 않는다(열자마자 '틀림' 으로 읽히지 않게 — 필수 표시와 푸터가 말한다). */
    function syncEmailWhy() {
      linkReason(qs(panel, "[data-cf='email']"), qs(panel, "#cli-ft-stat"), emailBad());
    }
    const renderBanner = () => {
      const e = slot("banner");
      if (!e) return;
      setHTML(e, banners());
      e.hidden = !hasBanner();
    };

    /* 담당자 명단은 이 모달의 원장에서 다루지 않는다(시안) — **담당자 관리 다이얼로그**
       (util/contacts-modal.js) 소관이다. 별도 탭은 두지 않는다.
       모달의 본업은 거래처 원장이고, 담당자는 거래처별 저장공간(포털과 같은 레코드)이라
       편집 규칙(정산담당 1명 불변식·삭제 잠금)이 따로 산다. 레일의 '정산·회계 담당자'
       카드가 **읽기 전용**으로 현재 담당을 보여 주고, 누르면 그 다이얼로그를 띄운다.
       ⚠️ 관리자가 담당자를 고칠 경로 자체를 없애면 안 된다 — 이관 거래처 19곳 중
          18곳이 담당자 0명이라, 경로가 없으면 그 거래처들은 영영 빈 채로 남는다. */

    /* 드롭다운(발급일·유입 경로) — 재렌더가 없으므로 한 번만 만든다.
       ⚠️ 패널은 공용 기본값대로 **위로** 연다. `--cli` 에는 아래로 뒤집는 규칙이 없다. */
    function bindDds() {
      destroyDds();
      qsa(panel, "[data-dd-cf]").forEach((el) => {
        const k = el.dataset.ddCf;
        const f = [...CARD_BILL, ...CARD_SALES].find((x) => x.k === k);
        if (!f) return;
        ddCfs.push(makeDropdown(el, {
          options: f.options,
          label: f.ddLabel,
          get: () => form[k],
          set: (v) => { form[k] = v; touched[k] = 1; syncStatics(); renderHd(); renderFt(); },
        }));
      });
    }
    bindDds();

    /* 중복 안내 · 정산 일정 문구 — **텍스트 노드만** 갈아 끼운다(포커스 무해) */
    function syncStatics() {
      const d = dupes();
      const hb = qs(panel, "[data-hint='bizNumber']");
      if (hb) hb.textContent = d.length
        ? `이미 등록된 사업자번호입니다 · ${d[0].companyName}(${d.map((x) => x.department || "계정 구분 없음").join(", ")})`
        : "";
      const hd = qs(panel, "[data-hint='department']");
      if (hd) hd.textContent = d.length ? "동일한 사업자번호가 있어 계정 구분이 필요합니다. 목록에서 이 항목으로 구분됩니다." : "";
      const dep = qs(panel, "[data-cf='department']");
      if (dep) dep.classList.toggle("is-warn", d.length > 0 && !String(form.department ?? "").trim());
      const ce = qs(panel, "[data-cf='ceoName']");
      if (ce) ce.classList.toggle("is-warn", !String(form.ceoName ?? "").trim());
      const st = qs(panel, ".cli-static");
      if (st) st.textContent = invoiceHelpText(form.invoiceDay);
    }
    syncStatics();
    syncEmailWhy(); // 열 때 이미 틀린 이메일(옛 기록)이면 칸에 이유를 잇는다


    /* 상시 편집 — 값은 write-through 하고 **재렌더하지 않는다** */
    on(panel, "input", "[data-cf]", (e, t) => {
      const k = t.dataset.cf;
      if (k === "bizNumber") onBizInput(t); // 하이픈 정형 — 포털 회사정보 수정과 같은 규칙(util/biz.js)
      form[k] = t.value;
      touched[k] = 1;
      if (t.tagName === "TEXTAREA") autosize(t);
      if (k === "bizNumber" || k === "ceoName" || k === "department") syncStatics();
      if (k === "companyName" || k === "accountId" || k === "bizNumber") renderHd();
      renderFt();
    });
    on(panel, "input", "[data-bill]", (e, t) => {
      const k = t.dataset.bill;
      bill[k] = k === "phone" ? onContactPhoneInput(t) : t.value;
      touched[`bill.${k}`] = 1;
      renderFt();
    });
    /* 세그먼트(매출 채널) — `role="radio"` 의 약속을 공용 `bindRadioGroup`(util/dialog.js)이 지킨다: 화살표·Home·End 로 옮기면
       그 칸이 골라지고(끝에서 감긴다) Tab 은 그룹을 한 정거장으로 지난다. 예전엔 선언만 있고 화살표가 듣지 않아 칸마다 Tab
       정거장이었다. 표시(is-on·aria-checked·tabindex)는 그쪽이 바꾸고 다시 그리지 않는다.
       onPick 은 **값이 바뀔 때만** 온다 — 예전엔 이미 고른 '일반' 을 다시 눌러도 '수정한 항목 1개' 가 됐다(바뀐 것이 없는데). */
    bindRadioGroup(panel, {
      item: "[data-seg]", selClass: "is-on",
      onPick: (t) => { form[t.dataset.seg] = t.dataset.v; touched[t.dataset.seg] = 1; renderFt(); },
    });
    /* 지역 추가 배송비 — 매출 채널과 다른 무리(`[data-fee]`). 값은 **불린**으로 쓴다. 고를 때 카드·원장을 다시 그리지 않는다:
       표시(is-on·aria-checked·tabindex)는 bindRadioGroup 이, '수정됨' 표 · 안내 상자 · 푸터는 syncFee 가 그 자리만 고친다. */
    const feeRadios = bindRadioGroup(panel, {
      item: "[data-fee]", selClass: "is-on",
      onPick: (t) => { form.excludeSurcharge = t.dataset.fee === "skip"; syncFee(); renderFt(); },
    });
    /** 저장된 값과 다르면 '수정한 항목' 에 세고 표 · 상자를 세우고, 저장된 값으로 되돌리면 그 칸의 수정 표시를 거둔다(수에서도 뺀다 — 이 칸만.
     *  다른 칸은 예전처럼 되돌려도 남는다). 신규 등록 창은 표 · 상자가 없다(feeChanged 가 늘 거짓 — 등록 전 고른 값은 등록과 함께 저장된다).
     *  상자 칸(role=status)은 **글이 바뀔 때만** 다시 쓴다 — 같은 글로 덮으면 화면낭독기가 되풀이해 읽는다. */
    function syncFee() {
      const ch = feeChanged();
      /* 신규 등록 창은 저장된 값이 없어 기본값(꺼짐)과 다를 때 '수정한 항목' 에 센다(표 · 상자는 feeChanged 기준 그대로 — 신규 창에는 없다) */
      const dirtyFee = isEdit ? ch : !!form.excludeSurcharge;
      if (dirtyFee) touched.excludeSurcharge = 1; else delete touched.excludeSurcharge;
      const mk = qs(panel, "[data-fee-mark]");
      if (mk) mk.hidden = !ch;
      const live = qs(panel, "[data-fee-note]");
      /* 글이 바뀌는 때는 둘 — 상자가 서거나 걷힐 때, 서 있는 상자의 굵은 줄(정산 담당 이름 · 번호)이 바뀔 때(담당자 관리 창의 onChange) */
      const k = feeNoteKey();
      if (live && live.dataset.k !== k) { setHTML(live, feeNoteBody()); live.dataset.k = k; }
    }
    /** 구역을 통째로 다시 그린다 — 잠금이 바뀔 때(이 창에서 탈퇴 처리)만. 그때 초점은 머리의 상태 칸이라 다시 그려도 해가 없다. */
    const renderFee = () => { const e = slot("fee"); if (e) { setHTML(e, feeBody()); feeRadios.sync(e); } };
    /* 잠긴 고르기(탈퇴한 거래처) — 눌러도(Enter·Space 포함) 값은 그대로이고 이유를 토스트로 말한다(머리의 잠긴 상태 칸과 같은 수법) */
    on(panel, "click", "[data-fee-locked]", () => toast(FEE_LOCK, "warn"));

    /* 상태 전환은 **즉시 반영**한다 — 지금 동작이 그렇고 토스트 문구도 즉시 통보를 전제한다.
       저장 버튼에 태우면 "승인했습니다"가 거짓말이 된다. */
    /* 상태 전환·승인·거부 뒤 공통. 누른 버튼이 사라졌으면(머리를 다시 그렸다 · 승인·거부 배너는 상태가 바뀌면 배너째 없어진다)
       머리의 **지금 상태** 칸으로 포커스를 옮긴다 — 그 자리를 대신해 바뀐 결과를 말하는 버튼이다. */
    const afterStatus = () => {
      renderHd(); renderBanner(); renderRail(); refreshList();
      refocus(`[data-status='${form.status}']`);
    };
    /* 승인·거부·탈퇴 확인 창과 토스트가 부르는 이름은 **저장된 레코드**의 것이다(storedRec) — 상태만 쓰므로 원장에서 고치던 회사명은
       저장되지 않는데, form 의 이름을 부르면 '…수정중 거래처를 승인했습니다' 처럼 목록·알림톡에 없는 이름을 말했다(실측). */
    /* 탈퇴 — 되돌릴 수 없어 확인 창(체크 게이트)을 지난다. 누르는 순간과 확정하는 순간 **두 번** 판정한다(util/withdraw.js) —
       창을 연 사이 명세서가 나가거나 주문이 들어왔으면 확정에서 막는다(서버 409 대역 · 주문 삭제의 guard 와 같은 생각).
       막히면 머리를 다시 그려 '탈퇴' 칸을 잠그고(이유가 칸의 설명이 된다) 그 칸에 초점을 두고 이유를 토스트로 말한다. */
    const WD_SEL = `[data-slot='hd'] [data-status='${WITHDRAWN}']`;
    const blockedNow = (b) => { renderHd(); refocus(WD_SEL); toast(b.text, "warn"); };
    const askWithdraw = () => {
      const b = withdrawBlockOf(storedRec(), new Date());
      if (b) return blockedNow(b);
      renderHd(); // 그린 뒤 잠금이 풀렸을 수 있다(마감이 지나 0원 달이 닫힘 등) — 칸 모양을 지금 값으로
      refocus(WD_SEL);
      openWithdrawConfirm(storedRec(), {
        recheck: () => withdrawBlockOf(storedRec(), new Date()),
        onBlocked: blockedNow,
        onConfirm: () => {
          const at = fmtAt(new Date());
          /* 거부 사유는 지우지 않는다 — 탈퇴는 '기록은 남긴다'(반려된 거래처를 탈퇴 처리해도 왜 반려했는지가 남는다 · 배너는 반려일 때만 뜬다). */
          writeStatus(WITHDRAWN, storedRec().rejectReason || "", { withdrawnAt: at });
          push(`탈퇴 처리 · ${at.slice(0, 10)}`, "danger");
          /* 지역 추가 배송비는 탈퇴한 거래처에서 바꿀 수 없다(시안 A-12) — 저장 안 한 값은 저장된 값으로 되돌리고 구역을 잠근 모양으로 */
          form.excludeSurcharge = feeStored();
          delete touched.excludeSurcharge;
          renderFee();
          renderFt();
          afterStatus();
          toast(`${storedRec().companyName} 거래처를 탈퇴 처리했습니다. 이제 로그인할 수 없습니다.`, "warn");
        },
        /* 돌아가기·✕·ESC — 창이 연 칸(탈퇴)으로 초점을 돌려준다. 그 칸이 그사이 다시 그려졌으면(확정·막힘) 위에서 정한 자리 그대로다. */
        onClose: () => refocus(WD_SEL),
      });
    };
    on(panel, "click", "[data-status]", (e, t) => {
      const v = t.dataset.status;
      /* 탈퇴한 거래처는 상태를 바꾸지 않는다(되돌리지 않는다 — 다시 쓰려면 새로 가입) · 지금 칸('탈퇴')은 아무 일도 하지 않는다 */
      if (isWithdrawn(storedRec())) { if (v !== form.status) toast(WITHDRAWN_LOCK, "warn"); return; }
      if (v === form.status) return;
      if (v === WITHDRAWN) return askWithdraw();
      if (v === "반려") return openReject(storedRec(), (reason) => {
        writeStatus("반려", reason);
        push("가입 거부 · 사유 통보", "danger");
        afterStatus();
      });
      writeStatus(v, "");
      push(`상태 변경 · ${v}`, v === "활성" ? "ok" : "warn");
      afterStatus();
      toast(`${v}(으)로 변경했습니다`);
    });
    /* 저장하지 않은 편집을 두고 단가 화면으로 가면 편집이 사라진다(라우터가 모달을 닫는다) — 막고 이유를 말한다. */
    const canLeave = () => {
      if (!dirty()) return true;
      toast("저장하지 않은 변경이 있습니다. 먼저 저장해 주세요.", "warn");
      return false;
    };
    on(panel, "click", "[data-action='to-pricing']", () => { if (canLeave()) goPricing(form.id); });
    on(panel, "click", "[data-action='approve']", () => confirmApprove(storedRec(), () => {
      writeStatus("활성", "");
      push("가입 승인 · 활성 전환", "ok");
      afterStatus();
      toast(`${storedRec().companyName} 거래처를 승인했습니다. 환영 알림이 발송되었습니다.`);
    }, canLeave));
    on(panel, "click", "[data-action='reject']", () => openReject(storedRec(), (reason) => {
      writeStatus("반려", reason);
      push("가입 거부 · 사유 통보", "danger");
      afterStatus();
    }));

    /* ⋯ 메뉴 — 주문 상세와 같은 `bindOrdMenu`(order-screen): 열면 첫 항목에 초점(↑ 로 열면 끝 항목), ↑↓·Home·End 로 옮기고
       Tab 은 메뉴를 닫고 ✕ 로 · Shift+Tab 은 ⋯ 로, ESC 는 위 onEsc 가 메뉴만 닫는다. 예전엔 role="menu" 라고 선언해 놓고 화살표가
       없었고(실측: ↓↑·Home·End 를 눌러도 초점이 ⋯ 에 그대로), 열린 채 ESC 를 누르면 창이 통째로 닫혔다.
       머리는 열고 닫을 때마다 다시 그려진다 — 초점은 그 함수가 다시 그린 **뒤** 새 요소에 준다. */
    menu = bindOrdMenu(panel, { isOpen: () => menuOpen, setOpen: (v) => { menuOpen = v; renderHd(); } });
    /* 임시비밀번호 발급 — **누르는 즉시 적용**한다(S-04). 저장 버튼에 태우면 배너의 '…까지 유효'가 거짓말이 되고,
       관리자가 비밀번호만 알려 주고 창을 닫으면 그 비밀번호로는 들어갈 수 없었다.
       ⚠️ 레코드에는 **password 만** 쓴다 — 저장소의 지금 레코드 위에 덮는다. `{ ...form }` 을 넘기면 원장에서
          고치던(아직 저장하지 않은) 칸까지 같이 저장된다. 원장 편집은 form 에 그대로 남아 '수정한 항목'으로 센다.
       신규 등록 창(isEdit=false)은 아직 레코드가 없어 form 에만 두고 등록할 때 함께 저장한다. */
    const issueTempPassword = () => {
      const pw = makeTempPassword();
      pwShown = pw;
      pwAt = new Date();
      form.password = pw; // 나중에 원장을 저장해도 옛 비밀번호로 되돌아가지 않게
      if (isEdit) store.updateClient({ ...storedRec(), password: pw });
      else touched.password = 1;
      push("임시비밀번호 발급", "warn");
    };
    on(panel, "click", "[data-action='reset-pw']", (e, t) => {
      if (isEdit && isWithdrawn(storedRec())) return; // 탈퇴한 계정 — 버튼은 그리지 않지만(레일·메뉴) 옛 화면에서 눌려도 쓰지 않는다
      /* 누른 자리를 기억한다 — 레일·배너·⋯ 메뉴가 다시 그려져도 키보드 포커스가 같은 자리로 돌아오게 */
      const from = t.closest("[data-slot]");
      const where = from ? from.dataset.slot : "";
      issueTempPassword();
      menuOpen = false;
      renderHd(); renderRail(); renderBanner(); renderFt();
      const back = where === "hd" ? qs(panel, "[data-action='menu']") : qs(panel, `[data-slot='${where}'] [data-action='reset-pw']`);
      if (back) back.focus();
      toast(isEdit ? `임시비밀번호를 발급했습니다. ${pwUntil()}까지 유효합니다.` : "임시비밀번호를 발급했습니다. 등록하면 적용됩니다.");
    });
    /* 담당자 관리 — 원장 **위에 스택**으로 연다. 화면을 옮기지 않으므로 작성 중인
       원장 편집이 살아 있다. ⚠️ 핸들을 `activeModal` 에 담지 말 것(→ contacts-modal.js). */
    on(panel, "click", "[data-action='go-contacts']", () => {
      /* 약관 배너의 '연락' 줄 · 지역 추가 배송비 안내 상자의 굵은 줄이 정산 담당자를 읽는다 — 담당자를 고치면 둘도 같이 다시 그린다
         (상자는 글이 바뀔 때만 — syncFee). */
      openContactsModal({ client: form, toast, onChange: () => { renderRail(); renderBanner(); refreshList(); syncFee(); },
        /* 명단을 바꿨으면 레일이 다시 그려져 이 버튼이 떨어져 있다 — 닫은 뒤 새 버튼으로 */
        onClose: () => refocus("[data-action='go-contacts']") });
    });
    on(panel, "click", "[data-action='delete']", () => {
      /* 메뉴를 닫으며 머리를 다시 그린다 — 확인 창이 '연 자리' 로 기억할 포커스를 ⋯ 버튼에 먼저 둔다(취소하면 거기로 돌아온다). */
      menu.close();
      /* 확인 창 제목·토스트가 부르는 이름은 **저장된 레코드**의 것이다(storedRec — 승인·거부와 같은 규칙). 지우는 것은 저장소의
         레코드인데 form 의 이름을 부르면, 원장에서 회사명을 고치던 중(저장 안 함)일 때 '푸른누리협회수정중 거래처를 삭제할까요?'
         처럼 목록에 없는 이름을 물었다(실측 — 목록 휴지통 경로는 저장된 레코드라 제 이름이었다). */
      const rec = storedRec();
      const dk = delKind();
      /* 메뉴를 연 사이 잠겼다(그사이 주문이 생김 등) — 메뉴를 다시 열어 잠긴 항목 + 이유를 보이고 그 항목에 둔다(주문 상세와 같은 길). */
      if (dk.kind === "locked") { menuOpen = true; renderHd(); qs(panel, "[data-action='delete-locked']")?.focus(); toast(dk.reason, "warn"); return; }
      openDeleteConfirm({
        ...deleteCopy(rec, dk.kind),
        onConfirm: () => {
          const idx = editIndex(form.id);
          /* 확정하는 순간 한 번 더 잰다 — 창을 연 사이 갈래가 바뀌었으면(지울 수 있던 거래처에 주문이 생김) 하지 않고 이유를 말한다. */
          const again = delKind();
          if (again.kind !== dk.kind) { toast(again.reason || "거래처 상태가 변경되었습니다. 다시 확인해 주세요.", "warn"); return; }
          removeOrHide(rec, dk.kind);
          closeModal();
          refreshList();
          focusAfterDelete(idx);
        },
      });
    });
    /* 잠긴 '거래처 삭제'(aria-disabled) — 이유는 항목 아래 줄에 적혀 있고 aria-describedby 가 읽는다. 누르면 같은 이유를 토스트로도 말한다. */
    on(panel, "click", "[data-action='delete-locked']", () => {
      const dk = delKind();
      if (dk.kind === "locked") { toast(dk.reason, "warn"); return; }
      renderHd(); qs(panel, "[data-action='delete']")?.focus(); // 메뉴를 연 사이 풀렸다 — 지금 갈래의 항목으로
    });

    ensurePostcode().then((ok) => { const b = qs(panel, "[data-addr-find]"); if (b && ok) b.hidden = false; });
    on(panel, "click", "[data-addr-find]", () => {
      openPostcode(({ road }) => {
        const el = qs(panel, "[data-cf='address']");
        if (!el) return;
        el.value = road + " ";
        form.address = el.value;
        touched.address = 1;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
        renderFt();
      });
    });
    on(panel, "click", "[data-attach-pick]", () => {
      const inp = qs(panel, "[data-attach-file]");
      if (inp) inp.click();
    });
    on(panel, "change", "[data-attach-file]", async (e, t) => {
      const file = t.files && t.files[0];
      if (!file) return;
      t.value = ""; /* 같은 파일을 다시 골라도 change 가 나게 */
      try {
        /* 이미지는 축소해 dataURL 로, PDF 는 이름·크기만 남긴다(미리보기 불가). */
        const att = file.type.startsWith("image/")
          ? await attachmentOf(file)
          : { name: file.name, size: file.size, dataUrl: "" };
        form.bizLicense = att;
        touched.bizLicense = 1;
        renderAttach(); renderFt();
        refocus("[data-attach-pick]"); // 첨부 칸을 다시 그려 '파일 선택/변경' 버튼이 새로 생겼다
        push(`사업자등록증 첨부 · ${att.name}`, "info");
        renderRail();
        toast(`사업자등록증(${att.name})을 첨부했습니다. 저장해야 적용됩니다.`);
      } catch (err) {
        console.error("[clients] attach failed", err);
        toast("파일을 읽지 못했습니다", "warn");
      }
    });
    on(panel, "click", "[data-action='attach-zoom']", () => {
      const a = form.bizLicense;
      if (a && a.dataUrl) openLightbox({ src: a.dataUrl, alt: "사업자등록증", caption: `${form.companyName} 사업자등록증` });
    });
    on(panel, "click", "[data-action='close']", () => closeModal());
    on(panel, "click", "[data-action='save']", () => {
      if (missing().length) { toast("필수 항목을 입력해야 저장됩니다", "warn"); return; }
      if (billPhoneBad()) { toast(billPhoneWhy(), "warn"); return; }
      if (emailBad()) { toast(EMAIL_WHY, "warn"); return; }
      if (idTaken()) { toast("이미 사용 중인 접속 아이디입니다", "warn"); return; }
      /* 이메일은 앞뒤 공백을 덜어 저장한다(포털 회사정보 수정과 같다 — 계산서가 가는 주소다). 칸도 같은 값으로 맞춘다. */
      form.email = String(form.email ?? "").trim();
      const emIn = qs(panel, "[data-cf='email']");
      if (emIn && emIn.value !== form.email) emIn.value = form.email;
      const created = !isEdit;
      /* 지역 추가 배송비 — 탈퇴한 거래처는 화면을 거치지 않았어도 바꾸지 않는다(서버 409 CLIENT_WITHDRAWN 대역 · 시안 A-12).
         이력은 이 칸이 저장 전 값과 달라졌을 때 따로 한 줄을 쌓고, '거래처 정보 저장' 줄은 **다른 칸도 함께** 바뀐 저장일 때만 쌓는다. */
      if (feeLocked()) { form.excludeSurcharge = feeStored(); delete touched.excludeSurcharge; }
      const feeWas = feeStored();
      const feeMoved = !created && !!form.excludeSurcharge !== feeWas;
      const otherTouched = Object.keys(touched).some((k) => k !== "excludeSurcharge");
      if (created) {
        form.accountId = String(form.accountId).trim(); // 로그인이 아이디를 trim 해 비교한다
        /* 관리자 등록 거래처는 임시비밀번호로 처음 로그인한다(명세 3.1) — 발급하지 않고 등록하면 들어갈 길이 없는
           계정이 생긴다(로그인은 언제나 비밀번호를 검사한다). 등록 직후 배너가 '임시비밀번호를 전달하세요'라고
           말하므로 아직 없으면 여기서 발급한다(S-04 시안 — 등록 순간 레일에 비밀번호가 찍혀 있다). */
        if (!pwShown) issueTempPassword();
        /* 대표 연락처 키(managerName·contact)는 정산 명세서·주문 모달이 읽는다 — 비어 있으면 정산담당으로 채운다(가입과 같은 규칙). */
        if (!String(form.managerName ?? "").trim()) form.managerName = bill.name.trim();
        if (!String(form.contact ?? "").trim()) form.contact = bill.phone;
        store.addClient({ ...form });
        store.setContactsOf(form.id, [{
          id: newContactId(), name: bill.name.trim(), role: "", phone: bill.phone.trim(),
          message: MSG_RECEIVE, isBilling: true,
        }]);
        isEdit = true; // 이제 이 창은 방금 만든 거래처의 수정 창이다 — 헤더·레일·배너가 그 모습으로 바뀐다
        justCreated = true;
      } else writeForm();
      savedAt = nowHM();
      Object.keys(touched).forEach((k) => delete touched[k]);
      if (created || otherTouched || !feeMoved) push(created ? "거래처 등록" : "거래처 정보 저장", "ok");
      if (feeMoved) push(`추가 배송비 미합산 · ${form.excludeSurcharge ? "적용" : "해제"}`, "info");
      if (created || feeMoved) renderHd(); // 머리 한 줄 끝 '추가 배송비 더하지 않음' 은 저장된 값을 말한다
      syncFee(); // '수정됨' 표 · 안내 상자를 걷는다(저장된 값과 같아졌다)
      /* 저장한 발급일이 약관 배너의 일정을 바꾼다(배너는 저장된 레코드로 계산한다) — 수정 저장 때도 다시 그린다. */
      renderBanner();
      renderFt(); renderRail(); refreshList();
      toast(created ? `${form.companyName} 거래처를 등록했습니다` : "거래처 정보를 저장했습니다");
    });

    qsa(panel, "textarea").forEach(autosize);
  }

  // ── approve / reject ───────────────────────────────────
  function approve(client) {
    confirmApprove(client, () => {
      store.updateClient({ ...client, status: "활성", rejectReason: undefined });
      refreshList();
      focusRowBtn(client.id, "edit"); // 승인하면 그 줄의 승인·거부 버튼이 사라진다 — 같은 줄의 연필로
      toast(`${client.companyName} 거래처를 승인했습니다. 환영 알림이 발송되었습니다.`, "ok");
    });
  }

  /* 가입은 **신청 → 단가 조정 → 승인** 순서다(2026-09-29 사용자 지시). 승인 두 경로(목록 버튼·모달 배너)가
     이 함수 하나를 지난다. 맞춤 단가가 없으면 한 번 묻는다 — 정가 거래가 맞는 거래처도 있으니 막지는 않는다.
     맞춤 단가 = 저장된 양수 오버라이드(단가 화면이 정가와 같은 값·0 은 저장하지 않는다 — 같은 정의다). */
  function customPriceCount(id) {
    return Object.values(store.get().clientPrices[id] || {}).filter((v) => Number(v) > 0).length;
  }
  function priceState(id) {
    const n = customPriceCount(id);
    return n ? `맞춤 ${n}종` : "미등록 · 정가";
  }
  function goPricing(id) {
    setFocusClient("pricing", id);
    nav("#/admin/pricing");
  }
  function confirmApprove(client, doApprove, canLeave = () => true) {
    if (customPriceCount(client.id)) return doApprove();
    const d = openDialog({
      eyebrow: client.companyName,
      title: "단가를 조정하지 않았습니다",
      width: 460,
      body: html`<p class="dlg-desc">이 거래처에는 맞춤 단가가 없습니다. 이대로 승인하면 <b>모든 상품을 정가로</b> 거래하고,
        가입 완료 알림이 바로 발송됩니다.</p>`,
      hint: "계약 단가가 있으면 먼저 단가를 조정하세요",
      actions: html`
        <button class="hm-btn hm-btn--secondary" data-action="to-pricing">단가 조정하기</button>
        <button class="hm-btn hm-btn--primary" data-action="ok">정가로 승인</button>`,
    });
    on(d.panel, "click", "[data-action='to-pricing']", () => {
      if (!canLeave()) return;
      d.close();
      goPricing(client.id);
    });
    on(d.panel, "click", "[data-action='ok']", () => { d.close(); doApprove(); });
  }

  /** 탈퇴 확인 창 — 체크 게이트(되돌릴 수 없음을 확인해야 주 버튼이 열린다 · `openDeleteConfirm` 과 같은 `.dlg-check` 규격).
   *  `openDeleteConfirm` 을 그대로 쓰지 않는 까닭: 그 함수는 힌트가 '확인에 체크해야 **삭제**됩니다' 로 박혀 있고 주 버튼에 휴지통이
   *  붙는다 — 탈퇴는 지우는 것이 아니라 기록을 남기고 닫는 것이라 두 글자가 사실과 다르다(포털 계산서 발급 동의 창이 같은 이유로
   *  `openDialog` + `.dlg-check` 를 쓴 선례). 거래처 창 **위에 스택**되므로 핸들을 activeModal 에 담지 않는다(거부 사유 창과 같은 규칙).
   *  recheck() — 주 버튼을 누르는 순간 한 번 더 판정(null 이면 진행) · 막히면 창을 닫고 onBlocked(b) · 아니면 창을 닫고 onConfirm(). */
  function openWithdrawConfirm(client, { recheck, onBlocked, onConfirm, onClose }) {
    let ack = false;
    const HINT_OFF = "확인에 체크해야 탈퇴 처리됩니다";
    const HINT_ON = "탈퇴 처리를 진행할 수 있습니다";
    const d = openDialog({
      eyebrow: client.accountId || client.companyName,
      title: `${client.companyName} 거래처를 탈퇴 처리하시겠습니까?`,
      width: 480,
      onClose,
      body: html`
        <p class="dlg-desc">탈퇴하면 이 계정으로 <b>로그인할 수 없고, 복구할 수 없습니다.</b>
          지난 주문 · 거래명세서 · 계산서 · 입금 기록은 유지됩니다.
          다시 이용하려면 다른 아이디로 신규 가입해야 합니다${/* 조사는 '아이디' 에 붙인다 — 아이디 글자에 붙이면 받침에 따라
            틀린 말이 된다('nurisol는' · 'hanbit는'). 괄호 뒤 조사는 괄호 앞 낱말('아이디는')로 읽힌다. */ ""}${client.accountId
            ? html`. 사용하던 접속 아이디(<b>${client.accountId}</b>)는 다시 사용할 수 없습니다` : ""}.</p>
        <button class="dlg-check" data-action="ack" aria-pressed="false">
          <span class="dlg-check__box" aria-hidden="true"></span>
          <span>복구할 수 없음을 확인했습니다</span>
        </button>`,
      hint: HINT_OFF,
      hintBlock: true,
      actions: dlgActions({ cancel: "돌아가기", ok: "탈퇴 처리", okClass: "hm-btn--danger", disabled: true }),
    });
    const chk = qs(d.panel, "[data-action='ack']");
    const go = qs(d.panel, "[data-action='ok']");
    on(d.panel, "click", "[data-action='ack']", () => {
      ack = !ack;
      chk.classList.toggle("is-on", ack);
      chk.setAttribute("aria-pressed", ack ? "true" : "false");
      go.disabled = !ack;
      d.setHint(ack ? HINT_ON : HINT_OFF, !ack); /* 버튼만 흐려 두지 않는다 — 왜 못 누르는지 푸터가 말한다 */
    });
    on(d.panel, "click", "[data-action='ok']", () => {
      if (!ack) return;
      const b = recheck();
      d.close();
      if (b) onBlocked(b); else onConfirm();
    });
    return d;
  }

  /** 가입 거부 — 사유는 필수. onDone(reason) 이 있으면 저장은 호출부가 한다(모달 안에서 호출).
      ⚠️ 이 다이얼로그는 거래처 모달 **위에 스택**된다 — 핸들을 `activeModal` 에 담으면 안 된다.
         담았더니 아래 거래처 모달의 핸들이 덮여 사라지고, `closeModal()` 만 보는 X·취소 버튼이
         그 뒤로 **무반응**이 됐다(ESC 와 라우터의 closeAllModals 로만 닫혔다). 로컬 핸들을 쓴다. */
  /* 가입 거부 사유 — 공용 다이얼로그 규격(util/dialog.js, 2026-09-26 이식). 거래처 모달 **위에 스택**되므로
     핸들은 지역 변수다(페이지의 activeModal 에 담으면 아래 모달의 핸들이 덮인다 — 규약의 그 결함).
     사유가 **어디로 가는지**를 캡션이 말한다: 알림톡 T10(명세 9.4)과 로그인 화면(util/client.js portalBlock). */
  function openReject(client, onDone) {
    if (!onDone) closeModal();
    const HINT_OFF = "사유를 입력해야 거부할 수 있습니다";
    const HINT_ON = "거부하면 상태가 '반려'로 변경되고 신청자에게 알림톡이 발송됩니다";
    const d = openDialog({
      eyebrow: client.companyName,
      title: "가입을 거부하시겠습니까?",
      width: 480,
      bodyClass: "dlg-body--sections",
      body: html`
        <p class="dlg-desc"><b>${client.companyName}</b>의 가입 신청을 반려합니다. 신청자는 로그인할 수 없으며, 로그인을 시도하면 이 사유가 표시됩니다.</p>
        <section>
          ${dlgRule({ t: "거부 사유", cap: "입력한 내용이 신청자에게 전달됩니다" })}
          <div class="dlg-rows">
            ${dlgRow({ k: "사유", req: true, top: true, htmlFor: "reject-reason",
              v: html`<textarea class="ord-in" id="reject-reason" data-reason rows="3" placeholder="예) 사업자등록증과 입력한 사업자번호가 일치하지 않습니다"></textarea>` })}
          </div>
        </section>`,
      hint: HINT_OFF,
      hintBlock: true,
      actions: dlgActions({ ok: "가입 거부", okClass: "hm-btn--danger", disabled: true }),
    });
    const ta = qs(d.panel, "[data-reason]");
    const btn = qs(d.panel, "[data-action='ok']");
    autosize(ta);
    on(d.panel, "input", "[data-reason]", () => {
      autosize(ta);
      const ok = !!ta.value.trim();
      btn.disabled = !ok;
      d.setHint(ok ? HINT_ON : HINT_OFF, !ok); /* 버튼만 흐려 두지 않는다 — 왜 못 누르는지 푸터가 말한다 */
    });
    on(d.panel, "click", "[data-action='ok']", () => {
      const reason = ta.value.trim();
      if (!reason) return;
      d.close();
      if (onDone) onDone(reason);
      else { store.updateClient({ ...client, status: "반려", rejectReason: reason }); closeModal(); refreshList(); focusRowBtn(client.id, "edit"); }
      toast(`${client.companyName} 가입을 거부했습니다. 사유가 통보되었습니다.`, "warn");
    });
    ta.focus();
  }

  /* 삭제 확인은 모달 안(⋯ 메뉴)과 목록이 **같은 다이얼로그**를 쓴다 —
     같은 파괴적 동작이 자리에 따라 다른 확인 절차를 요구하면 안 된다.
     `openDeleteConfirm` 은 '되돌릴 수 없음' 체크를 해야 삭제가 열린다. */
  function openDelete(client) {
    closeModal();
    const dk = deleteKindOf(client);
    /* 표를 그린 사이 갈래가 바뀌었으면(잠김) 창을 열지 않고 표를 다시 그려 잠긴 칸을 보인다 */
    if (dk.kind === "locked") { refreshList(); focusRowBtn(client.id, "del-locked", "edit"); toast(dk.reason, "warn"); return; }
    openDeleteConfirm({
      ...deleteCopy(client, dk.kind),
      onConfirm: () => {
        const idx = editIndex(client.id);
        const cur = findClient(client.id) || client;
        const again = deleteKindOf(cur);
        if (again.kind !== dk.kind) { refreshList(); focusRowBtn(client.id, "del-locked", "del", "edit"); toast(again.reason || "거래처 상태가 변경되었습니다. 다시 확인해 주세요.", "warn"); return; }
        removeOrHide(cur, dk.kind);
        refreshList();
        focusAfterDelete(idx);
      },
    });
  }
  /** 거래처를 지우거나(보관할 기록 없음) 목록에서 감춘다(기록 있음 · 탈퇴) — 목록 휴지통과 창의 ⋯ 메뉴가 같이 쓴다(약관 v0.3 T20 · V23).
   *  감춰도 지워도 목록에서 그 줄이 사라지므로 초점은 호출부의 focusAfterDelete(그 자리에 올라온 줄의 연필)가 같은 규칙으로 옮긴다. */
  function removeOrHide(client, kind) {
    if (kind === "hide") {
      store.hideClient(client.id);
      toast(`${client.companyName} 거래처를 목록 미노출 처리했습니다. 지난 주문·정산 기록은 유지됩니다.`, "warn");
    } else {
      store.removeClient(client.id);
      toast(`${client.companyName} 거래처를 삭제했습니다`, "warn");
    }
  }

  render();

  const findClient = (id) => store.get().clients.find((c) => c.id === id);
  const offClick = on(root, "click", "[data-action]", (e, t) => {
    const a = t.dataset.action;
    if (a === "tab") { state.tab = t.dataset.v; refreshList(); return; } // 탭은 syncTabs 로 제자리 갱신 — 누른 탭에 초점이 남는다
    if (a === "terms-only") {
      state.termsOnly = !state.termsOnly;
      /* 켜면 '약관 동의 전' 계정이 든 묶음을 펼친다(시안) — 접힌 채면 걸러 낸 자식이 묶음 줄 뒤에 숨는다.
         state.expanded 에 넣으므로 사용자가 다시 접을 수 있다(검색의 자동 펼침과 다르다). */
      if (state.termsOnly) {
        const clients = listedClients();
        const shared = sharedBizKeys(clients);
        clients.filter(termsPending).forEach((c) => {
          const k = normalizeBiz(c.bizNumber);
          if (shared.has(k)) state.expanded.add(k);
        });
      }
      /* 칩은 다시 그리지 않고 상태만 바꾼다 — 다시 그리면 키보드 포커스가 칩에서 떨어진다. */
      t.classList.toggle("is-on", state.termsOnly);
      t.setAttribute("aria-pressed", state.termsOnly ? "true" : "false");
      refreshTableOnly();
      return;
    }
    if (a === "new") return openClientModal(null);
    // 그룹 토글은 data-id 가 없으므로 findClient 앞에서 처리해야 한다(뒤면 조용히 무시됨).
    if (a === "grp") {
      const k = t.dataset.k;
      if (state.expanded.has(k)) state.expanded.delete(k); else state.expanded.add(k);
      /* 펼침은 줄 수를 바꿔 표를 다시 그린다 — Enter 로 누른 묶음 줄이 DOM 에서 떨어져 초점이 body 로 빠졌다(2026-10-19 실측 ·
         다음 Tab 이 표 첫 줄로). 초점을 잃었을 때만 **같은 묶음의 새 줄**로 — 새 버튼의 aria-expanded 가 바뀐 상태를 말한다.
         탭 건수·칩은 펼침과 무관해 표만 그린다. */
      refreshTableOnly();
      if (focusLost()) {
        const g = qsa(root, "[data-action='grp']").find((b) => b.dataset.k === k);
        if (g) g.focus();
      }
      return;
    }
    const c = findClient(t.dataset.id);
    if (!c) return;
    if (a === "contacts") openContactsModal({ client: c, toast, onChange: () => refreshList(),
      /* 명단을 바꾸면 표가 다시 그려져 누른 사람 아이콘이 떨어져 있다 — 같은 거래처의 새 아이콘으로 */
      onClose: () => focusRowBtn(c.id, "contacts") });
    else if (a === "edit") openClientModal(c);
    else if (a === "del") openDelete(c);
    /* 잠긴 휴지통(기록이 있는데 탈퇴하지 않은 거래처 · 약관 v0.3 T20) — 이유를 토스트로. 칸의 title·aria-describedby 가 같은 말을 한다. */
    else if (a === "del-locked") {
      const dk = deleteKindOf(c);
      if (dk.kind === "locked") toast(dk.reason, "warn");
      else { refreshList(); focusRowBtn(c.id, "del", "edit"); } // 그린 뒤 풀렸다(탈퇴 등) — 지금 갈래의 칸으로
    }
    else if (a === "approve") approve(c);
    else if (a === "reject") openReject(c);
  });
  const offSearch = on(root, "input", "[data-search]", (e, t) => {
    state.search = t.value;
    refreshTableOnly();
  });
  /* ⚠️ 묶음 줄은 펼치고 접은 뒤에도 초점을 지키므로 Enter 를 누른 채로 두면 자동 반복 keydown 마다 펼침·접힘이 뒤집혀
     반복 횟수에 따라 결과가 갈렸다(실측: 첫 + 반복 7 = 8번 → 그대로). 반복 keydown 의 Enter 를 버린다 — 한 번 누를 때 한 번
     (담당자 관리 창 · 포털 담당자 저장공간과 같은 처리). Space 는 뗄 때 한 번만 눌려 해당 없다. */
  const offKey = on(root, "keydown", "[data-action='grp']", (e) => {
    if (e.repeat && e.key === "Enter") e.preventDefault();
  });

  /* 단가 화면의 '승인하러 가기'로 돌아왔으면 그 거래처 창을 바로 연다 — 승인 배너가 거기 있다. */
  const back = takeFocusClient("clients");
  if (back && findClient(back) && !findClient(back).hiddenAt) openClientModal(findClient(back)); // 감춘 거래처는 열지 않는다(목록에 없다)

  return () => {
    offClick();
    offSearch();
    offKey();
    closeModal();
    toast.destroy();
  };
}
