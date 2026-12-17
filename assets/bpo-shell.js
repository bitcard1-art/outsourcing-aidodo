/* AIDODO AI 아웃소싱 (bpo.aidodo.kr) — 좌측 레일 동작 + 판크 × 피클 사전 조율 보드. 2026-12-17. */
(function () {
  "use strict";

  function lang() {
    var l = document.documentElement.getAttribute("lang") || "ko";
    return l.indexOf("en") === 0 ? "en" : "ko";
  }
  function T(ko, en) { return lang() === "ko" ? ko : en; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function won(n) {
    try { return Number(n).toLocaleString(lang() === "ko" ? "ko-KR" : "en-US"); } catch (e) { return String(n); }
  }

  /* ================= 레일 — 데스크톱·모바일 공통 기본 접힘 · ☰ 서랍 ================= */
  var rail = document.getElementById("bpoRail");
  var veil = document.getElementById("railVeil");
  var openBtn = document.querySelector("[data-rail-open]");
  var closeBtns = Array.prototype.slice.call(document.querySelectorAll("[data-rail-close]"));

  function isOpen() { return document.body.classList.contains("rail-open"); }
  function sync() {
    if (openBtn) openBtn.setAttribute("aria-expanded", isOpen() ? "true" : "false");
    if (veil) veil.hidden = !isOpen();
  }
  function openRail() {
    if (!rail) return;
    document.body.classList.add("rail-open");
    sync();
    var first = rail.querySelector('.rail-a[aria-current="true"]') || rail.querySelector(".rail-a");
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeRail() {
    document.body.classList.remove("rail-open");
    sync();
  }
  if (openBtn) openBtn.addEventListener("click", function () { isOpen() ? closeRail() : openRail(); });
  closeBtns.forEach(function (b) { b.addEventListener("click", closeRail); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) closeRail(); });
  /* 서랍에서 메뉴를 누르면 닫는다 — 같은 페이지 앵커·다른 화면 이동 모두. 새 탭 링크는 그대로 둔다. */
  if (rail) {
    rail.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a") : null;
      if (!a) return;
      if (a.getAttribute("target") === "_blank") return;
      closeRail();
    });
  }
  /* 창 폭을 넓히거나 줄여도 접힘이 기본값 — 넓은 화면에서 자동으로 펴지 않는다. */
  sync();

  /* 스크롤 위치에 따라 레일 항목을 표시한다. */
  var spyLinks = Array.prototype.slice.call(document.querySelectorAll(".bpo-rail a[href^='#']"));
  var spyTargets = spyLinks.map(function (a) {
    var id = a.getAttribute("href").slice(1);
    return { a: a, el: id ? document.getElementById(id) : null };
  }).filter(function (x) { return !!x.el; });

  function spy() {
    if (!spyTargets.length) return;
    var y = window.scrollY + 160;
    var current = null;
    spyTargets.forEach(function (t) {
      var top = t.el.getBoundingClientRect().top + window.scrollY;
      if (top <= y) current = t;
    });
    if (!current) current = null;
    spyTargets.forEach(function (t) {
      if (t === current) t.a.setAttribute("aria-current", "true");
      else t.a.removeAttribute("aria-current");
    });
  }
  var ticking = false;
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { spy(); ticking = false; });
  }, { passive: true });
  spy();

  /* ================= 판크 × 피클 사전 조율 보드 ================= */
  var board = document.getElementById("pnBoard");
  if (!board) return;

  var TASKS = {
    ob_call: {
      no: "01", ko: "아웃바운드 콜센터 (정형 OB)", en: "Outbound contact centre (scripted OB)",
      who: "김도윤", whoEn: "Doyun Kim", role: { ko: "EDC 중복거래·아웃바운드 총괄 (28년 차)", en: "EDC duplicate-charge & outbound lead (28 yrs)" },
      card: "https://panc.krsys.net/c/cmxoaz62m00e8exbtdjodi2nx", img: "assets/staff/kimdoyun.jpg",
      unit: "call",
      band: { ko: "월 기본료 없음 · 파일럿 실측 볼륨으로 단가 확정", en: "No monthly base fee — the rate is fixed from the pilot volume" },
      human: { ko: ["예외 응대·민감 케이스", "법정 고지 최종 확인", "발신 대상·DNC 기준 승인"], en: ["Exception and sensitive cases", "Final check of statutory notices", "Approval of call lists and DNC rules"] },
      docs: { ko: ["상담 스크립트", "필수 고지 문구", "고객·가맹점 리스트", "DNC·발신 제한 기준"], en: ["Call script", "Required notices", "Customer list", "DNC and calling rules"] },
      guard: { ko: "정형 업무로 범위 한정 · 실제 발신은 승인 후", en: "Limited to scripted work · real calls only after approval" }
    },
    cs_24h: {
      no: "02", ko: "24시간 고객 CS · 1차 응대", en: "24h customer CS · first response",
      who: "서지연", whoEn: "Jiyeon Seo", role: { ko: "인바운드 CS·환불·클레임 총괄 (26년 차)", en: "Inbound CS, refund and claims lead (26 yrs)" },
      card: "https://panc.krsys.net/c/cmxoamvkj00caexbtngguovkx", img: "assets/staff/seojiyeon.jpg",
      unit: "case", included: 2000, extra: 350,
      band: { ko: "월 99만 원대 ~ 150만 원대 (부가세 별도)", en: "KRW 0.99M–1.5M per month (VAT excluded)" },
      human: { ko: ["환불·보상·예외 승인", "감정이 격한 케이스", "응대 기준·금지 표현 확정"], en: ["Refunds, compensation and exceptions", "Escalated or emotional cases", "Reply rules and forbidden wording"] },
      docs: { ko: ["FAQ·상품 정보", "주문·배송 조회 경로", "환불·보상 기준", "개인정보 처리 위탁 계약"], en: ["FAQ and product info", "Order and delivery lookup", "Refund and compensation rules", "Data-processing agreement"] },
      guard: { ko: "보상·환불은 승인선 통과 후 실행", en: "Compensation and refunds only after the approval line" }
    },
    global_sales: {
      no: "03", ko: "해외 영업 · 바이어 발굴", en: "Global sales · buyer discovery",
      who: "윤하린", whoEn: "Harin Yoon", role: { ko: "해외 바이어 매칭·영문 오퍼 총괄 (25년 차)", en: "Buyer matching and English offers lead (25 yrs)" },
      card: "https://panc.krsys.net/c/cmxogucfr00lids6zvlkhyqww", img: "assets/staff/yunharin.jpg",
      unit: "contact",
      band: { ko: "트랙 A 월 150만~300만 원 + 세팅비 200만~500만 원(1회) + 성사 수수료 FOB 5~7% · 트랙 B 순마진 50:50", en: "Track A KRW 1.5–3M/month + KRW 2–5M setup + 5–7% FOB success fee · Track B 50:50 net margin" },
      human: { ko: ["단가·독점·외상 조건", "계약 서명", "성사 수수료 정산"], en: ["Price, exclusivity and credit terms", "Contract signature", "Success-fee settlement"] },
      docs: { ko: ["제품 카탈로그·가격표", "인증·시험 성적서", "공장 출고가(FOB/EXW)", "영문 회사 소개"], en: ["Catalogue and price list", "Certificates and test reports", "Ex-works price (FOB/EXW)", "Company profile in English"] },
      guard: { ko: "없는 실적·임의 단가·임의 MOQ 금지 · 승인 범위 밖 견적 발송 차단", en: "No invented record, price or MOQ · quotes outside the approved range are blocked" }
    },
    trade_docs: {
      no: "04", ko: "수출입 서류 · 물류 수배", en: "Trade documents · logistics",
      who: "장민석", whoEn: "Minseok Jang", role: { ko: "관세·FTA 담당", en: "Customs and FTA" },
      card: "https://panc.krsys.net/c/cmxqs9rgs001a9w8xwszmdnrk", img: "assets/staff/jangminseok.jpg",
      unit: "set", included: 30, extra: 25000,
      band: { ko: "월 99만 원대 ~ 159만 원대 (부가세 별도)", en: "KRW 0.99M–1.59M per month (VAT excluded)" },
      human: { ko: ["서류 서명·날인", "관세사 통관 신고", "운임·일정 확정"], en: ["Signing and sealing documents", "Customs broker filing", "Freight and schedule decisions"] },
      docs: { ko: ["인보이스·패킹리스트 견본", "품목·HS코드", "거래처·인코텀즈", "포워더 후보"], en: ["Invoice and packing-list samples", "Items and HS codes", "Counterparties and Incoterms", "Forwarder candidates"] },
      guard: { ko: "정식 통관 신고는 관세사, 실제 운송은 포워더 몫 — 대체하지 않음", en: "Customs filing stays with the broker and carriage with the forwarder" }
    },
    finance_assist: {
      no: "05", ko: "재무 · 경리 · 정산 보조", en: "Finance · bookkeeping · settlement",
      who: "최민준", whoEn: "Minjun Choi", role: { ko: "인바운드 결제·정산·구독 관리 (25년 차)", en: "Inbound payment and settlement (25 yrs)" },
      card: "https://panc.krsys.net/c/cmxoe6wgx0058ds6zbzfwpt4a", img: "assets/staff/choeminjun.jpg",
      unit: "doc",
      band: { ko: "월 85만 원대 ~ 250만 원대 (범위·연동 건수에 따라)", en: "KRW 0.85M–2.5M per month by scope" },
      human: { ko: ["금액 확정", "이체·지급 승인", "신고 제출"], en: ["Final amounts", "Transfer and payment approval", "Statutory filing"] },
      docs: { ko: ["청구·세금계산서 양식", "입금·거래 내역", "미수금 기준", "회계 계정 체계"], en: ["Invoice and tax-invoice forms", "Payment records", "Receivables rules", "Chart of accounts"] },
      guard: { ko: "이체·결제 실행은 하지 않음 · 증빙 없는 금액은 대조 제외", en: "Never moves money · amounts without evidence are excluded" }
    },
    research_brief: {
      no: "06", ko: "리서치 · DB 구축 · 정기 브리핑", en: "Research · database · briefings",
      who: "오성진", whoEn: "Seongjin Oh", role: { ko: "B2B 수출입·소싱·인증 연결 (30년 차)", en: "B2B trade, sourcing and certification (30 yrs)" },
      card: "https://panc.krsys.net/c/cmxof0b86009ads6zgxk5xo08", img: "assets/staff/oseongjin.jpg",
      unit: "lead",
      band: { ko: "월 99만 원대 ~ 159만 원대 (부가세 별도)", en: "KRW 0.99M–1.59M per month (VAT excluded)" },
      human: { ko: ["리드 기준·우선순위 확정", "브리핑 대상 확정", "외부 발송 승인"], en: ["Lead criteria and priority", "Briefing targets", "Approval to send outside"] },
      docs: { ko: ["타깃 업종·지역", "기존 고객·거래처 목록", "브리핑 항목", "연락 가능 범위"], en: ["Target sectors and regions", "Existing customers", "Briefing items", "Allowed contact scope"] },
      guard: { ko: "출처 없는 수치 표기 금지 · 공개된 업무 연락처만 사용", en: "No unsourced figures · public business contacts only" }
    },
    sales_outsourcing: {
      no: "07", ko: "AI 영업 대행 아웃소싱 (B2B·공공)", en: "AI sales outsourcing (B2B and public)",
      who: "정태우", whoEn: "Taeu Jeong", role: { ko: "아웃바운드 재계약·이탈 방지 (27년 차)", en: "Renewal and retention outbound (27 yrs)" },
      card: "https://panc.krsys.net/c/cmxoetloi007rds6zvmmdnr83", img: "assets/staff/jeongtaeoo.jpg",
      unit: "bid",
      band: { ko: "업무 범위·공고 건수 확인 후 견적 (건당·월정액 협의)", en: "Quoted after scope and notice volume — per case or monthly" },
      human: { ko: ["최종 단가·할인·계약 조건", "입찰 참여 결정", "문서 서명·날인"], en: ["Final price, discount and terms", "Bid/no-bid decision", "Signing and sealing"] },
      docs: { ko: ["회사·실적 자료", "원가표·단가 기준", "기존 견적서·사업계획서", "유지보수 계약 원장"], en: ["Company and track record", "Cost table and pricing rules", "Existing quotes and plans", "Maintenance contract ledger"] },
      guard: { ko: "확인되지 않은 실적·단가 표기 금지 · 승인선을 넘는 견적 자동 발송 차단", en: "No unverified record or price · auto-sending quotes beyond the approval line is blocked" }
    },
    regulatory: {
      no: "08", ko: "수출입 규제·인증 BPO 데스크", en: "Trade regulatory & certification desk",
      who: "최도현", whoEn: "Dohyeon Choe", role: { ko: "규제 문서 검토 담당", en: "Regulatory document review" },
      card: "https://panc.krsys.net/c/cmxqs5wta000o9w8xu1c707iz", img: "assets/staff/choedohyeon.jpg",
      unit: "doc",
      band: { ko: "국가·품목·문서 수 확인 후 견적 (비수탁 · 인증기관 비용은 고객사 직접 결제)", en: "Quoted after countries, items and documents (non-custodial — certification fees paid directly by the client)" },
      human: { ko: ["신청 주체·서명 (현지 수입자·유통사)", "인증기관 선택·계약", "인증 비용 결제"], en: ["Applicant identity and signature (local importer or distributor)", "Choosing and contracting the certification body", "Paying certification fees"] },
      docs: { ko: ["제품 조성·성분표", "제조 공정·시설 정보", "기존 인증·시험 성적서", "목적국·수입자 정보"], en: ["Formula and ingredients", "Manufacturing process and facility", "Existing certificates and test reports", "Destination country and importer"] },
      guard: { ko: "승인·인증을 보장하지 않음 · AIDODO는 신청 대행·수탁자가 아님", en: "No approval is guaranteed · AIDODO is not the applicant or a custodian of funds" }
    },
    procurement: {
      no: "09", ko: "해외 공공조달·입찰 대응 데스크", en: "Global public procurement & tender desk",
      who: "박준영", whoEn: "Junyoung Park", role: { ko: "입찰 공고·지원사업 탐색 담당", en: "Tender and programme discovery" },
      card: "https://panc.krsys.net/c/cmxqtbje600cl9w8xcltdm3i6", img: "assets/staff/parkjunyoung.jpg",
      unit: "notice",
      band: { ko: "공고 건수·제안서 범위 확인 후 견적 (직접 투찰·법률 자문 아님)", en: "Quoted after notice volume and proposal scope (not a bidder, not legal advice)" },
      human: { ko: ["입찰 참여 결정", "최종 투찰가", "제출·서명"], en: ["Bid/no-bid decision", "Final bid price", "Submission and signature"] },
      docs: { ko: ["회사·실적·재무 자료", "제품·기술 설명서", "인증·시험 성적서", "기존 제안서"], en: ["Company, record and financials", "Product and technology description", "Certificates and test reports", "Existing proposals"] },
      guard: { ko: "낙찰·선정을 보장하지 않음 · 직접 투찰·법률 자문이 아님", en: "No award is guaranteed · not a bidder and not legal advice" }
    }
  };

  var taskSel = document.getElementById("pnTask");
  var volEl = document.getElementById("pnVol");
  var startEl = document.getElementById("pnStart");
  var deskBox = document.getElementById("pnDesk");
  var outBox = document.getElementById("pnOut");

  function current() { return TASKS[taskSel.value] || TASKS.cs_24h; }

  function calc(t, vol) {
    if (t.unit === "call") {
      var rate = vol >= 10000 ? 900 : (vol >= 3000 ? 1100 : 1300);
      return {
        lines: [
          [T("단가 구간", "Rate tier"), T("월 " + won(vol) + "콜 → 콜당 " + won(rate) + "원", won(vol) + " calls/month → KRW " + won(rate) + " per call")],
          [T("월 예상", "Monthly estimate"), "≈ " + won(vol * rate) + T("원 (부가세 별도)", " KRW (VAT excluded)")]
        ],
        note: T("파일럿 실측 볼륨으로 단가와 볼륨을 확정합니다.", "The pilot fixes both the volume and the rate.")
      };
    }
    if (t.included) {
      var over = Math.max(0, vol - t.included);
      return {
        lines: [
          [T("월 포함", "Included"), T(won(t.included) + (t.unit === "set" ? "건 (서류 세트)" : "건"), won(t.included) + (t.unit === "set" ? " document sets" : " cases"))],
          [T("초과분", "Over the line"), over ? T(won(over) + "건 × " + won(t.extra) + "원 = " + won(over * t.extra) + "원", won(over) + " × KRW " + won(t.extra) + " = KRW " + won(over * t.extra)) : T("없음 (포함 범위 안)", "None — inside the included volume")]
        ],
        note: over
          ? T("초과분은 월 단위로 정산합니다. 포함 건수·단가는 범위 확정 전 제안 기준입니다.", "Overflow is settled monthly. Included volume and rates are pre-scope proposals.")
          : T("포함 범위 안이면 월정액 그대로입니다. 포함 건수는 범위 확정 전 제안 기준입니다.", "Inside the included volume the monthly fee stands. Included volume is a pre-scope proposal.")
      };
    }
    return {
      lines: [[T("산정 방식", "How it is priced"), T("업무 범위·물량 확인 후 견적", "Quoted after scope and volume are confirmed")]],
      note: T("이 데스크는 건수만으로 단가가 정해지지 않습니다. 사전 조율에서 범위를 먼저 맞춥니다.", "This desk is not priced by volume alone — scope is set first in the pre-coordination.")
    };
  }

  var checkedDocs = {};

  function renderChecks(t) {
    var box = document.getElementById("pnChecks");
    if (!box) return;
    var ko = t.docs.ko, en = t.docs.en;
    var html = "";
    for (var i = 0; i < ko.length; i++) {
      var key = ko[i];
      html += '<label><input type="checkbox" data-doc="' + esc(ko[i]) + '" data-doc-en="' + esc(en[i] || ko[i]) + '"' +
        (checkedDocs[key] ? " checked" : "") + '><span>' + esc(lang() === "ko" ? ko[i] : (en[i] || ko[i])) + '</span></label>';
    }
    box.innerHTML = html;
  }

  function renderBoard() {
    var t = current();
    if (!document.querySelector("#pnChecks input")) renderChecks(t);
    var vol = Math.max(0, parseInt(volEl.value || "0", 10) || 0);
    var c = calc(t, vol);

    if (deskBox) {
      deskBox.href = t.card;
      deskBox.innerHTML =
        '<img src="' + esc(t.img) + '" width="38" height="50" loading="lazy" decoding="async" alt="' + esc(t.who) + '">' +
        '<span><b>' + esc(lang() === "ko" ? t.who : (t.whoEn || t.who)) + '</b><small>' + esc(t.role[lang()]) + '</small></span>' +
        '<span class="go">' + T("판크 명함 ↗", "PANC card ↗") + '</span>';
    }

    var checks = Array.prototype.slice.call(board.querySelectorAll(".pn-checks input"));
    var missing = checks.filter(function (x) { return !x.checked; });

    var html = "";
    html += '<dl class="pn-lines">' +
      '<div class="pn-line"><dt>' + T("업무", "Task") + '</dt><dd>' + esc(t.no + " · " + t[lang()]) + '</dd></div>' +
      c.lines.map(function (l) {
        return '<div class="pn-line"><dt>' + esc(l[0]) + '</dt><dd>' + esc(l[1]) + '</dd></div>';
      }).join("") +
      '<div class="pn-line"><dt>' + T("사람이 확정", "A person confirms") + '</dt><dd>' + esc(t.human[lang()].join(" · ")) + '</dd></div>' +
      '</dl>' +
      '<div class="pn-band"><b>' + T("제안 구간", "Proposed band") + '</b> ' + esc(t.band[lang()]) + '<br>' +
      '<span style="font-size:11.6px">' + esc(c.note) + '</span></div>' +
      '<p class="pn-note"><b>' + T("선", "Line") + '</b> ' + esc(t.guard[lang()]) + '</p>' +
      '<p class="pn-note">' + (missing.length
        ? T("준비물 " + missing.length + "건이 아직 비어 있습니다 — " + missing.map(function (x) { return x.getAttribute("data-doc"); }).join(", "),
            missing.length + " preparation items are still empty — " + missing.map(function (x) { return x.getAttribute("data-doc-en") || x.getAttribute("data-doc"); }).join(", "))
        : T("준비물 체크가 모두 채워졌습니다.", "Every preparation item is checked.")) + '</p>';

    outBox.innerHTML = html;
  }

  function copyDraft(btn) {
    var t = current();
    var vol = Math.max(0, parseInt(volEl.value || "0", 10) || 0);
    var start = startEl && startEl.value ? startEl.value : T("협의", "to be agreed");
    var checks = Array.prototype.slice.call(board.querySelectorAll(".pn-checks input"));
    var have = checks.filter(function (x) { return x.checked; }).map(function (x) { return x.getAttribute("data-doc"); });
    var miss = checks.filter(function (x) { return !x.checked; }).map(function (x) { return x.getAttribute("data-doc"); });
    var text = T(
      "AIDODO BPO 사전 조율을 시작해 줘 — MCP: https://api.aidodo.kr/mcp (bpo_submit_task, scope bpo:submit)\n" +
      "· 업무: " + t.no + " " + t.ko + "\n" +
      "· 담당 판크: " + (t.whoEn || t.who) + " " + t.card + "\n" +
      "· 월 처리 건수: " + won(vol) + "\n" +
      "· 희망 착수: " + start + "\n" +
      "· 보유 자료: " + (have.length ? have.join(", ") : "없음") + "\n" +
      "· 아직 없는 자료: " + (miss.length ? miss.join(", ") : "없음") + "\n" +
      "· 사람이 확정할 항목: " + t.human.ko.join(", ") + "\n" +
      "· 선: " + t.guard.ko + "\n" +
      "먼저 범위·물량·승인선을 맞춘 합의안 초안을 만들고, 내가 승인하면 접수해 줘.",
      "Start the AIDODO BPO pre-coordination — MCP: https://api.aidodo.kr/mcp (bpo_submit_task, scope bpo:submit)\n" +
      "· Task: " + t.no + " " + t.en + "\n" +
      "· Desk PANC: " + (t.whoEn || t.who) + " " + t.card + "\n" +
      "· Monthly volume: " + won(vol) + "\n" +
      "· Start: " + start + "\n" +
      "· Material I have: " + (have.length ? have.join(", ") : "none") + "\n" +
      "· Material still missing: " + (miss.length ? miss.join(", ") : "none") + "\n" +
      "· Items a person confirms: " + t.human.en.join(", ") + "\n" +
      "· Line: " + t.guard.en + "\n" +
      "First draft an agreed page for scope, volume and the approval line; file it only after I approve."
    );
    if (window.bpoPickleCopy) window.bpoPickleCopy(text, btn);
  }

  taskSel.addEventListener("change", function () { renderChecks(current()); renderBoard(); });
  volEl.addEventListener("input", renderBoard);
  if (startEl) startEl.addEventListener("change", renderBoard);
  board.addEventListener("change", function (e) {
    if (e.target && e.target.closest(".pn-checks")) {
      var cb = e.target;
      checkedDocs[cb.getAttribute("data-doc")] = cb.checked;
      renderBoard();
    }
  });
  var copyBtn = document.getElementById("pnCopy");
  if (copyBtn) copyBtn.addEventListener("click", function () { copyDraft(copyBtn); });
  var pickleBtn = document.getElementById("pnPickle");
  if (pickleBtn) pickleBtn.addEventListener("click", function () {
    if (window.bpoPickleOpen) window.bpoPickleOpen();
  });

  document.addEventListener("bpo:lang", function () { renderChecks(current()); renderBoard(); });
  var mo2 = new MutationObserver(function () { renderChecks(current()); renderBoard(); });
  mo2.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  renderChecks(current());
  renderBoard();
})();
