/* AIDODO AI Outsourcing (bpo.aidodo.kr) — language toggle, reveal animation and the inquiry form.
   Korean is the source text in the HTML; window.AX_EN holds the English text. */
(function () {
  "use strict";

  var EN = window.AX_EN || {};
  var KO = {};
  var ATTR_KO = {};

  var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n]"));
  nodes.forEach(function (el) { KO[el.getAttribute("data-i18n")] = el.innerHTML; });

  var attrNodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n-ph]"));
  attrNodes.forEach(function (el) {
    ATTR_KO[el.getAttribute("data-i18n-ph")] = el.getAttribute("placeholder") || "";
  });

  var altNodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n-alt]"));
  var ALT_KO = {};
  altNodes.forEach(function (el) { ALT_KO[el.getAttribute("data-i18n-alt")] = el.getAttribute("alt") || ""; });

  var ariaNodes = Array.prototype.slice.call(document.querySelectorAll("[data-i18n-aria]"));
  var ARIA_KO = {};
  ariaNodes.forEach(function (el) { ARIA_KO[el.getAttribute("data-i18n-aria")] = el.getAttribute("aria-label") || ""; });

  var koTitle = document.title;
  var descEl = document.querySelector('meta[name="description"]');
  var koDesc = descEl ? descEl.getAttribute("content") : "";
  var current = "ko";

  function tr(key, ko2) {
    if (current === "en" && typeof EN[key] === "string") return EN[key];
    return ko2;
  }

  function apply(lang) {
    current = lang === "en" ? "en" : "ko";
    var dict = current === "en" ? EN : KO;
    nodes.forEach(function (el) {
      var k = el.getAttribute("data-i18n");
      var v = Object.prototype.hasOwnProperty.call(dict, k) ? dict[k] : KO[k];
      if (typeof v === "string") el.innerHTML = v;
    });
    attrNodes.forEach(function (el) {
      var k = el.getAttribute("data-i18n-ph");
      var v = current === "en" && typeof EN[k] === "string" ? EN[k] : ATTR_KO[k];
      if (typeof v === "string") el.setAttribute("placeholder", v);
    });
    altNodes.forEach(function (el) {
      var k = el.getAttribute("data-i18n-alt");
      var v = current === "en" && typeof EN[k] === "string" ? EN[k] : ALT_KO[k];
      if (typeof v === "string") el.setAttribute("alt", v);
    });
    ariaNodes.forEach(function (el) {
      var k = el.getAttribute("data-i18n-aria");
      var v = current === "en" && typeof EN[k] === "string" ? EN[k] : ARIA_KO[k];
      if (typeof v === "string") el.setAttribute("aria-label", v);
    });
    document.documentElement.setAttribute("lang", current);
    document.title = current === "en" && EN.metaTitle ? EN.metaTitle : koTitle;
    if (descEl) descEl.setAttribute("content", current === "en" && EN.metaDesc ? EN.metaDesc : koDesc);
    var langSel = document.querySelector("[data-lang-select]");
    if (langSel) langSel.value = current;
    var langCode = document.querySelector("[data-lang-code]");
    if (langCode) langCode.textContent = current.toUpperCase();
    try { localStorage.setItem("aidodo-bpo-lang", current); } catch (e) {}
    if (submitBtn && submitting) submitBtn.textContent = tr("sending", "접수 중…");
    syncPilotLinks();
    renderCalc();
    syncTableLabels();
  }

  /* 언어에 맞는 파일럿·요금표 주소로 연결 — EN은 /pilot-2week/en/ (2027-01-02 검수) */
  function syncPilotLinks() {
    var links = document.querySelectorAll('a[href*="/pilot-2week/"]');
    Array.prototype.forEach.call(links, function (a) {
      var h = a.getAttribute("href") || "";
      if (current === "en") {
        if (!/\/pilot-2week\/en\//.test(h)) a.setAttribute("href", h.replace("/pilot-2week/", "/pilot-2week/en/"));
      } else if (/\/pilot-2week\/en\//.test(h)) {
        a.setAttribute("href", h.replace("/pilot-2week/en/", "/pilot-2week/"));
      }
    });
  }

  var langSelect = document.querySelector("[data-lang-select]");
  if (langSelect) langSelect.addEventListener("change", function () { apply(langSelect.value); });

  var stored = null;
  try { stored = localStorage.getItem("aidodo-bpo-lang"); } catch (e) {}
  var q = null;
  try { q = new URLSearchParams(location.search).get("lang"); } catch (e) {}
  if (q === "en" || q === "ko") apply(q);
  else if (stored === "en") apply("en");

  /* ---------- BPO cost calculator (#price) ---------- */
  var calcEls = {
    people: document.getElementById("calcPeople"),
    cost: document.getElementById("calcCost"),
    ratio: document.getElementById("calcRatio"),
    bpo: document.getElementById("calcBpo"),
    peopleOut: document.getElementById("calcPeopleOut"),
    costOut: document.getElementById("calcCostOut"),
    ratioOut: document.getElementById("calcRatioOut"),
    bpoOut: document.getElementById("calcBpoOut"),
    labor: document.getElementById("calcLabor"),
    laborSub: document.getElementById("calcLaborSub"),
    bpoYear: document.getElementById("calcBpoYear"),
    bpoSub: document.getElementById("calcBpoSub"),
    gap: document.getElementById("calcGap"),
    gapSub: document.getElementById("calcGapSub"),
    barLabor: document.getElementById("calcBarLabor"),
    barBpo: document.getElementById("calcBarBpo")
  };

  function numOf(el) {
    var n = parseFloat(el && el.value);
    return isFinite(n) ? n : 0;
  }
  function nf(n) {
    return Math.round(n).toLocaleString(current === "en" ? "en-US" : "ko-KR");
  }
  function fmtWon(v) {
    var man = Math.round(v / 10000);
    if (current === "en") {
      if (man >= 10) {
        var m = man / 100;
        var shown = m >= 10 ? Math.round(m * 10) / 10 : Math.round(m * 100) / 100;
        return "KRW " + shown.toLocaleString("en-US") + "M";
      }
      return "KRW " + (man * 10).toLocaleString("en-US") + "K";
    }
    return nf(man) + "만 원";
  }

  function renderCalc() {
    if (!calcEls || !calcEls.people) return;
    var people = numOf(calcEls.people);
    var perCap = numOf(calcEls.cost) * 10000;
    var ratioPct = numOf(calcEls.ratio);
    var monthly = numOf(calcEls.bpo) * 10000;
    var labor = people * perCap * (ratioPct / 100);
    var bpoYear = monthly * 12;
    var gap = labor - bpoYear;
    /* 효율 여력(절감액)을 1인당 연간 비용으로 나눈 명분 — 5,910만 ÷ 3,500만 ≈ 1.7 */
    var fte = perCap > 0 ? gap / perCap : 0;

    if (calcEls.peopleOut) {
      calcEls.peopleOut.textContent = current === "en"
        ? people + (people === 1 ? " person" : " people")
        : nf(people) + "명";
    }
    if (calcEls.costOut) calcEls.costOut.textContent = fmtWon(perCap);
    if (calcEls.ratioOut) calcEls.ratioOut.textContent = nf(ratioPct) + "%";
    if (calcEls.bpoOut) {
      calcEls.bpoOut.textContent = current === "en" ? fmtWon(monthly) + " / mo" : "월 " + fmtWon(monthly);
    }

    if (calcEls.labor) calcEls.labor.textContent = fmtWon(labor);
    if (calcEls.laborSub) {
      calcEls.laborSub.textContent = current === "en"
        ? people + " × " + fmtWon(perCap) + " × " + nf(ratioPct) + "%"
        : nf(people) + "명 × " + fmtWon(perCap) + " × " + nf(ratioPct) + "%";
    }
    if (calcEls.bpoYear) calcEls.bpoYear.textContent = fmtWon(bpoYear);
    if (calcEls.bpoSub) {
      calcEls.bpoSub.textContent = current === "en"
        ? fmtWon(monthly) + " / mo × 12 (VAT excluded)"
        : "월 " + fmtWon(monthly) + " × 12개월 (VAT 별도)";
    }
    if (calcEls.gap) {
      calcEls.gap.textContent = (gap < 0 ? (current === "en" ? "-" : "−") : "") + fmtWon(Math.abs(gap));
      calcEls.gap.setAttribute("data-state", gap < 0 ? "negative" : "positive");
    }
    if (calcEls.gapSub) {
      calcEls.gapSub.textContent = gap < 0
        ? (current === "en" ? "BPO costs more than the staffing equivalent" : "BPO 연간 비용이 인건비 환산보다 큽니다")
        : (current === "en"
            ? "≈ " + fte.toFixed(1) + " person-years of cost (re-deploy or avoid hiring), per year"
            : "재배치·채용 대체 기준 약 " + fte.toFixed(1) + "명분");
    }
    var max = Math.max(labor, bpoYear, 1);
    if (calcEls.barLabor) calcEls.barLabor.style.width = (labor / max * 100).toFixed(1) + "%";
    if (calcEls.barBpo) calcEls.barBpo.style.width = (bpoYear / max * 100).toFixed(1) + "%";
  }

  Array.prototype.forEach.call(document.querySelectorAll(".cf-range"), function (el) {
    el.addEventListener("input", renderCalc);
    el.addEventListener("change", renderCalc);
  });
  renderCalc();

  /* 좁은 화면 카드형 표 — 각 셀 앞에 열 이름을 붙인다 (KO/EN 재계산) */
  function syncTableLabels() {
    Array.prototype.forEach.call(document.querySelectorAll("table.tbl[data-stack]"), function (tbl) {
      var heads = Array.prototype.map.call(tbl.querySelectorAll("thead th"), function (th) {
        return (th.textContent || "").replace(/\s+/g, " ").trim();
      });
      Array.prototype.forEach.call(tbl.querySelectorAll("tbody tr"), function (row) {
        Array.prototype.forEach.call(row.children, function (cell, i) {
          if (heads[i]) cell.setAttribute("data-label", heads[i]);
        });
      });
    });
  }
  syncTableLabels();

  /* ---------- reveal on scroll ---------- */
  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));
  var staticShot = /[?&]static=1/.test(location.search);
  if (staticShot) {
    /* screenshot / print capture: show every section without scrolling */
    reveals.forEach(function (el) { el.classList.add("in"); });
  } else if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }

  /* ---------- inquiry form ---------- */
  var ENDPOINT = window.KRAX_ENDPOINT || "https://api.aidodo.kr/api/rfq";
  var form = document.getElementById("rfqForm");
  var errEl = document.getElementById("formErr");
  var resultEl = document.getElementById("result");
  var refEl = document.getElementById("refNo");
  var submitBtn = document.getElementById("submitBtn");
  var againBtn = document.getElementById("againBtn");
  var submitting = false;
  var lastId = null;

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function stamp() {
    var d = new Date();
    var off = -d.getTimezoneOffset() / 60;
    var zone = "UTC" + (off >= 0 ? "+" : "") + off;
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
           pad(d.getHours()) + ":" + pad(d.getMinutes()) + " (" + zone + ")";
  }

  function showErr(msg) {
    if (!errEl) return;
    errEl.textContent = msg;
    errEl.classList.add("show");
  }
  function clearErr() { if (errEl) errEl.classList.remove("show"); }

  function showResult(id) {
    lastId = id || null;
    if (refEl) refEl.textContent = id || "—";
    if (form) form.style.display = "none";
    if (resultEl) { resultEl.classList.add("show"); resultEl.scrollIntoView({ block: "center" }); }
  }

  function collect() {
    var cat = document.getElementById("f_category");
    var track = document.getElementById("f_track");
    var trackTxt = track && track.selectedIndex > 0 ? track.options[track.selectedIndex].text : "";
    var msg = document.getElementById("f_message").value.trim();
    return {
      company: document.getElementById("f_company").value.trim(),
      name: document.getElementById("f_name").value.trim(),
      email: document.getElementById("f_email").value.trim(),
      market: document.getElementById("f_market").value.trim(),
      category: cat && cat.selectedIndex > 0 ? cat.options[cat.selectedIndex].text : "",
      quantity: document.getElementById("f_qty").value.trim(),
      /* 계약 트랙 선택은 문의 본문 첫 줄로 함께 전달한다(접수 API 스키마 변경 없이 담당자가 바로 보도록). */
      message: trackTxt ? ("[계약 트랙] " + trackTxt + "\n" + msg) : msg,
      trap: document.getElementById("f_hp").value.trim(),
      vertical: "AI Outsourcing (BPO)",
      role: "BPO",
      source: location.href,
      lang: current,
      at: stamp()
    };
  }

  if (submitBtn) submitBtn.dataset.ko = submitBtn.innerHTML;

  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      clearErr();
      var d = collect();
      if (!d.company || !d.email) { showErr(tr("errRequired", "회사명과 이메일을 입력해 주세요.")); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) { showErr(tr("errEmail", "이메일 주소를 확인해 주세요.")); return; }
      var consentEl = document.getElementById("f_consent");
      if (consentEl && !consentEl.checked) {
        consentEl.setAttribute("aria-invalid", "true");
        consentEl.focus();
        showErr(tr("consentErr", "개인정보 수집·이용에 동의해 주세요."));
        return;
      }
      if (consentEl) consentEl.removeAttribute("aria-invalid");

      var payload = {
        company: d.company,
        name: d.name,
        email: d.email,
        market: d.market,
        category: d.category,
        quantity: d.quantity,
        message: d.message,
        vertical: d.vertical,
        role: d.role,
        source: d.source,
        lang: d.lang,
        at: d.at,
        company_url: d.trap
      };

      submitting = true;
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = tr("sending", "접수 중…"); }

      fetch(ENDPOINT, {
        method: "POST",
        mode: "cors",
        credentials: "include", /* .aidodo.kr SSO 쿠키 → 로그인 회원 member_id 귀속 */
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.assign({ site: "bpo" }, payload))
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          return { status: res.status, body: body };
        });
      }).then(function (r) {
        if (r.status === 201 || r.status === 200) {
          /* 200 은 허니팟(dropped) 이거나 저장 실패 경고일 수 있으므로 id 유무로만 표기한다 */
          showResult(r.body && r.body.id ? r.body.id : null);
        } else if (r.status === 429) {
          showErr(tr("errRate", "접수가 많아 잠시 제한되었습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
        } else if (r.status === 400) {
          var fields = (r.body && r.body.fields) || {};
          if (fields.email) showErr(tr("errEmail", "이메일 주소를 확인해 주세요."));
          else if (fields.company) showErr(tr("errRequired", "회사명과 이메일을 입력해 주세요."));
          else showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
        } else {
          showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
        }
      }).catch(function () {
        showErr(tr("errNetwork", "네트워크 응답이 없습니다. 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
      }).then(function () {
        submitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = tr("btnSubmit", submitBtn.dataset.ko || "문의 접수하기");
        }
      });
    });
  }

  if (againBtn) {
    againBtn.addEventListener("click", function () {
      if (resultEl) resultEl.classList.remove("show");
      if (form) { form.style.display = ""; form.reset(); }
      clearErr();
      var c = document.getElementById("f_company");
      if (c) c.focus();
    });
  }

  /* ---------- 방 카드에서 넘어온 상담 신청 (?bpo=08#inquiry) — 그 방으로 문의 폼을 미리 맞춘다 ---------- */
  (function () {
    var bpo = "";
    try { bpo = String(new URLSearchParams(location.search).get("bpo") || "").trim(); } catch (e) { bpo = ""; }
    if (!bpo) return;
    var ROOMS = {
      "08": {
        value: "BPO-08",
        ko: "렌탈·구독 결제일 사전 안내(BPO-08) 상담 신청 — 결제일 3일 전 안내 전화(추심 아님 · 총 3회 상한).",
        en: "Request a consult for BPO-08 · rental & subscription payment-date reminder — a reminder call 3 days before the billing date (not debt collection · max 3 calls)."
      }
    };
    var r = ROOMS[bpo];
    if (!r) return;
    var cat = document.getElementById("f_category");
    if (cat) {
      for (var i = 0; i < cat.options.length; i++) {
        if (cat.options[i].value === r.value) { cat.selectedIndex = i; break; }
      }
    }
    var msgEl = document.getElementById("f_message");
    if (msgEl && !msgEl.value) msgEl.value = current === "en" ? r.en : r.ko;
    /* 해시 앵커는 첫 레이아웃(폰트·이미지 전)에 잡혀 어긋날 수 있어, 폼을 채운 뒤 한 번 더 문의 섹션으로 내려 준다 */
    var goInquiry = function () {
      try { var sec = document.getElementById("inquiry"); if (sec) sec.scrollIntoView({ block: "start" }); } catch (e) {}
    };
    if (document.readyState === "complete") setTimeout(goInquiry, 80);
    else window.addEventListener("load", function () { setTimeout(goInquiry, 80); });
  })();
})();
