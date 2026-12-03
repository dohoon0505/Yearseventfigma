# 올해의경조사 (Years of Event)

경조화환 주문·정산·관리 시스템. **프레임워크 없는 순수 HTML/CSS/바닐라 JS** 정적 사이트입니다.

빌드 도구·npm 의존성이 없습니다. 네이티브 ES 모듈 + 손수 작성 CSS + 인라인 SVG 아이콘으로 동작합니다.

화면은 세 갈래입니다.

| 갈래 | 대상 | 진입 |
|---|---|---|
| **거래처 포털** | 제휴기업 담당자 | `#/app/*` |
| **관리자 콘솔** | 내부 운영자 | `#/admin/*` |
| **공개 페이지** | 로그인 없이 링크로 | `delivery/` · `invoice/` |

## 로컬 실행

ES 모듈은 `file://`에서 동작하지 않으므로 정적 서버가 필요합니다.

```bash
node serve.mjs            # http://localhost:8000 (의존성 없는 내장 서버)
```

`npx serve .` 나 `python -m http.server 8000` 도 됩니다.
브라우저에서 루트로 접속하면 `#/login`으로 이동합니다.

**데모 계정** — 관리자 `admin` / `0324`.
거래처는 **가상 데모 데이터**이고 비밀번호는 전부 `demo1234` 입니다(거래처는 구 시스템에서 이관하지 않습니다 —
모든 회원이 새로 가입): `hanbit`(한빛과학) · `homebox`(홈박스 — 거래 조건 데모) · `hangyeol-jms`/`hangyeol-yja`
(법무법인 한결 — 같은 사업자번호 부서 분리 데모) · `onnuri`(온누리헬스 — 발급일 15일) 외 15곳. 전체 목록은 `HANDOFF.md`.

## 구조

```
index.html              # 진입점 (CSS 링크 + #app + js/main.js)
css/
  tokens.css            # 디자인 토큰 (:root CSS 변수) — hex 는 여기에만
  base.css              # 리셋·타이포·포커스링·아이콘
  components.css        # 공용 컴포넌트 (btn/card/input/modal/table-grid/주문·거래처 모달…)
  shell.css             # 헤더 + 사이드바
  pages/*.css           # 페이지별 스타일 (13개 — legal.css 는 약관·처리방침 읽는 화면)
js/
  main.js               # store.hydrate() → buildSprite() → router.start()
  router.js             # 해시 라우터 · 화면 전환마다 closeAllModals()
  store.js              # 전역 상태 + localStorage 영속 (키 `yeop.store.v5`)
  session.js            # 로그인 세션
  shell.js              # 앱 셸(헤더/사이드바) 렌더 · 네비 정의
  dom.js                # html`` 템플릿(XSS 이스케이프) · setHTML · on() 이벤트 위임
  icons.js              # lucide 아이콘 SVG 스프라이트
  toast.js              # makeToast
  ui.js                 # pageTitle · pageHead · tableGrid · onRowOpen · rowToneLegend
                        #  · openModal/closeAllModals · openLightbox
                        #  · makeDropdown · makeDatepicker · makeDateTimePicker
  invoice-doc.js        # 거래명세서 인쇄창 (별도 window — tokens.css 미로드라 hex 예외)
  report-doc.js         # 리포트 인쇄창 (같은 이유로 hex 예외)
  public-delivery.js    # delivery/ 전용 — ES 모듈 (토큰 주소 `?t=` → data/delivery-links.js loadDelivery → 배송완료 리포트 · 공용 openLightbox)
  public-invoice.js     # invoice/ 전용 — ES 모듈 (dom·icons·invoice-doc·invoice-links 재사용)
  pages/*.js            # 페이지 모듈 (mount(root, { nav }) → cleanup)
  data/*.js             # 목데이터·파생 규칙 (거래처·주문·지역규칙·이력·리본문구…)
  data/invoice-mock.js  # 거래명세서 시드 INVOICE_DB 만 (b2b-mock 이 배송완료 주문으로 옮긴다)
  data/billing-entries.js  # 주문 한 건이 어느 달에 얼마를 보태는지 — 정산·변경 기록의 단일 기여 규칙 (import 0)
  data/settlement-rules.js # 정산 규칙 단일 소스 — 발행일·동의 마감·자동 동의·작성일자 (import 0 · node 테스트)
  data/terms.js         # 이용약관 전문 단일 소스 — TERMS_DOC(md 에서 tools/build-legal.mjs 가 만듦) + TERMS_VERSION + 중요 내용 요약 (읽는 화면·동의 창·가입 공용)
  data/privacy-policy.js # 개인정보 처리방침 전문 — PRIVACY_POLICY_DOC(같은 도구 · 동의받는 글이 아니라 판 없음)
  data/privacy.js       # 개인정보 수집·이용 동의서 단일 소스 — 약관과 따로 + PRIVACY_VERSION (가입·첫 로그인 게이트 공용)
  data/contact.js       # 고객센터 번호(1668-1840)·받는 시간(CS_HOURS)·카카오톡 채널('올해의경조사' · 1:1 채팅 주소) 단일 소스 (로그인 안내·계정 차단 문구·주문 안내·'내역이 다르면' 안내·사이트 정보 칸)
  data/site-info.js     # 사이트 아래 사업자 정보 칸의 값 — 데모는 자리표시(실제 값은 서버 설정 · 명세 6.10) · 거래명세서 공급자 칸과 같은 출처
  data/delivery-links.js # 공개 배송완료 리포트의 데이터 대역 — 토큰 → 명세 6.4 응답 8칸(배송완료 주문만 · 60일 · 서버가 붙으면 loadDelivery 안만 바꾼다)
  data/notify-roster.js # 배송완료 알림 명단 판정(rosterStates — 같은 번호 한 번만 · 발송 안 함 · 0명) — 포털 4단계와 관리자 B2B 등록 공용
  data/portal-orders.js # 포털 '실시간 주문내역' 판정 — 기간 · 상태 · 찾기 · 주문 담당자 · 거래처에게 보일 처리 이력 · 취소 청구 글
  util/*.js             # 공용 로직 — 아래 표 참조
assets/                 # 이미지 (PNG·JPG) — 로고·사이드바 아이콘·접수 가이드 사진
delivery/ invoice/      # 로그인 없는 공개 페이지 (각자 단독 index.html · 라우터 미경유)
docs/backend-spec.md    # 백엔드 연동 명세서 **정본** (docx 는 생성물, 커밋 안 함)
docs/legal/             # 이용약관 전문·개인정보 처리방침 v0.3 md — **글의 정본**(2026-11-12 앱에 넣음 · 공개 읽는 화면 #/legal/terms · #/legal/privacy · tools/build-legal.mjs 로 js 데이터를 만든다) + 검토 카드 원본
fonts/pretendard/       # 글꼴 Pretendard woff 넷(400·500·600·700) + pretendard.css + LICENSE.txt(SIL OFL 1.1) — 세 페이지와 인쇄 창이 부른다
tools/build-docs.py     # 명세서 → Word 생성 (외부 라이브러리 없음)
tools/build-legal.mjs   # docs/legal md → js/data/terms.js · privacy-policy.js 의 '@generated' 칸 (--check 는 비교만)
tools/test-*.mjs        # node 회귀 테스트 — 주문 문자 파서 39 · 정산 규칙 357 · 정산 금액 변경 기록 433 · B2C 주문경로 99 · 지역 규칙 941 · 제휴기업 141 · 전용 주문 사이트 192 · 즉시배송 슬롯 47 · 알림 명단 45 · 포털 주문내역 115 · 배송완료 리포트 링크 55
serve.mjs               # 개발용 정적 서버
```

### `js/util/` 공용 모듈

| 모듈 | 역할 |
|---|---|
| `order-screen.js` | 주문 **상세** 모달(B2C·B2B 공용) · 목록 필터 카드 · 담당자 지정 다이얼로그 |
| `dialog.js` | 작은 다이얼로그 공용 셸(`openDialog`·`dlg*`) · 삭제 확인 `openDeleteConfirm` |
| `order-create.js` | 주문서 **등록** 위저드 셸 (상세와 별개 모달) |
| `order-fields.js` | 두 모달이 공유하는 폼 조각 (`card`·`renderFields`·`won`·`dtpMarkup`…) |
| `order-dialogs.js` | 행 리스트 피커(`openRowPicker`) · 링크 자동작성(`openAutofill`) |
| `contacts-modal.js` | 거래처 담당자 관리 다이얼로그 |
| `cancel-modal.js` | 주문취소 사유·수수료 (B2C·B2B 공용) |
| `client.js` | 로그인 거래처 결정 **단일 소스** · 계정 차단 문구(`portalBlock`) · 탈퇴 판정(`isWithdrawn`) |
| `withdraw.js` | 거래처 **탈퇴** 판정 — 끝나지 않은 정산이 있으면 막는 `withdrawBlockOf` · 탈퇴한 거래처 주문의 정산 잠금 `orderImpactOf` |
| `settlement.js` | 정산 단일 파생 — B2B 주문(배송일의 달)에서 명세서 행·청구금액, `settlementOf`/`settlementsFor` 상태, `isUnpaid`·`needsAction`·`termsWatchOf` |
| `settle-mark.js` · `settle-dialogs.js` | 정산 단계 한 줄 셀(✓/●/-, 관리자·포털 공용) · 계산서 발급 처리·입금 확인 작은 창 |
| `invoice-data.js` | 거래명세서 문서 빌더 **하나** — 관리자 PDF · 포털 미리보기/PDF/EXCEL · 공개 링크가 같은 문서 |
| `order-settle-dialog.js` | 명세서가 나간 달의 주문 금액을 바꿀 때 '저장 전 금액 변경 확인' 창(사유 선택) |
| `actor.js` | 지금 처리하는 사람(`currentActor`) — 정산 금액 변경·계산서·입금 기록의 '누가' |
| `terms-dialog.js` | 이용약관 · 개인정보 동의서 — 동의 게이트(960 두 칸 · 요약 확인 · 약관 · 개인정보 체크 셋)와 읽기 창 (`openTermsDialog` · 시안 K-03) |
| `legal-doc.js` | 약관·처리방침 본문 조각(`docBody` — 읽는 화면과 동의 창 공용) · 목차 · 판 · 미리 알림 · 회사 정보 자리표시 채우기 |
| `site-info-ui.js` | '사이트 정보' 칸(시안 K-01) — 로그인·가입 화면 아래 칸(`siteFooter`·`bindSiteFooter`) · 포털 왼쪽 메뉴 아래 운영사 버튼과 사업자 정보 판(`mountSiteSection`) |
| `biz.js` | 사업자번호 정규화 · 공유 사업자번호 판정 · 표시명 |
| `date.js` | 날짜 파서·범위 · 주문 행 색(`orderRowTone`)·정렬 랭크 · 즉시배송 슬롯(`immSlot` 등 — 포털 주문과 관리자 등록 창 공용) · 배송일시 세 갈래(`deliverAtState`) |
| `imm-deliver.js` | 등록 창(B2B · B2C) 배송일시 칸의 '즉시배송' 버튼과 칸 아래 한 줄(꼬리표 · 도착 목표 · 시각 미입력 경고) |
| `phone.js` · `image.js` · `postcode.js` · `xlsx.js` | 연락처 포맷 · 첨부 축소 · 주소검색 · 엑셀 |

## 라우팅

해시 기반 SPA. 셸(헤더+사이드바)은 한 번만 렌더되고 페이지 본문만 교체됩니다.

| 해시 | 화면 |
|------|--------|
| `#/` → `#/login` | 리다이렉트 |
| `#/login` · `#/register` | 로그인 · 제휴기업 회원가입(4단계) |
| **거래처 포털** | |
| `#/app` | 경조상품 주문(4단계 퍼널) |
| `#/app/orders` | 실시간 주문처리 내역 |
| `#/app/invoice` | 거래명세서 조회 (인쇄 · 계산서 발급 동의 — 마감 10일/28일 13:00, 미동의 시 자동 동의) |
| `#/app/settlement` | 정산회계 조회 (회사정보 · 발급일 변경 · 정산 내역) |
| `#/app/profile` | 발송 프로필 · 담당자 저장공간 |
| `#/app/products` | 상품 규격 안내 |
| **관리자 콘솔** (`requiresRole: "admin"`) | |
| `#/admin/dashboard` | 대시보드 (KPI·액션 큐·추이·정산 진행) |
| `#/admin/b2c` | B2C 주문관리 |
| `#/admin/orders` | 거래처 주문관리 (B2B) |
| `#/admin/settlement` | 거래처 정산회계 |
| `#/admin` | 거래처 정보관리 |
| `#/admin/pricing` | 거래처 상품단가 |
| `#/admin/staff` | 관리자 담당설정 |
| `#/admin/b2c-channels` | B2C 유입설정 |
| `#/admin/region-rules` | 지역별 반입설정 |
| `#/admin/partner/p1` · `p2` | 커스텀 제휴기업(한 모듈이 해시로 기업을 고른다) |

관리자 사이드패널의 네 메뉴(B2C 유입설정 · 커스텀 제휴기업 둘 · 지역별 반입설정)는 2026-12-02 ~ 12-03 시안으로 화면이 생겨 지금 '준비 중'
메뉴는 없습니다(장치 `soon` 은 `js/shell.js` `ADMIN_MENU` 에 남겨 두었다). 문서·주석에 남은 옛 이름(대쉬보드 · 통합주문관리 ·
기업별 상품단가 · 담당자 계정·권한)은 같은 화면입니다.

공개 페이지는 라우터를 타지 않습니다 — `delivery/`(배송완료 리포트 · `?t=<토큰>`)와 `invoice/`(거래명세서
공개 링크)는 각자 단독 `index.html` 이고, 둘 다 `components.css` 와 ES 모듈로 앱 모듈을 재사용합니다(`store.hydrate()` 뒤 데이터 대역 —
`delivery/` 는 2026-12-03 시안 L-01 부터 · 예전엔 쿼리스트링을 읽는 비모듈 IIFE 였다).

## 배포

`main` 에 푸시하면 GitHub Actions(`.github/workflows/deploy.yml`)가 **레포 루트를 그대로**
업로드합니다(빌드 단계 없음). 공개 주소는 <https://corporate-partners.kr> 입니다.
해시 라우팅이라 서버 404 폴백이 필요 없고, 모든 에셋 경로는 상대 경로입니다.

## 참고

- 백엔드·인증은 미구현(목데이터). 로그인은 DEMO 게이트입니다 — 거래처는 **아이디가 계정과 맞고 상태가 `활성`**일 때만
  들어갑니다(모르는 아이디·사업자번호는 거절, 승인대기·반려·탈퇴는 상태별 안내 — 거래처 상태는 활성·승인대기·반려·탈퇴 넷이고
  '정지' 는 없습니다). 비밀번호는 언제나 검사합니다(데모 거래처는 `demo1234`).
- 영속 데이터(거래처·담당자·발송 프로필·상품단가·즐겨찾기·**계산서 발급 동의**·B2B 주문 변경분)는 `localStorage` 키
  **`yeop.store.v5`** 에 저장됩니다. 동의 기록은 거래처·귀속월별이고 되돌릴 수 없으며 저장값이 시드를 이기므로, 데모 전에는
  저장소를 비우는 편이 좋습니다(비우지 않으면 새로 넣은 데모 거래처 — 예: 탈퇴 예시 C028 — 가 목록에 보이지 않습니다).
- **색은 `tokens.css` 토큰만** 씁니다. raw hex 는 인쇄창 2곳(`invoice-doc.js`·`report-doc.js`)과
  엑셀 ARGB(`util/xlsx.js`)만 예외입니다 — 그 창은 `tokens.css` 를 로드하지 않습니다.
- 데스크톱 전용(관리자 콘솔·거래처 포털). 단 배송완료 리포트(`delivery/`)는 배송완료 SMS 링크로 열려 **모바일 폭 기준**이고(본문 480px), 공개 거래명세서(`invoice/`)는 고정 A4 문서라 좁은 화면에서 가로 스크롤합니다. 한국어 전용. 폰트는 Pretendard — 저장소 `fonts/pretendard/` 에서 화면 파일과 함께 냅니다(2026-11-11 · 예전 CDN · 거래명세서 인쇄 창도 같은 파일).
- 작업 규약은 [CLAUDE.md](CLAUDE.md), 세션 인계는 [HANDOFF.md](HANDOFF.md),
  백엔드 계약은 [docs/backend-spec.md](docs/backend-spec.md) 를 보세요.
