/* BPO 업무 협의·견적 접수 — bpo.aidodo.kr/consult/
   앞단: 영업기획 에이전트(범위·물량·자료 수합 → 가견적·사업성 초안)
   뒷단: 수주·업무협의 에이전트(일정·보안·계약 조건 조율 → 대표 승인 상신)
   접수 1회만 외부로 나간다(POST api.aidodo.kr/api/rfq). 그 전에는 전송 없음. */
(function () {
  "use strict";

  var EN = window.CONSULT_EN || {};
  var KO = {};
  var PH_KO = {};
  var cur = "ko";

  var i18nNodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n]"));
  i18nNodes.forEach(function (el) { KO[el.getAttribute("data-i18n")] = el.innerHTML; });
  var phNodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n-ph]"));
  phNodes.forEach(function (el) { PH_KO[el.getAttribute("data-i18n-ph")] = el.getAttribute("placeholder") || ""; });

  var titleKO = document.title;
  var descEl = document.querySelector('meta[name="description"]');
  var descKO = descEl ? descEl.getAttribute("content") : "";

  function L(ko, en) { return cur === "en" && en ? en : ko; }
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }
  function nf(n) { return Number(n).toLocaleString(cur === "en" ? "en-US" : "ko-KR"); }
  function won(n) { return cur === "en" ? "KRW " + nf(n) : nf(n) + "원"; }
  function manwon(n) {
    var m = Math.round(n / 10000);
    return cur === "en" ? "KRW " + nf(Math.round(n)) : nf(m) + "만 원";
  }
  function iso(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function plusDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return iso(d); }
  function parseISO(s) { if (!s) return null; var p = String(s).split("-"); if (p.length !== 3) return null; var d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d.getTime()) ? null : d; }
  function daysFromNow(s) { var d = parseISO(s); if (!d) return null; var t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((d - t) / 86400000); }

  /* ---------------- 데이터 : 시장 · 7대 업무 ---------------- */
  var MARKETS = [
    { v: "KR", ko: "대한민국", en: "Korea" },
    { v: "VN", ko: "베트남", en: "Vietnam" },
    { v: "JP", ko: "일본", en: "Japan" },
    { v: "TW", ko: "대만", en: "Taiwan" },
    { v: "SG", ko: "싱가포르", en: "Singapore" },
    { v: "US", ko: "미국", en: "United States" },
    { v: "GLOBAL", ko: "여러 국가", en: "Multiple countries" }
  ];
  function marketLabel(v) {
    var m = MARKETS.filter(function (x) { return x.v === v; })[0];
    return m ? L(m.ko, m.en) : v || "—";
  }
  var LANGS = { ko: ["한국어", "Korean"], en: ["영어", "English"], vi: ["베트남어", "Vietnamese"], ja: ["일본어", "Japanese"], zh: ["중국어", "Chinese"], mix: ["2개 이상 (혼합)", "Two or more (mixed)"] };
  function langLabel(v) { var l = LANGS[v]; return l ? L(l[0], l[1]) : v || "—"; }

  function M(ko, en, whyko, whyen) { return { ko: ko, en: en, whyko: whyko, whyen: whyen }; }

  var SERVICES = [
    {
      id: "OB", no: "01", ko: "아웃바운드 콜센터", en: "Outbound call centre",
      subko: "정형 OB · 확인·안내·예약·보류해제", suben: "Scripted OB · confirm, notify, book, release holds",
      feeko: "콜당 900~1,300원", feeen: "KRW 900–1,300 / call", unit: ["콜", "calls"],
      materials: [
        M("현행 상담·발신 스크립트 전문", "Current call script (full text)", "AI가 같은 순서와 같은 고지로 말하려면 원문이 필요합니다.", "The AI needs the source to keep the same order and disclosures."),
        M("예외 응대 매뉴얼과 실제 사례 5~10건", "Exception handling manual + 5–10 real cases", "거절·항의·제3자 응대를 어디서 멈출지 정합니다.", "Decides where to stop on refusal, complaints and third parties."),
        M("최근 4주 처리 표본 (개인정보 제거)", "Last 4 weeks of samples (de-identified)", "실제 패턴으로 판정 규칙을 검증합니다.", "Validates the rules against real patterns."),
        M("무효·모호 건 최종 승인자 (정·대행)", "Final approver for void/ambiguous cases", "사람이 확정할 지점을 정합니다.", "Fixes the point a human confirms."),
        M("업종별 발신 가능 시간·번호 정책", "Calling hours and number policy by industry", "발신 시간대 가드와 번호 사용 범위를 맞춥니다.", "Aligns calling-hour guards and number usage."),
        M("정보수집 미동의 번호 처리 기준", "Rule for non-consented numbers", "1회 사용 후 미저장 규칙을 계약에 넣습니다.", "Puts the use-once-discard rule into the contract."),
        M("녹취·보관·파기 기준", "Recording, retention and deletion rules", "보관 기간과 접근 권한을 정합니다.", "Sets retention period and access rights."),
        M("파일럿 KPI·SLA (연결률·완료율·종결 기한)", "Pilot KPIs and SLA", "무엇을 보고 성공을 판정할지 먼저 정합니다.", "Defines what counts as success first.")
      ]
    },
    {
      id: "CS", no: "02", ko: "24시간 고객 CS", en: "24/7 customer support",
      subko: "1차 응대 · 문의·주문·배송·예약", suben: "Tier-1 support · enquiries, orders, delivery, booking",
      feeko: "월 99만~150만 원", feeen: "KRW 0.99–1.5M / month", unit: ["건", "tickets"],
      materials: [
        M("FAQ·상품·정책 문서", "FAQ, product and policy documents", "1차 응대의 답이 여기서 나옵니다.", "Tier-1 answers come from here."),
        M("주문·배송 조회 연동 정보", "Order and delivery lookup access", "조회형 문의를 사람 손 없이 끝냅니다.", "Closes lookup enquiries without a human."),
        M("환불·보상 기준과 승인선", "Refund and compensation rules + approval line", "AI가 넘길 지점을 정합니다.", "Decides what the AI hands over."),
        M("에스컬레이션 규칙", "Escalation rules", "감정·법적 케이스를 바로 사람에게 넘깁니다.", "Routes emotional or legal cases to a person."),
        M("상담 채널·운영 시간", "Channels and operating hours", "채팅·메일·전화 중 무엇을 맡길지 정합니다.", "Fixes which channels are delegated."),
        M("개인정보 처리·마스킹 기준", "Privacy and masking rules", "답변에 남길 정보 범위를 정합니다.", "Sets what may remain in a reply."),
        M("응대 품질 기준 (톤·금지 표현)", "Quality rules (tone, banned wording)", "브랜드 말투를 유지합니다.", "Keeps the brand voice.")
      ]
    },
    {
      id: "GLOBAL", no: "03", ko: "해외 영업·바이어 발굴", en: "Global sales · buyer discovery",
      subko: "다국어 아웃바운드 · 회신 응대", suben: "Multilingual outbound · reply handling",
      feeko: "월 99만~159만 원", feeen: "KRW 0.99–1.59M / month", unit: ["개사", "accounts"],
      materials: [
        M("제품·가격·MOQ 기준표", "Product, price and MOQ table", "없는 단가·MOQ를 만들지 않게 합니다.", "Prevents invented prices and MOQs."),
        M("영문·현지어 제안 문구", "English and local-language copy", "첫 메일의 품질을 균일하게 만듭니다.", "Keeps first-contact quality consistent."),
        M("타깃 국가·업종 정의", "Target countries and industries", "후보를 추리는 기준입니다.", "The filter for candidate lists."),
        M("기존 바이어·거래 이력", "Existing buyers and deal history", "중복 접촉과 실수 방지.", "Avoids duplicate contact and mistakes."),
        M("독점·외상·계약 조건", "Exclusivity, credit and contract terms", "AI가 약속하면 안 되는 선입니다.", "The line the AI must not promise."),
        M("회신 분류 기준", "Reply classification rules", "관심·보류·거절을 나눠 후속을 정합니다.", "Splits interest, hold and refusal into follow-ups."),
        M("발송 도메인·서명", "Sending domain and signature", "스팸 판정과 신뢰도에 직결됩니다.", "Directly affects deliverability and trust.")
      ]
    },
    {
      id: "TRADE", no: "04", ko: "수출입 서류·물류 수배", en: "Trade documents · logistics",
      subko: "CI·PL·CO 초안 · 포워딩 비교", suben: "CI/PL/CO drafts · freight comparison",
      feeko: "월 99만~159만 원", feeen: "KRW 0.99–1.59M / month", unit: ["건", "sets"],
      materials: [
        M("제품 HS코드·규격", "HS codes and specifications", "서류의 첫 줄이 틀리면 통관이 멈춥니다.", "A wrong first line stops clearance."),
        M("수출입 서류 양식 (CI·PL·CO)", "Document templates (CI, PL, CO)", "귀사 양식 그대로 만듭니다.", "Produces your own formats."),
        M("거래처·인코텀즈", "Counterparties and Incoterms", "책임 분기점을 정합니다.", "Fixes the point of transfer."),
        M("포워더 후보·계약 조건", "Forwarder candidates and terms", "같은 기준으로 비교합니다.", "Compares on the same basis."),
        M("관세사·통관 절차", "Customs broker and clearance steps", "신고 주체를 대체하지 않습니다.", "Does not replace the declarant."),
        M("결제·환율 기준", "Payment and FX rules", "서류 금액과 입금을 맞춥니다.", "Matches document value and receipt."),
        M("서류 검증 체크리스트", "Document check list", "누락 항목을 착수 전에 잡습니다.", "Catches missing items before start.")
      ]
    },
    {
      id: "FIN", no: "05", ko: "재무·경리·정산 보조", en: "Finance and settlement support",
      subko: "청구·세금계산서·미수금 1차 대조", suben: "Invoicing, tax invoices, receivables",
      feeko: "월 85만~250만 원", feeen: "KRW 0.85–2.5M / month", unit: ["건", "items"],
      materials: [
        M("계정과목·전표 기준", "Chart of accounts and journal rules", "귀사 분류 그대로 맞춥니다.", "Matches your own classification."),
        M("청구·세금계산서 양식", "Invoice and tax-invoice formats", "발행 초안의 형태를 정합니다.", "Fixes the draft format."),
        M("입금 대조 규칙", "Receipt matching rules", "입금과 청구를 자동으로 잇습니다.", "Links receipts to invoices."),
        M("미수금·독촉 기준", "Receivables and reminder rules", "연체 단계별 문구를 정합니다.", "Sets wording per overdue stage."),
        M("마감 일정", "Closing calendar", "월 마감 역산으로 처리 순서를 잡습니다.", "Works back from the closing date."),
        M("ERP·은행 연동 정보", "ERP and bank access", "조회 범위를 정합니다(이체 실행 없음).", "Sets read scope (no transfers)."),
        M("증빙 보관 기준", "Evidence retention rules", "증빙 없는 금액은 대조에서 뺍니다.", "Excludes amounts without evidence.")
      ]
    },
    {
      id: "RESEARCH", no: "06", ko: "리서치·DB·정기 브리핑", en: "Research, DB and briefings",
      subko: "잠재고객 DB · 경쟁사·입찰 브리핑", suben: "Lead DB · competitor and tender briefings",
      feeko: "월 99만~159만 원", feeen: "KRW 0.99–1.59M / month", unit: ["건", "items"],
      materials: [
        M("타깃 산업·지역 정의", "Target industry and region", "검색 범위를 좁힙니다.", "Narrows the search scope."),
        M("리드 판정 기준", "Lead qualification rules", "쓸 수 있는 연락처만 남깁니다.", "Keeps only usable contacts."),
        M("기존 DB·CRM", "Existing DB and CRM", "중복과 충돌을 막습니다.", "Prevents duplicates and conflicts."),
        M("브리핑 항목·주기", "Briefing items and cadence", "매일 볼 것만 남깁니다.", "Keeps only what you read daily."),
        M("출처 허용 범위", "Allowed sources", "공개 자료만 쓰는 선을 정합니다.", "Fixes the public-sources-only line."),
        M("활용 목적·배포 범위", "Purpose and distribution scope", "재배포 제한을 지킵니다.", "Respects redistribution limits.")
      ]
    },
    {
      id: "SALES", no: "07", ko: "AI 영업 대행 (B2B·공공)", en: "AI sales outsourcing (B2B · public)",
      subko: "영업기획 · 나라장터 요건 대조 · 견적·사업계획서 한글(.hwpx) · 유지보수", suben: "Sales planning · tender matching · Korean .hwpx quotes and plans · renewals",
      feeko: "범위 확정 후 견적", feeen: "Quoted after scoping", unit: ["건", "cases"],
      materials: [
        M("표준 단가표·원가표 (STEP 1~6)", "Standard rate and cost table (STEP 1–6)", "견적 초안의 근거가 됩니다.", "The basis of every draft quote."),
        M("견적서·사업계획서 양식", "Quote and project-plan templates", "법인 양식 그대로 한글 파일로 만듭니다.", "Produces Korean files in your own format."),
        M("유지보수 계약 원장", "Maintenance contract ledger", "재계약·업셀 대상과 시기를 찾아냅니다.", "Finds renewal and upsell targets."),
        M("전결 기준·승인선", "Delegation and approval limits", "어디까지 초안하고 어디서 사람이 멈출지 정합니다.", "Sets where drafting ends and a person takes over."),
        M("입찰 참여 이력·실주 사유", "Tender history and loss reasons", "Bid/No-Bid 판단의 기준을 잡습니다.", "Sets the Bid/No-Bid baseline."),
        M("공고·입찰 공개 채널", "Public tender channels", "나라장터 등 공개 공고만 수집합니다.", "Collects public notices only.")
      ]
    },
    {
      id: "ETC", no: "08", ko: "기타 · 사내 AI 구축", en: "Other · in-house AI build",
      subko: "7대 업무에 딱 맞지 않는 업무·구축", suben: "Work that does not fit the seven, or a build",
      feeko: "범위 확정 후 견적", feeen: "Quoted after scoping", unit: ["식", "project"],
      materials: [
        M("업무 프로세스와 예외 처리", "Process and exception handling", "무엇을 자동화할지 경계를 긋습니다.", "Draws the automation boundary."),
        M("사용 중 시스템·계정·권한 목록", "Systems, accounts and permissions", "연동 가능 범위를 정합니다.", "Fixes the integration scope."),
        M("데이터 원천과 보관 위치", "Data sources and storage", "테넌트 격리 설계의 출발점입니다.", "The start of tenant isolation design."),
        M("개인정보 처리 흐름", "Personal-data flow", "수탁·위탁 고지 범위를 정합니다.", "Sets processor-notice scope."),
        M("사내 보안 정책·반출 규칙", "Security policy and egress rules", "나갈 수 있는 것과 없는 것을 정합니다.", "Splits what may and may not leave."),
        M("성과 KPI와 승인선", "KPIs and approval line", "성공 판정과 결재 지점을 정합니다.", "Fixes success and sign-off points.")
      ]
    }
  ];
  function svcById(id) { return SERVICES.filter(function (s) { return s.id === id; })[0] || null; }
  function svcName(s) { return s ? L(s.ko, s.en) : "—"; }
  function unitOf(s) { return s ? L(s.unit[0], s.unit[1]) : L("건", "items"); }

  /* ---------------- 실사례 프리셋 ---------------- */
  var PRESETS = [
    {
      id: "edc", tag: ["실사례", "Live case"], tagLive: true,
      ko: "EDC 콜센터 · 중복거래 확인", en: "EDC call centre · duplicate check",
      dko: "카드 중복거래 보류 확인 전화를 AI OB로 대체하는 파일럿. 스크립트·예외 사례는 받았고, 표본·보관 기준은 요청 중입니다.",
      den: "A pilot replacing duplicate-transaction confirmation calls with AI OB. Script and exception cases are in; samples and retention rules are pending.",
      service: "OB",
      fill: { title: "중복거래 보류 확인 전화 (가맹점 확인·무효 판정)", volume: 7920, current: "staff", head: "상담사 8명 · 하루 평균 보류 1,200건", market: "KR", lang: "ko", start: plusDays(15), sla: "bd24" },
      mats: ["got", "got", "req", "got", "got", "req", "none", "none"],
      terms: { pilot: "2w", report: "daily", pii: "masked", rec: "90", bill: "unit", length: "pilot" },
      meta: ["일 360콜 × 22일", "자료 4/8", "건당 과금"]
    },
    {
      id: "ax", tag: ["자사 운영", "Own case"], tagLive: false,
      ko: "기업 AX 위탁 · 사내 AI 구축", en: "Enterprise AX · in-house AI build",
      dko: "케이알시스가 자기 회사에서 먼저 돌린 AX 운영을 그대로 위탁하는 형태. 프로세스·권한·데이터 흐름은 있고, 연동 접점과 KPI는 조정 중입니다.",
      den: "The AX operation KRSYS ran inside its own company, delegated as-is. Process, permissions and data flow are in; integration points and KPIs are being aligned.",
      service: "ETC",
      fill: { title: "사내 AI 업무 설계·운영 위탁 (AX Cloud 기반)", volume: "", current: "staff", head: "현업 담당 3명 겸임", market: "KR", lang: "ko", start: plusDays(28), sla: "bd24" },
      mats: ["got", "got", "got", "got", "got", "req", "req", "none"],
      customMats: [
        M("현행 업무 프로세스와 예외 처리", "Current process and exceptions", "무엇을 자동화하고 무엇을 남길지 긋습니다.", "Draws what to automate and what to keep."),
        M("사용 중 시스템·계정·권한 목록", "Systems, accounts and permissions", "연동 가능 범위와 권한표의 출발점입니다.", "The base for integration scope and permissions."),
        M("데이터 원천과 보관 위치", "Data sources and storage", "테넌트 격리와 반출 금지 범위를 정합니다.", "Sets tenant isolation and egress limits."),
        M("개인정보 처리 흐름", "Personal-data flow", "수탁 고지와 마스킹 지점을 정합니다.", "Fixes processor notice and masking points."),
        M("사내 보안 정책·반출 규칙", "Security policy and egress rules", "나갈 수 있는 것과 없는 것을 나눕니다.", "Splits what may and may not leave."),
        M("연동 대상 API·DB 접점", "APIs and DB endpoints to integrate", "연동 공수와 일정을 가릅니다.", "Drives integration effort and schedule."),
        M("성과 KPI와 승인선", "KPIs and approval line", "성공 판정과 결재 지점을 정합니다.", "Fixes success and sign-off points."),
        M("현업 담당자·교육 계획", "Owners and training plan", "구축 후 운영이 멈추지 않게 합니다.", "Keeps operations running after the build.")
      ],
      terms: { pilot: "4w", report: "weekly", pii: "masked", rec: "none", bill: "mix", length: "12" },
      meta: ["자료 5/8", "4주 파일럿", "월정액"]
    },
    {
      id: "sales", tag: ["실사례", "Live case"], tagLive: true,
      ko: "영업부 AI · 견적·수주 관리", en: "Sales AI · quote and order management",
      dko: "케이알시스 영업부 5축(견적·거래처·영업지원·유지보수·영업기획)을 사내에 구축하는 건. 자료 6종 요청서를 만들었고, 아직 회수 전입니다.",
      den: "Building the five sales axes inside KRSYS. The six-item material request is drafted but not yet returned.",
      service: "ETC",
      fill: { title: "영업부 AI 5축 사내 구축 (견적·거래처·영업지원·유지보수·수주)", volume: "", current: "staff", head: "영업 담당·이사 3명", market: "KR", lang: "ko", start: plusDays(21), sla: "bd24" },
      mats: ["none", "req", "req", "none", "none", "none"],
      terms: { pilot: "2w", report: "weekly", pii: "no", rec: "none", bill: "monthly", length: "pilot" },
      meta: ["자료 요청서 발송 전", "6종 자료", "구축형"],
      customMats: [
        M("제품·서비스 마스터 카탈로그", "Product and service catalogue", "AI가 견적을 낼 때 기준이 되는 목록입니다.", "The list the AI quotes from."),
        M("표준 단가표와 할인 한도", "Price list and discount limits", "가견적과 정식 견적의 경계를 정합니다.", "Splits preliminary and formal quotes."),
        M("전결·승인선 기준", "Delegation of authority", "금액·할인율별 결재권자를 정합니다.", "Sets approvers by amount and discount."),
        M("견적서 양식·입찰(Bid/No-Bid) 기준", "Quote formats and bid/no-bid rules", "나라장터 참여 판단까지 붙입니다.", "Covers public tender decisions."),
        M("거래처·유지보수 계약 원장", "Customer and maintenance ledger", "갱신·장애 응대의 출발점입니다.", "The base for renewals and incidents."),
        M("KR OFFICE 연동 규격·사내 권한표", "KR OFFICE integration and permissions", "2027년 1월 결재 일원화 접점입니다.", "The 2027 sign-off integration point.")
      ]
    }
  ];

  /* ---------------- 상태 ---------------- */
  var STORE = "aidodo.bpo.consult.v1";
  var state = {
    preset: "", service: "", title: "", volume: "", current: "staff", head: "",
    market: "KR", lang: "ko", start: plusDays(14), sla: "bd24",
    mats: [], terms: { pilot: "2w", report: "weekly", pii: "masked", rec: "90", bill: "monthly", length: "12" },
    customMats: null
  };

  function materials() {
    if (state.customMats) return state.customMats;
    var s = svcById(state.service);
    return s ? s.materials : [];
  }
  function matStatus(i) { return state.mats[i] || "none"; }
  function matCount() {
    var list = materials(), got = 0;
    list.forEach(function (_, i) { if (matStatus(i) === "got") got++; });
    return { got: got, total: list.length };
  }

  /* ---------------- 저장 · 복원 ---------------- */
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        var copy = { preset: state.preset, service: state.service, title: state.title, volume: state.volume, current: state.current, head: state.head, market: state.market, lang: state.lang, start: state.start, sla: state.sla, mats: state.mats, terms: state.terms, custom: state.customMats ? state.customMats.map(function (m) { return { ko: m.ko, en: m.en, whyko: m.whyko, whyen: m.whyen }; }) : null };
        localStorage.setItem(STORE, JSON.stringify(copy));
      } catch (e) { /* 저장 실패는 무시 */ }
    }, 250);
  }
  function restore() {
    var raw = null;
    try { raw = localStorage.getItem(STORE); } catch (e) { return; }
    if (!raw) return;
    try {
      var d = JSON.parse(raw);
      ["preset", "service", "title", "volume", "current", "head", "market", "lang", "start", "sla"].forEach(function (k) {
        if (d[k] !== undefined && d[k] !== null) state[k] = d[k];
      });
      if (Array.isArray(d.mats)) state.mats = d.mats;
      if (d.terms) state.terms = Object.assign({}, state.terms, d.terms);
      if (Array.isArray(d.custom)) state.customMats = d.custom.map(function (m) { return M(m.ko, m.en, m.whyko, m.whyen); });
    } catch (e) { /* 손상된 저장값은 버린다 */ }
  }

  /* ---------------- 가견적 ---------------- */
  function estimate() {
    var s = svcById(state.service);
    if (!s) return null;
    var vol = Number(state.volume || 0);
    if (s.id === "OB") {
      if (!vol) return { kind: "need", text: L("물량을 입력하면 콜 단가 구간으로 계산합니다.", "Enter monthly volume to price by call tier.") };
      var tier = vol <= 3000 ? 1300 : vol <= 10000 ? 1100 : 900;
      var monthly = vol * tier;
      return {
        kind: "value", monthly: monthly, low: monthly, high: monthly,
        text: L("월 " + nf(vol) + "콜 × " + nf(tier) + "원 (" + (tier === 1300 ? "3,000콜 이하" : tier === 1100 ? "3,000~10,000콜" : "10,000콜 이상") + " 구간)",
          nf(vol) + " calls / month × KRW " + nf(tier)),
        pilot: Math.round(monthly / 22 * 10)
      };
    }
    if (s.id === "CS") {
      if (!vol) return { kind: "band", low: 990000, high: 1500000, text: L("월 99만~150만 원 (월 2,000건 + 통화 300분 기본 포함 · VAT 별도)", "KRW 990,000–1,500,000 / month (2,000 tickets + 300 call minutes included)") };
      var covered = vol > 4500 ? 4500 : 2000;
      var base = vol > 4500 ? 1500000 : 990000;
      var over = Math.max(0, vol - covered) * 350;
      return {
        kind: "value", monthly: base + over, low: 990000 + over, high: 1500000 + over,
        text: L("기본 " + nf(covered) + "건 + 초과 건당 350원 · 통화 분당 550원", "Base " + nf(covered) + " tickets, KRW 350 per extra ticket, KRW 550 per call minute")
      };
    }
    var band = { GLOBAL: [990000, 1590000], TRADE: [990000, 1590000], FIN: [850000, 2500000], RESEARCH: [990000, 1590000], ETC: null }[s.id];
    if (!band) return { kind: "scope", text: L("업무 범위와 연동 접점을 확정한 뒤 견적합니다. 파일럿은 별도 산정합니다.", "Quoted after scope and integration points are fixed. Pilot priced separately.") };
    return {
      kind: "band", low: band[0], high: band[1],
      text: L("월 " + manwon(band[0]) + " ~ " + manwon(band[1]) + " (기본 포함 물량 기준 · VAT 별도)", "KRW " + nf(band[0]) + " – " + nf(band[1]) + " / month")
    };
  }

  /* ---------------- 사업성 점수 · 리스크 ---------------- */
  function scoreOf() {
    var s = svcById(state.service);
    if (!s) return null;
    var mc = matCount();
    var ratio = mc.total ? mc.got / mc.total : 0;
    var vol = Number(state.volume || 0);
    var d = daysFromNow(state.start);
    var base = 34;
    var why = [];

    base += Math.round(ratio * 36);
    why.push({
      ok: ratio >= 0.6,
      text: L("자료 수합 " + mc.got + "/" + mc.total + " (" + Math.round(ratio * 100) + "%)", "Materials " + mc.got + "/" + mc.total + " (" + Math.round(ratio * 100) + "%)")
    });
    if (vol > 0) { base += 8; why.push({ ok: true, text: L("물량이 숫자로 확인됨 (" + nf(vol) + " " + unitOf(s) + "/월)", "Volume quantified (" + nf(vol) + " per month)") }); }
    else { why.push({ ok: false, text: L("물량 미확정 — 단가 구간을 정할 수 없음", "Volume unknown — no price tier") }); }
    if (state.title.trim()) { base += 4; why.push({ ok: true, text: L("업무 정의가 한 줄로 정리됨", "Scope defined in one line") }); }
    else { why.push({ ok: false, text: L("세부 업무가 비어 있음", "Scope line is empty") }); }
    if (d !== null && d >= 14) { base += 7; why.push({ ok: true, text: L("희망 시작일까지 " + d + "일 — 준비 기간 확보", d + " days to the requested start") }); }
    else if (d !== null && d >= 0) { base += 2; why.push({ ok: false, text: L("시작일까지 " + d + "일 — 자료 수합이 촉박", "Only " + d + " days to start — materials will be tight") }); }
    else { why.push({ ok: false, text: L("희망 시작일이 비었거나 지났음", "Start date missing or past") }); }

    if (state.market === "KR" && state.lang === "ko") { base += 4; why.push({ ok: true, text: L("국내·한국어 — 검수 부담이 가장 낮음", "Domestic, Korean — lowest review burden") }); }
    else { why.push({ ok: false, text: L("해외·다국어 — 원어 검수 1회 필요", "Overseas or multilingual — needs a native review") }); }

    if (state.terms.pii === "raw") { base -= 12; why.push({ ok: false, text: L("개인정보 원문 처리 — 대표 승인 필요", "Raw personal data — owner approval required") }); }
    else if (state.terms.pii === "masked") { base -= 3; why.push({ ok: true, text: L("마스킹 처리 — 전송 전 검수로 통제", "Masked processing — controlled by pre-send review") }); }
    if (state.sla === "24x7") { base -= 5; why.push({ ok: false, text: L("24시간 365일 — 야간 예외 인계 필요", "24/7 — night exception handover needed") }); }

    base = Math.max(0, Math.min(100, base));
    var verdict = base >= 74 ? "go" : base >= 55 ? "cond" : "hold";
    return { score: base, verdict: verdict, why: why };
  }

  function verdictLabel(v) {
    if (v === "go") return L("진행 권장", "Proceed");
    if (v === "cond") return L("조건부 진행", "Proceed with conditions");
    return L("자료 보완 필요", "More materials needed");
  }

  function risksOf() {
    var s = svcById(state.service);
    if (!s) return [];
    var mc = matCount();
    var out = [];
    var missing = mc.total - mc.got;
    if (missing > 0) {
      out.push({
        hi: mc.got / Math.max(1, mc.total) < 0.5,
        t: L("자료 " + missing + "건 미확보", missing + " materials still missing"),
        m: L("미확보 자료를 착수 전에 요청하고, 파일럿 첫 주에 실측으로 보완합니다. 절반 미만이면 견적을 확정하지 않습니다.", "Request the missing items before start and fill gaps by measurement in week one. Below half, no quote is fixed.")
      });
    }
    if (s.id === "OB") {
      out.push({ hi: false, t: L("무효·모호 판정 오류", "Wrong void or ambiguous verdict"), m: L("무효는 자동 전송하지 않고 사람 승인 뒤 처리하고, 판정 근거를 TRACE에 남깁니다.", "Voids never send automatically; a human approves and the basis is logged.") });
    }
    if (s.id === "CS") {
      out.push({ hi: false, t: L("환불·보상 오응대", "Wrong refund or compensation"), m: L("보상·환불은 승인선 통과 후 실행하고, 감정 케이스는 즉시 사람에게 넘깁니다.", "Refunds run only after approval; emotional cases go straight to a person.") });
    }
    if (s.id === "GLOBAL") {
      out.push({ hi: false, t: L("단가·MOQ 임의 약속", "Invented price or MOQ"), m: L("기준표 밖의 숫자는 발송하지 않고 승인 대기로 돌립니다.", "Numbers outside the table are queued for approval, not sent.") });
    }
    if (s.id === "TRADE") {
      out.push({ hi: false, t: L("서류 오류로 통관 지연", "Document error delaying clearance"), m: L("발송 전 체크리스트 검증, 통관 신고는 관세사가 수행합니다.", "Pre-send checklist; the broker files the declaration.") });
    }
    if (s.id === "FIN") {
      out.push({ hi: false, t: L("금액 불일치", "Amount mismatch"), m: L("증빙 없는 금액은 대조에서 제외하고 표시하며, 이체·결제는 실행하지 않습니다.", "Amounts without evidence are flagged, never transferred.") });
    }
    if (s.id === "RESEARCH" || s.id === "ETC") {
      out.push({ hi: false, t: L("출처·권한 없는 자료 사용", "Using data without source or rights"), m: L("공개 자료와 귀사 제공 자료만 쓰고, 출처 없는 수치는 '미확인'으로 분리합니다.", "Only public or client-provided data; unsourced figures are marked unconfirmed.") });
    }
    if (state.terms.pii === "raw") {
      out.push({ hi: true, t: L("개인정보 원문 처리", "Raw personal data"), m: L("국내 처리·접근 권한 분리·수탁 고지가 필요합니다. 대표 승인 없이는 착수하지 않습니다.", "Domestic processing, split access and processor notice are required. No start without owner approval.") });
    }
    if (Number(state.volume || 0) <= 0 && s.id !== "ETC") {
      out.push({ hi: true, t: L("물량 미확정", "Volume unknown"), m: L("파일럿 1주 실측 후 단가 구간을 확정하고, 구간이 바뀌면 견적을 다시 계산합니다.", "Fix the tier after one measured week and re-quote if the tier changes.") });
    }
    if (state.sla === "24x7") {
      out.push({ hi: false, t: L("야간·주말 품질", "Night and weekend quality"), m: L("야간은 정형 응대만, 예외는 다음 영업일 인계로 제한합니다.", "Nights handle scripted work only; exceptions wait for the next business day.") });
    }
    out.sort(function (a, b) { return (b.hi ? 1 : 0) - (a.hi ? 1 : 0); });
    return out.slice(0, 3);
  }

  function nextActions() {
    var s = svcById(state.service);
    var mc = matCount();
    var out = [];
    if (!s) return [L("먼저 맡길 업무를 고르십시오.", "Pick the work to delegate first.")];
    if (mc.total - mc.got > 0) out.push(L("미확보 자료 " + (mc.total - mc.got) + "건 요청 문구를 담당자에게 전달", "Send the request for " + (mc.total - mc.got) + " missing materials"));
    if (Number(state.volume || 0) <= 0) out.push(L("파일럿 1주차에 실측할 물량 기준을 정하기", "Agree the volume to measure in pilot week one"));
    out.push(L("파일럿 " + (state.terms.pilot === "4w" ? "4주" : state.terms.pilot === "skip" ? "생략" : "2주") + " 범위와 KPI를 한 장으로 확정", "Fix the " + (state.terms.pilot === "4w" ? "4-week" : state.terms.pilot === "skip" ? "no-pilot" : "2-week") + " pilot scope and KPIs"));
    if (state.terms.pii === "raw") out.push(L("개인정보 원문 처리는 대표 승인 상신 후 착수", "Raw personal data starts only after owner approval"));
    out.push(L("보안 확인서와 계약 조건을 확인한 뒤 대표 승인으로 상신", "Submit to owner approval after security and contract terms are checked"));
    return out.slice(0, 3);
  }

  /* ---------------- 수주 조건 ---------------- */
  function termStatus() {
    var list = [
      { key: "schedule", ok: Boolean(state.start), label: state.start ? L("일정 확정", "Schedule set") : L("시작일 미정", "Start date missing") },
      { key: "security", ok: state.terms.pii !== "raw", label: state.terms.pii === "raw" ? L("대표 승인 필요", "Owner approval") : L("기준 충족", "Within rules") },
      { key: "contract", ok: state.terms.length !== "pilot", label: state.terms.length === "pilot" ? L("파일럿 후 결정", "Decided after pilot") : L("기본 조건", "Standard terms") }
    ];
    return list;
  }
  function termOkCount() { return termStatus().filter(function (t) { return t.ok; }).length; }

  /* ---------------- 렌더 ---------------- */
  function renderServices() {
    var box = $("svcGrid");
    if (!box) return;
    box.innerHTML = SERVICES.map(function (s) {
      return '<div class="svc"><input type="radio" name="svc" id="svc-' + s.id + '" value="' + s.id + '"' + (state.service === s.id ? " checked" : "") + ">" +
        '<label for="svc-' + s.id + '"><span class="svc-no">' + s.no + "</span>" +
        '<span class="svc-n">' + esc(svcName(s)) + "</span>" +
        '<span class="svc-p">' + esc(L(s.subko, s.suben)) + "</span>" +
        '<span class="svc-fee">' + esc(L(s.feeko, s.feeen)) + "</span></label></div>";
    }).join("");
  }

  function renderPresets() {
    var box = $("presetGrid");
    if (!box) return;
    box.innerHTML = PRESETS.map(function (p) {
      return '<button class="pre-btn" type="button" data-preset="' + p.id + '" aria-pressed="' + (state.preset === p.id) + '">' +
        '<span class="pre-top"><span class="pre-tag' + (p.tagLive ? " live" : "") + '">' + esc(L(p.tag[0], p.tag[1])) + "</span>" +
        '<span class="pre-name">' + esc(L(p.ko, p.en)) + "</span></span>" +
        "<p>" + esc(L(p.dko, p.den)) + "</p>" +
        '<span class="pre-meta">' + p.meta.map(function (m) { return "<span>" + esc(m) + "</span>"; }).join("") + "</span>" +
        '<span class="pre-go">' + L("이 사례로 시작 →", "Start from this case →") + "</span></button>";
    }).join("");
  }

  function renderMarkets() {
    var sel = $("f_market");
    if (!sel) return;
    sel.innerHTML = MARKETS.map(function (m) {
      return '<option value="' + m.v + '"' + (state.market === m.v ? " selected" : "") + ">" + esc(L(m.ko, m.en)) + "</option>";
    }).join("");
  }

  function fillForm() {
    if ($("f_title")) $("f_title").value = state.title;
    if ($("f_volume")) $("f_volume").value = state.volume;
    if ($("f_current")) $("f_current").value = state.current;
    if ($("f_head")) $("f_head").value = state.head;
    if ($("f_start")) $("f_start").value = state.start;
    if ($("f_sla")) $("f_sla").value = state.sla;
    if ($("f_lang")) $("f_lang").value = state.lang;
    renderMarkets();
    var u = $("volUnit");
    var s = svcById(state.service);
    if (u) u.textContent = unitOf(s);
  }

  function renderMaterials() {
    var box = $("matList");
    if (!box) return;
    var list = materials();
    if (!list.length) {
      box.innerHTML = '<li class="mat-row"><div><div class="mat-name">' + L("업무를 먼저 고르십시오.", "Choose the work first.") + "</div></div></li>";
      $("matDone").textContent = "0"; $("matTotal").textContent = "0"; $("matBar").style.width = "0%";
      return;
    }
    box.innerHTML = list.map(function (m, i) {
      var st = matStatus(i);
      return '<li class="mat-row ' + st + '"><div><div class="mat-name">' + esc(L(m.ko, m.en)) + '</div><div class="mat-why">' + esc(L(m.whyko, m.whyen)) + "</div></div>" +
        '<div class="mat-seg" role="group" aria-label="' + esc(L(m.ko, m.en)) + '">' +
        '<button type="button" data-mat="' + i + '" data-v="got" class="' + (st === "got" ? "on" : "") + '">' + L("보유", "Have") + "</button>" +
        '<button type="button" data-mat="' + i + '" data-v="req" class="' + (st === "req" ? "on" : "") + '">' + L("준비 중", "Pending") + "</button>" +
        '<button type="button" data-mat="' + i + '" data-v="none" class="' + (st === "none" ? "on" : "") + '">' + L("없음", "None") + "</button>" +
        "</div></li>";
    }).join("");
    var mc = matCount();
    $("matDone").textContent = String(mc.got);
    $("matTotal").textContent = String(mc.total);
    $("matBar").style.width = (mc.total ? Math.round((mc.got / mc.total) * 100) : 0) + "%";
  }

  function renderEstimate() {
    var e = estimate();
    var sc = scoreOf();
    var valEl = $("estValue"), basisEl = $("estBasis");
    if (!e) {
      valEl.textContent = "—"; basisEl.textContent = L("업무를 고르면 계산합니다.", "Pick the work to calculate.");
    } else if (e.kind === "value") {
      valEl.textContent = e.low === e.high ? manwon(e.monthly) : manwon(e.low) + " ~ " + manwon(e.high);
      basisEl.textContent = e.text + L(" · VAT 별도", " · VAT excluded");
    } else if (e.kind === "band") {
      valEl.textContent = manwon(e.low) + " ~ " + manwon(e.high);
      basisEl.textContent = e.text;
    } else {
      valEl.textContent = L("범위 확정 후 견적", "Quoted after scoping");
      basisEl.textContent = e.text;
    }
    if (!sc) {
      $("scoreNum").textContent = "—"; $("scoreBar").style.width = "0%"; $("scoreVerdict").textContent = "—";
      $("whyList").innerHTML = ""; $("riskList").innerHTML = ""; $("nextList").innerHTML = "";
      return;
    }
    $("scoreNum").textContent = String(sc.score);
    $("scoreBar").style.width = sc.score + "%";
    if ($("scoreBar").parentNode) $("scoreBar").parentNode.className = "score-bar2" + (sc.verdict === "go" ? " good" : sc.verdict === "hold" ? " warn" : "");
    $("scoreVerdict").textContent = verdictLabel(sc.verdict);
    $("whyList").innerHTML = sc.why.map(function (w) {
      return "<li>" + (w.ok ? "" : "⚠ ") + esc(w.text) + "</li>";
    }).join("");
    $("riskList").innerHTML = risksOf().map(function (r) {
      return '<li><div class="risk-t">' + (r.hi ? '<i class="hi">' + L("높음", "High") + "</i>" : "<i>" + L("중간", "Medium") + "</i>") + esc(r.t) + '</div><div class="risk-m">' + esc(r.m) + "</div></li>";
    }).join("");
    $("nextList").innerHTML = nextActions().map(function (a) { return "<li>" + esc(a) + "</li>"; }).join("");
  }

  function renderTerms() {
    var st = termStatus();
    st.forEach(function (t) {
      var fs = document.querySelector('.term[data-term="' + t.key + '"]');
      if (!fs) return;
      var chip = fs.querySelector("[data-chip]");
      if (chip) { chip.className = "t-chip " + (t.ok ? "ok" : "warn"); chip.textContent = t.label; }
    });
    var sum = $("termSum");
    if (sum) {
      var t = state.terms;
      sum.innerHTML = "<b>" + L("협의 요약", "Summary") + "</b> · " +
        esc(L("파일럿 ", "Pilot ") + (t.pilot === "4w" ? L("4주", "4 weeks") : t.pilot === "skip" ? L("생략", "none") : L("2주", "2 weeks"))) + " · " +
        esc(L("개인정보 ", "Privacy ") + (t.pii === "no" ? L("없음", "none") : t.pii === "masked" ? L("마스킹", "masked") : L("원문(승인 필요)", "raw (approval)"))) + " · " +
        esc(L("녹취 ", "Recording ") + (t.rec === "none" ? L("없음", "none") : L("보관 " + t.rec + "일", "kept " + t.rec + " days"))) + " · " +
        esc(L("과금 ", "Billing ") + (t.bill === "monthly" ? L("월정액", "monthly") : t.bill === "unit" ? L("건당", "per unit") : L("기본료+초과", "base + overage"))) + " · " +
        esc(L("기간 ", "Term ") + (t.length === "pilot" ? L("파일럿 후", "after pilot") : t.length + L("개월", " months")));
    }
  }

  function summaryText() {
    var s = svcById(state.service);
    var mc = matCount();
    var e = estimate();
    var sc = scoreOf();
    var list = materials();
    var missing = [];
    list.forEach(function (m, i) { if (matStatus(i) !== "got") missing.push(L(m.ko, m.en)); });
    var estTxt = !e ? "—" : e.kind === "value" ? manwon(e.monthly) + " (" + e.text + ")" : e.kind === "band" ? manwon(e.low) + " ~ " + manwon(e.high) : e.text;
    var slaEl = $("f_sla");
    var slaTxt = slaEl && slaEl.selectedOptions && slaEl.selectedOptions[0] ? slaEl.selectedOptions[0].textContent : state.sla;
    var lines = [
      "[BPO 협의 접수] " + (state.title || svcName(s)),
      "· 업무: " + svcName(s) + (state.title ? " — " + state.title : ""),
      "· 물량: " + (state.volume ? nf(state.volume) + " " + unitOf(s) + "/월" : "미확정") + " · 대상 " + marketLabel(state.market) + " · 언어 " + langLabel(state.lang),
      "· 희망 시작: " + (state.start || "미정") + " · 응답 " + slaTxt,
      "· 자료 " + mc.got + "/" + mc.total + " 확보 — 미확보: " + (missing.length ? missing.slice(0, 4).join(", ") + (missing.length > 4 ? " 외 " + (missing.length - 4) : "") : "없음"),
      "· 가견적 초안: " + estTxt + " · VAT 별도",
      "· 사업성: " + (sc ? verdictLabel(sc.verdict) + " " + sc.score + "점" : "—"),
      "· 리스크: " + risksOf().map(function (r) { return r.t; }).join(" / "),
      "· 수주 협의: 일정 " + termStatus()[0].label + " · 보안 " + termStatus()[1].label + " · 계약 " + termStatus()[2].label,
      "· 접수 경로: bpo.aidodo.kr/consult/ (BPO 업무 협의 데스크)"
    ];
    return lines.filter(Boolean).join("\n");
  }

  function renderRail() {
    var s = svcById(state.service);
    var mc = matCount();
    var e = estimate();
    var sc = scoreOf();
    var pct = 0;
    if (s) pct += 25;
    if (state.title.trim()) pct += 10;
    if (Number(state.volume || 0) > 0) pct += 10;
    if (mc.total) pct += Math.round((mc.got / mc.total) * 25);
    if (state.start) pct += 10;
    pct += termOkCount() * 6;
    pct = Math.min(100, pct);

    $("railPct").textContent = String(pct) + "%";
    $("railNote").textContent = !s
      ? L("업무를 고르면 초안이 만들어집니다.", "Pick the work and the draft builds itself.")
      : L("접수 전 초안입니다. 값을 바꾸면 바로 다시 계산합니다.", "Draft only. Change a value and it recalculates.");
    $("rSvc").textContent = s ? svcName(s) : "—";
    $("rVol").textContent = state.volume ? nf(state.volume) + " " + unitOf(s) + L("/월 · ", " / mo · ") + marketLabel(state.market) : "—";
    $("rMat").textContent = mc.total ? mc.got + " / " + mc.total + " (" + Math.round((mc.got / mc.total) * 100) + "%)" : "—";
    $("rEst").textContent = !e ? "—" : e.kind === "value" ? manwon(e.monthly) : e.kind === "band" ? manwon(e.low) + " ~ " + manwon(e.high) : L("범위 확정 후", "After scoping");
    $("rScore").textContent = sc ? sc.score + " / 100 · " + verdictLabel(sc.verdict) : "—";
    $("rTerms").textContent = termOkCount() + " / 3 · " + termStatus().filter(function (t) { return !t.ok; }).map(function (t) { return t.label; }).join(", ");

    $("st1").textContent = s ? svcName(s) : L("미선택", "Not chosen");
    $("st1").className = "ws-state" + (s ? " ok" : "");
    $("st2").textContent = state.volume ? nf(state.volume) + " " + unitOf(s) : state.title ? L("물량 미입력", "No volume") : L("미입력", "Empty");
    $("st2").className = "ws-state" + (state.volume ? " ok" : " warn");
    $("st3").textContent = mc.total ? mc.got + " / " + mc.total : L("0 / 0", "0 / 0");
    $("st3").className = "ws-state" + (mc.total && mc.got === mc.total ? " ok" : mc.got === 0 ? " warn" : "");
    $("st4").textContent = sc ? verdictLabel(sc.verdict) : L("계산 전", "Not yet");
    $("st4").className = "ws-state" + (sc && sc.verdict === "go" ? " ok" : sc ? " warn" : "");
    $("st5").textContent = termOkCount() + " / 3";
    $("st5").className = "ws-state" + (termOkCount() === 3 ? " ok" : " warn");
  }

  function renderSummaryBox() {
    var box = $("sumBox");
    if (!box) return;
    var s = svcById(state.service);
    var mc = matCount();
    var e = estimate();
    var sc = scoreOf();
    box.innerHTML = "<h4>" + L("접수할 내용", "What will be submitted") + "</h4><dl>" +
      "<dt>" + L("업무", "Work") + "</dt><dd>" + esc(s ? svcName(s) : "—") + (state.title ? " — " + esc(state.title) : "") + "</dd>" +
      "<dt>" + L("물량", "Volume") + "</dt><dd>" + esc(state.volume ? nf(state.volume) + " " + unitOf(s) + L("/월", " / month") + " · " + marketLabel(state.market) : L("미확정", "Unknown")) + "</dd>" +
      "<dt>" + L("자료", "Materials") + "</dt><dd>" + esc(mc.got + " / " + mc.total + L(" 확보", " collected")) + "</dd>" +
      "<dt>" + L("가견적", "Estimate") + "</dt><dd>" + esc(!e ? "—" : e.kind === "value" ? manwon(e.monthly) : e.kind === "band" ? manwon(e.low) + " ~ " + manwon(e.high) : L("범위 확정 후", "After scoping")) + "</dd>" +
      "<dt>" + L("사업성", "Viability") + "</dt><dd>" + esc(sc ? verdictLabel(sc.verdict) + " · " + sc.score + L("점", " pts") : "—") + "</dd>" +
      "<dt>" + L("수주 조건", "Terms") + "</dt><dd>" + esc(termStatus().map(function (t) { return t.label; }).join(" · ")) + "</dd>" +
      "</dl>";
  }

  function renderAll() {
    renderMaterials();
    renderEstimate();
    renderTerms();
    renderRail();
    renderSummaryBox();
  }

  /* ---------------- 프리셋 적용 ---------------- */
  function applyPreset(id) {
    var p = PRESETS.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    state.preset = id;
    state.service = p.service;
    state.title = p.fill.title;
    state.volume = String(p.fill.volume || "");
    state.current = p.fill.current;
    state.head = p.fill.head;
    state.market = p.fill.market;
    state.lang = p.fill.lang;
    state.start = p.fill.start;
    state.sla = p.fill.sla;
    state.customMats = p.customMats || null;
    state.mats = (p.mats || []).slice();
    state.terms = Object.assign({}, state.terms, p.terms || {});
    renderServices();
    renderPresets();
    fillForm();
    syncTermSelects();
    renderAll();
    save();
    toast(L("실사례 기준으로 채웠습니다. 물량·자료 상태는 바꿔도 됩니다.", "Filled from the case. Volume and materials can be edited."));
    var el = $("s3");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function syncTermSelects() {
    var t = state.terms;
    var map = { pilot: t.pilot, report: t.report, pii: t.pii, rec: t.rec, bill: t.bill, length: t.length };
    Object.keys(map).forEach(function (k) {
      var el = document.querySelector('[data-tf="' + k + '"]');
      if (el) el.value = map[k];
    });
  }

  /* ---------------- 상호작용 ---------------- */
  function onService(id) {
    if (state.service === id) return;
    state.service = id;
    state.preset = "";
    state.customMats = null;
    state.mats = [];
    fillForm();
    renderPresets();
    renderAll();
    save();
  }

  document.addEventListener("click", function (e) {
    var g = e.target.closest("[data-goto]");
    if (g) {
      var el = $(g.getAttribute("data-goto"));
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var pre = e.target.closest("[data-preset]");
    if (pre) { applyPreset(pre.getAttribute("data-preset")); return; }
    var mat = e.target.closest("[data-mat]");
    if (mat) {
      var i = Number(mat.getAttribute("data-mat"));
      var v = mat.getAttribute("data-v");
      state.mats[i] = state.mats[i] === v && v !== "none" ? "none" : v;
      renderMaterials(); renderEstimate(); renderRail(); renderSummaryBox(); save();
      return;
    }
  });

  var rb = $("svcGrid");
  if (rb) rb.addEventListener("change", function (e) {
    if (e.target && e.target.name === "svc") onService(e.target.value);
  });

  function bindField(id, key, isNum) {
    var el = $(id);
    if (!el) return;
    el.addEventListener("input", function () {
      state[key] = isNum ? el.value.replace(/[^0-9]/g, "") : el.value;
      renderEstimate(); renderRail(); renderSummaryBox(); save();
      if (key === "volume") { $("st2").textContent = state.volume ? nf(state.volume) + " " + unitOf(svcById(state.service)) : L("물량 미입력", "No volume"); }
    });
    el.addEventListener("change", function () {
      state[key] = isNum ? el.value.replace(/[^0-9]/g, "") : el.value;
      renderEstimate(); renderRail(); renderSummaryBox(); save();
    });
  }
  bindField("f_title", "title");
  bindField("f_volume", "volume", true);
  bindField("f_head", "head");
  bindField("f_start", "start");

  ["f_current", "f_market", "f_lang", "f_sla"].forEach(function (id) {
    var el = $(id);
    if (!el) return;
    el.addEventListener("change", function () {
      var key = { f_current: "current", f_market: "market", f_lang: "lang", f_sla: "sla" }[id];
      state[key] = el.value;
      renderEstimate(); renderRail(); renderSummaryBox(); save();
    });
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-tf]"), function (el) {
    el.addEventListener("change", function () {
      state.terms[el.getAttribute("data-tf")] = el.value;
      renderTerms(); renderEstimate(); renderRail(); renderSummaryBox(); save();
    });
  });

  /* ---------------- 복사 ---------------- */
  function copyText(txt, okMsg) {
    function done() { toast(okMsg); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast(L("복사하지 못했습니다. 직접 선택해 주십시오.", "Could not copy. Please select the text.")); }
      document.body.removeChild(ta);
    }
  }

  var copyReq = $("copyReq");
  if (copyReq) copyReq.addEventListener("click", function () {
    var list = materials(), miss = [];
    list.forEach(function (m, i) { if (matStatus(i) !== "got") miss.push("· " + L(m.ko, m.en)); });
    if (!miss.length) { toast(L("미확보 자료가 없습니다.", "No missing materials.")); return; }
    var s = svcById(state.service);
    var txt = L("안녕하세요. " + svcName(s) + " 업무 위탁 검토를 위해 아래 자료를 요청드립니다.\n\n", "Hello,\n\nTo review delegating " + svcName(s) + ", we would like the following:\n\n") +
      miss.join("\n") +
      L("\n\n형식은 평소 쓰시는 파일 그대로 주시면 됩니다. 받는 대로 범위와 가견적을 확정하겠습니다.", "\n\nYour existing files are fine. Once received we will fix the scope and the estimate.") +
      "\n\n— KRSYS Inc. · AIDODO AI BPO · godori@aidodo.kr";
    copyText(txt, L("요청 문구를 복사했습니다.", "Request text copied."));
  });

  var copySum = $("copySum");
  if (copySum) copySum.addEventListener("click", function () {
    if (!state.service) { toast(L("먼저 업무를 고르십시오.", "Choose the work first.")); return; }
    copyText(summaryText(), L("협의 요약을 복사했습니다.", "Summary copied."));
  });

  /* ---------------- 접수 ---------------- */
  var API = "https://api.aidodo.kr/api/rfq";
  var form = $("consultForm");
  function err(msg) {
    var el = $("cfErr");
    if (!el) return;
    if (!msg) { el.className = "cf-err"; el.textContent = ""; return; }
    el.className = "cf-err show"; el.textContent = msg;
  }

  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      err("");
      if (!state.service) { err(L("① 에서 맡길 업무를 먼저 고르십시오.", "Choose the work in step ① first.")); $("s1").scrollIntoView({ behavior: "smooth" }); return; }
      var company = $("c_company").value.trim();
      var email = $("c_email").value.trim();
      var name = $("c_name").value.trim();
      var phone = $("c_phone").value.trim();
      if (!company) { err(L("회사명을 입력해 주십시오.", "Enter the company name.")); $("c_company").focus(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err(L("이메일 주소를 확인해 주십시오.", "Check the email address.")); $("c_email").focus(); return; }
      var consent = $("c_consent");
      if (consent && !consent.checked) { consent.setAttribute("aria-invalid", "true"); consent.focus(); err(L("개인정보 수집·이용 동의가 필요합니다.", "Please agree to the data use notice.")); return; }
      if (consent) consent.removeAttribute("aria-invalid");

      var msg = summaryText();
      msg += "\n· 담당자 연락처: " + (phone || "미기재") + (state.head ? "\n· 현재 처리: " + $("f_current").selectedOptions[0].textContent + " (" + state.head + ")" : "");

      var payload = {
        site: "bpo",
        company: company,
        name: name,
        email: email,
        market: marketLabel(state.market) + " · " + svcName(svcById(state.service)),
        category: svcName(svcById(state.service)),
        quantity: (state.volume ? nf(state.volume) + " " + unitOf(svcById(state.service)) + "/월" : "미확정"),
        message: msg,
        vertical: "AI Outsourcing (BPO)",
        role: "BPO",
        source: location.href,
        lang: cur,
        company_url: $("c_url") ? $("c_url").value : ""
      };

      var btn = $("submitBtn");
      btn.disabled = true;
      var old = btn.textContent;
      btn.textContent = L("접수 중…", "Submitting…");

      fetch(API, {
        method: "POST",
        mode: "cors",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (b) { return { status: res.status, body: b }; });
      }).then(function (r) {
        btn.disabled = false;
        btn.textContent = old;
        if (r.status === 201 || r.status === 200) {
          showDone(r.body && r.body.id ? r.body.id : "", payload);
        } else if (r.status === 429) {
          err(L("접수가 많아 잠시 제한되었습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주십시오.", "Too many submissions. Retry shortly or email godori@aidodo.kr."));
        } else if (r.status === 400) {
          var f = (r.body && r.body.fields) || {};
          err(f.email ? L("이메일 주소를 확인해 주십시오.", "Check the email address.") : f.company ? L("회사명을 입력해 주십시오.", "Enter the company name.") : L("접수에 실패했습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주십시오.", "Submission failed. Retry or email godori@aidodo.kr."));
        } else {
          err(L("접수에 실패했습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주십시오.", "Submission failed. Retry or email godori@aidodo.kr."));
        }
      }).catch(function () {
        btn.disabled = false;
        btn.textContent = old;
        err(L("네트워크 응답이 없습니다. 다시 시도하시거나 godori@aidodo.kr 으로 보내 주십시오.", "No network response. Retry or email godori@aidodo.kr."));
      });
    });
  }

  function showDone(id, payload) {
    var box = $("doneBox");
    if (!box) return;
    form.hidden = true;
    var s = svcById(state.service);
    var sc = scoreOf();
    box.hidden = false;
    box.innerHTML = "<h4>" + L("협의를 접수했습니다.", "Your consultation is in.") + "</h4>" +
      '<p class="d-no">' + (id ? L("접수번호 ", "Reference ") + esc(id) : L("접수되었습니다 · 접수번호는 메일로 안내드립니다.", "Received — the reference will arrive by email.")) + "</p>" +
      '<ul class="done-steps">' +
      "<li><b>1.</b>" + esc(L("영업일 1일 안에 영업기획이 확인해 자료·물량을 정리합니다.", "Within one business day, sales planning reviews materials and volume.")) + "</li>" +
      "<li><b>2.</b>" + esc(L("수주·업무협의가 일정·보안·계약 조건 초안을 보냅니다.", "Order management then sends draft schedule, security and contract terms.")) + "</li>" +
      "<li><b>3.</b>" + esc(L("금액·계약·보안 예외는 대표 승인 뒤 확정됩니다.", "Amounts, contracts and security exceptions are fixed after owner approval.")) + "</li>" +
      "</ul>" +
      "<p class=\"d-no\" style=\"font-family:inherit;font-weight:600;color:#334155\">" + esc(L("현재 초안: ", "Draft now: ") + (s ? svcName(s) : "") + " · " + (sc ? verdictLabel(sc.verdict) + " " + sc.score + "점" : "")) + "</p>" +
      "<details><summary>" + L("전송한 요약 보기", "View what was sent") + "</summary><pre>" + esc(payload.message) + "</pre></details>";
    box.scrollIntoView({ behavior: "smooth", block: "center" });
    try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ }
  }

  /* ---------------- toast ---------------- */
  var toastEl = null, toastT = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "cf-toast";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove("show"); }, 2600);
  }

  /* ---------------- i18n ---------------- */
  function apply(lang) {
    cur = lang === "en" ? "en" : "ko";
    var dict = cur === "en" ? EN : KO;
    i18nNodes.forEach(function (n) {
      var k = n.getAttribute("data-i18n");
      var v = Object.prototype.hasOwnProperty.call(dict, k) ? dict[k] : KO[k];
      if (typeof v === "string") n.innerHTML = v;
    });
    phNodes.forEach(function (n) {
      var k = n.getAttribute("data-i18n-ph");
      var v = cur === "en" && typeof EN[k] === "string" ? EN[k] : PH_KO[k];
      if (typeof v === "string") n.setAttribute("placeholder", v);
    });
    document.documentElement.setAttribute("lang", cur);
    document.title = cur === "en" && EN.cfMetaTitle ? EN.cfMetaTitle : titleKO;
    if (descEl) descEl.setAttribute("content", cur === "en" && EN.cfMetaDesc ? EN.cfMetaDesc : descKO);
    var sel = document.querySelector("[data-lang-select]");
    if (sel) sel.value = cur;
    var code = document.querySelector("[data-lang-code]");
    if (code) code.textContent = cur.toUpperCase();
    try { localStorage.setItem("aidodo-bpo-lang", cur); } catch (e) {}
    renderServices(); renderPresets(); renderMaterials(); renderEstimate(); renderTerms(); renderRail(); renderSummaryBox();
    if ($("f_market")) { var mv = $("f_market").value; renderMarkets(); $("f_market").value = mv; }
    if ($("f_lang")) { /* 옵션은 정적 */ }
    syncTermSelects();
  }

  var langSel = document.querySelector("[data-lang-select]");
  if (langSel) langSel.addEventListener("change", function () { apply(langSel.value); });

  /* ---------------- 시작 ---------------- */
  restore();
  renderServices();
  renderPresets();
  fillForm();
  syncTermSelects();
  renderAll();

  var q = null;
  try { q = new URLSearchParams(location.search).get("lang"); } catch (e) {}
  var stored = null;
  try { stored = localStorage.getItem("aidodo-bpo-lang"); } catch (e) {}
  if (q === "en" || q === "ko") apply(q);
  else if (stored === "en") apply("en");

  document.documentElement.classList.add("cf-ready");
})();
