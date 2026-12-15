/* EDC 파일럿 워크스페이스 — bpo.aidodo.kr/edc/
   프런트엔드 샌드박스: 업로드 원문은 브라우저 밖으로 나가지 않는다(요청 없음).
   판정 규칙은 work/bpo-voice-adapter/templates/edc-duplicate-hold.ko.json v1.0.0 을 옮겼다. */
(function () {
  "use strict";

  var EN = window.EDC_EN || {};
  var KO = {};
  var PH_KO = {};
  var cur = "ko";

  var i18nNodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n]"));
  i18nNodes.forEach(function (el) { KO[el.getAttribute("data-i18n")] = el.innerHTML; });
  var phNodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n-ph]"));
  phNodes.forEach(function (el) { PH_KO[el.getAttribute("data-i18n-ph")] = el.getAttribute("placeholder") || ""; });

  var titleEl = document.title;
  var descEl = document.querySelector('meta[name="description"]');
  var koDesc = descEl ? descEl.getAttribute("content") : "";

  function L(ko, en) { return cur === "en" && en ? en : ko; }
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }
  function nf(n) { return Number(n).toLocaleString(cur === "en" ? "en-US" : "ko-KR"); }
  function won(n) { return cur === "en" ? "KRW " + nf(n) : nf(n) + "원"; }

  /* ---------------- i18n ---------------- */
  function apply(lang) {
    cur = lang === "en" ? "en" : "ko";
    var dict = cur === "en" ? EN : KO;
    i18nNodes.forEach(function (n) {
      var k = n.getAttribute("data-i18n");
      var v = Object.prototype.hasOwnProperty.call(dict, k) ? dict[k] : KO[k];
      if (typeof v === "string") n.innerHTML = v;
    });
    phNodes.forEach(function (n) {
      var k = n.getAttribute("data-i18n-ph");
      var v = cur === "en" && typeof EN[k] === "string" ? EN[k] : PH_KO[k];
      if (typeof v === "string") n.setAttribute("placeholder", v);
    });
    document.documentElement.setAttribute("lang", cur);
    document.title = cur === "en" && EN.edcMetaTitle ? EN.edcMetaTitle : titleEl;
    if (descEl) descEl.setAttribute("content", cur === "en" && EN.edcMetaDesc ? EN.edcMetaDesc : koDesc);
    var sel = document.querySelector("[data-lang-select]");
    if (sel) sel.value = cur;
    var code = document.querySelector("[data-lang-code]");
    if (code) code.textContent = cur.toUpperCase();
    try { localStorage.setItem("aidodo-bpo-lang", cur); } catch (e) {}

    renderCases();
    if (upload.rows.length) renderUpload();
    renderCall();
    renderQueue();
  }

  var langSel = document.querySelector("[data-lang-select]");
  if (langSel) langSel.addEventListener("change", function () { apply(langSel.value); });

  /* ---------------- 날짜 · 시간 ---------------- */
  function kstNow() {
    try { return new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" })); }
    catch (e) { return new Date(); }
  }
  function hhmmOf(d) { return pad2(d.getHours()) + ":" + pad2(d.getMinutes()); }
  var DOW_KO = ["일", "월", "화", "수", "목", "금", "토"];
  var DOW_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function parseDT(s) {
    if (!s) return null;
    var t = String(s).trim();
    var m = t.match(/(\d{4})[-.\/]?(\d{2})[-.\/]?(\d{2})[ T]*(\d{1,2})?:?(\d{2})?:?(\d{2})?/);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], hh = +(m[4] || 0), mi = +(m[5] || 0), ss = +(m[6] || 0);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var dt = new Date(y, mo - 1, d, hh, mi, ss);
    return { d: dt, y: y, m: mo, day: d, hh: hh, mi: mi, ss: ss, min: hh * 60 + mi };
  }
  function dtText(p) {
    if (!p) return "";
    return pad2(p.m) + "-" + pad2(p.day) + " " + pad2(p.hh) + ":" + pad2(p.mi);
  }
  function dateWords(p) {
    if (!p) return "";
    var now = kstNow();
    var yest = new Date(now.getTime() - 86400000);
    var isY = yest.getFullYear() === p.y && yest.getMonth() + 1 === p.m && yest.getDate() === p.day;
    var base = p.m + L("월 ", "/") + p.day + L("일", "");
    if (cur === "en") return base;
    return base + (isY ? "(어제)" : "");
  }
  function nextBizDay() {
    var d = kstNow();
    d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return d;
  }
  function bizDayText() {
    var d = nextBizDay();
    var dow = cur === "en" ? DOW_EN[d.getDay()] : DOW_KO[d.getDay()];
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) +
      (cur === "en" ? " (" + dow + ")" : "(" + dow + ")") + " 09:00";
  }

  /* ---------------- 발신 시간대 가드 ---------------- */
  var WINDOWS = {
    restaurant: [["09:00", "11:00"], ["15:00", "20:00"]],
    cafe: [["09:00", "11:00"], ["15:00", "20:00"]],
    bar: [["16:00", "21:00"]],
    karaoke: [["16:00", "21:00"]],
    retail: [["10:00", "20:00"]],
    etc: [["09:00", "20:00"]]
  };
  var BIZ_LABEL = {
    restaurant: ["음식점", "Restaurant"],
    cafe: ["카페", "Café"],
    bar: ["주점", "Bar"],
    karaoke: ["노래방", "Karaoke"],
    retail: ["소매·편의점", "Retail"],
    etc: ["기타", "Other"]
  };
  function bizLabel(t) { var b = BIZ_LABEL[t] || BIZ_LABEL.etc; return L(b[0], b[1]); }
  function windowText(t) {
    var w = WINDOWS[t] || WINDOWS.etc;
    return w.map(function (x) { return x[0] + "–" + x[1]; }).join(" · ");
  }
  function checkWindow(t, hhmm) {
    if (hhmm >= "21:00" || hhmm < "08:00") {
      return { ok: false, why: "quiet", next: "09:00" };
    }
    var w = WINDOWS[t] || WINDOWS.etc;
    for (var i = 0; i < w.length; i++) {
      if (hhmm >= w[i][0] && hhmm < w[i][1]) return { ok: true, win: w[i] };
    }
    var next = null;
    for (var j = 0; j < w.length; j++) {
      if (w[j][0] > hhmm) { next = w[j][0]; break; }
    }
    return { ok: false, why: "window", next: next || w[0][0] };
  }

  /* ---------------- 시나리오 ---------------- */
  var CASES = [
    {
      id: "A", business: "(주)한강숯불갈비", bizNo: "123-45-67890", card: "신한카드",
      cardNo: "5310-1234-5678-9012", amount: 38000, count: 2, bizType: "restaurant",
      approval: "2026-12-12 19:42", callAt: "19:50", phone: "010-2345-6789",
      t: ["정상거래 확인", "Genuine transaction"],
      d: ["두 건 모두 정상이라고 답하는 경우 — 보류해제 후 D+1 매입전송.", "The owner confirms both are genuine — hold released, purchase submitted D+1."]
    },
    {
      id: "B", business: "우리동네편의점", bizNo: "987-65-43210", card: "국민카드",
      cardNo: "4021-7788-1122-3344", amount: 26000, count: 2, bizType: "retail",
      approval: "2026-12-11 15:12", callAt: "14:20", phone: "010-9876-5432",
      t: ["실제 중복 무효", "Real duplicate, invalid"],
      d: ["1건만 정상이라고 답하는 경우 — 필수 3문항 뒤 승인 대기에 멈춥니다.", "The owner says only one was genuine — three required questions, then it waits for approval."]
    },
    {
      id: "C", business: "별밤포차", bizNo: "555-12-34567", card: "현대카드",
      cardNo: "3610-1234-5678-9999", amount: 45000, count: 3, bizType: "bar",
      approval: "2026-12-12 21:30", callAt: "16:40", phone: "010-5555-1212",
      t: ["모호 · 거절", "Unclear or refused"],
      d: ["3건 · 기억이 안 난다거나 확인을 거절하는 경우 — 상담사 인계.", "Three items · the owner does not remember or refuses — handed to an agent."]
    },
    {
      id: "D", business: "맛나분식", bizNo: "246-81-35791", card: "삼성카드",
      cardNo: "5412-8899-0011-2233", amount: 21000, count: 2, bizType: "restaurant",
      approval: "2026-12-12 11:58", callAt: "12:10", phone: "010-7777-8899",
      t: ["음식점 12시 차단", "Restaurant at 12:00 blocked"],
      d: ["음식점에 12시 10분 발신 — 11~15시 혼잡 회피 가드가 막습니다.", "Calling a restaurant at 12:10 — the 11:00–15:00 rush guard stops it."]
    }
  ];

  /* ---------------- 상태 ---------------- */
  var upload = { rows: [], mapped: [], fileName: "", cardRule: true };
  var call = {
    c: null, status: "idle", step: 0, phase: "", lines: [], tr: [],
    verdict: null, name: "", reason: "", checks: null, blocked: null
  };
  var queue = [];
  var CASE_LABELS = ["① AI 고지", "② 가맹점 확인", "③ 통화 가능", "④ 거래 고지", "⑤ 응답 판정", "⑥ 종료"];
  var CASE_LABELS_EN = ["① AI notice", "② Merchant", "③ Available", "④ Transaction", "⑤ Verdict", "⑥ Close"];

  /* ================= ① 업로드 · 파싱 · 마스킹 ================= */
  var SYN = {
    dt: ["승인일시", "거래일시", "승인일자", "승인시간", "거래일자", "일시", "승인dt", "datetime"],
    merchant: ["가맹점명", "가맹점", "상호", "가맹점이름", "가맹점명칭", "merchant"],
    bizNo: ["가맹점번호", "가맹번호", "사업자번호", "가맹점no", "가맹점번"],
    card: ["카드사", "카드종류", "발급사", "카드브랜드", "card"],
    cardNo: ["카드번호", "카드no", "카드번"],
    amount: ["승인금액", "거래금액", "금액", "승인액", "amount"],
    bizType: ["업종", "업태", "업종명", "업종구분", "biztype"],
    phone: ["연락처", "전화번호", "휴대전화", "핸드폰", "대표전화", "전화", "휴대폰", "phone"],
    txid: ["거래id", "거래번호", "승인번호", "거래고유번호", "거래키", "txid"]
  };
  function normHeader(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/\s|_|\(|\)|\[|\]|·|-/g, "");
  }
  function splitLine(line, delim) {
    var out = [], buf = "", q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (q) {
        if (ch === '"') {
          if (line[i + 1] === '"') { buf += '"'; i++; } else q = false;
        } else buf += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { out.push(buf); buf = ""; }
      else buf += ch;
    }
    out.push(buf);
    return out;
  }
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    var lines = text.split("\n").filter(function (l) { return l.trim() !== ""; });
    if (!lines.length) return { cells: [], delim: "," };
    var first = lines[0];
    var dCount = (first.match(/,/g) || []).length;
    var tCount = (first.match(/\t/g) || []).length;
    var sCount = (first.match(/;/g) || []).length;
    var delim = tCount > dCount && tCount >= sCount ? "\t" : (sCount > dCount ? ";" : ",");
    var cells = lines.map(function (l) { return splitLine(l, delim).map(function (c) { return c.trim(); }); });
    return { cells: cells, delim: delim };
  }
  function mapColumns(header) {
    var map = {}, used = {}, ignored = [];
    function tryKey(field) {
      for (var i = 0; i < header.length; i++) {
        if (used[i]) continue;
        var h = normHeader(header[i]);
        if (!h) continue;
        for (var j = 0; j < SYN[field].length; j++) {
          var s = normHeader(SYN[field][j]);
          if (h === s || h.indexOf(s) === 0 || s.indexOf(h) === 0) { used[i] = 1; map[field] = i; return true; }
        }
      }
      return false;
    }
    ["dt", "merchant", "bizNo", "card", "cardNo", "amount", "bizType", "phone", "txid"].forEach(tryKey);
    header.forEach(function (h, i) { if (!used[i] && h) ignored.push(h); });
    return { map: map, ignored: ignored, header: header };
  }
  function toNum(s) {
    var n = String(s == null ? "" : s).replace(/[^\d.-]/g, "");
    var v = parseFloat(n);
    return isFinite(v) ? v : 0;
  }
  function bizTypeOf(s) {
    var t = String(s || "");
    if (/음식|식당|분식|갈비|레스토랑|restaurant/i.test(t)) return "restaurant";
    if (/카페|커피|디저트|cafe/i.test(t)) return "cafe";
    if (/주점|호프|술집|포차|바|bar|pub/i.test(t)) return "bar";
    if (/노래|karaoke/i.test(t)) return "karaoke";
    if (/소매|편의|마트|판매|零售|retail/i.test(t)) return "retail";
    return "etc";
  }
  function isKB(card) { return /국민|KB/i.test(String(card || "")); }

  /* 받침에 따라 조사를 고른다 — '(주)한강숯불갈비' + 가/이 */
  function josa(word, withB, withoutB) {
    var s = String(word || "").replace(/[\s)]+$/, "");
    if (!s) return withoutB;
    var code = s.charCodeAt(s.length - 1);
    if (code < 0xac00 || code > 0xd7a3) return withoutB;
    return ((code - 0xac00) % 28) ? withB : withoutB;
  }

  function buildRow(cells, map, header) {
    function g(f) { var i = map[f]; return i == null ? "" : (cells[i] == null ? "" : String(cells[i]).trim()); }
    if (!header.length) {
      var pos = ["dt", "merchant", "bizNo", "card", "cardNo", "amount", "bizType", "phone", "txid"];
      var o = {};
      pos.forEach(function (f, i) { if (cells[i] != null) o[f] = String(cells[i]).trim(); });
      return {
        raw: o, merchant: o.merchant || "", bizNo: o.bizNo || "", card: o.card || "",
        cardNo: o.cardNo || "", amount: toNum(o.amount), bizType: bizTypeOf(o.bizType),
        bizTypeRaw: o.bizType || "", phone: o.phone || "", txid: o.txid || "", dt: parseDT(o.dt)
      };
    }
    return {
      merchant: g("merchant"), bizNo: g("bizNo"), card: g("card"), cardNo: g("cardNo"),
      amount: toNum(g("amount")), bizType: bizTypeOf(g("bizType")), bizTypeRaw: g("bizType"),
      phone: g("phone"), txid: g("txid"), dt: parseDT(g("dt"))
    };
  }
  function looksNumeric(rowText) {
    var t = rowText.replace(/[\s,.\-:"']/g, "");
    return /^\d+$/.test(t);
  }

  function evaluate(rows, cardRule) {
    var groups = {};
    rows.forEach(function (r, i) {
      r.i = i;
      r.hold = false; r.why = ""; r.pair = "";
      var key = (r.bizNo || r.merchant) + "|" + r.cardNo + "|" + r.amount;
      (groups[key] = groups[key] || []).push(r);
    });
    var holdCount = 0, groupCount = 0;
    Object.keys(groups).forEach(function (k) {
      var g = groups[k].slice();
      var kb = isKB(g[0].card) && cardRule;
      var amtOver = kb ? 20000 : 10000;
      var gapMax = kb ? 30 : 60;
      var amtPass = g[0].amount > amtOver;
      groupCount++;
      var timed = g.filter(function (r) { return r.dt; }).sort(function (a, b) { return a.dt.d - b.dt.d; });
      timed.forEach(function (r, j) {
        if (j === 0) { r.gap = null; return; }
        r.gap = Math.round((r.dt.d - timed[j - 1].dt.d) / 1000);
      });
      var pairs = [];
      for (var i = 0; i + 1 < timed.length; i++) {
        var a = timed[i], b = timed[i + 1];
        var gap = Math.round((b.dt.d - a.dt.d) / 1000);
        pairs.push({ a: a, b: b, gap: gap, ok: gap <= gapMax && gap >= 0 });
      }
      var anyOk = pairs.some(function (p) { return p.ok; });
      g.forEach(function (r) {
        if (!r.dt) { r.why = L("승인일시 형식 확인 필요", "Check the approval-time format"); return; }
        if (!amtPass) {
          r.why = (kb && cardRule)
            ? L("국민카드 기준 미달 (" + nf(r.amount) + "원 ≤ 20,000원)", "Below the KB card rule (" + nf(r.amount) + " ≤ 20,000)")
            : L("금액 기준 미달 (" + nf(r.amount) + "원 ≤ 10,000원)", "Below the amount rule (" + nf(r.amount) + " ≤ 10,000)");
          return;
        }
        if (g.length < 2) { r.why = L("동일 가맹점·카드·금액 2건 없음", "No matching second transaction"); return; }
        if (anyOk) {
          var hit = pairs.filter(function (p) { return p.ok; })[0];
          r.hold = true;
          r.why = L("동일 가맹점·카드·금액", "Same merchant · card · amount") + " · " +
            gapMax + L("초 이내", "s or less");
          r.pair = (hit.a.i + 1) + "↔" + (hit.b.i + 1) + " " + hit.gap + L("초 간격", "s apart");
          return;
        }
        var minGap = pairs.length ? Math.min.apply(null, pairs.map(function (p) { return p.gap; })) : null;
        r.why = minGap != null
          ? L("거래 간격 초과 (" + minGap + "초 > " + gapMax + "초)", "Interval too long (" + minGap + "s > " + gapMax + "s)")
          : L("시각 비교 불가", "Cannot compare times");
      });
      if (anyOk) holdCount += g.filter(function (r) { return r.hold; }).length;
    });
    return { hold: holdCount, groups: groupCount };
  }

  function maskRows(rows) {
    var mSeq = {}, tSeq = {}, mi = 0, ti = 0;
    return rows.map(function (r) {
      var mk = r.bizNo || r.merchant || "_";
      if (!mSeq[mk]) mSeq[mk] = ++mi;
      if (!tSeq[r.txid]) tSeq[r.txid] = ++ti;
      var digits = String(r.phone || "").replace(/\D/g, "");
      var phone = digits.length >= 9
        ? "[연락처-" + digits.slice(0, 3) + "-****-" + digits.slice(-4) + "]"
        : (r.phone ? "[연락처-****]" : "");
      var cd = String(r.cardNo || "").replace(/\D/g, "");
      var card = cd.length >= 4 ? "****-****-****-" + cd.slice(-4) : (r.cardNo ? "****" : "");
      return {
        merchant: "[가맹점-" + String(mSeq[mk]).padStart(3, "0") + "]",
        bizNo: "[가맹점번호-" + String(mSeq[mk]).padStart(3, "0") + "]",
        card: r.card, cardNo: card, phone: phone,
        txid: r.txid ? "[거래-" + String(tSeq[r.txid]).padStart(3, "0") + "]" : "",
        amount: r.amount, bizType: r.bizType, dt: r.dt
      };
    });
  }

  function upErr(msg) {
    var e = $("upErr");
    if (!e) return;
    e.textContent = msg || "";
    e.classList.toggle("show", !!msg);
  }

  function renderUpload() {
    var res = $("upResult"), mapOut = $("mapOut"), stats = $("upStats");
    if (!res) return;
    res.hidden = false;

    /* 컬럼 매핑 */
    mapOut.innerHTML = "";
    var names = {
      dt: ["승인일시", "Time"], merchant: ["가맹점명", "Merchant"], bizNo: ["가맹점번호", "Merchant no."],
      card: ["카드사", "Card"], cardNo: ["카드번호", "Card no."], amount: ["승인금액", "Amount"],
      bizType: ["업종", "Business"], phone: ["연락처", "Phone"], txid: ["거래ID", "Tx ID"]
    };
    var mappedNames = upload.mappedNames || {};
    Object.keys(upload.mapped || {}).forEach(function (f) {
      var c = el("span", "chip");
      c.innerHTML = "<b>" + L(names[f][0], names[f][1]) + "</b> ← " + esc(mappedNames[f] || "");
      mapOut.appendChild(c);
    });
    (upload.ignored || []).forEach(function (h) {
      var c = el("span", "chip ign", L("무시: ", "ignored: ") + h);
      mapOut.appendChild(c);
    });

    var ev = evaluate(upload.rows, upload.cardRule);
    stats.innerHTML = "";
    [
      L(nf(upload.rows.length) + "건", nf(upload.rows.length) + " rows"),
      L("가맹점 " + nf(ev.groups) + "곳", nf(ev.groups) + " merchants"),
      L("보류 대상 " + nf(ev.hold) + "건", nf(ev.hold) + " to hold"),
      L("제외 " + nf(upload.rows.length - ev.hold) + "건", nf(upload.rows.length - ev.hold) + " excluded")
    ].forEach(function (t, i) {
      var s = el("span", i === 2 && ev.hold > 0 ? "hot" : "", t);
      stats.appendChild(s);
    });

    var masked = maskRows(upload.rows);

    /* 1) 선정 기준 판정 표 */
    var heads = ["#", L("가맹점", "Merchant"), L("카드사", "Card"), L("카드(뒤4)", "Card (last4)"),
      L("금액", "Amount"), L("승인일시", "Approved"), L("간격", "Interval"), L("판정", "Verdict")];
    var t = $("verdictTbl");
    t.innerHTML = "";
    var thead = el("thead"), trh = el("tr");
    heads.forEach(function (h) { trh.appendChild(el("th", "", h)); });
    thead.appendChild(trh); t.appendChild(thead);
    var tbody = el("tbody");
    upload.rows.forEach(function (r, i) {
      var tr = el("tr");
      function td(v, cls) {
        var c = el("td", cls || "", "");
        c.innerHTML = v;
        tr.appendChild(c);
        return c;
      }
      td(String(i + 1), "mono");
      td(esc(r.merchant));
      td(esc(r.card));
      td(esc(masked[i].cardNo), "mono");
      td(won(r.amount));
      td(r.dt ? dtText(r.dt) : "—", "mono");
      td(r.gap != null ? r.gap + L("초", "s") : "—", "mono");
      if (r.hold) {
        td("<b>" + L("보류 대상", "Hold") + "</b>" +
          (r.pair ? "<span class='why'>" + esc(r.pair) + "</span>" : "") +
          "<span class='why'>" + windowText(r.bizType) + " " + L("발신", "call") + "</span>" +
          "<button type='button' class='jump-sim' data-row='" + i + "'>" + L("이 건으로 상담", "Call this one") + "</button>", "hold");
      } else {
        td("<b>" + L("제외", "Excluded") + "</b>" + (r.why ? "<span class='why'>" + esc(r.why) + "</span>" : ""), "skip");
      }
      Array.prototype.forEach.call(tr.children, function (c, j) { c.setAttribute("data-label", heads[j]); });
      tbody.appendChild(tr);
    });
    t.appendChild(tbody);

    /* 2) 마스킹 비교 카드 (레코드별 원문 | 마스킹 나란히) */
    var grid = $("maskGrid");
    grid.innerHTML = "";
    upload.rows.forEach(function (r, i) {
      var m = masked[i];
      var card = el("article", "mask-card");
      var h = el("div", "mc-head");
      h.appendChild(el("span", "mc-no", String(i + 1)));
      h.appendChild(el("b", "", m.merchant));
      h.appendChild(el("span", "mc-orig", r.merchant));
      card.appendChild(h);

      var rows = [
        [L("가맹점명", "Merchant"), r.merchant, m.merchant],
        [L("가맹점번호", "Merchant no."), r.bizNo, m.bizNo],
        [L("카드번호", "Card no."), r.cardNo, m.cardNo],
        [L("연락처", "Phone"), r.phone, m.phone],
        [L("거래ID", "Tx ID"), r.txid, m.txid]
      ];
      var tbl = el("table", "mc-tbl");
      var htr = el("tr");
      [L("필드", "Field"), L("원문", "Original"), L("마스킹", "Masked")].forEach(function (x, j) {
        var th = el("th", j === 2 ? "mk" : "", x);
        htr.appendChild(th);
      });
      tbl.appendChild(htr);
      rows.forEach(function (row) {
        if (!row[1] && !row[2]) return;
        var tr = el("tr");
        tr.appendChild(el("th", "", row[0]));
        tr.appendChild(el("td", "mono", row[1] || "—"));
        tr.appendChild(el("td", "mono mk", row[2] || "—"));
        tbl.appendChild(tr);
      });
      card.appendChild(tbl);
      var keep = el("p", "mc-keep");
      keep.innerHTML = "<b>" + L("유지", "Kept") + "</b> " + esc(won(r.amount)) + " · " +
        esc(bizLabel(r.bizType)) + " · " + (r.dt ? esc(dtText(r.dt)) : "—");
      card.appendChild(keep);
      grid.appendChild(card);
    });

    /* 페이로드 */
    var payload = {
      purpose: "duplicate_hold_check",
      script: "edc-duplicate-hold.ko v1.0.0",
      criteria: {
        common: { gapSec: 60, amountOver: 10000 },
        cardRule: { card: "KB", gapSec: 30, amountOver: 20000, applied: !!upload.cardRule }
      },
      masking: {
        merchant: "[가맹점-NNN]", merchantNo: "[가맹점번호-NNN]",
        phone: "prefix + last4", cardNo: "last4 only", txid: "[거래-NNN]",
        kept: ["amount", "businessType", "approvedAt"]
      },
      records: masked.map(function (m, i) {
        return {
          merchant: m.merchant, merchant_no: m.bizNo,
          card: m.card, card_no: m.cardNo, amount: m.amount,
          approved_at: m.dt ? (m.dt.y + "-" + pad2(m.dt.m) + "-" + pad2(m.dt.day) + " " + pad2(m.dt.hh) + ":" + pad2(m.dt.mi) + ":" + pad2(m.dt.ss)) : null,
          business_type: m.bizType, phone: m.phone, tx_id: m.txid,
          local_verdict: upload.rows[i].hold ? "hold" : "excluded"
        };
      })
    };
    var pre = $("payloadPre");
    if (pre) pre.textContent = JSON.stringify(payload, null, 2);

    Array.prototype.forEach.call(t.querySelectorAll("button.jump-sim"), function (b) {
      b.addEventListener("click", function () {
        var i = +b.getAttribute("data-row");
        startUploadCase(upload.rows[i]);
      });
    });
  }

  function ingest(cells, fileName) {
    if (!cells.length) {
      upErr(L("읽을 수 있는 행이 없습니다. CSV 또는 탭 구분 텍스트인지 확인하십시오.", "No readable rows. Check that it is CSV or tab-separated text."));
      return false;
    }
    var first = cells[0];
    var mp0 = mapColumns(first);
    var strong = Object.keys(mp0.map).length >= 3;
    var dataish = first.filter(function (c) { return parseDT(c) || /^\d[\d,\-\/.]{4,}$/.test(String(c).trim()); }).length >= 2;
    var isHeader = strong || !dataish;
    var header = isHeader ? first : [];
    var mp = isHeader ? mp0 : { map: {}, ignored: [], header: [] };
    if (isHeader && !strong) mp = { map: {}, ignored: first, header: [] };
    var body = isHeader ? cells.slice(1) : cells;
    var dataRows = body.slice(0, 200);
    upload.rows = dataRows.map(function (r) { return buildRow(r, mp.map, mp.header); })
      .filter(function (r) { return r.merchant || r.cardNo || r.amount; });
    upload.mapped = mp.map;
    upload.mappedNames = {};
    Object.keys(mp.map).forEach(function (f) { upload.mappedNames[f] = header[mp.map[f]]; });
    upload.ignored = mp.ignored;
    upload.fileName = fileName || "";
    if (!upload.rows.length) {
      upErr(L("가맹점·카드·금액 열을 찾지 못했습니다. 첫 줄에 열 이름이 있는지 확인하십시오.", "Could not find merchant, card or amount columns. Check the header row."));
      return false;
    }
    upErr("");
    renderUpload();
    if (body.length > 200) upErr(L("200행까지만 표시합니다.", "Only the first 200 rows are shown."));
    return true;
  }

  function readFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { upErr(L("5MB를 넘는 파일입니다.", "The file is larger than 5 MB.")); return; }
    var fr = new FileReader();
    fr.onload = function () {
      var parsed = parseCSV(String(fr.result || ""));
      ingest(parsed.cells, file.name);
    };
    fr.onerror = function () { upErr(L("파일을 읽지 못했습니다.", "Could not read the file.")); };
    fr.readAsText(file, "UTF-8");
  }

  var dz = $("dropZone"), fi = $("fileInput");
  if (dz && fi) {
    dz.addEventListener("click", function () { fi.click(); });
    dz.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); }
    });
    fi.addEventListener("change", function () { readFile(fi.files && fi.files[0]); fi.value = ""; });
    ["dragenter", "dragover"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add("is-over"); });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove("is-over"); });
    });
    dz.addEventListener("drop", function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      readFile(f);
    });
  }

  var SAMPLE = [
    "승인일시,가맹점명,가맹점번호,카드사,카드번호,승인금액,업종,연락처,거래ID",
    '2026-12-12 19:42:00,(주)한강숯불갈비,123-45-67890,신한카드,5310-1234-5678-9012,"38,000",음식점,010-2345-6789,T-10241',
    '2026-12-12 19:42:40,(주)한강숯불갈비,123-45-67890,신한카드,5310-1234-5678-9012,"38,000",음식점,010-2345-6789,T-10242',
    '2026-12-12 14:05:10,우리동네편의점,987-65-43210,국민카드,4021-7788-1122-3344,"18,000",소매,010-9876-5432,T-10243',
    '2026-12-12 14:05:25,우리동네편의점,987-65-43210,국민카드,4021-7788-1122-3344,"18,000",소매,010-9876-5432,T-10244',
    '2026-12-12 18:20:00,별밤포차,555-12-34567,현대카드,3610-1234-5678-9999,"45,000",주점,010-5555-1212,T-10245'
  ].join("\n");

  function loadSample() {
    var parsed = parseCSV(SAMPLE);
    ingest(parsed.cells, L("샘플 5건", "5 sample rows"));
  }

  var sampleBtn = $("sampleBtn");
  if (sampleBtn) sampleBtn.addEventListener("click", function () {
    loadSample();
    var r = $("upResult");
    if (r) r.scrollIntoView({ block: "start", behavior: "smooth" });
  });
  var clearBtn = $("clearBtn");
  if (clearBtn) clearBtn.addEventListener("click", function () {
    upload.rows = []; upload.mapped = {}; upload.mappedNames = {}; upload.ignored = [];
    var r = $("upResult"); if (r) r.hidden = true;
    var m = $("mapOut"); if (m) m.innerHTML = "";
    upErr("");
  });
  var cardRule = $("cardRule");
  if (cardRule) cardRule.addEventListener("change", function () {
    upload.cardRule = cardRule.checked;
    if (upload.rows.length) renderUpload();
  });

  var copyPayload = $("copyPayload");
  if (copyPayload) copyPayload.addEventListener("click", function () {
    var pre = $("payloadPre");
    if (!pre) return;
    copyText(pre.textContent, copyPayload);
  });

  function copyText(text, btn) {
    function done() {
      var old = btn.textContent;
      btn.textContent = L("복사됨", "Copied");
      setTimeout(function () { btn.textContent = old; }, 1400);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, done);
        return;
      }
    } catch (e) {}
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy");
      document.body.removeChild(ta); done();
    } catch (e2) {}
  }

  /* ================= ② 모의 상담 ================= */
  var VERDICT_RULES = [
    { code: "optout", pri: 10, kw: ["연락하지 마", "연락하지마", "전화하지 마", "전화하지마", "수신거부", "광고 전화", "스팸", "그만 좀", "연락 마"] },
    { code: "escalation", pri: 20, kw: ["항의", "민원", "신고", "경찰", "소송", "고소", "화가", "짜증", "계속 전화", "고발"] },
    { code: "wrong_person", pri: 30, kw: ["그런 가게 아", "가게 아니", "번호가 잘못", "번호 잘못", "저희 가게 아", "그런 사람 없", "폐업"] },
    { code: "invalid", pri: 40, kw: ["1건만", "한 건만", "한건만", "하나만", "중복 결제", "중복결제", "두 번 결제", "이중 결제", "두번 결제", "무효", "취소해"] },
    { code: "confirmed", pri: 50, kw: ["정상", "맞습니다", "맞아요", "맞아", "맞어", "네 두", "둘 다", "두 건 다", "모두 정상", "이상 없"] },
    { code: "refused", pri: 60, kw: ["필요 없", "필요없", "관계 없", "상관없", "확인 안 해", "안 해도", "몰라요 몰라"] },
    { code: "ambiguous", pri: 70, kw: ["모르", "글쎄", "기억이 안", "기억 안", "확인 못", "바쁘", "나중에", "다시 전화"] }
  ];
  function classify(text) {
    var t = String(text || "").replace(/\s+/g, " ");
    for (var i = 0; i < VERDICT_RULES.length; i++) {
      var r = VERDICT_RULES[i];
      for (var j = 0; j < r.kw.length; j++) {
        if (t.indexOf(r.kw[j]) >= 0) return { code: r.code, kw: r.kw[j], pri: r.pri };
      }
    }
    return null;
  }

  function renderCases() {
    var box = $("caseGrid");
    if (!box) return;
    box.innerHTML = "";
    CASES.forEach(function (c) {
      var b = el("button", "case-btn");
      b.type = "button";
      b.setAttribute("data-case", c.id);
      b.setAttribute("aria-pressed", call.c && call.c.id === c.id ? "true" : "false");
      var top = el("div", "cb-top");
      top.appendChild(el("span", "cb-id", "CASE " + c.id));
      top.appendChild(el("span", "cb-name", L(c.t[0], c.t[1])));
      b.appendChild(top);
      b.appendChild(el("p", "", L(c.d[0], c.d[1])));
      b.addEventListener("click", function () { setCase(c); });
      box.appendChild(b);
    });
  }

  function setCase(c) {
    call = { c: c, status: "idle", step: 0, phase: "", lines: [], tr: [], verdict: null, name: "", reason: "", checks: null, blocked: null };
    var at = $("callAt");
    if (at && c.callAt) at.value = c.callAt;
    renderCases(); renderCall();
  }

  function startUploadCase(r) {
    var times = WINDOWS[r.bizType] || WINDOWS.etc;
    var now = hhmmOf(kstNow());
    var pick = null;
    for (var i = 0; i < times.length; i++) if (times[i][0] > now) { pick = times[i][0]; break; }
    if (!pick) pick = times[0][0];
    var group = upload.rows.filter(function (x) {
      return (x.bizNo || x.merchant) === (r.bizNo || r.merchant) && x.cardNo === r.cardNo && x.amount === r.amount;
    });
    var c = {
      id: "U", business: r.merchant, bizNo: r.bizNo, card: r.card, cardNo: r.cardNo,
      amount: r.amount, count: Math.max(group.length, 1), bizType: r.bizType,
      approval: r.dt ? (r.dt.y + "-" + pad2(r.dt.m) + "-" + pad2(r.dt.day) + " " + pad2(r.dt.hh) + ":" + pad2(r.dt.mi)) : "",
      callAt: pick, phone: r.phone,
      t: ["업로드한 건", "From your upload"], d: ["", ""]
    };
    setCase(c);
    var sim = $('sim');
    if (sim) sim.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function pushTrace(k, labelKo, labelEn, bodyKo, bodyEn, ev, kr) {
    var now = kstNow();
    call.tr.push({
      k: k, t: pad2(now.getHours()) + ":" + pad2(now.getMinutes()) + ":" + pad2(now.getSeconds()),
      label: [labelKo, labelEn], body: [bodyKo, bodyEn], ev: ev || "", kr: !!kr
    });
  }
  function say(textKo, opt) {
    call.lines.push({ role: "ai", ko: textKo, kr: true });
    if (opt && opt.label) pushTrace("say", opt.label[0], opt.label[1], textKo, textKo, opt.ev || "", true);
  }
  function sysMsg(ko, en, warn) {
    call.lines.push({ role: "sys", ko: ko, en: en, warn: !!warn });
  }
  function meSay(text) {
    call.lines.push({ role: "me", ko: text });
  }

  function caseMeta() {
    var c = call.c;
    if (!c) return "";
    var d = parseDT(c.approval);
    return bizLabel(c.bizType) + " · " + c.count + L("건", " items") + " · " + won(c.amount) +
      (d ? " · " + L("승인 ", "approved ") + dtText(d) : "");
  }

  function startCall() {
    var c = call.c;
    if (!c) return;
    var at = $("callAt");
    var hhmm = at && at.value ? at.value : c.callAt;
    call = { c: c, status: "running", step: 0, phase: "", lines: [], tr: [], verdict: null, name: "", reason: "", checks: null, blocked: null };

    var chk = checkWindow(c.bizType, hhmm);
    pushTrace("step", "가드", "GUARD",
      "발신 시간대 확인 — " + bizLabel(c.bizType) + " 허용 " + windowText(c.bizType) + ", 요청 " + hhmm,
      "Calling-hour check — " + bizLabel(c.bizType) + " allows " + windowText(c.bizType) + ", requested " + hhmm,
      "callingWindow.byBusinessType." + c.bizType);

    if (!chk.ok) {
      var why = chk.why === "quiet"
        ? L("야간 21~08시 발신 금지", "No calls between 21:00 and 08:00")
        : L("혼잡 회피 구간 — " + bizLabel(c.bizType) + "은 " + windowText(c.bizType),
            "Rush-hour block — " + bizLabel(c.bizType) + " allows " + windowText(c.bizType));
      pushTrace("guard", "차단", "BLOCKED", why + " → " + chk.next + L(" 이후 재시도 예약", " retry scheduled"),
        why + " → retry at " + chk.next, "발신 가드 · " + chk.why);
      call.status = "blocked";
      call.verdict = {
        code: "blocked", kind: "block",
        main: L("발신 차단 — " + chk.next + " 이후 재시도", "Call blocked — retry after " + chk.next),
        sub: L(why + ". 이 시각에는 통화를 시작하지 않고, 허용 구간에 다시 배정합니다.",
          why + ". No call starts at this time; the item is rescheduled into an allowed window."),
        checks: []
      };
      sysMsg(L("발신하지 않았습니다 — " + why + ". " + chk.next + " 이후 재시도로 예약했습니다.",
        "No call was placed — " + why + ". Rescheduled for a retry after " + chk.next + "."), "", true);
      renderCall();
      return;
    }

    call.step = 1;
    call.phase = "await_open";
    var d = parseDT(c.approval);
    say("안녕하십니까? 중복거래 확인센터입니다. 이 통화는 AI가 확인하는 전화이며, 확인 내용은 녹취됩니다.");
    say(c.business + josa(c.business, "이", "가") + " 맞습니까?");
    say(dateWords(d) + "에 중복거래건이 있어 연락드렸습니다. 잠시 통화 가능하십니까?");
    pushTrace("step", "1단계", "STEP 1", "AI 고지 · 가맹점 확인 · 통화 가능 여부 질문", "AI disclosure, merchant check, availability question", "steps 1–3");
    renderCall();
  }

  function reply(text) {
    if (!text || !call.phase) return;
    var c = call.c;
    meSay(text);
    var hit = classify(text);
    var ev = hit ? L("키워드 \"" + hit.kw + "\" · 우선순위 " + hit.pri, "keyword \"" + hit.kw + "\" · priority " + hit.pri) : "";

    if (call.phase === "await_open") {
      if (hit && (hit.code === "wrong_person" || hit.code === "optout" || hit.code === "escalation" ||
                  hit.code === "ambiguous" || hit.code === "refused")) {
        pushTrace("in", "응답", "INPUT", text, text, ev);
        return endAtOpen(hit);
      }
      pushTrace("in", "응답", "INPUT", text, text, hit ? ev : L("키워드 없음 → 통화 가능으로 처리", "no keyword → treated as available"));
      goTransaction();
      return;
    }

    if (call.phase === "await_verdict") {
      pushTrace("in", "응답", "INPUT", text, text, ev);
      if (!hit) return ambiguousEnd(text, L("키워드 판정 불가 — 응답 모호", "no keyword — unclear"));
      if (hit.code === "optout") return optoutEnd(hit);
      if (hit.code === "escalation") return escalateEnd(hit, "민원·항의", "complaint");
      if (hit.code === "wrong_person") return wrongPersonEnd(hit);
      if (hit.code === "invalid") return invalidQ1(hit);
      if (hit.code === "confirmed") return confirmedPath(hit);
      if (hit.code === "refused") return escalateEnd(hit, "확인 거절", "check refused");
      return ambiguousEnd(text, "응답 모호", "unclear answer");
    }

    if (call.phase === "invalid_q1") {
      pushTrace("in", "응답", "INPUT", text, text, ev);
      var no = /아니|아뇨|둘 다|두 건 다|모두|정상입|정상이에요|정상임/.test(text);
      if (no && !/1건만|한 건만|한건만|하나만/.test(text)) {
        pushTrace("step", "재확인", "RECHECK", "1건만 정상 여부를 부인 → 정상거래 경로로 전환", "denied the one-only check → switched to genuine path", "verdict flip");
        return confirmedPath({ kw: "둘 다", pri: 50, flip: true });
      }
      call.checks = call.checks || {};
      call.checks.q1 = true;
      invalidQ2();
      return;
    }

    if (call.phase === "invalid_q2") {
      if (text.replace(/\s/g, "").length < 2) {
        pushTrace("guard", "필수 누락", "MISSING", "사유 없이는 무효로 확정할 수 없음 — 재질문", "cannot confirm invalid without a reason — asking again", "required q2");
        say("죄송합니다. 결제가 잘못된 사유를 한 번만 말씀해 주시겠습니까?");
        return renderCall();
      }
      call.reason = text;
      call.checks.q2 = true;
      pushTrace("in", "응답", "INPUT", text, text, L("필수 ② 사유 수집", "required ② reason"));
      invalidNotice();
      return;
    }

    if (call.phase === "await_name") {
      if (text.replace(/\s/g, "").length < 1) {
        pushTrace("guard", "필수 누락", "MISSING", "통화자 성함 없이는 종료 불가 — 재질문", "cannot close without the caller's name — asking again", "required caller check");
        say("성함 확인이 필요합니다. 성함이 어떻게 되십니까?");
        return renderCall();
      }
      call.name = text.trim();
      call.checks = call.checks || {};
      call.checks.name = true;
      pushTrace("in", "응답", "INPUT", L("통화자 성함: ", "caller name: ") + maskName(call.name), maskName(call.name), L("필수 ④ 통화자 확인", "required ④ caller check"));
      closeCall();
      return;
    }
  }

  function maskName(n) {
    var s = String(n).trim().replace(/\s+/g, " ").replace(/(입니다|이에요|예요|이요|이음|임|요)$/, "").trim();
    if (s.length <= 1) return s;
    if (s.length === 2) return s[0] + "O";
    return s[0] + "O".repeat(s.length - 2) + s[s.length - 1];
  }

  function goTransaction() {
    var c = call.c;
    var d = parseDT(c.approval);
    call.step = 4;
    call.phase = "await_verdict";
    var t = d ? L(pad2(d.hh) + "시 " + pad2(d.mi) + "분", pad2(d.hh) + ":" + pad2(d.mi)) : "";
    say(dateWords(d) + " " + t + "에 " + c.card + "로 " + nf(c.amount) + "원 결제가 " + c.count + "건 발생되었습니다. " +
      c.count + "건 모두 정상거래가 맞습니까?");
    pushTrace("step", "2단계", "STEP 2", "거래 고지 — " + c.card + " " + nf(c.amount) + "원 " + c.count + "건, 정상 여부 질문",
      "transaction notice — " + c.card + " " + c.count + " × " + nf(c.amount) + ", asking if genuine", "required ④ notice");
    renderCall();
  }

  function confirmedPath(hit) {
    var c = call.c;
    call.step = 5;
    call.verdictDraft = "confirmed";
    call.checks = call.checks || {};
    call.checks.answer = true;
    say("확인 감사합니다. 해당 거래건은 모두 입금요청 처리하겠습니다.");
    pushTrace("verdict", "판정", "VERDICT", "정상거래 응답 → 보류해제 → D+1 매입전송",
      "genuine answer → hold released → D+1 purchase submission",
      hit && hit.kw ? L("키워드 \"" + hit.kw + "\"", "keyword \"" + hit.kw + "\"") : "");
    askName();
  }

  function askName() {
    call.checks = call.checks || {};
    call.step = 6;
    call.phase = "await_name";
    say("마지막으로 통화자 성함을 확인하겠습니다. 성함이 어떻게 되십니까?");
    pushTrace("step", "통화자", "CALLER", "성함 확인 질문 — 필수 ④", "caller-name question — required ④", "required caller check");
    renderCall();
  }

  function invalidQ1(hit) {
    call.step = 5;
    call.phase = "invalid_q1";
    call.verdictDraft = "invalid";
    call.checks = call.checks || {};
    call.checks.answer = true;
    say(call.c.count + "건 중 1건만 정상거래가 맞습니까?");
    pushTrace("step", "필수 ①", "REQUIRED ①", "1건만 정상거래인지 확인", "confirm only one was genuine",
      hit && hit.kw ? L("키워드 \"" + hit.kw + "\" · 우선순위 " + hit.pri, "keyword \"" + hit.kw + "\" · priority " + hit.pri) : "");
    renderCall();
  }
  function invalidQ2() {
    call.phase = "invalid_q2";
    say("결제가 잘못된 사유가 어떻게 되십니까?");
    pushTrace("step", "필수 ②", "REQUIRED ②", "사유 수집 — 빈 응답이면 확정 불가", "reason capture — cannot confirm if empty", "required q2");
    renderCall();
  }
  function invalidNotice() {
    call.phase = "invalid_notice";
    say("확인 감사합니다. 마지막 거래 1건은 입금요청 처리하고, 나머지 " + (call.c.count - 1) +
      "건은 무효거래로 카드사에 전달하겠습니다.");
    call.checks.q3 = true;
    pushTrace("step", "필수 ③", "REQUIRED ③", "마지막 1건 입금요청 · 나머지 무효 안내", "last one for deposit, rest announced invalid", "required q3");
    seekApprovalOnScreen();
    askName();
  }
  function seekApprovalOnScreen() {
    pushTrace("queue", "승인 대기", "PENDING", "무효 판정 → 자동 전송하지 않고 승인 대기 큐로 이동",
      "invalid verdict → not sent, moved to the approval queue", "transferPolicy.invalid_requires_human_approval");
  }

  function endAtOpen(hit) {
    if (hit.code === "wrong_person") return wrongPersonEnd(hit);
    if (hit.code === "optout") return optoutEnd(hit);
    if (hit.code === "escalation") return escalateEnd(hit, "민원·항의", "complaint");
    return ambiguousEnd("", "응답 모호", "unclear answer");
  }

  function wrongPersonEnd(hit) {
    say("죄송합니다. 번호를 잘못 확인했습니다. 연락처를 정정하고 다시 확인하겠습니다. 감사합니다.");
    call.status = "ended";
    call.phase = "";
    call.verdict = {
      code: "wrong_person", kind: "esc",
      main: L("가맹점 아님 — 연락처 정정", "Not this merchant — fix the number"),
      sub: L("카드사 제공 번호와 실제 가맹점이 다릅니다. 해당 건은 통화 확인 대신 연락처 정정 대기로 넘기고, 정정된 번호로 다시 배정합니다.",
        "The number the card company supplied does not match this merchant. The item moves to a number-fix state instead of being confirmed."),
      checks: []
    };
    pushTrace("verdict", "판정", "VERDICT", "가맹점 아님 → 연락처 정정 · 재배정", "wrong merchant → fix number, reassign",
      hit && hit.kw ? L("키워드 \"" + hit.kw + "\"", "keyword \"" + hit.kw + "\"") : "");
    renderCall();
  }
  function optoutEnd(hit) {
    say("알겠습니다. 확인 전화를 중단하고 수신거부로 등록하겠습니다. 감사합니다.");
    call.status = "ended";
    call.phase = "";
    call.verdict = {
      code: "optout", kind: "esc",
      main: L("수신거부 — 발신 중단", "Opt-out — calling stopped"),
      sub: L("확인을 원하지 않는 건은 더 걸지 않고 종료합니다. 보류건은 3영업일 안에 종결해야 하므로, 수신거부 기록과 함께 상담사가 서면·문자 등 다른 경로를 판단합니다.",
        "No further calls. The item still has to close within 3 business days, so the agent decides another channel (SMS, written) together with the opt-out record."),
      checks: []
    };
    pushTrace("verdict", "판정", "VERDICT", "수신거부 → 발신 중단 · 종료(대기 큐 아님)", "opt-out → stop calling, closed",
      hit && hit.kw ? L("키워드 \"" + hit.kw + "\"", "keyword \"" + hit.kw + "\"") : "");
    renderCall();
  }
  function escalateEnd(hit, labelKo, labelEn) {
    say("불편을 드려 죄송합니다. 담당 상담사가 직접 다시 확인하겠습니다.");
    call.status = "ended";
    call.phase = "";
    call.verdict = {
      code: "escalation", kind: "esc",
      main: L(labelKo, labelEn) + L(" — 상담사 인계", " — handed to an agent"),
      sub: L("AI가 마무리하지 않고 상담사에게 넘깁니다. AI·사람 판정 일치율 검증 대상 건으로 표시됩니다.",
        "The AI does not finish this one; it goes to an agent and is flagged for the AI/human agreement measure."),
      checks: []
    };
    pushTrace("verdict", "판정", "VERDICT", L(labelKo, labelEn) + " → 상담사 인계 · 승인 대기 큐로 이동",
      L(labelKo, labelEn) + " → handed to an agent, moved to the approval queue",
      hit && hit.kw ? L("키워드 \"" + hit.kw + "\"", "keyword \"" + hit.kw + "\"") : "");
    addToQueue("escalation", L(labelKo, labelEn));
    renderCall();
  }
  function ambiguousEnd(text, labelKo, labelEn) {
    say("확인이 어려우시면 담당 상담사가 다시 확인하겠습니다. 감사합니다.");
    call.status = "ended";
    call.phase = "";
    call.verdict = {
      code: "ambiguous", kind: "esc",
      main: L("모호 — 상담사 인계", "Unclear — handed to an agent"),
      sub: L("AI가 임의로 정상·무효를 정하지 않습니다. 응답이 모호하면 사람이 다시 확인합니다.",
        "The AI does not decide genuine or invalid on its own. An unclear answer goes back to a person."),
      checks: []
    };
    pushTrace("verdict", "판정", "VERDICT", "응답 모호 → 상담사 인계 · 승인 대기 큐",
      "unclear answer → agent handoff, approval queue", text ? L("입력: \"" + text + "\"", "input: \"" + text + "\"") : "");
    addToQueue("ambiguous", L(labelKo, labelEn));
    renderCall();
  }

  function closeCall() {
    var c = call.c;
    say("확인 감사합니다. 상담사 확인센터였습니다. 좋은 하루 되세요.");
    pushTrace("step", "6단계", "STEP 6", "끊인사 — 상담사 이름 대신 확인센터로 고지", "closing — identifies as the check centre, not a person", "steps 6");
    call.status = "ended";
    call.phase = "";

    var checks = call.checks || {};
    if (call.verdictDraft === "confirmed") {
      call.verdict = {
        code: "confirmed", kind: "ok",
        main: L("정상(보류해제) · D+1 매입전송", "Genuine (hold released) · D+1 purchase"),
        sub: L("가맹점이 정상거래로 확인했습니다. 보류를 풀고 다음 영업일 매입전송으로 넘깁니다. 통화자 성함과 판정 근거는 TRACE에 남습니다.",
          "The merchant confirmed the transactions. The hold is released and the item goes to the next business day's purchase submission."),
        checks: [
          { ok: !!checks.answer, t: L("정상 응답", "Genuine answer") },
          { ok: !!checks.name, t: L("통화자 성함", "Caller name") }
        ]
      };
      pushTrace("verdict", "결과", "RESULT", "보류해제 · D+1 매입전송 예약 — 대기 큐를 거치지 않음",
        "hold released · D+1 purchase scheduled — bypasses the queue", "verdicts.confirmed");
    } else if (call.verdictDraft === "invalid") {
      var st = {
        code: "invalid", kind: "hold",
        main: L("무효(승인 대기) · D+1 무효전문은 승인 후", "Invalid (awaiting approval) · D+1 notice after approval"),
        sub: L("필수 3문항과 통화자 확인을 마쳤습니다. 무효 판정은 자동 전송되지 않고 승인 큐에서 사람이 확정합니다.",
          "The three required questions and the caller check are complete. The invalid verdict is not sent automatically; a human confirms it in the approval queue."),
        checks: [
          { ok: !!checks.q1, t: L("① 1건만 확인", "① one-only") },
          { ok: !!checks.q2, t: L("② 사유", "② reason") },
          { ok: !!checks.q3, t: L("③ 처리 안내", "③ notice") },
          { ok: !!checks.name, t: L("④ 통화자", "④ caller") }
        ]
      };
      call.verdict = st;
      pushTrace("verdict", "결과", "RESULT",
        "무효 확정 대기 — 필수 4/4 완료, 사유: " + (call.reason || "—"),
        "invalid pending — 4/4 required done, reason: " + (call.reason || "—"), "verdicts.invalid_claimed");
      addToQueue("invalid", call.reason || "");
    } else {
      call.verdict = {
        code: "unknown", kind: "esc", main: L("판정 없음", "No verdict"),
        sub: L("통화가 판정 전에 끝났습니다.", "The call ended before a verdict."), checks: []
      };
    }
    renderCall();
  }

  function addToQueue(code, reason) {
    var c = call.c;
    var n = queue.length + 1;
    var id = "EDC-" + String(1000 + n).slice(1);
    var label = {
      invalid: L("무효(승인 대기)", "Invalid (pending)"),
      ambiguous: L("모호(상담사 인계)", "Unclear (agent)"),
      escalation: L("민원·거절(상담사 인계)", "Complaint/refused (agent)")
    }[code] || code;
    queue.push({
      id: id, code: code, business: c.business, verdict: label,
      reason: reason || L("응답 모호", "unclear"),
      at: kstNow(), status: "wait", approver: "", note: ""
    });
    pushTrace("queue", "큐 적재", "QUEUED", id + " · " + c.business + " → 승인 대기", id + " · " + c.business + " → awaiting approval", "transferPolicy");
    renderQueue();
  }

  function renderCall() {
    var logEl = $("callLog");
    var stepsEl = $("stepsTrack");
    var box = $("replyBox");
    var quick = $("quickRow");
    if (!logEl) return;
    var c = call.c;

    /* 헤더 */
    var nm = $("callName"), meta = $("callMeta");
    if (nm) nm.textContent = c ? c.business : "—";
    if (meta) meta.textContent = c ? caseMeta() : L("시나리오를 고르십시오", "Pick a scenario");

    /* 단계 */
    if (stepsEl) {
      stepsEl.innerHTML = "";
      for (var i = 0; i < 6; i++) {
        var li = el("li");
        var label = cur === "en" ? CASE_LABELS_EN[i] : CASE_LABELS[i];
        if (call.status === "blocked" && i === 0) li.className = "blocked";
        else if (call.step > i + 1 || (call.status === "ended" && call.step >= i + 1)) li.className = "done";
        else if (call.step === i + 1 && call.status === "running") li.className = "now";
        var ic = el("i", "", String(i + 1));
        li.appendChild(ic);
        li.appendChild(document.createTextNode(label.replace(/^[①②③④⑤⑥]\s*/, "")));
        stepsEl.appendChild(li);
      }
    }

    /* 로그 */
    if (!call.lines.length) {
      logEl.innerHTML = "";
      logEl.setAttribute("data-empty", L("시나리오를 고르고 [발신 시작]을 누르면, 확인 전화가 여기서 진행됩니다. 가맹점 사장님 역할로 응답해 보십시오.",
        "Pick a scenario and press Start call — the confirmation call runs here. Answer as the merchant owner."));
    } else {
      logEl.innerHTML = "";
      logEl.removeAttribute("data-empty");
      call.lines.forEach(function (m) {
        var d = el("div", "msg " + (m.role === "ai" ? "ai" : m.role === "me" ? "me" : "sys" + (m.warn ? " warn" : "")));
        if (m.role === "ai") {
          var w = el("span", "who", "AI");
          if (cur === "en") w.appendChild(el("span", "tagkr", "KR"));
          d.appendChild(w);
        }
        if (m.role === "me") {
          d.appendChild(el("span", "who", L("가맹점 사장님", "Merchant")));
        }
        d.appendChild(document.createTextNode(m.role === "sys" ? (cur === "en" && m.en ? m.en : m.ko) : m.ko));
        logEl.appendChild(d);
      });
      logEl.scrollTop = logEl.scrollHeight;
    }
    if (logEl.parentElement) logEl.parentElement.classList.toggle("is-scrolled", logEl.scrollTop > 4);

    /* 응답 영역 */
    if (box && quick) {
      var opts = replyOptions(call.phase);
      box.hidden = !opts.length;
      quick.innerHTML = "";
      opts.forEach(function (o) {
        var b = el("button", "", cur === "en" && o.en ? o.ko + " · " + o.en : o.ko);
        b.type = "button";
        b.addEventListener("click", function () { reply(o.ko); });
        quick.appendChild(b);
      });
    }

    /* 판정 */
    var vc = $("verdictCard");
    if (vc) {
      if (!call.verdict) { vc.hidden = true; vc.innerHTML = ""; }
      else {
        vc.hidden = false;
        vc.setAttribute("data-kind", call.verdict.kind);
        vc.innerHTML = "";
        vc.appendChild(el("div", "v-label", L("판정", "Verdict")));
        vc.appendChild(el("div", "v-main", call.verdict.main));
        vc.appendChild(el("div", "v-sub", call.verdict.sub));
        if (call.verdict.checks && call.verdict.checks.length) {
          var ch = el("div", "v-checks");
          call.verdict.checks.forEach(function (x) {
            ch.appendChild(el("span", x.ok ? "ok" : "no", (x.ok ? "✓ " : "— ") + x.t));
          });
          vc.appendChild(ch);
        }
      }
    }

    /* TRACE */
    var tl = $("traceList"), te = $("traceEmpty");
    if (tl) {
      tl.innerHTML = "";
      if (!call.tr.length) { if (te) te.hidden = false; }
      else {
        if (te) te.hidden = true;
        call.tr.forEach(function (e) {
          var li = el("li");
          li.setAttribute("data-k", e.k);
          li.appendChild(el("span", "t", e.t));
          var body = el("div");
          var lab = (cur === "en" ? (e.label[1] || e.label[0]) : e.label[0]) || "";
          var k = el("span", "k", String(lab).toUpperCase());
          body.appendChild(k);
          body.appendChild(document.createTextNode(" " + (cur === "en" ? e.body[1] : e.body[0])));
          if (e.ev) body.appendChild(el("span", "ev", e.ev));
          li.appendChild(body);
          tl.appendChild(li);
        });
        tl.scrollTop = tl.scrollHeight;
      }
    }
  }

  function replyOptions(phase) {
    if (phase === "await_open") return [
      { ko: "네, 맞습니다. 통화 가능합니다", en: "Yes, speaking" },
      { ko: "그런 가게 아닙니다", en: "No such shop" },
      { ko: "지금은 바빠서요", en: "Busy now" },
      { ko: "연락하지 마세요", en: "Do not call" }
    ];
    if (phase === "await_verdict") return [
      { ko: "네, 둘 다 정상입니다", en: "Both genuine" },
      { ko: "1건만 정상입니다. 중복 결제예요", en: "Only one was real" },
      { ko: "기억이 안 나요", en: "Can't remember" },
      { ko: "확인 안 해도 돼요", en: "No need to check" }
    ];
    if (phase === "invalid_q1") return [
      { ko: "네, 1건만 정상입니다", en: "Yes, only one" },
      { ko: "아니요, 둘 다 정상입니다", en: "No, both were real" }
    ];
    if (phase === "invalid_q2") return [
      { ko: "손님이 카드를 두 번 긁었어요", en: "The customer tapped twice" },
      { ko: "단말기가 두 번 승인했어요", en: "The terminal approved twice" }
    ];
    if (phase === "await_name") return [
      { ko: "김민수입니다", en: "Kim Minsu" },
      { ko: "박정희예요", en: "Park Junghee" }
    ];
    return [];
  }

  var startBtn = $("startBtn");
  if (startBtn) startBtn.addEventListener("click", function () { if (call.c) startCall(); });
  var resetBtn = $("resetCallBtn");
  if (resetBtn) resetBtn.addEventListener("click", function () {
    if (call.c) setCase(call.c);
    else { call = { c: null, status: "idle", step: 0, phase: "", lines: [], tr: [], verdict: null, checks: null }; renderCall(); }
  });
  var sayBtn = $("sayBtn"), sayInput = $("sayInput");
  function sendSay() {
    if (!sayInput) return;
    var t = sayInput.value.trim();
    if (!t) return;
    sayInput.value = "";
    reply(t);
  }
  if (sayBtn) sayBtn.addEventListener("click", sendSay);
  if (sayInput) sayInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { e.preventDefault(); sendSay(); }
  });
  var nowBtn = $("nowBtn");
  if (nowBtn) nowBtn.addEventListener("click", function () {
    var at = $("callAt");
    if (at) at.value = hhmmOf(kstNow());
  });
  var copyTrace = $("copyTrace");
  if (copyTrace) copyTrace.addEventListener("click", function () {
    var text = call.tr.map(function (e) {
      return e.t + " [" + e.label[0] + "] " + e.body[0] + (e.ev ? " {" + e.ev + "}" : "");
    }).join("\n");
    copyText(text, copyTrace);
  });

  /* ================= ③ 승인 큐 ================= */
  function renderQueue() {
    var t = $("queueTbl");
    if (!t) return;
    var heads = [L("건", "Item"), L("가맹점", "Merchant"), L("판정", "Verdict"), L("사유", "Reason"),
      L("접수", "Received"), L("상태", "Status"), L("조치", "Action")];
    t.innerHTML = "";
    var thead = el("thead"), tr = el("tr");
    heads.forEach(function (h) { tr.appendChild(el("th", "", h)); });
    thead.appendChild(tr); t.appendChild(thead);
    var tb = el("tbody");

    if (!queue.length) {
      var row = el("tr");
      var td = el("td", "q-empty", L("아직 승인 대기 건이 없습니다. 위 모의 상담에서 [1건만 정상입니다]를 눌러 보거나, [예시 1건 채우기]를 누르십시오.",
        "No items waiting yet. In the call simulation press \"Only one was real\", or use \"Add 1 sample item\"."));
      td.colSpan = heads.length;
      row.appendChild(td); tb.appendChild(row);
    }

    queue.forEach(function (q) {
      var row = el("tr");
      function cell(text, cls, label) {
        var td = el("td", cls || "", text);
        td.setAttribute("data-label", label);
        row.appendChild(td);
        return td;
      }
      cell(q.id, "q-no", heads[0]);
      cell(q.business, "", heads[1]);
      var vd = cell("", "", heads[2]);
      vd.innerHTML = "<b>" + esc(q.verdict) + "</b>";
      cell(q.reason, "", heads[3]);
      cell(pad2(q.at.getMonth() + 1) + "-" + pad2(q.at.getDate()) + " " + hhmmOf(q.at), "mono", heads[4]);

      var st = cell("", "", heads[5]);
      var statusMap = {
        wait: ["wait", L("승인 대기", "Awaiting approval")],
        approved: ["approved", L("승인 · 전송 예약", "Approved · scheduled")],
        rejected: ["rejected", L("반려 · 재확인", "Rejected · re-check")]
      };
      var s = statusMap[q.status] || statusMap.wait;
      st.innerHTML = "<span class='st " + s[0] + "'>" + esc(s[1]) + "</span>" +
        (q.status === "approved" ? "<br><small style='color:var(--muted)'>" + esc(q.note) + "</small>" : "") +
        (q.status === "rejected" ? "<br><small style='color:var(--muted)'>" + esc(q.note) + "</small>" : "");

      var act = cell("", "q-act", heads[6]);
      if (q.status === "wait") {
        var ok = el("button", "btn btn-primary btn-sm", L("승인", "Approve"));
        ok.type = "button";
        ok.addEventListener("click", function () { approve(q); });
        var no = el("button", "btn btn-outline btn-sm", L("반려", "Reject"));
        no.type = "button";
        no.addEventListener("click", function () { reject(q); });
        act.appendChild(ok); act.appendChild(no);
      } else {
        var undo = el("button", "btn btn-outline btn-sm", L("되돌리기", "Undo"));
        undo.type = "button";
        undo.addEventListener("click", function () {
          q.status = "wait"; q.approver = ""; q.note = ""; renderQueue();
        });
        act.appendChild(undo);
      }
      tb.appendChild(row);
    });
    t.appendChild(tb);
  }

  function qErr(msg) {
    var e = $("qErr");
    if (!e) return;
    e.textContent = msg || "";
    e.classList.toggle("show", !!msg);
  }
  function approverName() {
    var a = $("approver");
    return a ? a.value.trim() : "";
  }
  function approve(q) {
    var who = approverName();
    if (!who) {
      qErr(L("승인자 이름을 먼저 적어 주십시오. 누가 확정했는지가 기록에 남아야 합니다.",
        "Enter the approver's name first — the record must say who confirmed it."));
      var a = $("approver");
      if (a) a.focus();
      return;
    }
    qErr("");
    q.status = "approved";
    q.approver = who;
    q.note = q.code === "invalid"
      ? L("D+1 무효전문 " + bizDayText() + " · 승인자 " + who, "D+1 invalid notice " + bizDayText() + " · approver " + who)
      : L("상담사 확인 대기 · 승인자 " + who, "agent follow-up queued · approver " + who);
    pushTrace("queue", "승인", "APPROVED", q.id + " 승인자 " + who + " → " + (q.code === "invalid" ? "D+1 무효전문 예약" : "상담사 확인 대기") + " (샌드박스, 실제 전송 없음)",
      q.id + " approver " + who + " → " + (q.code === "invalid" ? "D+1 notice scheduled" : "agent follow-up queued") + " (sandbox, not sent)", "human approval");
    renderQueue(); renderCall();
  }
  function reject(q) {
    q.status = "rejected";
    q.approver = approverName();
    q.note = L("재확인 대기 — 상담사가 다시 확인", "Re-check queued — an agent confirms again");
    pushTrace("queue", "반려", "REJECTED", q.id + " 반려 → 재확인 대기",
      q.id + " rejected → re-check", "human rejection");
    renderQueue(); renderCall();
  }

  var seedBtn = $("seedBtn");
  if (seedBtn) seedBtn.addEventListener("click", function () {
    addToQueue("invalid", L("1건만 정상 — 중복 결제 주장", "only one genuine — duplicate claimed"));
    var t = $("queueTbl");
    if (t) t.scrollIntoView({ block: "center", behavior: "smooth" });
  });
  var clearQ = $("clearQueue");
  if (clearQ) clearQ.addEventListener("click", function () { queue = []; qErr(""); renderQueue(); });

  /* ================= 시작 ================= */
  var q = null;
  try { q = new URLSearchParams(location.search).get("lang"); } catch (e) {}
  var stored = null;
  try { stored = localStorage.getItem("aidodo-bpo-lang"); } catch (e) {}
  renderCases();
  renderCall();
  renderQueue();
  if (q === "en" || q === "ko") apply(q);
  else if (stored === "en") apply("en");

  /* ================= 클라우드 웹 음성 상담 (api.aidodo.kr) ================= */
  var cvMicBtn = $("cvMicBtn");
  var cvTextInput = $("cvTextInput");
  var cvSendBtn = $("cvSendBtn");
  var cvStatus = $("cvStatus");
  var cvResult = $("cvResult");

  /* 음성 품질 — ① Gemini 자연음성(24kHz, 서버 합성) ② 브라우저에서 가장 자연스러운 한국어 음성.
     기본값은 자연음성이고, 서버 합성이 실패·지연되면 브라우저 음성으로 자동 폴백한다. */
  var cvEngineSel = $("cvVoiceEngine");
  var cvVoiceSel = $("cvVoice");
  var cvPreviewBtn = $("cvPreview");
  var cvAudio = null;
  var cvTtsCache = {};
  var cvTtsAvail = true;

  function pickKoVoice() {
    if (!window.speechSynthesis) return null;
    var all = window.speechSynthesis.getVoices() || [];
    var ko = all.filter(function (v) { return /^ko([-_]|$)/i.test(v.lang || "") || /korean/i.test(v.name || ""); });
    var pool = ko.length ? ko : all;
    function score(v) {
      var n = (v.name || "").toLowerCase(), s = 0;
      if (/google/.test(n)) s += 6;
      if (/natural|neural|premium|enhanced|wavenet/.test(n)) s += 5;
      if (/yuna|sora|heami|seoyeon|kyuri|jimin|sumi/.test(n)) s += 3;
      if (v.localService === false) s += 2;
      if (/espeak|compact|fallback/.test(n)) s -= 6;
      return s;
    }
    return pool.sort(function (a, b) { return score(b) - score(a); })[0] || null;
  }

  function speakBrowser(text) {
    try {
      if (!window.speechSynthesis || !text) return;
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var v = pickKoVoice();
      if (v) { u.voice = v; u.lang = v.lang || "ko-KR"; } else { u.lang = "ko-KR"; }
      u.rate = 0.98; u.pitch = 1.02;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  function splitSent(text) {
    var t = String(text || "").trim();
    if (!t) return [];
    var parts = t.match(/[^.!?。\n]+[.!?。]?/g) || [t];
    return parts.map(function (p) { return p.trim(); }).filter(Boolean).slice(0, 6);
  }

  function ttsUrl(text, voice, done) {
    var key = voice + "|" + text;
    if (cvTtsCache[key]) { done(cvTtsCache[key]); return; }
    fetch("https://api.aidodo.kr/v1/bpo/voice/tts/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text, voice: voice })
    })
      .then(function (r) { return r.json(); })
      .then(function (job) {
        if (!job || !job.job_id) throw new Error("tts_job_failed");
        var started = Date.now();
        function poll() {
          if (Date.now() - started > 120000) { done(null); return; }
          fetch("https://api.aidodo.kr/v1/bpo/voice/tts/jobs/" + encodeURIComponent(job.job_id))
            .then(function (r) { return r.json(); })
            .then(function (st) {
              if (st.status === "ready") {
                fetch("https://api.aidodo.kr" + st.audio_url)
                  .then(function (r) { return r.blob(); })
                  .then(function (b) { var u = URL.createObjectURL(b); cvTtsCache[key] = u; done(u); })
                  .catch(function () { done(null); });
              } else if (st.status === "failed") { done(null); }
              else setTimeout(poll, 2000);
            })
            .catch(function () { setTimeout(poll, 3000); });
        }
        if (job.status === "ready") {
          fetch("https://api.aidodo.kr" + job.audio_url).then(function (r) { return r.blob(); })
            .then(function (b) { var u = URL.createObjectURL(b); cvTtsCache[key] = u; done(u); })
            .catch(function () { done(null); });
        } else poll();
      })
      .catch(function () { done(null); });
  }

  function speakKo(text) {
    var engine = cvEngineSel ? cvEngineSel.value : "browser";
    var voice = cvVoiceSel ? cvVoiceSel.value : "Kore";
    if (engine !== "natural" || !cvTtsAvail) { speakBrowser(text); return; }
    var said = String(text || "").trim();
    if (said.length > 90) {
      var m = said.match(/^[\s\S]{0,90}?[.!?。]/);
      said = (m ? m[0] : said.slice(0, 90)).trim();
    }
    if (!said) return;
    var fellBack = false;
    var timer = setTimeout(function () {
      fellBack = true;
      speakBrowser(said);
      if (cvStatus) cvStatus.textContent += " · 고품질 음성 준비가 늦어 우선 읽었습니다(준비되면 ▶ 버튼).";
    }, 15000);
    ttsUrl(said, voice, function (u) {
      clearTimeout(timer);
      if (!u) { if (!fellBack) speakBrowser(said); return; }
      if (fellBack) {
        if (cvResult && cvResult.innerHTML.indexOf("자연음성") < 0) {
          var b = document.createElement("button");
          b.className = "btn btn-outline btn-sm";
          b.type = "button";
          b.style.marginTop = "8px";
          b.textContent = "▶ 자연음성으로 다시 듣기";
          b.onclick = function () { try { if (cvAudio) cvAudio.pause(); } catch (e) {} cvAudio = new Audio(u); cvAudio.play(); };
          cvResult.appendChild(b);
        }
        return;
      }
      try { if (cvAudio) cvAudio.pause(); } catch (e) {}
      cvAudio = new Audio(u);
      cvAudio.play().catch(function () { speakBrowser(said); });
    });
  }

  // 성우 목록·자연음성 가용 여부는 서버가 알려 준다.
  fetch("https://api.aidodo.kr/v1/bpo/voice/voices")
    .then(function (r) { return r.json(); })
    .then(function (j) {
      cvTtsAvail = !!(j && j.available);
      if (cvVoiceSel && j && j.voices && j.voices.length) {
        cvVoiceSel.innerHTML = j.voices.map(function (v) {
          return '<option value="' + v.id + '">' + v.label + "</option>";
        }).join("");
        cvVoiceSel.value = j.default_voice || "Kore";
      }
      if (!cvTtsAvail && cvEngineSel) cvEngineSel.value = "browser";
    })
    .catch(function () { cvTtsAvail = false; if (cvEngineSel) cvEngineSel.value = "browser"; });

  if (cvPreviewBtn) {
    cvPreviewBtn.addEventListener("click", function () {
      speakKo("안녕하세요. AIDODO AI 콜센터입니다. 확인이 필요한 내용은 담당 상담원이 이어서 안내해 드립니다.");
    });
  }

  function runCloudVoice(text) {
    var turn = String(text || "").trim();
    if (!turn || !cvStatus || !cvResult) return;
    cvStatus.textContent = "실서버(api.aidodo.kr)에 비식별 마스킹 · 판단 요청 중…";
    fetch("https://api.aidodo.kr/v1/bpo/voice/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenant_slug: "krsys-edc", transcript_turn: turn, lang: "ko" })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data || !data.ok) {
          cvStatus.textContent = "오류: " + ((data && data.error) || "응답 실패");
          return;
        }
        cvStatus.textContent = data.escalate_to_human
          ? "⚠️ 에스컬레이션(사람·PANC 상담원 배정) · 상태: " + data.status
          : "✅ AI 1차 응대 완료 · 상태: " + data.status;
        cvResult.hidden = false;
        cvResult.innerHTML =
          "<div><b>마스킹된 발화:</b> " + esc(data.masked_turn || "") + "</div>" +
          "<div style='margin-top:6px'><b>AI 음성 응답:</b> " + esc(data.reply_text || "") + "</div>" +
          "<div style='margin-top:6px;font-size:12px;color:#475569'><b>판정 사유:</b> " + esc(data.escalation_reason || "") +
          (data.assigned_panc ? " · <b>배정 PANC:</b> " + esc(data.assigned_panc) : "") +
          " · <b>작업 ID:</b> " + esc(data.job_id || "") + "</div>";
        speakKo(data.reply_text);
      })
      .catch(function (err) {
        cvStatus.textContent = "연결 오류: " + (err && err.message ? err.message : "network_error");
      });
  }

  if (cvSendBtn && cvTextInput) {
    cvSendBtn.addEventListener("click", function () { runCloudVoice(cvTextInput.value); });
    cvTextInput.addEventListener("keydown", function (e) { if (e.key === "Enter") runCloudVoice(cvTextInput.value); });
  }
  if (cvMicBtn) {
    cvMicBtn.addEventListener("click", function () {
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) {
        if (cvStatus) cvStatus.textContent = "이 브라우저는 음성 인식을 지원하지 않아 아래 입력창에 문장을 입력해 주세요.";
        return;
      }
      var rec = new SR();
      rec.lang = "ko-KR";
      rec.interimResults = false;
      if (cvStatus) cvStatus.textContent = "🎙️ 듣고 있습니다… 말씀해 주세요.";
      rec.onresult = function (ev) {
        var said = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
        if (cvTextInput) cvTextInput.value = said;
        runCloudVoice(said);
      };
      rec.onerror = function (ev) {
        if (cvStatus) cvStatus.textContent = "마이크 인식 오류(" + (ev.error || "unknown") + ") — 텍스트로 입력해 주세요.";
      };
      rec.start();
    });
  }

  /* 시나리오 안내 문구가 비어 있는 업로드 건 보정 */
  document.documentElement.classList.add("edc-ready");
})();
