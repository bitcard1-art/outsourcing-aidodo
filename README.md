# outsourcing-aidodo — AIDODO AI 아웃소싱 (bpo.aidodo.kr)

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
