# 배포 상태 — AIDODO AI 아웃소싱 (AI BPO) · bpo.aidodo.kr

## 결과 (2026-12-11 19:42 ICT)

| 구성 | 값 |
|---|---|
| 사이트 | **https://bpo.aidodo.kr/** (커스텀 도메인 — DNS 등록 대기) · 현재 라이브: **https://bitcard1-art.github.io/outsourcing-aidodo/** |
| 저장소 | GitHub `bitcard1-art/outsourcing-aidodo` (Public) · Pages `main` /(root) · `.nojekyll` |
| 도메인 | `bpo.aidodo.kr` → uhost CNAME `bitcard1-art.github.io` **미등록**(2026-12-11 19:42 조회 시 A 레코드 없음) |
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

## 남은 일

1. **DNS**: uhost에 `bpo` CNAME → `bitcard1-art.github.io` 등록 → GitHub Pages → Settings → Pages → Custom domain `bpo.aidodo.kr` → Enforce HTTPS. 등록 후 저장소에 `CNAME` 파일(`bpo.aidodo.kr`)을 커밋하면 자동 적용된다. DNS 전에 CNAME을 커밋하면 `github.io` 경로가 리다이렉트되어 검증이 막히므로 순서를 지킨다.
2. CORS는 이미 5개 오리진으로 열려 있어 DNS 연결 즉시 폼 전송이 된다.
3. `_preview.html`·`_shot.html`은 스크린샷용 임시 파일로, 촬영 후 저장소에서 제거했다.
