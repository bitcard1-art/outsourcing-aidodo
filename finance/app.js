/* bpo.aidodo.kr/finance/ — 5번 재무 · 경리 · 정산 보조 자체 운영실
   실서버: api.aidodo.kr/v1/public/stats (참고 수치)
   로컬: 청구서·세금계산서 초안 · 입금 대조기(CSV/항목) · 미수금 · 월 마감 체크리스트 (위탁사별 localStorage)
   가드레일: 실제 이체·결제·세금계산서 전송·신고 제출 없음 — 사람 승인선만 안내. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var API = (new URLSearchParams(location.search).get("api") || "https://api.aidodo.kr").replace(/\/+$/, "");
  var TKEY = "bpo.ops.tenant";
  var TENANTS = {
    krsys: { label: "케이알시스", sub: "주식회사 케이알시스", supplier: "주식회사 케이알시스 (KRSYS Inc.)\n대표이사 이영도 · 사업자등록번호 214-87-82859\n경기도 용인특례시 기흥구 한보라2로 47-70\nTel 1544-7668 · godori@aidodo.kr" },
    aidodo: { label: "AIDODO", sub: "AIDODO 자사 운영", supplier: "AIDODO\n47-70, Hanbora 2-ro, Giheung-gu, Yongin-si, Gyeonggi-do 17082, Republic of Korea" },
    new: { label: "신규 위탁사", sub: "신규 위탁사 (로컬 워크벤치)", supplier: "" }
  };
  var tenant = (new URLSearchParams(location.search).get("tenant") || "").trim();
  if (!TENANTS[tenant]) { try { tenant = localStorage.getItem(TKEY) || ""; } catch (e) { tenant = ""; } }
  if (!TENANTS[tenant]) tenant = "krsys";
  var T = function () { return TENANTS[tenant] || TENANTS.krsys; };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v) { var n = Number(v); return isFinite(n) ? Math.round(n).toLocaleString("ko-KR") : "0"; }
  function pad(n) { return String(n).padStart(2, "0"); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function thisMonth() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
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

  /* ── 상태 ── */
  var SKEY = "bpo.finance.state." + tenant;
  var ST = { invoices: [], recon: null, close: {}, form: null, tab: "bill", unpaidMemo: {}, nextSeq: 1 };
  try { var sv = JSON.parse(localStorage.getItem(SKEY) || "null"); if (sv && typeof sv === "object") ST = Object.assign(ST, sv); } catch (e) {}
  if (!Array.isArray(ST.invoices)) ST.invoices = [];
  if (!ST.close) ST.close = {}; if (!ST.unpaidMemo) ST.unpaidMemo = {};
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(ST)); } catch (e) {} }

  function renderTenant() {
    $("tenantSel").innerHTML = Object.keys(TENANTS).map(function (k) { return '<option value="' + esc(k) + '"' + (k === tenant ? " selected" : "") + ">" + esc(TENANTS[k].label) + "</option>"; }).join("");
    $("tCrumb").textContent = T().label;
  }

  /* ── 청구서 폼 ── */
  function readForm() {
    var qty = Number($("itemQty").value) || 0, unit = Number($("itemUnit").value) || 0;
    var supply = Math.round(qty * unit), rate = Number($("vatRate").value) || 0, vat = Math.round(supply * rate / 100);
    return {
      supplier: $("supplier").value, buyerName: $("buyerName").value.trim(), buyerBiz: $("buyerBiz").value.trim(), buyerCeo: $("buyerCeo").value.trim(),
      buyerEmail: $("buyerEmail").value.trim(), issueDate: $("issueDate").value || today(), itemName: $("itemName").value.trim(),
      itemQty: qty, itemUnit: unit, vatRate: rate, bankAccount: $("bankAccount").value.trim(), memo: $("memo").value.trim(),
      supply: supply, vat: vat, total: supply + vat
    };
  }
  function writeForm() {
    var f = ST.form || {};
    $("supplier").value = f.supplier != null ? f.supplier : T().supplier;
    $("buyerName").value = f.buyerName || ""; $("buyerBiz").value = f.buyerBiz || ""; $("buyerCeo").value = f.buyerCeo || "";
    $("buyerEmail").value = f.buyerEmail || ""; $("issueDate").value = f.issueDate || today();
    $("itemName").value = f.itemName || ""; $("itemQty").value = f.itemQty != null ? f.itemQty : 1; $("itemUnit").value = f.itemUnit != null ? f.itemUnit : "";
    $("vatRate").value = String(f.vatRate != null ? f.vatRate : 10); $("bankAccount").value = f.bankAccount || ""; $("memo").value = f.memo || "";
    updateSums();
  }
  function updateSums() {
    var f = readForm();
    $("sumSupply").textContent = num(f.supply);
    $("sumVat").textContent = num(f.vat);
    $("sumVatSub").textContent = "세율 " + f.vatRate + "%";
    $("sumTotal").textContent = num(f.total);
    ST.form = f; save();
  }

  /* ── 문서 미리보기 ── */
  function billHtml(f) {
    return '<h3>청 구 서</h3><div class="sub">INVOICE · 초안(Draft) · ' + esc(f.issueDate) + "</div>" +
      '<div class="kv"><div class="box"><b>공급자 (Supplier)</b>' + esc(f.supplier).replace(/\n/g, "<br>") + '</div><div class="box"><b>공급받는자 (Buyer)</b>' +
      esc(f.buyerName || "(미입력)") + "<br>" + esc(f.buyerBiz || "사업자번호 –") + " · " + esc(f.buyerCeo || "대표자 –") + "<br>" + esc(f.buyerEmail || "") + "</div></div>" +
      '<table><thead><tr><th>품목</th><th class="ta-r">수량</th><th class="ta-r">단가 (원)</th><th class="ta-r">공급가액</th><th class="ta-r">부가세</th><th class="ta-r">합계</th></tr></thead><tbody>' +
      "<tr><td>" + esc(f.itemName || "–") + '</td><td class="ta-r">' + num(f.itemQty) + '</td><td class="ta-r">' + num(f.itemUnit) + '</td><td class="ta-r">' + num(f.supply) + '</td><td class="ta-r">' + num(f.vat) + '</td><td class="ta-r">' + num(f.total) + "</td></tr>" +
      '<tr class="total"><td colspan="3" class="ta-r">합계</td><td class="ta-r">' + num(f.supply) + '</td><td class="ta-r">' + num(f.vat) + '</td><td class="ta-r">' + num(f.total) + "</td></tr></tbody></table>" +
      '<table><tbody><tr><th>입금 계좌</th><td>' + esc(f.bankAccount || "– (담당자 확인)") + '</td><th>비고</th><td>' + esc(f.memo || "–") + "</td></tr></tbody></table>" +
      '<div class="sig">위 금액을 청구합니다. 이 문서는 운영팀이 만든 초안이며, 실제 발행·전송은 담당자 승인 후 진행됩니다.</div>';
  }
  function taxHtml(f) {
    var supLines = String(f.supplier || "").split(/\n/);
    var supName = (supLines[0] || "–").trim();
    var bizM = String(f.supplier || "").match(/\d{3}-\d{2}-\d{5}/);
    var ceoM = String(f.supplier || "").match(/대표이사\s*([^\n·]+)/);
    return '<h3>세금계산서 (초안)</h3><div class="sub">Draft · 국세청 전송 안 됨 · ' + esc(f.issueDate) + "</div>" +
      '<table><tbody><tr><th rowspan="3">공급자</th><th>등록번호</th><td>' + esc(bizM ? bizM[0] : "– (공급자 정보에 등록번호 없음)") + '</td><th rowspan="3">공급받는자</th><th>등록번호</th><td>' + esc(f.buyerBiz || "–") + "</td></tr>" +
      "<tr><th>상호</th><td>" + esc(supName) + "</td><th>상호</th><td>" + esc(f.buyerName || "–") + "</td></tr>" +
      "<tr><th>성명</th><td>" + esc(ceoM ? ceoM[1].trim() : "–") + "</td><th>성명</th><td>" + esc(f.buyerCeo || "–") + "</td></tr></tbody></table>" +
      '<table><thead><tr><th>작성일자</th><th>품목</th><th class="ta-r">수량</th><th class="ta-r">단가</th><th class="ta-r">공급가액</th><th class="ta-r">세액</th><th class="ta-r">비고</th></tr></thead><tbody>' +
      "<tr><td>" + esc(f.issueDate) + "</td><td>" + esc(f.itemName || "–") + '</td><td class="ta-r">' + num(f.itemQty) + '</td><td class="ta-r">' + num(f.itemUnit) + '</td><td class="ta-r">' + num(f.supply) + '</td><td class="ta-r">' + num(f.vat) + '</td><td class="ta-r">' + esc(f.memo || "") + "</td></tr>" +
      '<tr class="total"><td colspan="4" class="ta-r">합계</td><td class="ta-r">' + num(f.supply) + '</td><td class="ta-r">' + num(f.vat) + '</td><td class="ta-r">' + num(f.total) + "</td></tr></tbody></table>" +
      '<div class="sig">이 세금계산서는 <b>초안</b>입니다 — 국세청 홈택스 전송·발급번호 부여는 담당자가 승인 후 직접 처리합니다.</div>';
  }
  function renderPreview() {
    var f = readForm();
    $("finPreview").innerHTML = ST.tab === "tax" ? taxHtml(f) : billHtml(f);
    document.querySelectorAll(".fin-tab").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-ftab") === ST.tab); });
    $("formChip").textContent = (f.buyerName || "공급받는자 미입력") + " · " + num(f.total) + "원";
  }
  function printFin() {
    var f = readForm();
    var inner = ST.tab === "tax" ? taxHtml(f) : billHtml(f);
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc((f.buyerName || "청구서")) + '</title><style>' +
      'body{font-family:"Malgun Gothic",Arial,sans-serif;color:#111827;font-size:11.5px;line-height:1.5;margin:24px}h3{text-align:center;font-size:16px;margin:0 0 2px;letter-spacing:.04em}.sub{text-align:center;color:#6B7280;font-size:10.5px;margin-bottom:10px}' +
      'table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border:1px solid #94A3B8;padding:4px 6px;text-align:left;vertical-align:top}th{background:#F1F5F9;font-size:10px}.ta-r{text-align:right}.kv{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.box{border:1px solid #94A3B8;padding:6px 8px}.box b{display:block;font-size:10px;color:#475569}.sig{margin-top:14px;font-size:10.5px}.total{font-weight:800}' +
      '</style></head><body>' + inner + "</body></html>";
    var fr = document.createElement("iframe"); fr.style.position = "fixed"; fr.style.right = "0"; fr.style.bottom = "0"; fr.style.width = "0"; fr.style.height = "0"; fr.style.border = "0";
    document.body.appendChild(fr); var d = fr.contentWindow.document; d.open(); d.write(html); d.close();
    setTimeout(function () { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} setTimeout(function () { fr.remove(); }, 1500); }, 250);
  }
  function saveFinHtml() {
    var f = readForm();
    var inner = ST.tab === "tax" ? taxHtml(f) : billHtml(f);
    var html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>' + esc(f.buyerName || "청구서") + '</title><style>body{font-family:"Malgun Gothic",Arial,sans-serif;margin:24px;font-size:12px;line-height:1.5;color:#111827}table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border:1px solid #94A3B8;padding:4px 6px;text-align:left;vertical-align:top}th{background:#F1F5F9;font-size:10px}.ta-r{text-align:right}h3{text-align:center;font-size:16px;margin:0 0 2px}.sub{text-align:center;color:#6B7280;font-size:10.5px}.kv{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.box{border:1px solid #94A3B8;padding:6px 8px}.box b{display:block;font-size:10px;color:#475569}.sig{margin-top:14px;font-size:10.5px}.total{font-weight:800}</style></head><body>' + inner + "</body></html>";
    download("invoice-" + (f.buyerName || "draft") + "-" + f.issueDate + ".html", html, "text/html;charset=utf-8");
  }

  /* ── 청구 목록 ── */
  function invNoOf(date) {
    var d = (date || today()).replace(/-/g, "");
    return "INV-" + d + "-" + pad(Math.min(99, ST.nextSeq++));
  }
  function addInvoice() {
    var f = readForm();
    if (!f.buyerName) { $("buyerName").focus(); alert("공급받는자 상호를 입력하세요."); return; }
    if (!f.itemName || !f.total) { alert("품목과 단가를 입력하세요."); return; }
    var inv = Object.assign({}, f, { id: uid("inv"), no: invNoOf(f.issueDate), status: "발행대기", paid: 0, addedAt: new Date().toISOString() });
    ST.invoices.unshift(inv);
    save(); renderInvoices(); renderRecon(); renderUnpaid(); updateBars();
    $("formChip").textContent = "청구 목록에 추가됨 · " + inv.no;
  }
  function renderInvoices() {
    $("invCount").textContent = ST.invoices.length;
    $("invVer").textContent = ST.invoices.length + "건";
    $("pill-doc").className = "op-pill mid " + (ST.invoices.length ? "ok" : "");
    var tb = $("invBody");
    if (!ST.invoices.length) { tb.innerHTML = '<tr><td colspan="5"><div class="empty">청구를 추가하세요 — 예시 채우기로 바로 확인할 수 있습니다.</div></td></tr>'; return; }
    tb.innerHTML = ST.invoices.map(function (v) {
      var stc = v.status === "입금완료" ? "ok" : v.status === "발행완료" ? "info" : "warn";
      return "<tr><td class=\"mono\">" + esc(v.no) + "</td><td><b>" + esc(v.buyerName) + '</b><div class="hint">' + esc(v.itemName) + "</div></td>" +
        '<td class="ta-r mono"><b>' + num(v.total) + '</b></td><td><span class="chip ' + stc + '">' + esc(v.status) + "</span></td>" +
        '<td class="ta-r"><button class="btn btn-mini btn-x" type="button" data-delinv="' + esc(v.id) + '">삭제</button></td></tr>';
    }).join("");
  }

  /* ── 입금 대조 ── */
  function normName(s) { return String(s || "").replace(/주식회사|\(주\)|㈜|\s|-/g, "").toLowerCase(); }
  function parseAmount(v) { return Number(String(v || "").replace(/[^0-9.\-]/g, "")) || 0; }
  function parseDeposits(text) {
    var out = [], bad = 0;
    String(text || "").split(/\r?\n/).forEach(function (line) {
      var s = line.trim(); if (!s) return;
      var parts = s.indexOf("\t") >= 0 ? s.split("\t") : s.split(",");
      parts = parts.map(function (x) { return x.trim().replace(/^"|"$/g, ""); });
      if (/^(date|날짜|일자|입금일)$/i.test(parts[0] || "")) return; // header
      if (parts.length < 3) { bad++; return; }
      var date = parts[0] || "", name = parts[1] || "", amount = parseAmount(parts[2]), memo = parts.slice(3).join(" ") || "";
      if (!name || !amount) { bad++; return; }
      out.push({ id: uid("dep"), date: date, name: name, amount: amount, memo: memo });
    });
    return { list: out, bad: bad };
  }
  function runRecon() {
    var parsed = parseDeposits($("depTxt").value);
    var deps = parsed.list.map(function (d) { return Object.assign({ used: false }, d); });
    var results = [];
    var invs = ST.invoices.slice().reverse();
    invs.forEach(function (v) {
      if (v.paid >= v.total && v.total > 0) { results.push({ invId: v.id, no: v.no, buyer: v.buyerName, total: v.total, paid: v.paid, left: 0, verdict: "완납", depNames: [], depIds: [] }); return; }
      var remain = Math.max(0, v.total - (v.paid || 0));
      var bn = normName(v.buyerName);
      var nameHit = null, amountHit = null;
      for (var i = 0; i < deps.length; i++) {
        if (deps[i].used) continue;
        var dn = normName(deps[i].name);
        var sameName = bn && dn && (dn.indexOf(bn) >= 0 || bn.indexOf(dn) >= 0);
        if (sameName && !nameHit) nameHit = deps[i];
        if (deps[i].amount === remain && !amountHit) amountHit = deps[i];
        if (sameName && deps[i].amount === remain) { nameHit = deps[i]; break; }
      }
      var pick = null, verdict = "미입금", paidNow = 0, dirty = false;
      if (nameHit && nameHit.amount === remain) { pick = nameHit; verdict = "일치"; paidNow = nameHit.amount; nameHit.used = true; dirty = true; }
      else if (nameHit && nameHit.amount < remain) { pick = nameHit; verdict = "부분입금"; paidNow = nameHit.amount; nameHit.used = true; dirty = true; }
      else if (nameHit && nameHit.amount > remain) { pick = nameHit; verdict = "확인필요"; paidNow = remain; nameHit.used = true; dirty = true; }
      else if (amountHit && amountHit.amount === remain) { pick = amountHit; verdict = "확인필요"; paidNow = remain; amountHit.used = true; dirty = true; }
      var paidTotal = (v.paid || 0) + paidNow;
      results.push({ invId: v.id, no: v.no, buyer: v.buyerName, total: v.total, paid: paidTotal, paidNow: paidNow, left: Math.max(0, v.total - paidTotal), verdict: verdict, depNames: pick ? [pick.name + " " + num(pick.amount)] : [], depIds: pick ? [pick.id] : [] });
    });
    var unmatched = deps.filter(function (d) { return !d.used; });
    ST.recon = { results: results, unmatched: unmatched, bad: parsed.bad, at: new Date().toISOString(), depCount: deps.length };
    ST.form; save();
    renderRecon();
    renderUnpaid();
  }
  function renderRecon() {
    var rc = ST.recon;
    var tb = $("reconBody");
    if (!ST.invoices.length) {
      tb.innerHTML = '<tr><td colspan="7"><div class="empty">청구 목록에 항목을 추가하면 여기에 대조 결과가 표시됩니다.</div></td></tr>';
      ["rcBilled", "rcPaid", "rcLeft"].forEach(function (id) { $(id).textContent = "0"; }); $("rcMatched").textContent = "0";
      $("reconChip").textContent = "대조 전"; $("unmatchedBox").innerHTML = ""; updateBars(); return;
    }
    if (!rc) {
      var billed0 = ST.invoices.reduce(function (s, v) { return s + v.total; }, 0);
      var paid0 = ST.invoices.reduce(function (s, v) { return s + (v.paid || 0); }, 0);
      tb.innerHTML = '<tr><td colspan="7"><div class="empty">청구 <b>' + ST.invoices.length + '건</b> 준비됨 — 입금 내역을 붙여넣고 <b>대조 실행</b>을 누르세요.</div></td></tr>';
      $("rcBilled").textContent = num(billed0); $("rcPaid").textContent = num(paid0); $("rcMatched").textContent = "0"; $("rcLeft").textContent = num(Math.max(0, billed0 - paid0));
      $("reconChip").textContent = "대조 전"; $("unmatchedBox").innerHTML = ""; updateBars(); return;
    }
    var billed = 0, paidSum = 0, matched = 0, left = 0;
    tb.innerHTML = rc.results.map(function (r) {
      billed += r.total; paidSum += r.paid || 0; left += r.left || 0; if (r.verdict === "일치" || r.verdict === "완납") matched++;
      var vc = r.verdict === "일치" || r.verdict === "완납" ? "ok" : r.verdict === "부분입금" || r.verdict === "확인필요" ? "warn" : "bad";
      var act = r.left <= 0
        ? '<button class="btn btn-mini" type="button" data-resetinv="' + esc(r.invId) + '">되돌리기</button>'
        : '<button class="btn btn-mini btn-ok" type="button" data-paidinv="' + esc(r.invId) + '">입금완료 처리</button>';
      return "<tr><td class=\"mono\">" + esc(r.no) + "</td><td><b>" + esc(r.buyer) + "</b></td>" +
        '<td class="ta-r mono">' + num(r.total) + '</td><td class="ta-r mono">' + num(r.paid) + (r.depNames.length ? '<div class="hint">' + esc(r.depNames.join(", ")) + "</div>" : "") + "</td>" +
        '<td class="ta-r mono">' + num(r.left) + '</td><td><span class="chip ' + vc + '">' + esc(r.verdict) + '</span></td><td class="ta-r">' + act + "</td></tr>";
    }).join("");
    $("rcBilled").textContent = num(billed); $("rcPaid").textContent = num(paidSum); $("rcMatched").textContent = String(matched); $("rcLeft").textContent = num(left);
    $("reconChip").textContent = "대조 완료 · 입금 " + rc.depCount + "건" + (rc.bad ? " · 오류 " + rc.bad + "행" : "");
    var ub = rc.unmatched || [];
    $("unmatchedBox").innerHTML = ub.length
      ? '<div class="note warn" style="margin-top:8px"><b>미매칭 입금 ' + ub.length + "건</b> — " + ub.map(function (d) { return esc(d.date || "") + " " + esc(d.name) + " " + num(d.amount) + "원" + (d.memo ? " (" + esc(d.memo) + ")" : ""); }).join(" / ") + "</div>"
      : "";
    updateBars();
  }
  function setInvPaid(id, full) {
    var v = ST.invoices.filter(function (x) { return x.id === id; })[0]; if (!v) return;
    if (full) { v.paid = v.total; v.status = "입금완료"; }
    else { v.paid = 0; v.status = "발행대기"; }
    ST.recon = null; save(); renderInvoices(); renderRecon(); renderUnpaid();
  }

  /* ── 미수금 ── */
  function daysSince(dateStr) {
    var d = Date.parse(dateStr || ""); if (!isFinite(d)) return 0;
    return Math.max(0, Math.floor((Date.now() - d) / 86400000));
  }
  function renderUnpaid() {
    var unpaid = ST.invoices.map(function (v) {
      var paid = ST.recon ? (ST.recon.results.filter(function (r) { return r.invId === v.id; })[0] || {}).paid : (v.paid || 0);
      return { inv: v, paid: Math.min(v.total, paid || 0), left: Math.max(0, v.total - Math.min(v.total, paid || 0)) };
    }).filter(function (x) { return x.left > 0; });
    $("unpaidChip").textContent = unpaid.length + "건";
    var totalLeft = 0; unpaid.forEach(function (x) { totalLeft += x.left; });
    $("barUnpaid").textContent = num(totalLeft) + "원";
    $("barInv").textContent = ST.invoices.length;
    var tb = $("unpaidBody");
    if (!unpaid.length) { tb.innerHTML = '<tr><td colspan="7"><div class="empty">미수금이 없습니다.</div></td></tr>'; return; }
    tb.innerHTML = unpaid.map(function (x) {
      var v = x.inv, days = daysSince(v.issueDate), memo = ST.unpaidMemo[v.id] || "";
      var dc = days >= 30 ? "bad" : days >= 7 ? "warn" : "";
      return "<tr><td><b>" + esc(v.buyerName) + '</b><div class="hint">' + esc(v.buyerEmail || "") + "</div></td><td>" + esc(v.itemName) + "</td>" +
        '<td class="mono">' + esc(v.issueDate) + '</td><td class="ta-r mono"><b>' + num(x.left) + '</b>' + (x.paid ? '<div class="hint">부분 ' + num(x.paid) + "</div>" : "") + "</td>" +
        '<td><span class="chip ' + dc + '">' + days + "일</span></td>" +
        '<td><input class="in" style="height:28px;font-size:11.5px;min-width:120px" data-upmemo="' + esc(v.id) + '" value="' + esc(memo) + '" placeholder="조치 메모"></td>' +
        '<td class="ta-r"><button class="btn btn-mini" type="button" data-dunning="' + esc(v.id) + '">독촉 초안</button></td></tr>';
    }).join("");
  }

  /* ── 월 마감 체크리스트 ── */
  var CLOSE_ITEMS = [
    "매출·매입 증빙 수집 완료",
    "세금계산서 발행 내역 대조",
    "입금 내역 vs 청구 대조 완료",
    "미수금 리스트 · 연체 보고",
    "부가세 신고 일정·자료 확인 (제출은 세무대리인·담당자)",
    "원천세 · 4대보험 일정 확인",
    "경비 · 법인카드 증빙 정리",
    "대표 승인 및 마감 확정"
  ];
  function curClose() { var m = $("closeMonth").value || thisMonth(); if (!ST.close[m]) ST.close[m] = { checks: {}, memo: "" }; return ST.close[m]; }
  function renderClose() {
    var c = curClose();
    $("closeMemo").value = c.memo || "";
    var done = 0;
    $("closeList").innerHTML = CLOSE_ITEMS.map(function (label, i) {
      var on = !!c.checks[i]; if (on) done++;
      return '<label class="chk-item"><input type="checkbox" data-ci="' + i + '"' + (on ? " checked" : "") + "><span>" + esc(label) + "</span></label>";
    }).join("");
    var pct = Math.round(done / CLOSE_ITEMS.length * 100);
    $("closeChip").textContent = pct + "%"; $("barClose").textContent = pct + "%";
    $("closeBar").style.width = pct + "%";
    save();
  }

  /* ── 실서버 ── */
  function loadLive() {
    return fetchJSON(API + "/v1/public/stats", 12000).then(function (d) {
      if (!d || !d.ok) throw new Error("bad");
      $("pill-api").className = "op-pill ok"; $("apiVer").textContent = "v" + (d.api || "1"); $("barDot").className = "dot ok";
      $("kDir").textContent = num(d.directory && d.directory.total);
      $("kDirSub").textContent = "국내 " + num(d.directory && d.directory.domestic) + " · 해외 " + num(d.directory && d.directory.overseas);
      $("kStores").textContent = num(d.stores && d.stores.total);
      $("kStoresSub").textContent = "수집 오늘 " + num(d.mining && d.mining.today);
      $("statStamp").textContent = d.updated_at ? d.updated_at.slice(11, 16) + " UTC" : "–";
    }).catch(function () {
      $("pill-api").className = "op-pill bad"; $("apiVer").textContent = "확인 불가"; $("barDot").className = "dot bad";
      $("statStamp").textContent = "–";
    });
  }
  function updateBars() {
    $("barInv").textContent = ST.invoices.length;
    var left = ST.invoices.reduce(function (s, v) {
      var paid = ST.recon ? ((ST.recon.results.filter(function (r) { return r.invId === v.id; })[0] || {}).paid || 0) : (v.paid || 0);
      return s + Math.max(0, v.total - Math.min(v.total, paid));
    }, 0);
    $("barUnpaid").textContent = num(left) + "원";
    $("pill-doc").className = "op-pill mid " + (ST.invoices.length ? "ok" : "");
  }

  /* ── 이벤트 ── */
  function bind() {
    $("tenantSel").addEventListener("change", function (e) { try { localStorage.setItem(TKEY, e.target.value); } catch (er) {} var u = new URL(location.href); u.searchParams.set("tenant", e.target.value); location.href = u.toString(); });
    $("btnRefresh").addEventListener("click", loadLive);
    ["supplier", "buyerName", "buyerBiz", "buyerCeo", "buyerEmail", "issueDate", "itemName", "itemQty", "itemUnit", "vatRate", "bankAccount", "memo"].forEach(function (id) {
      $(id).addEventListener("input", function () { updateSums(); if ($("finPreview").getAttribute("data-built")) renderPreview(); });
      $(id).addEventListener("change", function () { updateSums(); });
    });
    $("btnBuild").addEventListener("click", function () { $("finPreview").setAttribute("data-built", "1"); renderPreview(); });
    $("btnAddInv").addEventListener("click", function () { $("finPreview").setAttribute("data-built", "1"); renderPreview(); addInvoice(); });
    $("btnPrint").addEventListener("click", printFin);
    $("btnSaveHtml").addEventListener("click", saveFinHtml);
    document.querySelectorAll(".fin-tab").forEach(function (b) {
      b.addEventListener("click", function () { ST.tab = b.getAttribute("data-ftab"); save(); if ($("finPreview").getAttribute("data-built")) renderPreview(); else document.querySelectorAll(".fin-tab").forEach(function (x) { x.classList.toggle("on", x === b); }); });
    });

    $("invBody").addEventListener("click", function (e) {
      var d = e.target.getAttribute("data-delinv"); if (!d) return;
      ST.invoices = ST.invoices.filter(function (v) { return v.id !== d; }); ST.recon = null; save(); renderInvoices(); renderRecon(); renderUnpaid(); updateBars();
    });
    $("btnClearInv").addEventListener("click", function () {
      if (!ST.invoices.length) return;
      if (!confirm("청구 목록을 비울까요?")) return;
      ST.invoices = []; ST.recon = null; save(); renderInvoices(); renderRecon(); renderUnpaid(); updateBars();
    });
    $("btnRecon").addEventListener("click", runRecon);
    $("btnDepSample").addEventListener("click", function () {
      var invs = ST.invoices.slice().reverse();
      var lines = [];
      invs.slice(0, 3).forEach(function (v, i) {
        var amt = i === 1 ? Math.round(v.total / 2 / 1000) * 1000 : v.total;
        lines.push(today() + "," + v.buyerName + "," + amt + (i === 1 ? ",부분 입금" : ",12월 운영비"));
      });
      if (!lines.length) lines = [today() + ",울주군청,10890000,12월 운영비"];
      $("depTxt").value = lines.join("\n");
    });
    $("btnSampleAll").addEventListener("click", function () {
      if (!ST.invoices.length) {
        var base = today();
        ST.invoices = [
          { id: uid("inv"), no: invNoOf(base), issueDate: base, supplier: $("supplier").value, buyerName: "울주군청", buyerBiz: "000-00-00001", buyerCeo: "군수", buyerEmail: "세정과", itemName: "2026년 12월 위탁 운영비", itemQty: 1, itemUnit: 9900000, vatRate: 10, supply: 9900000, vat: 990000, total: 10890000, bankAccount: "", memo: "12월분", status: "발행대기", paid: 0, addedAt: new Date().toISOString() },
          { id: uid("inv"), no: invNoOf(base), issueDate: base, supplier: $("supplier").value, buyerName: "광명시청", buyerBiz: "000-00-00002", buyerCeo: "시장", buyerEmail: "세정과", itemName: "2026년 12월 CS 위탁 운영비", itemQty: 1, itemUnit: 10800000, vatRate: 10, supply: 10800000, vat: 1080000, total: 11880000, bankAccount: "", memo: "12월분", status: "발행대기", paid: 0, addedAt: new Date().toISOString() }
        ];
        save(); renderInvoices();
      }
      var invs = ST.invoices.slice().reverse();
      $("depTxt").value = invs.slice(0, 2).map(function (v, i) { return today() + "," + v.buyerName + "," + (i === 0 ? v.total : Math.round(v.total / 2)) + (i === 0 ? ",12월 운영비" : ",부분 입금"); }).join("\n");
      runRecon();
      $("finPreview").setAttribute("data-built", "1"); renderPreview();
    });
    $("depFile").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var r = new FileReader(); r.onload = function () { $("depTxt").value = String(r.result || ""); }; r.readAsText(f, "utf-8");
    });
    $("reconBody").addEventListener("click", function (e) {
      var p = e.target.getAttribute("data-paidinv"); if (p) { setInvPaid(p, true); return; }
      var r = e.target.getAttribute("data-resetinv"); if (r) setInvPaid(r, false);
    });
    $("unpaidBody").addEventListener("input", function (e) {
      var id = e.target.getAttribute("data-upmemo"); if (!id) return;
      ST.unpaidMemo[id] = e.target.value; save();
    });
    $("unpaidBody").addEventListener("click", function (e) {
      var id = e.target.getAttribute("data-dunning"); if (!id) return;
      var v = ST.invoices.filter(function (x) { return x.id === id; })[0]; if (!v) return;
      var body = "[입금 안내] " + v.buyerName + " 담당자님,\n\n" + v.itemName + " 청구서(" + v.no + ", 발행일 " + v.issueDate + ") 합계 " + num(v.total) + "원의 입금 확인이 아직 되지 않아 안내드립니다.\n입금 확인 후 회신 부탁드립니다.\n\n" + T().sub;
      copyText(body, e.target);
    });
    $("closeMonth").addEventListener("change", renderClose);
    $("closeList").addEventListener("change", function (e) {
      var i = e.target.getAttribute("data-ci"); if (i == null) return;
      var c = curClose(); c.checks[i] = e.target.checked; renderClose();
    });
    $("closeMemo").addEventListener("input", function () { var c = curClose(); c.memo = $("closeMemo").value; save(); });
    $("btnCloseCopy").addEventListener("click", function (e) {
      var c = curClose();
      var txt = "[" + $("closeMonth").value + " 월 마감 체크리스트 · " + T().label + "]\n" + CLOSE_ITEMS.map(function (l, i) { return (c.checks[i] ? "☑ " : "☐ ") + l; }).join("\n") + (c.memo ? "\n\n메모: " + c.memo : "");
      copyText(txt, e.target);
    });
  }

  function init() {
    renderTenant();
    if (!ST.form) ST.form = null;
    writeForm();
    $("closeMonth").value = thisMonth();
    renderInvoices(); renderRecon(); renderUnpaid(); renderClose(); bind(); updateBars(); loadLive();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
