/* /krsys/ — 케이알시스 1호 운영 콘솔 셸
   상단 탑바 · 5개 탭 · 실운영 콘솔 iframe(CS · 콜센터 · 영업 5축) 로딩/상태.
   CS 콘솔은 api.aidodo.kr demo-login 토큰을 #sso= 로 넘겨 로그인 화면 없이 바로 인박스가 열린다.
   (cloud.aidodo.kr/cs 의 사내 SSO 핸드오프 규격: location.hash #sso=<token>) */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var CS_BASE = "https://api.aidodo.kr/v1/cs-suite";
  var SALES_BASE = "https://api.aidodo.kr/v1/sales-suite";
  var EDC_BASE = "https://api.aidodo.kr/v1/edc";

  var CS_CONSOLE = "https://cloud.aidodo.kr/cs/?tenant=krsys";
  var SALES_CONSOLE = "https://cloud.aidodo.kr/sales/?tenant=krsys";
  var CC_CONSOLE = {
    edc: { src: "https://bpo.aidodo.kr/edc/?embed=1", open: "https://bpo.aidodo.kr/edc/", meta: "bpo.aidodo.kr/edc · 테넌트 krsys-edc" },
    cc: { src: "https://bpo.aidodo.kr/callcenter/?embed=1", open: "https://bpo.aidodo.kr/callcenter/", meta: "bpo.aidodo.kr/callcenter · 발신 가드 · DNC" }
  };
  var CS_DEMO_EMAIL = "agent1@krsys.example";
  var SSO_KEY = "krsys.cs.sso";
  var TABS = ["cs", "cc", "sales", "sim", "code"];

  /* ───────── 유틸 ───────── */
  function fetchJSON(url, opts, ms) {
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var init = opts || {};
    if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, ms || 9000); }
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) throw new Error((d && (d.message || (d.error && d.error.code))) || ("HTTP " + r.status));
        return d;
      });
    });
  }
  function unwrap(d) { return d && (d.data !== undefined ? d.data : d); }

  function pill(id, cls, text) {
    var el = $(id);
    if (!el) return;
    el.className = "ops-pill " + (cls || "");
    var em = el.querySelector("em");
    if (em && text) em.textContent = text;
  }
  function dot(id, cls) {
    var el = $(id);
    if (el) el.className = "ops-dot " + (cls || "");
  }

  /* ───────── CS 콘솔 SSO ───────── */
  function cachedSso() {
    try {
      var raw = sessionStorage.getItem(SSO_KEY);
      if (!raw) return "";
      var o = JSON.parse(raw);
      if (!o || !o.token || !o.exp) return "";
      if (Date.now() > o.exp - 60000) return "";
      return o.token;
    } catch (e) { return ""; }
  }
  function saveSso(token, expiresAt) {
    try {
      var exp = expiresAt ? new Date(expiresAt).getTime() : Date.now() + 3600 * 1000;
      if (!isFinite(exp)) exp = Date.now() + 3600 * 1000;
      sessionStorage.setItem(SSO_KEY, JSON.stringify({ token: token, exp: exp }));
    } catch (e) {}
  }
  function mintSso() {
    var cached = cachedSso();
    if (cached) return Promise.resolve(cached);
    return fetchJSON(CS_BASE + "/api/v1/cs/auth/demo-login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: CS_DEMO_EMAIL })
    }, 9000).then(function (d) {
      var x = unwrap(d) || {};
      if (!x.token) throw new Error("no token");
      saveSso(x.token, x.expiresAt);
      return x.token;
    });
  }
  function csUrl(token) {
    return CS_CONSOLE + (token ? "#sso=" + encodeURIComponent(token) : "");
  }

  /* ───────── 프레임 로더 ───────── */
  var loaded = { cs: false, cc: false, sales: false };
  var ccMode = "edc";
  var slowTimer = null;

  function loadFrame(key, force) {
    var map = { cs: ["frCs", "loadCs", "dotCs"], cc: ["frCc", "loadCc", "dotCc"], sales: ["frSales", "loadSales", "dotSales"] };
    var ids = map[key];
    if (!ids) return;
    var ifr = $(ids[0]), overlay = $(ids[1]);
    if (!ifr) return;
    if (loaded[key] && !force) return;

    if (overlay) overlay.hidden = false;

    var done = function () {
      loaded[key] = true;
      if (overlay) overlay.hidden = true;
      dot(ids[2], "ok");
    };

    if (ifr.getAttribute("data-bound") !== "1") {
      ifr.addEventListener("load", function () { done(); });
      ifr.setAttribute("data-bound", "1");
    }

    if (key === "cs") {
      mintSso().then(function (token) {
        ifr.setAttribute("data-src", csUrl(token));
        ifr.src = csUrl(token);
      }).catch(function () {
        ifr.src = csUrl("");
      });
    } else if (key === "cc") {
      ifr.setAttribute("data-src", CC_CONSOLE[ccMode].src);
      ifr.src = CC_CONSOLE[ccMode].src;
    } else {
      ifr.src = ifr.getAttribute("data-src") || SALES_CONSOLE;
    }

    if (slowTimer) clearTimeout(slowTimer);
    slowTimer = setTimeout(function () {
      if (!loaded[key] && overlay && !overlay.hidden) {
        overlay.innerHTML = "콘솔 응답이 늦습니다.<small>잠시 후 [새로고침]을 누르거나 [새 창 ↗]으로 여십시오.</small>";
      }
    }, 20000);
  }

  function refreshFrame(key) {
    var ids = { cs: "frCs", cc: "frCc", sales: "frSales" }[key];
    var ifr = $(ids);
    if (!ifr) return;
    loaded[key] = false;
    if (key === "cs") {
      try { sessionStorage.removeItem(SSO_KEY); } catch (e) {}
    }
    loadFrame(key, true);
  }

  /* ───────── 탭 ───────── */
  var tabs = [];
  function activate(key, push) {
    if (TABS.indexOf(key) < 0) key = "cs";
    tabs.forEach(function (btn) {
      var on = btn.getAttribute("data-panel") === key;
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(btn.getAttribute("aria-controls"));
      if (panel) panel.hidden = !on;
    });
    var panel = $("panel-" + key);
    if (panel && panel.classList.contains("is-frame")) loadFrame(key, false);
    if (key === "sim" || key === "code") window.scrollTo(0, 0);
    if (push !== false && history.replaceState) history.replaceState(null, "", "#" + key);
  }

  function bindTabs() {
    tabs = Array.prototype.slice.call(document.querySelectorAll(".ops-tab"));
    tabs.forEach(function (btn, i) {
      btn.addEventListener("click", function () { activate(btn.getAttribute("data-panel")); });
      btn.addEventListener("keydown", function (ev) {
        if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
        ev.preventDefault();
        var n = (i + (ev.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        tabs[n].focus();
        activate(tabs[n].getAttribute("data-panel"));
      });
    });
  }

  /* ───────── 콜센터 하위 전환 ───────── */
  function bindCcSwitch() {
    var btns = Array.prototype.slice.call(document.querySelectorAll(".ops-seg-b"));
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        ccMode = b.getAttribute("data-cc") === "cc" ? "cc" : "edc";
        btns.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        var meta = $("ccTarget");
        if (meta) meta.textContent = CC_CONSOLE[ccMode].meta;
        var lnk = $("lnkCc");
        if (lnk) lnk.href = CC_CONSOLE[ccMode].open;
        loaded.cc = false;
        loadFrame("cc", true);
      });
    });
  }

  function bindRefresh() {
    Array.prototype.slice.call(document.querySelectorAll("[data-refresh]")).forEach(function (b) {
      b.addEventListener("click", function () {
        var key = b.getAttribute("data-refresh");
        refreshFrame(key);
        if (key === "cs") loadCsCount();
      });
    });
  }

  /* ───────── 상태 · 카운트 ───────── */
  function loadCsCount() {
    var el = $("csCount");
    fetchJSON(CS_BASE + "/api/v1/cs/tickets?size=1&tenant=krsys").then(function (d) {
      var x = unwrap(d) || {};
      var total = Number(x.total);
      var st = x.byStatus || {};
      var wait = Number(st.needs_owner_approval || 0);
      if (el) el.textContent = (isFinite(total) ? "티켓 " + total : "티켓 –") + " · 승인 대기 " + (isFinite(wait) ? wait : 0);
    }).catch(function () { if (el) el.textContent = "티켓 확인 실패"; });
  }

  function loadStatus() {
    fetchJSON(CS_BASE + "/api/v1/cs/health", null, 8000).then(function (d) {
      var h = unwrap(d) || {};
      var db = h.db && h.db.status === "up";
      pill("pillCs", db ? "ok" : "warn", (h.version ? "v" + h.version : "연결") + (db ? " · DB" : ""));
    }).catch(function () { pill("pillCs", "bad", "연결 실패"); });

    fetchJSON(EDC_BASE + "/health?tenant=krsys-edc", null, 8000).then(function (d) {
      var h = unwrap(d) || {};
      var n = h.agents && h.agents.aiAutonomousRunning;
      pill("pillCc", "ok", h.version ? "v" + h.version : (n ? "AI " + n + "명" : "연결"));
    }).catch(function () { pill("pillCc", "bad", "연결 실패"); });

    fetchJSON(SALES_BASE + "/health", null, 8000).then(function (d) {
      var h = unwrap(d) || {};
      var db = h.db && h.db.status === "up";
      pill("pillSales", db ? "ok" : "warn", h.version ? "v" + h.version : "연결");
      var m = $("salesMode");
      if (m) m.textContent = (h.version ? "v" + h.version : "v6") + (db ? " · DB 정상" : " · DB 확인");
    }).catch(function () { pill("pillSales", "bad", "연결 실패"); });
  }

  /* ───────── 부팅 ───────── */
  function boot() {
    bindTabs();
    bindCcSwitch();
    bindRefresh();
    loadStatus();
    loadCsCount();

    var hash = (location.hash || "").replace(/^#\/?/, "").split("?")[0];
    activate(TABS.indexOf(hash) >= 0 ? hash : "cs", false);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
