/* ============================================================
   register.js — ports Register.tsx (3-step wizard + done screen)
   ============================================================ */
import { html, raw, setHTML, on, qs } from "../dom.js";
import { icon } from "../icons.js";
import { store, MSG_RECEIVE, newContactId } from "../store.js";
import { contactPhoneOk, contactPhoneNeed } from "../util/phone.js";
import { openTermsDialog, openPrivacyDialog, termsStamp } from "../util/terms-dialog.js";
import { postedLabel } from "../util/legal-doc.js"; // 요약 머리의 게시일 — 'YYYY년 M월 D일 게시'(동의 창 · 읽는 화면과 같은 꼴 · 2026-11-28 D7)
import { TERMS_VERSION, TERMS_SUMMARY } from "../data/terms.js";
import { PRIVACY_VERSION } from "../data/privacy.js";
import { attachmentOf, fileSizeLabel } from "../util/image.js";
import { siteFooter, bindSiteFooter } from "../util/site-info-ui.js";
import {
  INVOICE_DAYS, MIN_CONSENT_DAYS, ISSUE_HOUR, DEADLINE_HOUR, deadlineDayOf, consentWindowHours,
  periodOf, periodLabel, issueDate, agreeDeadline, dueDate, periodEnd, fmtKoShortY, fmtKoShortTimeY,
} from "../data/settlement-rules.js";

/* 4단계 '정산 방식'(2026-09-29 사용자 지시) — **발급일은 가입자가 고른다.** 예전엔 가입하면 1일로 박히고
   관리자만 바꿀 수 있어서, 거래처는 자기 명세서가 언제 나오고 언제까지 동의해야 하는지 모른 채 약관에
   동의했다. 약관의 자동 동의 조항이 바로 그 일정에 기대므로 발급 안내·발급일·약관 동의를 한 단계에 모은다. */
const STEPS = ["계정 설정", "담당자 정보", "사업자 정보", "정산 방식"];
const LAST = STEPS.length;
/* 발급일 두 무리 — 선택지(INVOICE_DAYS)에서 파생한다. 숫자를 손으로 적으면 규칙이 바뀔 때 갈린다. */
const EARLY = INVOICE_DAYS.filter((d) => deadlineDayOf(d) === 10);
const LATE = INVOICE_DAYS.filter((d) => deadlineDayOf(d) !== 10);
const span = (days) => `${days[0]}~${days[days.length - 1]}일`;
const hm = (h) => `${String(h).padStart(2, "0")}:00`;
/* 글자 수 'n/max' — maxlength 와 같은 단위(value.length). 한글 조합 중에는 브라우저가 잠깐 한 글자를 더 보였다가
   조합이 끝날 때 자르므로 max 를 넘겨 말하지 않는다. */
const cntText = (v, max) => `${Math.min(String(v).length, max)}/${max}`;
/* 3단계 '계정 구분' 의 최대 글자 수 — 명세 5.2 department varchar(40). */
const DEPT_MAX = 40;
/* '신규 가입 기업 경조사 상품 1회 무료 제공' 줄은 지웠다 — 가입 혜택 자체를 없앴다(T9 · V2 · 2026-11-11). 되살리지 말 것. */
const BENEFITS = [
  "실시간 주문·배송 현황 통합 관리",
  "거래명세서·계산서 자동 발급 및 월 후불 정산",
  "전담 운영팀 기업 맞춤 1:1 지원",
];

function pwStrength(p) {
  if (!p) return null;
  if (p.length < 4) return { level: 0, label: "너무 짧음", color: "var(--c-error-border)" };
  if (p.length < 8) return { level: 1, label: "약함", color: "var(--c-strength-weak)" };
  if (/[^a-zA-Z0-9]/.test(p) && /[0-9]/.test(p) && /[a-zA-Z]/.test(p))
    return { level: 3, label: "강함", color: "var(--c-strength-strong)" };
  return { level: 2, label: "보통", color: "var(--c-orange)" };
}

export function mount(root, { nav }) {
  const state = {
    step: 1, // 1 | 2 | 3 | "done"
    showPw: false,
    showPwC: false,
    errors: {},
    form: {
      userId: "", password: "", passwordConfirm: "",
      /* 2단계 '부서·직위' 는 담당자(Contact)의 직위 칸에만 간다(managerRole · 명세 3.1 · 4.2 M56). 거래처 레코드의 department 는
         3단계 '계정 구분'(같은 사업자번호의 계정을 가르는 이름 · 선택 · 최대 40자)이다 — 예전엔 2단계 직위가 department 로 새어
         '송무팀 과장' 이 계정 구분처럼 보였다(시안 A-06 · 2026-12-03). */
      managerName: "", managerRole: "", contact: "",
      bizNumber: "", companyName: "", department: "", ceoName: "", address: "", email: "",
      /* 사업자등록증 — 관리자가 승인 전에 확인할 증빙. 이미지는 축소해 보관하고
         PDF 는 파일명만 남긴다(실서비스에서는 서버 업로드 후 URL 만 저장). */
      bizLicense: null,
      /* 거래명세서 발급일 — 빈 값으로 시작한다(고르지 않으면 4단계를 넘길 수 없다). 문자열로 저장한다
         (관리자 드롭다운이 문자열을 넘기고 선택 표시가 엄격 비교다). */
      invoiceDay: "",
      /* 중요 내용 요약 확인 — 약관 동의와 따로 받는다(시안 K-03 · 2026-11-12). 체크 없이는 가입이 끝나지 않는다.
         따로 저장하지는 않는다 — 명세·계획에 정한 칸이 없다(약관 동의 기록이 같은 순간에 남는다). */
      summaryAck: false,
      /* 이용약관 동의 — 사업자등록증과 같은 게이트다. 체크 없이는 가입이 끝나지 않는다(2026-09-17 결정). */
      termsAgreed: false,
      /* 개인정보 수집·이용 동의 — 약관과 **따로** 받는다(2026-10-23 운영자 결정 D6). 체크 없이는 가입이 끝나지 않는다. */
      privacyAgreed: false,
    },
  };
  let termsDlg = null;

  // ── field factory ──────────────────────────────────────
  /* 선택 인자 셋(시안 A-06 · 2026-12-03 — 안 넘기면 예전 출력과 한 글자도 다르지 않다):
     req = 라벨 뒤 필수 별표(기존 .rf__req) · opt = 라벨 안 '선택' 꼬리표(이름이 '계정 구분 선택' 으로 읽힌다) ·
     max = maxlength + 라벨 줄 오른쪽 글자 수 'n/max'(aria-hidden · live 아님) + 도움말과 숨긴 '최대 n자' 를 aria-describedby 로 잇는다.
     max 칸은 선택 칸이라 오류 갈래가 없다(40자는 입력에서 막힌다). */
  function field({ label, name, type = "text", placeholder, hint, eye, req, opt, max }) {
    const err = state.errors[name];
    const val = state.form[name];
    const inputType = eye ? (state[eye] ? "text" : "password") : type;
    if (max) {
      return html`
        <div class="rf rf--cnt" data-field="${name}">
          <div class="rf__head">
            <label class="rf__label" for="rf-${name}">${label}${opt ? html` <span class="rf__opt">선택</span>` : ""}${req ? html`<span class="rf__req">*</span>` : ""}</label>
            <span class="rf__cnt" data-cnt="${name}" aria-hidden="true">${cntText(val, max)}</span>
          </div>
          <div class="rf__wrap">
            <input
              class="rf__input"
              id="rf-${name}"
              name="${name}"
              type="${type}"
              placeholder="${placeholder}"
              value="${val}"
              maxlength="${max}"
              aria-describedby="rf-${name}-hint rf-${name}-max"
            />
          </div>
          <p class="rf__hint" id="rf-${name}-hint">${hint}</p>
          <span class="sr-only" id="rf-${name}-max">최대 ${max}자</span>
        </div>
      `;
    }
    return html`
      <div class="rf" data-field="${name}">
        <label class="rf__label" for="rf-${name}">${label}${req ? html`<span class="rf__req">*</span>` : ""}</label>
        <div class="rf__wrap">
          <input
            class="rf__input ${err ? "is-error" : ""} ${eye ? "has-suffix" : ""}"
            id="rf-${name}"
            name="${name}"
            type="${inputType}"
            placeholder="${placeholder}"
            value="${val}"
          />
          ${eye
            ? html`<button
                type="button"
                class="rf__eye"
                data-action="toggle-pw"
                data-eye="${eye}"
                aria-label="비밀번호 표시"
                aria-pressed="${String(state[eye])}"
              >
                ${icon(state[eye] ? "eye-off" : "eye", { size: 16 })}
              </button>`
            : ""}
        </div>
        ${err
          ? html`<p class="rf__msg rf__msg--error">
              ${icon("alert-circle", { size: 11 })} ${err}
            </p>`
          : hint
          ? html`<p class="rf__hint">${hint}</p>`
          : ""}
      </div>
    `;
  }

  // ── per-step body ──────────────────────────────────────
  function strengthBlock() {
    const s = pwStrength(state.form.password);
    if (!s) return "";
    const bars = [0, 1, 2, 3]
      .map(
        (i) =>
          `<div class="rf-strength__bar" style="background:${
            i <= s.level ? s.color : "var(--c-fill-3)"
          }"></div>`
      )
      .join("");
    return html`<div class="rf-strength__bars">${raw(bars)}</div>
      <p class="rf-strength__label" style="color:${s.color}">
        비밀번호 강도: ${s.label}
      </p>`;
  }

  function matchBlock() {
    const { password, passwordConfirm } = state.form;
    if (passwordConfirm && !state.errors.passwordConfirm && password === passwordConfirm) {
      return html`<p class="rf-match">
        ${icon("check", { size: 11 })} 비밀번호가 일치합니다
      </p>`;
    }
    return "";
  }

  function stepBody() {
    if (state.step === LAST) return invoiceStep();
    if (state.step === 1) {
      return html`
        ${field({ label: "접속 아이디", name: "userId", placeholder: "4자 이상의 아이디를 입력해 주세요", hint: "영문 소문자와 숫자 조합을 권장합니다" })}
        ${field({ label: "접속 비밀번호", name: "password", placeholder: "8자 이상 입력해 주세요", eye: "showPw" })}
        <div class="rf-strength" data-slot="strength">${strengthBlock()}</div>
        ${field({ label: "비밀번호 확인", name: "passwordConfirm", placeholder: "비밀번호를 한 번 더 입력해 주세요", eye: "showPwC" })}
        <div data-slot="match">${matchBlock()}</div>
      `;
    }
    if (state.step === 2) {
      return html`
        ${field({ label: "경조사 담당자명", name: "managerName", placeholder: "담당자 성명을 입력해 주세요" })}
        ${field({ label: "부서·직위", name: "managerRole", placeholder: "예) 총무팀 / 인사부 대리 / 영업본부 팀장" })}
        ${field({ label: "담당자 연락처", name: "contact", placeholder: "010-0000-0000" })}
        <div class="rf-note">
          ${icon("info", { size: 13 })}
          <p>담당자 정보는 주문 접수, 서비스 운영, 가입 승인 안내 등 중요 연락에 활용됩니다.</p>
        </div>
      `;
    }
    /* step 3 — 칸 차례는 시안 A-06(2026-12-03): 사업자번호 | 회사명 → 계정 구분(전폭 · 선택) → 대표자명 | 계산서 수신 이메일 →
       사업장 소재지 → 사업자등록증. 필수 다섯 칸에 별표. 다른 칸의 자리표시 · 첨부 칸 모양은 지금 틀 그대로(시안이 다시 그린 셸).
       ⚠️ 사업자번호가 다른 계정과 겹쳐도 반응하지 않는다(오류 · 필수 전환 · 안내 없음 — 2차 결정 N17 ⓖ · 로그인 전 화면이
       기존 고객 여부를 드러내지 않게). 이 화면에서 sharedBizKeys 를 부르지 말 것 — 계정 구분이 비면 직원이 승인할 때 채운다. */
    return html`
      <div class="rf-grid2">
        ${field({ label: "사업자번호", name: "bizNumber", placeholder: "000-00-00000", req: true })}
        ${field({ label: "회사명", name: "companyName", placeholder: "법인명을 입력해 주세요", req: true })}
      </div>
      ${field({ label: "계정 구분", name: "department", placeholder: "예) 총무팀 · 정민수 변호사", opt: true, max: DEPT_MAX,
        hint: "같은 회사에서 부서별로 별도 가입할 때 구분하는 이름입니다. 해당이 없으면 입력하지 않아도 됩니다." })}
      <div class="rf-grid2 rf-grid2--stack">
        ${field({ label: "대표자명", name: "ceoName", placeholder: "대표자 성명을 입력해 주세요", req: true })}
        ${field({ label: "계산서 수신 이메일", name: "email", type: "email", placeholder: "계산서를 수신할 이메일 주소", req: true })}
      </div>
      ${field({ label: "사업장 소재지", name: "address", placeholder: "사업자등록증 상의 주소를 입력해 주세요", req: true })}
      <div class="rf" data-field="bizLicense">
        <label class="rf__label">사업자등록증<span class="rf__req">*</span></label>
        <input type="file" accept="image/*,application/pdf" data-license-input hidden />
        <button type="button" class="rf-file" data-action="pick-license">
          ${state.form.bizLicense
            ? html`<span class="rf-file__name">${state.form.bizLicense.name} · ${fileSizeLabel(state.form.bizLicense.size)}</span><span class="rf-file__re">다시 선택</span>`
            : html`<span class="rf-file__name rf-file__name--empty">파일을 선택해 주세요 (이미지 또는 PDF)</span><span class="rf-file__re">파일 선택</span>`}
        </button>
        <!-- 끝 문장 — 등록증에 대표자 주민등록번호가 찍혀 있을 수 있다(P6 · 2026-11-11). -->
        <p class="rf__hint">가입 승인 심사에 사용됩니다. 사업자번호·대표자명이 등록증과 일치해야 합니다. 주민등록번호가 표시되어 있으면 가린 후 첨부해 주세요.</p>
      </div>
      <!-- 예전 '계약서 전자서명 · 서명하기' 버튼은 지웠다 — 눌러도 아무 일 없는 버튼이었고 따로 맺는 계약서가 없다(T2 · V20 · 2026-11-11). -->
    `;
  }

  /* 4단계 — 발급일 + 발급 안내 + 약관 중요 내용 요약(펼쳐 둔다) + 확인 셋(요약 확인 · 약관 · 개인정보 — 시안 K-03 2026-11-12 · 개인정보는 2026-10-23 결정 D6).
     발급일을 바꾸면 안내만 부분 갱신한다(셀렉트 포커스 유지). */
  function invoiceStep() {
    const v = state.form.invoiceDay;
    const err = state.errors.invoiceDay;
    const opt = (d) => html`<option value="${d}" ${v === d ? "selected" : ""}>매월 ${d}일</option>`;
    return html`
      <div class="rf" data-field="invoiceDay">
        <label class="rf__label" for="rf-invoiceDay">거래명세서 발급일<span class="rf__req">*</span></label>
        ${/* 화살표는 브라우저 기본 대신 칸 안쪽 오른쪽 14px(비밀번호 눈 아이콘과 같은 자리)에 그린다 — 기본 화살표가 오른쪽
             테두리에 붙어 보였다(2026-11-28 사용자 지적) · 눌러도 select 가 받게 pointer-events 없음 */ ""}
        <div class="rf__wrap">
          <select class="rf__input rf__select ${err ? "is-error" : ""}" id="rf-invoiceDay" name="invoiceDay">
            <option value="" ${v ? "" : "selected"} disabled>발급일을 선택해 주세요</option>
            <optgroup label="${`매월 ${span(EARLY)} (계산서 작성일자: 이용 월의 말일)`}">${EARLY.map(opt)}</optgroup>
            <optgroup label="${`매월 ${span(LATE)} (계산서 작성일자: 동의일)`}">${LATE.map(opt)}</optgroup>
          </select>
          <span class="rf__chev" aria-hidden="true">${icon("chevron-down", { size: 16 })}</span>
        </div>
        ${err
          ? html`<p class="rf__msg rf__msg--error">${icon("alert-circle", { size: 11 })} ${err}</p>`
          : html`<p class="rf__hint">가입 후에도 정산회계 조회 › 회사정보 수정에서 변경할 수 있습니다. 변경하면 익월 발급분부터 적용됩니다.</p>`}
      </div>
      <div class="rf-inv" data-slot="inv-guide">${invGuide()}</div>
      <!-- 이용약관 중요 내용 요약 — 페이지 안에 펼쳐 둔다(시안 K-03 '가입 4단계 · 요약 확인을 받는 자리' · 발급 안내 상자와 같은 모양).
           글은 동의 창의 요약과 같은 data/terms.js TERMS_SUMMARY(약관 본문이 아님을 함께 밝힌다). -->
      <div class="rf-inv rf-sum" role="region" aria-label="이용약관 중요 내용 요약">
        <div class="rf-sum__hd"><b>이용약관 중요 내용 요약</b><span>${postedLabel(TERMS_VERSION)}</span></div>
        <p class="rf-sum__note" role="note"><b>이 요약은 약관 본문이 아닙니다.</b> 정확한 내용은 괄호 안에 표시한 조항의 본문을 확인하시기 바랍니다.</p>
        <ol class="rf-sum__list">${TERMS_SUMMARY.map((x) => html`
          <li><b class="rf-sum__n">${x.n}</b><span><b>${x.title}</b> (${x.ref}) ${x.text}</span></li>`)}</ol>
      </div>
      <!-- 요약 확인 · 이용약관 · 개인정보 — 체크 셋(시안). 공용 .dlg-check(role=checkbox)를 그대로 쓴다. 재렌더 없이 클래스·aria 만 토글. -->
      <div class="rf rf--agree rf--agree-sum" data-field="summaryAck">
        <button type="button" class="dlg-check ${state.form.summaryAck ? "is-on" : ""}" role="checkbox" data-action="summary-ack" aria-checked="${state.form.summaryAck ? "true" : "false"}">
          <span class="dlg-check__box" aria-hidden="true"></span>
          <span>중요 내용 요약을 읽고 확인했습니다</span>
        </button>
        ${state.errors.summaryAck ? html`<div class="rf--agree__row"><p class="rf__msg rf__msg--error">${icon("alert-circle", { size: 11 })} ${state.errors.summaryAck}</p></div>` : ""}
      </div>
      <!-- 이용약관 동의 — 전문(data/terms.js)은 '약관 보기' 읽기 창(요약 · 전문 탭)에서 본다. 체크해야 가입이 끝난다(2026-09-17 결정). -->
      <div class="rf rf--agree" data-field="termsAgreed">
        <button type="button" class="dlg-check ${state.form.termsAgreed ? "is-on" : ""}" role="checkbox" data-action="terms-ack" aria-checked="${state.form.termsAgreed ? "true" : "false"}">
          <span class="dlg-check__box" aria-hidden="true"></span>
          <span>위 발급 방식과 이용약관을 확인했으며 이에 동의합니다</span>
        </button>
        <div class="rf--agree__row">
          <button type="button" class="rf__link" data-action="terms-view">약관 보기</button>
          ${state.errors.termsAgreed ? html`<p class="rf__msg rf__msg--error">${icon("alert-circle", { size: 11 })} ${state.errors.termsAgreed}</p>` : ""}
        </div>
      </div>
      <!-- 개인정보 수집·이용 동의 — 약관과 따로 받는다(2026-10-23 운영자 결정 D6 · 법무 부탁 2). 약관 줄과 **같은 부품**이다
           (.rf--agree + .dlg-check + 보기 링크 + 오류 줄 — 새 모양 없음). 본문은 data/privacy.js. -->
      <div class="rf rf--agree" data-field="privacyAgreed">
        <button type="button" class="dlg-check ${state.form.privacyAgreed ? "is-on" : ""}" role="checkbox" data-action="privacy-ack" aria-checked="${state.form.privacyAgreed ? "true" : "false"}">
          <span class="dlg-check__box" aria-hidden="true"></span>
          <span>개인정보 수집·이용에 동의합니다</span>
        </button>
        <div class="rf--agree__row">
          <button type="button" class="rf__link" data-action="privacy-view">동의서 보기</button>
          ${state.errors.privacyAgreed ? html`<p class="rf__msg rf__msg--error">${icon("alert-circle", { size: 11 })} ${state.errors.privacyAgreed}</p>` : ""}
        </div>
      </div>
    `;
  }

  /* 발급 안내 — 날짜는 전부 settlement-rules.js 가 계산한다(관리자 정산·포털 명세서와 같은 규칙).
     발급일을 고르기 전에는 두 무리의 차이를, 고른 뒤에는 **이번 달 이용분**의 실제 일정을 보여 준다. */
  function invGuide() {
    const day = state.form.invoiceDay;
    if (!day) {
      return html`
        <p class="rf-inv__lead">발급일에 따라 동의 마감과 계산서 작성일자가 상이합니다</p>
        <table class="rf-inv__tbl">
          <thead><tr><th scope="col"></th><th scope="col">${span(EARLY)}</th><th scope="col">${span(LATE)}</th></tr></thead>
          <tbody>
            <tr><th scope="row">동의 마감</th><td>발급 월 10일 ${hm(DEADLINE_HOUR)}</td><td>발급 월 28일 ${hm(DEADLINE_HOUR)}</td></tr>
            <tr><th scope="row">계산서 작성일자</th><td>이용 월의 말일</td><td>동의일</td></tr>
          </tbody>
        </table>`;
    }
    /* 이번 달 이용분의 발급·마감·정산기한은 다음 달이라 12월에 가입하면 다음 해다 — 해가 다르면 연도를 붙인다
       (fmtKoShortY·fmtKoShortTimeY · 같은 해면 예전과 한 글자도 같다). 없으면 '1월 1일 10:00' 이 올해 1월로 읽힌다. */
    const now = new Date();
    const period = periodOf(now);
    const issue = issueDate(period, day);
    const deadline = agreeDeadline(period, day);
    const remind = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate() - 1, ISSUE_HOUR);
    const early = deadlineDayOf(day) === 10;
    const hours = consentWindowHours(day);
    const who = state.form.managerName.trim() ? `${state.form.managerName.trim()}님` : "정산·회계 담당자";
    return html`
      <p class="rf-inv__lead"><b>${periodLabel(period)} 이용분</b>은 이렇게 정산됩니다</p>
      <ol class="rf-inv__steps">
        <li><b>${fmtKoShortTimeY(issue, now)}</b><span>거래명세서 발급 · ${who}에게 알림톡</span></li>
        <li><b>${fmtKoShortTimeY(remind, now)}</b><span>미동의 시 한 번 더 알림</span></li>
        <li><b>${fmtKoShortTimeY(deadline, now)}</b><span>동의 마감: 이때까지 동의가 없으면 <em>자동으로 동의</em>한 것으로 간주합니다</span></li>
        <li><b>동의 즉시</b><span>계산서 발급 · 작성일자 ${early
          ? `${fmtKoShortY(periodEnd(period), now)}(이용 월의 말일)`
          : `동의일(자동 동의 시 ${fmtKoShortY(deadline, now)})`}</span></li>
        <li><b>${fmtKoShortY(dueDate(period), now)}</b><span>정산기한: 이날까지 입금</span></li>
      </ol>
      <ul class="rf-inv__notes">
        <li>동의할 수 있는 시간은 ${Math.floor(hours / 24)}일 ${hours % 24}시간입니다(어느 발급일이든 최소 ${MIN_CONSENT_DAYS}일).</li>
        <li>품목(생화·화환)이 모두 면세라 세금계산서가 아니라 <b>계산서</b>가 발급됩니다.</li>
        <li>알림톡 발송에 실패하면 동일한 내용을 문자로 발송합니다.</li>
      </ul>`;
  }

  const cardHead = {
    1: ["계정 정보 설정", "서비스 접속에 사용할 아이디와 비밀번호를 설정해 주세요"],
    2: ["경조사 담당자 정보", "서비스를 관리할 담당자 정보를 입력해 주세요"],
    3: ["사업자 정보", "거래명세서 및 계약 처리에 필요한 사업자 정보를 입력해 주세요"],
    4: ["정산 방식", "거래명세서 수령일을 선택하고, 계산서 발급 방식을 확인해 주세요"],
  };

  function stepIndicator() {
    const cur = typeof state.step === "number" ? state.step : LAST + 1;
    return STEPS.map((label, i) => {
      const num = i + 1;
      const done = cur > num;
      const active = cur === num;
      const dotCls = done ? "is-done" : active ? "is-current" : "is-todo";
      const lblCls = active ? "is-current" : done ? "is-done" : "is-todo";
      const dot = done ? icon("check", { size: 11 }) : num;
      const line =
        i < STEPS.length - 1
          ? html`<div class="rstep__line ${done ? "is-done" : ""}"></div>`
          : "";
      return html`
        <div class="rstep">
          <div class="rstep__col">
            <div class="rstep__dot ${dotCls}">${dot}</div>
            <span class="rstep__label ${lblCls}">${label}</span>
          </div>
          ${line}
        </div>
      `;
    });
  }

  function doneScreen() {
    const f = state.form;
    const rows = [
      ["아이디", f.userId],
      ["담당자", f.managerName],
      ["연락처", f.contact],
      ["회사명", f.companyName],
      ["발급일", f.invoiceDay ? `매월 ${f.invoiceDay}일` : ""],
    ];
    return html`
      <div class="rdone">
        <div class="rdone__icon">${icon("check", { size: 28 })}</div>
        <h2 class="rdone__title">가입이 완료되었습니다</h2>
        <p class="rdone__sub">
          ${/* 조사는 사람이 적은 회사명이 아니라 앞의 정해진 낱말('회사명')에 붙인다 — 예전 '<b>검토회사</b>으로' 처럼 받침에 따라 틀렸다(2026-11-11) */ ""}
          ${f.companyName ? html`회사명(<strong>${f.companyName}</strong>)으로 ` : ""}제휴기업
          회원 등록이 완료되었습니다.<br />담당자 검토 후 승인 안내를 드리며, 승인 후에 로그인할 수 있습니다.
        </p>
        <div class="rdone__card">
          <div class="rdone__card-head"><h4>가입 정보</h4></div>
          ${rows.map(
            ([label, value]) => html`
              <div class="rdone__row">
                <span class="rdone__row-l">${label}</span>
                <span class="rdone__row-v">${value || "—"}</span>
              </div>
            `
          )}
        </div>
        <!-- 예전 첫 문장 '승인 완료 후 경조사 상품을 1회 무료로 …' 은 지웠다 — 가입 혜택을 없앴다(T9 · V2 · 2026-11-11).
             남은 문장은 승인·반려 어느 쪽이든 알림톡이 가므로('가입 승인 안내' · '가입 반려 안내') '심사 결과' 로 잇는다. -->
        <div class="rdone__note">
          ${icon("info", { size: 14 })}
          <p>가입 심사 결과는 담당자 연락처(${f.contact})로 안내해 드립니다.</p>
        </div>
        <button type="button" class="rdone__btn" data-action="to-login">
          로그인 페이지로 이동
        </button>
      </div>
    `;
  }

  function renderWizard() {
    const wizard = qs(root, "[data-slot='wizard']");
    if (state.step === "done") {
      setHTML(wizard, doneScreen());
      return;
    }
    const [h3, desc] = cardHead[state.step];
    setHTML(
      wizard,
      html`
        <div class="auth__title">
          <h1>제휴기업 회원가입</h1>
          ${/* 3단계만 선택 칸(계정 구분)이 있어 '모든 항목' 과 모순된다 — 그 단계에서만 시안 A-06 글로(1 · 2 · 4단계는 모든 칸이 필수라 그대로) */ ""}
          <p>${state.step === 3 ? "별표(*) 항목은 꼭 입력해 주세요. ‘선택’ 항목은 입력하지 않아도 됩니다." : "모든 항목을 정확하게 입력해 주세요"}</p>
        </div>
        <div class="rstep-bar">${stepIndicator()}</div>
        <form class="login-card" data-form="step" novalidate>
          <div class="login-card__head">
            <h3>${h3}</h3>
            <p>${desc}</p>
          </div>
          <div class="login-card__body">${stepBody()}</div>
        </form>
        <div class="rbtns">
          ${state.step > 1
            ? html`<button type="button" class="rbtn rbtn--prev" data-action="prev">이전</button>`
            : ""}
          <button type="button" class="rbtn rbtn--next" data-action="next">
            ${state.step === LAST ? "가입 완료하기" : "다음 단계"}
          </button>
        </div>
        <p class="rstep-count">${state.step} / ${LAST} 단계</p>
      `
    );
  }

  // ── validation (ports check / next) ────────────────────
  function check(rules) {
    const next = {};
    for (const [k, msg] of Object.entries(rules)) {
      if (!state.form[k].trim()) next[k] = msg;
    }
    if (!next.password && state.step === 1 && state.form.password && state.form.password.length < 8)
      next.password = "8자 이상 입력해 주세요";
    if (!next.passwordConfirm && state.step === 1 && state.form.passwordConfirm && state.form.password !== state.form.passwordConfirm)
      next.passwordConfirm = "비밀번호가 일치하지 않습니다";
    if (!next.email && state.step === 3 && state.form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(state.form.email))
      next.email = "올바른 이메일 형식으로 입력해 주세요";
    /* 2단계 담당자가 이 거래처의 첫 정산·회계 담당이 된다 — 연락처가 맞지 않으면 명세서·마감 알림(T3·T4)이 갈 곳이 없다
       (2026-10-19 사용자 결정 '정산 담당 연락처는 비울 수 없음'). 판정은 담당자 연락처 기준(util/phone.js contactPhoneOk — 숫자
       10~12자리 · 010 번호는 정확히 11자리 · 숫자·하이픈·공백 밖의 글자 거부 · 결정 ⓔ)으로 관리자 신규 등록의 정산 담당 칸·담당자
       등록 창과 같다. 예전엔 비어 있지 않기만 하면 'abc' 도, 그다음엔 숫자 10자리 이상이면 13자리(0101234567890)도 넘어갔다. */
    if (!next.contact && state.step === 2 && !contactPhoneOk(state.form.contact))
      next.contact = `올바른 연락처를 입력해 주세요(${contactPhoneNeed(state.form.contact)})`;
    /* 접속 아이디는 유일해야 한다 — 로그인이 아이디 하나로 거래처를 가린다(2026-09-25 · 명세 5.2 UNIQUE).
       예전엔 검사가 없어 이관 계정과 같은 아이디로 가입하면 그 계정은 영영 로그인할 수 없었다. */
    if (!next.userId && state.step === 1 && store.accountIdTaken(state.form.userId))
      next.userId = "이미 사용 중인 아이디입니다";
    state.errors = next;
    return Object.keys(next).length === 0;
  }

  function goNext() {
    if (state.step === 1 && check({ userId: "아이디를 입력해 주세요", password: "비밀번호를 입력해 주세요", passwordConfirm: "비밀번호를 확인해 주세요" })) state.step = 2;
    else if (state.step === 2 && check({ managerName: "담당자명을 입력해 주세요", managerRole: "부서·직위를 입력해 주세요", contact: "연락처를 입력해 주세요" })) state.step = 3;
    else if (state.step === 3) {
      const ok = check({ bizNumber: "사업자번호를 입력해 주세요", companyName: "회사명을 입력해 주세요", ceoName: "대표자명을 입력해 주세요", address: "소재지를 입력해 주세요", email: "이메일을 입력해 주세요" });
      /* 사업자등록증은 승인 심사의 근거다 — 없으면 관리자가 무엇을 보고 승인할지가 없다. */
      if (!state.form.bizLicense) { state.errors.bizLicense = "사업자등록증을 첨부해 주세요"; renderWizard(); return; }
      if (ok) state.step = 4;
    } else if (state.step === LAST) {
      const next = {};
      if (!INVOICE_DAYS.includes(state.form.invoiceDay)) next.invoiceDay = "발급일을 선택해 주세요";
      if (!state.form.summaryAck) next.summaryAck = "중요 내용 요약을 읽고 확인해 주세요";
      if (!state.form.termsAgreed) next.termsAgreed = "이용약관에 동의해 주세요";
      if (!state.form.privacyAgreed) next.privacyAgreed = "개인정보 수집·이용에 동의해 주세요";
      state.errors = next;
      if (!Object.keys(next).length) {
        registerClient(); // 신규 가입 → 거래처 '승인대기'로 등록 (어드민 승인 대상)
        state.step = "done";
      }
    }
    renderWizard();
  }

  function registerClient() {
    const f = state.form;
    const clients = store.get().clients;
    const max = clients.reduce((m, c) => Math.max(m, parseInt(String(c.id).replace(/\D/g, ""), 10) || 0), 0);
    const id = "C" + String(max + 1).padStart(3, "0");
    const d = new Date();
    const joinDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    /* 약관 동의 시각 — 처음 동의한 시각은 따로 둔다(자동 동의 판정용 · store.agreementOf). */
    const stamp = termsStamp();
    store.addClient({
      id, accountId: f.userId.trim(), password: f.password, // 로그인이 아이디를 trim 해 비교한다
      companyName: f.companyName, bizNumber: f.bizNumber, ceoName: f.ceoName,
      /* 담당자 저장공간 줄(아래 setContactsOf)과 같은 모양으로 앞뒤 공백을 덜어 남긴다 — 예전엔 레코드에만 ' 검토자 '·'010-0000-0199 ' 가
         그대로 남아(실측) 정산 명세서·주문 화면의 거래처 대표 연락처(managerName·contact)가 담당자 줄과 글자가 달랐다. */
      /* department = 3단계 '계정 구분'(빈 값이면 "") — 2단계 직위는 아래 담당자 줄의 role 에만 간다(M56 · 시안 A-06). */
      managerName: f.managerName.trim(), department: f.department.trim(), contact: f.contact.trim(),
      email: f.email, address: f.address, status: "승인대기", joinDate, invoiceDay: f.invoiceDay, clientNote: "",
      bizLicense: f.bizLicense,
      termsAgreedAt: stamp, termsFirstAgreedAt: stamp, termsVersion: TERMS_VERSION,
      /* 개인정보 수집·이용 동의 — 약관과 같은 시각 형식 · 따로 버전을 매긴다(2026-10-23 운영자 결정 D6 — 첫 로그인 게이트가 비교한다). */
      privacyAgreedAt: stamp, privacyVersion: PRIVACY_VERSION,
      /* 셀프 가입은 영업 경로가 'SNS·홈페이지'로 고정된다 — 관리자가 등록하면 비어 있다. */
      salesRoute: "셀프 가입", salesMemo: "", salesDate: joinDate,
    });
    /* 최초 정산·회계 담당자 = 회원가입 시 작성한 담당자.
       ⚠️ 담당자는 거래처별이다 — 로그인 거래처가 아니라 **방금 만든 거래처(id)** 버킷에 넣는다.
       버킷의 첫 담당자라 setContactsOf 의 불변식이 자동으로 정산담당으로 지정한다. */
    store.setContactsOf(id, [{
      id: newContactId(), name: f.managerName.trim(), role: f.managerRole.trim(), phone: f.contact.trim(),
      message: MSG_RECEIVE, isBilling: true,
    }]);
  }

  function goPrev() {
    if (state.step === 2) state.step = 1;
    else if (state.step === 3) state.step = 2;
    else if (state.step === LAST) state.step = 3;
    renderWizard();
  }

  // ── static shell (brand panel + topbar) ────────────────
  setHTML(
    root,
    html`
      <div class="auth register">
        <aside class="auth__brand">
          <div class="auth__brand-logo">
            <img src="./assets/logo.png" alt="올해의경조사" />
          </div>
          <div class="auth__brand-body">
            <p class="auth__eyebrow">Enterprise Service</p>
            <h2 class="auth__headline">기업 경조사 관리,<br />더 스마트하게</h2>
            <p class="auth__subcopy">
              임직원 경조사 서비스를 하나의 플랫폼으로<br />통합 관리하세요.
            </p>
            <ul class="auth__benefits">
              ${BENEFITS.map(
                (t) => html`<li><span class="auth__benefit-dot"></span><span>${t}</span></li>`
              )}
            </ul>
          </div>
          <div class="auth__brand-foot">
            <p class="auth__brand-foot-q">계정이 이미 있는 경우</p>
            <button type="button" class="auth__brand-foot-link" data-action="to-login">
              로그인하기 ${icon("arrow-right", { size: 11 })}
            </button>
          </div>
        </aside>

        <div class="auth__panel">
          <div class="auth__panel-inner">
            <div class="auth__topbar register__topbar">
              <img class="auth__topbar-logo" src="./assets/logo.png" alt="올해의경조사" />
              <button type="button" class="auth__topbar-link" data-action="to-login">
                ${icon("chevron-left", { size: 13 })} 로그인으로 돌아가기
              </button>
            </div>
            <div class="auth__form-wrap register__wrap">
              <div class="register__col" data-slot="wizard"></div>
            </div>

            <!-- 사이트 정보 칸 — 로그인 화면과 같은 칸(시안 'K-01' 이 권함 · 명세 6.10 '로그인 · 가입' · 2026-11-12 사용자 결정 '붙인다') -->
            ${siteFooter()}
          </div>
        </div>
      </div>
    `
  );

  renderWizard();

  // ── events (delegated on stable root) ──────────────────
  const offInput = on(root, "input", "input", (e, input) => {
    const name = input.name;
    if (!(name in state.form)) return;
    state.form[name] = input.value;

    // clear this field's error visually (matches set()'s clear-on-change)
    if (state.errors[name]) {
      delete state.errors[name];
      const wrap = input.closest(".rf");
      if (wrap) {
        input.classList.remove("is-error");
        const msg = qs(wrap, ".rf__msg--error");
        if (msg) msg.remove();
      }
    }

    /* 3단계 계정 구분 — 글자 수만 고친다(단계를 다시 그리지 않는다 · 커서 · 한글 조합 보호) */
    if (name === "department" && state.step === 3) {
      const cnt = qs(root, "[data-cnt='department']");
      if (cnt) cnt.textContent = cntText(input.value, DEPT_MAX);
    }

    // live strength + match updates (step 1)
    if (state.step === 1) {
      if (name === "password") {
        const slot = qs(root, "[data-slot='strength']");
        if (slot) setHTML(slot, strengthBlock());
      }
      if (name === "password" || name === "passwordConfirm") {
        const slot = qs(root, "[data-slot='match']");
        if (slot) setHTML(slot, matchBlock());
      }
    }
  });

  /* 4단계 확인 셋 — 누른 채 둔 Enter 의 자동 반복은 버린다(반복마다 켜졌다 꺼졌다 했다 — 검증 2 · 떼었다 누르면 그대로 · Space 는 해당 없음) */
  const offAckKey = on(root, "keydown", ".rf--agree .dlg-check", (e) => { if (e.repeat && e.key === "Enter") e.preventDefault(); });
  const offClick = on(root, "click", "[data-action]", (e, t) => {
    const action = t.dataset.action;
    if (action === "to-login") nav("#/login");
    else if (action === "next") goNext();
    else if (action === "prev") goPrev();
    else if (action === "summary-ack" || action === "terms-ack" || action === "privacy-ack") {
      /* 세 확인 줄은 같은 부품이다 — 다시 그리지 않고 클래스·aria 만 토글하고(초점은 그 자리), 켜면 그 줄의 오류만 걷는다. */
      const key = action === "summary-ack" ? "summaryAck" : action === "terms-ack" ? "termsAgreed" : "privacyAgreed";
      state.form[key] = !state.form[key];
      t.classList.toggle("is-on", state.form[key]);
      t.setAttribute("aria-checked", String(state.form[key]));
      if (state.form[key] && state.errors[key]) {
        delete state.errors[key];
        const er = qs(root, `[data-field='${key}'] .rf__msg`);
        if (er) (key === "summaryAck" ? er.closest(".rf--agree__row") : er).remove();
      }
    } else if (action === "terms-view") {
      termsDlg = openTermsDialog({ onClose: () => { termsDlg = null; } });
    } else if (action === "privacy-view") {
      termsDlg = openPrivacyDialog({ onClose: () => { termsDlg = null; } });
    } else if (action === "pick-license") {
      const inp = qs(root, "[data-license-input]");
      if (inp) inp.click();
    } else if (action === "toggle-pw") {
      const key = t.dataset.eye; // showPw | showPwC
      state[key] = !state[key];
      const input = qs(t.closest(".rf"), "input");
      input.type = state[key] ? "text" : "password";
      t.setAttribute("aria-pressed", String(state[key]));
      setHTML(t, icon(state[key] ? "eye-off" : "eye", { size: 16 }));
    }
  });

  /* 발급일 — 안내만 부분 갱신한다. 단계를 다시 그리면 셀렉트가 갈려 나가 키보드로 훑던 포커스가 날아간다. */
  const offDay = on(root, "change", "select[name='invoiceDay']", (e, t) => {
    state.form.invoiceDay = t.value;
    if (state.errors.invoiceDay) {
      delete state.errors.invoiceDay;
      t.classList.remove("is-error");
      const msg = qs(t.closest(".rf"), ".rf__msg--error");
      if (msg) msg.remove();
    }
    const slot = qs(root, "[data-slot='inv-guide']");
    if (slot) setHTML(slot, invGuide());
  });

  /* 첨부 선택 — 이미지는 축소해 보관한다(localStorage 용량). 실패해도 이름·용량은 남는다. */
  const offFile = on(root, "change", "[data-license-input]", async (e, t) => {
    const file = t.files && t.files[0];
    t.value = ""; // 같은 파일 재선택이 먹히도록
    if (!file) return;
    state.form.bizLicense = await attachmentOf(file);
    delete state.errors.bizLicense;
    renderWizard();
  });

  const offSite = bindSiteFooter(root);

  return () => {
    if (termsDlg) termsDlg.close();
    offSite();
    offInput();
    offClick();
    offAckKey();
    offFile();
    offDay();
  };
}
