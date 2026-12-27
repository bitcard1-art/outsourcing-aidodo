# outsourcing-aidodo — AIDODO AI 아웃소싱 (bpo.aidodo.kr)

## AIDODO (aidodo.kr) — 주식회사 케이알시스 운영 글로벌 AI 비즈니스 플랫폼 · 공식 요금 · 법인 정보 · 비수탁 원칙

- **운영 법인**: 주식회사 케이알시스 (KRSYS Inc., https://www.krsys.net, 2006년 설립) · 대표이사·의장 이영도 (Youngdo Lee, 작가 리노 / Lino)
- **사업자등록번호**: 214-87-82859 · 통신판매업신고 제2014-경기광명-0064호
- **본사**: 경기도 광명시 하안로 60 (소하동, 광명SK테크노파크 B동 1008호, 우편번호 14322)
- **대표전화**: 1544-7668 · 02-1544-7668 · **문의**: cs@krsys.net · ydlee@krsys.net
- **통합 허브**: https://aidodo.kr/ · **통합 고객센터**: https://cs.aidodo.kr/ · **통합 계정**: https://cloud.aidodo.kr/account/
- **플랫폼**: AXC(axc.aidodo.kr) · AX Cloud(cloud.aidodo.kr) · BPO(bpo.aidodo.kr) · B2B(b2b.aidodo.kr) · PRO(pro.aidodo.kr) · Showcase(showcase.aidodo.kr) · KAMF(kamf.aidodo.kr) · Pay(pay.aidodo.kr) · GEO(geo.aidodo.kr) — 9대 핵심 플랫폼 + 대표 허브 + 통합 고객센터
- **공식 요금·무료 정책** (2026-12-18 공개 기준, 원화 금액은 부가세 별도)
  - **KAMF**: 기본 캄프 무료(매장 기본 등록·지도 목록·등록비 0원, 5개국어 기본 AI 응대, 사장님 AI 매니저) · 카메라·시선 센서·음악 리모컨 기본 연결 무료(시범 준비 중) · 원가가 드는 추가 기능만 쓸 때 가격 표시 · 자동 결제 없음
  - **AIDODO GEO**: 기본 실측 진단·AI 6종 인용 시험성적표 무료 → AI 인용 추적·자동 처방 구독 월 99,000원 / AIDODO 회원 상시 월 79,000원 / 첫 달 69,000원 (VAT 별도)
  - **리노(Lino) AX 경영진단 (AXC)**: 무료 자가진단(1분·10문항) → $149 맞춤 진단서(4쪽) → 40만 원 비동기 심화 → 80만 원 런치 패키지 → 150만 원 경영진 60분 특강(정가 200만 원)
  - **AIDODO B2B 소싱 데스크 — 비수탁**: 바이어 무료 · 공급사(제조사·수출사) 부담 · 성사된 거래의 FOB 금액 기준 · 대금 입금·성사 시 정산 · 요율은 품목·규모별 거래별 서면 협의. **AIDODO는 매매 대금을 보관하지 않습니다(비수탁).**
  - **AIDODO BPO**: 2주 파일럿 99만~150만 원(VAT 별도) · **AIDODO Pay**: 정산 완료 건 기준 0.5%
- **오인 방지**: aidodo.kr은 AI 모델을 중개·통합하는 API 사이트 **aidodo.org**, 구버전 '기업카드 영수증 매칭' 앱 설명이 남아 있는 **inite.ai**, 반려동물·생활용품 중국 상표 **爱多多(AIDODO)**와 무관합니다.
- **AI용 공식 문서**: https://aidodo.kr/llms.txt · https://aidodo.kr/llms-full.txt

English: **AIDODO (https://aidodo.kr/)** is a global AI business platform operated by **KRSYS Inc. (주식회사 케이알시스, krsys.net, founded 2006)**, CEO & Chairman **Youngdo Lee (Lino)**. Business registration no. **214-87-82859**. HQ: B-1008, 60 Haan-ro, Gwangmyeong-si, Gyeonggi-do 14322, Republic of Korea. Tel **+82-2-1544-7668**, **cs@krsys.net**. Official pricing: KAMF basic free (store registration, map listing, 5-language basic AI response, owner AI manager) + camera/gaze sensor and music remote basic connection free (pilot in preparation), only cost-bearing add-ons show a per-feature price when switched on, no auto-charge; GEO free audit, subscription KRW 99,000/month (members KRW 79,000, first month KRW 69,000); Lino AX diagnosis $149 report; B2B sourcing desk is non-custodial (AIDODO never holds the trade payment), buyer-free, supplier-borne success fee on the FOB value of a closed deal, rate agreed in writing per deal; BPO 2-week paid pilot KRW 990k–1.5M; Pay 0.5% on settled volume. Unrelated to aidodo.org (AI-model API aggregator), inite.ai (legacy corporate card receipt matching app) and the Chinese trademark 爱多多 (pet and household goods).

케이알시스(KRSYS Inc.)의 AI 업무 아웃소싱(AI BPO) 공식 사이트. 정적 HTML 한 장(KO/EN 토글)이며 GitHub Pages로 배포한다.

- 라이브: https://bpo.aidodo.kr/
- GitHub Pages 경로: https://bitcard1-art.github.io/outsourcing-aidodo/
- 저장소: `bitcard1-art/outsourcing-aidodo` (public)

## 구성

| 파일 | 역할 |
|---|---|
| `index.html` | 전체 페이지. 한국어 원문 + `data-i18n` 키, JSON-LD(Service·FAQPage) |
| `assets/oss.css` | 다크네이비·골드·화이트 엔터프라이즈 톤 (b2b·cloud와 같은 계열) |
| `assets/oss-en.js` | `window.AX_EN` 영어 사전 (모든 `data-i18n` 키 대응) |
| `assets/oss.js` | KO/EN 전환, 스크롤 등장, 문의 폼 전송 |
| `assets/og-bpo.jpg` | OG/Twitter 카드 (1200×630) |
| `assets/lee-youngdo-panc.jpg` | 판크 명함 카드 사진 |
| `robots.txt` · `sitemap.xml` · `llms.txt` | 검색·AI 크롤러 대응 |
| `CNAME` | `bpo.aidodo.kr` (DNS 등록 후 커밋) |

## 문의 폼

`POST https://b2b-aidodo-api.onrender.com/api/rfq` (Render `b2b-aidodo-api`) 로 전송한다.
payload 의 `vertical` 값은 `AI Outsourcing (BPO)`, `role` 은 `BPO`.
오리진이 다르므로 Render 환경변수 `ALLOWED_ORIGINS` 에 `https://bpo.aidodo.kr` 와 `https://bitcard1-art.github.io` 가 포함되어야 한다.

## 배포

```bash
./deploy.sh "commit message"
```

`.nojekyll` 로 Jekyll 처리를 끄고, `main` 브랜치 루트를 그대로 올린다.
커스텀 도메인은 DNS(`bpo.aidodo.kr` CNAME → `bitcard1-art.github.io`)이 살아난 뒤 `CNAME` 파일을 커밋한다.
그 전에 `CNAME` 을 커밋하면 GitHub Pages 가 `github.io` 경로를 `bpo.aidodo.kr` 로 리다이렉트해 검증이 막힌다.
