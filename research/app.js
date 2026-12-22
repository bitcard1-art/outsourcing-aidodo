/* bpo.aidodo.kr/research/ — 6번 리서치 · DB 구축 · 정기 브리핑 자체 운영실
   실서버: api.aidodo.kr/v1/public/stats · /v1/db/stats (실시간 DB 수치·facets)
           /v1/kamf/stats · /v1/showcase/health · /v1/pro/health (회원 증가분 자동 합산용 공개 카운터)
   로컬: 타깃 DB 조건 필터/CSV · 타깃 명단 · 일일/주간 브리핑 리포트 (위탁사별 localStorage) */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var API = (new URLSearchParams(location.search).get("api") || "https://api.aidodo.kr").replace(/\/+$/, "");
  var TKEY = "bpo.ops.tenant";
  var TENANTS = {
    krsys: { label: "케이알시스", sub: "주식회사 케이알시스" },
    aidodo: { label: "AIDODO", sub: "AIDODO 자사 운영" },
    new: { label: "신규 위탁사", sub: "신규 위탁사 (로컬 워크벤치)" }
  };
  var tenant = (new URLSearchParams(location.search).get("tenant") || "").trim();
  if (!TENANTS[tenant]) { try { tenant = localStorage.getItem(TKEY) || ""; } catch (e) { tenant = ""; } }
  if (!TENANTS[tenant]) tenant = "krsys";
  var T = function () { return TENANTS[tenant] || TENANTS.krsys; };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v) { var n = Number(v); return isFinite(n) && v !== null && v !== "" ? n.toLocaleString("ko-KR") : "–"; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function nowHM() { var d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function fetchJSON(url, ms) {
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var init = { credentials: "omit" }; if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, ms || 12000); }
    return fetch(url, init).then(function (r) { return r.text().then(function (t) { var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) throw new Error("HTTP " + r.status); return d; }); });
  }
  function copyText(text, btn) {
    var done = function () { if (btn) { var o = btn.textContent; btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = o; }, 1200); } };
    var fb = function () { var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.left = "-9999px"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} document.body.removeChild(ta); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(function () { fb(); done(); }); else { fb(); done(); }
  }
  function download(name, text, mime) { var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" }); var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  function csvCell(v) { var s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

  /* ── 상태 ── */
  var SKEY = "bpo.research.state." + tenant;
  var ST = { conds: [], leads: [], briefs: [], mem: { baseline: null, history: [] }, filter: null, topics: null };
  try { var sv = JSON.parse(localStorage.getItem(SKEY) || "null"); if (sv && typeof sv === "object") ST = Object.assign(ST, sv); } catch (e) {}
  if (!Array.isArray(ST.conds)) ST.conds = [];
  if (!Array.isArray(ST.leads)) ST.leads = [];
  if (!Array.isArray(ST.briefs)) ST.briefs = [];
  if (!ST.mem || typeof ST.mem !== "object") ST.mem = { baseline: null, history: [] };
  if (!Array.isArray(ST.mem.history)) ST.mem.history = [];
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) {} }

  var DB = null, STATS = null, MEM = null;
  var SECTOR_LABEL = { industrial_etc: "산업·기타", cosmetics: "화장품·뷰티", semiconductor_electronics: "반도체·전자", food: "식품", medical_wellness: "의료·웰니스", supplements: "건강기능식품", unclassified: "미분류" };

  function renderTenant() {
    $("tenantSel").innerHTML = Object.keys(TENANTS).map(function (k) { return '<option value="' + esc(k) + '"' + (k === tenant ? " selected" : "") + ">" + esc(TENANTS[k].label) + "</option>"; }).join("");
    $("tCrumb").textContent = T().label;
    $("bTenant").value = T().label + " (" + T().sub + ")";
  }

  /* ── 실시간 로드 ── */
  function loadLive() {
    return Promise.all([
      fetchJSON(API + "/v1/db/stats", 12000).catch(function () { return null; }),
      fetchJSON(API + "/v1/public/stats", 12000).catch(function () { return null; }),
      fetchJSON(API + "/v1/kamf/stats", 10000).catch(function () { return null; }),
      fetchJSON(API + "/v1/showcase/health", 10000).catch(function () { return null; }),
      fetchJSON(API + "/v1/pro/health", 10000).catch(function () { return null; })
    ]).then(function (r) {
      DB = r[0]; STATS = r[1];
      var kamf = r[2], sh = r[3], pro = r[4];
      MEM = {
        kamf: kamf && kamf.consented_stores != null ? Number(kamf.consented_stores) : null,
        kamfAiToday: kamf && kamf.ai_responses_today != null ? Number(kamf.ai_responses_today) : null,
        showcase: sh && sh.storage && sh.storage.profile && sh.storage.profile.count != null ? Number(sh.storage.profile.count) : null,
        showcaseEntries: sh && sh.storage && sh.storage.entries && sh.storage.entries.count != null ? Number(sh.storage.entries.count) : null,
        pro: pro && pro.tables && pro.tables.experts && pro.tables.experts.count != null ? Number(pro.tables.experts.count) : null,
        proConsult: pro && pro.tables && pro.tables.consultations && pro.tables.consultations.count != null ? Number(pro.tables.consultations.count) : null,
        proMsg: pro && pro.tables && pro.tables.messages && pro.tables.messages.count != null ? Number(pro.tables.messages.count) : null,
        at: new Date().toISOString()
      };
      renderLiveStats();
      renderFilterOptions();
      updateMemberBaseline();
      renderMembers();
      renderLiveChips();
      renderBars();
    });
  }
  function renderLiveStats() {
    var db = DB || {}, src = db.sources || {}, st = STATS || {};
    var kr = src.kr_companies && src.kr_companies.total;
    var buyers = src.kotra_buyers && src.kotra_buyers.total;
    var sme = src.global_sme && src.global_sme.total;
    var dir = st.directory || {};
    $("kKr").textContent = num(kr); $("kKrSub").textContent = (src.kr_companies && src.kr_companies.regions ? src.kr_companies.regions + "개 시·도" : "국내 기업");
    $("kBuyers").textContent = num(buyers); $("kBuyersSub").textContent = "KOTRA · " + (src.kotra_buyers && src.kotra_buyers.countries ? src.kotra_buyers.countries + "개국" : "공개 바이어");
    $("kSme").textContent = num(sme); $("kSmeSub").textContent = (src.global_sme && src.global_sme.countries ? src.global_sme.countries + "개국" : "23개국");
    $("kDir").textContent = num(dir.total || (db.directory && db.directory.total)); $("kDirSub").textContent = "해외 " + num(dir.overseas_cities || (db.directory && db.directory.overseas_cities)) + "개 도시";
    $("kStores").textContent = num(st.stores && st.stores.total); $("kStoresSub").textContent = "KAMF · 이메일 " + num(st.stores && st.stores.email);
    $("kMined").textContent = num(st.mining && st.mining.total); $("kMinedSub").textContent = "오늘 " + num(st.mining && st.mining.today);
    $("kInq").textContent = num(src.kotra_inquiries && src.kotra_inquiries.total); $("kInqSub").textContent = "KOTRA · " + (src.kotra_inquiries && src.kotra_inquiries.countries ? src.kotra_inquiries.countries + "개국" : "공개");
    var workers = (st.collect && st.collect.workers) || [];
    var activeW = workers.filter(function (w) { return w.status && w.status !== "idle"; }).length;
    $("kWorkers").textContent = workers.length ? workers.length + "기" : "–"; $("kWorkersSub").textContent = workers.length ? (activeW ? activeW + "기 가동" : "모두 대기") : "자동 수집";
    $("barKr").textContent = num(kr); $("barBuyers").textContent = num(buyers); $("barStores").textContent = num(st.stores && st.stores.total);
    $("statStamp").textContent = db.generated_at ? "DB " + db.generated_at.slice(5, 16).replace("T", " ") : (st.updated_at ? "통계 " + st.updated_at.slice(11, 16) + " UTC" : "–");
  }
  function renderLiveChips() {
    var dbOk = DB && DB.ok, stOk = STATS && STATS.ok;
    $("pill-api").className = "op-pill " + (dbOk ? "ok" : "bad");
    $("apiVer").textContent = dbOk ? "v" + (DB.version || "1") : "확인 불가";
    $("pill-stats").className = "op-pill mid " + (stOk ? "ok" : "bad");
    $("statsVer").textContent = stOk ? "v" + (STATS.api || "1") : "확인 불가";
    $("barDot").className = "dot " + (dbOk ? "ok" : "bad");
    var total = memberTotal();
    $("pill-members").className = "op-pill mid " + (total != null ? "ok" : "warn");
    $("memVer").textContent = total != null ? num(total) : "–";
  }
  function renderBars() {
    var kb = (DB && DB.facets && DB.facets.kotra_buyers) || {};
    var cs = (kb.countries || []).slice(0, 8);
    var maxC = cs[0] ? cs[0].count : 1;
    $("countryBars").innerHTML = cs.length ? cs.map(function (c) {
      var pct = Math.max(2, Math.round(Number(c.count) / maxC * 100));
      return '<div class="rs-bar"><span class="bl" title="' + esc(c.label || c.value) + '">' + esc(c.label || c.value) + '</span><span class="btrack"><i style="width:' + pct + '%"></i></span><span class="bn">' + num(c.count) + "</span></div>";
    }).join("") : '<div class="empty">집계를 불러오지 못했습니다.</div>';
    var ss = (kb.sectors || []);
    var maxS = ss[0] ? ss[0].count : 1;
    $("sectorBars").innerHTML = ss.length ? ss.map(function (s) {
      var pct = Math.max(2, Math.round(Number(s.count) / maxS * 100));
      return '<div class="rs-bar"><span class="bl">' + esc(SECTOR_LABEL[s.value] || s.label || s.value) + '</span><span class="btrack"><i style="width:' + pct + '%"></i></span><span class="bn">' + num(s.count) + "</span></div>";
    }).join("") : '<div class="empty">집계를 불러오지 못했습니다.</div>';
  }

  /* ── 회원 증가분 ── */
  function memberTotal(m) {
    m = m || MEM; if (!m) return null;
    var a = m.kamf, b = m.showcase, c = m.pro;
    if (a == null && b == null && c == null) return null;
    return (a || 0) + (b || 0) + (c || 0);
  }
  function updateMemberBaseline() {
    if (!MEM) return;
    var t = today();
    if (!ST.mem.baseline) {
      ST.mem.baseline = { date: t, kamf: MEM.kamf, showcase: MEM.showcase, pro: MEM.pro, proConsult: MEM.proConsult, proMsg: MEM.proMsg, total: memberTotal() };
    }
    var rec = { date: t, kamf: MEM.kamf, showcase: MEM.showcase, pro: MEM.pro, proConsult: MEM.proConsult, proMsg: MEM.proMsg, total: memberTotal() };
    var idx = ST.mem.history.findIndex(function (h) { return h.date === t; });
    if (idx >= 0) ST.mem.history[idx] = rec; else ST.mem.history.push(rec);
    if (ST.mem.history.length > 30) ST.mem.history = ST.mem.history.slice(-30);
    save();
  }
  function delta(cur, base) { if (cur == null || base == null) return "–"; var d = cur - base; return (d > 0 ? "+" : "") + num(d); }
  function renderMembers() {
    if (!MEM) { $("memBody").innerHTML = '<tr><td colspan="4"><div class="empty">공개 카운터를 불러오지 못했습니다.</div></td></tr>'; return; }
    var b = ST.mem.baseline || {};
    var rows = [
      ["KAMF 동의 매장", MEM.kamf, b.kamf],
      ["SHOWCASE 프로필", MEM.showcase, b.showcase],
      ["PRO 전문가", MEM.pro, b.pro],
      ["PRO 상담", MEM.proConsult, b.proConsult],
      ["PRO 메시지", MEM.proMsg, b.proMsg]
    ];
    $("memBody").innerHTML = rows.map(function (r) {
      var d = (r[1] != null && r[2] != null) ? r[1] - r[2] : null;
      var dc = d > 0 ? "ok" : "";
      return "<tr><td><b>" + esc(r[0]) + '</b></td><td class="ta-r mono">' + num(r[1]) + '</td><td class="ta-r mono">' + num(r[2]) + '</td><td class="ta-r mono"><span class="chip ' + dc + '">' + delta(r[1], r[2]) + "</span></td></tr>";
    }).join("");
    var total = memberTotal();
    $("memTotal").textContent = num(total);
    var dt = (total != null && b.total != null) ? total - b.total : null;
    $("memDelta").textContent = dt == null ? "–" : (dt > 0 ? "+" : "") + num(dt);
    $("memDeltaSub").textContent = "기준선 " + (b.date || "–") + " (" + num(b.total) + ")";
    $("memChip").textContent = "기준선 " + (b.date || "–");
    var hist = ST.mem.history.slice().reverse().slice(0, 7);
    $("memHist").innerHTML = hist.length ? hist.map(function (h) {
      return '<div class="row-item" style="cursor:default"><span class="t">' + esc((h.date || "").slice(5)) + '</span><span class="m"><b>통합 ' + num(h.total) + '</b><span>KAMF ' + num(h.kamf) + " · SHOWCASE " + num(h.showcase) + " · PRO " + num(h.pro) + "</span></span></div>";
    }).join("") : '<div class="empty">스냅샷이 없습니다.</div>';
  }

  /* ── 필터 ── */
  function renderFilterOptions() {
    var src = $("fSource").value;
    var f = (DB && DB.facets && DB.facets[src]) || {};
    var fl = ST.filter || {};
    var rc = $("fRegion"), sc = $("fSector");
    var srcMeta = (DB && DB.sources && DB.sources[src]) || {};
    $("fRegionLabel").textContent = (f.country_label || "지역") + " (" + (srcMeta.label || src) + ")";
    var regions = f.countries || [];
    var sectors = f.sectors || [];
    var prevR = fl.source === src ? (fl.region || "") : "";
    var prevS = fl.source === src ? (fl.sector || "") : "";
    rc.innerHTML = '<option value="">전체 ' + esc(f.country_label || "지역") + "</option>" + regions.map(function (c) {
      return '<option value="' + esc(c.value) + '">' + esc(c.label || c.value) + " · " + num(c.count) + "</option>";
    }).join("");
    sc.innerHTML = '<option value="">전체 업종</option>' + sectors.map(function (s) {
      return '<option value="' + esc(s.value) + '">' + esc(SECTOR_LABEL[s.value] || s.label || s.value) + " · " + num(s.count) + "</option>";
    }).join("");
    if (prevR) rc.value = prevR;
    if (prevS) sc.value = prevS;
    if (ST.filter && ST.filter.source === src) {
      $("fKeyword").value = ST.filter.keyword || "";
      $("fEmail").checked = !!ST.filter.email;
      $("fVerified").checked = !!ST.filter.verified;
    }
    var supportsEmail = f.email_supported !== false && (src === "global_sme" || src === "kr_companies");
    var note = $("fEmailNote");
    if (src === "global_sme") note.textContent = "전 세계 중소기업: 이메일 보유 8,637곳 비율로 추정";
    else if (src === "kr_companies") note.textContent = "국내 기업: 이메일 2,406곳 · 검증 1,751곳 비율로 추정";
    else note.textContent = (srcMeta.label || "이 소스") + "은 이메일 컬럼이 공개 집계에 없습니다";
    $("fEmail").disabled = !supportsEmail;
    $("fVerified").disabled = src !== "kr_companies";
    if (!supportsEmail) $("fEmail").checked = false;
    if (src !== "kr_companies") $("fVerified").checked = false;
    renderFilter();
  }
  function currentFilter() {
    var src = $("fSource").value;
    var f = (DB && DB.facets && DB.facets[src]) || {};
    var srcMeta = (DB && DB.sources && DB.sources[src]) || {};
    var total = Number(srcMeta.total || 0);
    var region = $("fRegion").value || "", sector = $("fSector").value || "";
    var rRow = (f.countries || []).filter(function (x) { return x.value === region; })[0] || null;
    var sRow = (f.sectors || []).filter(function (x) { return x.value === sector; })[0] || null;
    var rC = rRow ? Number(rRow.count) : null, sC = sRow ? Number(sRow.count) : null;
    var est = total;
    if (rC != null && sC != null) est = total ? Math.round(rC * sC / total) : 0;
    else if (rC != null) est = rC; else if (sC != null) est = sC;
    var emailOnly = $("fEmail").checked, verifiedOnly = $("fVerified").checked;
    if (emailOnly || verifiedOnly) {
      var e = Number(srcMeta.emails || 0), ev = Number(srcMeta.emails_verified || e);
      var denom = src === "global_sme" ? Number(srcMeta.total || 0) : Number(srcMeta.total || 0);
      var ratio = denom ? (verifiedOnly ? ev : e) / denom : 0;
      est = Math.round(est * ratio);
    }
    if (!rRow && !sRow && !emailOnly && !verifiedOnly) est = total;
    return {
      source: src, sourceLabel: srcMeta.label || src, region: region, sector: sector,
      regionLabel: rRow ? (rRow.label || rRow.value) : "전체", sectorLabel: sRow ? (SECTOR_LABEL[sRow.value] || sRow.label || sRow.value) : "전체",
      keyword: $("fKeyword").value.trim(), email: emailOnly, verified: verifiedOnly, est: est, total: total, rC: rC, sC: sC
    };
  }
  function exportUrlOf(f) {
    var p = ["source=" + encodeURIComponent(f.source)];
    if (f.region) p.push("country=" + encodeURIComponent(f.region));
    if (f.sector) p.push("sector=" + encodeURIComponent(f.sector));
    if (f.email) p.push("has_email=1");
    if (f.verified) p.push("email_verified=1");
    if (f.keyword) p.push("q=" + encodeURIComponent(f.keyword));
    return API + "/v1/db/export.csv?" + p.join("&");
  }
  function renderFilter() {
    if (!DB) return;
    var f = currentFilter();
    ST.filter = { source: f.source, region: f.region, sector: f.sector, keyword: f.keyword, email: f.email, verified: f.verified };
    save();
    $("fEst").textContent = num(f.est);
    $("fEstSub").textContent = f.sourceLabel + (f.email ? " · 이메일 보유" : "") + (f.verified ? " · 검증만" : "") + " · 추정";
    $("fRegionCount").textContent = f.rC != null ? num(f.rC) : "–"; $("fRegionSub").textContent = f.regionLabel;
    $("fSectorCount").textContent = f.sC != null ? num(f.sC) : "–"; $("fSectorSub").textContent = f.sectorLabel;
    $("filterChip").textContent = f.regionLabel + " · " + f.sectorLabel + (f.email ? " · 이메일" : "");
    $("exportUrl").textContent = exportUrlOf(f);
    $("btnCopyUrl").setAttribute("data-url", exportUrlOf(f));
  }
  function saveCondition() {
    if (!DB) return;
    var f = currentFilter();
    ST.conds.unshift(Object.assign({ id: uid("cond"), at: new Date().toISOString(), url: exportUrlOf(f) }, f));
    if (ST.conds.length > 40) ST.conds.length = 40;
    save(); renderConds();
  }
  function renderConds() {
    $("condCount").textContent = ST.conds.length;
    var tb = $("condBody");
    if (!ST.conds.length) { tb.innerHTML = '<tr><td colspan="7"><div class="empty">저장된 추출 조건이 없습니다 — 위 필터를 고르고 <b>추출 조건 저장</b>을 누르세요.</div></td></tr>'; return; }
    tb.innerHTML = ST.conds.map(function (c) {
      var opts = (c.email ? "이메일" : "") + (c.verified ? (c.email ? "·" : "") + "검증" : "") + (c.keyword ? (c.email || c.verified ? "·" : "") + "q:" + c.keyword : "");
      return "<tr><td class=\"mono\">" + esc((c.at || "").slice(5, 16).replace("T", " ")) + "</td><td>" + esc(c.sourceLabel || c.source) + "</td><td>" + esc(c.regionLabel || "전체") + "</td><td>" + esc(c.sectorLabel || "전체") + '</td><td class="ta-r mono"><b>' + num(c.est) + "</b></td><td>" + esc(opts || "–") + "</td>" +
        '<td class="ta-r"><button class="btn btn-mini" type="button" data-condurl="' + esc(c.id) + '">URL 복사</button> <button class="btn btn-mini btn-x" type="button" data-delcond="' + esc(c.id) + '">삭제</button></td></tr>';
    }).join("");
  }
  function condsCsv() {
    var lines = [["saved_at", "source", "source_label", "region", "region_label", "sector", "sector_label", "keyword", "has_email", "email_verified", "estimated", "export_url"].join(",")];
    ST.conds.forEach(function (c) {
      lines.push([c.at, c.source, c.sourceLabel, c.region, c.regionLabel, c.sector, c.sectorLabel, c.keyword, c.email ? 1 : 0, c.verified ? 1 : 0, c.est, c.url].map(csvCell).join(","));
    });
    if (ST.conds.length === 0) {
      var f = currentFilter();
      lines.push([new Date().toISOString(), f.source, f.sourceLabel, f.region, f.regionLabel, f.sector, f.sectorLabel, f.keyword, f.email ? 1 : 0, f.verified ? 1 : 0, f.est, exportUrlOf(f)].map(csvCell).join(","));
    }
    download("target-db-conditions-" + today() + ".csv", "\ufeff" + lines.join("\n"), "text/csv;charset=utf-8");
  }

  /* ── 타깃 명단 ── */
  function addLead() {
    var company = $("leadCompany").value.trim();
    if (!company) { $("leadCompany").focus(); return; }
    var email = $("leadEmail").value.trim(), src = $("leadSrc").value.trim();
    if (email && !src) { alert("공개 출처 URL을 함께 남겨주세요 (출처 없는 연락처 금지)."); $("leadSrc").focus(); return; }
    ST.leads.unshift({ id: uid("lead"), company: company, region: $("leadRegion").value.trim(), sector: $("leadSector").value.trim(), email: email, source: src, addedAt: new Date().toISOString() });
    $("leadCompany").value = ""; $("leadRegion").value = ""; $("leadSector").value = ""; $("leadEmail").value = ""; $("leadSrc").value = "";
    save(); renderLeads();
  }
  function renderLeads() {
    $("leadCount").textContent = ST.leads.length;
    var tb = $("leadBody");
    if (!ST.leads.length) { tb.innerHTML = '<tr><td colspan="6"><div class="empty">직접 확인한 공개 레코드를 남기세요 — 출처 URL이 있어야 저장됩니다.</div></td></tr>'; return; }
    tb.innerHTML = ST.leads.map(function (l) {
      var src = l.source ? '<a href="' + esc(l.source) + '" target="_blank" rel="noopener">출처 ↗</a>' : "–";
      return "<tr><td><b>" + esc(l.company) + "</b></td><td>" + esc(l.region || "–") + "</td><td>" + esc(l.sector || "–") + '</td><td class="mono">' + esc(l.email || "–") + "</td><td>" + src + '</td><td class="ta-r"><button class="btn btn-mini btn-x" type="button" data-dellead="' + esc(l.id) + '">삭제</button></td></tr>';
    }).join("");
  }
  function leadsCsv() {
    var lines = [["company", "region", "sector", "email", "source_url", "added_at"].join(",")];
    ST.leads.forEach(function (l) { lines.push([l.company, l.region, l.sector, l.email, l.source, l.addedAt].map(csvCell).join(",")); });
    download("target-leads-" + today() + ".csv", "\ufeff" + lines.join("\n"), "text/csv;charset=utf-8");
  }

  /* ── 브리핑 ── */
  function readTopics() {
    var t = {};
    document.querySelectorAll("#bTopics input[data-topic]").forEach(function (c) { t[c.getAttribute("data-topic")] = c.checked; });
    ST.topics = t; save(); return t;
  }
  function writeTopics() {
    if (!ST.topics) return;
    document.querySelectorAll("#bTopics input[data-topic]").forEach(function (c) { c.checked = ST.topics[c.getAttribute("data-topic")] !== false; });
  }
  function generateBrief() {
    var topics = readTopics();
    var period = $("bPeriod").value === "weekly" ? "주간" : "일일";
    var title = ($("bTitle").value || "").trim() || ("[" + T().label + "] " + today() + " " + period + " 리서치 브리핑");
    var db = DB || {}, src = db.sources || {}, st = STATS || {};
    var out = [];
    out.push("# " + title);
    out.push("");
    out.push("- 생성: " + today() + " " + nowHM() + " · 위탁사: " + T().label + " (" + T().sub + ")");
    out.push("- 출처: api.aidodo.kr/v1/public/stats · /v1/db/stats · /v1/kamf/stats · /v1/showcase/health · /v1/pro/health");
    out.push("- 주의: 공개 집계 기준 · 개별 레코드·회원 확정 수는 관리자 원장 기준");
    out.push("");
    if (topics.db) {
      out.push("## 1. DB 실시간 지표");
      out.push("- 국내 기업: " + num(src.kr_companies && src.kr_companies.total) + "개 (이메일 " + num(src.kr_companies && src.kr_companies.emails) + " · 검증 " + num(src.kr_companies && src.kr_companies.emails_verified) + ")");
      out.push("- KOTRA 해외 바이어: " + num(src.kotra_buyers && src.kotra_buyers.total) + "개사 (" + num(src.kotra_buyers && src.kotra_buyers.countries) + "개국)");
      out.push("- KOTRA 수입 인콰이어리: " + num(src.kotra_inquiries && src.kotra_inquiries.total) + "건");
      out.push("- 전 세계 중소기업: " + num(src.global_sme && src.global_sme.total) + "개사 (" + num(src.global_sme && src.global_sme.countries) + "개국 · 이메일 " + num(src.global_sme && src.global_sme.emails) + ")");
      out.push("- 매장 DB: " + num(st.stores && st.stores.total) + "곳 · 수집 누적 " + num(st.mining && st.mining.total) + " (오늘 " + num(st.mining && st.mining.today) + ")");
      out.push("- 전 세계 디렉토리: " + num(st.directory && st.directory.total) + "건 (국내 " + num(st.directory && st.directory.domestic) + " · 해외 " + num(st.directory && st.directory.overseas) + " · 해외 " + num(st.directory && st.directory.overseas_cities) + "개 도시)");
      out.push("");
    }
    if (topics.countries) {
      out.push("## 2. 바이어 상위 국가 (KOTRA)");
      ((db.facets && db.facets.kotra_buyers && db.facets.kotra_buyers.countries) || []).slice(0, 6).forEach(function (c, i) {
        out.push((i + 1) + ". " + (c.label || c.value) + " — " + num(c.count) + "개사");
      });
      out.push("");
    }
    if (topics.sectors) {
      out.push("## 3. 업종 분포 (KOTRA 해외 바이어)");
      ((db.facets && db.facets.kotra_buyers && db.facets.kotra_buyers.sectors) || []).forEach(function (s) {
        out.push("- " + (SECTOR_LABEL[s.value] || s.label || s.value) + ": " + num(s.count) + "개사");
      });
      out.push("");
    }
    if (topics.conds) {
      out.push("## 4. 저장된 추출 조건");
      if (!ST.conds.length) out.push("- 저장된 조건 없음");
      ST.conds.slice(0, 5).forEach(function (c) {
        out.push("- [" + (c.sourceLabel || c.source) + "] " + (c.regionLabel || "전체") + " · " + (c.sectorLabel || "전체") + (c.email ? " · 이메일 보유" : "") + " → 예상 " + num(c.est) + "건");
      });
      out.push("");
    }
    if (topics.members) {
      out.push("## 5. KAMF·SHOWCASE·PRO 회원 증가분 (공개 카운터)");
      if (MEM) {
        var b = ST.mem.baseline || {};
        out.push("- KAMF 동의 매장: " + num(MEM.kamf) + " (기준선 " + num(b.kamf) + ", 증가 " + delta(MEM.kamf, b.kamf) + ")");
        out.push("- SHOWCASE 프로필: " + num(MEM.showcase) + " (기준선 " + num(b.showcase) + ", 증가 " + delta(MEM.showcase, b.showcase) + ")");
        out.push("- PRO 전문가: " + num(MEM.pro) + " (기준선 " + num(b.pro) + ", 증가 " + delta(MEM.pro, b.pro) + ")");
        out.push("- PRO 상담 " + num(MEM.proConsult) + " · 메시지 " + num(MEM.proMsg));
        out.push("- 통합 회원 지표: " + num(memberTotal()) + " (기준선 " + num(b.total) + ", 증가 " + delta(memberTotal(), b.total) + ")");
        out.push("- 기준선 일자: " + (b.date || "–") + " · 증가분은 첫 조회 시점 대비 자동 계산");
      } else out.push("- 공개 카운터를 불러오지 못했습니다.");
      out.push("");
    }
    if (topics.leads) {
      out.push("## 6. 타깃 명단 현황");
      out.push("- 등록된 공개 레코드: " + ST.leads.length + "건");
      ST.leads.slice(0, 5).forEach(function (l) { out.push("  - " + l.company + " (" + (l.region || "지역 미상") + " · " + (l.sector || "업종 미상") + ") " + (l.email || "")); });
      out.push("");
    }
    if (topics.actions) {
      out.push("## 7. 다음 액션 아이템");
      out.push("- [ ] 저장된 추출 조건 중 예상 규모 상위 1건을 관리자 콘솔에서 실제 CSV로 내보내 검증");
      out.push("- [ ] 타깃 명단에 출처 URL이 없는 항목 보완");
      out.push("- [ ] 상위 국가 2곳의 바이어 세그먼트를 해외영업 운영실(3번) 후보 명단으로 전달");
      out.push("- [ ] 주간 브리핑은 이 리포트를 이력에 저장해 다음 주와 비교");
      out.push("");
    }
    out.push("---");
    out.push("이 리포트는 공개 집계에서 자동 생성된 초안입니다. 확인되지 않은 수치·내용은 추가하지 않았습니다.");
    $("briefOut").value = out.join("\n");
    $("briefChip").textContent = title + " · " + today();
  }
  function saveBrief() {
    var text = $("briefOut").value.trim();
    if (!text) { alert("먼저 리포트를 생성하세요."); return; }
    var title = (text.split("\n")[0] || "").replace(/^#\s*/, "") || ("브리핑 " + today());
    ST.briefs.unshift({ id: uid("brief"), title: title, period: $("bPeriod").value, at: new Date().toISOString(), text: text });
    if (ST.briefs.length > 20) ST.briefs.length = 20;
    save(); renderBriefs();
    $("briefChip").textContent = "이력 저장됨 · " + today();
  }
  function renderBriefs() {
    $("briefCount").textContent = ST.briefs.length;
    var box = $("briefList");
    if (!ST.briefs.length) { box.innerHTML = '<div class="empty">저장된 브리핑이 없습니다.</div>'; return; }
    box.innerHTML = ST.briefs.map(function (b) {
      return '<button class="row-item" type="button" data-loadbrief="' + esc(b.id) + '"><span class="t">' + esc((b.at || "").slice(5, 10)) + '</span><span class="m"><b>' + esc(b.title) + '</b><span>' + (b.period === "weekly" ? "주간" : "일일") + " · " + esc((b.at || "").slice(11, 16)) + "</span></span>" +
        '<span class="btn btn-mini btn-x" data-delbrief="' + esc(b.id) + '" role="button">삭제</span></button>';
    }).join("");
  }
  function briefHtml() {
    var text = $("briefOut").value || "";
    var html = text.split("\n").map(function (line) {
      if (/^# /.test(line)) return "<h1>" + esc(line.slice(2)) + "</h1>";
      if (/^## /.test(line)) return "<h2>" + esc(line.slice(3)) + "</h2>";
      if (/^- /.test(line)) return "<li>" + esc(line.slice(2)) + "</li>";
      return line ? "<p>" + esc(line) + "</p>" : "";
    }).join("\n").replace(/(<li>.*<\/li>\n?)+/g, function (m) { return "<ul>" + m + "</ul>"; });
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>리서치 브리핑</title><style>body{font-family:"Malgun Gothic",Arial,sans-serif;max-width:780px;margin:32px auto;padding:0 16px;color:#111827;font-size:13px;line-height:1.6}h1{font-size:20px}h2{font-size:15px;margin-top:20px;border-bottom:1px solid #CBD5E1;padding-bottom:4px}ul{padding-left:20px}</style></head><body>' + html + "</body></html>";
  }

  /* ── 이벤트 ── */
  function bind() {
    $("tenantSel").addEventListener("change", function (e) { try { localStorage.setItem(TKEY, e.target.value); } catch (er) {} var u = new URL(location.href); u.searchParams.set("tenant", e.target.value); location.href = u.toString(); });
    $("btnRefresh").addEventListener("click", loadLive);
    ["fSource", "fRegion", "fSector"].forEach(function (id) { $(id).addEventListener("change", function () { if (id === "fSource") renderFilterOptions(); else renderFilter(); }); });
    $("fKeyword").addEventListener("input", renderFilter);
    $("fEmail").addEventListener("change", renderFilter);
    $("fVerified").addEventListener("change", renderFilter);
    $("btnSaveCond").addEventListener("click", saveCondition);
    $("btnCondCsv").addEventListener("click", condsCsv);
    $("btnCopyUrl").addEventListener("click", function (e) { copyText(e.target.getAttribute("data-url") || $("exportUrl").textContent, e.target); });
    $("condBody").addEventListener("click", function (e) {
      var u = e.target.getAttribute("data-condurl");
      if (u) { var c = ST.conds.filter(function (x) { return x.id === u; })[0]; if (c) copyText(c.url || "", e.target); return; }
      var d = e.target.getAttribute("data-delcond");
      if (d) { ST.conds = ST.conds.filter(function (x) { return x.id !== d; }); save(); renderConds(); }
    });
    $("btnAddLead").addEventListener("click", addLead);
    $("btnLeadCsv").addEventListener("click", leadsCsv);
    $("leadBody").addEventListener("click", function (e) {
      var d = e.target.getAttribute("data-dellead"); if (!d) return;
      ST.leads = ST.leads.filter(function (x) { return x.id !== d; }); save(); renderLeads();
    });
    document.querySelectorAll("#bTopics input[data-topic]").forEach(function (c) { c.addEventListener("change", readTopics); });
    $("btnBrief").addEventListener("click", generateBrief);
    $("btnBriefCopy").addEventListener("click", function (e) { copyText($("briefOut").value, e.target); });
    $("btnBriefMd").addEventListener("click", function () { var t = $("briefOut").value; if (!t) return; download("briefing-" + today() + ".md", t, "text/markdown;charset=utf-8"); });
    $("btnBriefHtml").addEventListener("click", function () { if (!$("briefOut").value) return; download("briefing-" + today() + ".html", briefHtml(), "text/html;charset=utf-8"); });
    $("btnBriefSave").addEventListener("click", saveBrief);
    $("briefList").addEventListener("click", function (e) {
      var d = e.target.getAttribute("data-delbrief");
      if (d) { ST.briefs = ST.briefs.filter(function (x) { return x.id !== d; }); save(); renderBriefs(); if (e.stopPropagation) e.stopPropagation(); return; }
      var row = e.target.closest("[data-loadbrief]"); if (!row) return;
      var b = ST.briefs.filter(function (x) { return x.id === row.getAttribute("data-loadbrief"); })[0];
      if (b) { $("briefOut").value = b.text; $("briefChip").textContent = "불러옴 · " + b.title; }
    });
  }

  function init() {
    renderTenant();
    writeTopics();
    renderConds(); renderLeads(); renderBriefs();
    bind();
    loadLive();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
