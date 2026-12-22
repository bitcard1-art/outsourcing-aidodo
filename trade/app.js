/* bpo.aidodo.kr/trade/ — 4번 수출입 서류 · 물류 수배 자체 운영실
   실서버: api.aidodo.kr/v1/db/stats · v1/public/stats (참고 수치)
   로컬: CI·PL·CO 초안 작성/인쇄/저장 · HS 점검 체크리스트 · 포워더 동일 기준 견적 비교표 (위탁사별 localStorage)
   b2b.aidodo.kr 매칭 엔진 요건(RFQ JSON) 연결 — 실제 신고·운송은 사람·관세사·포워더 몫. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var API = (new URLSearchParams(location.search).get("api") || "https://api.aidodo.kr").replace(/\/+$/, "");
  var TKEY = "bpo.ops.tenant";
  var TENANTS = {
    krsys: { label: "케이알시스", sub: "주식회사 케이알시스", exporter: "주식회사 케이알시스 (KRSYS Inc.)\n47-70, Hanbora 2-ro, Giheung-gu, Yongin-si, Gyeonggi-do 17082, Republic of Korea\nTel: +82-1544-7668 · www.krsys.net" },
    aidodo: { label: "AIDODO", sub: "AIDODO 자사 운영", exporter: "AIDODO\n47-70, Hanbora 2-ro, Giheung-gu, Yongin-si, Gyeonggi-do 17082, Republic of Korea" },
    new: { label: "신규 위탁사", sub: "신규 위탁사 (로컬 워크벤치)", exporter: "" }
  };
  var tenant = (new URLSearchParams(location.search).get("tenant") || "").trim();
  if (!TENANTS[tenant]) { try { tenant = localStorage.getItem(TKEY) || ""; } catch (e) { tenant = ""; } }
  if (!TENANTS[tenant]) tenant = "krsys";
  var T = function () { return TENANTS[tenant] || TENANTS.krsys; };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v, d) { var n = Number(v); return isFinite(n) && v !== null && v !== "" ? n.toLocaleString("ko-KR", { maximumFractionDigits: d == null ? 2 : d }) : "–"; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function uid(p) { return (p || "id") + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function fetchJSON(url, opts, ms) {
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var init = Object.assign({ credentials: "omit" }, opts || {});
    if (ctl) { init.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, ms || 12000); }
    return fetch(url, init).then(function (r) { return r.text().then(function (t) { var d = null; try { d = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) throw new Error((d && d.error) || ("HTTP " + r.status)); return d; }); });
  }
  function copyText(text, btn) {
    var done = function () { if (btn) { var o = btn.textContent; btn.textContent = "복사됨"; setTimeout(function () { btn.textContent = o; }, 1200); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(function () { fb(); done(); }); else { fb(); done(); }
    function fb() { var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.left = "-9999px"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e) {} document.body.removeChild(ta); }
  }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function csvCell(v) { var s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }

  /* ── 상태 ── */
  var SKEY = "bpo.trade.state." + tenant;
  var ST = { items: null, fwd: null, hsChecks: {}, docs: [], docTab: "ci", header: null };
  try { var sv = JSON.parse(localStorage.getItem(SKEY) || "null"); if (sv && typeof sv === "object") ST = Object.assign(ST, sv); } catch (e) {}
  function save() {
    ST.header = readHeader();
    try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) {}
  }
  function defaultItems() { return [{ desc: "", hs: "", qty: "", unit: "", nw: "", gw: "", pkg: "" }]; }
  function defaultFwd() {
    return [
      { name: "포워더 A", freight: "", extra: "", days: "", valid: "", note: "" },
      { name: "포워더 B", freight: "", extra: "", days: "", valid: "", note: "" },
      { name: "포워더 C", freight: "", extra: "", days: "", valid: "", note: "" },
      { name: "포워더 D", freight: "", extra: "", days: "", valid: "", note: "" },
      { name: "포워더 E", freight: "", extra: "", days: "", valid: "", note: "" }
    ];
  }
  if (!Array.isArray(ST.items) || !ST.items.length) ST.items = defaultItems();
  if (!Array.isArray(ST.fwd) || !ST.fwd.length) ST.fwd = defaultFwd();
  if (!Array.isArray(ST.docs)) ST.docs = [];

  /* ── 위탁사 ── */
  function renderTenant() {
    $("tenantSel").innerHTML = Object.keys(TENANTS).map(function (k) { return '<option value="' + esc(k) + '"' + (k === tenant ? " selected" : "") + ">" + esc(TENANTS[k].label) + "</option>"; }).join("");
    $("tCrumb").textContent = T().label;
    $("savedSub").textContent = T().label + " · 이 브라우저";
  }

  /* ── 헤더 폼 ── */
  function readHeader() {
    return {
      invNo: $("invNo").value.trim(), invDate: $("invDate").value, cur: $("invCur").value,
      shipper: $("shipper").value, consignee: $("consignee").value, incoterms: $("incoterms").value,
      pol: $("pol").value.trim(), pod: $("pod").value.trim(), mode: $("mode").value
    };
  }
  function writeHeader() {
    var h = ST.header || {};
    $("invNo").value = h.invNo || ("INV-" + today().replace(/-/g, "") + "-01");
    $("invDate").value = h.invDate || today();
    $("invCur").value = h.cur || "USD";
    $("shipper").value = h.shipper != null ? h.shipper : T().exporter;
    $("consignee").value = h.consignee || "";
    $("incoterms").value = h.incoterms || "FOB";
    $("pol").value = h.pol || "Busan, Republic of Korea";
    $("pod").value = h.pod || "";
    $("mode").value = h.mode || "Sea Freight";
  }

  /* ── 품목 행 ── */
  function renderItems() {
    var box = $("itemsBox");
    box.innerHTML = ST.items.map(function (it, i) {
      return '<div class="tr-items" data-row="' + i + '">' +
        '<input class="in" data-f="desc" type="text" placeholder="품명" value="' + esc(it.desc) + '" aria-label="품명 ' + (i + 1) + '">' +
        '<input class="in" data-f="hs" type="text" placeholder="0000.00" value="' + esc(it.hs) + '" aria-label="HS Code ' + (i + 1) + '">' +
        '<input class="in" data-f="qty" type="number" min="0" step="1" placeholder="수량" value="' + esc(it.qty) + '" aria-label="수량 ' + (i + 1) + '">' +
        '<input class="in" data-f="unit" type="number" min="0" step="0.01" placeholder="단가" value="' + esc(it.unit) + '" aria-label="단가 ' + (i + 1) + '">' +
        '<input class="in" data-f="nw" type="number" min="0" step="0.01" placeholder="Net" value="' + esc(it.nw) + '" aria-label="Net kg ' + (i + 1) + '">' +
        '<input class="in" data-f="gw" type="number" min="0" step="0.01" placeholder="Gross" value="' + esc(it.gw) + '" aria-label="Gross kg ' + (i + 1) + '">' +
        '<input class="in" data-f="pkg" type="number" min="0" step="1" placeholder="CTN" value="' + esc(it.pkg) + '" aria-label="포장 수 ' + (i + 1) + '">' +
        '<button class="btn btn-mini btn-x" type="button" data-delitem="' + i + '" title="행 삭제" aria-label="행 ' + (i + 1) + ' 삭제">✕</button>' +
        "</div>";
    }).join("");
    updateTotals();
    renderHs();
    updateRfq();
  }
  function totals() {
    var amount = 0, qty = 0, gw = 0, pkg = 0;
    ST.items.forEach(function (it) {
      var q = Number(it.qty) || 0, u = Number(it.unit) || 0;
      amount += q * u; qty += q; gw += Number(it.gw) || 0; pkg += Number(it.pkg) || 0;
    });
    return { amount: amount, qty: qty, gw: gw, pkg: pkg, cur: $("invCur").value };
  }
  function updateTotals() {
    var t = totals();
    $("sumAmount").textContent = t.amount ? t.cur + " " + num(t.amount) : "–";
    $("sumQty").textContent = t.qty ? num(t.qty) : "–";
    $("sumGw").textContent = t.gw ? num(t.gw) : "–";
    $("sumPkg").textContent = t.pkg ? num(t.pkg) : "–";
  }

  /* ── HS 체크리스트 ── */
  var HS_CHECKS = [["desc", "품명-코드 일치"], ["origin", "원산지 기준"], ["tariff", "관세율 확인"], ["fta", "FTA 협정세율"], ["reg", "규제·인증 확인"]];
  function hsKey(it) { return (it.hs || "").replace(/\s/g, "") + "|" + (it.desc || "").trim(); }
  function hsValid(hs) { var h = String(hs || "").replace(/[.\-\s]/g, ""); return /^\d{6}(\d{2})?$/.test(h); }
  function renderHs() {
    var rows = ST.items.filter(function (it) { return (it.desc || "").trim() || (it.hs || "").trim(); });
    var tb = $("hsBody");
    if (!rows.length) {
      tb.innerHTML = '<tr><td colspan="4"><div class="empty">품목을 입력하면 HS코드 점검표가 자동으로 만들어집니다.</div></td></tr>';
      $("hsRate").textContent = "점검 0%";
      return;
    }
    var total = 0, done = 0;
    tb.innerHTML = rows.map(function (it) {
      var k = hsKey(it), ck = ST.hsChecks[k] || {};
      var valid = hsValid(it.hs);
      var boxes = HS_CHECKS.map(function (c) {
        total++;
        var on = !!ck[c[0]];
        if (on) done++;
        return '<label class="chk-lbl"><input type="checkbox" data-hsk="' + esc(k) + '" data-hsc="' + c[0] + '"' + (on ? " checked" : "") + "> " + c[1] + "</label>";
      }).join("");
      return "<tr><td><b>" + esc(it.desc || "–") + "</b></td><td class=\"mono\">" + esc(it.hs || "–") + "</td>" +
        '<td><span class="chip ' + (valid ? "ok" : "warn") + '">' + (valid ? "형식 OK" : (it.hs ? "형식 확인" : "미입력")) + "</span></td>" +
        '<td><div class="hs-check">' + boxes + "</div></td></tr>";
    }).join("");
    $("hsRate").textContent = "점검 " + (total ? Math.round(done / total * 100) : 0) + "%";
  }

  /* ── 문서 작성 ── */
  function docData() {
    var h = readHeader(), t = totals();
    return { h: h, items: ST.items.filter(function (it) { return (it.desc || "").trim(); }), t: t, at: new Date().toISOString() };
  }
  function fmtDateK(iso) { return iso ? iso.replace(/-/g, ".") : "–"; }
  function docCI(d) {
    var h = d.h, t = d.t;
    var rows = d.items.map(function (it, i) {
      var amt = (Number(it.qty) || 0) * (Number(it.unit) || 0);
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.desc) + "</td><td>" + esc(it.hs || "–") + '</td><td class="ta-r">' + num(it.qty) + '</td><td class="ta-r">' + num(it.unit) + '</td><td class="ta-r">' + num(amt) + "</td></tr>";
    }).join("");
    return '<h3>COMMERCIAL INVOICE</h3><div class="sub">Invoice No. ' + esc(h.invNo) + " · Date " + esc(fmtDateK(h.invDate)) + "</div>" +
      '<div class="kv"><div class="box"><b>SHIPPER / EXPORTER</b>' + esc(h.shipper).replace(/\n/g, "<br>") + '</div><div class="box"><b>CONSIGNEE</b>' + esc(h.consignee || "(미입력)").replace(/\n/g, "<br>") + "</div></div>" +
      '<table><tbody><tr><th>Incoterms</th><td>' + esc(h.incoterms) + '</td><th>Port of Loading</th><td>' + esc(h.pol || "–") + '</td><th>Port of Discharge</th><td>' + esc(h.pod || "–") + '</td><th>Mode</th><td>' + esc(h.mode) + "</td></tr></tbody></table>" +
      '<table><thead><tr><th>No.</th><th>Description of Goods</th><th>HS Code</th><th class="ta-r">Qty</th><th class="ta-r">Unit Price (' + esc(h.cur) + ')</th><th class="ta-r">Amount (' + esc(h.cur) + ')</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6">품목이 없습니다.</td></tr>') +
      '<tr class="total"><td colspan="5" class="ta-r">TOTAL ' + esc(h.cur) + '</td><td class="ta-r">' + num(t.amount) + "</td></tr></tbody></table>" +
      '<div class="sig">We hereby certify that this invoice shows the actual price of the goods described, that no other invoice has been or will be issued, and that all particulars are true and correct.<br><br>For and on behalf of ' + esc(T().sub) + " · Authorized signature: ____________________</div>";
  }
  function docPL(d) {
    var h = d.h, t = d.t;
    var rows = d.items.map(function (it, i) {
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.desc) + '</td><td class="ta-r">' + num(it.qty) + '</td><td class="ta-r">' + num(it.nw) + '</td><td class="ta-r">' + num(it.gw) + '</td><td class="ta-r">' + num(it.pkg) + "</td></tr>";
    }).join("");
    return '<h3>PACKING LIST</h3><div class="sub">Invoice No. ' + esc(h.invNo) + " · Date " + esc(fmtDateK(h.invDate)) + "</div>" +
      '<div class="kv"><div class="box"><b>SHIPPER / EXPORTER</b>' + esc(h.shipper).replace(/\n/g, "<br>") + '</div><div class="box"><b>CONSIGNEE</b>' + esc(h.consignee || "(미입력)").replace(/\n/g, "<br>") + "</div></div>" +
      '<table><tbody><tr><th>Port of Loading</th><td>' + esc(h.pol || "–") + '</td><th>Port of Discharge</th><td>' + esc(h.pod || "–") + '</td><th>Mode</th><td>' + esc(h.mode) + "</td></tr></tbody></table>" +
      '<table><thead><tr><th>No.</th><th>Description of Goods</th><th class="ta-r">Qty</th><th class="ta-r">Net Weight (kg)</th><th class="ta-r">Gross Weight (kg)</th><th class="ta-r">Packages</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6">품목이 없습니다.</td></tr>') +
      '<tr class="total"><td colspan="2" class="ta-r">TOTAL</td><td class="ta-r">' + num(t.qty) + '</td><td class="ta-r">–</td><td class="ta-r">' + num(t.gw) + '</td><td class="ta-r">' + num(t.pkg) + "</td></tr></tbody></table>" +
      '<div class="sig">Packing declaration: goods are packed in a manner suitable for international carriage.<br><br>For and on behalf of ' + esc(T().sub) + " · Signature: ____________________</div>";
  }
  function docCO(d) {
    var h = d.h, t = d.t;
    var rows = d.items.map(function (it, i) {
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.hs || "–") + "</td><td>" + esc(it.desc) + '</td><td class="ta-r">' + num(it.qty) + '</td><td class="ta-r">' + num(it.gw) + "</td></tr>";
    }).join("");
    return '<h3>CERTIFICATE OF ORIGIN</h3><div class="sub">초안 (Draft) · 발급 전 확인용 · Form: 일반/협정 미지정</div>' +
      "<table><tbody><tr><th>1. Exporter</th><td>" + esc(h.shipper).replace(/\n/g, "<br>") + "</td></tr>" +
      "<tr><th>2. Consignee</th><td>" + esc(h.consignee || "(미입력)").replace(/\n/g, "<br>") + "</td></tr>" +
      "<tr><th>3. Means of transport and route</th><td>" + esc(h.mode) + " · " + esc(h.pol || "–") + " → " + esc(h.pod || "–") + "</td></tr>" +
      "<tr><th>4. Country of origin</th><td>REPUBLIC OF KOREA</td></tr></tbody></table>" +
      '<table><thead><tr><th>No.</th><th>HS Code</th><th>Description of goods</th><th class="ta-r">Qty</th><th class="ta-r">Gross Weight (kg)</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5">품목이 없습니다.</td></tr>') + "</tbody></table>" +
      '<table><tbody><tr><th>Invoice No. &amp; Date</th><td>' + esc(h.invNo) + " · " + esc(fmtDateK(h.invDate)) + "</td></tr></tbody></table>" +
      '<div class="sig">11. Declaration by the exporter — The undersigned hereby declares that the above details and statements are correct; that all the goods were produced in the Republic of Korea.<br><br>Place and date: ____________________ · Signature: ____________________<br><br>12. Certification — 발급기관(상공회의소·관세청) 확인란 · 서명/직인: ____________________</div>';
  }
  function activeDocHtml() {
    var d = docData();
    if (!$("docPreview").getAttribute("data-built")) return "";
    if (ST.docTab === "pl") return docPL(d);
    if (ST.docTab === "co") return docCO(d);
    return docCI(d);
  }
  function generateDoc() {
    var h = readHeader();
    if (!h.consignee.trim()) { $("consignee").focus(); alert("수입자(Consignee)를 입력하세요."); return; }
    if (!ST.items.some(function (it) { return (it.desc || "").trim(); })) { alert("품목을 한 줄 이상 입력하세요."); return; }
    $("docPreview").setAttribute("data-built", "1");
    renderDoc();
    $("docChip").textContent = h.invNo + " · " + (ST.docTab === "pl" ? "PL" : ST.docTab === "co" ? "CO" : "CI");
    save();
  }
  function renderDoc() {
    var built = $("docPreview").getAttribute("data-built");
    if (!built) return;
    var html = ST.docTab === "pl" ? docPL(docData()) : ST.docTab === "co" ? docCO(docData()) : docCI(docData());
    $("docPreview").innerHTML = html;
    document.querySelectorAll(".tr-tab").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-doctab") === ST.docTab); });
    $("docChip").textContent = readHeader().invNo + " · " + (ST.docTab === "pl" ? "PL" : ST.docTab === "co" ? "CO" : "CI");
  }
  function printDoc() {
    if (!$("docPreview").getAttribute("data-built")) generateDoc();
    if (!$("docPreview").getAttribute("data-built")) return;
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(readHeader().invNo) + '</title><style>' +
      'body{font-family:"Malgun Gothic",Arial,sans-serif;color:#111827;font-size:11.5px;line-height:1.5;margin:24px}' +
      'h3{text-align:center;font-size:16px;margin:0 0 2px;letter-spacing:.04em}.sub{text-align:center;color:#6B7280;font-size:10.5px;margin-bottom:10px}' +
      'table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border:1px solid #94A3B8;padding:4px 6px;text-align:left;vertical-align:top}th{background:#F1F5F9;font-size:10px}' +
      '.ta-r{text-align:right}.kv{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.box{border:1px solid #94A3B8;padding:6px 8px}.box b{display:block;font-size:10px;color:#475569}.sig{margin-top:14px;font-size:10.5px}.total{font-weight:800}' +
      '</style></head><body>' + $("docPreview").innerHTML + "</body></html>";
    var f = document.createElement("iframe"); f.style.position = "fixed"; f.style.right = "0"; f.style.bottom = "0"; f.style.width = "0"; f.style.height = "0"; f.style.border = "0";
    document.body.appendChild(f);
    var doc = f.contentWindow.document; doc.open(); doc.write(html); doc.close();
    setTimeout(function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(function () { f.remove(); }, 1500); }, 250);
  }
  function saveHtml() {
    if (!$("docPreview").getAttribute("data-built")) generateDoc();
    if (!$("docPreview").getAttribute("data-built")) return;
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(readHeader().invNo) + '</title><style>body{font-family:Arial,"Malgun Gothic",sans-serif;margin:24px;font-size:12px;line-height:1.5;color:#111827}table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border:1px solid #94A3B8;padding:4px 6px;text-align:left;vertical-align:top}th{background:#F1F5F9;font-size:10px}.ta-r{text-align:right}h3{text-align:center;font-size:16px;margin:0 0 2px}.sub{text-align:center;color:#6B7280;font-size:10.5px}.kv{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.box{border:1px solid #94A3B8;padding:6px 8px}.box b{display:block;font-size:10px;color:#475569}.sig{margin-top:14px;font-size:10.5px}.total{font-weight:800}</style></head><body>' + $("docPreview").innerHTML + "</body></html>";
    download(readHeader().invNo + "-" + ST.docTab.toUpperCase() + ".html", html, "text/html;charset=utf-8");
  }
  function saveDoc() {
    if (!$("docPreview").getAttribute("data-built")) generateDoc();
    if (!$("docPreview").getAttribute("data-built")) return;
    var d = docData();
    var rec = { id: uid("doc"), invNo: d.h.invNo, date: d.h.invDate, consignee: (d.h.consignee.split("\n")[0] || "").slice(0, 60), cur: d.h.cur, total: d.t.amount, qty: d.t.qty, items: d.items.length, savedAt: new Date().toISOString(), data: d };
    ST.docs = ST.docs.filter(function (x) { return x.invNo !== rec.invNo; });
    ST.docs.unshift(rec);
    if (ST.docs.length > 30) ST.docs.length = 30;
    save(); renderSaved();
    $("docChip").textContent = "저장됨 · " + rec.invNo;
  }
  function renderSaved() {
    $("savedCount").textContent = ST.docs.length;
    $("barDocs").textContent = ST.docs.length;
    var box = $("savedList");
    if (!ST.docs.length) { box.innerHTML = '<div class="empty">저장된 초안이 없습니다.</div>'; return; }
    box.innerHTML = ST.docs.map(function (x) {
      return '<button class="row-item" type="button" data-loaddoc="' + esc(x.id) + '">' +
        '<span class="t">' + esc((x.date || "").slice(5)) + "</span>" +
        '<span class="m"><b>' + esc(x.invNo) + " · " + esc(x.consignee || "수입자") + "</b>" +
        "<span>" + esc(x.cur) + " " + num(x.total) + " · 품목 " + x.items + " · " + esc(T().label) + "</span></span>" +
        '<span class="btn btn-mini btn-x" data-deldoc="' + esc(x.id) + '" role="button">삭제</span></button>';
    }).join("");
  }
  function loadDoc(id) {
    var x = ST.docs.filter(function (d) { return d.id === id; })[0];
    if (!x || !x.data) return;
    var d = x.data;
    ST.header = d.h; ST.items = d.items.length ? d.items : defaultItems();
    writeHeader(); renderItems(); save();
    $("docPreview").setAttribute("data-built", "1"); renderDoc();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ── 포워더 비교표 ── */
  function renderFwd() {
    var box = $("fwdBox");
    box.innerHTML = ST.fwd.map(function (f, i) {
      var total = (Number(f.freight) || 0) + (Number(f.extra) || 0);
      return '<div class="fwd-row" data-frow="' + i + '">' +
        '<input class="in" data-ff="name" type="text" placeholder="포워더명" value="' + esc(f.name) + '" aria-label="포워더명 ' + (i + 1) + '">' +
        '<input class="in" data-ff="freight" type="number" min="0" step="0.01" placeholder="운임" value="' + esc(f.freight) + '" aria-label="운임 ' + (i + 1) + '">' +
        '<input class="in" data-ff="extra" type="number" min="0" step="0.01" placeholder="부대비용" value="' + esc(f.extra) + '" aria-label="부대비용 ' + (i + 1) + '">' +
        '<input class="in" data-ff="total" type="text" value="' + (total ? num(total) : "–") + '" readonly tabindex="-1" aria-label="총액 ' + (i + 1) + '">' +
        '<input class="in" data-ff="days" type="number" min="0" step="1" placeholder="일" value="' + esc(f.days) + '" aria-label="리드타임 ' + (i + 1) + '">' +
        '<input class="in" data-ff="valid" type="text" placeholder="12/31" value="' + esc(f.valid) + '" aria-label="유효기간 ' + (i + 1) + '">' +
        '<button class="btn btn-mini btn-x" type="button" data-delfwd="' + i + '" title="삭제" aria-label="포워더 ' + (i + 1) + ' 삭제">✕</button>' +
        "</div>";
    }).join("");
    var scored = ST.fwd.map(function (f, i) { return { i: i, total: (Number(f.freight) || 0) + (Number(f.extra) || 0) }; }).filter(function (x) { return x.total > 0; });
    scored.sort(function (a, b) { return a.total - b.total; });
    if (scored.length) {
      var bestEl = box.querySelector('[data-frow="' + scored[0].i + '"]');
      if (bestEl) { bestEl.classList.add("best"); var tot = bestEl.querySelector('[data-ff="total"]'); if (tot) tot.value = tot.value + " ★최저"; }
    }
    $("fwdChip").textContent = ST.fwd.length + "곳 · " + (scored.length ? "최저 " + $("fCur").value + " " + num(scored[0].total) : "금액 입력 대기");
    $("barFwd").textContent = ST.fwd.length;
    updateRfq();
  }
  function updateRfq() {
    var el = $("rfqPayload"); if (!el) return;
    var payload = {
      match_engine: "b2b.aidodo.kr/matching",
      tenant: tenant,
      route: $("fRoute").value, cargo: $("fCargo").value, incoterms: $("fInco").value,
      ship_date: $("fShip").value || null, currency: $("fCur").value,
      checks: ["도착국 규제", "수량·MOQ", "예산(FOB 기준)", "리드타임"],
      forwarders: ST.fwd.filter(function (f) { return (f.name || "").trim() || f.freight || f.extra; }).map(function (f) {
        return { name: f.name, freight: Number(f.freight) || null, extra: Number(f.extra) || null, transit_days: Number(f.days) || null, valid_until: f.valid || null };
      }),
      note: "운임·보험·관세는 포워더 견적으로만 확정 · 외부 발송 없음(요건 미리보기)"
    };
    el.textContent = JSON.stringify(payload, null, 1);
  }
  function fwdCsv() {
    var lines = [["포워더", "운임", "부대비용", "총액", "리드타임(일)", "유효기간", "구간", "화종", "Incoterms", "통화"].map(csvCell).join(",")];
    ST.fwd.forEach(function (f) {
      var total = (Number(f.freight) || 0) + (Number(f.extra) || 0);
      lines.push([f.name, f.freight, f.extra, total, f.days, f.valid, $("fRoute").value, $("fCargo").value, $("fInco").value, $("fCur").value].map(csvCell).join(","));
    });
    download("forwarder-quotes-" + today() + ".csv", "\ufeff" + lines.join("\n"), "text/csv;charset=utf-8");
  }

  /* ── 실서버 수치 ── */
  function loadLive() {
    return Promise.all([
      fetchJSON(API + "/v1/db/stats", null, 12000).catch(function () { return null; }),
      fetchJSON(API + "/v1/public/stats", null, 12000).catch(function () { return null; })
    ]).then(function (res) {
      var db = res[0], stats = res[1];
      var src = (db && db.sources) || {};
      var buyers = src.kotra_buyers && src.kotra_buyers.total;
      var sme = src.global_sme && src.global_sme.total;
      var inq = src.kotra_inquiries && src.kotra_inquiries.total;
      var kr = src.kr_companies && src.kr_companies.total;
      if (db && db.ok) { $("pill-api").className = "op-pill ok"; $("apiVer").textContent = "v" + (db.version || "1"); $("barDot").className = "dot ok"; }
      else { $("pill-api").className = "op-pill bad"; $("apiVer").textContent = "확인 불가"; $("barDot").className = "dot bad"; }
      $("kBuyers").textContent = num(buyers); $("kBuyersSub").textContent = (src.kotra_buyers && src.kotra_buyers.countries ? src.kotra_buyers.countries + "개국" : "–");
      $("kSme").textContent = num(sme); $("kSmeSub").textContent = (src.global_sme && src.global_sme.countries ? src.global_sme.countries + "개국" : "–");
      $("kInq").textContent = num(inq); $("kKr").textContent = num(kr);
      $("barBuyers").textContent = num(buyers);
      $("buyersVer").textContent = buyers != null ? num(buyers) : "–";
      $("smeVer").textContent = sme != null ? num(sme) : "–";
      $("pill-buyers").className = "op-pill " + (buyers != null ? "ok" : "bad");
      $("pill-sme").className = "op-pill " + (sme != null ? "ok" : "bad");
      $("statStamp").textContent = db && db.generated_at ? "DB " + db.generated_at.slice(5, 16).replace("T", " ") : "–";
      if (!db && !stats) { /* noop */ }
    });
  }

  /* ── 이벤트 ── */
  function bind() {
    $("tenantSel").addEventListener("change", function (e) { try { localStorage.setItem(TKEY, e.target.value); } catch (er) {} var u = new URL(location.href); u.searchParams.set("tenant", e.target.value); location.href = u.toString(); });
    $("btnRefresh").addEventListener("click", loadLive);

    ["invNo", "invDate", "invCur", "shipper", "consignee", "incoterms", "pol", "pod", "mode"].forEach(function (id) {
      $(id).addEventListener("change", function () { updateTotals(); save(); updateRfq(); if ($("docPreview").getAttribute("data-built")) renderDoc(); });
      if ($(id).tagName === "INPUT" || $(id).tagName === "TEXTAREA") $(id).addEventListener("input", function () { updateTotals(); updateRfq(); });
    });

    $("itemsBox").addEventListener("input", function (e) {
      var row = e.target.closest("[data-row]"); if (!row) return;
      var i = Number(row.getAttribute("data-row")), f = e.target.getAttribute("data-f");
      if (!f) return;
      ST.items[i][f] = e.target.value;
      updateTotals(); renderHs(); updateRfq(); save();
      if ($("docPreview").getAttribute("data-built")) renderDoc();
    });
    $("itemsBox").addEventListener("click", function (e) {
      var d = e.target.getAttribute("data-delitem"); if (d == null) return;
      if (ST.items.length <= 1) { ST.items = defaultItems(); } else { ST.items.splice(Number(d), 1); }
      save(); renderItems(); if ($("docPreview").getAttribute("data-built")) renderDoc();
    });
    $("btnAddItem").addEventListener("click", function () {
      ST.items.push({ desc: "", hs: "", qty: "", unit: "", nw: "", gw: "", pkg: "" });
      save(); renderItems();
    });
    $("btnSampleItems").addEventListener("click", function () {
      ST.items = [
        { desc: "K-Beauty Serum 30ml (OEM)", hs: "3304.99", qty: "3000", unit: "4.20", nw: "180", gw: "240", pkg: "50" },
        { desc: "Moisturizing Cream 50ml", hs: "3304.99", qty: "2000", unit: "3.10", nw: "160", gw: "210", pkg: "40" }
      ];
      save(); renderItems();
    });
    $("hsBody").addEventListener("change", function (e) {
      var k = e.target.getAttribute("data-hsk"), c = e.target.getAttribute("data-hsc");
      if (!k || !c) return;
      ST.hsChecks[k] = ST.hsChecks[k] || {}; ST.hsChecks[k][c] = e.target.checked; save(); renderHs();
    });

    $("btnGenerate").addEventListener("click", generateDoc);
    $("btnPrint").addEventListener("click", printDoc);
    $("btnSaveHtml").addEventListener("click", saveHtml);
    $("btnSaveDoc").addEventListener("click", saveDoc);
    document.querySelectorAll(".tr-tab").forEach(function (b) {
      b.addEventListener("click", function () { ST.docTab = b.getAttribute("data-doctab"); save(); if ($("docPreview").getAttribute("data-built")) renderDoc(); else document.querySelectorAll(".tr-tab").forEach(function (x) { x.classList.toggle("on", x === b); }); });
    });
    $("savedList").addEventListener("click", function (e) {
      var del = e.target.getAttribute("data-deldoc");
      if (del) { ST.docs = ST.docs.filter(function (x) { return x.id !== del; }); save(); renderSaved(); if (e.stopPropagation) e.stopPropagation(); return; }
      var row = e.target.closest("[data-loaddoc]"); if (row) loadDoc(row.getAttribute("data-loaddoc"));
    });

    $("fwdBox").addEventListener("input", function (e) {
      var row = e.target.closest("[data-frow]"); if (!row) return;
      var i = Number(row.getAttribute("data-frow")), f = e.target.getAttribute("data-ff");
      if (!f || f === "total") return;
      ST.fwd[i][f] = e.target.value;
      save();
      if (f === "freight" || f === "extra") { renderFwd(); }
      else updateRfq();
    });
    $("fwdBox").addEventListener("click", function (e) {
      var d = e.target.getAttribute("data-delfwd"); if (d == null) return;
      ST.fwd.splice(Number(d), 1); save(); renderFwd();
    });
    $("btnAddFwd").addEventListener("click", function () {
      if (ST.fwd.length >= 6) { alert("비교표는 최대 6곳까지입니다 (권장 3~5곳)."); return; }
      ST.fwd.push({ name: "포워더 " + String.fromCharCode(65 + ST.fwd.length), freight: "", extra: "", days: "", valid: "", note: "" });
      save(); renderFwd();
    });
    $("btnFwdCsv").addEventListener("click", fwdCsv);
    $("btnFwdCopy").addEventListener("click", function (e) {
      var lines = ["포워더 | 운임 | 부대비용 | 총액 | 리드(일) | 유효기간"];
      ST.fwd.forEach(function (f) { var t = (Number(f.freight) || 0) + (Number(f.extra) || 0); lines.push([f.name, f.freight || "–", f.extra || "–", t || "–", f.days || "–", f.valid || "–"].join(" | ")); });
      copyText("[" + $("fRoute").value + " · " + $("fCargo").value + " · " + $("fInco").value + " · " + $("fCur").value + "]\n" + lines.join("\n"), e.target);
    });
    ["fRoute", "fCargo", "fInco", "fShip", "fCur"].forEach(function (id) { $(id).addEventListener("input", updateRfq); $(id).addEventListener("change", updateRfq); });
    $("btnCopyRfq").addEventListener("click", function (e) { copyText($("rfqPayload").textContent, e.target); });
  }

  function init() {
    renderTenant();
    writeHeader();
    $("fShip").value = today();
    if (!ST.docTab) ST.docTab = "ci";
    document.querySelectorAll(".tr-tab").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-doctab") === ST.docTab); });
    renderItems(); renderFwd(); renderSaved(); bind(); updateRfq();
    if (ST.header) { /* already written */ }
    loadLive();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
