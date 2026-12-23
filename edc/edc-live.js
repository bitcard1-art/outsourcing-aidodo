/* EDC AI 콜센터 라이브 콘솔 — bpo.aidodo.kr/edc/ · api.aidodo.kr/v1/edc 실연동
   판크 PPR 팀장 협의함 · AI 상담원 6명 병렬 · 일일 1,200건 배치 · 카드사 반환 CSV */
(function () {
  "use strict";

  /* ───────── 설정 ───────── */
  var API_ROOT = (function () {
    var override = new URLSearchParams(location.search).get("api");
    if (override) return override.replace(/\/+$/, "");
    var h = location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return "http://127.0.0.1:3140/v1/edc";
    return "https://api.aidodo.kr/v1/edc";
  })();
  var API = API_ROOT + "/api/v1/edc";   /* kr-ai-edc v3 라우트 전체 */
  var SUITE = API_ROOT + "/api/v1";     /* 테넌트·시연 로그인 */
  var DEFAULT_TENANT = "krsys-edc";
  var DEMO_EMAIL = "lead@krsys.example";
  var SAMPLE_ROWS = 1200;

  var store = {
    get: function (k) { try { return sessionStorage.getItem("edc." + k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem("edc." + k, v); } catch (e) {} },
    del: function (k) { try { sessionStorage.removeItem("edc." + k); } catch (e) {} }
  };

  var state = {
    tenant: store.get("tenant") || DEFAULT_TENANT,
    token: store.get("token") || "",
    me: null,
    health: null,
    meta: null,
    tenants: [],
    board: null,
    round: null,
    roundReportId: null,
    batchId: null,
    busy: false
  };

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) {
    var n = Number(v);
    if (!isFinite(n)) return "–";
    return n.toLocaleString("ko-KR");
  }
  function pct(v) {
    var n = Number(v);
    if (!isFinite(n)) return "–";
    return (Math.round(n * 10) / 10).toLocaleString("ko-KR") + "%";
  }
  function fmtTime(iso) {
    if (!iso) return "–";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function pill(el, label, text, cls) {
    if (!el) return;
    el.className = "pill" + (cls ? " " + cls : "");
    el.innerHTML = "<b>" + esc(label) + "</b> " + esc(text);
  }
  function setMsg(el, text, cls) {
    if (!el) return;
    el.textContent = text || "";
    el.className = el.className.replace(/\s*(ok|bad)\b/g, "");
    if (cls) el.className += " " + cls;
    if (el.hasAttribute("hidden")) el.hidden = !text;
  }

  /* ───────── API ───────── */
  function withTenant(url) {
    var u = new URL(url, location.href);
    u.searchParams.set("tenant", state.tenant);
    return u.toString();
  }
  function fetchJson(url, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", headers: {}, credentials: "omit" };
    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    if (!opts.noAuth && state.token) init.headers.Authorization = "Bearer " + state.token;
    return fetch(withTenant(url), init).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok || (j && j.success === false)) {
          var err = new Error((j && (j.message || (j.error && j.error.message))) || "HTTP " + r.status);
          err.status = r.status;
          err.payload = j;
          throw err;
        }
        return j && j.data !== undefined ? j.data : j;
      });
    });
  }
  function api(path, opts) {
    var url = path.indexOf("http") === 0 ? path : API + path;
    return fetchJson(url, opts).catch(function (err) {
      if (err.status === 401 && !(opts && opts._retried)) {
        state.token = "";
        store.del("token");
        return signIn().then(function () {
          var again = Object.assign({}, opts || {}, { _retried: true });
          return fetchJson(url, again);
        });
      }
      throw err;
    });
  }
  function signIn() {
    var body = { tenant: state.tenant };
    return fetchJson(SUITE + "/auth/demo-login", { method: "POST", body: body, noAuth: true })
      .catch(function (err) {
        if ([400, 403, 404, 405].indexOf(err.status) < 0) throw err;
        return fetchJson(API + "/auth/mock-login", { method: "POST", body: { email: DEMO_EMAIL }, noAuth: true });
      })
      .then(function (data) {
        var token = data && (data.token || (data.session && data.session.token));
        if (!token) throw new Error("데모 세션 토큰을 받지 못했습니다.");
        state.token = token;
        store.set("token", token);
        if (data.user) state.me = { user: data.user, permissions: data.permissions };
        renderSession();
        return data;
      });
  }

  /* ───────── 상태 배지 · 세션 ───────── */
  function loadHealth() {
    return fetchJson(API_ROOT + "/health")
      .then(function (h) {
        state.health = h;
        pill($("pillApi"), "API", "연결됨 v" + (h.version || "–"), "ok");
        pill($("pillDb"), "DB", (h.db && h.db.status === "up" ? "정상" : "확인 필요") + " · " + ((h.db && h.db.driver) || "–"), h.db && h.db.status === "up" ? "ok" : "warn");
        pill($("pillTenant"), "테넌트", h.tenant || state.tenant, "ok");
        var vl = h.voice && h.voice.live;
        if (vl && vl.label) pill($("pillVoice"), "음성", vl.label + (vl.pstn === false ? " · 웹 시연" : ""), "ok");
        else pill($("pillVoice"), "음성", (h.voice && h.voice.mode) || "시연", "warn");
        return h;
      })
      .catch(function (err) {
        pill($("pillApi"), "API", "연결 실패", "bad");
        pill($("pillDb"), "DB", "–", "warn");
        throw err;
      });
  }

  function renderSession() {
    var note = $("sessionNote");
    if (!state.me || !state.me.user) {
      note.textContent = "데모 세션 없음 — 새로고침을 눌러 주십시오.";
      return;
    }
    var u = state.me.user;
    note.innerHTML = "데모 세션 <b>" + esc(u.displayName) + "</b> · " + esc(u.role) + " · 테넌트 <b>" + esc(u.tenantId || state.tenant) +
      "</b> — 비밀번호 없는 시연 계정이며, 판정·승인은 시연 테넌트에만 남습니다. 실제 발신은 하지 않습니다.";
  }

  function loadMe() {
    return api("/auth/me").then(function (me) {
      state.me = me;
      renderSession();
      return me;
    });
  }

  /* ───────── 테넌트 ───────── */
  function loadTenants() {
    return fetchJson(SUITE + "/tenants")
      .then(function (data) {
        var items = Array.isArray(data) ? data : (data.items || data.tenants || []);
        state.tenants = items;
        renderTenants();
        return items;
      })
      .catch(function (err) {
        state.tenants = [];
        renderTenants(err);
        return [];
      });
  }
  function tenantVal(t) {
    return t.slug || t.code || t.id || "";
  }
  function renderTenants(err) {
    var sel = $("tenantSelect");
    var cur = state.tenant;
    if (!state.tenants.length) {
      sel.innerHTML = '<option value="' + esc(cur) + '">' + esc(cur) + "</option>";
      sel.value = cur;
      $("tenantDesc").textContent = err
        ? "테넌트 목록을 불러오지 않아 현재 세션 테넌트(" + cur + ")로 동작합니다. 새 기업 테넌트 복제는 백엔드 테넌트 API가 열리면 바로 사용할 수 있습니다."
        : "등록된 기업 테넌트가 없습니다.";
      return;
    }
    var hasCur = state.tenants.some(function (t) { return tenantVal(t) === cur; });
    if (!hasCur) cur = tenantVal(state.tenants[0]) || cur;
    sel.innerHTML = state.tenants.map(function (t) {
      var v = tenantVal(t);
      var label = (t.name || v) + " (" + v + ")";
      return '<option value="' + esc(v) + '"' + (v === cur ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
    var picked = state.tenants.filter(function (t) { return tenantVal(t) === cur; })[0];
    if (picked) {
      $("tenantDesc").innerHTML = "<b>" + esc(picked.name || cur) + "</b> · " + esc(picked.isolationMode || picked.isolation_mode || "DEDICATED") +
        " · " + esc(picked.dataRegion || picked.data_region || "ap-northeast-2") + " · 보관 " +
        esc(picked.retentionDays || picked.retention_days || 30) + "일. 다른 기업 테넌트를 골라 같은 화면을 그대로 분양할 수 있습니다.";
    }
  }
  function switchTenant(slug, msg) {
    var prev = state.tenant;
    state.tenant = slug;
    store.set("tenant", slug);
    state.token = "";
    store.del("token");
    state.batchId = null;
    return signIn()
      .then(function () {
        setMsg($("tenantMsg"), msg || "테넌트 전환 — " + slug, "ok");
        return refreshAll();
      })
      .catch(function (err) {
        state.tenant = prev;
        store.set("tenant", prev);
        renderTenants();
        setMsg($("tenantMsg"), "테넌트 전환 실패(" + slug + "): " + err.message + " — " + prev + " 로 되돌렸습니다.", "bad");
      });
  }
  function createTenant() {
    var code = ($("newTenantCode").value || "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    var name = ($("newTenantName").value || "").trim();
    if (!code) { setMsg($("tenantMsg"), "복제할 테넌트 slug(영문·숫자·하이픈)를 입력하십시오.", "bad"); return; }
    var btn = $("btnCreateTenant");
    btn.disabled = true;
    setMsg($("tenantMsg"), "새 기업 테넌트를 복제하는 중…", "");
    fetchJson(SUITE + "/tenants", { method: "POST", body: { code: code, slug: code, name: name || code } })
      .then(function (data) {        var created = (data && (data.tenant || data)) || {};
        var slug = created.slug || created.code || created.id || code;
        setMsg($("tenantMsg"), "테넌트 복제 완료 — " + (created.name || name || slug) + " (" + slug + ") 로 전환합니다.", "ok");
        return loadTenants().then(function () {
          return switchTenant(slug, "새 기업 테넌트 복제 완료 — " + (created.name || name || slug) + " (" + slug + ") · AI 상담원 6석·큐·계정 시드까지 복제했습니다.");
        });
      })
      .catch(function (err) {
        setMsg($("tenantMsg"), "테넌트 복제 실패: " + err.message, "bad");
      })
      .then(function () { btn.disabled = false; });
  }

  /* ───────── 대시보드 ───────── */
  function loadDashboard() {
    return api("/dashboard/summary").then(function (d) {
      var totals = (d.analytics && d.analytics.totals) || {};
      var metrics = (d.analytics && d.analytics.metrics) || {};
      $("kpiCalls").textContent = num(totals.calls);
      $("kpiCallsSub").textContent = "연결 " + num(totals.connected) + " · 완료 " + num(totals.done) + " · 시도 " + num(totals.attempts);
      $("kpiSuccess").textContent = pct(metrics.talkSuccessRate);
      $("kpiAgree").textContent = pct(metrics.judgmentAgreementRate);
      $("kpiCost").textContent = num(metrics.costPerCallKrw) + "원";
      $("kpiPpr").textContent = num(d.pprPending);
      $("kpiPprSub").textContent = "팀장 협의 " + num(((d.recentPpr || []).length)) + "건 표시";
      if (d.agents && d.agents.items) state.board = d.agents;
      renderAgents(d.agents);
      renderPprMini(d.recentPpr || []);
      pill($("pillPpr"), "PPR", "승인 대기 " + num(d.pprPending) + "건", Number(d.pprPending) > 0 ? "warn" : "ok");
      return d;
    });
  }
  function loadAnalytics() {
    return api("/analytics/summary").then(function (a) {
      var jud = a.byJudgment || [];
      $("judgmentBar").innerHTML = jud.length
        ? jud.map(function (j) { return '<span class="tag">' + esc(j.label) + " <b>" + num(j.total) + "</b></span>"; }).join("")
        : '<span class="tag">아직 판정이 없습니다 — AI 상담원 1라운드를 돌려 보십시오.</span>';
      $("kpiNote").textContent = "기준일 " + (a.date || "–") + " · 실서버 집계";
      return a;
    }).catch(function () {});
  }

  /* ───────── AI 상담원 ───────── */
  function loadAgents() {
    return api("/agents").then(function (b) {
      state.board = b;
      renderAgents(b);
      pill($("pillTenant"), "테넌트", state.tenant, "ok");
      return b;
    });
  }
  function renderAgents(board) {
    var grid = $("agentGrid");
    if (!board || !board.items) { grid.innerHTML = '<p class="el-empty">상담원 좌석을 불러오지 못했습니다.</p>'; return; }
    var ais = board.items.filter(function (a) { return a.agentKind === "ai_autonomous"; });
    var humans = board.items.filter(function (a) { return a.agentKind !== "ai_autonomous"; });
    grid.innerHTML = ais.map(function (a) {
      var stateCls = esc(a.workState || "IDLE");
      var canAct = Boolean(a.currentCallId);
      var off = canAct ? "" : ' disabled title="통화 중에만 쓸 수 있습니다 — 1라운드를 돌리면 통화가 배정됩니다"';
      var call = a.currentCallRef
        ? "<b>" + esc(a.currentCallRef) + "</b> · " + esc(a.currentCallMasked || "") + (a.currentJudgmentCode ? " · 판정 " + esc(a.currentJudgmentCode) : "")
        : (a.queuePending ? "담당 큐 대기 " + num(a.queuePending) + "건" : "대기 중 — 담을 콜 없음");
      return '<article class="el-agent">' +
        '<div class="el-agent-top"><div class="el-agent-name">' + esc(a.displayName) +
          "<span>" + esc(a.extension ? "내선 " + a.extension : "") + " · " + esc(a.pancRoleLabel || "AI 상담원") + "</span></div>" +
          '<span class="el-agent-state ' + stateCls + '">' + esc(a.workStateLabel || a.statusLabel || a.workState) + "</span></div>" +
        '<div class="el-agent-meta"><span>' + esc(a.pancCardId || "PANC-?") + "</span><span>" + esc(a.agentKindLabel || "AI 상담원") + "</span>" +
          "<span>처리 " + num(a.callsHandled) + "건</span>" + (a.openConsultations ? "<span>협의 " + num(a.openConsultations) + "</span>" : "") + "</div>" +
        '<p class="el-agent-q">' + esc(a.specialty || "—") + "<br><code>" + esc(a.assignedQueue || "QUEUE-?") + "</code> · 동시 " + num(a.activeCallsLimit) + "콜</p>" +
        '<p class="el-agent-call">' + call + "</p>" +
        '<div class="el-agent-btns">' +
          '<button class="btn btn-outline" type="button" data-act="step" data-id="' + esc(a.id) + '"' + off + ">다음 단계</button>" +
          '<button class="btn btn-outline" type="button" data-act="consult" data-id="' + esc(a.id) + '"' + off + ">팀장 협의</button>" +
        "</div></article>";
    }).join("") +
      (humans.length ? '<p class="el-note" style="grid-column:1/-1">사람 좌석(AI 보조) ' + humans.length + "명: " +
        humans.map(function (a) { return esc(a.displayName) + "(" + esc(a.extension || "–") + ")"; }).join(" · ") + "</p>" : "");
  }

  function runRound(mode) {
    if (state.busy) return;
    state.busy = true;
    var btns = [$("btnRunRound"), $("btnHeroRound")];
    btns.forEach(function (b) { if (b) b.disabled = true; });
    $("roundMeta").innerHTML = "6명 AI 상담원에게 담당 큐 콜을 동시에 배정하고 있습니다… (Promise.all 병렬)";
    $("roundResults").innerHTML = '<p class="el-empty">실행 중…</p>';
    api("/agents/parallel-dispatch", { method: "POST", body: { mode: mode || "FULL" } })
      .then(function (res) {
        state.round = res;
        renderRound(res);
        return Promise.all([loadAgents(), loadConsultations(), loadPpr(), loadDashboard(), loadRounds()]);
      })
      .catch(function (err) {
        $("roundMeta").innerHTML = "라운드 실행 실패: <b>" + esc(err.message) + "</b>";
        $("roundResults").innerHTML = '<p class="el-empty">' + esc(err.message) + "</p>";
      })
      .then(function () {
        state.busy = false;
        btns.forEach(function (b) { if (b) b.disabled = false; });
      });
  }

  var OUTCOME_LABEL = {
    ASSIGNED: "배정",
    EMPTY_QUEUE: "담당 큐 비어 있음",
    ALL_BLOCKED: "발신 가드로 전부 차단",
    NO_QUEUE: "담당 큐 없음",
    PAUSED: "일시정지",
    DIAL_BLOCKED: "발신 가드 차단",
    ERROR: "오류",
    SKIPPED: "건너뜀"
  };

  function renderRound(res) {
    var r = res.round || {};
    var t = res.totals || {};
    $("roundMeta").innerHTML = "<b>" + num(r.roundNo) + "라운드</b> · " + esc(r.mode) + " · 배정 " + num(t.dispatched) + "/" + num(t.agentsTotal) +
      " · 완료 " + num(t.completed) + " · PPR 상신 " + num(t.pprEscalated) + " · 판크 자동 " + num(t.pancAuto) +
      " · 시작 " + esc(fmtTime(r.startedAt)) + (res.clock ? " (" + esc(res.clock.mode === "SIMULATED" ? "시연 시계 " + res.clock.hhmm : "실제 시각") + ")" : "");
    var results = res.results || [];
    $("roundResults").innerHTML = results.map(function (x) {
      var assigned = x.outcome === "ASSIGNED";
      var cat = !assigned ? "MUTED" : (x.ppr ? "EXCEPTION" : (x.resultCode === "CALLBACK" ? "CALLBACK" : "RELEASE"));
      var chipText = !assigned ? (OUTCOME_LABEL[x.outcome] || x.outcome || "미배정") : (x.judgmentLabel || "판정 –");
      var timeline = (x.timeline || []).map(function (s) {
        return "<li><b>" + esc(s.label) + "</b>" + (s.judgmentCode ? " · " + esc(s.judgmentCode) : "") +
          (s.text ? ' <span>' + esc(String(s.text).slice(0, 120)) + (String(s.text).length > 120 ? "…" : "") + "</span>" : "") + "</li>";
      }).join("");
      var panc = x.panc ? "<p class=\"el-res-foot\">판크 " + esc(x.panc.decision) + " · " + esc(x.panc.reasonLabel || "–") + (x.leaderConsultation ? " · 팀장 협의 상신" : "") + "</p>" : "";
      return '<article class="el-res"><div class="el-res-head"><b>' + esc(x.displayName) + "</b><span class=\"chip " + cat + '">' + esc(chipText) + "</span></div>" +
        '<p class="el-res-foot">' + esc(x.assignedQueue || "–") + (x.callRef ? " · " + esc(x.callRef) + " · " + esc(x.contactMasked || "") : "") +
        (x.resultCode ? " · " + esc(x.resultCode) : "") + (x.message ? " · " + esc(x.message) : "") + "</p>" +
        (timeline ? "<ol>" + timeline + "</ol>" : "") + panc + "</article>";
    }).join("") || '<p class="el-empty">배정된 콜이 없습니다 — 위 [1라운드 실행]을 눌러 보십시오.</p>';

    if (!Number(t.dispatched)) {
      $("roundResults").insertAdjacentHTML(
        "afterbegin",
        '<div class="el-report" style="grid-column:1/-1;background:#fffbeb;border-color:#fde68a;color:#92400e">' +
          "<b>대기 콜이 없습니다.</b> 시연 테넌트는 여러 방문자가 같은 큐를 쓰기 때문에 라운드가 쌓이면 각 담당 큐가 비워집니다. " +
          '<button class="btn btn-outline btn-sm" type="button" id="btnDemoRun" style="margin-top:8px">시연 시나리오 4건 실행</button>' +
          ' <span style="font-size:12px">— 시나리오 A~D(정상·무효·모호·본인확인 예외)를 즉시 돌려 판정과 PPR 상신을 볼 수 있습니다. 담당 큐마다 업종 발신 시간대 가드가 걸려 있으면 그 시간대에는 배정되지 않습니다.</span></div>'
      );
    }

    var report = res.report || {};
    state.roundReportId = report.id || null;
    var csv = $("btnRoundCsv");
    csv.disabled = !state.roundReportId;
    csv.textContent = state.roundReportId ? "라운드 취합 CSV (" + num(report.callCount) + "건)" : "라운드 취합 CSV";
  }

  function loadRounds() {
    return api("/agents/rounds?size=6").then(function (d) {      var rows = d.items || [];
      $("roundRows").innerHTML = rows.length ? rows.map(function (r) {
        return "<tr><td class=\"num\">" + num(r.roundNo) + "</td><td>" + esc(r.mode) + "</td><td class=\"num\">" + num(r.dispatched) +
          "/" + num(r.agentsTotal) + "</td><td class=\"num\">" + num(r.completed) + "</td><td class=\"num\">" + num(r.pprEscalated) +
          "</td><td class=\"num\">" + esc(fmtTime(r.startedAt)) + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="el-empty">아직 라운드 이력이 없습니다.</td></tr>';
      return rows;
    }).catch(function () {});
  }

  function loadLatestReport() {
    return api("/reports?source=PARALLEL_ROUND&size=1").then(function (d) {
      var r = (d.items || [])[0];
      if (!r) return null;
      if (!state.roundReportId) {
        state.roundReportId = r.id;
        var csv = $("btnRoundCsv");
        csv.disabled = false;
        csv.textContent = "최근 라운드 취합 CSV (" + num(r.callCount) + "건)";
      }
      return r;
    }).catch(function () { return null; });
  }

  /* ───────── 배치 ───────── */
  function sampleRows(n) {
    var rows = [];
    var inds = ["FOOD", "RETAIL", "SERVICE", "ENTERTAINMENT"];
    var cards = ["KB", "SHINHAN", "SAMSUNG"];
    var amounts = [12000, 18000, 25000, 31000, 42000];
    for (var i = 0; i < n; i += 1) {
      rows.push({
        customerRef: "DEMO-" + String(i + 1).padStart(4, "0"),
        phone: "010-" + String(2000 + Math.floor(i / 100)).padStart(4, "0") + "-" + String(1000 + (i % 1000)).padStart(4, "0"),
        industry: inds[i % 4],
        cardIssuer: cards[i % 3],
        amount: amounts[i % 5],
        consent: i % 17 === 0 ? "N" : "Y",
        approvalDate: "2026-12-15",
        approvalTime: String(9 + (i % 9)).padStart(2, "0") + ":" + String((i * 7) % 60).padStart(2, "0"),
        approvalCount: 2 + (i % 3),
        talkSeconds: 20 + (i % 50),
        attemptCount: i % 7,
        noAnswerDays: i % 4
      });
    }
    return rows;
  }

  function runImport(payload, label) {
    $("btnSample1200").disabled = true;
    setMsg($("batchMsg"), label + " 인입 중… (마스킹·발신 가드·수신거부 태깅)", "");
    var t0 = Date.now();
    api("/batches/import", { method: "POST", body: payload })
      .then(function (data) {
        var b = data.batch || data;
        state.batchId = b.id || null;
        setMsg($("batchMsg"), "인입 완료 — " + num(b.rowCount) + "행 · 수용 " + num(b.acceptedCount) + " · 예외 " + num(b.exceptionCount) +
          " · " + (data.elapsedMs || (Date.now() - t0)) + "ms", "ok");
        renderSample(data.sample || []);
        renderBatchStats(b);
        $("btnFinalize").disabled = !state.batchId || b.status === "FINALIZED";
        $("btnAggregate").disabled = !state.batchId || b.status !== "FINALIZED";
        $("btnReturnCsv").disabled = !state.batchId || b.status !== "FINALIZED";
        $("batchReport").hidden = true;
        return Promise.all([loadBatches(), loadDashboard()]);
      })
      .catch(function (err) {
        setMsg($("batchMsg"), "인입 실패: " + err.message, "bad");
      })
      .then(function () {
        $("btnSample1200").disabled = false;
      });
  }

  function renderSample(sample) {
    var rows = sample || [];
    $("sampleRows").innerHTML = rows.length ? rows.map(function (r) {
      return "<tr><td class=\"num\">" + num(r.rowNo) + "</td><td>" + esc(r.customerRef || "–") + "</td><td>" + esc(r.contactMasked || "–") +
        "</td><td>" + esc(r.industryCode || "–") + "</td><td>" + esc(r.amountBucket || "–") + "</td><td>" + esc(r.status || "–") + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="el-empty">표본이 없습니다.</td></tr>';
  }

  function renderBatchStats(b) {
    if (!b) return;
    var cats = b.byClassification || {};
    var keys = Object.keys(cats);
    if (!keys.length) {
      $("batchCats").innerHTML = '<p class="el-empty">인입 완료(' + esc(b.status) + '). 최종처리를 실행하면 5분류 결과가 나옵니다.</p>';
      return;
    }
    var labels = { HOLD_RELEASED: "해제", CALLBACK_WAITING: "콜백", EXCEPTION_PENDING: "예외", NO_ANSWER_CLOSED: "부재중 소진", PURGED: "자동파기" };
    var order = ["HOLD_RELEASED", "CALLBACK_WAITING", "EXCEPTION_PENDING", "NO_ANSWER_CLOSED", "PURGED"];
    $("batchCats").innerHTML = order.filter(function (k) { return cats[k] !== undefined; }).map(function (k) {
      return '<div class="el-cat"><span>' + esc(labels[k] || k) + "</span><b>" + num(cats[k]) + "</b></div>";
    }).join("") + '<div class="el-cat"><span>파기(미동의)</span><b>' + num(b.purgedCount) + "</b></div>";
  }

  function loadBatches() {
    return api("/batches?size=6").then(function (d) {
      var rows = d.items || [];
      $("batchRows").innerHTML = rows.length ? rows.map(function (b) {
        return '<tr data-id="' + esc(b.id) + '"><td>' + esc(b.name || "–") + '<br><span class="el-sub">' + esc(b.periodDate || "") + "</span></td>" +
          "<td class=\"num\">" + num(b.rowCount) + '</td><td><span class="st ' + esc(b.status) + '">' + esc(b.status) + "</span></td>" +
          "<td>" + esc(b.finalizedAt ? fmtTime(b.finalizedAt) : "–") + "</td><td class=\"num\">" + num(b.exceptionCount) + "</td><td class=\"num\">" + esc(fmtTime(b.createdAt)) + "</td></tr>";
      }).join("") : '<tr><td colspan="6" class="el-empty">아직 배치가 없습니다 — 위에서 1,200건 샘플을 인입해 보십시오.</td></tr>';
      return rows;
    }).catch(function () {});
  }

  function finalizeBatch() {
    if (!state.batchId) return;
    $("btnFinalize").disabled = true;
    setMsg($("batchMsg"), "최종처리 중… (5분류·파기·PPR 상신)", "");
    api("/batches/" + state.batchId + "/finalize", { method: "POST", body: {} })
      .then(function (b) {
        setMsg($("batchMsg"), "최종처리 완료 — " + esc(b.status) + " · 파기 " + num(b.purgedCount) + "건" + (b.externalId ? " · 전자결재 " + b.externalId : ""), "ok");
        renderBatchStats(b);
        $("btnAggregate").disabled = false;
        $("btnReturnCsv").disabled = false;
        return Promise.all([loadBatches(), loadPpr(), loadDashboard()]);
      })
      .catch(function (err) {
        setMsg($("batchMsg"), "최종처리 실패: " + err.message, "bad");
        $("btnFinalize").disabled = false;
      });
  }

  function aggregateBatch() {
    if (!state.batchId) return;
    $("btnAggregate").disabled = true;
    setMsg($("batchMsg"), "카드사 반환 보고서를 취합하는 중…", "");
    api("/batches/" + state.batchId + "/aggregate-report", { method: "POST", body: {} })
      .then(function (rep) {
        state.batchReportId = rep.id;
        var cats = rep.categories || [];
        $("batchReport").hidden = false;
        $("batchReport").innerHTML = "<b>" + esc(rep.title) + "</b><br>" + esc((rep.summary && rep.summary.headline) || "") +
          '<div class="el-batch-actions" style="margin-top:8px"><button class="btn btn-outline btn-sm" type="button" id="btnReportCsv">취합 보고서 CSV 내려받기</button></div>';
        var rb = $("btnReportCsv");
        if (rb) rb.addEventListener("click", function () { downloadFile("/reports/" + rep.id + "/file", "EDC_취합보고서.csv"); });
        setMsg($("batchMsg"), "취합 완료 — " + cats.map(function (c) { return c.label + " " + num(c.count); }).join(" · "), "ok");
        return loadBatches();
      })
      .catch(function (err) { setMsg($("batchMsg"), "취합 실패: " + err.message, "bad"); })
      .then(function () { $("btnAggregate").disabled = false; });
  }

  /* ───────── PPR ───────── */
  function loadConsultations() {
    return api("/consultations?status=OPEN&size=12").then(function (d) {
      var items = d.items || [];
      $("consCount").textContent = num(d.total != null ? d.total : items.length);
      $("consList").innerHTML = items.length ? items.map(function (c) {
        return '<article class="el-cons"><div class="el-cons-top"><b>' + esc(c.reasonLabel || c.reasonCode || "협의") + "</b>" +
          '<span class="from">' + esc(c.fromAgentName || "AI") + " → " + esc(c.toAgentName || "팀장") + " · " + esc(fmtTime(c.createdAt)) + "</span></div>" +
          '<p class="el-cons-sum">' + esc(c.summary || "—") + "</p>" +
          '<p class="el-cons-meta"><span>' + esc(c.fromPancCardId || "") + "</span><span>" + esc(c.customerRef || "") + " " + esc(c.contactMasked || "") +
          "</span><span>" + esc(c.status) + "</span></p>" +
          '<div class="el-cons-btns"><button class="btn btn-gold" type="button" data-cons="' + esc(c.id) + '" data-decision="APPROVE">승인</button>' +
          '<button class="btn btn-outline" type="button" data-cons="' + esc(c.id) + '" data-decision="RECHECK">재확인</button>' +
          '<button class="btn btn-outline" type="button" data-cons="' + esc(c.id) + '" data-decision="KR_OFFICE">전자결재 이관</button></div></article>';
      }).join("") : '<p class="el-empty">협의 대기 건이 없습니다 — AI 1라운드를 돌리면 판크 PPR 기준을 넘는 건만 이곳에 올라옵니다.</p>';
      return items;
    }).catch(function (err) {
      $("consList").innerHTML = '<p class="el-empty">협의함을 불러오지 못했습니다: ' + esc(err.message) + "</p>";
      return [];
    });
  }

  function loadPpr() {
    return api("/ppr-approvals?status=PENDING&size=8").then(function (d) {
      var items = d.items || [];
      $("pprCount").textContent = num(d.pending != null ? d.pending : items.length);
      $("pprRows").innerHTML = items.length ? items.map(function (p) {
        return "<tr><td>" + esc(p.type || "–") + "</td><td>" + esc(p.customerRef || "–") + "</td><td class=\"num\">" + num(p.amountKrw) +
          '원</td><td><span class="st PENDING">' + esc(p.status) + "</span></td></tr>";
      }).join("") : '<tr><td colspan="4" class="el-empty">승인 대기 없음</td></tr>';
      return items;
    }).catch(function () { return []; });
  }

  function renderPprMini(items) {
    if (!items || !items.length) return;
    if ($("pprRows").querySelector(".el-empty") && items.length) {
      $("pprRows").innerHTML = items.map(function (p) {
        return "<tr><td>" + esc(p.type || "–") + "</td><td>" + esc(p.customerRef || "–") + "</td><td class=\"num\">" + num(p.amountKrw) +
          '원</td><td><span class="st PENDING">' + esc(p.status) + "</span></td></tr>";
      }).join("");
    }
  }

  function decide(id, decision) {
    var note = ($("decisionNote").value || "").trim();
    if (decision !== "APPROVE" && !note) {
      setMsg($("tenantMsg"), "재확인·이관에는 사유를 입력해야 합니다(PPR 협의함 아래 사유 칸).", "bad");
      $("decisionNote").focus();
      return;
    }
    var body = { decision: decision };
    if (note) body.comment = note;
    api("/consultations/" + id + "/decision", { method: "POST", body: body })
      .then(function (res) {
        setMsg($("tenantMsg"), "협의 결정 완료 — " + decision + (res && res.status ? " · " + res.status : ""), "ok");
        $("decisionNote").value = "";
        return Promise.all([loadConsultations(), loadPpr(), loadAgents(), loadDashboard()]);
      })
      .catch(function (err) { setMsg($("tenantMsg"), "협의 결정 실패: " + err.message, "bad"); });
  }

  /* ───────── 스크립트 · 보안 ───────── */
  function loadMeta() {
    return api("/meta").then(function (m) {
      state.meta = m;
      var branches = m.scriptBranches || [];
      $("branchList").innerHTML = branches.length ? branches.map(function (b, i) {
        return "<details class=\"el-branch\"><summary><span class=\"no\">" + String(i + 1).padStart(2, "0") + "</span>" +
          '<span class="tt">' + esc(b.label) + "<small>" + esc(b.code) + "</small></span></summary>" +
          '<div class="bd"><p><span class="lbl">언제</span>' + esc(b.when || "–") + "</p>" +
          "<p><span class=\"lbl\">확인</span>" + esc(b.check || "–") + "</p>" +
          '<p><span class="lbl">출처</span><code>' + esc(b.source || "–") + "</code></p></div></details>";
      }).join("") : '<p class="el-empty">스크립트 분기를 불러오지 못했습니다.</p>';
      $("scriptSrc").textContent = "출처: " + (m.scriptGuide && m.scriptGuide.source ? m.scriptGuide.source : "KREP 고객센터 중복거래 스크립트(2026.12)") + " · " + branches.length + "분기";
      return m;
    }).catch(function (err) {
      $("branchList").innerHTML = '<p class="el-empty">스크립트를 불러오지 못했습니다: ' + esc(err.message) + "</p>";
    });
  }

  function loadSecurity() {
    return api("/security/status").then(function (s) {
      var controls = s.controls || [];
      $("secGrid").innerHTML = controls.map(function (c) {
        return '<article class="el-ctl"><div class="el-ctl-top"><b>' + esc(c.label) + '</b><span class="' + (c.state === "PASS" ? "pass" : "fail") + '">' + esc(c.state) + "</span></div>" +
          "<p>" + esc(c.evidence) + "</p></article>";
      }).join("") || '<p class="el-empty">통제 항목을 불러오지 못했습니다.</p>';
      var t = s.tenant || {};
      $("secTenant").textContent = (t.name || t.id || "–");
      $("secIso").textContent = (t.isolationMode || "–") + " · " + (t.dataRegion || "–");
      $("secRetention").textContent = num(t.retentionDays) + "일";
      $("secMask").textContent = (s.masking && s.masking.passed ? "통과" : "확인 필요") + " · " + ((s.masking && s.masking.checked) || 0) + "건 점검";
      $("secGenerated").textContent = "실서버 점검값 · " + fmtTime(s.generatedAt);
      return s;
    }).catch(function (err) {
      $("secGrid").innerHTML = '<p class="el-empty">보안 상태를 불러오지 못했습니다: ' + esc(err.message) + "</p>";
    });
  }

  /* ───────── 파일 내려받기 ───────── */
  function downloadFile(path, fallbackName) {
    var url = withTenant(API + path);
    return fetch(url, { headers: state.token ? { Authorization: "Bearer " + state.token } : {} })
      .then(function (r) {
        if (!r.ok) throw new Error("다운로드 실패 HTTP " + r.status);
        var name = fallbackName;
        var cd = r.headers.get("content-disposition") || "";
        var m = cd.match(/filename\*=UTF-8''([^;]+)/);
        if (m) { try { name = decodeURIComponent(m[1]); } catch (e) {} }
        return r.blob().then(function (blob) {
          var a = document.createElement("a");
          var obj = URL.createObjectURL(blob);
          a.href = obj;
          a.download = name;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(obj); }, 4000);
          setMsg($("batchMsg"), "내려받기: " + name, "ok");
        });
      })
      .catch(function (err) { setMsg($("batchMsg"), err.message, "bad"); });
  }

  /* ───────── 부트 ───────── */
  function refreshAll() {
    return Promise.all([
      loadMe(),
      loadTenants(),
      loadDashboard(),
      loadAnalytics(),
      loadAgents(),
      loadConsultations(),
      loadPpr(),
      loadRounds(),
      loadLatestReport(),
      loadBatches()
    ]);
  }

  function boot() {
    loadHealth().catch(function () {});
    signIn()
      .then(function () { return Promise.all([loadMeta(), loadSecurity()]); })
      .then(function () { return refreshAll(); })
      .catch(function (err) {
        setMsg($("tenantMsg"), "실서버 세션을 열지 못했습니다: " + err.message + " — 잠시 후 새로고침을 눌러 주십시오.", "bad");
        renderSession();
      });

    $("btnRunRound").addEventListener("click", function () { runRound($("runMode").value); });
    $("btnHeroRound").addEventListener("click", function () {
      var sec = $("agents");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () { runRound($("runMode").value); }, 320);
    });
    $("btnHeroBatch").addEventListener("click", function () {
      var sec = $("batch");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(function () { runImport({ name: "EDC 1,200건 데모 배치", rows: sampleRows(SAMPLE_ROWS) }, "1,200건 샘플"); }, 320);
    });
    $("btnSample1200").addEventListener("click", function () {
      runImport({ name: "EDC 1,200건 데모 배치", rows: sampleRows(SAMPLE_ROWS) }, "1,200건 샘플");
    });
    $("batchFile").addEventListener("change", function (ev) {
      var f = ev.target.files && ev.target.files[0];
      if (!f) return;
      $("batchFileName").textContent = f.name;
      if (f.size > 4.5 * 1024 * 1024) { setMsg($("batchMsg"), "파일이 너무 큽니다(최대 4.5MB). 1,200행 내외 CSV를 권장합니다.", "bad"); return; }
      var reader = new FileReader();
      reader.onload = function () {
        var text = String(reader.result || "");
        runImport({ name: f.name.replace(/\.[^.]+$/, ""), csv: text }, f.name);
      };
      reader.readAsText(f, "utf-8");
    });
    $("btnFinalize").addEventListener("click", finalizeBatch);
    $("btnAggregate").addEventListener("click", aggregateBatch);
    $("btnReturnCsv").addEventListener("click", function () {
      if (state.batchId) downloadFile("/batches/" + state.batchId + "/return-file?format=csv", "EDC_카드사반환.csv");
    });
    $("btnExportCsv").addEventListener("click", function () { downloadFile("/export.csv", "EDC_콜원장.csv"); });
    $("btnRoundCsv").addEventListener("click", function () {
      if (state.roundReportId) downloadFile("/reports/" + state.roundReportId + "/file", "EDC_라운드취합.csv");
    });
    $("tenantSelect").addEventListener("change", function (ev) { switchTenant(ev.target.value); });
    $("btnCreateTenant").addEventListener("click", createTenant);
    $("btnRefresh").addEventListener("click", function () {
      setMsg($("tenantMsg"), "", "");
      loadHealth().then(function () { return refreshAll(); }).catch(function (err) { setMsg($("tenantMsg"), err.message, "bad"); });
    });
    $("agentGrid").addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-act]");
      if (!b) return;
      var id = b.getAttribute("data-id");
      if (b.getAttribute("data-act") === "step") {
        b.disabled = true;
        api("/agents/" + id + "/step", { method: "POST", body: {} })
          .then(function (res) {
            setMsg($("tenantMsg"), "다음 단계 진행 — " + ((res && (res.stepLabel || res.phase)) || "완료"), "ok");
            return Promise.all([loadAgents(), loadDashboard(), loadConsultations()]);
          })
          .catch(function (err) { setMsg($("tenantMsg"), "단계 진행 실패: " + err.message, "bad"); })
          .then(function () { b.disabled = false; });
      } else {
        b.disabled = true;
        api("/agents/" + id + "/consult-leader", { method: "POST", body: { reasonCode: "DUPLICATE_DISPUTE" } })
          .then(function () { setMsg($("tenantMsg"), "팀장 협의함에 상신했습니다.", "ok"); return Promise.all([loadAgents(), loadConsultations(), loadPpr(), loadDashboard()]); })
          .catch(function (err) { setMsg($("tenantMsg"), "협의 상신 실패: " + err.message, "bad"); })
          .then(function () { b.disabled = false; });
      }
    });
    $("consList").addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-cons]");
      if (!b) return;
      b.disabled = true;
      decide(b.getAttribute("data-cons"), b.getAttribute("data-decision"));
    });
    $("roundResults").addEventListener("click", function (ev) {
      var b = ev.target.closest("#btnDemoRun");
      if (!b) return;
      b.disabled = true;
      b.textContent = "시연 시나리오 실행 중…";
      api("/demo/simulate", { method: "POST", body: {} })
        .then(function () {
          setMsg($("tenantMsg"), "시연 시나리오 4건을 돌렸습니다 — 판정·PPR 상신 결과를 새로고침했습니다.", "ok");
          return Promise.all([loadAgents(), loadConsultations(), loadPpr(), loadDashboard(), loadAnalytics()]);
        })
        .catch(function (err) { setMsg($("tenantMsg"), "시연 시나리오 실행 실패: " + err.message, "bad"); })
        .then(function () { b.disabled = false; b.textContent = "시연 시나리오 4건 실행"; });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
