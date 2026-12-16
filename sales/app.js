/* bpo.aidodo.kr/sales/ — 7번 AI 영업 대행 아웃소싱 자체 운영실
   실서버: api.aidodo.kr/v1/sales-suite (health · /api/v1/sales/... — dashboard/summary · axis/stats ·
           axis/bid-criteria · axis/bid-evaluate · costing/catalog · costing/calculate · contracts ·
           maintenance/due-cycle · leads)
   로컬: 요건 체크리스트 · 평가 이력 · 재계약 안내문 초안 (위탁사별 localStorage) */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var API = (new URLSearchParams(location.search).get("api") || "https://api.aidodo.kr").replace(/\/+$/, "");
  var ROOT = API + "/v1/sales-suite";
  var SALES = ROOT + "/api/v1/sales";
  var TKEY = "bpo.ops.tenant";
  var TENANTS = {
    krsys: { label: "케이알시스", sub: "주식회사 케이알시스", slug: "krsys" },
    aidodo: { label: "AIDODO", sub: "AIDODO 자사 운영", slug: "aidodo-ops" },
    new: { label: "신규 위탁사", sub: "신규 위탁사 (로컬 워크벤치)", slug: null }
  };
  var tenant = (new URLSearchParams(location.search).get("tenant") || "").trim();
  if (!TENANTS[tenant]) { try { tenant = localStorage.getItem(TKEY) || ""; } catch (e) { tenant = ""; } }
  if (!TENANTS[tenant]) tenant = "krsys";
  var T = function () { return TENANTS[tenant] || TENANTS.krsys; };
  function slug() { return T().slug; }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v) { var n = Number(v); return isFinite(n) && v !== null && v !== "" ? n.toLocaleString("ko-KR") : "–"; }
  function won(v) { var n = Number(v); return isFinite(n) && v !== null && v !== "" ? n.toLocaleString("ko-KR") + "원" : "–"; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function hhmm(iso) { if (!iso) return "–"; var d = new Date(iso); return isNaN(d.getTime()) ? "–" : pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function ymd(iso) { if (!iso) return "–"; var d = new Date(iso); return isNaN(d.getTime()) ? "–" : (d.getMonth() + 1) + "/" + d.getDate() + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function fetchJSON(url, opts, ms) {
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var init = Object.assign({ credentials: "omit" }, opts || {});
    if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, ms || 15000); }
    return fetch(url, init).then(function (r) {
      return r.text().then(function (t) {
        var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok || (d && d.success === false)) {
          var msg = (d && (d.message || (d.error && (d.error.message || d.error.code)))) || ("HTTP " + r.status);
          var err = new Error(typeof msg === "string" ? msg : "HTTP " + r.status); err.status = r.status; err.payload = d; throw err;
        }
        return d;
      });
    });
  }
  function unwrap(d) { return d && d.data !== undefined ? d.data : d; }
  function withSlug(path) { return SALES + path + (path.indexOf("?") >= 0 ? "&" : "?") + "tenant=" + encodeURIComponent(slug()); }
  function copyText(text, btn) {
    var done = function () { if (btn) { var o = btn.textContent; btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = o; }, 1200); } };
    var fb = function () { var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.left = "-9999px"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} document.body.removeChild(ta); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(function () { fb(); done(); }); else { fb(); done(); }
  }
  function download(name, text, mime) { var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" }); var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

  /* ── 상태 ── */
  var SKEY = "bpo.sales.state." + tenant;
  var ST = { bidScores: {}, bidHist: [], req: { vals: {} }, pick: {}, cMode: "build", mItems: null, mTmp: null };
  try { var sv = JSON.parse(localStorage.getItem(SKEY) || "null"); if (sv && typeof sv === "object") ST = Object.assign(ST, sv); } catch (e) {}
  if (!ST.bidScores) ST.bidScores = {}; if (!Array.isArray(ST.bidHist)) ST.bidHist = [];
  if (!ST.req) ST.req = { vals: {} }; if (!ST.req.vals) ST.req.vals = {};
  if (!ST.pick) ST.pick = {};
  if (!Array.isArray(ST.mItems) || !ST.mItems.length) ST.mItems = [{ group: "S/W", name: "", acquired: "" }];
  if (!ST.mTmp) ST.mTmp = {};
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) {} }

  var LIVE = { health: null, dash: null, axis: null, contracts: null, due: null, criteria: null, catalog: null, leads: null, opps: null };
  var DEFAULT_CRITERIA = [
    { key: "fit", label: "전략·고객가치 적합성", weight: 0.2, hint: "기존 거래처 확대 여부, 레퍼런스 가치" },
    { key: "margin", label: "원가·이익률 경쟁력", weight: 0.25, hint: "예상 계약이익률이 사내 최소 이익률 대비 여유" },
    { key: "resource", label: "리소스 가용성", weight: 0.25, hint: "역할별 필요 인일 대비 가용 인일 부족분" },
    { key: "risk", label: "기술·리스크", weight: 0.2, hint: "핵심 기술 보유, 협력사 의존도, 기존 납품 충돌" },
    { key: "target", label: "수주목표 기여도", weight: 0.1, hint: "분기 목표 대비 기여액 비중" }
  ];
  var DEFAULT_BANDS = [{ min: 4, decision: "추진" }, { min: 3, decision: "조건부 추진" }, { min: 2, decision: "보류" }, { min: 0, decision: "미추진" }];
  var DEFAULT_APPROVALS = [
    { id: "AL-01", max: 10000000, approver: "영업 담당자", note: "AI 가견적 그대로 발행 가능" },
    { id: "AL-02", max: 30000000, approver: "영업팀장", note: "할인 적용 시 사유 기재" },
    { id: "AL-03", max: 100000000, approver: "영업본부장(이사)", note: "원가율·이익률 확인" },
    { id: "AL-04", max: 300000000, approver: "대표이사", note: "재무 확인 병행" },
    { id: "AL-05", max: null, approver: "전사 심의", note: "대표이사·재무·법무·품질 교차검토" }
  ];

  function renderTenant() {
    $("tenantSel").innerHTML = Object.keys(TENANTS).map(function (k) { return '<option value="' + esc(k) + '"' + (k === tenant ? " selected" : "") + ">" + esc(TENANTS[k].label) + "</option>"; }).join("");
    $("tCrumb").textContent = T().label;
    $("tSlug").textContent = slug() || "없음 (로컬)";
    var cloud = "https://cloud.aidodo.kr/sales/?tenant=" + encodeURIComponent(slug() || "krsys");
    $("lnkCloudSales").href = cloud; $("lnkCloudDoc").href = cloud;
  }

  /* ── 실서버 로드 ── */
  function loadLive() {
    return fetchJSON(ROOT + "/health", null, 12000).then(function (h) {
      LIVE.health = h;
      $("pill-api").className = "op-pill ok"; $("apiVer").textContent = "v" + (h.version || "6"); $("barDot").className = "dot ok";
      $("suiteStamp").textContent = "sales v" + (h.version || "6") + " · " + hhmm(h.time);
      if (!slug()) throw new Error("no-tenant");
      return Promise.all([
        fetchJSON(withSlug("/dashboard/summary")).then(unwrap).catch(function () { return null; }),
        fetchJSON(withSlug("/axis/stats")).then(unwrap).catch(function () { return null; }),
        fetchJSON(withSlug("/contracts")).then(unwrap).catch(function () { return null; }),
        fetchJSON(withSlug("/maintenance/due-cycle")).then(unwrap).catch(function () { return null; }),
        fetchJSON(withSlug("/axis/bid-criteria")).then(unwrap).catch(function () { return null; }),
        fetchJSON(withSlug("/costing/catalog")).then(unwrap).catch(function () { return null; }),
        fetchJSON(withSlug("/leads")).then(unwrap).catch(function () { return null; }),
        fetchJSON(withSlug("/opportunities")).then(unwrap).catch(function () { return null; })
      ]);
    }).then(function (r) {
      if (!r) return; // no tenant slug (신규 위탁사) — 로컬 모드
      LIVE.dash = r[0]; LIVE.axis = r[1]; LIVE.contracts = r[2]; LIVE.due = r[3]; LIVE.criteria = r[4]; LIVE.catalog = r[5]; LIVE.leads = r[6]; LIVE.opps = r[7];
      renderDash(); renderAxis(); renderContracts(); renderBidCriteria(); renderCostUI(); renderLeads(); renderApprovals();
    }).catch(function (e) {
      if (e && e.message === "no-tenant") {
        $("pill-contracts").className = "op-pill mid warn"; $("contractsVer").textContent = "로컬";
        $("pill-appr").className = "op-pill mid"; $("apprVer").textContent = "–";
        renderBidCriteria(); renderCostUI(); renderApprovals(); renderLeads();
        $("pipeBars").innerHTML = '<div class="empty">신규 위탁사는 API 테넌트 발급 전 — 로컬 평가·견적 초안만 저장됩니다.</div>';
        return;
      }
      $("pill-api").className = "op-pill bad"; $("apiVer").textContent = "확인 불가"; $("barDot").className = "dot bad";
      renderBidCriteria(); renderCostUI(); renderApprovals();
    });
  }

  /* ── 대시보드/축 통계 ── */
  function renderDash() {
    var d = LIVE.dash || {}, a = LIVE.axis || {}, comp = a.computed || {};
    $("kContracts").textContent = num(comp.contracts); $("kContractsSub").textContent = "기관 " + num(comp.orgs) + " · 지역 " + num(comp.regions);
    $("barContracts").textContent = num(comp.contracts);
    $("barExpiring").textContent = num(comp.expiring1231);
    $("contractsVer").textContent = num(comp.contracts) + "건";
    $("pill-contracts").className = "op-pill mid ok";
    $("kExpiring").textContent = num(comp.expiring1231);
    var qs = d.quotes || [];
    var pending = qs.filter(function (q) { return q.status === "PENDING_APPROVAL"; })[0];
    $("kPending").textContent = pending ? num(pending.count) : "0";
    $("kPendingSub").textContent = pending ? won(pending.amountKrw) : "승인 대기 없음";
    var appr = d.approvals || {};
    var byTier = appr.byTier || [];
    $("apprVer").textContent = byTier.reduce(function (s, x) { return s + (Number(x.count) || 0); }, 0);
    $("pill-appr").className = "op-pill mid " + ($("apprVer").textContent === "0" ? "" : "warn");
    var leads = (LIVE.leads && (LIVE.leads.total != null ? LIVE.leads.total : (LIVE.leads.items || []).length)) || 0;
    $("kLeads").textContent = num(leads);
    var pipe = d.pipeline || [];
    var maxP = Math.max.apply(null, pipe.map(function (p) { return Number(p.count) || 0; }).concat([1]));
    $("pipeBars").innerHTML = pipe.length ? pipe.map(function (p) {
      var pct = Math.max(2, Math.round((Number(p.count) || 0) / maxP * 100));
      return '<div class="sl-bar"><span class="bl" title="' + esc(p.label) + '">' + esc(p.label) + '</span><span class="btrack"><i style="width:' + pct + '%"></i></span><span class="bn">' + num(p.count) + "건 · " + (Number(p.amountKrw) ? Math.round(p.amountKrw / 10000).toLocaleString("ko-KR") + "만" : "0") + "</span></div>";
    }).join("") : '<div class="empty">파이프라인 데이터가 없습니다.</div>';
  }
  function renderAxis() {
    var comp = (LIVE.axis && LIVE.axis.computed) || {};
    var ends = comp.endDistribution || {};
    var endRows = Object.keys(ends).map(function (k) { return { label: k, count: ends[k] }; }).sort(function (a, b) { return b.count - a.count; });
    var maxE = Math.max.apply(null, endRows.map(function (x) { return Number(x.count) || 0; }).concat([1]));
    $("endBars").innerHTML = endRows.length ? endRows.map(function (x) {
      var pct = Math.max(2, Math.round(x.count / maxE * 100));
      return '<div class="sl-bar"><span class="bl">' + esc(x.label) + '</span><span class="btrack"><i style="width:' + pct + '%"></i></span><span class="bn">' + num(x.count) + "건</span></div>";
    }).join("") : '<div class="empty">분포 데이터가 없습니다.</div>';
    var sys = comp.systemDistribution || {};
    var sysRows = Object.keys(sys).map(function (k) { return { label: k, count: sys[k] }; }).sort(function (a, b) { return b.count - a.count; });
    var maxS = Math.max.apply(null, sysRows.map(function (x) { return Number(x.count) || 0; }).concat([1]));
    $("sysBars").innerHTML = sysRows.length ? sysRows.map(function (x) {
      var pct = Math.max(2, Math.round(x.count / maxS * 100));
      return '<div class="sl-bar"><span class="bl">' + esc(x.label) + '</span><span class="btrack"><i style="width:' + pct + '%"></i></span><span class="bn">' + num(x.count) + "건</span></div>";
    }).join("") : '<div class="empty">분포 데이터가 없습니다.</div>';
  }
  function renderLeads() {
    var leads = (LIVE.leads && LIVE.leads.items) || [];
    var opps = (LIVE.opps && LIVE.opps.items) || [];
    var sel = $("leadSel");
    if (!leads.length) { sel.innerHTML = '<option value="">최근 리드 없음' + (slug() ? "" : " (로컬 모드)") + "</option>"; $("leadList").innerHTML = '<div class="empty">' + (slug() ? "리드를 불러오지 못했거나 없습니다." : "신규 위탁사 — API 테넌트 발급 전") + "</div>"; return; }
    sel.innerHTML = '<option value="">리드 선택 (' + leads.length + '건)</option>' + leads.slice(0, 15).map(function (l, i) {
      return '<option value="' + i + '">' + esc((l.companyName || "리드") + " · " + (l.source || "") + " · " + (l.createdAt || "").slice(5, 10)) + "</option>";
    }).join("");
    var oppByLead = {};
    opps.forEach(function (o) { if (o.leadId) oppByLead[o.leadId] = o; });
    $("leadList").innerHTML = leads.slice(0, 8).map(function (l) {
      var o = oppByLead[l.id];
      return '<button class="row-item" type="button" data-picklead="' + esc(l.id) + '"><span class="t">' + esc((l.createdAt || "").slice(5, 10)) + '</span>' +
        '<span class="m"><b>' + esc(l.companyName || "리드") + '</b><span>' + esc(l.source || "") + (l.status ? " · " + esc(l.status) : "") + (o ? " · 기회 " + esc(o.stageLabel || o.stage) : "") + (l.note ? " · " + esc(String(l.note).slice(0, 50)) : "") + "</span></span></button>";
    }).join("");
    LIVE._leadOpp = oppByLead;
  }

  /* ── 요건 대조 ── */
  var REQ_DEFS = [
    ["biz", "사업자 · 법인 자격"], ["ref", "유사 실적 · 레퍼런스"], ["cert", "인증 · 보안 요건"],
    ["people", "기술 인력 · 투입 가능성"], ["price", "가격 경쟁력 (예상가 대비)"], ["time", "일정 · 납기 여유"]
  ];
  function renderReq() {
    var v = ST.req.vals || {};
    $("reqList").innerHTML = REQ_DEFS.map(function (r) {
      var cur = v[r[0]] || "확인필요";
      return '<div class="sl-req"><span><b>' + esc(r[1]) + "</b></span>" +
        '<select class="in" data-req="' + r[0] + '"><option' + (cur === "충족" ? " selected" : "") + '>충족</option><option' + (cur === "확인필요" ? " selected" : "") + '>확인필요</option><option' + (cur === "부족" ? " selected" : "") + '>부족</option></select>' +
        '<span class="hint">' + (cur === "충족" ? "근거 확인됨" : cur === "부족" ? "보완 또는 제외" : "자료 요청 필요") + "</span></div>";
    }).join("");
    var r = ST.req;
    $("reqTitle").value = r.title || ""; $("reqOrg").value = r.org || ""; $("reqAmount").value = r.amount || ""; $("reqDue").value = r.due || ""; $("reqSource").value = r.source || "나라장터";
  }
  function readReq() {
    var vals = {};
    document.querySelectorAll("#reqList select[data-req]").forEach(function (s) { vals[s.getAttribute("data-req")] = s.value; });
    ST.req = { title: $("reqTitle").value.trim(), org: $("reqOrg").value.trim(), amount: $("reqAmount").value, due: $("reqDue").value, source: $("reqSource").value, vals: vals };
    save(); return ST.req;
  }
  function checkReq() {
    var r = readReq();
    if (!r.title) { $("reqTitle").focus(); alert("공고·리드명을 입력하세요."); return; }
    var ok = 0, need = 0, lack = 0, lacks = [], needs = [];
    REQ_DEFS.forEach(function (d) {
      var v = r.vals[d[0]] || "확인필요";
      if (v === "충족") ok++; else if (v === "부족") { lack++; lacks.push(d[1]); } else { need++; needs.push(d[1]); }
    });
    var pct = Math.round(ok / REQ_DEFS.length * 100);
    var verdict, cls;
    if (lack === 0 && need <= 1) { verdict = "진행 가능 — Bid/No-Bid 평가로"; cls = "ok"; }
    else if (lack <= 1) { verdict = "보완 후 검토 — 부족 요건 해소 계획 필요"; cls = "warn"; }
    else { verdict = "참여 보수 — 부족 요건 다수"; cls = "bad"; }
    $("reqResult").hidden = false;
    $("reqResult").innerHTML = "<h4>요건 대조 결과 <span class=\"chip " + cls + "\">" + esc(verdict.split(" — ")[0]) + '</span><span class="chip">충족 ' + ok + "/" + REQ_DEFS.length + " · 매칭률 " + pct + "%</span></h4>" +
      '<div class="summary"><dl><dt>공고·리드</dt><dd>' + esc(r.title) + "</dd><dt>발주처</dt><dd>" + esc(r.org || "–") + "</dd>" +
      "<dt>예상 금액</dt><dd>" + (r.amount ? won(r.amount) : "–") + "</dd><dt>마감일</dt><dd>" + esc(r.due || "–") + "</dd>" +
      '<dt class="wide">판정</dt><dd class="wide"><b>' + esc(verdict) + "</b></dd>" +
      (lacks.length ? '<dt class="wide">부족 항목</dt><dd class="wide">' + esc(lacks.join(", ")) + "</dd>" : "") +
      (needs.length ? '<dt class="wide">확인 필요</dt><dd class="wide">' + esc(needs.join(", ")) + "</dd>" : "") +
      "</dl></div>" +
      '<p class="note ' + (cls === "ok" ? "ok" : cls === "warn" ? "warn" : "bad") + '" style="margin-top:8px">입찰 참여 결정·최종 단가는 사람이 확정합니다. 이 결과는 판단 보조 자료입니다.</p>';
    $("reqChip").textContent = verdict.split(" — ")[0] + " · " + pct + "%";
    updateBidCalc();
  }

  /* ── Bid/No-Bid ── */
  function criteria() { return (LIVE.criteria && LIVE.criteria.criteria) || DEFAULT_CRITERIA; }
  function bands() { return (LIVE.criteria && LIVE.criteria.bands) || DEFAULT_BANDS; }
  function approvalLines() { return (LIVE.criteria && LIVE.criteria.approvalLines) || (LIVE.catalog && LIVE.catalog.approvalLines) || DEFAULT_APPROVALS; }
  function renderBidCriteria() {
    var cs = criteria();
    $("bidSub").textContent = (LIVE.criteria ? "api.aidodo.kr/v1/sales-suite · axis/bid-criteria" : "기본 기준 (오프라인)") + " · 5기준 100점";
    $("bidBody").innerHTML = cs.map(function (c) {
      var cur = Number(ST.bidScores[c.key] || 3);
      var opts = [1, 2, 3, 4, 5].map(function (n) { return '<option value="' + n + '"' + (n === cur ? " selected" : "") + ">" + n + "점</option>"; }).join("");
      return '<tr><td><b>' + esc(c.label) + '</b><div class="hint">' + esc(c.hint || "") + "</div></td>" +
        '<td class="mono">' + Math.round(c.weight * 100) + '%</td>' +
        '<td><select class="in mini-sel" data-bidkey="' + esc(c.key) + '" style="height:28px;font-size:11.5px;padding:0 6px;width:auto" aria-label="' + esc(c.label) + '">' + opts + "</select></td>" +
        '<td class="mono" data-bidpoint="' + esc(c.key) + '">–</td></tr>';
    }).join("");
    updateBidCalc();
  }
  function updateBidCalc() {
    var cs = criteria(); if (!cs.length) return;
    var weighted = 0; var breakdown = [];
    cs.forEach(function (c) {
      var sc = Number(ST.bidScores[c.key] || 3);
      var pts = sc * c.weight; weighted += pts;
      breakdown.push({ key: c.key, label: c.label, score: sc, weight: c.weight, points: pts });
      var el = document.querySelector('[data-bidpoint="' + c.key + '"]'); if (el) el.textContent = pts.toFixed(2) + " / " + (c.weight * 5).toFixed(2);
    });
    var score100 = Math.round(weighted / 5 * 100);
    var band = bands().filter(function (b) { return weighted >= b.min; })[0] || { decision: "–" };
    $("bidWeighted").textContent = weighted.toFixed(2);
    $("bidScore").textContent = score100;
    $("bidBandSub").textContent = "밴드 · " + band.decision;
    $("bidChip").textContent = band.decision + " · " + score100 + "점";
    $("bidChip").className = "chip " + (band.decision === "추진" ? "ok" : band.decision === "조건부 추진" ? "info" : band.decision === "보류" ? "warn" : "bad");
    var amt = Number($("reqAmount").value) || 0;
    var al = amt ? approvalLines().filter(function (a) { return a.max == null || amt <= a.max; })[0] : null;
    $("bidApprover").textContent = al ? al.approver : "–";
    $("bidApproverSub").textContent = al ? (al.id + " · " + al.note) : (amt ? "해당 승인선 없음" : "예상 금액 입력 시 표시");
    return { weighted: weighted, score100: score100, band: band, breakdown: breakdown };
  }
  function saveBidServer() {
    var calc = updateBidCalc();
    var body = { scores: {}, amountKrw: Number($("reqAmount").value) || null, title: $("reqTitle").value.trim() || null };
    criteria().forEach(function (c) { body.scores[c.key] = Number(ST.bidScores[c.key] || 3); });
    if (!slug()) { showBidLocal(calc, "신규 위탁사 — 로컬 계산만 저장"); return; }
    $("btnBidSave").disabled = true;
    fetchJSON(withSlug("/axis/bid-evaluate"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, 15000)
      .then(function (d) {
        var res = unwrap(d);
        showBidServer(res);
        ST.bidHist.unshift({ id: uid("bid"), at: new Date().toISOString(), title: body.title || "(제목 없음)", org: $("reqOrg").value.trim(), amountKrw: body.amountKrw, score100: res.score100, weightedScore: res.weightedScore, decision: (res.band && res.band.decision) || "–", approver: (res.approver && res.approver.approver) || "–", recommendation: res.recommendation || "" });
        if (ST.bidHist.length > 20) ST.bidHist.length = 20;
        save(); renderBidHist();
      })
      .catch(function (e) {
        showBidLocal(calc, "서버 평가 실패(" + (e.message || "오류") + ") — 로컬 계산으로 표시");
      })
      .then(function () { $("btnBidSave").disabled = false; });
  }
  function showBidServer(res) {
    var box = $("bidResult"); box.hidden = false;
    var tone = res.band && res.band.tone;
    var cls = tone === "go" ? "ok" : tone === "cond" ? "info" : tone === "hold" ? "warn" : "bad";
    box.innerHTML = "<h4>서버 평가 결과 <span class=\"chip " + cls + "\">" + esc((res.band && res.band.decision) || "–") + '</span><span class="chip">' + num(res.score100) + "점 · 가중 " + Number(res.weightedScore || 0).toFixed(2) + '</span></h4>' +
      '<div class="summary"><dl><dt>권고</dt><dd>' + esc(res.recommendation || "–") + "</dd><dt>승인선</dt><dd>" + esc((res.approver && res.approver.approver) || "–") + " (" + esc((res.approver && res.approver.id) || "–") + ")</dd>" +
      (res.rationale && res.rationale.length ? '<dt class="wide">근거</dt><dd class="wide">' + esc(res.rationale.join(" / ")) + "</dd>" : "") +
      "</dl></div>";
    $("bidChip").textContent = (res.band && res.band.decision || "–") + " · " + res.score100 + "점";
    $("bidChip").className = "chip " + cls;
    $("bidScore").textContent = res.score100; $("bidWeighted").textContent = Number(res.weightedScore || 0).toFixed(2);
  }
  function showBidLocal(calc, note) {
    var box = $("bidResult"); box.hidden = false;
    box.innerHTML = "<h4>로컬 계산 <span class=\"chip\">" + esc(calc.band.decision) + '</span><span class="chip">' + calc.score100 + "점</span></h4>" +
      '<p class="note" style="margin-top:0">' + esc(note) + "</p>";
  }
  function renderBidHist() {
    $("bidHistCount").textContent = ST.bidHist.length;
    var tb = $("bidHistBody");
    if (!ST.bidHist.length) { tb.innerHTML = '<tr><td colspan="6"><div class="empty">저장된 평가가 없습니다 — 점수를 고르고 <b>서버에서 평가 저장</b>을 누르면 이력이 남습니다.</div></td></tr>'; return; }
    tb.innerHTML = ST.bidHist.map(function (h) {
      var dc = /추진/.test(h.decision) && !/조건부/.test(h.decision) ? "ok" : /조건부/.test(h.decision) ? "info" : /보류/.test(h.decision) ? "warn" : "bad";
      return '<tr><td class="mono">' + esc(ymd(h.at)) + "</td><td><b>" + esc(h.title) + '</b>' + (h.org ? " · " + esc(h.org) : "") + '</td><td class="ta-r mono"><b>' + num(h.score100) + '</b></td><td><span class="chip ' + dc + '">' + esc(h.decision) + '</span></td><td>' + esc(h.approver || "–") + '</td><td class="ta-r"><button class="btn btn-mini btn-x" type="button" data-delbid="' + esc(h.id) + '">삭제</button></td></tr>';
    }).join("");
  }

  /* ── 원가표 견적 ── */
  var BUILD_GROUPS = ["sejak", "func", "db", "addon", "hw"];
  var MAX_PICK = { sejak: 2, func: 3, db: 2, addon: 2, hw: 10 };
  var lastCost = null;
  function renderCostUI() {
    var cat = LIVE.catalog;
    if (!cat || !cat.costTable) return; // 로컬 모드면 기본 UI 유지
    var sysSel = $("cSystem");
    var sysItems = cat.costTable.systems || [];
    sysSel.innerHTML = sysItems.map(function (s) { return '<option value="' + esc(s.name) + '">' + esc(s.name) + "</option>"; }).join("");
    var groups = cat.groups || [];
    $("pickBox").innerHTML = BUILD_GROUPS.map(function (key) {
      var g = groups.filter(function (x) { return x.key === key; })[0] || { label: key };
      var items = (cat.costTable[key] || []).filter(function (it) { return Number(it.price) > 0; });
      return '<label class="fld"><span>' + esc(g.label || key) + " (최대 " + MAX_PICK[key] + ')</span><select class="in" data-addgroup="' + key + '"><option value="">＋ 항목 선택</option>' +
        items.map(function (it) { return '<option value="' + esc(it.name) + '">' + esc(it.name) + " · " + Math.round(it.price / 10000).toLocaleString("ko-KR") + "만</option>"; }).join("") + "</select></label>";
    }).join("");
    renderPickChips();
    if (!$("mMonths").value) $("mMonths").value = 12;
    $("mHwRate").value = cat.maintenance && cat.maintenance.defaultHwRatePct != null ? cat.maintenance.defaultHwRatePct : 9;
    var tmpItems = (cat.maintenance && cat.maintenance.tmpItems) || [];
    var defTmp = (cat.maintenance && cat.maintenance.defaultTmp) || {};
    $("tmpBox").innerHTML = tmpItems.map(function (t) {
      var cur = ST.mTmp[t.key] != null ? ST.mTmp[t.key] : (defTmp[t.key] != null ? defTmp[t.key] : 0);
      return '<label class="fld"><span>' + esc(t.label) + '</span><select class="in" data-tmpkey="' + esc(t.key) + '">' + (t.options || []).map(function (o, i) { return '<option value="' + i + '"' + (i === Number(cur) ? " selected" : "") + ">" + esc(o.label) + " (+" + o.score + ")</option>"; }).join("") + "</select></label>";
    }).join("");
    renderMItems();
  }
  function renderPickChips() {
    var cat = LIVE.catalog; if (!cat || !cat.costTable) { $("pickChips").innerHTML = ""; return; }
    var html = "";
    BUILD_GROUPS.forEach(function (key) {
      (ST.pick[key] || []).forEach(function (name) {
        var it = (cat.costTable[key] || []).filter(function (x) { return x.name === name; })[0];
        html += '<span class="chip info" title="' + esc(key) + '">' + esc(name) + (it ? " · " + Math.round(it.price / 10000).toLocaleString("ko-KR") + "만" : "") + ' <button type="button" data-delpick="' + esc(key) + '" data-pickname="' + esc(name) + '" aria-label="' + esc(name) + ' 제거">✕</button></span>';
      });
    });
    $("pickChips").innerHTML = html || '<span class="hint">선택된 항목이 없습니다. 위에서 항목을 고르거나 <b>샘플 조합 넣기</b>를 누르세요.</span>';
  }
  function renderMItems() {
    var box = $("mItems");
    box.innerHTML = ST.mItems.map(function (it, i) {
      return '<div class="sl-items" data-mrow="' + i + '">' +
        '<select class="in" data-mf="group" aria-label="구분 ' + (i + 1) + '"><option' + (it.group === "H/W" ? " selected" : "") + '>H/W</option><option' + (it.group !== "H/W" ? " selected" : "") + ">S/W</option></select>" +
        '<input class="in" data-mf="name" type="text" placeholder="시스템명" value="' + esc(it.name || "") + '" aria-label="시스템명 ' + (i + 1) + '">' +
        '<input class="in" data-mf="acquired" type="number" min="0" step="1" placeholder="취득가액(원)" value="' + esc(it.acquired || "") + '" aria-label="취득가액 ' + (i + 1) + '">' +
        '<button class="btn btn-mini btn-x" type="button" data-delmitem="' + i + '" aria-label="행 ' + (i + 1) + ' 삭제">✕</button></div>';
    }).join("");
  }
  function costBuild() {
    var pick = {};
    var count = 0;
    BUILD_GROUPS.forEach(function (k) { pick[k] = (ST.pick[k] || []).slice(); count += pick[k].length; });
    if (!count) { alert("세목·기능·H/W 중 한 항목 이상을 선택하세요."); return; }
    var body = { mode: "build", system: $("cSystem").value, qty: Math.max(1, Number($("cQty").value) || 1), pick: pick };
    if (!slug()) { alert("신규 위탁사는 API 테넌트 발급 전 — 서버 원가표 견적 산출은 케이알시스·AIDODO 위탁사에서 동작합니다."); return; }
    $("btnCostBuild").disabled = true; $("costChip").textContent = "산출 중…";
    fetchJSON(withSlug("/costing/calculate"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, 20000)
      .then(function (d) {
        var res = unwrap(d);
        lastCost = { mode: "build", html: res.documentHtml || "", docNo: res.documentNo || "" };
        showCostResult("구축 견적", res.documentNo, res.totals, res.lines, res.warnings, "supplyKrw", "vatKrw", "totalKrw");
        renderFrame(res.documentHtml);
        $("costChip").textContent = "산출 완료 · " + res.documentNo;
      }).catch(function (e) { $("costChip").textContent = "산출 실패"; showCostError(e); }).then(function () { $("btnCostBuild").disabled = false; });
  }
  function costMaint() {
    var tmp = {};
    document.querySelectorAll("#tmpBox select[data-tmpkey]").forEach(function (s) { tmp[s.getAttribute("data-tmpkey")] = Number(s.value); });
    ST.mTmp = tmp;
    var items = ST.mItems.filter(function (it) { return (it.name || "").trim() && Number(it.acquired) > 0; }).map(function (it) { return { group: it.group === "H/W" ? "H/W" : "S/W", name: it.name.trim(), acquired: Number(it.acquired) }; });
    if (!items.length) { alert("취득가액이 확인된 대상 시스템을 한 행 이상 입력하세요."); return; }
    var body = { mode: "maintenance", months: Math.max(1, Number($("mMonths").value) || 12), hwRatePct: Number($("mHwRate").value), tmp: tmp, items: items };
    if (!slug()) { alert("신규 위탁사는 API 테넌트 발급 전 — 서버 원가표 견적 산출은 케이알스·AIDODO 위탁사에서 동작합니다."); return; }
    $("btnCostMaint").disabled = true; $("costChip").textContent = "산출 중…";
    fetchJSON(withSlug("/costing/calculate"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }, 20000)
      .then(function (d) {
        var res = unwrap(d);
        lastCost = { mode: "maintenance", html: res.documentHtml || "", docNo: res.documentNo || "" };
        showCostResult("유지관리 견적", res.documentNo, res.totals, res.lines, res.notes || res.warnings, "sumKrw", null, "roundedKrw");
        renderFrame(res.documentHtml);
        $("costChip").textContent = "산출 완료 · " + res.documentNo;
      }).catch(function (e) { $("costChip").textContent = "산출 실패"; showCostError(e); }).then(function () { $("btnCostMaint").disabled = false; });
  }
  function showCostError(e) {
    var box = $("costResult"); box.hidden = false;
    box.innerHTML = '<h4>산출 실패</h4><p class="note bad" style="margin-top:0">' + esc(e.message || "오류") + " — 선택 항목·수량·금액을 확인하세요.</p>";
  }
  function showCostResult(title, docNo, totals, lines, warnings, kSupply, kVat, kTotal) {
    var box = $("costResult"); box.hidden = false;
    var rows = (lines || []).map(function (l) {
      var amt = l.priceKrw != null ? l.priceKrw : l.amountKrw;
      var extra = l.ratePct != null ? " (" + l.ratePct + "%)" : "";
      return "<tr><td>" + esc(l.groupLabel || l.group || "–") + "</td><td><b>" + esc(l.name) + "</b>" + (l.unit ? " · " + esc(l.unit) : "") + extra + '</td><td class="ta-r mono">' + num(amt) + "</td></tr>";
    }).join("");
    var tHtml = '<div class="kpi-grid" style="margin-top:6px">' +
      '<article class="kpi"><p class="lab">' + (kVat ? "공급가액" : "산정 합계") + '</p><p class="val">' + num(totals && totals[kSupply]) + "</p></article>" +
      (kVat ? '<article class="kpi"><p class="lab">부가세</p><p class="val">' + num(totals && totals[kVat]) + "</p></article>" : "") +
      '<article class="kpi ok"><p class="lab">' + (kVat ? "합계 (VAT 포함)" : "절사 후 합계") + '</p><p class="val">' + num(totals && totals[kTotal]) + "</p></article></div>";
    box.innerHTML = "<h4>" + esc(title) + ' <span class="chip ok">' + esc(docNo || "–") + "</span>" + ((warnings && warnings.length) ? '<span class="chip warn">주의 ' + warnings.length + "</span>" : "") + "</h4>" +
      tHtml + '<div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>구분</th><th>항목</th><th class="ta-r">금액(원)</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      ((warnings && warnings.length) ? '<p class="note warn" style="margin-top:8px">' + warnings.map(function (w) { return esc(typeof w === "string" ? w : (w.message || JSON.stringify(w))); }).join(" · ") + "</p>" : "") +
      '<p class="note" style="margin-top:8px">견적서 초안은 서버 원가표 기준으로 생성됐습니다 — 최종 단가·할인·계약 조건과 발송은 <b>영업 AI 콘솔</b>에서 사람 승인 후 확정합니다.</p>';
    $("costDocBtns").hidden = false;
  }
  function renderFrame(html) {
    var fr = $("costFrame");
    if (!html) { fr.hidden = true; return; }
    fr.hidden = false; fr.srcdoc = html;
  }
  function costPrint() {
    if (!lastCost || !lastCost.html) return;
    var fr = document.createElement("iframe"); fr.style.position = "fixed"; fr.style.right = "0"; fr.style.bottom = "0"; fr.style.width = "0"; fr.style.height = "0"; fr.style.border = "0";
    document.body.appendChild(fr);
    fr.onload = function () { setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(function () { fr.remove(); }, 1500); }, 200); };
    fr.srcdoc = lastCost.html;
  }

  /* ── 계약 · 재계약 ── */
  var cShown = 12;
  function renderContracts() {
    var data = LIVE.contracts || { items: [] }, due = LIVE.due || { counts: {} };
    var items = data.items || [];
    var counts = due.counts || {};
    var comp = (LIVE.axis && LIVE.axis.computed) || {};
    $("cTotal").textContent = num(counts.contracts != null ? counts.contracts : (data.total || items.length));
    $("cOrgs").textContent = "기관 " + num(comp.orgs);
    $("cRenew").textContent = num(counts.inProgress);
    $("cDue").textContent = num(counts.renewalDue);
    $("cNoEmail").textContent = num(counts.missingEmail);
    renderContractRows();
  }
  function contractFiltered() {
    var items = (LIVE.contracts && LIVE.contracts.items) || [];
    var f = $("cFilter").value;
    return items.filter(function (c) {
      if (f === "due") return c.daysLeft != null && c.daysLeft >= 0 && c.daysLeft <= 30;
      if (f === "expired") return c.daysLeft != null && c.daysLeft < 0;
      if (f === "noemail") return !c.managerEmail;
      if (f === "progress") return c.renewal && c.renewal.stage && c.renewal.stage !== "TARGET";
      return true;
    });
  }
  function renderContractRows() {
    var items = contractFiltered();
    var tb = $("cBody");
    if (!items.length) { tb.innerHTML = '<tr><td colspan="8"><div class="empty">조건에 맞는 계약이 없습니다.</div></td></tr>'; $("btnMoreContracts").hidden = true; return; }
    var rows = items.slice(0, cShown);
    tb.innerHTML = rows.map(function (c) {
      var dday = c.dday || (c.end ? ("D-" + c.daysLeft) : "–");
      var dc = c.daysLeft == null ? "" : c.daysLeft < 0 ? "bad" : c.daysLeft <= 30 ? "warn" : "";
      var stage = (c.renewal && (c.renewal.stageLabel || c.renewal.stage)) || "–";
      return "<tr><td class=\"mono\">" + esc(c.id) + "</td><td><b>" + esc(c.org || "–") + '</b><div class="hint">' + esc(c.dept || "") + "</div></td>" +
        '<td class="ell" title="' + esc(c.cname || "") + '">' + esc(c.cname || "–") + "</td>" +
        '<td class="mono">' + esc(c.end || "미기재") + '</td><td><span class="chip ' + dc + '">' + esc(dday) + "</span></td>" +
        '<td class="ta-r mono">' + (c.amountKrw ? num(c.amountKrw) : "–") + "</td>" +
        "<td>" + esc(stage) + "</td>" +
        '<td class="ta-r"><button class="btn btn-mini" type="button" data-renewnote="' + esc(c.id) + '">안내문 초안</button></td></tr>';
    }).join("");
    $("btnMoreContracts").hidden = items.length <= cShown;
  }
  function renewalNote(id) {
    var c = ((LIVE.contracts && LIVE.contracts.items) || []).filter(function (x) { return x.id === id; })[0];
    if (!c) return "";
    var lines = [
      "[유지관리 재계약 안내] " + (c.org || "") + (c.dept ? " " + c.dept : "") + " 담당자님",
      "",
      "안녕하세요, " + T().sub + " 영업팀입니다.",
      "다음 유지관리 용역의 재계약 안내를 드립니다.",
      "",
      "· 계약번호: " + c.id,
      "· 사업명: " + c.cname,
      "· 계약기간: " + (c.start || "–") + " ~ " + (c.end || "–") + (c.daysLeft != null ? " (" + (c.dday || ("D-" + c.daysLeft)) + ")" : ""),
      c.amountKrw ? "· 금액: " + won(c.amountKrw) : "· 금액: 견적 확인 후 안내",
      "",
      "재계약 견적·일정 확인을 위해 회신 부탁드립니다. 감사합니다.",
      "",
      T().sub + " · AIDODO BPO 운영팀"
    ];
    return lines.join("\n");
  }

  /* ── 승인선 ── */
  function renderApprovals() {
    var lines = approvalLines();
    $("apprLines").innerHTML = lines.map(function (a) {
      return '<div class="row-item" style="cursor:default"><span class="t">' + esc(a.id) + '</span><span class="m"><b>' + esc(a.approver) + '</b><span>' + (a.max != null ? "≤ " + won(a.max) : "한도 없음") + " · " + esc(a.note || "") + "</span></span></div>";
    }).join("");
  }

  /* ── 이벤트 ── */
  function bind() {
    $("tenantSel").addEventListener("change", function (e) { try { localStorage.setItem(TKEY, e.target.value); } catch (er) {} var u = new URL(location.href); u.searchParams.set("tenant", e.target.value); location.href = u.toString(); });
    $("btnRefresh").addEventListener("click", function () { loadLive(); });
    $("btnLeadsRefresh").addEventListener("click", function () {
      if (!slug()) return;
      fetchJSON(withSlug("/leads")).then(unwrap).then(function (d) { LIVE.leads = d; renderLeads(); }).catch(function () {});
    });
    $("leadSel").addEventListener("change", function (e) {
      var i = Number(e.target.value); if (!isFinite(i) || e.target.value === "") return;
      var l = ((LIVE.leads && LIVE.leads.items) || [])[i]; if (!l) return;
      $("reqOrg").value = l.companyName || "";
      $("reqTitle").value = (l.note || l.companyName || "").replace(/^CS 접수 [^ ]+에서 자동 등록 · /, "").slice(0, 120) || (l.companyName + " 문의");
      if (l.estBudgetKrw) $("reqAmount").value = l.estBudgetKrw;
      $("reqSource").value = l.source === "INBOUND" || l.source === "IN_CALL" ? "고객 문의" : "기타";
      ST.req = Object.assign(readReq(), { vals: ST.req.vals });
      readReq(); updateBidCalc();
    });
    $("leadList").addEventListener("click", function (e) {
      var row = e.target.closest("[data-picklead]"); if (!row) return;
      var id = row.getAttribute("data-picklead");
      var leads = (LIVE.leads && LIVE.leads.items) || [];
      var idx = leads.findIndex(function (l) { return l.id === id; });
      if (idx >= 0) { $("leadSel").value = String(idx); $("leadSel").dispatchEvent(new Event("change")); $("reqTitle").scrollIntoView({ behavior: "smooth", block: "center" }); }
    });

    $("reqList").addEventListener("change", function (e) {
      var k = e.target.getAttribute("data-req"); if (!k) return;
      ST.req.vals = ST.req.vals || {}; ST.req.vals[k] = e.target.value; save(); renderReq();
    });
    $("btnReqCheck").addEventListener("click", checkReq);
    ["reqTitle", "reqOrg", "reqAmount", "reqDue", "reqSource"].forEach(function (id) {
      $(id).addEventListener("input", function () { readReq(); updateBidCalc(); });
      $(id).addEventListener("change", function () { readReq(); updateBidCalc(); });
    });

    $("bidBody").addEventListener("change", function (e) {
      var k = e.target.getAttribute("data-bidkey"); if (!k) return;
      ST.bidScores[k] = Number(e.target.value); save(); updateBidCalc();
    });
    $("btnBidSave").addEventListener("click", saveBidServer);
    $("bidHistBody").addEventListener("click", function (e) {
      var d = e.target.getAttribute("data-delbid"); if (!d) return;
      ST.bidHist = ST.bidHist.filter(function (x) { return x.id !== d; }); save(); renderBidHist();
    });

    document.querySelectorAll(".sl-tab").forEach(function (b) {
      b.addEventListener("click", function () {
        ST.cMode = b.getAttribute("data-ctab"); save();
        document.querySelectorAll(".sl-tab").forEach(function (x) { x.classList.toggle("on", x === b); });
        $("buildBox").hidden = ST.cMode !== "build"; $("maintBox").hidden = ST.cMode !== "maintenance";
        $("costResult").hidden = true; $("costDocBtns").hidden = true; $("costFrame").hidden = true; lastCost = null;
      });
    });
    $("pickBox").addEventListener("change", function (e) {
      var key = e.target.getAttribute("data-addgroup"); if (!key) return;
      var name = e.target.value; if (!name) return;
      ST.pick[key] = ST.pick[key] || [];
      if (ST.pick[key].indexOf(name) < 0) {
        if (ST.pick[key].length >= MAX_PICK[key]) { alert("이 그룹은 최대 " + MAX_PICK[key] + "개까지 선택할 수 있습니다."); e.target.value = ""; return; }
        ST.pick[key].push(name); save(); renderPickChips();
      }
      e.target.value = "";
    });
    $("pickChips").addEventListener("click", function (e) {
      var k = e.target.getAttribute("data-delpick"); if (!k) return;
      var n = e.target.getAttribute("data-pickname");
      ST.pick[k] = (ST.pick[k] || []).filter(function (x) { return x !== n; }); save(); renderPickChips();
    });
    $("btnCostSample").addEventListener("click", function () {
      var cat = LIVE.catalog; if (!cat || !cat.sample) return;
      ST.pick = {};
      BUILD_GROUPS.forEach(function (k) { ST.pick[k] = ((cat.sample.pick || {})[k] || []).slice(); });
      if (cat.costTable && cat.costTable.systems && cat.costTable.systems[0]) $("cSystem").value = cat.costTable.systems[0].name;
      save(); renderPickChips();
      $("costChip").textContent = "샘플 조합 · " + ((cat.sample.expect && cat.sample.expect.withVat) ? won(cat.sample.expect.withVat) + " (검증값)" : "");
    });
    $("btnCostClear").addEventListener("click", function () { ST.pick = {}; save(); renderPickChips(); });
    $("btnCostBuild").addEventListener("click", costBuild);

    $("tmpBox").addEventListener("change", function (e) {
      var k = e.target.getAttribute("data-tmpkey"); if (!k) return;
      ST.mTmp[k] = Number(e.target.value); save();
    });
    $("mItems").addEventListener("input", function (e) {
      var row = e.target.closest("[data-mrow]"); if (!row) return;
      var i = Number(row.getAttribute("data-mrow")), f = e.target.getAttribute("data-mf"); if (!f) return;
      ST.mItems[i][f] = e.target.value; save();
    });
    $("mItems").addEventListener("change", function (e) {
      var row = e.target.closest("[data-mrow]"); if (!row) return;
      var i = Number(row.getAttribute("data-mrow")), f = e.target.getAttribute("data-mf"); if (!f) return;
      ST.mItems[i][f] = e.target.value; save();
    });
    $("mItems").addEventListener("click", function (e) {
      var d = e.target.getAttribute("data-delmitem"); if (d == null) return;
      if (ST.mItems.length <= 1) ST.mItems = [{ group: "S/W", name: "", acquired: "" }]; else ST.mItems.splice(Number(d), 1);
      save(); renderMItems();
    });
    $("btnAddMItem").addEventListener("click", function () { ST.mItems.push({ group: "S/W", name: "", acquired: "" }); save(); renderMItems(); });
    $("btnMaintSample").addEventListener("click", function () {
      var cat = LIVE.catalog; var s = cat && cat.maintenance && cat.maintenance.sample; if (!s) { alert("샘플 데이터가 없습니다."); return; }
      $("mMonths").value = s.months || 12;
      if (s.tmp) { ST.mTmp = Object.assign({}, s.tmp); }
      ST.mItems = (s.items || []).map(function (it) { return { group: it.group === "H/W" ? "H/W" : "S/W", name: it.name, acquired: String(it.acquired != null ? it.acquired : (it.acquiredKrw || "")) }; });
      save(); renderCostUI();
      $("costChip").textContent = "유지관리 샘플 · " + (s.label || "").slice(0, 30);
    });
    $("btnCostMaint").addEventListener("click", costMaint);
    $("btnCostPrint").addEventListener("click", costPrint);
    $("btnCostHtml").addEventListener("click", function () { if (lastCost && lastCost.html) download("quote-" + (lastCost.docNo || today()) + ".html", lastCost.html, "text/html;charset=utf-8"); });

    $("cFilter").addEventListener("change", function () { cShown = 12; renderContractRows(); });
    $("btnMoreContracts").addEventListener("click", function () { cShown += 12; renderContractRows(); });
    $("cBody").addEventListener("click", function (e) {
      var id = e.target.getAttribute("data-renewnote"); if (!id) return;
      copyText(renewalNote(id), e.target);
    });
  }

  function init() {
    renderTenant();
    renderReq(); renderBidHist(); renderMItems();
    if (ST.cMode === "maintenance") { document.querySelectorAll(".sl-tab").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-ctab") === "maintenance"); }); $("buildBox").hidden = true; $("maintBox").hidden = false; }
    bind();
    renderBidCriteria();
    renderApprovals();
    loadLive();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
