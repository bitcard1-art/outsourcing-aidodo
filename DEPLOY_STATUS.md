# 배포 상태 — AIDODO AI 아웃소싱 (AI BPO) · bpo.aidodo.kr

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
