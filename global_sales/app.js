/* bpo.aidodo.kr/global_sales/ — 3번 해외 영업 · 바이어 발굴 자체 운영실
   실서버: api.aidodo.kr/v1/public/stats (보내미 agents.send · 매장·DB 수치),
           api.aidodo.kr/v1/db/stats (KOTRA 바이어·수입 인콰이어리·전 세계 중소기업 facets)
   로컬: 선별 후보 명단 · 다국어 초안 · 발송 큐 · 회신 추적 (위탁사별 localStorage) */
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

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) {
    var n = Number(v);
    return isFinite(n) && v !== null && v !== "" ? n.toLocaleString("ko-KR") : "–";
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function hhmm(iso) {
    if (!iso) return "–";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "–";
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function fetchJSON(url, opts, ms) {
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var init = Object.assign({ credentials: "omit" }, opts || {});
    if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, ms || 12000); }
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok) { var err = new Error((d && (d.message || d.error)) || ("HTTP " + r.status)); err.status = r.status; throw err; }
        return d;
      });
    });
  }
  function withTenant(base) { return base + (base.indexOf("?") >= 0 ? "&" : "?") + "tenant=" + encodeURIComponent(tenant); }
  function copyText(text, btn) {
    var done = function () { if (btn) { var old = btn.textContent; btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = old; }, 1200); } };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); }); }
    else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.left = "-9999px";
    document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} document.body.removeChild(ta);
  }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ── 위탁사별 로컬 상태 ── */
  var SKEY = "bpo.global_sales.state." + tenant;
  var ST = { candidates: [], queue: [], replies: [], segment: { country: "", sector: "", q: "" } };
  try { var saved = JSON.parse(localStorage.getItem(SKEY) || "null"); if (saved && typeof saved === "object") ST = Object.assign(ST, saved); } catch (e) {}
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) {} }

  var DB = null; // /v1/db/stats
  var STATS = null; // /v1/public/stats

  /* ── 위탁사 UI ── */
  function renderTenant() {
    var sel = $("tenantSel");
    sel.innerHTML = Object.keys(TENANTS).map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === tenant ? " selected" : "") + ">" + esc(TENANTS[k].label) + "</option>";
    }).join("");
    $("tCrumb").textContent = T().label;
    $("tCrumb").title = T().sub;
    $("queueSub").textContent = T().label + " · 초안 → 승인 → 발송대기 → 발송완료";
  }
  function setTenant(k) {
    if (!TENANTS[k]) return;
    tenant = k;
    try { localStorage.setItem(TKEY, k); } catch (e) {}
    var u = new URL(location.href); u.searchParams.set("tenant", k); history.replaceState(null, "", u.toString());
    location.reload();
  }

  /* ── 실서버 수치 ── */
  function loadLive() {
    return Promise.all([
      fetchJSON(API + "/v1/db/stats", null, 12000).catch(function () { return null; }),
      fetchJSON(API + "/v1/public/stats", null, 12000).catch(function () { return null; })
    ]).then(function (res) {
      DB = res[0]; STATS = res[1];
      renderLive();
      renderSegmentOptions();
    });
  }
  function renderLive() {
    var db = DB || {};
    var src = db.sources || {};
    var buyers = (src.kotra_buyers && src.kotra_buyers.total) != null ? src.kotra_buyers.total : (db.totals && db.totals.records);
    var inq = src.kotra_inquiries && src.kotra_inquiries.total;
    var sme = src.global_sme && src.global_sme.total;
    var stores = STATS && STATS.stores ? STATS.stores.total : null;
    var minedToday = STATS && STATS.mining ? STATS.mining.today : null;

    $("kBuyers").textContent = num(buyers);
    $("kInq").textContent = num(inq);
    $("kSme").textContent = num(sme);
    $("kSmeSub").textContent = (src.global_sme && src.global_sme.countries ? src.global_sme.countries + "개국" : "전 세계 중소기업");
    $("kStores").textContent = num(stores);
    $("kStoresSub").textContent = minedToday != null ? "오늘 수집 " + num(minedToday) : "매장 DB";
    $("barBuyers").textContent = num(buyers);
    $("barInq").textContent = num(inq);
    $("buyersVer").textContent = buyers != null ? num(buyers) : "확인 불가";
    $("statStamp").textContent = db.generated_at ? "DB " + hhmm(db.generated_at) : "–";

    if (db.ok) { $("pill-api").className = "op-pill ok"; $("apiVer").textContent = "v" + (db.version || "1"); $("barDot").className = "dot ok"; }
    else { $("pill-api").className = "op-pill bad"; $("apiVer").textContent = "오류"; $("barDot").className = "dot bad"; }
    if (buyers != null) { $("pill-buyers").className = "op-pill ok"; } else { $("pill-buyers").className = "op-pill bad"; }

    /* 보내미 워커 */
    var send = STATS && STATS.agents && STATS.agents.send ? STATS.agents.send : null;
    if (send) {
      $("pill-send").className = "op-pill " + (send.active ? "ok" : "warn");
      $("sendVer").textContent = send.active ? ("가동 " + send.active) : (send.started ? "대기 " + (send.idle != null ? send.idle : "–") : "미가동");
      $("barSend").textContent = (send.started ? "가동" : "미가동") + " · " + (send.mode || "–") + " · 대기 " + (send.idle != null ? send.idle : "–");
      $("sendMode").textContent = send.mode === "approval_required" ? "승인 후 발송" : (send.mode === "auto" ? "자동 발송" : (send.mode || "–"));
      $("sendModeNote").textContent = send.mode === "approval_required" ? "승인 후 발송(approval_required)" : (send.mode || "–");
      $("swTotal").textContent = num(send.total);
      $("swActive").textContent = num(send.active);
      $("swIdle").textContent = "대기 " + num(send.idle);
      $("swNext").textContent = "다음 실행 " + hhmm(send.next_run_at);
      var total = Math.max(0, Math.min(20, Number(send.total) || 0));
      var active = Number(send.active) || 0;
      var dots = "";
      for (var i = 0; i < total; i++) dots += '<span class="wdot' + (i < active ? " on" : "") + '" title="보내미 워커 ' + (i + 1) + (i < active ? " 가동" : " 대기") + '"></span>';
      $("sendWorkers").innerHTML = '<b style="font-size:12px">보내미 워커 ' + total + '기</b>' + dots +
        '<span class="hint">' + (active ? active + "기 가동 중" : "모두 대기") + (send.next_run_at ? " · 다음 " + hhmm(send.next_run_at) : "") + "</span>";
    } else {
      $("pill-send").className = "op-pill bad"; $("sendVer").textContent = "확인 불가";
      $("barSend").textContent = "확인 불가";
      $("sendWorkers").innerHTML = '<span class="hint">보내미 워커 상태를 받지 못했습니다.</span>';
    }

    /* 국가·업종 bar */
    var f = db.facets || {};
    var kb = f.kotra_buyers || {};
    renderBars("countryBars", (kb.countries || []).slice(0, 8), kb.countries && kb.countries[0] ? kb.countries[0].count : 1);
    var labels = { industrial_etc: "산업·기타", cosmetics: "화장품·뷰티", semiconductor_electronics: "반도체·전자", food: "식품", medical_wellness: "의료·웰니스", supplements: "건강기능식품", unclassified: "미분류", "trade": "무역" };
    var sectors = (kb.sectors || []).map(function (s) { return { label: labels[s.value] || s.value, count: s.count, value: s.value }; });
    renderBars("sectorBars", sectors, sectors[0] ? sectors[0].count : 1);
  }
  function renderBars(elId, rows, max) {
    var el = $(elId);
    if (!rows || !rows.length) { el.innerHTML = '<div class="empty">표시할 집계가 없습니다.</div>'; return; }
    el.innerHTML = rows.map(function (r) {
      var pct = Math.max(2, Math.round((Number(r.count) || 0) / (Number(max) || 1) * 100));
      return '<div class="gs-bar"><span class="bl" title="' + esc(r.label || r.value) + '">' + esc(r.label || r.value) + '</span>' +
        '<span class="btrack"><i style="width:' + pct + '%"></i></span><span class="bn">' + num(r.count) + "</span></div>";
    }).join("");
  }

  var SECTOR_LABEL = { industrial_etc: "산업·기타", cosmetics: "화장품·뷰티", semiconductor_electronics: "반도체·전자", food: "식품", medical_wellness: "의료·웰니스", supplements: "건강기능식품", unclassified: "미분류" };
  function renderSegmentOptions() {
    var f = (DB && DB.facets && DB.facets.kotra_buyers) || {};
    var cs = f.countries || [];
    var ss = f.sectors || [];
    var cSel = $("fCountry"), sSel = $("fSector");
    var cVal = ST.segment.country || cSel.value;
    var sVal = ST.segment.sector || sSel.value;
    cSel.innerHTML = '<option value="">전체 국가</option>' + cs.map(function (c) {
      return '<option value="' + esc(c.value) + '">' + esc(c.label || c.value) + " · " + num(c.count) + "</option>";
    }).join("");
    sSel.innerHTML = '<option value="">전체 업종</option>' + ss.map(function (s) {
      return '<option value="' + esc(s.value) + '">' + esc(SECTOR_LABEL[s.value] || s.label || s.value) + " · " + num(s.count) + "</option>";
    }).join("");
    if (cVal) cSel.value = cVal;
    if (sVal) sSel.value = sVal;
    $("fQuery").value = ST.segment.q || "";
    renderSegment();
  }
  function currentSegment() {
    var f = (DB && DB.facets && DB.facets.kotra_buyers) || {};
    var country = $("fCountry").value || "";
    var sector = $("fSector").value || "";
    var total = Number((DB && DB.sources && DB.sources.kotra_buyers && DB.sources.kotra_buyers.total) || 0);
    var cRow = (f.countries || []).filter(function (x) { return x.value === country; })[0] || null;
    var sRow = (f.sectors || []).filter(function (x) { return x.value === sector; })[0] || null;
    var cCount = cRow ? Number(cRow.count) : null;
    var sCount = sRow ? Number(sRow.count) : null;
    var est = total;
    if (cCount != null && sCount != null) est = total ? Math.round(total * (cCount / total) * (sCount / total)) : 0;
    else if (cCount != null) est = cCount;
    else if (sCount != null) est = sCount;
    return { total: total, country: country, sector: sector, cCount: cCount, sCount: sCount, est: est, cLabel: cRow ? (cRow.label || cRow.value) : "전체 국가", sLabel: sRow ? (SECTOR_LABEL[sRow.value] || sRow.value) : "전체 업종" };
  }
  function renderSegment() {
    if (!DB) return;
    var s = currentSegment();
    var hasFilter = s.country || s.sector;
    $("segEst").textContent = num(s.est);
    $("segEstSub").textContent = hasFilter ? (s.cLabel + " × " + s.sLabel + (s.country && s.sector ? " · 독립 가정 추정" : "")) : "전체 해외 바이어";
    $("segCountry").textContent = s.cCount != null ? num(s.cCount) : "–";
    $("segCountrySub").textContent = s.cLabel;
    $("segSector").textContent = s.sCount != null ? num(s.sCount) : "–";
    $("segSectorSub").textContent = s.sLabel;
    $("segChip").textContent = hasFilter ? (s.cLabel + " · " + s.sLabel) : "전체";
    ST.segment = { country: s.country, sector: s.sector, q: $("fQuery").value || "" };
    save();
  }

  /* ── 후보 명단 ── */
  var checkedCand = {};
  function renderCandidates() {
    var q = ($("fQuery").value || "").trim().toLowerCase();
    var rows = ST.candidates.filter(function (c) {
      if (!q) return true;
      return [c.company, c.contact, c.email, c.country, c.sector, c.source].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    $("candCount").textContent = rows.length + "곳";
    var tb = $("candBody");
    if (!rows.length) {
      tb.innerHTML = '<tr><td colspan="8"><div class="empty">아직 선별 후보가 없습니다 — 세그먼트를 조회하고, 아래에서 후보를 추가하거나 <b>예시 채우기</b>로 화면을 확인하세요.</div></td></tr>';
    } else {
      tb.innerHTML = rows.map(function (c) {
        var ck = checkedCand[c.id] ? " checked" : "";
        return "<tr>" +
          '<td><input type="checkbox" data-cand="' + esc(c.id) + '"' + ck + ' aria-label="' + esc(c.company) + ' 선택"></td>' +
          "<td><b>" + esc(c.company) + "</b>" + (c.demo ? ' <span class="chip">예시</span>' : "") + "</td>" +
          "<td>" + esc(c.contact || "–") + "</td>" +
          "<td class='mono'>" + esc(c.email || "–") + "</td>" +
          '<td><span class="chip">' + esc(c.country || "–") + "</span></td>" +
          "<td>" + esc(SECTOR_LABEL[c.sector] || c.sector || "–") + "</td>" +
          '<td><span class="chip info">' + esc(c.source || "직접") + "</span></td>" +
          '<td class="ta-r"><button class="btn btn-mini" type="button" data-draftcand="' + esc(c.id) + '">초안</button> ' +
          '<button class="btn btn-mini btn-x" type="button" data-delcand="' + esc(c.id) + '">삭제</button></td></tr>';
      }).join("");
    }
    /* 대상 후보 select */
    var dsel = $("dTarget");
    var prev = dsel.value;
    dsel.innerHTML = ST.candidates.length ? ST.candidates.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.company) + " · " + esc(c.country || "–") + " · " + esc(c.contact || "담당자 미상") + "</option>";
    }).join("") : '<option value="">후보를 추가하세요</option>';
    if (prev && ST.candidates.some(function (c) { return c.id === prev; })) dsel.value = prev;
    renderQueue();
    renderReplies();
  }
  function addCandidate() {
    var company = $("addCompany").value.trim();
    if (!company) { $("addCompany").focus(); return; }
    ST.candidates.unshift({
      id: uid("cand"), company: company, contact: $("addContact").value.trim(), email: $("addEmail").value.trim(),
      country: ($("addCountry").value.trim() || "").toUpperCase(), sector: $("addSector").value.trim() || "", source: "직접", createdAt: new Date().toISOString()
    });
    $("addCompany").value = ""; $("addContact").value = ""; $("addEmail").value = ""; $("addCountry").value = ""; $("addSector").value = "";
    save(); renderCandidates();
  }
  function sampleCandidates() {
    var seg = currentSegment();
    var cName = seg.country ? (seg.country === "VN" ? "Hanoi" : seg.country === "JP" ? "Osaka" : seg.country === "CN" ? "Shenzhen" : seg.country === "US" ? "Dallas" : seg.country) : "Global";
    var sec = SECTOR_LABEL[seg.sector] || "수출 품목";
    var demo = [
      { company: cName + " Beauty Trading Co.", contact: "Ms. Lan", email: "buyer@hanoi-beauty.example", country: seg.country || "VN", sector: seg.sector || "cosmetics" },
      { company: cName + " Global Distributor", contact: "Mr. Tanaka", email: "import@globaldist.example", country: seg.country || "JP", sector: seg.sector || "cosmetics" },
      { company: cName + " Retail Group", contact: "Mr. Chen", email: "sourcing@retailgroup.example", country: seg.country || "CN", sector: seg.sector || "cosmetics" }
    ];
    var added = 0;
    demo.forEach(function (d) {
      if (ST.candidates.some(function (c) { return c.email === d.email; })) return;
      ST.candidates.unshift(Object.assign({ id: uid("cand"), source: "예시", demo: true, note: sec, createdAt: new Date().toISOString() }, d));
      added++;
    });
    save(); renderCandidates();
    if (!added) alert("예시 후보가 이미 있습니다.");
  }

  /* ── 다국어 초안 ── */
  var LANG_META = { en: { label: "English", flag: "🇺🇸" }, ja: { label: "日本語", flag: "🇯🇵" }, zh: { label: "中文", flag: "🇨🇳" }, vi: { label: "Tiếng Việt", flag: "🇻🇳" } };
  var lastDrafts = null;
  function draftBody(lang, o) {
    var contact = o.contact || "Sir/Madam";
    var company = o.company || "your company";
    var sender = o.sender || T().label + " 운영팀";
    var product = o.product || "[제품·서비스]";
    var value = o.value || "[핵심 가치]";
    if (lang === "en") {
      return {
        subject: "Partnership inquiry — " + product + " for " + company,
        body: "Hello " + contact + ",\n\nThis is " + sender + " at " + T().sub + ".\nWe would like to introduce our " + product + " to " + company + ".\n" + value + "\n\nWould you be open to a short 15-minute call this week to share our catalog and terms?\nIf this is not your area, could you point me to the right person?\n\nBest regards,\n" + sender
      };
    }
    if (lang === "ja") {
      return {
        subject: "【ご案内】" + product + " のご提案（" + company + " 様）",
        body: contact + " 様\n\n突然のご連絡失礼いたします。" + T().sub + " の " + sender + " と申します。\n" + company + " 様向けに " + product + " のご提案をさせていただきたく、ご連絡いたしました。\n" + value + "\n\n今週、15分ほどお時間をいただけますでしょうか。カタログと条件を共有いたします。\nご担当が異なる場合は、適切なご担当者様をご紹介いただけますと幸いです。\n\n何卒よろしくお願いいたします。\n" + sender
      };
    }
    if (lang === "zh") {
      return {
        subject: "合作咨询 — " + product + "（" + company + "）",
        body: contact + " 您好，\n\n我是 " + T().sub + " 的 " + sender + "。\n希望向 " + company + " 介绍我们的 " + product + "。\n" + value + "\n\n本周方便安排 15 分钟通话吗？我们可以发送产品目录和报价条件。\n如果此事不由您负责，烦请转交相关同事。\n\n顺祝商祺，\n" + sender
      };
    }
    return {
      subject: "Cơ hội hợp tác — " + product + " cho " + company,
      body: "Xin chào " + contact + ",\n\nTôi là " + sender + " từ " + T().sub + ".\nChúng tôi xin giới thiệu " + product + " đến " + company + ".\n" + value + "\n\nÔng/Bà có thể dành 15 phút trao đổi trong tuần này để xem catalog và điều kiện hợp tác không?\nNếu không đúng bộ phận, xin vui lòng chuyển đến người phụ trách.\n\nTrân trọng,\n" + sender
    };
  }
  function generateDrafts() {
    var targetId = $("dTarget").value;
    var cand = ST.candidates.filter(function (c) { return c.id === targetId; })[0] || null;
    var o = {
      company: cand ? cand.company : "[회사명]",
      contact: cand ? (cand.contact || "") : "",
      sender: ($("dSender").value || "").trim() || (T().label + " 운영팀"),
      product: ($("dProduct").value || "").trim() || "[제품·서비스]",
      value: ($("dValue").value || "").trim() || "[핵심 가치]"
    };
    if (!$("dProduct").value.trim()) $("dProduct").value = o.product;
    lastDrafts = { cand: cand, drafts: [] };
    var html = "";
    ["en", "ja", "zh", "vi"].forEach(function (lang) {
      var d = draftBody(lang, o);
      lastDrafts.drafts.push({ lang: lang, subject: d.subject, body: d.body });
      html += '<div class="gs-lang" data-lang="' + lang + '">' +
        '<div class="lh"><b>' + LANG_META[lang].flag + " " + LANG_META[lang].label + "</b>" +
        '<span class="r"><button class="btn btn-mini" type="button" data-copydraft="' + lang + '">복사</button>' +
        '<button class="btn btn-mini btn-primary" type="button" data-queuedraft="' + lang + '">큐에 추가</button></span></div>' +
        '<p class="sb">' + esc(d.subject) + "</p>" +
        '<pre class="bd">' + esc(d.body) + "</pre></div>";
    });
    $("draftOut").innerHTML = html;
    $("draftChip").textContent = (cand ? cand.company : "대상 미선택") + " · 4개 언어";
  }
  function addDraftToQueue(lang) {
    if (!lastDrafts) return;
    var d = lastDrafts.drafts.filter(function (x) { return x.lang === lang; })[0];
    if (!d) return;
    var cand = lastDrafts.cand;
    ST.queue.unshift({
      id: uid("q"), candId: cand ? cand.id : "", company: cand ? cand.company : "[회사명]", country: cand ? cand.country : "",
      email: cand ? cand.email : "", lang: lang, subject: d.subject, body: d.body, status: "draft",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    });
    save(); renderQueue();
    $("draftChip").textContent = LANG_META[lang].label + " 초안 → 큐 추가됨";
  }

  /* ── 발송 큐 ── */
  var Q_LABEL = { draft: ["초안", ""], approved: ["승인", "ok"], queued: ["발송대기", "warn"], sent: ["발송완료", "info"], rejected: ["제외", "bad"] };
  function renderQueue() {
    var counts = { draft: 0, approved: 0, queued: 0, sent: 0, rejected: 0 };
    ST.queue.forEach(function (q) { if (counts[q.status] != null) counts[q.status]++; });
    $("qDraft").textContent = counts.draft;
    $("qApproved").textContent = counts.approved;
    $("qQueued").textContent = counts.queued;
    $("qSent").textContent = counts.sent;
    var f = $("qFilter").value;
    var rows = ST.queue.filter(function (q) { return !f || q.status === f; });
    var tb = $("queueBody");
    if (!rows.length) {
      tb.innerHTML = '<tr><td colspan="7"><div class="empty">발송 큐가 비어 있습니다 — 위에서 초안을 만들고 <b>큐에 추가</b>하세요.</div></td></tr>';
    } else {
      tb.innerHTML = rows.map(function (q, i) {
        var st = Q_LABEL[q.status] || ["–", ""];
        var act = "";
        if (q.status === "draft") act = '<button class="btn btn-mini btn-ok" data-qact="approve" data-qid="' + esc(q.id) + '">승인</button> <button class="btn btn-mini btn-x" data-qact="reject" data-qid="' + esc(q.id) + '">제외</button>';
        else if (q.status === "approved") act = '<button class="btn btn-mini btn-primary" data-qact="queue" data-qid="' + esc(q.id) + '">발송대기</button> <button class="btn btn-mini btn-x" data-qact="reject" data-qid="' + esc(q.id) + '">제외</button>';
        else if (q.status === "queued") act = '<button class="btn btn-mini btn-ok" data-qact="sent" data-qid="' + esc(q.id) + '">발송완료</button> <button class="btn btn-mini" data-qact="approve" data-qid="' + esc(q.id) + '">되돌리기</button>';
        else if (q.status === "rejected") act = '<button class="btn btn-mini" data-qact="draft" data-qid="' + esc(q.id) + '">되돌리기</button> <button class="btn btn-mini btn-x" data-qact="del" data-qid="' + esc(q.id) + '">삭제</button>';
        else act = '<button class="btn btn-mini btn-x" data-qact="del" data-qid="' + esc(q.id) + '">삭제</button>';
        return "<tr>" +
          '<td class="mono">' + (i + 1) + "</td>" +
          "<td><b>" + esc(q.company) + "</b>" + (q.country ? ' <span class="chip">' + esc(q.country) + "</span>" : "") + "</td>" +
          '<td><span class="chip">' + esc((LANG_META[q.lang] || {}).label || q.lang) + "</span></td>" +
          '<td class="ell" title="' + esc(q.subject) + '">' + esc(q.subject) + "</td>" +
          '<td><span class="chip ' + st[1] + '">' + esc(st[0]) + " · " + esc((LANG_META[q.lang] || {}).label || q.lang) + "</span></td>" +
          '<td class="mono">' + hhmm(q.updatedAt || q.createdAt) + "</td>" +
          '<td class="ta-r"><button class="btn btn-mini" data-qcopy="' + esc(q.id) + '">복사</button> ' + act + "</td></tr>";
      }).join("");
    }
    renderReplies();
  }
  function qAction(act, id) {
    var q = ST.queue.filter(function (x) { return x.id === id; })[0];
    if (!q) return;
    if (act === "del") { ST.queue = ST.queue.filter(function (x) { return x.id !== id; }); }
    else if (act === "approve") q.status = "approved";
    else if (act === "queue") q.status = "queued";
    else if (act === "sent") q.status = "sent";
    else if (act === "reject") q.status = "rejected";
    else if (act === "draft") q.status = "draft";
    q.updatedAt = new Date().toISOString();
    save(); renderQueue();
  }

  /* ── 회신 추적 ── */
  function renderReplies() {
    var sent = ST.queue.filter(function (q) { return q.status === "sent"; }).length;
    var replies = ST.replies || [];
    var warm = replies.filter(function (r) { return r.kind === "관심" || r.kind === "질문"; }).length;
    var follow = replies.filter(function (r) { return r.next && r.next >= today(); }).length;
    $("rSent").textContent = sent;
    $("rReplies").textContent = replies.length;
    $("rWarm").textContent = warm;
    $("rFollow").textContent = follow;
    $("replyRateChip").textContent = "회신율 " + (sent ? Math.round(replies.length / sent * 100) + "%" : "–");
    var tb = $("replyBody");
    if (!replies.length) {
      tb.innerHTML = '<tr><td colspan="8"><div class="empty">회신 기록이 없습니다 — 회신이 오면 아래에서 회사·분류·다음 연락일을 남기세요.</div></td></tr>';
      return;
    }
    tb.innerHTML = replies.map(function (r) {
      var kc = r.kind === "관심" ? "ok" : r.kind === "질문" ? "info" : r.kind === "거절" ? "bad" : "";
      var overdue = r.next && r.next < today() ? " · 기한 경과" : "";
      return "<tr><td><b>" + esc(r.company) + "</b></td><td><span class=\"chip\">" + esc(r.country || "–") + "</span></td>" +
        '<td><span class="chip">' + esc(r.channel) + "</span></td>" +
        '<td><span class="chip ' + kc + '">' + esc(r.kind) + "</span></td>" +
        '<td class="mono">' + esc(r.date || "–") + "</td>" +
        '<td class="mono">' + esc(r.next || "–") + overdue + "</td>" +
        '<td class="ell" title="' + esc(r.memo || "") + '">' + esc(r.memo || "–") + "</td>" +
        '<td class="ta-r"><button class="btn btn-mini btn-x" data-delreply="' + esc(r.id) + '">삭제</button></td></tr>';
    }).join("");
  }
  function addReply() {
    var company = $("rpCompany").value.trim();
    if (!company) { $("rpCompany").focus(); return; }
    ST.replies.unshift({
      id: uid("rp"), company: company, country: ($("rpCountry").value.trim() || "").toUpperCase(),
      channel: $("rpChannel").value, kind: $("rpKind").value, date: $("rpDate").value || today(),
      next: $("rpNext").value || "", memo: $("rpMemo").value.trim()
    });
    $("rpCompany").value = ""; $("rpCountry").value = ""; $("rpMemo").value = ""; $("rpNext").value = "";
    save(); renderReplies();
  }

  /* ── 이벤트 ── */
  function bind() {
    $("tenantSel").addEventListener("change", function (e) { setTenant(e.target.value); });
    $("btnRefresh").addEventListener("click", function () { loadLive(); });
    $("btnSegment").addEventListener("click", function () { renderSegment(); });
    ["fCountry", "fSector"].forEach(function (id) { $(id).addEventListener("change", renderSegment); });
    $("fQuery").addEventListener("input", function () { renderSegment(); renderCandidates(); });

    $("btnAddCand").addEventListener("click", addCandidate);
    $("btnSampleCand").addEventListener("click", sampleCandidates);
    $("btnClearCand").addEventListener("click", function () {
      if (!ST.candidates.length) return;
      if (!confirm("선별 후보 명단을 모두 비울까요? (큐·회신은 유지)")) return;
      ST.candidates = []; checkedCand = {}; save(); renderCandidates();
    });
    $("candBody").addEventListener("change", function (e) {
      var id = e.target.getAttribute("data-cand");
      if (id) checkedCand[id] = e.target.checked;
    });
    $("candBody").addEventListener("click", function (e) {
      var del = e.target.getAttribute("data-delcand");
      if (del) { ST.candidates = ST.candidates.filter(function (c) { return c.id !== del; }); delete checkedCand[del]; save(); renderCandidates(); return; }
      var dc = e.target.getAttribute("data-draftcand");
      if (dc) { $("dTarget").value = dc; $("draftCard").scrollIntoView({ behavior: "smooth", block: "start" }); generateDrafts(); }
    });

    $("btnDraft").addEventListener("click", generateDrafts);
    $("btnDraftSample").addEventListener("click", function () {
      if (!$("dTarget").value && ST.candidates.length) $("dTarget").selectedIndex = 0;
      if (!$("dProduct").value) $("dProduct").value = "K-뷰티 OEM 공급";
      if (!$("dValue").value) $("dValue").value = "MOQ 3,000부터 · 샘플 7일 · ISO22716 인증 공장";
      generateDrafts();
    });
    $("draftOut").addEventListener("click", function (e) {
      var cp = e.target.getAttribute("data-copydraft");
      if (cp && lastDrafts) {
        var d = lastDrafts.drafts.filter(function (x) { return x.lang === cp; })[0];
        if (d) copyText(d.subject + "\n\n" + d.body, e.target);
        return;
      }
      var qa = e.target.getAttribute("data-queuedraft");
      if (qa) addDraftToQueue(qa);
    });

    $("qFilter").addEventListener("change", renderQueue);
    $("queueBody").addEventListener("click", function (e) {
      var act = e.target.getAttribute("data-qact");
      if (act) { qAction(act, e.target.getAttribute("data-qid")); return; }
      var cpid = e.target.getAttribute("data-qcopy");
      if (cpid) {
        var q = ST.queue.filter(function (x) { return x.id === cpid; })[0];
        if (q) copyText(q.subject + "\n\n" + q.body, e.target);
      }
    });

    $("btnAddReply").addEventListener("click", addReply);
    $("replyBody").addEventListener("click", function (e) {
      var id = e.target.getAttribute("data-delreply");
      if (id) { ST.replies = ST.replies.filter(function (r) { return r.id !== id; }); save(); renderReplies(); }
    });
  }

  /* ── 시작 ── */
  function init() {
    renderTenant();
    $("rpDate").value = today();
    renderSegmentOptions();
    bind();
    renderCandidates();
    loadLive();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
