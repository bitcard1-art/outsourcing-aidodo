/* bpo.aidodo.kr/out_call/ — AIDODO BPO 아웃바운드 AI 콜센터 운영 콘솔
   실서버: api.aidodo.kr /v1/edc (health · dashboard/summary · queues · calls · dispositions ·
           judgment · dnc · ppr-approvals) — 데모 세션으로 테넌트별 큐를 직접 실행·관제.
   실제 발신·과금 없음: 발신 시도는 가드 6종 판정과 연결 시뮬레이션(mock)까지입니다. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var ROOT = (new URLSearchParams(location.search).get("api") || "https://api.aidodo.kr/v1/edc").replace(/\/+$/, "");
  var API = ROOT + "/api/v1/edc";
  var SUITE = ROOT + "/api/v1";

  var TENANTS = {
    krsys: { label: "케이알시스", edc: "krsys-edc", site: "bpo", campaign: "중복결제 확인" },
    aidodo: { label: "AIDODO", edc: "aidodo-ops", site: "aidodo", campaign: "중복결제 확인" },
    edc: { label: "EDC 가맹점 재확인", edc: "krsys-edc", site: "bpo", campaign: "중복결제 확인" }
  };
  var TKEY = "bpo.out_call.tenant";
  var tenant = (new URLSearchParams(location.search).get("tenant") || "").trim();
  if (!tenant) { try { tenant = localStorage.getItem(TKEY) || ""; } catch (e) { tenant = ""; } }
  if (!TENANTS[tenant]) tenant = "krsys";
  var T = function () { return TENANTS[tenant] || TENANTS.krsys; };

  var ST = { token: "", me: null, calls: [], sel: null, queues: [], meta: null };

  /* ── 유틸 ───────────────────────────────────────────────── */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n.toLocaleString("ko-KR") : "–"; }
  function krw(v) { var n = Number(v); return isFinite(n) && n > 0 ? n.toLocaleString("ko-KR") + "원" : "–"; }
  function pad2(n) { return String(n).padStart(2, "0"); }
  function hhmm(iso) {
    if (!iso) return "--:--";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(11, 16);
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  }
  function pill(id, cls, text) {
    var el = $(id);
    if (!el) return;
    el.className = "op-pill " + (cls || "");
    var em = el.querySelector("em");
    if (em && text != null) em.textContent = text;
  }
  function note(el, text, cls) {
    if (!el) return;
    el.hidden = !text;
    el.className = "note " + (cls || "");
    el.innerHTML = text || "";
  }
  function statusChip(st, judgmentLabel) {
    var map = { QUEUED: ["", "대기"], BLOCKED: ["bad", "차단"], IN_CALL: ["info", "통화중"], DIALING: ["info", "발신중"], RINGING: ["info", "연결중"], ACW: ["warn", "후처리"], DONE: ["ok", "종료"], CANCELED: ["", "취소"] };
    var m = map[st] || ["", st || "–"];
    return '<span class="chip ' + m[0] + '">' + esc(judgmentLabel || m[1]) + "</span>";
  }

  /* ── 세션 · API ─────────────────────────────────────────── */
  function signIn() {
    return fetch(SUITE + "/auth/demo-login?tenant=" + encodeURIComponent(T().edc), {
      method: "POST", headers: { "content-type": "application/json" }, credentials: "omit",
      body: JSON.stringify({ tenant: T().edc })
    }).then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (d) {
        var x = d && (d.data || d) || {};
        ST.token = x.token || (x.session && x.session.token) || "";
        ST.me = x.user || null;
        return ST.token;
      })
      .catch(function () { ST.token = ""; return ""; });
  }
  function api(path, opts) {
    opts = opts || {};
    var url = path.indexOf("http") === 0 ? path : API + path;
    var sep = url.indexOf("?") >= 0 ? "&" : "?";
    url = url + sep + "tenant=" + encodeURIComponent(T().edc);
    var init = { method: opts.method || "GET", credentials: "omit", headers: {} };
    if (opts.body !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opts.body); }
    if (ST.token) init.headers.Authorization = "Bearer " + ST.token;
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok || (d && d.success === false)) {
          var e = new Error((d && (d.message || (d.error && (d.error.message || d.error.code)))) || ("HTTP " + r.status));
          e.status = r.status; e.payload = d;
          throw e;
        }
        return d && d.data !== undefined ? d.data : d;
      });
    }).catch(function (e) {
      if (e.status === 401 && !opts._retried) {
        return signIn().then(function () { return api(path, Object.assign({}, opts, { _retried: true })); });
      }
      throw e;
    });
  }

  /* ── 위탁사 ─────────────────────────────────────────────── */
  function renderTenant() {
    $("tenantSel").innerHTML = Object.keys(TENANTS).map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === tenant ? " selected" : "") + ">" + esc(TENANTS[k].label) + " · " + esc(TENANTS[k].edc) + "</option>";
    }).join("");
    $("tCrumb").textContent = T().label;
    $("tEdc").textContent = T().edc;
    $("campName").textContent = T().campaign;
    $("dncSub").textContent = "테넌트 " + T().edc;
    renderCodes();
  }
  function renderCodes() {
    var widget = '<script src="https://cs.aidodo.kr/widget.js" data-site="' + T().site + '" data-lang="ko" defer><\/script>';
    var link = "https://bpo.aidodo.kr/in_call/?tenant=" + encodeURIComponent(tenant);
    $("codeWidget").textContent = widget;
    $("codeLink").textContent = link;
  }
  function setTenant(k) {
    if (!TENANTS[k]) return;
    tenant = k;
    try { localStorage.setItem(TKEY, k); } catch (e) {}
    var u = new URL(location.href);
    u.searchParams.set("tenant", k);
    history.replaceState(null, "", u.toString());
    ST.token = ""; ST.calls = []; ST.sel = null;
    $("detailCard").hidden = true;
    renderTenant(); renderAll();
  }

  /* ── 상태 ──────────────────────────────────────────────── */
  function loadHealth() {
    return fetch(ROOT + "/health?tenant=" + encodeURIComponent(T().edc), null).then(function (r) { return r.json(); })
      .then(function (h) {
        var x = h && (h.data || h) || {};
        pill("pill-api", "ok", "v" + (x.version || "–"));
        pill("pill-db", x.db && x.db.status === "up" ? "ok" : "warn", (x.db && x.db.status === "up" ? "정상" : "확인") + " · " + ((x.db && x.db.driver) || "–"));
        pill("pill-ai", "ok", ((x.agents && x.agents.aiAutonomousRunning) || 0) + "명");
        var vl = x.voice && x.voice.live;
        if (vl && vl.label) pill("pill-voice", "ok", vl.label + (vl.pstn === false ? " · 웹 시연" : ""));
        else pill("pill-voice", (x.voice && x.voice.mode === "live") ? "ok" : "warn", (x.voice && x.voice.mode) || "mock");
        $("barDot").className = "dot ok";
      }).catch(function () {
        pill("pill-api", "bad", "연결 실패"); $("barDot").className = "dot bad";
      });
  }

  function loadSummary() {
    return api("/dashboard/summary").then(function (d) {
      var c = d.calls || {}, by = c.byStatus || {};
      var queued = Number(c.queued || by.QUEUED || 0), blocked = Number(c.blocked || by.BLOCKED || 0);
      var inCall = Number(c.inCall || by.IN_CALL || 0), done = Number(by.DONE || 0);
      $("kQueued").textContent = num(queued);
      $("kBlocked").textContent = num(blocked);
      $("kInCall").textContent = num(inCall);
      $("kDone").textContent = num(done);
      $("barQueued").textContent = num(queued);
      $("pprCount").textContent = num(d.pprPending != null ? d.pprPending : (d.recentPpr || []).length);
      $("kpiStamp").textContent = "실서버 " + hhmm(new Date().toISOString());
      var agents = (d.agents && d.agents.items) || [];
      var avail = agents.filter(function (a) { return a.status === "AVAILABLE"; }).length;
      $("listSub").textContent = "상담원 " + agents.length + "명 · 대기 " + avail + "명";
    }).catch(function (e) {
      $("kQueued").textContent = "–"; $("kBlocked").textContent = "–"; $("kInCall").textContent = "–"; $("kDone").textContent = "–";
      console && console.warn && console.warn("summary", e && e.message);
    });
  }

  function loadQueues() {
    return api("/queues").then(function (d) {
      var items = (d && (d.items || d)) || [];
      ST.queues = items;
      $("queueList").innerHTML = items.length ? items.map(function (q) {
        return '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:11.5px">' +
          '<span class="chip info">' + esc(q.direction === "INBOUND" ? "인바운드" : "아웃바운드") + '</span>' +
          '<b style="font-size:12px">' + esc(q.name || q.code) + '</b>' +
          '<span class="chip">' + esc(q.status || "–") + '</span>' +
          '<span style="color:#5B667A">대기 <b class="num">' + num(q.depth) + '</b> · 우선순위 ' + num(q.priority) + '</span>' +
          '<span style="color:#94A3B8;margin-left:auto" class="hide-sm">' + esc(q.campaign || "") + " · " + esc(q.scriptVersion || "") + '</span>' +
          "</div>";
      }).join("") : '<p class="empty">캠페인(큐)이 없습니다.</p>';
    }).catch(function () { $("queueList").innerHTML = '<p class="empty">캠페인을 불러오지 못했습니다.</p>'; });
  }

  function loadCalls() {
    var st = $("fStatus").value;
    var q = "/calls?size=40" + (st ? "&status=" + encodeURIComponent(st) : "");
    return api(q).then(function (d) {
      ST.calls = (d && (d.items || d)) || [];
      renderCalls();
    }).catch(function (e) {
      $("callTbody").innerHTML = '<tr><td colspan="7"><div class="empty">대기 목록을 불러오지 못했습니다 — ' + esc(e && e.message ? e.message : "") + "</div></td></tr>";
      $("listCount").textContent = "0";
    });
  }

  function renderCalls() {
    var rows = ST.calls;
    $("listCount").textContent = String(rows.length);
    if (!rows.length) {
      $("callTbody").innerHTML = '<tr><td colspan="7"><div class="empty">이 조건의 콜이 없습니다. 상태 필터를 [전체]로 바꿔 보세요.</div></td></tr>';
      return;
    }
    $("callTbody").innerHTML = rows.map(function (c, i) {
      var sel = ST.sel && ST.sel.id === c.id ? " is-sel" : "";
      return '<tr class="' + sel.trim() + '" data-i="' + i + '" style="cursor:pointer">' +
        '<td class="mono">' + esc(hhmm(c.queuedAt)) + "</td>" +
        "<td>" + esc(c.customerRef || "–") + "</td>" +
        '<td class="mono hide-sm">' + esc(c.contactMasked || "–") + "</td>" +
        '<td class="ta-r mono">' + esc(krw(c.amountKrw)) + "</td>" +
        '<td class="hide-sm">' + esc(c.industryCode || "–") + "</td>" +
        "<td>" + statusChip(c.status, c.judgmentLabel) + "</td>" +
        '<td class="ta-r"><button class="btn btn-mini" type="button" data-open="' + i + '">상세</button></td></tr>';
    }).join("");
  }

  function openCall(i) {
    var c = ST.calls[i];
    if (!c) return;
    ST.sel = c;
    renderCalls();
    $("detailCard").hidden = false;
    $("dSub").textContent = (c.customerRef || "") + " · " + (c.contactMasked || "");
    $("dOut").hidden = true;
    var guardTxt = [];
    if (c.nightBlocked) guardTxt.push("야간 차단");
    if (c.oneTimeOnly) guardTxt.push("1회 사용");
    if (c.duplicateFlag) guardTxt.push("중복 의심");
    $("dBox").innerHTML =
      "<h4>" + esc(c.customerRef || "가맹점") + " " + statusChip(c.status, c.judgmentLabel) +
      (c.blockedReason ? '<span class="chip bad">' + esc(c.blockedReason) + "</span>" : "") + "</h4>" +
      "<dl>" +
      "<div><dt>금액</dt><dd>" + esc(krw(c.amountKrw)) + " (" + esc(c.amountBucket || "–") + ")</dd></div>" +
      "<div><dt>승인 정보</dt><dd>" + esc((c.approvalDate || "–") + " " + (c.approvalTime || "") + " · " + num(c.approvalCount) + "건") + "</dd></div>" +
      "<div><dt>업종</dt><dd>" + esc(c.industryCode || "–") + "</dd></div>" +
      "<div><dt>통화 가능</dt><dd>" + esc((c.callableFrom || "–") + "~" + (c.callableTo || "–")) + (guardTxt.length ? " · " + esc(guardTxt.join(" · ")) : "") + "</dd></div>" +
      "<div><dt>발신 시도</dt><dd>" + num(c.attemptCount) + "회</dd></div>" +
      "<div><dt>판정</dt><dd>" + esc(c.judgmentLabel || "미판정") + "</dd></div>" +
      '<div class="wide"><dt>AI 안내문</dt><dd>' + esc(c.aiGuidance || "–") + "</dd></div>" +
      "</dl>";
    $("detailCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* ── 실행: 발신 시도 · 판정 · 결과 ─────────────────────────── */
  function guardList(guards) {
    return (guards || []).map(function (g) {
      return '<span class="chip ' + (g.ok ? "ok" : "bad") + '" title="' + esc(g.label || g.code) + '">' +
        (g.ok ? "✓ " : "✕ ") + esc(g.label || g.code) + "</span>";
    }).join(" ");
  }
  function pushGuard(entry) {
    try {
      var arr = JSON.parse(localStorage.getItem("bpo.out_call.guards") || "[]") || [];
      arr.unshift(entry);
      if (arr.length > 20) arr.length = 20;
      localStorage.setItem("bpo.out_call.guards", JSON.stringify(arr));
    } catch (e) {}
    renderGuards();
  }
  function renderGuards() {
    var arr = [];
    try { arr = JSON.parse(localStorage.getItem("bpo.out_call.guards") || "[]") || []; } catch (e) { arr = []; }
    var box = $("guardList");
    if (!arr.length) { box.innerHTML = '<p class="empty">아직 실행 기록이 없습니다.<br>콜을 골라 [발신 시도]를 눌러 보세요.</p>'; return; }
    box.innerHTML = arr.map(function (g) {
      return '<div class="row-item" style="cursor:default">' +
        '<span class="t">' + esc(hhmm(g.at)) + "</span>" +
        '<span class="m"><b>' + esc(g.ref || "콜") + " — " + esc(g.result) + "</b>" +
        "<span>" + esc((g.guards || []).map(function (x) { return (x.ok ? "✓" : "✕") + (x.label || x.code); }).join(" · ") || g.detail || "") + "</span></span></div>";
    }).join("");
  }

  function act(kind) {
    var c = ST.sel;
    if (!c) return;
    var out = $("dOut");
    var btn = document.querySelector('#dActions [data-act="' + kind + '"]');
    if (btn) btn.disabled = true;
    var finish = function () { if (btn) btn.disabled = false; };

    if (kind === "attempt") {
      note(out, "가드 6종 판정 중…", "warn");
      api("/calls/" + encodeURIComponent(c.id) + "/attempt", { method: "POST", body: {} })
        .then(function (r) {
          note(out, "✅ 발신 안전 기준 통과 — " + esc((r.call && r.call.status) || "IN_CALL") + " · 음성 세션 " + esc((r.voice && (r.voice.mode || r.voice.sessionId)) || "mock") + "<br>" + guardList(r.guards), "ok");
          pushGuard({ at: new Date().toISOString(), ref: c.customerRef, result: "가드 통과 → 연결", guards: r.guards });
          refreshAll();
        })
        .catch(function (e) {
          var gs = e.payload && e.payload.error && (e.payload.error.details ? e.payload.error.details.guards : null);
          var msg = e.message || "발신 차단";
          note(out, "⛔ 발신 차단 — " + esc(msg) + (gs ? "<br>" + guardList(gs) : ""), "bad");
          pushGuard({ at: new Date().toISOString(), ref: c.customerRef, result: "차단 · " + msg, guards: gs || [], detail: msg });
          refreshAll();
        })
        .then(finish, finish);
      return;
    }
    if (kind.indexOf("disp:") === 0) {
      var code = kind.slice(5);
      var memo = ($("dispMemo").value || "").trim();
      if (!memo) memo = "BPO 운영 콘솔 — " + (c.customerRef || "가맹점") + " 통화 결과: " + code;
      var body = { resultCode: code, summary: memo };
      if (code === "CALLBACK") {
        var at = ($("dispAt").value || "").trim();
        if (!at) {
          var d = new Date(Date.now() + 2 * 3600 * 1000);
          at = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
          $("dispAt").value = at;
        }
        body.callbackAt = at.replace("T", " " ); 
      }
      api("/calls/" + encodeURIComponent(c.id) + "/dispositions", { method: "POST", body: body })
        .then(function () {
          note(out, "✅ 통화 결과 등록 — " + esc(code) + (code === "CALLBACK" ? " (대기 큐로 돌림 · 재통화 예약 " + esc(body.callbackAt) + ")" : code === "DNC" ? " (수신거부 목록에 등록)" : ""), "ok");
          $("dispMemo").value = "";
          refreshAll();
        })
        .catch(function (e) { note(out, "결과 등록 실패 — " + esc(e.message || "오류"), "bad"); })
        .then(finish, finish);
      return;
    }
    if (kind.indexOf("judg:") === 0) {
      var j = kind.slice(5);
      api("/calls/" + encodeURIComponent(c.id) + "/judgment", { method: "POST", body: { judgmentCode: j } })
        .then(function () { note(out, "✅ 판정 등록 — " + esc(j) + (j === "confirmed" ? " (보류해제)" : " (승인 큐로)"), "ok"); refreshAll(); })
        .catch(function (e) { note(out, "판정 등록 실패 — " + esc(e.message || "오류"), "bad"); })
        .then(finish, finish);
    }
  }

  /* ── DNC ───────────────────────────────────────────────── */
  function loadDnc() {
    return api("/dnc?size=20").then(function (d) {
      var items = (d && (d.items || d)) || [];
      $("dncCount").textContent = String((d && d.total != null) ? d.total : items.length);
      var box = $("dncList");
      if (!items.length) { box.innerHTML = '<p class="empty">등록된 수신거부가 없습니다.</p>'; return; }
      box.innerHTML = items.map(function (x) {
        return '<div class="row-item" style="cursor:default">' +
          '<span class="t">' + esc(hhmm(x.createdAt)) + "</span>" +
          '<span class="m"><b>' + esc(x.contactMasked || "–") + " · " + esc(x.customerRef || "고객") + "</b>" +
          "<span>" + esc(x.reason || "수신거부") + "</span></span>" +
          '<button class="btn btn-mini" type="button" data-dnc-rel="' + esc(x.id) + '">해제</button></div>';
      }).join("");
    }).catch(function () { $("dncList").innerHTML = '<p class="empty">DNC 목록을 불러오지 못했습니다.</p>'; });
  }
  function addDnc() {
    var phone = ($("dncPhone").value || "").trim();
    var ref = ($("dncRef").value || "").trim();
    var out = $("dncOut");
    if (!phone) { note(out, "전화번호를 입력해 주세요.", "warn"); return; }
    $("btnDnc").disabled = true;
    api("/dnc", { method: "POST", body: { phone: phone, customerRef: ref || null, reason: "BPO 운영 콘솔 등록" } })
      .then(function (r) {
        note(out, "✅ 수신거부 등록 — " + esc(r.contactMasked || "번호") + " (이 번호는 이후 발신에서 차단됩니다)", "ok");
        $("dncPhone").value = ""; $("dncRef").value = "";
        loadDnc();
      })
      .catch(function (e) { note(out, "등록 실패 — " + esc(e.message || "오류"), "bad"); })
      .then(function () { $("btnDnc").disabled = false; });
  }

  /* ── PPR 승인 대기 ──────────────────────────────────────── */
  function loadPpr() {
    return api("/ppr-approvals?status=PENDING&size=6").then(function (d) {
      var items = (d && (d.items || d)) || [];
      $("pprCount").textContent = String((d && d.pending != null) ? d.pending : items.length);
      var box = $("pprList");
      if (!items.length) { box.innerHTML = '<p class="empty">승인 대기 건이 없습니다.</p>'; return; }
      box.innerHTML = items.map(function (p) {
        return '<a class="row-item" href="https://bpo.aidodo.kr/edc/" target="_blank" rel="noopener">' +
          '<span class="t">' + esc(hhmm(p.createdAt)) + "</span>" +
          '<span class="m"><b>' + esc(p.customerRef || p.callRef || "건") + " · " + esc(p.reasonCode || p.type || "예외") + "</b>" +
          "<span>" + esc(p.summary || p.note || "담당자 확인 필요") + "</span></span>" +
          '<span class="chip warn">대기</span></a>';
      }).join("");
    }).catch(function () { $("pprList").innerHTML = '<p class="empty">승인 대기를 불러오지 못했습니다.</p>'; });
  }

  /* ── 부팅 ──────────────────────────────────────────────── */
  function refreshAll() {
    loadSummary(); loadQueues(); loadCalls(); loadDnc(); loadPpr();
  }
  function boot() {
    if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");
    renderTenant();
    renderGuards();
    signIn().then(function () {
      loadHealth(); refreshAll();
    });
    $("tenantSel").addEventListener("change", function (e) { setTenant(e.target.value); });
    $("btnRefresh").addEventListener("click", function () { loadHealth(); refreshAll(); });
    $("fStatus").addEventListener("change", loadCalls);
    $("btnDnc").addEventListener("click", addDnc);
    $("btnDClose").addEventListener("click", function () { $("detailCard").hidden = true; ST.sel = null; renderCalls(); });
    $("btnGuardClear").addEventListener("click", function () {
      try { localStorage.removeItem("bpo.out_call.guards"); } catch (e) {}
      renderGuards();
    });
    $("btnFold").addEventListener("click", function () {
      var d = $("foldEmbed"); d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-copy]");
      if (b) {
        var t = $(b.getAttribute("data-copy") === "widget" ? "codeWidget" : "codeLink").textContent;
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t);
        else {
          var ta = document.createElement("textarea"); ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (err) {}
          document.body.removeChild(ta);
        }
        var old = b.textContent; b.textContent = "복사됨 ✓"; setTimeout(function () { b.textContent = old; }, 1400);
        return;
      }
      var open = e.target.closest("[data-open]");
      if (open) { openCall(Number(open.getAttribute("data-open"))); return; }
      var row = e.target.closest("tr[data-i]");
      if (row && !e.target.closest("button")) { openCall(Number(row.getAttribute("data-i"))); return; }
      var rel = e.target.closest("[data-dnc-rel]");
      if (rel) {
        var id = rel.getAttribute("data-dnc-rel");
        api("/dnc/" + encodeURIComponent(id) + "/release", { method: "POST", body: {} })
          .then(function () { note($("dncOut"), "수신거부를 해제했습니다.", "ok"); loadDnc(); })
          .catch(function (err) { note($("dncOut"), "해제 실패 — " + esc(err.message || "오류"), "bad"); });
        return;
      }
      var actBtn = e.target.closest("[data-act]");
      if (actBtn) act(actBtn.getAttribute("data-act"));
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
