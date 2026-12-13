# 배포 상태 — AIDODO AI 아웃소싱 (AI BPO) · bpo.aidodo.kr

## 2026-12-13 — 보강 5종: 경영자 히어로 메시지 · 요금 포함 범위표 · 비용 계산기 · 파일럿 결과표 · AX Cloud 통일

- **① 히어로 경영자 메시지** — `h1`을 **「직원을 한 명 더 채용해야 합니까?」**로 세우고, 바로 아래에 금색 띠(`.hero-answer`)로 **「그 자리를 먼저 2주 동안 AI에게 직접 맡겨 보시고, 결과를 보고 채용 여부를 결정하십시오. 잘 되면 뽑지 않아도 되고, 못 미치면 원래대로 돌아갑니다.」**를 넣었다. 기존 리드의 서비스 범위·24시간 실행·예외·승인(PPR) 사실은 그대로 유지. `meta description`·`og:description`·EN `metaDesc`도 같은 취지로 교체.
- **② 요금제 포함 범위 기준표** (`#price`, 시세 표 다음) — `scope-tbl` 5열: 업무·월정액 / 월 기본 포함(제안) / 초과 단가 기준 / 초기 세팅·연동 / 사람 개입 범위. CS(월 99~150만 원) 2,000건+통화 300분(150만 원 구간 4,500건+600분)·초과 건당 350원·분당 550원, OB(파일럿 후 건당) 3,000콜 이하 1,300원/3,000~10,000콜 1,100원/10,000콜 이상 900원, 무역(월 99~159만 원) 서류 30건+RFQ 8건(159만 원 구간 50건+12건)·세트 25,000원·RFQ 45,000원·HS 15,000원. 지식베이스·PPR 세팅은 포함, ERP·CTI·물류·관세 연동은 별도 견적. 표 아래 콜라웃에 **「범위 확정 전 제안 기준(VAT 별도·해외 USD 인보이스)」** 명시.
- **③ 비용 절감 계산기** (`#bpoCalc`) — 담당자 수(1~30, 기본 3) · 1인당 연간 총비용(기본 3,500만 원) · 위탁 가능 비율(기본 70%) · BPO 월 견적(99~199만 원, 기본 120만 원) 슬라이더로 **인건비 환산 7,350만 원 / BPO 연간 1,440만 원 / 효율 여력 5,910만 원(약 2.1명분)** 을 실시간 계산(`input` 이벤트), 비교 막대와 KO/EN 금액 포맷(`만 원` ↔ `KRW 73.5M`) 동시 전환. **「잠재 효율 가치이며 실제 현금 절감액·최종 견적과 다름」** 문구 고정.
- **④ 파일럿 결과 리포트 예시표** (`#process`, 기존 `pcCallout` 아래) — 5지표: 처리량 1,180건→월 2,530건 / AI 단독 완료율 78% / 사람 개입률 22% / 평균 1차 응대 3분 12초 / **필수 승인 위반 0건**, 각 판정 기준 열 포함. **「목표 예시이며 실제 고객사 실증 수치가 아님」** 명시.
- **⑤ 브랜드 `AX Cloud` 통일** — `index.html`(9)·`assets/oss-en.js`(9)·`404.html`(2)·`terms.html`(2)·`llms.txt`(1)·`assets/oss.css`(1) 등 서빙 파일에서 구 표기(`KR` 접두어가 붙은 이름)를 `AX Cloud`로 통일했다. `cloud.aidodo.kr` 링크·도메인은 유지. `llms.txt`에 포함 범위·계산기·파일럿 리포트 절 추가.
- **KO/EN·모바일** — 신규 키 40여 개 `oss-en.js` 반영(`data-i18n` 488키 누락 0, 중복 0), `data-stack` 표로 **760px 이하에서 포함 범위·파일럿 표를 카드형으로 전환**(가로 스크롤 제거, 셀 라벨은 KO/EN 자동). 캐시 쿼리 `?v=20261213enh`.
- **로컬 검증(Playwright)** — 1440×900·390×844 KO/EN: 가로 넘침 0px, 구 표기 0건, 콘솔·페이지 에러 0(pageerror 0), 계산기 키보드(→6회)·마우스 드래그 입력으로 금액 즉시 갱신 확인.
- **배포·라이브 검증** — 커밋 `6e71281` → `main` 푸시 → Pages 빌드 `built`. 라이브 `https://bpo.aidodo.kr` 1440×900·390×844 × KO/EN: 계산기 기본 7,350만/1,440만/5,910만 → 담당자 9명 22,050만·여력 20,610만(6.3명분), BPO 149만 원 → 연 1,788만 원 즉시 갱신, EN `KRW 220.5M / 17.9M / 202.6M`, 구 표기 **DOM 0 · HTML 소스 0 · oss.css/oss-en.js/oss.js/llms.txt/terms/404/이 문서 모두 0**, 콘솔 에러 0·실패 요청 0, 가로 넘침 **0px**. 캡처 `screenshots/enhance-2026-12-13/`(live 16장 + 760px 카드형 2장).

## 2026-12-13 — QA T17·T19·T25·T26 (+T04·T06): Cloud 차이 연결 · 동의·24시간 회신 · 404

- **T17 상단/패키지의 AX Cloud 연결** — 히어로 바로 아래에 **「직접 운영할지, 통째로 맡길지 고민된다면 — `AX Cloud · cloud.aidodo.kr`와의 차이를 `무엇을 사는가`에서 먼저 확인」** 박스를 넣어, 같은 페이지 `#compare`(Cloud · BPO · B2B 3자 비교)와 `cloud.aidodo.kr`로 바로 이어지게 했다. 요금 구조(`#price`) 헤드에도 **「월정액 위탁이 부담스럽다면 `AX Cloud ↗`와 비교 — Cloud는 도구를 사서 귀사 팀이 운영, BPO는 운영까지 맡김」** 안내를 추가해 패키지 앞에서 선택 기준이 보이게 했다. 두 문구 모두 KO/EN 사전(`oss-en.js`) 반영.
- **T25/T19 자동 범위·오발송 책임** — 폼 앞 안내와 6대 업무 가드레일(기존 `sv*gu`·`svCallout`)이 이미 **AI가 하는 일 / 사람이 확정 / 하지 않는 일**을 적고 있어 그대로 두고, 문의 폼에 회신 기준(**영업일 24시간 내 · `ydlee@krsys.net`**)을 명시해 B2B와 같은 문장으로 맞췄다. 견적·약속·서명은 사람 확정, 승인 범위 밖 발송 차단은 기존 가드레일 문구 유지.
- **문의/견적 폼** — **개인정보 수집·이용 동의 체크박스(필수)** 신설(`/privacy.html` 링크), 미동의 시 전송 차단·오류 안내(`consentErr`)와 `aria-invalid` 표시. 폼 아래에 **영업일 24시간 회신·접수번호 안내** 추가. Gmail 표기 5곳(히어로 안내·메일 버튼·연락 목록·푸터·JS 오류 문구 3종)을 전부 **`ydlee@krsys.net`**으로 교체. `PANCK` 표기 5곳(EN 사전 9곳)은 사실표 기준 **`PANC(판크)`**(EN `PANC`)로 통일.
- **T04·T06·T26** — 푸터 사업자 정보 링크줄에 **계정·개인정보 문의(mailto)** 추가. 로그인 위젯은 430px 이하에서도 **「로그인」 글자 라벨** 유지(위젯 shadowRoot 스타일 주입, 390px 계정 폭 56px·넘침 0). **`404.html` 신설** — 브랜드 헤더·「페이지를 찾을 수 없습니다」·홈/요금/문의 카드·문의(메일·전화·Cloud), GitHub Pages가 없는 주소에 404로 응답.
- **로컬 검증(Playwright)** — 1440×900·390×844 KO/EN: 콘솔 에러 0(로컬 CORS 프로브 제외), 가로 넘침 0px, 동의 체크·회신 안내 노출, 신규 문구 KO/EN 렌더, 404 페이지 정상. `data-i18n` 415키 EN 사전 누락 0.
- **배포·라이브 검증** — 커밋 `cc0f57c` → `d72e919`(PANCK → PANC(판크)), `main` 푸시 후 Pages 빌드 `built`. 라이브 Playwright(2026-12-13 00:40 ICT): `/`·`/?lang=en` 1440×900·390×844 모두 ko/en 전환·가로 넘침 **0px**·콘솔 에러 **0**·실패 요청 0, 상단 `로그인` 라벨(390px 56px), 폼 동의 체크·회신 안내, 히어로 `Cloud/BPO 차이` 박스·요금 헤드 Cloud 비교 안내 노출, Gmail 0건. 없는 주소 → **HTTP 404 + 브랜드 404 페이지**(두 뷰포트). 약관·방침 기본 언어 ko 확인. `POST /api/rfq` 허니팟 프로브로 라우트·CORS 확인 → `200 {dropped:true}`(저장·메일 없음). 실제 문의 제출은 하지 않았다(로컬 모킹으로 site=bpo·동의 게이트 확인).

## 2026-12-12 — 6대 서비스 03·04·06 문구 고도화 + 납품·검증 동선(#flow) 신설

- **03·04·06 문구를 실제 실행 범위로 올림**(KO `index.html` · EN `assets/oss-en.js` 동시 반영).
  - **03 해외 영업 · 바이어 발굴** — '직접 영업 실행 대행'. 보유 해외 바이어 32,379개사 · 수입 인콰이어리 40,230건 DB에서 국가·업종으로 후보를 추리고, 다국어 아웃바운드 발송 · 회신 감시 · 후속 응대까지 실행. (06이 리스트·브리핑 자료를 납품하는 것과 달리 03은 접촉·회신까지 나간다.)
  - **04 수출입 서류 · 물류 수배** — 인보이스(CI) · 패킹리스트(PL) · 원산지증명서(CO) 초안 작성·대조, HS코드 점검, 포워더 3~5곳 동일 기준 견적 비교표, 선적 일정 추적. 정식 통관 신고는 관세사, 실제 운송은 포워더 몫으로 대체하지 않음(관세사·포워더는 고객사 지정).
  - **06 리서치 · DB 구축 · 정기 브리핑** — 맞춤 잠재고객 DB와 경쟁사·입찰 아침 브리핑 두 상품. 업종·지역별 잠재고객·바이어 추출·검증, 경쟁사 동향·입찰·정책 변화 일일/주간 브리핑, 출처·공개 연락처가 붙은 실행용 리드 DB(CSV) 납품. 근거에 케이알시스 일일 브리핑 · 국내 기업 10.8만 · 해외 바이어 3.2만 DB 운영 표기.
- **납품·검증 동선 신설** — `#flow` 섹션: **STEP 01** bpo.aidodo.kr 수주·접수 → **STEP 02** KR OFFICE 내부 처리 엔진(PPR 승인선 · TRACE 기록) → **STEP 03** `cloud.aidodo.kr/portal/` 승인·이력 열람. 이어 카드 A(포털에서 고객사가 직접 하는 일: 승인 대기함·PPR·TRACE·대시보드)와 카드 B(지금 직접 검증하는 4단계). 푸터 내비에 '납품·검증'(`navFlow`) 추가, `llms.txt`에 '수주 → 처리 → 납품 동선' 절 추가. 포털에서 6대 업무를 직접 신청·산출물 파일을 내려받는 화면은 영업 5축 파이프라인과 순차 연결 중이며 그 전까지는 접수 후 담당자가 범위·산출물을 안내한다고 명시.
- **CSS/캐시** — `.flow.three`(3열) 추가, 헤더 내비 구간 정리(1320·1180·1060·920·380px에서 메뉴를 푸터로 넘겨 가로 넘침 방지). 캐시 쿼리 `?v=20261212flow`(oss.css · oss-en.js).
- **로컬 검증(Playwright)** — 1440×900 · 390×844 KO/EN: 콘솔 에러 0건, 가로 넘침 0px, 03·04·06 신문구 노출, `#flow` 노출, 상단 로그인 위젯 정상. 캡처 `screenshots/2026-12-12-flow/`.
- **배포·라이브 검증** — 커밋 `84e7b5c` → `git push origin main` → Pages 빌드 `built`(2026-12-12 16:48:57 UTC). `https://bpo.aidodo.kr/` 라이브 재검증(Playwright, 캐시 쿼리 `?v=20261212flow` 반영 확인): 1440×900 · 390×844 × KO/EN 모두 03·04·06 신문구·`#flow` 문구 항목별 일치(KO 17항목 · EN 11항목), `#flow`(3단계 + 카드 A·B + 상태 콜라웃) 노출, 푸터 '납품·검증' → `#flow` 이동, 상단 로그인 위젯 정상(데스크톱 85×34 '로그인' → `cloud.aidodo.kr/account/?next=...` / 모바일 아이콘 33×32), **콘솔 에러 0건**, **가로 넘침 0px**. 1320·1180·1100·1060·980·920·860·820·768·430·375px 보조 점검도 넘침 0·내비 단계적 축소 정상. 라이브 캡처 `screenshots/2026-12-12-flow/live-1440-ko-services.png` · `live-1440-ko-flow.png`(지정 2장) 외에 `live-1440-ko-top` · `live-1440-en-services/flow` · `live-390-{ko,en}-services/flow` · `live-390-ko-top` 총 10장.

## 2026-12-12 — 로그인 폼 자동 채움 + 위젯 v2

- `f_name`·`f_email`·`f_company` 프리필(이름·이메일=세션, 회사명=내 세금계산서 정보). 접수는 기존대로 `POST api.aidodo.kr/api/rfq`(`site:'bpo'`, credentials).
- 공통 위젯 `?v=20261212w2`, "내 공간" = `?tab=inquiries`, 개인정보처리방침 문구 개정. 검증: 3칸 프리필, 1440·390 콘솔 에러 0·가로 넘침 0.

---


## 결과 (2026-12-11 20:48 ICT · 커스텀 도메인·HTTPS·Search Console 완료)

| 구성 | 값 |
|---|---|
| 사이트 | **https://bpo.aidodo.kr/** — HTTP 200, 인증서 `CN=bpo.aidodo.kr` (2026-12-11 ~ 2027-03-11 발급, GitHub/Let’s Encrypt) · `http://bpo.aidodo.kr/` → 301 https |
| 저장소 | GitHub `bitcard1-art/outsourcing-aidodo` (Public) · Pages `main` /(root) · `.nojekyll` · `CNAME` = `bpo.aidodo.kr` (커밋 `938db3c`) |
| 도메인 | uhost CNAME `bpo` → `bitcard1-art.github.io` **전파 완료**(공인 DNS 질의 결과 185.199.108~111.153) · Pages Custom domain `bpo.aidodo.kr` · DNS check successful · **Enforce HTTPS 켜짐** |
| Search Console | 속성 `https://bpo.aidodo.kr/` (URL 접두어) 추가·**소유권 확인 완료**(HTML 파일 `googlefcef9feaf09088bb.html`) · `sitemap.xml` 제출 **성공**(발견 1페이지) · `/` **색인 생성 요청 완료** |
| 문의 API | `POST https://b2b-aidodo-api.onrender.com/api/rfq` · Render `ALLOWED_ORIGINS` = b2b · aidodo.kr · cloud · **bpo.aidodo.kr** · **bitcard1-art.github.io** (5개, 2026-12-11 19:27 갱신·재배포) |
| DB | Supabase `vera-market` · `public.b2b_rfq_inquiries` (검증 후 테스트 행 삭제, 테이블 비어 있음) |

## 페이지 구성

히어로 → 사실 스트립(6종·2주 파일럿·출원특허 2건·이영도) → **6대 업무**(업무별 AI가 하는 일 / 사람이 확정 / 남기는 것 / 가드레일 + 근거 표기) → **무엇을 사는가**(cloud · bpo · b2b 3자 비교) → **위탁 절차 4단계**(2주 Shadow Run) → **리스크 통제·책임 한계 4원칙** → **요금 구조**(시장 시세 비교표 + 4개 패키지 + 계약 형태 3종) → **실증·표기 원칙**(6행 상태표) → **운영 주체 + 판크 명함 카드(사진)** → **FAQ 7문항** → **위탁 문의 폼** → 푸터.

- KO/EN: `data-i18n` 260키, EN 사전(`assets/oss-en.js`) 누락 0. `?lang=en` 및 상단 KO/EN 버튼 동작.
- SEO/GEO: `title`·`description`·OG/Twitter 카드(`assets/og-bpo.jpg` 1200×630)·canonical `https://bpo.aidodo.kr/`·hreflang ko/en·JSON-LD(Service + FAQPage 7문항)·`robots.txt`·`sitemap.xml`·`llms.txt`.
- 캡처/인쇄용 `?static=1` 모드(스크롤 없이 전 섹션 표시) 추가.

## 요금 (범위 확정 전 제안·VAT 별도)

| 업무 | 기존 인력·BPO 시세(2026-12 조사) | AIDODO AI BPO 제안 |
|---|---|---|
| CS·1차 응대 | 전담 1명 주간 월 190~230만 원 | 월 99만 원대~150만 원대 (24시간·야간·주말 포함) |
| 콜센터 정형 OB | 콜당 900~1,500원 | 2주 파일럿 또는 건당·볼륨 협의 (전수 녹취+TRACE 로그) |
| 무역·수출입 | 월 70~159만 원 | 월 99만 원대~159만 원대 (선적서류 검증·포워딩 비교) |
| 재무·정산·통합 | 건별·인력별 견적 | 범위·연동 건수에 따라 별도 협의 |

## 검증

| 항목 | 결과 |
|---|---|
| `https://bitcard1-art.github.io/outsourcing-aidodo/` | 200 |
| `robots.txt` / `sitemap.xml` / `llms.txt` / `assets/*` | 200 |
| `/health` `corsOrigins` | `b2b.aidodo.kr, aidodo.kr, cloud.aidodo.kr, bpo.aidodo.kr, bitcard1-art.github.io` |
| 문의 폼 실제 제출 | 201 · 접수번호 `c51bef53-dcc4-488a-a4c0-cc79351f4ea5` · Supabase 행 `vertical:"AI Outsourcing (BPO)"`, `role:"BPO"`, `category:"24시간 고객 CS · 1차 응대"` → **테스트 행 삭제 완료(테이블 비어 있음)** |
| JSON-LD | 2개 블록 파싱 정상 |
| i18n 키 | HTML 260 = EN 260 (누락 0) |
| 스크린샷 | `screenshots/` — 데스크톱 1440 KO(서비스·요금)·EN(히어로), 모바일 390 KO(히어로), 문의 접수 완료 화면(1920) |

## 커스텀 도메인 작업 기록 (2026-12-11 20:35~20:48 ICT)

1. DNS 전파 확인(공인 리졸버 A/CNAME 정상) 후 `CNAME` 파일 커밋·푸시 → Pages Custom domain 자동 설정.
2. 인증서 발급 대기(20:36 활성) → `https://bpo.aidodo.kr/` 200 확인.
3. Pages 설정에서 Enforce HTTPS 활성(체크) → `http://` 301 확인.
4. Search Console: 속성 추가 → HTML 파일 방식 자동 인증 → `sitemap.xml` 제출.
   - 첫 제출(20:36)은 Google 크롤러의 DNS 네거티브 캐시로 "가져올 수 없음" → 20:46 실시간 테스트 정상(DNS 오류 해소) 후 재제출하여 **성공**.
   - `/` 색인 생성 요청 완료.
5. CORS는 이미 5개 오리진으로 열려 있어 폼 전송 가능 상태.

## 남은 일

없음. 이후 할 일은 색인 반영 확인(`site:bpo.aidodo.kr`)과, 노출이 시작되면 Search Console 실적·페이지 보고서를 보는 것.

`_preview.html`·`_shot.html`은 스크린샷용 임시 파일로, 촬영 후 저장소에서 제거했다.

## 2026-12-13 — AI 고객센터 임베드 챗봇 (cs.aidodo.kr)

- `index.html` 끝에 한 줄: `<script src="https://cs.aidodo.kr/widget.js" data-site="bpo" defer></script>` — 우측 하단 「AI 상담」 → BPO 상담 AI(05) 인사 → 상담 접수·전체 화면(`https://cs.aidodo.kr/?site=bpo`).
- 라이브 검증(Playwright 1440×900 · 390×844): 위젯 노출·전담 에이전트 인사말·콘솔 에러 0·페이지 오류 0·가로 넘침 0px(`scrollWidth == innerWidth`).
- 스크린샷: `work/cs-aidodo/.qa/embed8/bpo-*.png`
