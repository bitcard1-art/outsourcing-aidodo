/* bpo.aidodo.kr/in_call/ — AIDODO BPO 인바운드 AI 콜센터 운영 콘솔
   실서버: api.aidodo.kr /v1/in-call (health · realtime-session · voice-turn · complete),
           api.aidodo.kr /v1/cs-suite (CS 티켓 원장 · health)
   위탁사(테넌트) 전환: 케이알시스 · AIDODO · EDC (+ 시연)
   실제 발신·과금 없음 — 통화 1건은 요약·티켓으로 남고 시연 표기가 붙는다. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var API = (new URLSearchParams(location.search).get("api") || "https://api.aidodo.kr").replace(/\/+$/, "");
  var CS_API = API + "/v1/cs-suite";

  /* ── 위탁사(테넌트) 정의 ─────────────────────────────────────────────
     inTenant  : /v1/in-call 이 지식팩을 고르는 테넌트 (미등록 테넌트는 기본 지식팩)
     csTenant  : CS 원장 테넌트 (현재 파일럿 원장은 krsys — 공용으로 표기)
     edcTenant : /v1/edc 아웃바운드 큐 테넌트 (아웃바운드 콘솔과 공유)
     site      : cs.aidodo.kr 공통 위젯의 data-site 코드 */
  var TENANTS = {
    krsys: { label: "케이알시스", sub: "주식회사 케이알시스", inTenant: "krsys", csTenant: "krsys", edcTenant: "krsys-edc", site: "bpo", note: "지식팩 krsys · CS 원장 krsys" },
    aidodo: { label: "AIDODO", sub: "AIDODO 자사 운영", inTenant: "aidodo", csTenant: "krsys", edcTenant: "aidodo-ops", site: "aidodo", note: "지식팩 기본 · CS 원장 krsys(공용)" },
    edc: { label: "EDC 가맹점 재확인", sub: "EDC 파일럿", inTenant: "edc", csTenant: "krsys", edcTenant: "krsys-edc", site: "bpo", note: "지식팩 기본 · CS 원장 krsys(공용)" },
    "demo-clinic": { label: "데모 클리닉 (시연)", sub: "시연 테넌트", inTenant: "demo-clinic", csTenant: "demo-clinic", edcTenant: "krsys-edc", site: "bpo", note: "시연 테넌트" }
  };
  var TKEY = "bpo.in_call.tenant";
  var tenant = (new URLSearchParams(location.search).get("tenant") || "").trim();
  if (!tenant) { try { tenant = localStorage.getItem(TKEY) || ""; } catch (e) { tenant = ""; } }
  if (!TENANTS[tenant]) tenant = "krsys";
  var T = function () { return TENANTS[tenant] || TENANTS.krsys; };

  /* ── 유틸 ───────────────────────────────────────────────────── */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n.toLocaleString("ko-KR") : "–"; }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function hhmm(iso) {
    if (!iso) return "--:--";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "--:--";
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    return pad2(Math.floor(sec / 60)) + ":" + pad2(sec % 60);
  }
  function fetchJSON(url, opts, ms) {
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var init = Object.assign({ credentials: "omit" }, opts || {});
    if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, ms || 12000); }
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) {
          var msg = (d && (d.message || (d.error && (d.error.message || d.error.code)) || d.error)) || ("HTTP " + r.status);
          var err = new Error(typeof msg === "string" ? msg : "HTTP " + r.status);
          err.status = r.status;
          err.payload = d;
          throw err;
        }
        return d;
      });
    });
  }
  function unwrap(d) { return d && d.data !== undefined ? d.data : d; }
  function pill(id, cls, text) {
    var el = $(id);
    if (!el) return;
    el.className = "op-pill " + (cls || "");
    if (text != null && el.querySelector("em")) el.querySelector("em").textContent = text;
  }
  function note(el, text, cls) {
    if (!el) return;
    el.hidden = !text;
    el.className = "note " + (cls || "");
    el.innerHTML = text || "";
  }

  /* ── 위탁사 렌더 ─────────────────────────────────────────────── */
  function renderTenant() {
    var sel = $("tenantSel");
    sel.innerHTML = Object.keys(TENANTS).map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === tenant ? " selected" : "") + ">" +
        esc(TENANTS[k].label) + " · " + esc(TENANTS[k].inTenant) + "</option>";
    }).join("");
    var t = T();
    $("tCrumb").textContent = t.label;
    $("tCrumb").title = t.sub + " — " + t.note;
    $("tIn").textContent = t.inTenant;
    $("tCs").textContent = t.csTenant;
    $("csSub").textContent = "원장 " + t.csTenant + (t.csTenant === "krsys" && tenant !== "krsys" ? " · 공용" : "");
    $("histSub").textContent = t.label + " · 이 브라우저";
    $("lnkCsConsole").href = "https://cs.aidodo.kr/";
    renderCodes();
  }
  function renderCodes() {
    var t = T();
    var widget = '<script src="https://cs.aidodo.kr/widget.js" data-site="' + t.site + '" data-lang="ko" defer><\/script>';
    var link = "https://bpo.aidodo.kr/in_call/?tenant=" + encodeURIComponent(tenant);
    var iframe = '<iframe src="' + link + '&embed=1" title="AI 인바운드 상담" style="width:100%;height:720px;border:1px solid #E3E8F0;border-radius:12px" loading="lazy"><\/iframe>';
    var panc = '<a href="https://panc.krsys.net/c/cmxoamvkj00caexbtngguovkx" target="_blank" rel="noopener">인바운드 응대 담당 서지연 · 판크 명함</a>';
    $("codeWidget").textContent = widget;
    $("codeLink").textContent = link;
    $("codeIframe").textContent = iframe;
    $("codePanc").textContent = panc;
  }
  function setTenant(k) {
    if (!TENANTS[k]) return;
    tenant = k;
    try { localStorage.setItem(TKEY, k); } catch (e) {}
    var u = new URL(location.href);
    u.searchParams.set("tenant", k);
    history.replaceState(null, "", u.toString());
    renderTenant();
    resetHistoryViews();
    loadHealth();
    loadCs();
  }

  /* ── 상태 조회 ──────────────────────────────────────────────── */
  var LAST = { sessions: 0, turns: 0, tickets: 0 };
  function loadHealth() {
    return fetchJSON(API + "/v1/in-call/health", null, 9000).then(function (h) {
      pill("pill-api", "ok", "v" + (h.version || "–"));
      var st = h.stats || {};
      LAST = { sessions: Number(st.sessions || 0), turns: Number(st.turns || 0), tickets: Number(st.tickets || 0) };
      $("kSessions").textContent = num(LAST.sessions);
      $("kTurns").textContent = num(LAST.turns);
      $("stSessions").textContent = num(LAST.sessions);
      $("stTurns").textContent = num(LAST.turns);
      $("stTickets").textContent = num(LAST.tickets);
      $("barDot").className = "dot ok";
      var mode = h.mode === "realtime" ? "Realtime" : "지식베이스(폴백)";
      pill("pill-llm", h.llm && h.llm.key === "set" ? "ok" : "warn", (h.llm && h.llm.key === "set" ? "AI" : "–"));
      $("modeChip").textContent = "모드 " + mode;
      $("kpiStamp").textContent = "실서버 " + hhmm(new Date().toISOString());
      return h;
    }).catch(function () {
      pill("pill-api", "bad", "연결 실패");
      $("barDot").className = "dot bad";
      $("stSessions").textContent = "–";
    });
  }

  function loadCs() {
    var t = T();
    fetchJSON(CS_API + "/api/v1/cs/health", null, 8000).then(function (h) {
      var hh = unwrap(h) || {};
      var ver = hh.apiVersion || hh.version || hh.vendorVersion;
      pill("pill-cs", ver ? "ok" : "warn", ver ? "v" + ver : "연결");
    }).catch(function () { pill("pill-cs", "bad", "연결 실패"); });

    var url = CS_API + "/api/v1/cs/tickets?size=50&tenant=" + encodeURIComponent(t.csTenant);
    return fetchJSON(url, null, 9000).then(function (d) {
      var x = unwrap(d) || {};
      var items = x.items || [];
      var total = Number(x.total);
      var wait = items.filter(function (it) { return it.needsOwnerApproval; }).length;
      $("kTickets").textContent = isFinite(total) ? num(total) : num(items.length);
      $("kTicketsSub").textContent = "원장 " + t.csTenant + (t.csTenant === "krsys" && tenant !== "krsys" ? " · 공용" : "");
      $("kPpr").textContent = num(wait);
      items = items.slice(0, 8);
      var box = $("csList");
      if (!items.length) { box.innerHTML = '<p class="empty">이 원장에 티켓이 없습니다.</p>'; return; }
      box.innerHTML = items.map(function (it) {
        var cl = it.needsOwnerApproval ? "warn" : it.status === "resolved" || it.status === "auto_resolved" ? "ok" : "";
        return '<a class="row-item" href="' + esc(it.console || ("https://cloud.aidodo.kr/cs/?tenant=" + encodeURIComponent(t.csTenant))) + '" target="_blank" rel="noopener">' +
          '<span class="t">' + esc(hhmm(it.createdAt)) + '</span>' +
          '<span class="m"><b>' + esc(it.receiptNo || "–") + " · " + esc(it.category || it.subject || "문의") + '</b>' +
          '<span>' + esc((it.sourceLabel || it.channel || "") + " · " + (it.customerName || "") + " · " + (it.status || "")) + '</span></span>' +
          '<span class="chip ' + cl + '">' + esc(it.needsOwnerApproval ? "승인대기" : (it.status === "auto_resolved" ? "AI해결" : it.status || "접수")) + '</span></a>';
      }).join("");
    }).catch(function (e) {
      $("csList").innerHTML = '<p class="empty">CS 원장을 불러오지 못했습니다.<br>' + esc(e && e.message ? e.message : "") + '</p>';
      $("kTickets").textContent = "–";
      $("kPpr").textContent = "–";
    });
  }

  /* ── 통화 ──────────────────────────────────────────────────── */
  var C = {
    running: false, busy: false, speaking: false, listening: false,
    callId: null, startMs: 0, timerId: null, history: [], summary: null,
    rec: null, ttsOn: true, spoken: "", mode: "",
    micDenied: false, micWarned: false
  };
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function logTurn(who, text, meta) {
    var box = $("log");
    var d = document.createElement("div");
    d.className = "turn " + who;
    d.innerHTML = '<span class="who">' + (who === "caller" ? "고객" : who === "ai" ? "AI" : "안내") + "</span>" +
      '<span class="tx">' + esc(text) + (meta ? '<span class="meta">' + esc(meta) + "</span>" : "") + "</span>";
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
  }
  function setState(text, cls) {
    var el = $("callState");
    el.className = "call-state " + (cls || "");
    el.textContent = text;
  }
  function wave(on) { $("wave").className = "wave" + (on ? " on" : ""); }

  function startTimer() {
    C.startMs = Date.now();
    stopTimer();
    C.timerId = setInterval(function () {
      $("callTimer").textContent = fmtDur((Date.now() - C.startMs) / 1000);
    }, 500);
  }
  function stopTimer() { if (C.timerId) { clearInterval(C.timerId); C.timerId = null; } }

  function startCall() {
    if (C.running) return;
    C.running = true; C.busy = false; C.history = []; C.summary = null; C.mode = "";
    C.micDenied = false; C.micWarned = false;
    C.callId = "BPO-" + Date.now().toString(36).toUpperCase();
    C.ttsOn = $("ttsOn").checked;
    $("log").innerHTML = "";
    $("sumCard").hidden = true;
    $("ticketOut").hidden = true;
    $("btnStart").disabled = true; $("btnEnd").disabled = false;
    $("txt").disabled = false; $("btnSend").disabled = false; $("btnMic").disabled = !SR;
    $("modeNow").hidden = true;
    setState("연결 중…", "think");
    wave(true);
    startTimer();
    logTurn("sys", "수신 — 발신번호 " + ($("callNumber").value || "미입력") + " · 통화 ID " + C.callId);

    fetchJSON(API + "/v1/in-call/realtime-session", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenant: T().inTenant, locale: "ko-KR" })
    }, 12000).then(function (s) {
      C.session = s || {};
      C.mode = s && s.mode === "realtime" ? "realtime" : "fallback";
      if (C.mode === "realtime") {
        logTurn("sys", "Realtime 세션 개설 — 마이크 음성이 양방향으로 오갑니다.");
      } else {
        logTurn("sys", "Realtime 세션 없음(" + ((s && s.reason) || "에이전트 키 미구성") + ") → 브라우저 음성인식 + 지식베이스(voice-turn)로 통화합니다.");
      }
      $("modeNow").hidden = false;
      $("modeNow").textContent = C.mode === "realtime" ? "Realtime" : "지식베이스 폴백";
      setState("🎙 듣는 중 — 말씀하세요", "live");
      if (SR && C.mode !== "realtime") startListening();
      else if (!SR) logTurn("sys", "이 브라우저는 음성인식을 지원하지 않습니다 — 아래 입력창으로 같은 통화를 할 수 있습니다.");
      try { $("txt").focus(); } catch (e) {}
    }).catch(function (e) {
      logTurn("sys", "API 응답 없음(" + (e && e.message ? e.message : "network") + ") — 연결을 확인해 주세요.");
      setState("연결 실패 — API 응답 없음", "bad");
      wave(false); stopTimer();
      C.running = false;
      $("btnStart").disabled = false; $("btnEnd").disabled = true;
      $("txt").disabled = true; $("btnSend").disabled = true; $("btnMic").disabled = true;
    });
  }

  function sendTurn(text, via) {
    text = String(text || "").trim();
    if (!text || !C.running) return;
    if (C.busy) return;
    if (C.speaking) { stopSpeaking(); }
    logTurn("caller", text, via === "voice" ? "음성" : "");
    C.history.push({ role: "caller", text: text });
    C.busy = true;
    setState("… AI가 답을 만드는 중", "think");
    $("srcChip").hidden = true;

    fetchJSON(API + "/v1/in-call/voice-turn", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenant: T().inTenant, call_id: C.callId, history: C.history.slice(0, -1).slice(-14), user_text: text })
    }, 30000).then(function (b) {
      C.busy = false;
      if (!b || b.ok === false) throw new Error((b && b.error) || "no reply");
      var meta = [b.intent ? "의도 " + b.intent : null,
        b.confidence != null ? Math.round(Number(b.confidence) * 100) + "%" : null,
        b.rag && b.rag[0] ? "근거 " + b.rag[0].doc + " · " + b.rag[0].section : (b.reply ? null : "")].filter(Boolean).join(" · ");
      logTurn("ai", b.reply || "(답변 없음)", meta);
      $("srcChip").hidden = false;
      $("srcChip").textContent = (b.source === "gemini" ? "AI 응답" : "규칙 폴백") + (b.elapsed_ms ? " · " + b.elapsed_ms + "ms" : "");
      C.history.push({ role: "ai", text: b.reply || "" });
      setState("🎙 듣는 중 — 말씀하세요", "live");
      if (C.ttsOn) speak(b.reply || "");
    }).catch(function (e) {
      C.busy = false;
      logTurn("sys", "AI 응답 실패(" + (e && e.message ? e.message : "network") + ") — 다시 말씀해 주시거나 입력창으로 보내 주세요.");
      setState("🎙 듣는 중 — 말씀하세요", "live");
    });
  }

  /* ── 음성인식 ───────────────────────────────────────────────── */
  function startListening() {
    if (!SR || !C.running || C.speaking || C.micDenied) return;
    try {
      if (!C.rec) {
        C.rec = new SR();
        C.rec.lang = "ko-KR";
        C.rec.continuous = true;
        C.rec.interimResults = false;
        C.rec.onresult = function (ev) {
          for (var i = ev.resultIndex; i < ev.results.length; i++) {
            if (!ev.results[i].isFinal) continue;
            var t = ev.results[i][0].transcript;
            if (t && t.trim()) sendTurn(t, "voice");
          }
        };
        C.rec.onerror = function (ev) {
          if (ev && (ev.error === "not-allowed" || ev.error === "service-not-allowed")) {
            /* 권한 거절은 재시작 루프를 멈추고 한 번만 안내한다(2027-01-02 검수 — 같은 안내 279회 반복 수정) */
            C.micDenied = true; C.listening = false;
            if (!C.micWarned) {
              C.micWarned = true;
              logTurn("sys", "마이크 권한이 없습니다 — 입력창으로 계속하거나 주소창의 마이크를 허용해 주세요.");
            }
            $("btnMic").classList.remove("on");
            setState("마이크 권한 없음 — 입력창으로 계속", "warn");
          }
        };
        C.rec.onend = function () {
          C.listening = false;
          $("btnMic").classList.remove("on");
          if (C.running && !C.speaking && !C.micDenied) { setTimeout(function () { if (C.running && !C.speaking && !C.micDenied) startListening(); }, 250); }
        };
      }
      C.rec.start();
      C.listening = true;
      $("btnMic").classList.add("on");
    } catch (e) { /* already started */ }
  }
  function stopListening() {
    if (C.rec) { try { C.rec.onend = null; C.rec.stop(); } catch (e) {} }
    C.listening = false;
    $("btnMic").classList.remove("on");
  }

  /* ── 음성합성(TTS) ──────────────────────────────────────────── */
  function pickVoice() {
    if (!("speechSynthesis" in window)) return null;
    var vs = speechSynthesis.getVoices() || [];
    var ko = vs.filter(function (v) { return /ko(-|_)?KR/i.test(v.lang) || /Korean/i.test(v.name); });
    if (!ko.length) return null;
    var score = function (v) {
      var n = (v.name || "").toLowerCase(), s = 0;
      if (/natural|neural|premium|enhanced/.test(n)) s += 6;
      if (/google/.test(n)) s += 5;
      if (/yuna|sora|heami|jimin|seoyeon/.test(n)) s += 3;
      if (v.localService) s += 1;
      return s;
    };
    return ko.sort(function (a, b) { return score(b) - score(a); })[0];
  }
  function speak(text) {
    if (!text || !("speechSynthesis" in window)) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var v = pickVoice();
      if (v) u.voice = v;
      u.lang = "ko-KR"; u.rate = 0.98; u.pitch = 1.02;
      u.onstart = function () { C.speaking = true; stopListening(); wave(true); };
      u.onend = function () { C.speaking = false; wave(true); if (C.running) startListening(); };
      u.onerror = function () { C.speaking = false; if (C.running) startListening(); };
      speechSynthesis.speak(u);
    } catch (e) {}
  }
  function stopSpeaking() {
    try { speechSynthesis.cancel(); } catch (e) {}
    C.speaking = false;
  }

  /* ── 통화 종료 · 요약 ────────────────────────────────────────── */
  function endCall() {
    if (!C.running) return;
    C.running = false;
    var dur = Math.max(1, Math.round((Date.now() - C.startMs) / 1000));
    stopTimer(); stopListening(); stopSpeaking(); wave(false);
    $("btnStart").disabled = false; $("btnEnd").disabled = true;
    $("txt").disabled = true; $("btnSend").disabled = true; $("btnMic").disabled = true;
    $("callTimer").textContent = fmtDur(dur);
    setState("통화 종료 — 요약을 만드는 중", "warn");

    var body = {
      tenant: T().inTenant, call_id: C.callId,
      started_at: new Date(C.startMs).toISOString(), ended_at: new Date().toISOString(),
      duration_sec: dur,
      number: ($("callNumber").value || "").trim(),
      contact: ($("callContact").value || "").trim(),
      source: "BPO 인바운드 콘솔", history: C.history
    };
    fetchJSON(API + "/v1/in-call/complete", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
    }, 40000).then(function (payload) {
      if (!payload || !payload.summary) throw new Error("no_summary");
      applySummary(payload.summary, payload, dur, body);
    }).catch(function (e) {
      logTurn("sys", "요약 API 실패(" + (e && e.message ? e.message : "network") + ") — 통화 내역은 대화 기록으로 남깁니다.");
      setState("요약 실패 — 통화 기록만 저장", "bad");
      saveRecord({
        callId: C.callId, at: new Date().toISOString(), dur: dur, number: body.number, contact: body.contact,
        intent: (C.history.filter(function (h) { return h.role === "caller"; })[0] || {}).text || "일반 문의",
        result: "요약 실패", summary: { summary: C.history.map(function (h) { return h.text; }).join(" ").slice(0, 200), next_action: "", rag: [] },
        transcript: C.history.slice()
      });
    });
  }

  function applySummary(s, payload, dur, body) {
    C.summary = s;
    var needs = !!(s.ppr || s.needs_ticket || /승인|후속|콜백/.test(String(s.next_action || "")));
    $("sumCard").hidden = false;
    $("sumCallId").textContent = (s.call_id || C.callId) + " · " + fmtDur(dur) + " · " + (s.generated_by || "rule");
    $("sumFcr").className = "chip " + (s.fcr ? "ok" : "warn");
    $("sumFcr").textContent = s.fcr ? "AI 자동 해결(FCR)" : "사람 확인 필요";
    var rag = (s.rag && s.rag[0]) ? s.rag[0].doc + " · " + s.rag[0].section : "근거 없음";
    $("sumBox").innerHTML =
      '<h4>' + esc(s.intent || "일반 문의") + ' <span class="chip">' + esc(s.category || "") + '</span>' +
      (s.ticket ? '<span class="chip ok">' + esc(s.ticket) + '</span>' : "") + '</h4>' +
      '<dl>' +
      '<div><dt>의도</dt><dd>' + esc(s.intent || "–") + '</dd></div>' +
      '<div><dt>긴급도 · 감정</dt><dd>' + esc((s.urgency || "–") + " · " + (s.sentiment || "–")) + '</dd></div>' +
      '<div><dt>처리</dt><dd>' + esc(s.result || s.deal_with || "–") + '</dd></div>' +
      '<div><dt>지식베이스 근거</dt><dd>' + esc(rag) + '</dd></div>' +
      '<div class="wide"><dt>후속조치</dt><dd>' + esc(s.next_action || "–") + '</dd></div>' +
      '</dl>' +
      '<p class="txt">' + esc(s.summary || "") + '</p>';
    $("ticketOut").hidden = true;
    $("btnTicket").disabled = false;
    $("btnTicket").textContent = "🎧 CS 티켓으로 접수";
    setState("통화 종료 — 요약 완료", "ok");
    saveRecord({
      callId: s.call_id || C.callId, at: new Date().toISOString(), dur: dur,
      number: body.number, contact: body.contact, intent: s.intent || "일반 문의",
      result: s.result || (s.fcr ? "AI 자동 해결" : "사람 확인"), needs: needs,
      summary: s, transcript: C.history.slice()
    });
  }

  function sendTicket() {
    if (!C.summary) return;
    var contact = ($("callContact").value || "").trim();
    var isPhone = /^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(contact.replace(/\s/g, ""));
    var isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact);
    if (!contact || (!isPhone && !isEmail)) {
      var fallback = ($("callNumber").value || "").trim();
      if (/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(fallback.replace(/\s/g, ""))) { contact = fallback; }
      else {
        note($("ticketOut"), "CS 접수에는 <b>연락처(전화번호 또는 이메일)</b>가 필요합니다 — 고객명 칸에 번호를 적거나 수신 번호를 확인해 주세요.", "warn");
        try { $("callContact").focus(); } catch (e) {}
        return;
      }
    }
    $("btnTicket").disabled = true;
    $("btnTicket").textContent = "접수 중…";
    fetchJSON(API + "/v1/in-call/complete", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        tenant: T().inTenant, call_id: C.summary.call_id || C.callId,
        duration_sec: C.summary.duration_sec || 0,
        number: ($("callNumber").value || "").trim(), contact: contact, customer_name: contact,
        source: "BPO 인바운드 콘솔", history: C.history, create_ticket: true, force_ticket: true
      })
    }, 30000).then(function (p) {
      var tk = p && p.ticket, cs = (p && p.cs) || {};
      if (tk && tk.receipt_no) {
        $("btnTicket").textContent = "접수 완료";
        note($("ticketOut"), "✅ CS 콘솔에 접수되었습니다 — 접수번호 <b>" + esc(tk.receipt_no) + "</b>" +
          (tk.needs_owner_approval ? " · <b>PPR 담당자 승인 대기</b>" : "") + " · <a href=\"https://cloud.aidodo.kr/cs/?tenant=" + esc(T().csTenant) + "\" target=\"_blank\" rel=\"noopener\">CS 콘솔에서 보기 ↗</a>", "ok");
        C.summary.ticket = tk.receipt_no;
        var rec = findRecord(C.summary.call_id);
        if (rec) { rec.ticket = tk.receipt_no; persist(); }
        loadCs();
      } else {
        $("btnTicket").disabled = false;
        $("btnTicket").textContent = "🎧 CS 티켓으로 접수";
        note($("ticketOut"), "접수되지 않음(" + esc(cs.state || "unknown") + ") — " + esc(cs.detail || "CS 원장이 이 테넌트를 받지 않았습니다."), "warn");
      }
    }).catch(function (e) {
      $("btnTicket").disabled = false;
      $("btnTicket").textContent = "🎧 CS 티켓으로 접수";
      note($("ticketOut"), "접수 실패 — " + esc(e && e.message ? e.message : "network"), "bad");
    });
  }

  /* ── 통화 내역 (이 브라우저) ─────────────────────────────────── */
  function histKey() { return "bpo.in_call.sessions." + tenant; }
  function loadRecords() {
    try { return JSON.parse(localStorage.getItem(histKey()) || "[]") || []; } catch (e) { return []; }
  }
  function persist() { try { localStorage.setItem(histKey(), JSON.stringify(RECORDS.slice(0, 50))); } catch (e) {} }
  var RECORDS = [];
  function findRecord(id) {
    for (var i = 0; i < RECORDS.length; i++) if (RECORDS[i].callId === id) return RECORDS[i];
    return null;
  }
  function saveRecord(r) {
    RECORDS.unshift(r);
    if (RECORDS.length > 50) RECORDS.length = 50;
    persist();
    renderRecords();
  }
  function renderRecords() {
    var box = $("histList");
    if (!RECORDS.length) { box.innerHTML = '<p class="empty">이 위탁사의 통화 기록이 아직 없습니다.<br>통화를 한 번 하면 여기에 쌓입니다.</p>'; }
    else {
      box.innerHTML = RECORDS.map(function (r, i) {
        return '<button class="row-item" type="button" data-rec="' + i + '">' +
          '<span class="t">' + esc(hhmm(r.at)) + '</span>' +
          '<span class="m"><b>' + esc(r.intent || "일반 문의") + (r.ticket ? " · " + esc(r.ticket) : "") + '</b>' +
          '<span>' + esc((r.contact || r.number || "번호 미기록") + " · " + fmtDur(r.dur) + " · " + (r.result || "")) + '</span></span>' +
          (r.needs ? '<span class="chip warn">후속</span>' : '<span class="chip ok">완료</span>') + '</button>';
      }).join("");
    }
    renderCallbacks();
  }
  function renderCallbacks() {
    var rows = RECORDS.filter(function (r) { return r.needs || r.ticket; });
    $("cbCount").textContent = String(rows.length);
    var box = $("cbList");
    if (!rows.length) { box.innerHTML = '<p class="empty">지금 대기 중인 콜백이 없습니다.</p>'; return; }
    box.innerHTML = rows.map(function (r, i) {
      return '<button class="row-item" type="button" data-rec-cb="' + RECORDS.indexOf(r) + '">' +
        '<span class="t">' + esc(hhmm(r.at)) + '</span>' +
        '<span class="m"><b>' + esc(r.contact || r.number || "번호 미기록") + '</b>' +
        '<span>' + esc((r.summary && (r.summary.next_action || r.summary.summary)) || "후속 확인") + '</span></span>' +
        (r.ticket ? '<span class="chip ok">' + esc(r.ticket) + '</span>' : '<span class="chip warn">콜백</span>') + '</button>';
    }).join("");
  }
  function showRecord(r) {
    if (!r) return;
    C.summary = r.summary || {};
    C.summary.call_id = r.callId;
    $("sumCard").hidden = false;
    $("sumCallId").textContent = r.callId + " · " + fmtDur(r.dur) + " · " + hhmm(r.at);
    $("sumFcr").className = "chip " + ((r.summary && r.summary.fcr) ? "ok" : "warn");
    $("sumFcr").textContent = (r.summary && r.summary.fcr) ? "AI 자동 해결(FCR)" : "사람 확인 필요";
    var s = r.summary || {};
    var rag = (s.rag && s.rag[0]) ? s.rag[0].doc + " · " + s.rag[0].section : "근거 없음";
    $("sumBox").innerHTML = '<h4>' + esc(s.intent || r.intent) + (r.ticket ? '<span class="chip ok">' + esc(r.ticket) + '</span>' : "") + '</h4>' +
      '<dl><div><dt>의도</dt><dd>' + esc(s.intent || r.intent || "–") + '</dd></div>' +
      '<div><dt>긴급도 · 감정</dt><dd>' + esc((s.urgency || "–") + " · " + (s.sentiment || "–")) + '</dd></div>' +
      '<div><dt>지식베이스 근거</dt><dd>' + esc(rag) + '</dd></div>' +
      '<div class="wide"><dt>후속조치</dt><dd>' + esc(s.next_action || "–") + '</dd></div></dl>' +
      '<p class="txt">' + esc(s.summary || "") + '</p>';
    $("btnTicket").disabled = !!r.ticket;
    $("btnTicket").textContent = r.ticket ? "접수 완료" : "🎧 CS 티켓으로 접수";
    $("ticketOut").hidden = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function resetHistoryViews() {
    RECORDS = loadRecords();
    renderRecords();
    $("sumCard").hidden = true;
  }

  /* ── 복사 ──────────────────────────────────────────────────── */
  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = "복사됨 ✓";
      setTimeout(function () { btn.textContent = old; }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      done();
    }
  }

  /* ── 부팅 ──────────────────────────────────────────────────── */
  function boot() {
    if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");
    renderTenant();
    resetHistoryViews();
    loadHealth();
    loadCs();

    $("tenantSel").addEventListener("change", function (e) { setTenant(e.target.value); });
    $("btnRefresh").addEventListener("click", function () { loadHealth(); loadCs(); });
    $("btnCsRefresh").addEventListener("click", loadCs);
    $("btnStart").addEventListener("click", startCall);
    $("btnEnd").addEventListener("click", endCall);
    $("btnSend").addEventListener("click", function () {
      var v = $("txt").value; $("txt").value = ""; sendTurn(v, "text");
    });
    $("txt").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); $("btnSend").click(); }
    });
    $("btnMic").addEventListener("click", function () {
      if (C.listening) { stopListening(); setState("마이크 꺼짐 — 입력창으로 계속", "warn"); }
      else { C.micDenied = false; C.micWarned = false; startListening(); setState("🎙 듣는 중 — 말씀하세요", "live"); }
    });
    $("btnTicket").addEventListener("click", sendTicket);
    $("btnFoldSum").addEventListener("click", function () { $("sumCard").hidden = true; });
    $("btnFold").addEventListener("click", function () {
      var d = $("foldEmbed");
      d.open = true;
      d.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("btnHistClear").addEventListener("click", function () {
      if (!RECORDS.length) return;
      if (!confirm("이 브라우저의 " + T().label + " 통화 기록을 지웁니다. (서버 원장·CS 티켓은 그대로입니다)")) return;
      RECORDS = []; persist(); renderRecords(); $("sumCard").hidden = true;
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-copy]");
      if (b) {
        var map = { widget: "codeWidget", link: "codeLink", iframe: "codeIframe", panc: "codePanc" };
        copyText($(map[b.getAttribute("data-copy")]).textContent, b);
        return;
      }
      var rec = e.target.closest("[data-rec]");
      if (rec) { showRecord(RECORDS[Number(rec.getAttribute("data-rec"))]); return; }
      var cb = e.target.closest("[data-rec-cb]");
      if (cb) { showRecord(RECORDS[Number(cb.getAttribute("data-rec-cb"))]); }
    });
    if ("speechSynthesis" in window) { try { speechSynthesis.getVoices(); } catch (e) {} }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
