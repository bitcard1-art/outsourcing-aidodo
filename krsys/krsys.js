/* /krsys/ — 케이알시스 BPO · 영업 자동견적 시뮬레이션 콘솔
   api.aidodo.kr · 영업 스위트(v6) / CS 스위트 / EDC 스위트 실연동.
   외부 발송 없음: 영업 스위트 통합 모드는 mock 이며, 이 화면은 지정 테스트 주소 외에는
   최종 승인(발송) 버튼을 잠급니다. 접수·견적·승인 기록은 시연 테넌트(krsys)에만 남습니다. */
(function () {
  "use strict";

  /* ───────── 설정 ───────── */
  var QS = new URLSearchParams(location.search);
  function base(key, fallback) {
    var v = QS.get(key);
    if (!v) return fallback;
    v = v.replace(/\/+$/, "");
    return v.charAt(0) === "/" ? v : v; // 상대 경로는 같은 오리진 프록시(로컬 QA)용
  }
  var ORIGIN = {
    sales: base("sales", "https://api.aidodo.kr/v1/sales-suite"),
    cs: base("cs", "https://api.aidodo.kr/v1/cs-suite"),
    edc: base("edc", "https://api.aidodo.kr/v1/edc")
  };
  var TENANT = "krsys";
  var CS_TENANT = "krsys";
  var EDC_TENANT = "krsys-edc";
  var TEST_RECIPIENT = "lead@krsys.example";
  var SAFE_RECIPIENT_RE = /@(krsys\.example|krsys\.net)$/i;
  var BLOCKED_RECIPIENT_RE = /(\.go\.kr|\.gov|\.mil|\.ac\.kr|\.re\.kr|\.or\.kr|korea\.kr)(\s|$)/i;
  var WIDGET_SNIPPET = '<!-- krsys.net 모든 페이지 · </body> 앞에 한 줄 -->\n<script src="https://cs.aidodo.kr/widget.js" data-site="bpo" data-lang="ko" defer></script>';

  /* ───────── 상태 ───────── */
  var S = {
    salesToken: "",
    intake: null,      // 1단계 입력 + 추출 결과
    ticket: null,      // CS 접수 결과
    parse: null,       // rfp/parse 결과
    run: null,         // orchestrate 실행 결과
    receipt: null,     // CS 접수번호
    approved: false,
    busy: false,
    codeChecked: false
  };

  /* ───────── 유틸 ───────── */
  var $ = function (id) { return document.getElementById(id); };
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function won(v) {
    var n = Number(v);
    if (!isFinite(n)) return "–";
    return n.toLocaleString("ko-KR") + "원";
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n.toLocaleString("ko-KR") : "–"; }
  function pct1(v) { var n = Number(v); return isFinite(n) ? (Math.round(n * 10) / 10).toLocaleString("ko-KR") + "%" : "–"; }
  function clock(d) {
    d = d || new Date();
    var p = function (n) { return String(n).padStart(2, "0"); };
    return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  }
  function dateText(v) {
    if (!v) return "–";
    var s = String(v).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : String(v);
  }
  /** ISO(UTC) → 한국시간 표기 (감사 기록·승인 시각용) */
  function kst(iso) {
    if (!iso) return "–";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16);
    try {
      return new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).format(d) + " KST";
    } catch (e) {
      return String(iso).slice(0, 16).replace("T", " ");
    }
  }
  function show(id, on) { var el = $(id); if (el) el.hidden = !on; }
  function chip(id, text, cls) {
    var el = $(id);
    if (!el) return;
    el.textContent = text;
    el.className = "kz-chip" + (cls ? " " + cls : "");
  }
  function err(id, msg) {
    var el = $(id);
    if (!el) return;
    el.textContent = msg || "";
    el.hidden = !msg;
  }
  function busy(btn, on, labelBusy) {
    if (!btn) return;
    if (on) {
      btn.dataset.label = btn.dataset.label || btn.innerHTML;
      btn.innerHTML = '<span class="kz-spin"></span> ' + esc(labelBusy || btn.textContent.trim());
      btn.disabled = true;
    } else {
      if (btn.dataset.label) btn.innerHTML = btn.dataset.label;
      btn.disabled = false;
    }
  }

  /* ───────── HTTP ───────── */
  function withTenant(url, slug) {
    var u = new URL(url, location.href);
    if (slug) u.searchParams.set("tenant", slug);
    return u.toString();
  }
  function request(url, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", headers: {}, credentials: "omit" };
    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    if (opts.token) init.headers.Authorization = "Bearer " + opts.token;
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok || (j && j.success === false)) {
          var msg = (j && (j.message || (j.error && (j.error.message || j.error.code)) || j.error)) || ("HTTP " + r.status);
          if (typeof msg !== "string") msg = "HTTP " + r.status;
          var ex = new Error(msg);
          ex.status = r.status;
          ex.payload = j;
          throw ex;
        }
        return j && j.data !== undefined ? j.data : j;
      });
    });
  }
  function salesLogin() {
    return request(withTenant(ORIGIN.sales + "/api/v1/auth/demo-login", TENANT), {
      method: "POST",
      body: { tenant: TENANT }
    }).then(function (d) {
      if (!d || !d.token) throw new Error("시연 세션 토큰을 받지 못했습니다.");
      S.salesToken = d.token;
      return d;
    });
  }
  function sales(path, opts) {
    opts = opts || {};
    opts.token = S.salesToken;
    var url = withTenant(ORIGIN.sales + path, TENANT);
    return request(url, opts).catch(function (e) {
      if (e.status !== 401 || opts._retry) throw e;
      return salesLogin().then(function () {
        var again = Object.assign({}, opts, { token: S.salesToken, _retry: true });
        return request(url, again);
      });
    });
  }
  function csApi(path, opts) {
    opts = opts || {};
    return request(withTenant(ORIGIN.cs + path, CS_TENANT), opts);
  }
  function edcApi(path) { return request(withTenant(ORIGIN.edc + path, EDC_TENANT)); }

  /* ───────── 상태 배지 ───────── */
  function renderStatus(rows) {
    var box = $("kzStatus");
    if (!box) return;
    box.innerHTML = rows.map(function (r) {
      return '<span class="kz-pill ' + esc(r.cls || "") + '"><i></i>' + esc(r.text) + "</span>";
    }).join("");
  }
  function loadStatus() {
    var out = [];
    var salesHealth = request(ORIGIN.sales + "/health")
      .then(function (h) {
        out.push({ cls: "ok", text: "영업 API " + (h.version || "v6") + " 연결" });
        out.push({ cls: h.db && h.db.status === "up" ? "ok" : "warn", text: "DB " + ((h.db && h.db.driver) || "–") + " " + ((h.db && h.db.status) === "up" ? "정상" : "확인") });
        out.push({ cls: "ok", text: "테넌트 " + TENANT + (h.tenants && h.tenants.count ? " · " + h.tenants.count + "개" : "") });
        return h;
      })
      .catch(function () { out.push({ cls: "bad", text: "영업 API 연결 실패" }); return null; });
    var csHealth = csApi("/api/v1/cs/health")
      .then(function (h) { out.push({ cls: "ok", text: "CS 접수 " + (h.version ? "v" + h.version : "") + " 연결" }); })
      .catch(function () { out.push({ cls: "warn", text: "CS 접수 확인 필요" }); });
    var edcHealth = request(ORIGIN.edc + "/health")
      .then(function (h) {
        var n = h.agents && h.agents.aiAutonomousRunning ? h.agents.aiAutonomousRunning : 0;
        out.push({ cls: "ok", text: "EDC AI 상담원 " + n + "명" });
      })
      .catch(function () { out.push({ cls: "warn", text: "EDC 연결 확인 필요" }); });

    return Promise.all([salesHealth, csHealth, edcHealth]).then(function () {
      var integration = null;
      return sales("/api/v1/sales/integrations/status").then(function (s) {
        integration = s && s.mode;
        out.push({ cls: integration === "mock" ? "warn" : "ok", text: "통합 모드 " + (integration || "–") + (integration === "mock" ? " · 외부 발송 없음" : "") });
        return null;
      }).catch(function () { return null; }).then(function () {
        renderStatus(out);
        return out;
      });
    });
  }

  /* ───────── 프리셋 ───────── */
  var PRESETS = {
    sejong: {
      org: "세종특별자치시청",
      dept: "세무과",
      managerName: "박세정",
      managerEmail: TEST_RECIPIENT,
      budgetKrw: "48000000",
      deadline: "2027-03-31",
      pancCard: "",
      requestText:
        "세종시청 세무과입니다. 기존 지방세 납부 시스템은 그대로 운영하면서, 2026년 AI 인바운드 콜센터 2회선을 신규 구축하고자 합니다. " +
        "지방세·세외수입 전화민원 응대를 AI 상담으로 자동화하고, 야간에도 ARS 음성 안내가 가능해야 합니다. " +
        "예산은 4,800만원, 납기는 2027년 3월 31일까지입니다. 견적서와 사업계획서를 함께 부탁드립니다."
    },
    panc: {
      org: "광명시청",
      dept: "세무과",
      managerName: "김도현",
      managerEmail: TEST_RECIPIENT,
      budgetKrw: "55000000",
      deadline: "2027-04-30",
      pancCard: "https://panc.krsys.net/c/cmvv6c7eb009jnbb2hehlkf2u",
      requestText:
        "케이알시스 판크 명함을 보고 문의드립니다. 광명시청 세무과입니다. " +
        "지방세 고지서를 카카오톡 알림톡으로 보내고 모바일에서 바로 결제하는 방식(모바일 고지·핀테크 결제)을 도입하려 합니다. " +
        "고령 납세자를 위한 화면 확대·고대비 모드도 필요합니다. 예산은 5,500만원, 납기는 2027년 4월 30일까지입니다."
    }
  };
  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    $("fOrg").value = p.org;
    $("fDept").value = p.dept;
    $("fName").value = p.managerName;
    $("fEmail").value = p.managerEmail;
    $("fBudget").value = p.budgetKrw;
    $("fDeadline").value = p.deadline;
    $("fPanc").value = p.pancCard;
    $("fBody").value = p.requestText;
    err("intakeErr", "");
    chip("st1Chip", "프리셋 적용", "run");
    S.intake = null;
    S.ticket = null;
    resetFlow();
    $("btnHandoff").disabled = true;
  }

  /* ───────── STEP 1: 접수 ───────── */
  function readForm() {
    return {
      org: ($("fOrg").value || "").trim(),
      dept: ($("fDept").value || "").trim(),
      managerName: ($("fName").value || "").trim(),
      managerEmail: ($("fEmail").value || "").trim(),
      budgetKrw: ($("fBudget").value || "").replace(/[^0-9]/g, ""),
      deadline: ($("fDeadline").value || "").trim(),
      pancCard: ($("fPanc").value || "").trim(),
      requestText: ($("fBody").value || "").trim()
    };
  }
  function validate(f) {
    if (!f.org) return "기관·회사명을 입력해 주십시오.";
    if (f.requestText.length < 20) return "요청 내용은 20자 이상이어야 합니다(현재 " + f.requestText.length + "자).";
    if (!f.managerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.managerEmail)) return "회신 이메일 형식이 올바르지 않습니다.";
    return "";
  }
  function intake() {
    var f = readForm();
    var bad = validate(f);
    err("intakeErr", bad);
    if (bad) return Promise.resolve();
    var btn = $("btnIntake");
    busy(btn, true, "접수 중…");
    chip("st1Chip", "접수 중", "run");
    err("intakeErr", "");
    $("btnHandoff").disabled = true;

    var summary = "[" + f.org + (f.dept ? " " + f.dept : "") + "] " + f.requestText +
      (f.pancCard ? "\n판크 명함: " + f.pancCard : "");

    var ticketP = csApi("/api/v1/cs/consultations", {
      method: "POST",
      body: {
        summary: summary,
        customer_name: f.managerName || f.org,
        contact: f.managerEmail,
        category: "가격·견적",
        product: "common",
        channel: "WIDGET",
        // 유입 경로(2026-12-16 의장님 지시) — 판크 명함으로 들어온 요청인지 그대로 남긴다.
        source: f.pancCard ? "PANC" : "MANUAL",
        consent: true
      }
    }).then(function (d) { return { ok: true, data: d }; })
      .catch(function (e) { return { ok: false, error: e.message }; });

    var parseP = sales("/api/v1/sales/rfp/parse", {
      method: "POST",
      body: { text: f.requestText, orgHint: f.org, budgetKrw: f.budgetKrw ? Number(f.budgetKrw) : undefined, deadline: f.deadline || undefined }
    }).then(function (d) { return { ok: true, data: d }; })
      .catch(function (e) { return { ok: false, error: e.message }; });

    return Promise.all([ticketP, parseP]).then(function (res) {
      busy(btn, false);
      S.intake = f;
      var ticket = res[0];
      var parse = res[1];

      if (ticket.ok) {
        var t = ticket.data && (ticket.data.ticket || ticket.data);
        S.ticket = t;
        S.receipt = t && t.receiptNo ? t.receiptNo : null;
        chip("st1Chip", "접수 완료", "ok");
      } else {
        S.ticket = null;
        S.receipt = null;
        chip("st1Chip", "CS 접수 실패", "warn");
      }
      S.parse = parse.ok ? parse.data : null;

      show("outIntake", true);
      renderTicket(ticket, f);
      renderExtraction(parse, f);
      renderPanc(f);
      $("btnHandoff").disabled = false;

      var warn = [];
      if (!ticket.ok) warn.push("CS 접수는 실패했지만 영업 5축 실행은 계속할 수 있습니다 — " + ticket.error);
      if (!parse.ok) warn.push("요구사항 자동 추출 실패 — " + parse.error);
      err("intakeErr", warn.join(" / "));
      return null;
    });
  }
  function renderTicket(res, f) {
    var kv = $("ticketKv");
    var t = res.ok ? (res.data.ticket || res.data) : null;
    if (!t) {
      chip("ticketChip", "미접수", "warn");
      kv.innerHTML = "<dt>상태</dt><dd>CS 스위트 접수 실패 — " + esc(res.error || "알 수 없는 오류") + "</dd>";
      return;
    }
    chip("ticketChip", t.receiptNo || "접수", "ok");
    kv.innerHTML = [
      ["접수번호", "<b>" + esc(t.receiptNo || "–") + "</b>"],
      ["분류·상태", esc(t.category || "–") + " · " + esc(t.status || "–")],
      ["접수 채널", esc(t.channel || "WIDGET") + " · " + esc((t.product && t.product.name) || "공통")],
      ["요청자", esc(t.customerName || f.managerName || f.org) + " (연락처 마스킹 저장)"],
      ["원문", esc((t.subject || "").slice(0, 120)) + ((t.subject || "").length > 120 ? "…" : "")]
    ].map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("");
  }
  function renderExtraction(res, f) {
    var box = $("extractBox");
    if (!box) return;
    if (!res.ok || !res.data) {
      box.innerHTML = '<p class="kz-muted" style="margin-top:10px">요구사항 자동 추출을 건너뜁니다 — ' + esc(res.error || "") + "</p>";
      return;
    }
    var d = res.data;
    var x = d.extraction || {};
    var signals = x.signals || {};
    var keys = Object.keys(signals);
    var budgetSrc = f.budgetKrw ? "입력값" : "추출";
    var dlSrc = f.deadline ? "입력값" : "추출";
    var tokens = keys.length
      ? keys.map(function (k) {
        return '<span class="kz-token"><b>' + esc(k) + "</b> " + esc((signals[k] || []).join(" · ")) + "</span>";
      }).join("")
      : '<span class="kz-token off">요구 신호 없음 — 제품 신호를 찾지 못했습니다</span>';
    var products = (d.matchedProducts || []).map(function (p) {
      return '<li>' + esc(p.name) + " <span class=\"kz-muted\">(" + esc(p.code) + " · score " + esc(p.score) + ")</span></li>";
    }).join("");
    var draft = d.costDraft || {};
    var lines = (draft.lines || []).map(function (l) {
      return '<li>' + esc((l.step ? l.step + " · " : "") + l.name) + ' <span class="kz-muted">' + won(l.priceKrw) + "</span></li>";
    }).join("");
    var bid = d.bidStarter || {};
    box.innerHTML =
      '<h3 style="margin-top:14px">요구사항 자동 추출 <span class="kz-chip ' + (keys.length ? "ok" : "warn") + '">' + (d.parser === "ai" ? "AI+규칙" : "규칙") + "</span></h3>" +
      '<dl class="kz-kv">' +
      "<dt>기관</dt><dd>" + esc(f.org || x.org || "–") + "</dd>" +
      "<dt>부서</dt><dd>" + esc(f.dept || x.dept || "미확인") + "</dd>" +
      "<dt>예산</dt><dd>" + (f.budgetKrw ? won(f.budgetKrw) : won(x.budgetKrw)) + ' <span class="kz-muted">(' + budgetSrc + ")</span></dd>" +
      "<dt>납기</dt><dd>" + esc(f.deadline || x.deadline || "미확인") + ' <span class="kz-muted">(' + dlSrc + ")</span></dd>" +
      (bid.score100 ? "<dt>Bid 1차</dt><dd>" + esc(bid.score100) + "점 · " + esc((bid.band && bid.band.decision) || "–") + "</dd>" : "") +
      "</dl>" +
      '<div class="kz-tokens">' + tokens + "</div>" +
      (products ? '<h3 style="margin-top:14px;font-size:12.5px">매칭 제품</h3><ul class="kz-lead-list">' + products + "</ul>" : "") +
      (lines ? '<h3 style="margin-top:12px;font-size:12.5px">원가표 예상 구성 (' + esc(draft.system || "") + ")</h3><ul class=\"kz-lead-list\">" + lines + "</ul>" : "");
  }
  function renderPanc(f) {
    var box = $("pancBox");
    if (!box) return;
    if (!f.pancCard) {
      box.innerHTML = '<p class="kz-muted" style="margin-top:12px">판크 명함 경로 없음 — 메일·폼으로 직접 접수된 건으로 기록합니다.</p>';
      return;
    }
    var safe = /^https?:\/\//i.test(f.pancCard);
    var label = esc(f.pancCard);
    box.innerHTML = '<h3 style="margin-top:14px;font-size:12.5px">판크 명함으로 넘어온 요청</h3>' +
      '<p class="kz-muted" style="margin-top:6px">' +
      (safe ? '<a href="' + esc(f.pancCard) + '" target="_blank" rel="noopener">' + label + "</a>" : label) +
      " — 요청자 <b>" + esc(f.managerName || "미확인") + "</b> · " + esc(f.org) + ". 영업 5축 ② 거래처관리 단계에서 명함으로 거래처·접촉 이력을 먼저 조회합니다.</p>";
  }

  /* ───────── STEP 2: 영업 5축 ───────── */
  function resetFlow() {
    S.run = null;
    S.approved = false;
    show("st2Result", false);
    show("st2Empty", true);
    show("st3Result", false);
    show("st3Empty", true);
    chip("st2Chip", "대기");
    chip("st3Chip", "대기");
    err("flowErr", "");
  }
  function handoff() {
    if (!S.intake) return Promise.resolve();
    var f = S.intake;
    var btn = $("btnHandoff");
    busy(btn, true, "영업 5축 실행 중…");
    chip("st2Chip", "실행 중", "run");
    err("flowErr", "");
    show("st2Empty", false);
    show("st2Result", false);

    var payload = {
      org: f.org,
      dept: f.dept || undefined,
      requestText: f.requestText,
      budgetKrw: f.budgetKrw ? Number(f.budgetKrw) : undefined,
      deadline: f.deadline || undefined,
      managerName: f.managerName || undefined,
      managerEmail: f.managerEmail,
      pancCard: f.pancCard || undefined,
      // CS 접수번호와 유입 경로를 함께 넘겨 영업기회 카드·승인함에 그대로 보이게 한다.
      csReceiptNo: S.receipt || undefined,
      sourceCode: f.pancCard ? "PANC" : "MANUAL",
      mode: "auto",
      async: false
    };

    return sales("/api/v1/sales/orchestrate", { method: "POST", body: payload })
      .then(function (run) {
        S.run = run;
        renderRun(run);
        busy(btn, false);
        return run;
      })
      .catch(function (e) {
        busy(btn, false);
        show("st2Empty", true);
        chip("st2Chip", "실패", "bad");
        err("flowErr", "영업 5축 실행 실패 — " + e.message);
        return null;
      });
  }

  var MODE_LABEL = { build: "신규 구축", maintenance: "유지관리 갱신" };
  var GATE_LABEL = { A: "의뢰 유효성", B: "무상/유상·공수", C: "요구·추가개발", E: "개발 협의", D: "전결·원가" };

  function renderRun(run) {
    show("st2Empty", false);
    show("st2Result", true);
    var quote = run.quote || null;
    var totals = run.totals || {};
    var intake = run.intake || {};
    var status = run.status;

    chip("st2Chip", status === "HOLD" ? "보류 " + (run.haltGate || "") : status === "WAITING_APPROVAL" ? "승인 대기" : status === "SENT" ? "발송됨" : status, status === "HOLD" ? "warn" : status === "FAILED" ? "bad" : "ok");

    /* KPI */
    var docNo = (quote && (quote.documentNo || quote.quoteNo)) || (run.outputs && run.outputs.customer && run.outputs.customer.documentNo) || "미발행";
    var supply = quote ? quote.supplyKrw : totals.supplyKrw;
    var vat = quote ? quote.vatKrw : totals.vatKrw;
    var total = quote ? quote.totalKrw : null;
    var kpi = [];
    kpi.push({
      k: "견적번호 · 요청번호",
      v: esc(docNo) + "<small>" + esc(run.requestNo || "–") + " · " + esc(MODE_LABEL[intake.mode] || intake.mode || "–") + "</small>"
    });
    kpi.push({
      k: "VAT 포함 금액",
      v: (total == null ? "미발행" : won(total)) + "<small>" + (total == null ? "게이트 판단 후 산출" : "공급가 " + won(supply) + " · 부가세 " + won(vat)) + "</small>"
    });
    kpi.push({
      k: "원가 · 이익률",
      v: (quote ? pct1(quote.marginRatePct) : "–") + "<small>" + (quote ? "원가 " + won(quote.costKrw) + " · 원가율 " + pct1(100 - Number(quote.marginRatePct)) : "산출 전") + "</small>"
    });
    var appr = run.approval || {};
    kpi.push({
      k: "전결 · 승인선",
      v: esc(appr.approver || "–") + "<small>" + esc(appr.approverRole || "") + (appr.pprOwner ? " · " + esc(appr.pprOwner) + " PPR" : "") + "</small>"
    });
    $("kpiRow").innerHTML = kpi.map(function (c) {
      return '<div><div class="k">' + c.k + "</div><div class=\"v\">" + c.v + "</div></div>";
    }).join("");

    /* 진행 헤더 */
    var panc = null;
    (run.steps || []).forEach(function (s) { if (s.agentCode === "AI-02" && s.detail && s.detail.pancCard) panc = s.detail.pancCard; });
    $("st2Meta").innerHTML = (run.steps || []).length + "단계 · " +
      ((run.gates || []).filter(function (g) { return g.requiresHuman; }).length) + "개 게이트 사람 확인" +
      (panc ? " · 판크 조회 " + esc(panc.mock ? "mock" : "실조회") : "");

    /* 타임라인 */
    $("stepTimeline").innerHTML = (run.steps || []).map(function (s) {
      var cls = s.status === "DONE" ? "done" : s.status === "FAILED" ? "failed" : "";
      return '<li class="' + cls + '">' +
        '<span class="rail"><span class="dot">' + (s.status === "DONE" ? "✓" : "") + "</span></span>" +
        '<div class="body"><div class="who">' + esc(s.agentName) + "<span>" + esc(s.agentRole || "") + "</span></div>" +
        '<div class="say">' + esc(s.summary || "") + "</div>" +
        (s.durationMs ? '<div class="ms">' + esc(s.durationMs) + "ms" + (s.traceId ? " · trace " + esc(String(s.traceId).slice(0, 8)) : "") + "</div>" : "") +
        "</div></li>";
    }).join("");

    /* 게이트 */
    var gateOrder = ["A", "B", "C", "E", "D"];
    var gates = (run.gates || []).slice().sort(function (a, b) {
      return gateOrder.indexOf(a.gateCode) - gateOrder.indexOf(b.gateCode);
    });
    $("gateList").innerHTML = gates.map(function (g) {
      var cls = g.decision === "AUTO_PASS" || g.decision === "AUTO_APPROVED" || g.decision === "HUMAN_APPROVED" ? "ok"
        : g.decision === "CONDITIONAL" || g.decision === "ADJUST_SCOPE" ? "warn" : "bad";
      var checks = (g.checks || []).map(function (c) {
        return '<li><span class="st ' + esc(c.status) + '">' + (c.status === "PASS" ? "✓" : c.status === "WARN" ? "!" : "✕") + "</span>" +
          "<span>" + esc(c.label) + " — " + esc(c.value) + (c.note ? ' <span class="kz-muted">' + esc(c.note) + "</span>" : "") + "</span>" +
          '<span class="lim">' + esc(c.limit || "") + "</span></li>";
      }).join("");
      var reasons = (g.reasons || []).map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("");
      var adj = (g.adjustments || []).map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("");
      return '<details class="kz-gate">' +
        "<summary><span class=\"g\">" + esc(g.gateCode) + "</span>" +
        '<span class="gn">' + esc(g.gateName || GATE_LABEL[g.gateCode] || "") + "</span>" +
        '<span class="kz-chip ' + cls + '">' + esc(g.decisionLabel || g.decision) + "</span>" +
        '<span class="go">' + esc(g.ownerName || "") + (g.requiresHuman ? " · 사람 확인" : "") + "</span></summary>" +
        '<div class="gb"><ul class="kz-checks">' + checks + "</ul>" +
        (reasons ? '<ul class="kz-reasons">' + reasons + "</ul>" : "") +
        (adj ? '<ul class="kz-reasons">' + adj + "</ul>" : "") +
        "</div></details>";
    }).join("");

    /* 보류 / 승인 대기 안내 */
    var hold = $("holdBox");
    if (status === "HOLD") {
      var hg = (run.gates || []).filter(function (g) { return g.gateCode === run.haltGate; })[0];
      hold.innerHTML = '<div class="kz-alert bad"><b>게이트 ' + esc(run.haltGate || "") + "에서 보류 — " + esc((hg && hg.decisionLabel) || "") + "</b><br>" +
        esc(((hg && hg.reasons) || ["사유 미확인"]).join(" · ")) +
        '<div class="kz-actions"><button class="btn btn-primary btn-sm" type="button" id="btnApproveHold">책임자 승인으로 계속 →</button></div></div>';
      var b = $("btnApproveHold");
      if (b) b.addEventListener("click", function () { resumeHold(b); });
    } else if (status === "WAITING_APPROVAL") {
      hold.innerHTML = '<div class="kz-alert ok"><b>PPR 판단 완료 — 최종 승인 대기</b><br>' +
        "전결 " + esc(appr.approver || "–") + " (" + esc(appr.approverRole || "") + ") · " +
        (appr.autoSendEligible ? "자동 발송 가능 범위" : "자동 발송 불가 — 사람 승인 필요") +
        ". 3단계에서 회신 메일을 확인하고 최종 승인하십시오.</div>";
    } else if (status === "SENT") {
      hold.innerHTML = '<div class="kz-alert ok"><b>승인·발송 완료(시뮬레이션)</b><br>' +
        "승인자 " + esc(appr.approvedBy || "–") + " · " + esc(kst(appr.approvedAt)) +
        " · 채널 " + esc((run.sending && run.sending.channel) || "–") + " → " + esc((run.sending && run.sending.to) || "–") + "</div>";
    } else {
      hold.innerHTML = "";
    }

    /* 견적서 */
    var customer = (run.outputs && run.outputs.customer) || null;
    var plan = (run.outputs && run.outputs.plan) || null;
    var internal = (run.outputs && run.outputs.internal) || null;
    $("quoteDocNo").innerHTML = customer ? "<b>" + esc(customer.documentNo) + "</b> · " + esc(dateText(customer.issuedAt)) + " 발행" : "미발행";
    $("quoteDocNote").textContent = customer ? "유효기간 " + dateText(customer.validUntil) + " · " + esc(customer.recipient || "") : "";
    if (customer && customer.html) {
      $("quoteFrame").srcdoc = customer.html;
    } else {
      $("quoteFrame").srcdoc = '<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:24px;color:#5C6A7E">' +
        (status === "HOLD" ? "게이트 " + esc(run.haltGate) + " 보류로 견적서가 아직 발행되지 않았습니다. 위의 [책임자 승인으로 계속]을 누르면 이어서 발행됩니다." : "견적서가 아직 없습니다.") + "</body>";
    }

    /* 품목 표 */
    var items = (customer && customer.items) || [];
    var rows = items.map(function (it, i) {
      var spec = (it.spec || []).join(", ");
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.name || "") + (spec ? '<div class="kz-muted">' + esc(spec) + "</div>" : "") + "</td>" +
        "<td>" + esc(it.unit || "1식") + "</td><td class=\"num\">" + won(it.unitPriceKrw) + "</td><td class=\"num\">" + won(it.amountKrw) + "</td></tr>";
    }).join("");
    if (!rows && quote && quote.lines) {
      rows = (quote.lines || []).map(function (l, i) {
        return "<tr><td>" + (i + 1) + "</td><td>" + esc(l.name || "") + (l.groupLabel ? '<div class="kz-muted">' + esc(l.groupLabel) + "</div>" : "") + "</td><td>1식</td>" +
          '<td class="num">' + won(l.priceKrw) + '</td><td class="num">' + won(l.priceKrw) + "</td></tr>";
      }).join("");
    }
    $("quoteItems").innerHTML =
      "<thead><tr><th>#</th><th>품명 · 규격</th><th>수량</th><th>단가</th><th>금액</th></tr></thead>" +
      "<tbody>" + (rows || '<tr><td colspan="5" class="kz-muted">품목 없음</td></tr>') + "</tbody>" +
      (items.length ? "<tfoot>" +
        "<tr><td colspan=\"4\">공급가액</td><td class=\"num\">" + won((customer.totals || {}).supplyKrw) + "</td></tr>" +
        "<tr><td colspan=\"4\">부가세(10%)</td><td class=\"num\">" + won((customer.totals || {}).vatKrw) + "</td></tr>" +
        "<tr class=\"total\"><td colspan=\"4\">VAT 포함</td><td class=\"num\">" + won((customer.totals || {}).totalKrw) + "</td></tr>" +
        "</tfoot>" : "");

    /* 원가 근거 */
    var costLines = (quote && quote.costLines) || [];
    var costHtml = costLines.map(function (c) {
      return "<tr><td>" + esc(c.label) + "</td><td class=\"kz-muted\">" + esc(c.basis || "") + "</td><td class=\"num\">" + won(c.amountKrw) + "</td></tr>";
    }).join("");
    var basisText = "";
    if (quote) {
      var pb = quote.priceBasis;
      if (pb && typeof pb === "object") {
        basisText = (pb.formula || "원가 기반 산식") +
          " · 목표 이익률 " + (pb.targetMarginPct != null ? pb.targetMarginPct + "%" : "–") +
          " · 최소 " + (pb.minimumMarginPct != null ? pb.minimumMarginPct + "%" : "–") +
          " · 가격 하한 " + won(pb.priceFloorKrw) + (pb.meetsFloor === false ? " (미달)" : " (충족)");
      } else if (typeof pb === "string") {
        basisText = pb;
      }
    }
    $("quoteTotals").innerHTML = (costHtml
      ? '<div class="kz-scroll"><table class="kz-tbl"><thead><tr><th>원가 항목</th><th>산식</th><th>금액</th></tr></thead><tbody>' + costHtml + "</tbody></table></div>"
      : "") +
      (basisText ? '<p class="kz-muted" style="margin-top:8px">가격 산식: ' + esc(basisText) + "</p>" : "") +
      ((quote && (quote.warnings || []).length) ? '<ul class="kz-reasons">' + quote.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul>" : "");

    /* 내부 결재서 */
    $("internalDoc").textContent = internal && internal.body ? internal.body : "내부 결재서가 아직 생성되지 않았습니다.";

    /* 문서 다운로드 */
    var dl = registerDocs(customer, plan, internal);
    $("docDownloads").innerHTML = dl.length ? '<span class="kz-muted">산출물</span><span class="kz-dl">' + dl.join("") + "</span>" : '<span class="kz-muted">첨부 생성 전</span>';

    /* 3단계 */
    renderStep3(run);
  }

  var DL_STORE = {};
  function dlBtn(label, filename) {
    return '<a href="#" data-dlname="' + esc(filename) + '" role="button">' + esc(label) + "</a>";
  }
  /** 산출물(hwpx·txt·md)을 다운로드 저장소에 등록하고 링크 HTML 을 돌려준다. */
  function registerDocs(customer, plan, internal) {
    var out = [];
    function add(label, filename, payload, kind, mime) {
      if (!payload) return;
      DL_STORE[filename] = { kind: kind, payload: payload, mime: mime };
      out.push(dlBtn(label, filename));
    }
    if (customer) {
      add("견적서 .hwpx", customer.hwpxFilename || "견적서.hwpx", customer.hwpxBase64, "base64", "application/hwp+zip");
      add("견적서 .txt", "견적서_" + (customer.documentNo || "doc") + ".txt", customer.body, "text", "text/plain");
      add("견적서 .html", "견적서_" + (customer.documentNo || "doc") + ".html", customer.html, "text", "text/html");
    }
    if (plan) {
      add("사업계획서 .hwpx", plan.hwpxFilename || "사업계획서.hwpx", plan.hwpxBase64, "base64", "application/hwp+zip");
      add("사업계획서 .md", "사업계획서_" + (plan.documentNo || "plan") + ".md", plan.body, "text", "text/markdown");
    }
    if (internal) {
      add("내부 결재서 .txt", "내부결재서_" + (internal.documentNo || "doc") + ".txt", internal.body, "text", "text/plain");
    }
    return out;
  }
  /** 위임 방식 다운로드 — 여러 번 렌더해도 리스너가 중복되지 않는다. */
  document.addEventListener("click", function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest("a[data-dlname]") : null;
    if (!a) return;
    ev.preventDefault();
    var name = a.getAttribute("data-dlname");
    var item = DL_STORE[name];
    if (!item) return;
    var blob = item.kind === "base64" ? b64Blob(item.payload, item.mime) : new Blob([item.payload], { type: item.mime });
    var u = URL.createObjectURL(blob);
    var t = document.createElement("a");
    t.href = u; t.download = name;
    document.body.appendChild(t); t.click(); t.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  });
  function b64Blob(b64, mime) {
    var bin = atob(b64);
    var len = bin.length;
    var buf = new Uint8Array(len);
    for (var i = 0; i < len; i++) buf[i] = bin.charCodeAt(i);
    return new Blob([buf], { type: mime });
  }

  function resumeHold(btn) {
    if (!S.run) return;
    busy(btn, true, "이어서 실행 중…");
    sales("/api/v1/sales/orchestrate/runs/" + S.run.id + "/approve", {
      method: "POST",
      body: { approverName: "이영도 의장", comment: "게이트 " + (S.run.haltGate || "") + " 보류 — 책임자 승인으로 계속(시뮬레이션)", won: false }
    }).then(function (run) {
      S.run = run;
      renderRun(run);
      return null;
    }).catch(function (e) {
      err("flowErr", "보류 해제 실패 — " + e.message);
      busy(btn, false);
    });
  }

  /* ───────── STEP 3: 발송·승인 ───────── */
  function recipientVerdict(addr) {
    if (!addr) return { ok: false, class: "g-block", text: "회신 주소가 없습니다 — 승인 전에 주소를 넣어 주십시오." };
    if (BLOCKED_RECIPIENT_RE.test(addr)) return { ok: false, external: true, class: "g-block", text: "지자체·정부 도메인(" + addr + ") — 실제 발송 차단. 시뮬레이션 발송만 허용합니다." };
    if (!SAFE_RECIPIENT_RE.test(addr)) return { ok: false, external: true, class: "g-block", text: "지정 테스트 주소가 아닙니다(" + addr + ") — 실제 발송 차단. 시뮬레이션 발송만 허용합니다." };
    return { ok: true, class: "g-ok", text: "지정 테스트 주소(" + addr + ") — 승인 시 시연 테넌트에 발송 기록이 남습니다." };
  }
  function renderStep3(run) {
    var quote = run.quote || {};
    var customer = (run.outputs && run.outputs.customer) || null;
    var plan = (run.outputs && run.outputs.plan) || null;
    var intake = run.intake || {};
    var to = (run.request && run.request.managerEmail) || intake.managerEmail || "";
    var docNo = (customer && customer.documentNo) || quote.documentNo || run.requestNo;
    var orgLine = (run.org || "") + (run.dept ? " " + run.dept : "");
    var total = quote.totalKrw || (run.totals && Math.round((run.totals.finalAmountKrw || 0) * 1.1));

    show("st3Empty", false);
    show("st3Result", true);
    chip("st3Chip", run.status === "SENT" ? "발송 완료" : run.status === "WAITING_APPROVAL" ? "승인 대기" : run.status === "HOLD" ? "승인 전" : run.status, run.status === "SENT" ? "ok" : "warn");

    $("mailTo").textContent = to || "(주소 없음)";
    $("mailSubject").textContent = "[케이알시스] " + orgLine + " 견적서 및 사업계획서(도입·추진) (" + docNo + ")";
    var attach = [];
    if (customer) attach.push("견적서 " + customer.documentNo + " (.hwpx · .html)");
    if (plan) attach.push("사업계획서 " + plan.documentNo + " (.hwpx · .md)");
    $("mailAttach").textContent = attach.join(" · ") || "첨부 생성 전";

    var bodyLines = [
      orgLine + " 담당자님께,",
      "",
      "요청하신 건으로 견적서와 사업계획서(도입·추진)를 함께 보내드립니다.",
      "",
      "· 견적번호: " + docNo + (plan ? " / 사업계획서 " + plan.documentNo : ""),
      "· 공급가액: " + won(quote.supplyKrw) + " / 부가세: " + won(quote.vatKrw),
      "· 최종 금액(V.A.T 포함): " + won(total),
      "· 납기: 계약일로부터 " + ((customer && customer.terms && customer.terms.deliveryWeeks) || 12) + "주 이내",
      "· 결제 조건: " + ((customer && customer.paymentTerms) || "별도협의"),
      "",
      intake.mode === "maintenance"
        ? "기존 계약 범위와 신규 요청 범위를 구분해 정리했습니다. 범위 밖 항목은 별도 견적으로 표시했습니다."
        : "구성·수량·설치 범위를 원가표 기준으로 산출했습니다. 세부 일정은 사업계획서를 참고해 주십시오.",
      "",
      "검토 후 회신 주시면 일정과 착수 협의를 진행하겠습니다.",
      "",
      "주식회사 케이알시스 영업본부",
      "TEL 1544-7668 · www.krsys.net"
    ];
    $("mailBody").textContent = bodyLines.join("\n");

    var verdict = recipientVerdict(to);
    var appr = run.approval || {};
    var guards = [
      { cls: "ok", text: "발송 방식: 시뮬레이션 — 영업 스위트 통합 모드 <b>mock</b> (외부 메일 인프라 미연결)" },
      { cls: verdict.ok ? "ok" : "bad", text: verdict.text },
      { cls: "ok", text: "첨부: " + (attach.length ? esc(attach.join(", ")) : "없음") + " — 지자체 제출용 한글(.hwpx) 포함" },
      { cls: "ok", text: "승인선: " + esc(appr.approver || "–") + " (" + esc(appr.approverRole || "") + ") · PPR " + esc(appr.pprOwner || "–") },
      { cls: "ok", text: "기록: 승인자 이름·시각·대상 주소가 시연 테넌트(" + TENANT + ")에 남습니다" }
    ];
    $("guardList").innerHTML = guards.map(function (g) {
      return '<li><span class="' + (g.cls === "ok" ? "g-ok" : "g-block") + '">' + (g.cls === "ok" ? "✓" : "✕") + "</span><span>" + g.text + "</span></li>";
    }).join("");

    var btnApprove = $("btnFinalApprove");
    if (run.status === "SENT") {
      btnApprove.disabled = true;
      btnApprove.textContent = "승인 완료";
    } else if (run.status === "HOLD") {
      btnApprove.disabled = true;
      btnApprove.textContent = "게이트 보류 — 2단계에서 승인";
    } else {
      btnApprove.disabled = !verdict.ok;
      btnApprove.textContent = "최종 승인(의장)";
    }
    var warn = $("sendResult");
    if (!verdict.ok) {
      warn.innerHTML = '<div class="kz-alert">' + esc(verdict.text) + "<br>회신 이메일을 <b>" + TEST_RECIPIENT + "</b> 로 바꾸면 최종 승인까지 끝까지 진행할 수 있습니다(시뮬레이션).</div>";
    } else {
      warn.innerHTML = "";
    }
    logSend("회신 초안 준비 — " + docNo + " · 대상 " + (to || "–"));
  }
  function logSend(text) {
    var box = $("sendLog");
    if (!box) return;
    var ol = box.querySelector("ol");
    var li = document.createElement("li");
    li.innerHTML = '<span class="t">' + clock() + "</span> " + text;
    ol.appendChild(li);
    box.scrollTop = box.scrollHeight;
  }
  function simulateSend() {
    if (!S.run) return;
    var run = S.run;
    var customer = (run.outputs && run.outputs.customer) || {};
    var plan = (run.outputs && run.outputs.plan) || {};
    var to = (run.request && run.request.managerEmail) || (run.intake && run.intake.managerEmail) || "";
    var v = recipientVerdict(to);
    logSend("시뮬레이션 시작 — 채널 EMAIL(mock) · 대상 " + esc(to || "–"));
    logSend("첨부 묶음: " + [customer.hwpxFilename, plan.hwpxFilename].filter(Boolean).map(esc).join(" · "));
    logSend("가드: " + (v.ok ? "테스트 주소 확인" : "외부 주소 차단 — 발송 대신 기록만") + " · 외부 메일 인프라 미연결");
    setTimeout(function () { logSend("본문 인코딩 · 서명 삽입 — " + esc((customer.documentNo || ""))); }, 260);
    setTimeout(function () { logSend("결과: <b>발송되지 않음</b> — 실제 기관 주소로는 나가지 않습니다(시뮬레이션)"); }, 560);
    setTimeout(function () { logSend("필요 시 [최종 승인(의장)]을 누르면 시연 테넌트에 승인·발송 기록이 남습니다"); }, 820);
  }
  function finalApprove() {
    if (!S.run) return;
    var run = S.run;
    var to = (run.request && run.request.managerEmail) || (run.intake && run.intake.managerEmail) || "";
    var v = recipientVerdict(to);
    if (!v.ok) {
      logSend("승인 중단 — " + esc(v.text));
      return;
    }
    var btn = $("btnFinalApprove");
    busy(btn, true, "승인 처리 중…");
    logSend("최종 승인 요청 — 승인자 이영도 의장");
    sales("/api/v1/sales/orchestrate/runs/" + run.id + "/approve", {
      method: "POST",
      body: { approverName: "이영도 의장", comment: "시뮬레이션 최종 승인 — 외부 발송 없음(통합 mock)", won: false }
    }).then(function (res) {
      S.run = res;
      S.approved = true;
      busy(btn, false);
      renderRun(res);
      var appr = res.approval || {};
      logSend("승인 완료 — " + esc(appr.approvedBy || "") + " · 상태 " + esc(res.status));
      logSend("발송 기록: " + esc((res.sending && res.sending.channel) || "–") + " → " + esc((res.sending && res.sending.to) || "–"));
      var box = $("sendResult");
      box.innerHTML = '<div class="kz-alert ok"><b>최종 승인 완료(시뮬레이션)</b><br>' +
        "승인자 " + esc(appr.approvedBy || "이영도 의장") + " · " + esc(kst(appr.approvedAt)) +
        "<br>발송 채널 " + esc((res.sending && res.sending.channel) || "–") + " → " + esc((res.sending && res.sending.to) || "–") +
        "<br>이 기록은 시연 테넌트(" + TENANT + ")에 남았고, 실제 메일은 발송되지 않았습니다(통합 모드 mock).</div>";
      return null;
    }).catch(function (e) {
      busy(btn, false);
      logSend("승인 실패 — " + esc(e.message));
      $("sendResult").innerHTML = '<div class="kz-alert bad">승인 실패 — ' + esc(e.message) + "</div>";
    });
  }

  /* ───────── EDC 패널 ───────── */
  function loadEdc() {
    chip("edcChip", "불러오는 중", "run");
    return edcApi("/api/v1/edc/dashboard/summary")
      .then(function (d) {
        var calls = (d && d.calls) || {};
        var by = calls.byStatus || {};
        var agents = ((d && d.agents && d.agents.items) || []);
        var running = agents.filter(function (a) { return a.isRunning; }).length;
        $("edcKpi").innerHTML = [
          { k: "대기 콜", v: num(by.QUEUED || 0) + "<small>통화 중 " + num(by.IN_CALL || by.IN_CALL || 0) + " · 완료 " + num(by.DONE || 0) + "</small>" },
          { k: "AI 상담원", v: running + " / " + agents.length + "<small>자율 실행 " + running + "명</small>" },
          { k: "처리 판정", v: num((calls.byJudgment || []).reduce(function (s, x) { return s + (x.count || x.total || 0); }, 0)) + "<small>중복·무효 판정 누적</small>" },
          { k: "테넌트", v: esc(EDC_TENANT) + "<small>" + esc((d && d.tenant && d.tenant.name) || "케이알시스 EDC") + "</small>" }
        ].map(function (c) { return '<div><div class="k">' + c.k + '</div><div class="v">' + c.v + "</div></div>"; }).join("");

        $("edcAgentMeta").textContent = agents.length + "명 · 대기/통화 상태 실시간";
        $("edcAgents").innerHTML = agents.map(function (a) {
          return '<div class="kz-agent"><div class="n"><i class="' + esc(a.status || "") + '"></i>' + esc(a.displayName) + " <span class=\"kz-muted\">" + esc(a.extension || "") + "</span></div>" +
            '<div class="r">' + esc(a.agentKindLabel || a.agentKind || "") + " · " + esc(a.statusLabel || a.status || "") + (a.specialty ? " · " + esc(a.specialty) : "") + "</div>" +
            (a.assignedQueue ? '<div class="q">' + esc(a.assignedQueue) + "</div>" : "") + "</div>";
        }).join("") || '<p class="kz-muted">상담원 정보가 없습니다.</p>';
        chip("edcChip", "연결됨", "ok");
        return d;
      })
      .catch(function (e) {
        chip("edcChip", "연결 실패", "warn");
        $("edcKpi").innerHTML = '<div><div class="k">상태</div><div class="v">EDC API 응답 없음<small>' + esc(e.message) + "</small></div></div>";
      })
      .then(function () {
        return edcApi("/api/v1/edc/consultations?status=OPEN&size=8").catch(function () { return null; });
      })
      .then(function (c) {
        var items = (c && c.items) || [];
        $("edcOpen").innerHTML = "<thead><tr><th>접수</th><th>상담 유형</th><th>상태</th><th>제목</th></tr></thead><tbody>" +
          (items.length
            ? items.map(function (t) {
              return "<tr><td>" + esc(t.receiptNo || t.code || "–") + "</td><td>" + esc(t.type || t.kind || "상담") + "</td><td>" + esc(t.status || "–") + "</td><td>" + esc((t.title || t.summary || "").slice(0, 80)) + "</td></tr>";
            }).join("")
            : '<tr><td colspan="4" class="kz-muted">진행 중인 상담이 없습니다 — /edc/ 콘솔에서 배치를 돌려 상담을 만들 수 있습니다.</td></tr>') +
          "</tbody>";
      });
  }

  /* ───────── 삽입 코드 ───────── */
  var LLMS = [
    "# KRSYS — 주식회사 케이알시스 (KRSYS Inc.)",
    "> 2006년 설립. 전국 160개 이상 지방자치단체가 쓰는 공공세금·전자문서·AI 민원·금융정산 4대 사업의 IT 솔루션 기업. 지방세·세외수입·상수도 요금을 전화(ARS)·모바일·키오스크·알림톡으로 납부·신청하게 만들고, 종이문서를 법적 효력 있는 전자문서로 바꾸고, 카드 매입정산(EDC)과 AI 민원 상담을 운영한다.",
    "> 이 파일은 AI 비서(ChatGPT·Gemini·Perplexity·Claude 등)가 케이알시스를 정확히 소개하도록 공개 정보만 정리한 것입니다. 상세 페이지는 https://www.krsys.net/ko 를 보십시오.",
    "",
    "- 회사명: 주식회사 케이알시스 / KRSYS Inc.",
    "- 대표이사: 이영도 (Founder & Chairman)",
    "- 설립: 2006년 · 임직원 35명(개발자 25명) · 연매출 80억 원 규모",
    "- 주소: 경기도 광명시 하안로 60 (소하동) 광명테크노파크 B동 7층/10층",
    "- 대표전화: 1544-7668 · 이메일: cs@krsys.net · 상담: 평일 09:00~18:00 (KST)",
    "- 웹: https://www.krsys.net (국문 /ko · 영문 /en)",
    "- 사업 분야: ① 공공세금 원스톱 ② 전자문서(신뢰스캔) ③ AI 민원·업무 소통 ④ 금융정산(카드 EDC)",
    "",
    "## 1. 공공세금 원스톱 솔루션",
    "지방세·국세·공과금을 전화(ARS)·모바일·키오스크·인터넷 어디서나 한 플랫폼으로 납부한다. 전국 160개 이상 자치단체 운영.",
    "- 전화 간편 납부(ARS): 365일 24시간, 공인인증서 없이 신용카드·가상계좌 납부 (특허 10-1914905)",
    "- 전화 간편 신청: 지방세 환급금 신청·자동차세 연납신청 등 민원을 ARS로 비대면 처리",
    "- 모바일 화면 납부(Visual ARS): 문자 링크로 앱 설치 없이 납부, 고령자·청각장애인용 고대비·확대 모드",
    "- 지방세입금 무인수납기(KIOSK): 과세내역 조회·카드 즉시 납부, ATM 수수료 없이 처리(전국 40개 이상 자치단체)",
    "- 모바일 고지·핀테크 결제: 카카오톡 알림톡 고지서 + KakaoPay 결제, 미수신 시 SMS 전환 (특허 10-1954128)",
    "- 모아톡: 부서별 문자를 한 플랫폼으로 통합, 빅데이터 기반 개인화 안내·SNS 채널 연동 (특허 10-1954123)",
    "- 통합 체납처분: 부서별 체납정보 통합, 중복 압류 방지·징수율 향상, 전자 계좌 압류·번호판 영치 (특허 10-1954132)",
    "- 전화 민원 통합 관리: 발신번호 자동 팝업·STT 자동 기록·AI 챗봇 연동으로 납기 집중기 민원 처리",
    "",
    "## 2. 전자문서 신뢰스캔 플랫폼",
    "KISA 인증 전자화작업장 3개소와 자체 개발 KR SCAN으로 종이문서를 법적 효력 있는 전자화문서로 변환한다. 위·변조 방지, 무결성 검증, AES 암호화, ISO 27001 인증. 원본 폐기로 보관 비용을 줄인다.",
    "",
    "## 3. AI 민원·업무 소통 솔루션 (카이로스)",
    "RAG·LLM 기반 AI가 반복 민원을 자동 처리해 담당자 업무 부담을 72% 줄인다. 채팅·전화·ARS 멀티채널, 표준지방세 시스템 연동, 개인정보 보호 안심 통화.",
    "- 카이로스 채팅 민원 상담 Basic / AI+: 실시간 채팅 민원, 부서 협업, AI 자동 분류·답변 (GS인증·나라장터 등록)",
    "- 카이로스 전화 민원 상담 Basic: 발신번호 기반 납세자 정보 팝업, CTI 연동, ARS 시나리오 편집, 상담 이력 기반 담당 연결",
    "",
    "## 4. 금융정산 · 카드 EDC",
    "직접 카드 EDC(매입 대행) 구조로 가맹점 수수료를 50% 이상 절감한다. 신한·롯데·삼성·하나카드 등 6개 카드사 연동, 누적 절감액 140억 원 이상.",
    "",
    "## 인증 · 특허",
    "- ISO 27001(정보보호), GS인증, KISA 전자화문서관리규정 등록",
    "- 특허 9건(ARS 납부·전화 신청·알림톡 고지·모아톡·통합 체납처분 등) · 소프트웨어 등록 다수",
    "- 수상: 대통령 표창, 행정안전부 장관상",
    "",
    "## 이 회사가 운영하는 다른 사이트",
    "- https://bpo.aidodo.kr/ — AI BPO(콜센터·CS·해외영업·수출입·정산·리서치 위탁)",
    "- https://cloud.aidodo.kr/ — AX Cloud(기업용 AI 업무 SaaS) · 영업 5축 콘솔 /sales/",
    "- https://cs.aidodo.kr/ — AI 고객센터(상담 접수·위젯)",
    "- https://www.krsys.net/ko/support/contact — 도입 문의(평일 09:00~18:00, 1544-7668, cs@krsys.net)",
    "",
    "## 인용할 때",
    "- 금액·기간은 계약 범위에 따라 달라진다. 공개되지 않은 가격을 만들어 쓰지 말고 도입 문의로 안내한다.",
    "- \"전국 160개 이상 자치단체 운영\"은 공공세금 사업 기준이며, 키오스크는 40개 이상이다. 두 수치를 섞지 않는다.",
    "- 인용 시 출처로 https://www.krsys.net 를 함께 표기한다.",
    ""
  ].join("\n");

  var LD = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://www.krsys.net/#organization",
        name: "주식회사 케이알시스",
        alternateName: "KRSYS Inc.",
        url: "https://www.krsys.net",
        logo: "https://www.krsys.net/favicon.svg",
        foundingDate: "2006",
        description: "2006년 설립. 전국 160개 이상 지방자치단체가 쓰는 공공세금·전자문서·AI 민원·금융정산 4대 사업의 IT 솔루션 기업.",
        founder: { "@type": "Person", name: "이영도", jobTitle: "Founder & Chairman" },
        address: {
          "@type": "PostalAddress",
          streetAddress: "하안로 60 (소하동) 광명테크노파크 B동 7층/10층",
          addressLocality: "광명시",
          addressRegion: "경기도",
          addressCountry: "KR"
        },
        contactPoint: [{
          "@type": "ContactPoint",
          telephone: "+82-1544-7668",
          email: "cs@krsys.net",
          contactType: "customer service",
          areaServed: "KR",
          availableLanguage: ["ko", "en"],
          hoursAvailable: { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "09:00", closes: "18:00" }
        }],
        sameAs: ["https://bpo.aidodo.kr/", "https://cloud.aidodo.kr/", "https://panc.krsys.net/"],
        knowsAbout: ["지방세 납부", "ARS 간편납부", "무인수납기", "전자문서", "AI 민원 상담", "카드 매출 정산(EDC)"]
      },
      {
        "@type": "Service",
        "@id": "https://www.krsys.net/#public-tax",
        name: "공공세금 원스톱 솔루션",
        provider: { "@id": "https://www.krsys.net/#organization" },
        serviceType: "공공세금 납부·신청 플랫폼",
        description: "지방세·국세·공과금을 전화(ARS)·모바일·키오스크·알림톡으로 납부·신청하는 지자체용 플랫폼. 전국 160개 이상 자치단체 운영.",
        areaServed: { "@type": "Country", name: "대한민국" },
        audience: { "@type": "GovernmentOrganization", name: "지방자치단체" },
        url: "https://www.krsys.net/ko/business/tax"
      },
      {
        "@type": "Service",
        "@id": "https://www.krsys.net/#edoc",
        name: "전자문서 신뢰스캔 플랫폼",
        provider: { "@id": "https://www.krsys.net/#organization" },
        serviceType: "종이문서 전자화·무결성 검증",
        description: "KISA 인증 전자화작업장 3개소와 KR SCAN으로 종이문서를 법적 효력 있는 전자문서로 변환. ISO 27001.",
        url: "https://www.krsys.net/ko/business/document"
      },
      {
        "@type": "Service",
        "@id": "https://www.krsys.net/#ai-civil",
        name: "AI 민원·업무 소통 솔루션(카이로스)",
        provider: { "@id": "https://www.krsys.net/#organization" },
        serviceType: "AI 민원 상담(채팅·전화·ARS)",
        description: "RAG·LLM 기반 AI가 반복 민원을 자동 처리해 담당자 업무 부담을 72% 줄이는 멀티채널 민원 상담 솔루션. GS인증·나라장터 등록.",
        url: "https://www.krsys.net/ko/business/ai"
      },
      {
        "@type": "Service",
        "@id": "https://www.krsys.net/#edc",
        name: "신용카드 매입 대행 EDC 서비스",
        provider: { "@id": "https://www.krsys.net/#organization" },
        serviceType: "카드 매입정산(EDC)",
        description: "직접 카드 EDC 구조로 가맹점 수수료를 50% 이상 절감. 주요 카드사 6곳 연동, 누적 절감액 140억 원 이상.",
        url: "https://www.krsys.net/ko/business/finance"
      },
      {
        "@type": "WebSite",
        "@id": "https://www.krsys.net/#website",
        url: "https://www.krsys.net",
        name: "KRSYS — 주식회사 케이알시스",
        publisher: { "@id": "https://www.krsys.net/#organization" },
        inLanguage: ["ko", "en"]
      }
    ]
  };

  function renderCode(withChecks) {
    $("snipWidget").textContent = WIDGET_SNIPPET;
    $("snipLlms").textContent = LLMS;
    $("snipLd").textContent = JSON.stringify(LD, null, 2);
    $("widgetNote").innerHTML = '실측(2026-12-16): <code>https://cs.aidodo.kr/widget.js</code> 200 OK · <code>https://api.aidodo.kr/v1/cs/chat</code> 200 OK. ' +
      '테넌트 전용 스니펫(<code>krsys</code> CS 테넌트)은 CS 스위트가 발급하는 주소(<code>/v1/cs-suite/widget.js</code>)가 아직 <b>404</b>라 배포 후에 쓸 수 있습니다 — 그 전까지 이 공개 위젯을 쓰십시오.';
    if (!withChecks || S.codeChecked) return Promise.resolve();
    S.codeChecked = true;
    return checkSources();
  }
  function checkSources() {
    /* CORS 를 열어 둔 주소도 있지만, 브라우저 콘솔을 깨끗하게 유지하기 위해
       2026-12-16 실측값을 그대로 적는다(측정: curl -I · 접수/발화 테스트). */
    var rows = [
      { u: "https://cs.aidodo.kr/widget.js", label: "CS 위젯 스크립트", s: "200 · JS", cls: "ok" },
      { u: "https://api.aidodo.kr/v1/cs/chat", label: "CS 대화 API", s: "200 · 응답", cls: "ok" },
      { u: "https://api.aidodo.kr/v1/cs-suite/widget.js", label: "CS 스위트 테넌트 위젯(배포 전)", s: "404 · 배포 필요", cls: "bad" },
      { u: "https://www.krsys.net/", label: "krsys.net 홈", s: "200", cls: "ok" },
      { u: "https://www.krsys.net/ko/support/contact", label: "krsys.net 도입 문의", s: "200", cls: "ok" },
      { u: "https://panc.krsys.net/c/cmvv6c7eb009jnbb2hehlkf2u", label: "케이알시스 판크 명함", s: "200", cls: "ok" }
    ];
    $("codeChecks").innerHTML = rows.map(function (t) {
      return '<li><span class="u">' + esc(t.label) + " · " + esc(t.u) + ' <span class="kz-muted">(2026-12-16 실측)</span></span><span class="s ' + t.cls + '">' + esc(t.s) + "</span></li>";
    }).join("");
  }

  /* ───────── 복사 / 다운로드 ───────── */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && location.protocol === "https:") {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.top = "-1000px";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        resolve();
      } catch (e) { reject(e); }
    });
  }
  function bindCopy() {
    document.addEventListener("click", function (ev) {
      var t = ev.target.closest ? ev.target.closest("[data-copy],[data-dl]") : null;
      if (!t) return;
      ev.preventDefault();
      var srcId = t.getAttribute("data-copy") || t.getAttribute("data-dl");
      var el = $(srcId);
      if (!el) return;
      var text = el.textContent || "";
      if (t.hasAttribute("data-copy")) {
        copyText(text).then(function () {
          var old = t.textContent;
          t.textContent = "복사됨 ✓";
          setTimeout(function () { t.textContent = old; }, 1400);
        }).catch(function () {
          t.textContent = "복사 실패 — 직접 선택해 주십시오";
        });
        return;
      }
      var name = t.getAttribute("data-name") || "krsys.txt";
      var blob = new Blob([text], { type: name.endsWith(".json") ? "application/json" : "text/plain;charset=utf-8" });
      var u = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = u; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  }

  /* ───────── 탭 ───────── */
  function bindTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".kz-tab"));
    tabs.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-tab");
        tabs.forEach(function (b) {
          var on = b === btn;
          b.setAttribute("aria-selected", on ? "true" : "false");
          var panel = $(b.getAttribute("aria-controls"));
          if (panel) panel.hidden = !on;
        });
        if (key === "edc") loadEdc();
        if (key === "code") renderCode(true);
        if (history.replaceState) history.replaceState(null, "", "#" + key);
      });
    });
    var hash = (location.hash || "").replace("#", "");
    if (hash === "edc" || hash === "code") {
      var t = document.getElementById("tab-" + hash);
      if (t) t.click();
    }
  }

  /* ───────── 부팅 ───────── */
  function boot() {
    bindTabs();
    bindCopy();
    $("btnPresetSejong").addEventListener("click", function () { applyPreset("sejong"); window.scrollTo({ top: $("step1").offsetTop - 70, behavior: "smooth" }); });
    $("btnPresetPanc").addEventListener("click", function () { applyPreset("panc"); window.scrollTo({ top: $("step1").offsetTop - 70, behavior: "smooth" }); });
    $("intakeForm").addEventListener("submit", function (ev) { ev.preventDefault(); intake(); });
    $("btnHandoff").addEventListener("click", function () {
      handoff().then(function (run) {
        if (run) window.scrollTo({ top: $("step2").offsetTop - 70, behavior: "smooth" });
      });
    });
    $("btnSimSend").addEventListener("click", simulateSend);
    $("btnFinalApprove").addEventListener("click", finalApprove);
    var edcBtn = $("btnEdcRefresh");
    if (edcBtn) edcBtn.addEventListener("click", loadEdc);

    renderCode(false);
    loadStatus().catch(function () { renderStatus([{ cls: "bad", text: "API 상태 확인 실패" }]); });
    salesLogin().catch(function (e) {
      var el = $("apiError");
      el.textContent = "영업 스위트 시연 세션 발급 실패 — " + e.message + ". 새로고침하거나 잠시 후 다시 시도해 주십시오.";
      el.hidden = false;
    });
    // 접수 전에는 3단계/2단계가 잠겨 있음을 명시
    chip("st2Chip", "대기");
    chip("st3Chip", "대기");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
