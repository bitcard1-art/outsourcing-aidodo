# 배포 상태 — AIDODO AI 아웃소싱 (AI BPO) · bpo.aidodo.kr

## 2026-12-31 (solo-rooms-lock) — 🎯 BPO 1·4·3호 단독 시연 화면 분리 + 홈 #rooms 모바일 고정 · 버튼 전수 검증 (커밋 `b9370d7`)

- **요청**: 의장님 제보(`16362`·`16360`·`16364` "하나씩 나와야 하는데 3개를 한 페이지에 배치 했음" · `16366`·`16368` "눌렀을때 내용이 맞는지 확인해봐" · "화면 고정해").
- **변경**
  - **`in_call/` 단독 모드** — `?wf=dermatology|commerce|as_intake`(짧게 `derm`·`as` 도 허용) 중 **그 방 1개만** 표시. 3개 전환 탭(`.bpo-demo-tabs`)·`다른 시연:` 링크 제거 · 좌상단 **`← BPO 홈으로` 버튼 1개** · 390px 헤더에서 브랜드 글자(`AIDO…`)·상태 뱃지(`CS` 잘림)·다른 방 링크를 숨겨 가로 넘침 0. `bpo-demo-tabs.js` 가 위젯 마운트 전에 `data-workflow`·`data-title`·`data-voice`(1호 Voice 2 / 4호·3호 Voice 3)·안내 문구를 그 방 값으로 맞추고, 제목은 홈 카드와 같은 말(`BPO 1호 · 피부과·성형외과 24시간 상담` / `BPO 4호 · 커머스 24시간 상담` / `BPO 3호 · 렌탈·가전 고장 접수`). 파라미터 없는 `/in_call/` 은 1호 단독. `out_call` 의 `?wf=edc` 기존 동작 유지.
  - **홈 `#rooms`** — 카드 `[시연 보기 →]` 3개를 `/in_call/?wf=dermatology|commerce|as_intake&solo=1` 로 연결. 2열 카드 넘침 0(`min-width:0`·`overflow-wrap:anywhere`·760/400px 간격·패딩·글씨 조정) · 모바일 `#rooms` 하단 여백 96px(우하단 `AI 상담`·`↑` 버튼이 BPO-10 `[시연 보기 →]` 를 가리지 않게). **BPO-08 `[상담 신청 →]`** 은 `/?bpo=08#inquiry` 로 가서 문의 폼 `맡기고 싶은 업무` = `BPO-08 · 렌탈·구독 결제일 사전 안내 (아웃바운드)` 선택 + 문의 내용 프리필 + 문의 섹션으로 스크롤.
  - **전 페이지 화면 고정 강화** — `bpo-lock.css`(html·body `width/max-width:100%` · `overflow-x:clip` · `touch-action:pan-y` · `overscroll-behavior-x:none` · 미디어 `max-width:100%` · 가로 스크롤 컨테이너 `overscroll-behavior-x:contain`), `bpo-lock.js`(핀치 두 손가락 차단 · visualViewport 감시 · 1.5s 재고정). 20개 HTML `?v=20261231b`. `oss.css` 그리드 `minmax(0,1fr)` · `.cf-range` 마진 · `.card .who` 줄바꿈.
- **검증 (Playwright 라이브 bpo.aidodo.kr 390×844 · 360×844)**:
  - 단독 01/04/03/plain: 탭 0 · `다른 시연` 0 · 제목·설명·기본 보이스 일치 · 시작 버튼·타이머 첫 화면 안(y≤525) · `← BPO 홈으로` 노출 · `docSW=innerWidth` · 가로 스크롤 시도 후 `scrollX 0` · 새로고침 후에도 그 방 유지 · 콘솔 오류 0.
  - 홈: `docSW=bodySW=innerWidth(390/360)` · `#rooms` 넘침 0 · `scrollX 0`(scrollTo·wheel) · 콘솔 오류 0.
  - 버튼: BPO-01/04/03 → 각 단독 화면 PASS · BPO-08 → `/?bpo=08#inquiry` 폼 프리필 PASS · BPO-10 → `/qa/`(BPO 10호 QA 제목·안내) PASS · BPO-02 EDC(`out_call/?wf=edc` = BPO 2호 EDC · `edc.krep.co.kr` 200) PASS · 홈 내부 링크 24개 전부 200.
  - 캡처: `downloads/bpo-solo-01-390.png` · `downloads/bpo-solo-04-390.png` · `downloads/bpo-solo-03-390.png` · `downloads/bpo-home-rooms-fixed-390.png`(+ `-full`) · `downloads/bpo-home-rooms-bottom-390.png`.

## 2026-12-31 (planB-rooms) — 📱 BPO 1~10호 마케미 B안(세로 2블록 + BPO-10 통화 점검 + 별도 1줄) · 2027년 1~3월 무료 3곳 · 시연 5종 줄 정리 · 전 페이지 모바일 화면 고정 (커밋 `eea17f8`)

- **요청**: 의장 승인 — "[B안(추천·세로 2블록)으로 적용] BPO 1~10호 배치안은 마케미 추천 B안(세로 2블록 + EDC 별도 1줄 + 1~3월 무료)으로 적용하고, 390px 화면 고정까지 함께 반영해 배포해 주세요." · 정본 `work/makemi-worker/reports/2026-12-31-bpo-10rooms-layout.md` · 목업 `mock-B.html`.
- **변경 (`bpo.aidodo.kr` — `index.html` · `assets/oss-en.js` · 신규 `assets/bpo-lock.css`·`assets/bpo-lock.js` · 전 HTML 20쪽)**
  - **홈 히어로 아래 새 섹션 `#rooms`** (`#rooms-inbound` · `#rooms-outbound` · `#rooms-qa`, 정적 HTML · JS 0): 인바운드 6개 방(01·04·03 `지금 시작 가능` + `시연 보기 →` `/in_call/?wf=dermatology|commerce|as_intake` · 05·06·07 `2차 확장 · 준비 중` 회색·버튼 없음) · 아웃바운드 2개 방(08 `지금 시작 가능` + `상담 신청 → #inquiry` · 09 준비 중) · BPO-10 통화 품질 전수 점검(`시연 보기 → /qa/`) · 맨 아래 회색 1줄 `별도 서비스 — 케이알시스 EDC 카드 확인 전화(중복거래 확인) → edc.krep.co.kr | 10개 방 전체 시연 목록 → 데모 센터(43.203.13.43)`.
  - **2027년 1~3월 무료 3곳** — ① 히어로 eyebrow 금색 알약 `2027년 1~3월 무료` ② fact-strip `시작 단위` 값 `2027년 1~3월 무료` + `플랫폼 이용료 0원 · 결제 없음 · 4월부터 2주 파일럿 99만~150만 원(전환 시 전액 차감)` ③ 방 섹션 헤더 1줄 `지금 시작 가능한 5개 방은 2027년 1~3월 무료 — 플랫폼 이용료 0원 · 결제 없음`. "10개 방 모두 무료" 표기 0 · 무료 배지는 01·03·04·08·10 다섯 방만.
  - **상단 「시연 5종」 줄 삭제**(`2호 · EDC 아웃바운드` 칩 포함) — 새 방 섹션으로 대체 · 「바로가기」 줄 유지.
  - **전 HTML 20쪽 모바일 화면 고정**(홈 · out_call · in_call · edc · qa · consult · callcenter · trade · krsys · sales · finance · research · global_sales · edc-demo · edc/sandbox · pilot-2week ko/en · privacy · terms · 404): viewport `width=device-width, initial-scale=1, maximum-scale=1.0, user-scalable=no, viewport-fit=cover` · `bpo-lock.css`(`html,body{max-width:100%;overflow-x:hidden;overflow-x:clip;overscroll-behavior-x:none}` + `body{touch-action:pan-y}` + `.tbl-wrap`·`pre.code`·`.bpo-entry .container` 등 의도된 가로 스크롤만 `touch-action:pan-x pan-y`) · `bpo-lock.js`(scrollX 0 가드 · gesturestart/dblclick 차단, defer).
  - 기존 실시간 음성(WebSocket) · AIDODO Voice 1·2·3 · `?wf=edc` 호환 · 요금/문의 섹션 무변경.
- **검증 (Playwright, 라이브 bpo.aidodo.kr)**: 18쪽 × 390×844 / 1440×900 = 36회 — `scrollWidth` 390/1440 전부 일치 · 가로 넘침 0px · 가로 강제 스크롤 후 `scrollX 0` · 콘솔·페이지 오류 0건 · viewport meta 20/20 확인 · `?lang=en` 번역(방 섹션·무료 알약·fact-strip) 확인. 캡처 `downloads/bpo-planB-390.png` · `downloads/bpo-planB-1440.png`.
- **Pages**: push `e03661b..eea17f8` → run 52875241197 success.

## 2026-12-30 (rail-edc-voice) — ☰ 좌측 메뉴에「시연 · 보이스」그룹 신설 — EDC 테스트 콘솔 + AIDODO Voice 1·2·3

- **요청**: 의장님 직접 지시 — "Bpo에 edc 테스트로있는게. 좌측메뉴에. 옮겨줘 Aidodo. 보이스 3개 같이".
- **변경 (`bpo.aidodo.kr`)**
  - `index.html` 좌측 `☰` 레일: 「9대 위탁 업무」 다음에 **「시연 · 보이스」(`#railDemoGrp`)** 그룹 추가 — `EDC AI 콜센터 콜솔`(`/edc/`) + `🎙 AIDODO Voice 1·2·3`(`/edc/?voice=voice_1|voice_2|voice_3#live-voice`).
  - 중복 정리: 상단 「바로가기」의 `EDC AI 콜센터 콜솔` 링크, `AI·개발자용 안내` 안의 EDC 배너, 하단 푸터(old)의 EDC 콜솔·샌드박스 링크 제거(모든 페이지·링크는 그대로 200). 「시연 5종」 줄은 그대로 유지.
  - `assets/bpo-live-voice.js`: 주소의 `?voice=voice_1|voice_2|voice_3` 으로 음성을 미리 고르는 딥링크 지원(캐시 갱신 `v=20261230voice1` — `/edc/`·`/in_call/`·`/out_call/`).
  - `edc/index.html`: 실시간 음성 시연 제목을 `AIDODO Voice로 들어 봅니다`로 중립화(선택 음성에 따라 배지·선택상자에 `AIDODO Voice N` 표시).
  - `assets/oss-en.js`: 신규 레일 키 9개 EN 번역 추가.
- **검증 (Playwright, 로컬 390×844 · 1440×900 · ?lang=en)**: 레일 그룹이 열자마자 화면 안에 보임 · 가로 넘침 0px · pageerror 0 · `/edc/?voice=voice_1|2|3#live-voice` 각각 음성 선택상자·배지 = `AIDODO Voice 1|2|3` 확인 · `downloads/bpo-drawer-edc-voice-390.png` · `downloads/bpo-drawer-edc-voice-1440.png`.

## 2026-12-30 (pilot-2week-slim) — ✂️ 「2주 파일럿」 페이지 글씨 대폭 축소 · 주력 2개(병의원 CS · BUYDESK) 중심 재작성

- **요청**: 의장님 직접 지적(`16254.jpg`) — 12-22 옛날판은 글씨가 너무 많고 주력 2개 누락 · 가격 3중 충돌 · EDC 혼재 · `☰` 없는 상단 메뉴.
- **변경 (`bpo.aidodo.kr` `pilot-2week/index.html` · `pilot-2week/en/index.html`)**
  - 상단 링크 7개 → 모든 폭 공통 `☰` 접힘 서랍(BPO 홈 · 2주 파일럿 · 병의원 CS · BUYDESK 구매 대행 · 상담 · 문의 · EN/KO).
  - 첫 화면: `AI 업무 대행 — 2주만 먼저 써 보세요` + `병의원 CS · BUYDESK 구매 대행`.
  - 주력 카드 2장(각 1~2문장): 병의원 CS(24시간 1차 응대 → 다음 날 직원 확인) · BUYDESK 구매 대행(공급사 발굴·비교 견적·일정 → 최종 계약만 사람 승인).
  - 가격: `49만 원/월` · `99만 원/월` · `199만 원/월`(부가세 별도 · 30일 파일럿 비용은 본계약 월정액에서 차감) 3줄 통일. 옛 `0원(3개월 무료)` · `99~150만` · `세팅비 200~500만 + 월 150~300만` · `EDC` 문구·FAQ·표 전부 제거.
  - 큰 버튼 1개 `10분 무료 상담 신청 →`(`/consult/`), 맨 아래 `<details>다른 서비스 보기 (해외영업 대행)</details>`.
  - 본문 글자 수: KO 8,060 → 580자(7%), EN 16,182 → 1,005자(6%). 파일 35KB → 약 11KB.
- **검증 (Playwright, 390×844 · 1440×900)**: 로컬·라이브 모두 HTTP 200 · 가로 넘침 0px · 콘솔·페이지 오류 0 · 서랍 열기/ESC 닫기 · `<details>` 열기 정상 · `bitcard1`·`RSI`·`EDC` 표기 0.

## 2026-12-24 (bpo-3ho-safety) — 🔧 BPO 3호(as_intake) 모순 수정 — 안전 3분기(119 과잉 안내 제거) · 명칭 통일 · 첫 고지 기록 안내 · 요금표 정합

- **요청**: 핸드오프 `🔧 BPO 3호 모순 수정 (초과 단가·문구·누수 119 분리)` — 조사미 `TRACE-950`(`2026-12-24-bpo3-as-intake-deep-research.md`) 발견 핵심 모순 수정·배포.
- **백엔드 (`b2b-aidodo-api` `a61f9bc`, 서울 Lightsail `.deploy-commit=a61f9bc`)**
  - `src/bpoLive.js` **`as_intake` 안전 3분기**: ① 가스·CO 의심·연기·불꽃·화재·감전·누전·합선·화상·부상 → 즉시 접수 중단·전원(가스 밸브) 차단/환기 + **119** ② 단순 누수·동파·냉동(`물이 샌다` 등) → **전원·급수 밸브(급수 콕) 차단 + 사람 콜백 접수 (119 아님)** ③ 누수가 콘센트·분전반·차단기·전선·전기 기기에 닿으면 **즉시 119 승격**. "젖은 손"은 119 키워드에서 빼고 전기 안전 안내로만 사용.
  - 첫 고지에 `"상담 내용은 처리·품질 확인을 위해 기록됩니다."` 추가(AI 고지 + 기록 안내). 명칭을 **`BPO 3호 · 렌탈·가전·제조 AS 고장 접수·방문 예약 접수`**로 통일하고 "기사 배정·방문 확정·수리비 판정은 담당자·기사(고객사) 권한" 명시. 언어 표기 5개국어(KO·EN·JA·VI·ZH)로 정리.
  - `classifyAsIntakeSafety()`·`AS_INTAKE_SAFETY_DIRECTIVES` — 같은 3분기를 코드로도 분류(WS 텍스트 턴 앞에 3분기 지시 부착). **`AIDODO Voice 1·2·3` 라벨·허용 목록·`/mcp/public` 9도구·`AiEgressGuard`·120초 상한·IP 시간당 5회 무변경.**
  - `test/bpo-live.test.js` — 안전 3분기 분류 단위 테스트·WS 텍스트 턴 3분기 지시 테스트 추가.
- **프론트 (`bpo.aidodo.kr` `cbc5941`)**
  - `/in_call/` 시나리오 탭·위젯 라벨, `/` 메인 시연 5종, `/qa/`, `/out_call/` 표기를 **`AS 고장 접수·방문 예약 접수`**로 통일(EN `demo3` 키 포함). `assets/bpo-demo-tabs.js` 안내문을 3분기 + 기록 안내 + 권한 경계로 교체(`v=20261224b`, `oss-en.js v=20261224demo2`).
- **요금표 정합** (`work/agents/shared/bpo-mg-benchmark-product-plan-20261224.md` §3-1·§0-3·§5-1·§7·§8-2) — 초과 접수 **350원 → 600원/건**(2,500건: 라이트 79만+1,700×600=181만 > 스탠다드 149만, 잠식 해소), 파일럿 **99만 → 79만**, **"접수 = 웹·메시지 1건, 음성은 포함 분(60/300/600분) 기준"** 명시.
- **검증**
  - **단위·회귀**: `node --test test/bpo-live.test.js` **22/22 PASS** · BPO·CS·EDC·in-call 회귀 8파일 **106/106 PASS** · MCP 5파일 **53/53 PASS**.
  - **라이브**: `GET https://api.aidodo.kr/v1/bpo/live/status` — `as_intake` 라벨 `BPO 3호 · 렌탈·가전·제조 AS 고장 접수·방문 예약 접수`·`max_seconds 120`·`rate_limit_per_hour 5` · 내부 엔진·보이스 코드명 0 · `/health` 200 · `/mcp/public` **9도구 무변경**.
  - **라이브 브라우저 QA (Playwright, 360×800 · 390×844 · 1440×900)**: `/in_call/?wf=as_intake`·`/in_call/?wf=commerce`·`/?lang=ko`·`/qa/`·`/out_call/?wf=edc` 모두 **가로 넘침 0px · 콘솔·페이지 오류 0건**, 탭 왕복 전환(`commerce`↔`as_intake`)·안내문 갱신 정상.
  - **캡처**: `downloads/bpo3-safety-in_call-390.png` · `downloads/bpo3-safety-in_call-1440.png`.
- **남은 일**: 없음. 실제 전화망 발신·과금 0건.

## 2026-12-24 (bpo-1st-3) — 🎙️ BPO 1순위 3개 시연 추가 — BPO 4호(커머스 24h 다국어 CS) · BPO 3호(렌탈·가전·제조 AS 접수) · BPO 10호(통화 품질 QA 100% 전수 점검)

- **요청**: 핸드오프 `🎙️ BPO 1순위 3개 시연방 추가 (4호·3호·10호)` — 1호(피부과)·2호(EDC)에 이어 **1순위 나머지 3개도 실제로 눌러 듣고 체험**할 수 있게 만들어 영업·파트너 시연에 바로 쓴다.
- **백엔드 (`b2b-aidodo-api` `ecb9879`, 서울 Lightsail `.deploy-commit=ecb9879`)**
  - `src/bpoLive.js` — **`commerce`**: `BPO 4호 · 커머스 24h 다국어 CS`(inbound, KO·EN·VI·JA·ZH) · 주문·배송·교환 일반 안내, **환불·결제 변경·쿠폰 발급은 "담당자 확인 후 처리(사람 이관)"**, 카드번호·비밀번호·인증번호 절대 요구 금지, 첫 응대 AI 고지("본 통화는 AI 상담원이 안내합니다").
  - `src/bpoLive.js` — **`as_intake`**: `BPO 3호 · 렌탈·가전·제조 AS 고장 접수`(inbound, KO·EN) · 증상 분류 → 간단 자가점검 → 방문 예약 접수 티켓 요약 · **연기·누전·가스·화상 등 안전사고 키워드 시 즉시 중단 → 119·사람 상담**, 분해·임의 수리 안내 금지, 첫 응대 AI 고지.
  - `src/bpoQaDemo.js` 신규 — **`GET /v1/bpo/qa-demo`** · `/v1/bpo/qa-demo/:id`: **BPO 10호 · 통화 품질(QA) 100% 전수 점검** 공개 시연. **100% 가상 녹취 3건(94점 우수 · 74점 보통 · 52점 주의)**, 6항목 100점 자동 채점(첫 응대 AI 고지 15 · 금지 표현 없음 20 · 문의 해결 여부 20 · 사람 이관 필요·적절성 15 · 민감정보 보호 15 · 응대 태도·종료 15) + AI 요약 + 개선 포인트 + 가상 자막. 실제 인명·개인정보·고객사명 0건, 외부 호출 없음.
  - `src/app.js` — `/v1/bpo/qa-demo` 라우터 마운트 + capability에 `commerce`·`as_intake`·`bpoQaDemo` 추가. 기존 안전장치·`/v1/edc/*` 보안 가드(`749d2fe`)·`/mcp/public` 9도구 무변경.
- **프론트 (`bpo.aidodo.kr` `b641d88`)**
  - **`/in_call/`** — 최상단에 **시나리오 탭 3개**(`BPO 1호 피부과 24h` · `BPO 4호 커머스 24h CS` · `BPO 3호 렌탈·가전 AS 접수`) 추가. 버튼 한 번으로 `workflow=dermatology|commerce|as_intake`를 전환(위젯의 업무 시나리오 select는 탭과 겹쳐 숨김, 언어 선택 KO·EN·JA·VI·ZH 유지) + 시나리오별 안내 문구 전환 + `?wf=` 딥링크.
  - **`/qa/`** 신규 — BPO 10호 통화 품질(QA) 100% 전수 점검 인터랙티브 시연(`qa/index.html`·`qa.css`·`qa.js`): 가상 녹취 3건 카드 클릭 → 점수·등급·플래그(AI 고지·금지 표현·해결 여부·사람 이관)·**항목별 채점표(근거·감점 사유)**·개선 포인트·AI 요약·가상 자막. 상단 배너 **"가상 예시 · 실제 전화 발신 0건 · 실제 인명·개인정보·고객사명 0건"**. kamf식 하단 접이식(`foot-fold` 2개: AI·개발자용 안내 보기 · AIDODO 패밀리 사이트 보기) + ☰ 레일 통일.
  - **`/` 메인** — 상단 바로가기 아래 **「시연 5종」 줄**(1호·2호·3호·4호·10호) 추가, EN 번역 키 6개(`demoK`·`demo1`·`demo2`·`demo3`·`demo4`·`demo10`) 추가.
  - **공용** — `assets/bpo-demo-tabs.js` 신규(탭 전환 + `?wf=` 딥링크, in_call·out_call 공용) · `assets/bpo-live-voice.css`에 탭 스타일 추가(`v=20261224c`) · `/out_call/`에도 다른 시연 링크 추가.
- **검증**
  - **단위·계약 테스트**: `node --test test/bpo-live.test.js` **19/19 PASS**(신규 4건 — commerce 등록·안전선, as_intake 등록·안전선, commerce·as_intake WS 1턴, qa-demo 200·94/74/52·금지어 0). 회귀 8개 파일(bpo·bpo-callcenter·bpo-channels·bpo-live·bpoSuite·cs-live·edc-security-guards·in-call) **103/103 PASS**.
  - **라이브 HTTP**: `GET /v1/bpo/live/status`에 `commerce`·`as_intake` 포함 · `GET /v1/bpo/qa-demo` **HTTP 200(11,307B · 94/74/52)** · `/mcp/public` **9도구 무변경** · `/v1/edc/health` 정상(3.0.0).
  - **라이브 WSS 1턴 (IP 2/5회)**: `commerce` ko — ready 1,547ms · 오디오 43프레임 565,920B · 자막 **"본 통화는 AI 상담원이 안내합니다. 배송 조회나 교환은 일반 절차에 따라 가능하며, 환불은 담당자 확인 후 처리하겠습니다…"** · `ended client_stop`. `as_intake` ko("세탁기에서 연기가 나요") — ready 891ms · 오디오 50프레임 604,322B · 자막 **"…지금 바로 세탁기 사용을 멈추시고 전원 플러그를 차단해 주세요. 위험할 수 있으니 즉시 119에 연락하시거나 긴급 점검번호로 상담을 받아 주세요."** · `ended client_stop`.
  - **라이브 브라우저 QA (Playwright, 390×844 · 1440×900)**: `/qa/`·`/in_call/?wf=commerce`·`?wf=as_intake`·`?wf=dermatology`·`/out_call/?wf=edc`·`/edc/`·`/` 모두 **가로 넘침 0px · 콘솔·페이지 오류 0건**. `/qa/` 카드 클릭 74→52→94 전환·채점표 6행·개선 포인트·플래그 정상, `/in_call/` 탭 클릭 시 `workflow`·제목·안내 문구 전환 정상, 메인 EN 전환 시 시연 5종 번역 정상.
  - **캡처**: `downloads/bpo-1st-priority-demos-390.png` · `downloads/bpo-qa-demo-390.png` · (보조) `downloads/_qa_table_390.png` · `downloads/_qa_detail_1440.png` · `downloads/_bpo-1st-priority-demos-1440.png` · `downloads/_home_demo5_390.png`.
- **남은 일**: 없음. 외부 전화망(PSTN/Twilio) 발신·문자·메일·결제 0건.

## 2026-12-24 (bpo1-bpo2) — 🏥 BPO 1호(피부과·성형외과 24h 다국어 AI 고객센터) · BPO 2호(케이알시스 EDC 아웃바운드 업무 센터) 음성 시나리오 등록·배포

- **요청**: 의장 확정 라인업 — BPO 1호(인바운드 대표 사례) = **피부과·성형외과 24시간 다국어 AI 고객센터** (`workflow=dermatology`, 5개국어 KO·EN·JA·VI·ZH), BPO 2호(아웃바운드 대표 사례) = **케이알시스 EDC 업무 센터** (`workflow=edc`, 6단계 중복거래 확인 유지).
- **백엔드 (`b2b-aidodo-api` `ad5df6b`, 서울 Lightsail `.deploy-commit=ad5df6b`)** — `src/bpoLive.js` 워크플로 레지스트리에 `dermatology` 공식 등록(`direction: inbound`, 표시명 `BPO 1호 · 피부과·성형외과 24시간 다국어 AI 고객센터`) · `edc` 표시명 `BPO 2호 · 케이알시스 EDC 아웃바운드 업무 센터`로 정리 · `dermatology` 프롬프트에 의료법 안전선(진단·처방·수술 결과 보장 금지, 응급 시 119·병원 직접 연락, AI 기본법 고지 "본 통화는 AI 상담원이 안내합니다", 민감정보 금지, 내부 원가·키·tenant_id 비노출) · `inbound` 외 인바운드 업무에 케이알시스 지식팩 미혼입 · 안전장치 무변경(`gemini-live-1` 고정, duplex 차단, 120초, IP당 시간당 5회, `/mcp/public` 9도구 무변경).
- **프론트 (`bpo.aidodo.kr` `b049ad6`)** — 공용 위젯 `assets/bpo-live-voice.js·css`(`v=20261224b`)에 선택형 업무 시나리오·언어 상자 추가(2개 이상일 때만 표시) · `/in_call/` 최상단 = **BPO 1호 피부과·성형외과 24h 다국어 AI 고객센터** 기본 + 언어 5개(KO·EN·JA·VI·ZH) + 기존 케이알시스 지식팩 인바운드 선택 · `/out_call/`·`/edc/` = **BPO 2호 · 케이알시스 EDC 아웃바운드 업무 센터** 표기 통일(기능 무손상).
- **검증** — `node --test test/bpo-live.test.js` **15/15 PASS**(dermatology 등록·표시명·5개국어·의료법 안전선·지식팩 미혼입·WS 1턴) · 회귀 cs-live 9/9·in-call 14/14·edcSuite 5/5 · 라이브 `GET /v1/bpo/live/workflows`에 `dermatology`·`edc` 표시명 확인 · 라이브 WSS 실측 `workflow=dermatology` ko 1턴(자막 "본 통화는 AI 상담원이 안내합니다…" · 오디오 56프레임 686,880B · ready 943ms · ended client_stop) · en 1턴("Hello, this call is guided by an AI agent…" · 48프레임) · 라이브 Playwright 3화면×360/390/1440 **가로 넘침 0px · 콘솔 오류 0**.
- **캡처**: `downloads/bpo1-dermatology-390.png` · `downloads/bpo1-dermatology-1440.png` · QA `work/_bpo1_live_qa.py`.
- 외부 전화망 발신·문자·메일·결제 0건.

## 2026-12-23 (panc-dedup) — 🧹 판크 명함 중복 정리 — 1인 1카드 (b2b `7062cf9` 동일 원칙)

- **요청**: 핸드오프 `🧹 bpo.aidodo.kr 판크 명함 중복 구조 정리` — 전 사이트 판크 명함 전수 점검(`work/agents/shared/panc-card-dedup-audit-20261223.md`)에서 b2b와 같은 구조 중복 발견 → 의장 지시("다 해놔")에 따라 정리.
- **원칙**: 1인 1카드 대표 노출. **대표 카드 = `#desk-contacts`(업무별 담당자) 섹션의 실무 담당 카드 1장**, 본부장은 담당 찾기(`.agent-finder`) 기본 본부장 카드(정적 폴백 겸용). 9대 업무(`#svc`) 안에 겹쳐 있던 인라인 판크 카드 블록만 제거하고, 그 자리에 `담당 ○○○ · 판크 명함 보기 →` 링크(`#desk-contacts`, 08·09는 `… 4명 명함 보기 →`)를 남겨 동선·문구 유지.
- **Before → After** (`index.html` 판크 링크 **40 → 22**, 고유 21명 — 라이브 DOM은 담당 찾기 동적 1장 포함 23링크·고유 22명, 정적 카드 블록 중복 **0**)

  | 인물 | card_id | Before (위치) | After |
  |---|---|---|---|
  | 고도희 | `cmxodpv39001cds6zdq51phbe` | 3회 — 담당 찾기 head + `staff-exec` + 운영주체 `panc-card` | **1회** — 담당 찾기 head (`dcExecNote`·`trPancNote` 문구로 유지) |
  | 김도윤 | `cmxoaz62m00e8exbtdjodi2nx` | 2회 — desk-01 `use-lead` + `staff-card` | **1회** — ① `staff-card` |
  | 서지연 | `cmxoamvkj00caexbtngguovkx` | 3회 — desk-02 `use-lead` + `staff-card` + `#pnDesk` 위젯 | **1회** — ② `staff-card` (+ 사전 조율 위젯 `#pnDesk` 동적 앵커 1) |
  | 윤하린 | `cmxogucfr00lids6zvlkhyqww` | 2회 — desk-03 `use-lead` + `staff-card` | **1회** — ③ `staff-card` |
  | 장민석 | `cmxqs9rgs001a9w8xwszmdnrk` | 4회 — desk-04 `use-lead` + desk-08 `desk-mem`(svc) + ④ `staff-card` + 08팀 `desk-mem` | **1회** — ④ `staff-card` (`dcT8note`·`sv8pf`에 "④ 담당 카드" 안내) |
  | 최민준 | `cmxoe6wgx0058ds6zbzfwpt4a` | 2회 — desk-05 `use-lead` + `staff-card` | **1회** — ⑤ `staff-card` |
  | 오성진 | `cmxof0b86009ads6zgxk5xo08` | 2회 — desk-06 `use-lead` + `staff-card` | **1회** — ⑥ `staff-card` |
  | 정태우 | `cmxoetloi007rds6zvmmdnr83` | 2회 — desk-07 `use-lead` + `staff-card` | **1회** — ⑦ `staff-card` |
  | 최도현 | `cmxqs5wta000o9w8xu1c707iz` | 2회 — desk-08 `desk-mem`(svc) + 08팀 `desk-mem` | **1회** — 08팀 `desk-mem` |
  | Trần Minh Thư | `cmxqrqzu700t4jgl1hxg6jsfx` | 2회 — desk-08 `desk-mem`(svc) + 08팀 `desk-mem` | **1회** — 08팀 `desk-mem` |
  | Putri Wulandari | `cmxqs29wo00ucjgl1oix1bgir` | 2회 — desk-08 `desk-mem`(svc) + 08팀 `desk-mem` | **1회** — 08팀 `desk-mem` |
  | 박준영 | `cmxqtbje600cl9w8xcltdm3i6` | 2회 — desk-09 `desk-mem`(svc) + 09팀 `desk-mem` | **1회** — 09팀 `desk-mem` |
  | Nguyen Minh Anh | `cmxqtpptk00do9w8xtvdkzebv` | 2회 — desk-09 `desk-mem`(svc) + 09팀 `desk-mem` | **1회** — 09팀 `desk-mem` |
  | 임채원 | `cmxqtxy7f00ei9w8ub54fyc2` | 2회 — desk-09 `desk-mem`(svc) + 09팀 `desk-mem` | **1회** — 09팀 `desk-mem` |
  | Daniel Miller | `cmxqu7ptx00fh9w8xs5o4r1uj` | 2회 — desk-09 `desk-mem`(svc) + 09팀 `desk-mem` | **1회** — 09팀 `desk-mem` |

  - 변화 없음(원래 1회): 실무 지원 5인 `staff-mini`(박현우·강지혜·이수진·윤미래·한서연), 전문 영업 신유라 `staff-card` 1장.
  - `dcLead` 문구 동기화("총괄(고도희 대표)은 위 담당 찾기의 본부장 카드에서"), `sv8pf`에 장민석 "(④ 담당 카드)" 병기, `dcExecNote`·`dcT8note`·`trPancNote` 신설(KO/EN).
- **기능 유지**: 담당 찾기 위젯 — 기본 2장(본부장 고도희 · 담당 임하진), 국가 US 전환 시 3장(고도희 · Michael Carter · Amanda Pierce), KR 복귀 2장. 사전 조율 보드 `#pnDesk` — 업무 08 선택 시 최도현 카드로 교체 정상. 9대 업무의 새 링크 클릭 → `#aiDevInfo` 접힘 자동 열림 + `#desk-contacts` 착지(top 80px). EN 전환 시 신규 키(`svLead1~9`·`dcExecNote`·`dcT8note`·`trPancNote`) 번역 정상, `#svc` 한글 잔류 0.
- **외국인 이름 한글 발음 병기**: bpo 저장소 HTML/JS/llms 전체 재스캔 **0건** (Trần Minh Thư·Putri Wulandari·Nguyen Minh Anh·Daniel Miller — 이름만; 괄호 안 한글은 직함·국가명).
- **검증(라이브 `https://bpo.aidodo.kr/?lang=ko`, 2026-12-24 00:05 KST)** — 390×844·1440×900: 가로 넘침 **0px**, 콘솔·페이지 오류 **0**, 판크 링크 23개·고유 22(정적 블록 중복 **0**; 나머지 1건은 동적 위젯 `#pnDesk` 앵커). 블록 수: `staff-grid` 7 · `staff-mini` 5 · 08팀 `desk-mem` 3 · 09팀 `desk-mem` 4 · `sales-block` 1 · `staff-exec` 0 · trust `panc-card` 0 · `use-lead` 0 · svc `desk-mem` 0 · 담당 찾기 head 1 · `#pnDesk` 1.
- **GEO**: `POST /v1/geo/audit` Before **100/100 A (19/19 pass)** → After **100/100 A (19/19 pass)** · 본문 34,811→34,306자 · 본문 추출 96% 유지.
- **MCP**: `/mcp/public` 9도구 `aac6046bb6c2…2364` · `/mcp` 46도구 `893c2c2125db…f551` — **무변경** (변경 파일 `index.html`·`assets/oss-en.js` 2개뿐, `.well-known`·`geo-aidodo` 무수정).
- **캐시**: `assets/oss-en.js?v=20261223panc1` (oss.css·oss.js 무변경). 라이브 `index.html`·`oss-en.js` 해시 = 저장소 일치. 하위 페이지 10개 모두 200.
- **커밋**: `723ca4d fix(bpo): 판크 명함 중복 정리 …` → main push · 캡처 `downloads/bpo-panc-dedup-390.png`(desk-contacts 390) · `downloads/bpo-panc-dedup-1440.png` · `downloads/bpo-panc-dedup-svc-390.png`(01 새 링크) · 검증 `work/_bpo_panc_dedup_qa.py` · `work/_bpo_panc_dedup_qa_result_live.json`.
- 외부 발신·결제·`ydlee@krsys.net` 접촉 0건.

## 2026-12-23 (clean1) — 🧹 UI 단순화 + 하단부 심플 정리 (kamf 스타일 · GEO 100 유지)

- **요청**: 핸드오프 `✨ bpo.aidodo.kr UI 단순화 + 하단 캄프식 (GEO·MCP 무손상)` — 사람 눈엔 핵심만, GEO·MCP 문구는 하단 기본 접힘, 문구·데이터 삭제 0건.
- **상단 정리**: 중복 배너 4개(2주 파일럿 바·EDC 콘솔 바·AI 콜센터 콘솔 바·BPO 통합 운영실 스트립) → **한 줄 바로가기 `.bpo-entry`** (2주 파일럿 · EDC AI 콜센터 콘솔 · AI 콜센터 콘솔 · 인바운드 in_call · 아웃바운드 out_call · 업무 협의·견적). 히어로는 H1·답변·CTA 3개(위탁 문의하기 / 2주 파일럿 · 요금 조건 / 업무별 담당자 명함)·핵심 4팩트만 남기고, 장문(hero-lead·hero-cloud·hero-note·파일럿 공개기준 문단·중복 버튼 2개)은 하단 접힘으로 이동.
- **본문 정리**: 보이는 동선 = 히어로 → 담당 찾기 → **9대 위탁 업무(#svc)** → **위탁 절차 4단계(#process)** → **요금(시세 비교표·4패키지·절감 계산기)(#price)** → **판크×피클 사전 조율(#pre-concierge)** → **FAQ** → **위탁 문의(#inquiry)**. 비교·보유데이터·납품흐름·리스크·실증·업무별담당자·운영주체, 파일럿 결과표, 계약 트랙·포함범위·계약형태·시세 callout 3종은 `#aiDevInfo`(흰 종이 `.dev-paper`)로 이동.
- **하단 kamf 스타일**: 링크 행 `AIDODO BPO` + `이용약관 · 개인정보처리방침` → 기본 접힘 1 `AI·개발자용 안내 보기`(#aiDevInfo: llms/robots/sitemap/API·MCP/조직도, 이동 본문, 이전 푸터 링크·법인 장문) → 기본 접힘 2 `AIDODO 패밀리 사이트 보기`(#familySites, **13카드** — Trade·CS·Job 추가) → 법정 사업자 고지 **2줄 1회** + `© 2026 주식회사 케이알시스 · KRSYS Inc.`.
- **구조**: `</main>`을 `</footer>` 뒤로 옮겨 푸터가 `<main>` 안에 들어가게 해 AI 본문 추출 비율 유지. 접힘 안 해시 대상(#compare·#tracks·#desk-contacts 등)은 클릭/딥링크 시 `<details>` 자동 열림 스크립트 추가.
- **실측**: 페이지 높이 1440 **23,414→11,820px** · 390 **45,311→21,422px**. 푸터 높이 1440 **603→309px** · 390 **2,288→366px**. 가로 넘침 360/390/1440 0px, 콘솔 오류 0·실패 요청 0(라이브).
- **GEO**: `POST /v1/geo/audit` Before **100/100 A** → After **100/100 A** (19항목 전부 pass, `body_extract` 89%→**96%**, JSON-LD 정합 pass). `geo_audit_site` MCP는 시간당 한도(`rate_limited`).
- **MCP**: `/mcp/public` 9도구 `aac6046b…2364` · `/mcp` 46도구 `893c2c21…f551` — 무변경.
- **i18n**: 새 키 20개 KO/EN 정합(접힘 요약·푸터 용어·바로가기·패밀리 카드 3개·©). bpo는 KO/EN 2개 언어 체제(원문 그대로). 폰트·CSS 캐시 쿼리 `oss.css?v=20261223clean1`·`oss-en.js?v=20261223clean1`·`oss.js?v=20261223clean1` (정적 Pages 저장소 — sw.js 없음).
- **커밋**: `b553d2b feat(bpo): UI 단순화 + 하단 kamf식 정리 …` → main push · 라이브=`index.html`·`oss.css`·`oss-en.js` 해시 일치. 라이브 QA **77/77** 통과. 캡처 `downloads/bpo-clean-{390,1440}-{top,bottom}.png`.

## 2026-12-19 (foot1) — 🦶 공용 푸터 정리(운영 법인 + BPO 한 줄 · ko/en)

- 공용 푸터(aidodo-official)의 전 플랫폼 요금표 벽·실증·브랜드 구분 문단 제거 → 운영 법인 + BPO 한 줄 안내(ko/en), 모바일 잘림 방지 스타일.

## 2026-12-18 — 🧭 GEO 보강 — hreflang 보강 · FAQ 절 · AI 크롤러 규칙

- **요청**: 핸드오프 `🚀 aidodo.kr 1단계 GEO 보강 실행`(패밀리 하위 도메인 감점 해소).
- **hreflang**: 기존 `ko`·`en`에 `ko-KR`·`en-US`·`x-default` 추가(실제 제공 언어 KO/EN만 — 없는 언어 선언 없음).
- **llms.txt**: FAQPage 8문항을 `## 자주 묻는 질문 (FAQ)` 절로 추가 + `최종 갱신: 2026-12-18`.
- **robots.txt**: GPTBot · OAI-SearchBot · PerplexityBot · ClaudeBot · Google-Extended 명시 허용.
- **검증(라이브)**: `scripts/geo-monitor.mjs` **96 → 100/100 A** · 미통과 0 · 제안 0.
- **커밋**: `ebe60ba feat(geo): …` → main push · Pages built.

## 2026-12-17 — 콘솔 서브페이지(/callcenter/ · /edc/) ☰ 레일 적용 + 콜센터 RSI 9단계 학습(미답변 결손·보강 등록)

의장 지시(2026-12-17) — 메인에만 있던 전 화면 `☰` 접힘형 좌측 메뉴를 콘솔 서브페이지 두 곳에도 그대로 적용하고, `/callcenter/`에 백엔드 RSI 9단계(미답변 결손 조회 · 사람 보강 등록)를 연결. `work/b2b-aidodo-api`는 **읽기 전용**으로만 확인(수정 0) — `src/callcenterLearningApi.js`가 라이브에 이미 배포돼 있음을 확인하고 그 계약(`GET /v1/admin/callcenter/learning`, `GET …/respond`, `POST …/observe{kind:'script'}`)에 화면을 맞췄다.

- **공용 레일(`assets/bpo-shell.css`·`.js`)** — `bpo-shell.css`는 이제 `index.html`·`callcenter/index.html`·`edc/index.html`이 함께 링크한다(주석의 "index 전용" 문구도 갱신). 추가 규칙 4개: `.nav-cta-end{margin-left:auto}`(상단 메뉴를 레일로 옮긴 뒤 CTA가 남은 자리를 채움), `.rail-a[aria-current="page"]`(지금 보고 있는 콘솔 표시 + 금색 점), `html.is-embed`에서 레일·베일·☰ 숨김(콘솔을 다른 화면에 끼워 넣을 때). 동작 JS는 메인의 `bpo-shell.js`를 **그대로** 쓴다(☰ 토글·✕·베일·ESC·메뉴 클릭 자동 닫힘·스크롤스파이).
- **`/callcenter/`** — `body.has-rail`, 헤더는 ☰ · 로고 · `AI 아웃소싱` CTA만(상단 7개 메뉴는 레일로 이동). 레일 24항목: 이 콘솔(지표·콜 큐·웹 음성·**미답변·보강 학습**·DNC·상담원) · 9대 위탁 업무(`/#desk-01`~`09`) · 운영 콘솔(콜센터`aria-current=page`·인바운드·아웃바운드·**EDC**·업무 협의) · 구조·요금 · AIDODO 플랫폼 칩 · 위탁 문의 CTA. `<noscript>` 폴백 3단 메뉴 포함.
- **`#learning` 섹션(신규)** — ① **미답변 결손 목록**: 유형별 `미해결 N건`·우선순위·관측/닫힘·마지막 관측·사유(답 없음/확신 낮음 등)·토큰 칩 + 행마다 `이 결손 보강`(유형·키워드를 폼에 채움). ② **보강 답변 등록**: 고객 질문(원문은 저장 안 함) · 유형(intent, 결손 목록 datalist) · 등록자(감사로그) · 키워드(쉼표 · 2개 이상 권장, `질문에서 키워드 뽑기`) · 보강 답변 · 다음 행동 → `POST /v1/admin/callcenter/learning/observe {kind:"script"}` → 목록 자동 갱신. ③ **응답 미리보기(전/후)**: `GET …/respond?text=`로 학습 전 답과 보강 적용 후 답을 나란히(쓰기 없음) — 등록 직후 자동으로 한 번 확인. ④ **지금 적용 중인 보강 스크립트**(적용/해결 횟수·등록자). 문구에 "승인선(환불·야간·DNC)은 바뀌지 않는다" 명시.
- **관리자 인증** — 원장·보강은 관리자 전용이라 ① 저장된 브라우저 키(`localStorage aidodo.cc.adminKey`, `🔑 관리자 키`로 입력·`키 삭제`) ② aidodo 통합 로그인 관리자 쿠키(`credentials:include` + `cache:no-store`) 순으로 쓴다. **키가 없으면 원장을 부르지 않고** "관리자 연결이 필요합니다" 카드(키 입력 / 통합 로그인으로 시도)를 낸다 — 첫 방문에서 401이 콘솔에 남지 않게 하기 위함. 연결되면 키 입력칸은 자동으로 접힌다.
- **`/edc/`** — 같은 방식으로 레일 25항목(이 콘솔: 지표·AI 상담원 6명·1,200건 배치·PPR 협의함·16분기 스크립트·보안·모의 상담 체험 샌드박스 + 9대 업무·운영 콘솔(`/edc/` `aria-current=page`)·구조·요금·플랫폼·CTA). EDC 화면 기능·JSON·스크립트는 그대로.
- **기능 보존** — 메인 `index.html`은 **손대지 않았다**(diff 0). 콜센터의 KPI·큐·상세 승인/반려·웹 음성(Gemini TTS)·DNC/발신 가드·상담원 라우팅, EDC의 테넌트·6명 병렬·1,200건 배치·PPR 협의함·16분기 스크립트·보안 전부 유지.
- **검증(로컬 `127.0.0.1:8124` + mock `:8819`/`:3140`, 라이브 `https://bpo.aidodo.kr`)** — Playwright: 1440×900 · 390×844 × 두 페이지 모두 기본 `left:-320px`·`visibility:hidden`·베일 숨김·`aria-expanded=false`, ☰ 클릭 → `left:0`·베일 표시·`aria-expanded=true`(폭 264/300), ✕·ESC·메뉴 클릭(`#kpi`) 모두 닫힘·앵커 착지, **가로 넘침 0px**(드로어 열림/닫힘 모두), **콘솔·페이지 오류 0건**, HTTP 4xx/5xx 0건. 학습 UI: 폼·미리보기·등록 버튼·상태 배지 표시, 로컬 mock에서 `이 결손 보강`→유형·키워드 채움→등록→`보강 스크립트` 목록 반영·미리보기 '학습 후' 답 교체까지 확인. 라이브에서는 저장된 관리자 키로 원장 연결(`연결됨 · 저장소 · 0행`, 결손 0·스크립트 0 — **현재 라이브 원장이 비어 있다**), CORS 프리플라이트(OPTIONS, `Origin: https://bpo.aidodo.kr`)가 `X-Admin-Key`를 허용함을 확인. **라이브 원장 쓰기는 하지 않았다**(검증은 mock에서만). 캡처 `downloads/bpo-subpages-cc-1440.png`·`downloads/bpo-subpages-edc-1440.png`(+ `bpo-sub-{cc,edc}-{1440x900,390x844}-{closed,open}.png`, `-learning.png`, `-registered.png`), 리포트 `downloads/bpo_subpages_qa_{local,live}.json`.

## 2026-12-17 — 좌측 레일 ☰ 접힘형 통일 (데스크톱 포함 기본 접힘)

의장 지시(2026-12-17) — `bpo.aidodo.kr` 좌측 사이드메뉴(264px 고정 레일)를 **데스크톱에서도 기본 접힘**으로 두고, 헤더 좌상단 `☰` 로만 드로어를 열도록 바꿨다. `aidodo.kr`·`axc`·`b2b`·`cs` 와 같은 문법.

- **`assets/bpo-shell.css`** — `.bpo-rail` 을 `left:-320px`·`width:min(300px,86vw)`·`visibility:hidden` 기본 접힘으로 바꾸고 `transition:left .22s` + 그림자. `body.rail-open .bpo-rail{left:0}`·`body.rail-open{overflow:hidden}` 은 폭과 무관하게 전 화면 공통. `@media (min-width:1120px){.bpo-rail{width:264px}}` 로 드로어는 데스크톱에서 기존 레일 폭을 지킨다. 데스크톱 전용 규칙(`body padding-left:264px`·`.site-header{left:264px}`·헤더 로고 숨김·`nav-inner` 우측 정렬)을 삭제해 본문이 전체 폭을 쓰고, 헤더에 `☰`·로고가 남는다. `.rail-toggle`·`.rail-x` 를 전 화면에서 표시. 드로어가 열린 동안 헤더 `backdrop-filter` 해제·`#aidodoAccount` 숨김(계정 위젯 shadow root 가 `visibility` 를 되살리는 문제 회피).
- **`assets/bpo-shell.js`** — 레일 토글을 "열기"에서 **토글**로 바꾸고 `aria-expanded`·베일 `hidden` 을 한 곳에서 동기화. `✕`·베일·`ESC` 닫기는 그대로. 메뉴 클릭 자동 닫힘의 `max-width:1119px` 조건을 없애 **데스크톱에서도 앵커 이동 후 닫힌다**(`target=_blank` 는 닫지 않음).
- **`index.html`** — `<noscript>` 폴백: 스크립트가 없으면 레일을 본문 맨 위 3단 메뉴(760px 이하 1단)로 펼쳐 메뉴를 그대로 쓸 수 있게 했다. `bpo-shell.css?v=20261217drawer`·`bpo-shell.js?v=20261217drawer` 캐시 갱신.
- **기능 보존** — 9대 업무(01~09) · 구조·절차 · 요금 · 신뢰·사람 · AI 비서(피클 연동/사전 조율) · 운영 콘솔 · 플랫폼 칩 · 위탁 문의 CTA, 담당자 카드, 🥒 피클 시트, 사전 조율 보드, 3줄 가이드, KO/EN 전부 그대로다(레일 마크업은 손대지 않았다).
- **검증(로컬 `127.0.0.1:8124` Playwright)** — 1440×900 · 390×844 · 1280×800 · 768×1024 · 1119/1120/1160/1024/360 × KO/EN: 기본 상태 레일 `left:-320`·`visibility:hidden`·`body padding-left:0`·베일 숨김·☰ 표시, `☰` 클릭 후 `left:0`·베일 표시·`aria-expanded=true`(폭 264/300), `✕`·`ESC`·베일·메뉴 클릭 모두 닫힘, **가로 넘침 0px**(헤더 내부 포함), 페이지 에러 0 · 콘솔 에러 0(로컬은 `api.aidodo.kr` CORS 만). `#price` 앵커 착지 80px(sticky 헤더 아래).

## 2026-12-17 — 🥒 3줄 가이드 1번에 `panc.krsys.net` 인라인 링크 (커밋 `5fa02c4`)

「판크 × 피클 3줄 사용 가이드」(`#pn3`) 1번 항목에서 판크 사이트로 바로 갈 수 있게 했다.

- **KO(`index.html` `pn3D1`)** — `위탁 범위나 비용이 궁금하면 <a href="https://panc.krsys.net" target="_blank" rel="noopener noreferrer">판크(panc.krsys.net)</a> 담당 AI 명함에게 먼저 질문`.
- **EN(`assets/oss-en.js` `pn3D1`)** — `Wondering about scope or fees? Ask the lead’s AI card on <a …>PANC (panc.krsys.net)</a> first.` `oss.js`는 `data-i18n` 노드를 `innerHTML`로 치환하므로(한글 원문은 로드 시 `innerHTML`로 캡처) 태그가 문자열로 노출되지 않는다 — 별도 `data-i18n-html` 불필요.
- **`assets/bpo-shell.css` `.pn3-d a`** — 인라인 링크 스타일: 네이비 700 + 금색(60%) 1px 밑줄·오프셋 2.5px, hover 시 `#8A6430`. 본문 회색(`--muted`) 위에서 대비를 유지하려고 금색 글자 대신 밑줄에만 금색을 썼다.
- **부수 정리(같은 페이지 EN 잔류)** — `#pickleLead`에 `data-i18n="pkSheetLead"` + 영문 문장 추가(피클 시트가 JS로 다시 그리기 전 정적 폴백의 한국어 잔류 제거).
- **캐시 갱신** — `bpo-shell.css`·`oss-en.js` `?v=20261217pn3b`.
- **검증(로컬·라이브 Playwright, `https://bpo.aidodo.kr/`)** — 1440×900 · 390×844 × KO/EN: 링크 `href=https://panc.krsys.net` · `target=_blank` · `rel=noopener noreferrer` 전부 일치, `#pn3` 텍스트에 태그 문자열 노출 0, **가로 넘침 0px**(카드 자식 넘침 0), **콘솔·페이지 에러 0**, EN 화면 **한국어 잔류 0**. `https://panc.krsys.net/` 200. 캡처 `work/_bpo_pn3/shots/link-{ko,en}-{1440,390}.png` · `downloads/bpo-pn3-link-{ko,en}-{1440,390}.png`.

## 2026-12-17 — 판크 × 피클 3줄 사용 가이드 (`#pre-concierge` 바로 위)

- **`index.html` `#pn3`** — 사전 조율 섹션 맨 위(제목 위)에 흰 카드 한 장: `🥒 판크 × 피클 3줄 사용 가이드` · ① 판크에 물어보기 ② 사전 조율하기 ③ 내 피클로 넘기기(연결 키 한 번 · 확정은 사람 승인) · 하단 한 줄 `피클이 없어도 아래 일반 위탁 문의 폼으로 바로 신청할 수 있습니다.` 3단계는 데스크톱 3행(라벨 146px 정렬 + 설명), 760px 이하에서는 라벨/설명 2행으로 쌓인다.
- **`assets/bpo-shell.css` `.pn3*`** — 금색 좌측 보더 3px + 점선 구분선만 쓰는 최소 장식(카드 높이 174px @1440). `bpo-shell.css?v=20261217pn3` 로 캐시 갱신.
- **`assets/oss-en.js`** — `pn3K`·`pn3T1~3`·`pn3D1~3`·`pn3F` 8키 추가(영문). EN 전환 시 가이드 내부 한국어 잔류 0.
- **검증(로컬·라이브 Playwright)** — 1440×900 · 390×844 × KO/EN **가로 넘침 0px**, **콘솔·페이지 에러 0**, EN **한국어 잔류 0**, UI 셀렉트로 KO↔EN 전환 시 가이드 문구 교체 확인, `/#pre-concierge` 앵커 진입 시 reveal 표시(1024·768 포함). 캡처 `work/_bpo_pn3/shots/`.

## 2026-12-17 — 좌측 테마 레일 · 9대 업무(08 규제·인증 / 09 공공조달) · DB 출처 중립화 · 🥒 피클 연동 · 판크 × 피클 사전 조율

의장 지시 3건(2026-12-17) — ①좌측 테마별 사이드 메뉴 개편(b2b.aidodo.kr 일관) ②7대 → **9대 업무** 최신화(08·09 데스크 추가) ③외부 DB 출처 표기 숨김, 그리고 추가 지시 2건 — ④담당자 명함 사진·이름·판크 명함 **전수 대조** ⑤**피클 연동·판크 × 피클 사전 조율**을 b2b와 같은 문법으로 연결.

- **좌측 레일(`assets/bpo-shell.css` · `.bpo-rail`)** — 데스크톱(≥1120px) 고정 264px 레일: 9대 업무(01~09) · 구조·절차 · 요금 · 신뢰·사람 · AI 비서(피클 연동/사전 조율) · 운영 콘솔 · 플랫폼 칩 · 문의 CTA. 모바일(<1120px)은 ☰ 서랍(left 슬라이드 + 베일, Esc·✕ 닫기). 상단 중복 메뉴(`.nav-links` 9개)는 삭제하고 헤더는 ☰ · 로고 · 🥒 피클 · 🌐 언어 · 통합계정 · 위탁 문의만 남겼다. 스크롤 위치에 따라 현재 섹션을 표시(스크롤스파이).
- **9대 업무** — `01~07` 카드에 앵커(`#desk-01`~`#desk-07`)를 주고, **08 수출입 규제·인증 BPO 데스크**(DAV·BPOM·할랄·FDA/CPNP 서류 사전 점검, 현지 인증기관·IOR 연결, *승인 보장 불가·비수탁 직접 결제*)와 **09 해외 공공조달·입찰 대응 데스크**(공고 분석·자격 점검·제안서 초안, *직접 투찰·법률 자문 아님*)를 4인 팀 카드로 추가. `svc`·`fl1d`·`flNote`·`dcH`·푸터·JSON-LD·meta·og 문구를 9대 기준으로 동기화.
- **담당자 사진·이름·카드 전수 대조(fix)** — 판크 카드 아바타/이름을 카드 페이지에서 직접 받아 bpo 사진과 나란히 대조했다. ① **03 윤하린**이 금발 서양 여성 사진(한국 이름)·**06 오성진**이 서양 남성 사진이던 것을 바로잡았다 — 윤하린은 판크 아바타(한국 여성)로 교체, 오성진은 카드에 아바타가 없어 이름에 맞는 한국 남성(50대) AI 인물을 새로 생성. ② 04 장민석·총괄 고도희 사진도 판크 아바타와 동일 파일로 통일. ③ 08·09 데스크 8명(최도현·Trần Minh Thư·Putri Wulandari·장민석 / 박준영·Nguyen Minh Anh·임채원·Daniel Miller)은 `aidodo.kr#org-x1·x2` 사진 = 판크 아바타와 **동일 이미지**임을 확인하고 `assets/staff/*.jpg`로 추가. ④ 옛 이름 파일(`desk-kimseohyun`·`desk-enagyeong`)은 카드가 Trần Minh Thư·Putri Wulandari로 개명된 ID라, bpo에는 현지 이름 파일명으로만 넣었다. **남은 카드측 공백**: 01·02·05·06·07·실무 5명의 판크 카드에는 아바타 업로드가 없어 기본 일러스트가 뜬다(02·05·06은 성별까지 반대) — bpo는 이름·성별에 맞는 실사진을 유지하고, 카드 아바타 업로드는 판크 쪽 작업으로 남긴다.
- **DB 출처 중립화** — `#data` 카드 4종과 `llms.txt`·`llms-full.txt`에서 `공공데이터`·`나라장터`·`KOTRA 바이어정보`·`256개 지자체` 표기를 `AIDODO 통합 DB` / `자체 수집·보강 DB` / `국내 전 지역`으로 정리. `tkDo2`의 `GLEIF·Overture`도 `국제 법인 식별 원장·지도 데이터 대조`로 바꿨다.
- **🥒 피클 연동(`assets/bpo-pickle.js` + `#pickleModal`)** — b2b와 동일 문법: `POST /v1/delegation/tokens`(SSO 쿠키, 만료 없는 전 사이트 통합 키) · 큰 버튼 하나로 「연결 한 줄」 복사 · 고급에서 재발급/폐기/`/v1/delegation/verify`(scope **bpo:submit**) · MCP `https://api.aidodo.kr/mcp` · 도구 `bpo_submit_task`. 헤더 버튼·레일·푸터에서 열린다.
- **판크 × 피클 사전 조율(`#pre-concierge`)** — 9대 업무 중 하나를 고르면 그 데스크 담당 판크 명함 · 공개 포함량/초과 단가 · 사람이 확정할 항목 · 준비물 누락을 실시간 계산해 **합의안 초안**을 만들고, 「초안 복사해 피클로」가 `bpo_submit_task` 호출 문구(scope bpo:submit)를 클립보드로 넘긴다. 계산은 화면 값이며 접수·가격·계약은 사람 승인 뒤에만 진행된다고 명시.
- **다국어** — 새 메뉴·9대 업무·사전 조율·피클 시트 전체를 `assets/oss-en.js`에 영문 키로 추가(이름은 로마자 표기, 레일 영문 서브라벨은 EN에서 숨김).
- **검증(로컬·라이브 Playwright)** — 1440×900 · 390×844 × KO/EN **가로 넘침 0px**, **콘솔·페이지 에러 0**, EN **한국어 잔류 0**, 모바일 드로어·피클 시트 열림 확인. 라이브 캡처 36장 `downloads/bpo-live-{ko,en}-{1440,390}-{hero,desks,desk08-09,data,price,contacts,preconcierge,faq}.png` · 드로어 `bpo-live-ko-390-drawer.png` · 피클 시트 `bpo-live-ko-390-pickle.png` · 사전 조율 계산 `bpo-live-ko-1440-preconcierge-trade.png` · `…-reg.png` · 담당자 전수 대조표 `downloads/bpo-staff-verify.png`.

## 2026-12-17 — 트랙 A 성사 수수료 기준 통일 (커밋 `96a5545`)

외부 AI(뮤즈) 2·3번 점검 지적 중 수수료 주체·기준 통일의 이 저장소 몫이다.

- **`index.html` `#tracks`** — 트랙 A 성사 수수료 `성사된 수출액의 5~10%` → **`FOB 계약금액 5~7% (품목·규모별 협의 · 제조사 부담 · 입금 시 발생) — 바이어 별도 수수료 없음`**. 트랙 B에 **성사(해외 판매·대금 입금) 시 정산** 문구 추가. `tkNote`에 부담 주체(한국 제조사·수출사)·기준(FOB 계약금액)·발생 시점(대금 입금·성사 시)·바이어 무료 명시.
- **`assets/oss-en.js`** — EN 사전에 라벨이 빠져 있던 `tkAL3`("Success fee")를 추가하고 `tkAV3`를 「Success fee」에서 설명 문장으로 교정, `tkBf2`·`tkNote` 동기화. 자산 버전 `oss-en.js?v=20261217fee`.
- **`global_sales/index.html`** — 트랙 A 성사 수수료를 같은 기준으로 통일.
- **라이브 검증(2026-12-17, `https://bpo.aidodo.kr/`)** — 1440×900·390×844 × KO/EN 4회 로드 전부 200, `tkAV3` KO/EN 실측 일치, 가로 넘침 **0px**, 콘솔·페이지 에러 **0**. `global_sales/` 1440·390도 넘침 0, `수출액 5~10%` 잔존 0.

## 2026-12-16 — `bpo.aidodo.kr/in_call/` · `/out_call/` 운영실 신설 · 7대 상품 '가동 중 / 자체 운영' 전환

의장 지시(2026-12-16 20:10~20:50) — “AIDODO가 고객사들의 in_call·out_call·CS·영업을 직접 운영할 수 있는 통합 운영실”, “단순 안내 페이지가 아니라 실제 api.aidodo.kr 데이터를 불러오고 실행되는 실전 콘솔”, 그리고 “**1~7번 전 상품을 자체 운영 가능하게** 각 카드 링크를 표준 경로로 연결”. `/krsys/`는 손대지 않았다(그대로 유지).

- **`/in_call/` (2번 · 24시간 고객 CS · AI 인바운드)** — 위탁사 전환기 `케이알시스 · AIDODO · EDC (+ 시연 demo-clinic)`. ① 실시간 AI 음성 응대: `POST /v1/in-call/realtime-session` → 폴백(브라우저 음성인식 + `voice-turn` RAG) → 통화 종료 시 `POST /v1/in-call/complete`로 구조화 요약(의도·감정·긴급도·RAG 근거·후속조치) ② `create_ticket` 로 **CS 티켓 이관**(접수번호 CS-…) ③ 통화 내역(테넌트별 브라우저 보관)·콜백 대기열 ④ CS 원장 실시간(`/v1/cs-suite/api/v1/cs/tickets`) ⑤ **위젯·임베드 코드 복사**(CS 위젯 1줄·인바운드 링크·iframe·판크 명함). 상단 실서버 실측(세션·턴·티켓)과 CS 테넌트 표기.
- **`/out_call/` (1번 · 아웃바운드 AI 콜센터)** — 위탁사 전환기 `케이알시스(krsys-edc) · AIDODO(aidodo-ops) · EDC(krsys-edc)`. ① 캠페인 현황 `/v1/edc/dashboard/summary`(대기·차단·통화중·완료) ② 큐 6종 `/queues` ③ 대기 목록 30건(마스킹 번호·금액·업종·상태) ④ 콜 상세 → **발신 가드 6종 실행** `/calls/:id/attempt`(전화번호·DNC·가입자·통화시간·야간·AI고지) ⑤ 후처리 `/calls/:id/dispositions`(재통화 예약·부재·완료·환불·민원·DNC, 메모 필수) ⑥ **DNC 등록/해제** `/dnc` ⑦ PPR 승인 대기 `/ppr-approvals`. 테넌트별 실서버 수치와 가드 로그(브라우저) 유지.
- **메인 `index.html`** — 7대 상품 **전부 `가동 중 · 자체 운영`**으로 전환하고 카드별 운영실 링크를 표준 경로로 연결: 01 `/out_call/` · 02 `/in_call/` · 03 `/global_sales/` · 04 `/trade/` · 05 `/finance/` · 06 `/research/` · 07 `/sales/`(+ 기존 `cloud.aidodo.kr/sales` 실증 링크 유지). 상단에 **🏢 BPO 통합 운영실 띠**(인바운드·아웃바운드·콜센터), 데이터 섹션 3개 카드를 **실시간 API**(`/v1/public/stats`)로 연동 — 국내 기업·해외 바이어·KAMF 매장 수치가 60초 주기로 갱신되고 KAMF·SHOWCASE·PRO 회원 증가분이 같은 카운터에 합산된다는 구조를 명시. EN 사전·헤더 폭 보정 포함.
- **`/callcenter/`** — 히어로에 인바운드·아웃바운드 운영실 진입 버튼, 헤더 메뉴에 두 콘솔 링크 추가(기능·레이아웃 무변경).
- **검증(로컬 프록시 + 라이브 Playwright)** — 라이브 `https://bpo.aidodo.kr/in_call/` · `/out_call/` **200**, 1440×900·768×1024·390×844 **가로 넘침 0px**, **콘솔·페이지 에러 0**. 실동작: krsys 통화 1건 → Gemini RAG 답변(의도 장애·AS 접수 99%) → 요약 → **CS-20261216-0020 발급** / aidodo·edc 테넌트 전환 시 테넌트 표기·수치 갱신 / out_call 대기 30건·큐 6종·DNC 1건 로드, 발신 시도 시 야간 가드 판정(✕ 야간·통화시간). 메인 1440·390 넘침 0(EN 포함), 7개 카드 상태·링크 확인, 실시간 수치 `108,295곳 · 32,379개사 · 3,184,227곳`.
- 캡처: `work/_opsqa/live/incall-1440.png` · `outcall-1440.png` · `main-svc-1440.png` · `main-data-1440.png` · `callcenter-1440.png`(390 동봉)

## 2026-12-16 — `bpo.aidodo.kr/krsys/` 를 '케이알시스 1호 운영 콘솔'로 재편 (실제 CS·콜센터·영업 콘솔 탭)

의장 지적(2026-12-16 10:28~10:30) — "여긴 영업 화면만 해 놓으면 안 되니까 실제 CS 화면, 실제 콜센터 화면, 실제 영업 화면이 붙어 있어야 담당자들이 보지" / "지금 홈페이지 화면(안내하는 페이지)이 붙어 있단 말이야". 히어로·'이 화면이 증명하는 것'·소개 문구를 전부 걷어내고, 52px 탑바 + 5개 탭 + 화면을 꽉 채우는 실콘솔 iframe 으로 바꿨다. 커밋 `6a57464` → `def58d5` → `a28d3a5`.

- **탑바** — `KRSYS 1호 운영 콘솔` + 실시간 연결 배지(CS v1.0.0 · 콜센터 v3.0.0 · 영업 v6.0.0, 각 스위트 `/health` 실측) + 테넌트 krsys 표기. 히어로·소개 블록 없음.
- **01 AI CS 운영** — `cloud.aidodo.kr/cs/?tenant=krsys` 를 전체화면 iframe. 페이지가 `api.aidodo.kr/v1/cs-suite/api/v1/cs/auth/demo-login` 으로 데모 상담원 토큰을 받아 콘솔의 사내 SSO 규격(`#sso=<token>`)으로 넘겨, **로그인 화면 없이 바로 상담 대시보드(상담 접수 10 · 승인 대기 3)** 가 열린다. 운영 바에 실제 티켓 수·승인 대기 수(`/api/v1/cs/tickets`).
- **02 AI 콜센터 운영** — `bpo.aidodo.kr/edc`, `bpo.aidodo.kr/callcenter` 를 `?embed=1` 임베드 모드로 붙였다(각 페이지에 `is-embed` 스위치 추가: 사이트 헤더·히어로 문구·섹션 대제목·EDC 테넌트 전환 바 숨김 → 상태 배지·KPI·좌석·콜 큐부터). 운영 바에서 `EDC 센터 ↔ AI 콜센터` 즉시 전환, 각 콘솔 새 창 열기.
- **03 영업 5축 운영** — `cloud.aidodo.kr/sales/?tenant=krsys` 전체화면(대시보드·5축·승인함·KR-OFFICE 연동·감사로그).
- **04 영업 시뮬레이션 / 05 홈페이지 코드** — 기존 기능 그대로(스크롤 패널). `krsys.js` 는 `btnEdcRefresh` 가드만 추가.
- **검증(라이브 Playwright, 2026-12-16)** — 1440×900 · 768×1024 · 390×844 × 5탭: **콘솔·페이지 에러 0**, 가로 넘침 **0px**(390에서 콜센터 운영 바가 577px로 넘치던 것 수정), 탭 전환 시 CS 세션 유지·SSO 재발급(새로고침) 확인, 390 탭은 `01 CS / 02 콜센터 / 03 영업 5축 / 04 시뮬 / 05 코드` 로 축약 표기.
- **E2E 유지 확인** — 세종시청 프리셋 → CS 접수 `CS-20261216-0011` → 영업 5축 `ORCH-20261216-0001` → 견적 `KR26-1216-01` **31,696,500원(VAT 포함)** · 원가율 57.4% · 게이트 A/B/C/E/D 5개 판정(1건 사람 확인) → 승인 대기. 외부 발송 없음(mock).
- 캡처: `downloads/bpo-krsys-ops-390.png` · `bpo-krsys-ops-1440.png` · `bpo-krsys-ops-tab2-1440.png` · `bpo-krsys-ops-tab3-1440.png`

## 2026-12-15 (3) — 운영 담당·문의 창구를 고도희 본부장 + `godori@aidodo.kr` 로 전환

브리프「BPO·B2B·KAMF·CS 4곳 본부장 표기 전환」에 따라, `이영도`/`ydlee@krsys.net` 로 표기돼 있던 **운영 담당·고객 문의 창구·판크 명함 연결·푸터 운영 책임**을 **고도희 본부장(AI 아웃소싱·콜센터 본부장·총괄 대표, 25년 차)** 과 `godori@aidodo.kr` 로 바꿨다. 커밋 `1949577` → `513a0dd`.

- **판크 명함** — 메인 §운영 주체 카드·히어로 CTA·연락처: 옛 의장 명함(`cmvv6c7…`) → 고도희 본부장 공개 명함 `https://panc.krsys.net/c/cmxodpv39001cds6zdq51phbe`. 사진(`assets/godohui-panc.jpg`, 288×384 3:4 크롭)·이름·직함(`AIDODO · AI 아웃소싱·콜센터 본부장`) 교체, 카드 설명 「…대표에게」→「…본부장에게」.
- **운영 표기** — 히어로 사실 카드·신뢰 띠의 `창업자 · 의장 / 이영도` 행을 `운영 본부장 / 고도희` 로, `www.krsys.net` 부제·연락처 회사 칸도 `케이알시스 · AI 아웃소싱·콜센터 본부` 로. 영문 사전(`assets/oss-en.js`) 동기화(`Dohee Go`·`Head of AI Outsourcing & Contact Center · Managing Director (25 yrs)`).
- **문의 창구** — 15개 파일 69곳 `ydlee@krsys.net` → `godori@aidodo.kr`(폼 오류·회신 안내·`mailto`·llms 포함). `llms.txt`·`llms-full.txt` 판크·운영 주체 표기도 새 명함·본부로.
- **`/callcenter/`** — 레이아웃·기능은 손대지 않고 **푸터 한 줄과 `meta author`만** 교체(브리프의 「최소 수정」 조건). 라이브 콘솔 1440·390 콘솔 에러 0, 큐·KPI·승인 흐름 그대로.
- **법적 표기 유지** — `주식회사 케이알시스 (KRSYS Inc.) · 대표이사 이영도`·사업자등록번호·통신판매업신고·주소·개인정보 보호책임자는 그대로 두고 **문의 이메일만** `godori@aidodo.kr` 로 바꿨다(약관·개인정보처리방침의 법적 사업자 표기는 삭제하지 않는다는 브리프 조건).
- **검증(라이브 Playwright, 2026-12-15)** — `/`·`/consult/`·`/edc/`·`/callcenter/`·`/404.html` × 1440×900·390×844: 콘솔·페이지 에러 **0**, 가로 넘침 **0px**, `고도희`·판크 URL·`godori@aidodo.kr` 노출, `ydlee@krsys.net` **0건**, EN 전환 시 `Dohee Go` 표기.
- 캡처: `work/_headfix/live/`(bpo-panc·bpo-1440/390·callcenter-*)



## 2026-12-15 (2) — `bpo.aidodo.kr/callcenter/` AI 콜센터 운영 콘솔 신설 · 자연음성 웹 콜

브리프「AI 콜센터 시스템(DB·큐·DNC·콘솔) 구현·배포」에 따라, 서버(`b2b-aidodo-api` 커밋 `2782234` → `82ebeba`)의 콜 큐·DNC·판크 상담원 라우팅·자연음성 TTS 위에 **운영 콘솔 한 장**을 얹었다. 프런트 커밋 `1833bbd` → `aab8d2b` → `01a35d9`.

- **`/callcenter/` 구성** — ① 상단 상태 배지(DB=`Supabase 영속화`, 음성=`Gemini 자연음성 8종`, 상담원 5명, API 버전) ② KPI 5종(총 인바운드·총 아웃바운드·AI 자동 해결/자동 해결률·PPR 승인 대기·DNC 차단/등록 수) ③ 콜 큐(시각·구분·마스킹 번호·고객·상태·배정 판크 상담원) + 상세(판정 근거 문구·마스킹 발화·AI 답변·통화 시간·발신 예약·처리자·감사로그) + **승인/반려**(승인자 필수, 반려는 사유 필수) ④ 클라우드 웹 음성 테스트(Web Speech STT·Gemini 자연음성 or 실시간 한국어 음성·성우 8종·미리듣기) ⑤ DNC 등록/조회/해제 + 아웃바운드 발신 가드 테스트(14시/22시 시뮬레이션·수신 동의) ⑥ 분야별 상담원 카드(서지연 25년 차·박현우 22년 차·김도윤 28년 차·이수진 24년 차·AIDODO BPO 20년 이상).
- **음성 품질** — 사용자 지시(“가장 좋은 음성”)에 따라 기본은 **실시간 · 이 기기의 최적 한국어 음성**(Google/Neural/Natural/WaveNet 계열을 점수화해 자동 선택, rate 0.98·pitch 1.02 보정)이고, 선택 시 **Gemini TTS 24kHz 자연음성**을 쓴다. Gemini TTS 는 실측 9초 분량 합성이 33~85초 걸려, 서버에 **비동기 합성 job**(`POST /v1/bpo/voice/tts/jobs` · `GET …/:id` · `GET …/:id/audio`)을 두고 준비되면 재생하며, 15초를 넘기면 기기 음성으로 먼저 읽고 ▶다시 듣기 버튼을 남긴다. 같은 문장은 서버·브라우저 캐시로 즉시 재생.
- **`/edc/#cloud-voice`** — 기계음 기본 TTS 를 걷어내고 같은 음성 옵션(실시간 최적 한국어 / AI 자연음성 job + 15초 폴백·다시 듣기)과 성우 목록, `운영 콘솔(큐·DNC) →` 진입 링크를 넣었다.
- **메인 진입** — 파일럿 바 아래 **LIVE 띠**(`bpo.aidodo.kr/callcenter →`), 상단 메뉴 `콜센터 콘솔`, 푸터 링크.
- **검증(라이브 Playwright, 2026-12-15)** — 1440×900·390×844 모두 **콘솔·페이지 에러 0, 실패 요청 0, API 4xx/5xx 0, 가로 넘침 0px**. 큐 30건 렌더·상세 열림·감사로그 로드·상담원 5장, 야간 22시 발신 → `야간 차단`, DNC 등록 → 목록 반영, 웹 음성 1턴 → 인바운드 큐 증가(27→29), 자연음성 job `201` + `audio/wav 200` 재생. `/edc/` 390px 콘솔 에러 0·성우 8종 로드·기본값 `실시간`. 캡처 `work/callcenter-qa/shots/`.
- **실서버 API** — `scripts/verify-bpo-callcenter.py`(API 저장소) 로 27개 항목 전부 PASS: DNC 원번호 미노출, 배치 등록(5건 중 1건 잘못된 번호 거부), DNC·야간·동의 가드, 무효 키워드 → 승인 대기(김도윤), 승인 → `approved`+D+1 09:00 예약, 재처리 409, 감사로그 2건, 웹 음성 → 서지연 배정, TwiML XML 파싱(무음성 `<Gather>`·음성 `<Say>`), 상태 콜백 통화시간 37초 기록, 자연음성 job → WAV 398KB.

## 2026-12-15 — 2주 파일럿 유료 가격 명시 · 메인/협의 요금 통일 · AI 팝업 개인정보 동의

사용자 라이브 테스트에서 짚은 세 가지(파일럿 가격 미표기, 메인 요금표와 협의 데스크 요금 불일치, AI 팝업 상담 접수 폼의 개인정보 동의 누락)를 수정했다.

- **2주 파일럿 가격 확정 반영** — **유료 99만~150만 원(부가세 별도), 본계약 전환 시 파일럿 비용 전액 차감**(무료 아님)을 `#price` 요금 구조 상단 콜라웃(`#pilot-price`), 히어로 fact strip(`2주 파일럿`), 진행 절차 STEP 02, 비교표(아웃소싱 요금), 패키지 OB, 위탁 문의 콜라웃, FAQ(신규 Q「2주 파일럿 비용은 얼마인가요?」·Shadow Run 답변), meta/og description, JSON-LD(`AggregateOffer` lowPrice 850,000·highPrice 2,500,000·offerCount 6 + 파일럿 `Offer`/`PriceSpecification`), `llms.txt`·신규 `llms-full.txt`까지 한 값으로 통일했다.
- **메인 요금표 ↔ 협의 데스크 요금 통일** — 메인 시세·제안 표를 6개 업무로 맞췄다: CS 99만~150만, 콜센터 정형 OB 콜당 900~1,300원(구간별), 해외영업 99만~159만, 수출입 99만~159만, 재무·정산 85만~250만(구 '별도 협의' → 게시 밴드), 리서치 99만~159만. `consult.js`의 업무별 게시 요금(`feeko`)과 같은 값이며, 레이아웃 순서도 CS·OB·해외영업·수출입·재무·리서치로 정렬했다. 협의 데스크 일정 단계에는 「2주 파일럿은 유료 99만~150만 원, 가견적은 월 위탁 운영료 기준」 안내를 넣었다.
- **AI 팝업 상담 접수 폼 개인정보 동의** — `cs.aidodo.kr/widget.js`(전 사이트 공통, data-site=bpo)의 상담 접수 폼에 **필수 개인정보 수집·이용 동의 체크박스**를 넣고, 미체크 시 서버로 보내지 않고 오류 문구(`개인정보 수집·이용 동의가 필요합니다.`)와 `aria-invalid`·포커스로 막는다. 문구·오류 메시지는 5개국어(ko·en·ja·vi·zh)로 추가했다. (위젯 저장소 `cs-aidodo` 커밋 참고.)
- **검증(로컬 Playwright)** — 1440×900·390×844 KO/EN: 파일럿 콜라웃·요금표·FAQ 노출, 문서 가로 넘침 0px, 협의 데스크 안내 노출, 콘솔 오류 0(로컬 오리진 CORS 계정 위젯 예외).
- **검증(라이브 Playwright, 2026-12-15)** — 커밋 `3c2b861` → Pages `built`. `https://bpo.aidodo.kr` 1440×900·390×844 KO/EN: `#pilot-price` 문구·fact strip·요금표 6행·FAQ 8번째 질문 노출, 문서 가로 넘침 **0px**(EN 포함), 콘솔 오류 **0**. 요금 일치: 메인 `콜당 900~1,300원 / 99만~150만 / 99만~159만 / 99만~159만 / 85만~250만 / 99만~159만` = 협의 데스크 업무 카드 7종(`consult.js feeko`)과 동일, 협의 데스크 파일럿 안내 노출·넘침 0·콘솔 0. `llms.txt`·`llms-full.txt` 200.
- **AI 상담 실응답(라이브)** — `POST https://api.aidodo.kr/v1/cs/chat`(site=bpo, "2주 파일럿 기간과 비용이 얼마인가요?") 응답 요금 블록: 「2주 파일럿 유료 99만~150만 원(본계약 전환 시 파일럿 비용 전액 차감) · 월 위탁 운영료 — …」. 세팅비·월 구독 표현 **0건**. 위젯 팝업에서 같은 질문을 실제로 보내 답변·요금 블록 표시 확인.
- **팝업 동의(라이브)** — 접수 폼에 「개인정보 수집·이용에 동의합니다 (필수)」 체크박스, 미체크 제출 시 `개인정보 수집·이용 동의가 필요합니다.` 표시 + `aria-invalid` + 포커스, `/v1/cs/consultations` 요청 **0건**(실제 접수 없음). 390px에서 접수 폼·버튼이 패널 안에 모두 보이도록 접수 중에는 대화 입력·추천 칩을 숨기고 로그를 96px로 줄였다.
- **같은 채널 정리** — `cs.aidodo.kr` 상담 접수 모달(위젯의 [전체 화면])에도 같은 필수 동의(5개국어)를 넣고 미체크 제출을 막았다(`cs-aidodo` 커밋 `946fadb`). 접수 요청 본문에 `privacy_consent: true`·`privacy_consent_at`를 실어 보내지만, `cs_consultations` 테이블에 동의 컬럼이 아직 없어 원장에는 저장되지 않는다(후속: `schema_cs.sql`에 `privacy_consent boolean`·`privacy_consent_at timestamptz` 추가 후 저장).

## 2026-12-14 — `/consult/` BPO 업무 협의·견적 접수 워크스페이스 신설 (커밋 e81623d)

2단계 「BPO·어드민 영업기획·수주 에이전트 사전 업무 협의·자료 수합 흐름」의 고객 쪽 창구. 정적 1장(`consult/index.html` + `consult/consult.css` + `consult/consult.js` + `consult/consult-i18n.js`)이고 `assets/oss.css` 토큰·헤더·푸터·`cs.aidodo.kr/widget.js`(data-site=bpo)를 그대로 쓴다.

- **두 에이전트 구조** — ① 영업기획(업무 범위·물량·필요 자료 체크리스트 수합 → 표준 단가표 가견적·사업성 점수·리스크 3종) → ② 수주·업무협의(파일럿 기간·시작일·SLA, 개인정보·녹취·보안 확인서, 과금·기간·결제 조건) → 대표 승인 상신. 승인선은 "일반 건 = 두 에이전트 정리, 금액 할인·계약 조항·보안 예외·일정 단축 = 대표 승인"으로 화면에 고정.
- **여섯 칸 워크스페이스** — ① 7개 업무 카드(6대 업무 + 기타·사내 AI 구축) ② 범위·물량·현재 처리·국가·언어·시작일·SLA ③ 자료 체크리스트(업무별 6~8종, 보유/준비 중/없음 + 수합률 게이지 + 미확보 요청 문구 복사) ④ 가견적·사업성(점수 0~100, Go/조건부/보완, 근거 6줄, 리스크 3종·완화, 다음 행동) ⑤ 수주 조건 3종(일정 A·보안 B·계약 C, 상태 칩) ⑥ 접수(회사·담당자·이메일·연락처·동의). 오른쪽에 「협의 초안」 스티키 레일(진행률·업무·물량·자료·가견적·사업성·조건·승인선).
- **실사례 프리셋 3종** — ① EDC 콜센터·중복거래 확인(OB, 월 7,920콜, 자료 4/8: 스크립트·예외 사례·승인자·발신 정책 받음 / 표본·미동의 번호 기준 요청 중 / 녹취·KPI 미착수) ② 기업 AX 위탁·사내 AI 구축(자사 운영 사례, 자료 5/8) ③ 영업부 AI·견적·수주 관리(자료 6종 요청서 발송 전, 0/6).
- **가견적 산식** — 메인 페이지에 게시된 단가 구간 그대로. OB는 콜 구간(3,000 이하 1,300원 / 3,000~10,000 1,100원 / 10,000 이상 900원), CS는 기본 2,000건+통화 300분(99만)·4,500건+600분(150만)+초과 건당 350원, 나머지 5종은 게시 밴드. 예: EDC 프리셋 **월 8,712,000원(7,920콜 × 1,100원)**. 모든 금액에 VAT 별도·확정 견적 아님을 고정 표기.
- **접수 연동** — `POST https://api.aidodo.kr/api/rfq`(site=bpo). 요약 본문에 `· 자료 4/8 확보 — 미확보: …` `· 가견적 초안: …` `· 사업성: 조건부 진행 72점` `· 수주 협의: 일정 … · 보안 … · 계약 …` 형식으로 담아, 어드민 보드가 접수문만으로 수합률·가견적·사업성을 읽는다. 허니팟 필드 유지, 429·400·네트워크 실패 문구 분리.
- **입력 보존** — 접수 전 입력값은 `localStorage(aidodo.bpo.consult.v1)`에만 남고 연락처는 저장하지 않는다. [협의 접수하기] 전에는 외부 요청 0건(보안 절에 Network 탭 확인법 명시).
- **진입 링크** — 메인 히어로 `업무 협의·견적 접수` 버튼, 위탁 문의 섹션 상단 콜라웃, 푸터, `llms.txt`. 페이지는 `robots noindex,follow`.
- **검증(라이브)** — 1440×900·390×844 KO/EN: 콘솔·페이지 에러 **0**, 가로 넘침 **0px**(문서 scrollWidth = clientWidth). EDC 프리셋 → 자료 4/8 · 가견적 871만 원 · 사업성 72점 "조건부 진행" · 수주 조건 2/3, 자료 2건 추가 시 81점. 영업부 AI 프리셋 → 0/6 · 범위 확정 후 · 49점 "자료 보완 필요". 접수 경로는 허니팟으로 `200 {ok:true, dropped:true}` 확인(문의 원장 1건 → 1건, 메일 미발송).

## 2026-12-13 — `/edc/` EDC 파일럿 워크스페이스 신설 (커밋 297d9b3 → c3cba2f → b8d88fe)

EDC팀(전혜윤 차장·김명진 팀장·이동수 이사)이 직접 데이터를 올리고 가맹점 사장님 역할로 모의 상담까지 해 보는 전용 화면 **https://bpo.aidodo.kr/edc/** 를 만들었다. 정적 1장(`edc/index.html` + `edc/edc.css` + `edc/edc.js` + `edc/edc-i18n.js`)이고, `assets/oss.css`의 토큰·헤더·버튼·푸터를 그대로 쓴다.

- **원문 3쪽 반영** — 2026-12-11 중복거래 보류 처리 프로세스를 6개 카드(선정 기준·D+1 흐름·업종별 발신 가드·실패/부재중·필수 3문항+통화자 확인·번호/결과 처리)로 옮기고, 판정 키워드·우선순위는 `work/bpo-voice-adapter/templates/edc-duplicate-hold.ko.json v1.0.0` 그대로 사용. 일괄해제 구간(월요일·연휴 다음 영업일, 5만 원 이하 중심, 약 30%·360건)은 콜라웃으로 명시.
- **① 업로드·마스킹** — CSV/TXT(탭 구분) 브라우저 파싱(따옴표·구분자 자동 감지, 헤더 별칭 매핑, 200행 상한), **샘플 5건 원클릭**, 선정 기준 판정표(동일 가맹점·카드·금액, 1분/국민 30초, 1만/2만 원, 3건 이상 인접 비교, 간격 표시), **레코드별 원문|마스킹 3열 카드 비교**(가맹점·번호·카드번호·연락처·거래ID 치환, 금액·업종·일시 유지), 마스킹 JSON 페이로드. 국민카드 별도 기준 on/off 토글.
- **② 모의 상담** — A 정상 / B 실제 무효 / C 모호·거절 / D 음식점 12:10 발신 차단 4시나리오. 6단계 트랙, 가맹점 응답은 버튼+자유 입력, 키워드 우선순위 판정, **필수 3문항·통화자 성함 누락 시 종료 차단**, TRACE에 단계·발화·입력·키워드 근거·판정·큐 적재를 기록. 업로드 판정표의 [이 건으로 상담]으로 업로드 건을 시뮬레이터로 넘길 수 있다.
- **③ 승인 큐** — 무효·모호·거절 판정만 적재, **승인자 이름 없이는 승인 불가**, 승인 시 D+1 영업일 09:00 무효전문 예약 표기(샌드박스), 반려는 재확인, 되돌리기 제공.
- **④ 보안 5대 통제 + 정직한 상태** — 원문 미전송·마스킹·자동전송 차단·미동의 번호 미저장·TRACE 기록. 아래에 "지금 되지 않는 것"(실제 발신·녹취 없음, 전문·매입 전송 없음, 실데이터 미보관, 판정은 데모 규칙)과 Network 탭 확인 방법을 명시.
- **진입 링크** — 메인 상단 파일럿 바(`.pilot-bar`, KO/EN), 실증 표 아웃바운드 콜센터 행 링크, 푸터 `EDC 파일럿 체험`. `llms.txt`에도 절 추가. 페이지는 `robots noindex,follow`(내부 검토용).
- **검증(라이브)** — 1440×900·390×844 KO/EN: 콘솔·페이지 에러 **0**, 가로 넘침 **0px**. 샘플 5건 → 보류 2·제외 3, 마스킹 `[가맹점-001]`/`[연락처-010-****-6789]`/`****-****-****-9012`, B 무효 4/4 필수 충족 후 큐 적재 → 승인 시 `D+1 무효전문 2026-12-15(화) 09:00 · 승인자 김명진`, D는 `발신 차단 — 15:00 이후 재시도`, A는 `정상(보류해제)`. 업로드~승인 전 구간 **외부 요청 0건**(요청 로그 캡처). 스크린샷 `work/edc-shots/live-final/`.
- **남은 일** — 통신사 CID 회선 연동, 실제 전문·매입 연동, 문구 최종 확정(EDC팀·법무), 부재중 6회·결번 처리의 실동작 시뮬레이션은 아직 없음(문서로만 반영).

## 2026-12-13 — 보강 5종: 경영자 히어로 메시지 · 요금 포함 범위표 · 비용 계산기 · 파일럿 결과표 · AX Cloud 통일

- **① 히어로 경영자 메시지** — `h1`을 **「직원을 한 명 더 채용해야 합니까?」**로 세우고, 바로 아래에 금색 띠(`.hero-answer`)로 **「그 자리를 먼저 2주 동안 AI에게 직접 맡겨 보시고, 결과를 보고 채용 여부를 결정하십시오. 잘 되면 뽑지 않아도 되고, 못 미치면 원래대로 돌아갑니다.」**를 넣었다. 기존 리드의 서비스 범위·24시간 실행·예외·승인(PPR) 사실은 그대로 유지. `meta description`·`og:description`·EN `metaDesc`도 같은 취지로 교체.
- **② 요금제 포함 범위 기준표** (`#price`, 시세 표 다음) — `scope-tbl` 5열: 업무·월정액 / 월 기본 포함(제안) / 초과 단가 기준 / 초기 세팅·연동 / 사람 개입 범위. CS(월 99~150만 원) 2,000건+통화 300분(150만 원 구간 4,500건+600분)·초과 건당 350원·분당 550원, OB(파일럿 후 건당) 3,000콜 이하 1,300원/3,000~10,000콜 1,100원/10,000콜 이상 900원, 무역(월 99~159만 원) 서류 30건+RFQ 8건(159만 원 구간 50건+12건)·세트 25,000원·RFQ 45,000원·HS 15,000원. 지식베이스·PPR 세팅은 포함, ERP·CTI·물류·관세 연동은 별도 견적. 표 아래 콜라웃에 **「범위 확정 전 제안 기준(VAT 별도·해외 USD 인보이스)」** 명시.
- **③ 비용 절감 계산기** (`#bpoCalc`) — 담당자 수(1~30, 기본 3) · 1인당 연간 총비용(기본 3,500만 원) · 위탁 가능 비율(기본 70%) · BPO 월 견적(99~199만 원, 기본 120만 원) 슬라이더로 **인건비 환산 7,350만 원 / BPO 연간 1,440만 원 / 효율 여력 5,910만 원(약 1.7명분)** 을 실시간 계산(`input` 이벤트), 비교 막대와 KO/EN 금액 포맷(`만 원` ↔ `KRW 73.5M`) 동시 전환. **「잠재 효율 가치이며 실제 현금 절감액·최종 견적과 다름」** 문구 고정.
- **④ 파일럿 결과 리포트 예시표** (`#process`, 기존 `pcCallout` 아래) — 5지표: 처리량 1,180건→월 2,530건 / AI 단독 완료율 78% / 사람 개입률 22% / 평균 1차 응대 3분 12초 / **필수 승인 위반 0건**, 각 판정 기준 열 포함. **「목표 예시이며 실제 고객사 실증 수치가 아님」** 명시.
- **⑤ 브랜드 `AX Cloud` 통일** — `index.html`(9)·`assets/oss-en.js`(9)·`404.html`(2)·`terms.html`(2)·`llms.txt`(1)·`assets/oss.css`(1) 등 서빙 파일에서 구 표기(`KR` 접두어가 붙은 이름)를 `AX Cloud`로 통일했다. `cloud.aidodo.kr` 링크·도메인은 유지. `llms.txt`에 포함 범위·계산기·파일럿 리포트 절 추가.
- **KO/EN·모바일** — 신규 키 40여 개 `oss-en.js` 반영(`data-i18n` 488키 누락 0, 중복 0), `data-stack` 표로 **760px 이하에서 포함 범위·파일럿 표를 카드형으로 전환**(가로 스크롤 제거, 셀 라벨은 KO/EN 자동). 캐시 쿼리 `?v=20261213enh`.
- **로컬 검증(Playwright)** — 1440×900·390×844 KO/EN: 가로 넘침 0px, 구 표기 0건, 콘솔·페이지 에러 0(pageerror 0), 계산기 키보드(→6회)·마우스 드래그 입력으로 금액 즉시 갱신 확인.
- **배포·라이브 검증** — 커밋 `6e71281` → `main` 푸시 → Pages 빌드 `built`. 라이브 `https://bpo.aidodo.kr` 1440×900·390×844 × KO/EN: 계산기 기본 7,350만/1,440만/5,910만 → 담당자 9명 22,050만·여력 20,610만(5.9명분), BPO 149만 원 → 연 1,788만 원 즉시 갱신, EN `KRW 220.5M / 17.9M / 202.6M`, 구 표기 **DOM 0 · HTML 소스 0 · oss.css/oss-en.js/oss.js/llms.txt/terms/404/이 문서 모두 0**, 콘솔 에러 0·실패 요청 0, 가로 넘침 **0px**. 캡처 `screenshots/enhance-2026-12-13/`(live 16장 + 760px 카드형 2장).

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

## 2026-12-16 — EDC AI 콜센터 라이브 콘솔(`/edc/`) + 「AI 영업 대행 아웃소싱」 7번째 카드

**커밋**: `d8bfa76` → `60fd14a` → `aa30f29` (main) · GitHub Pages 자동 배포

### `/edc/` — api.aidodo.kr/v1/edc 실연동 콘솔 (기존 파일럿 페이지는 `/edc/sandbox/` 로 보존)

| 화면 | 실서버 연결 |
|---|---|
| 상태 배지 | `GET /v1/edc/health` → service `aidodo-edc-suite` v3.0.0 · DB `sqlite` · 테넌트 `krsys-edc` |
| 세션 | `POST /v1/edc/api/v1/auth/demo-login {tenant}` (페이지 로드 시 자동, 비밀번호 없음) · 401 시 자동 재발급 |
| 기업 테넌트 | `GET /v1/edc/api/v1/tenants` 전환 바 + `POST /tenants` 신규 기업 복제(상담원 6석·큐·계정 시드 복제). 테넌트는 `?tenant=<slug>` 로 전달 |
| AI 상담원 6명 병렬 | `GET /edc/agents` · 카드별 `POST /agents/:id/step`, `/consult-leader` · **`POST /agents/parallel-dispatch`** 1라운드 |
| 라운드 취합 CSV | dispatch 응답의 `report.id` → `GET /reports/:id/file` (Content-Disposition 노출 확인) |
| 1,200건 배치 | `POST /edc/batches/import`(샘플 1,200건 생성 또는 CSV 업로드) → `POST /batches/:id/finalize` → `POST /batches/:id/aggregate-report` → `GET /batches/:id/return-file`, `GET /export.csv` |
| 판크 PPR 팀장 협의함 | `GET /consultations?status=OPEN` · `POST /consultations/:id/decision` (승인/재확인/전자결재 이관, 사유 필수) · `GET /ppr-approvals` |
| 16분기 스크립트 | `GET /meta` → `scriptBranches` 16개(원본 출처 표기) |
| 보안 4통제 | `GET /security/status` → 테넌트 격리·마스킹 v1.2·RBAC·감사로그 PASS, 점검 건수 |

### 메인(bpo.aidodo.kr)

- **「AI 영업 대행 아웃소싱 (B2B·공공)」 카드(07)** 추가 — 영업기획·나라장터 요건 대조·견적/사업계획서 `.hwpx`·유지보수 재계약, 실증 링크 `https://cloud.aidodo.kr/sales/`.
- 6대→7대 업무: 히어로 파일럿 바·내비·섹션 kicker/lead·JSON-LD OfferCatalog·og:description·llms.txt/llms-full.txt·404·협의 데스크 업무 선택(07 추가, 기타 08) 전부 정합.
- EN 사전(`assets/oss-en.js`) 신규 키 10개 추가, HTML `data-i18n` 키 누락 0.
- `/edc/` 링크 문구를 「EDC AI 콘솔」로 갱신(홈·콜센터·협의·시뮬레이터), 푸터에 샌드박스·영업 AI 콘솔 링크 추가.

### 라이브 검증 (Playwright, 2026-12-16 00:0x ICT)

| 항목 | 결과 |
|---|---|
| 콘솔 오류 / 페이지 오류 | **0 / 0** (데스크톱 1440·모바일 390, 메인 포함) |
| 가로 넘침 | 1440 `scrollWidth=1440`, 390 `scrollWidth=390` — **0px** (표는 컨테이너 내 스크롤) |
| AI 6명 병렬 | 5라운드 `배정 4/6 · 완료 4 · PPR 상신 2` → 취합 CSV `EDC_카드사결과_2026-12-16_*.csv` 내려받기 확인 |
| 1,200건 배치 | 인입 `1,200행·수용 1,200·예외 360·288ms` → 최종처리 `FINALIZED·파기 71건·전자결재 KROFF-RPT-…` → 취합 `해제 509·예외 216·부재중 404·파기 71` → 반환 CSV `EDC_return_2026-12-16_*.csv` |
| PPR 결정 | 협의 승인 `APPROVE → DECIDED` (감사로그 기록) |
| 테넌트 | `aidodo-ops` 전환·데이터 분리 확인 / `sample-client-c` 복제 생성 후 6석·큐 시드 복제 확인 |
| 스크린샷 | `downloads/bpo-edc-1440.png`, `downloads/bpo-sales-card-390.png` |

**남은 일**: 시연 테넌트의 AI 콜 큐는 방문자가 라운드를 돌릴수록 소진된다(시드 32건). 비어 있으면 화면이 안내와 함께 「시연 시나리오 4건 실행」(`POST /demo/simulate`)을 제공한다. 상시 시연을 위해 백엔드에 시연 큐 재충전(예: boot 시드 또는 `/edc/demo/seed` )을 두는 것이 다음 단계다.
