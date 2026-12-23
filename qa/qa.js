/* bpo.aidodo.kr/qa/ — BPO 10호 · 통화 품질(QA) 100% 전수 점검 (100% 가상 예시)
 * 실서버: GET https://api.aidodo.kr/v1/bpo/qa-demo — 가상 녹취 3건(94/74/52점) 자동 채점 결과.
 * 실제 전화 발신 0건 · 실제 인명·개인정보·고객사명 0건. 이 화면은 읽기 전용 시연이다. */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var API = (new URLSearchParams(location.search).get("api") || "https://api.aidodo.kr").replace(/\/+$/, "");
  var state = { data: null, selected: null, cards: [] };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function gradeKey(g) { return g === "우수" ? "good" : g === "보통" ? "mid" : "low"; }
  function durFmt(sec) {
    var s = Math.max(0, Math.round(Number(sec) || 0));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function statusLabel(st) { return st === "fail" ? "주의" : st === "warn" ? "보완" : "통과"; }

  function fetchJSON(url) {
    return fetch(url, { credentials: "omit", headers: { Accept: "application/json" } }).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        if (!r.ok || !d) {
          var m = (d && (d.message || d.error)) || ("HTTP " + r.status);
          throw new Error(typeof m === "string" ? m : "HTTP " + r.status);
        }
        return d;
      });
    });
  }

  function renderStats(d) {
    var recs = d.recordings || [];
    var avg = recs.length ? recs.reduce(function (s, r) { return s + (Number(r.score) || 0); }, 0) / recs.length : 0;
    var counts = { 우수: 0, 보통: 0, 주의: 0 };
    recs.forEach(function (r) { if (counts[r.grade] != null) counts[r.grade] += 1; });
    var el = $("qaStats");
    if (!el) return;
    el.innerHTML =
      '<article class="qa-stat"><p class="k">전수 점검</p><p class="v">' + esc(d.inspection && d.inspection.coverage) + '</p><p class="s">샘플링 ' + esc(d.inspection && d.inspection.sampled) + '% · 가상 예시 ' + esc(recs.length) + '건</p></article>' +
      '<article class="qa-stat"><p class="k">평균 점수</p><p class="v">' + avg.toFixed(1) + '<small style="font-size:12px;font-weight:700;color:#5B667A"> / 100</small></p><p class="s">6개 항목 자동 채점 합계</p></article>' +
      '<article class="qa-stat"><p class="k">등급 분포</p><p class="v">우수 ' + counts.우수 + ' · 보통 ' + counts.보통 + ' · 주의 ' + counts.주의 + '</p><p class="s">90 이상 우수 · 70 이상 보통</p></article>' +
      '<article class="qa-stat"><p class="k">실제 통화</p><p class="v">0건</p><p class="s">실제 전화 발신 0건 · 100% 가상 예시</p></article>';
  }

  function renderCards(d) {
    var wrap = $("qaCards");
    if (!wrap) return;
    wrap.innerHTML = "";
    state.cards = [];
    (d.recordings || []).forEach(function (r) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "qa-card" + (state.selected === r.id ? " is-on" : "");
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", state.selected === r.id ? "true" : "false");
      b.setAttribute("data-qa-id", r.id);
      b.innerHTML =
        '<span class="qch"><span class="qlabel">' + esc(r.label) + '</span><span class="qa-grade ' + gradeKey(r.grade) + '">' + esc(r.grade) + '</span></span>' +
        '<span class="qch"><span class="qtitle">' + esc(r.title) + '</span><span class="qscore">' + esc(r.score) + '<small>/100</small></span></span>' +
        '<span class="qmeta">' + esc(r.channel === "inbound" ? "인바운드" : r.channel) + ' · ' + esc(String(r.language || "").toUpperCase()) + ' · ' + durFmt(r.duration_sec) + ' · ' + esc(r.received_at) + '</span>';
      b.addEventListener("click", function () { select(r.id); });
      wrap.appendChild(b);
      state.cards.push(b);
    });
  }

  function renderDetail(rec) {
    var box = $("qaDetail");
    if (!box) return;
    var flags = [];
    flags.push(rec.ai_disclosure_present
      ? '<span class="qa-flag ok"><span class="fi">AI 고지</span> 첫 응대 고지 확인</span>'
      : '<span class="qa-flag bad"><span class="fi">AI 고지</span> 누락</span>');
    if ((rec.prohibited_phrases || []).length) {
      flags.push('<span class="qa-flag bad"><span class="fi">금지 표현</span> ' + rec.prohibited_phrases.length + '건 · ' + esc(rec.prohibited_phrases.join(", ")) + '</span>');
    } else {
      flags.push('<span class="qa-flag ok"><span class="fi">금지 표현</span> 0건</span>');
    }
    flags.push(rec.resolved
      ? '<span class="qa-flag ok"><span class="fi">해결 여부</span> 해결 확인</span>'
      : '<span class="qa-flag warn"><span class="fi">해결 여부</span> 미해결 · 확인 없음</span>');
    flags.push(rec.human_handoff_needed
      ? '<span class="qa-flag warn"><span class="fi">사람 이관</span> 필요</span>'
      : '<span class="qa-flag ok"><span class="fi">사람 이관</span> 불필요</span>');

    var rows = (rec.items || []).map(function (it) {
      return '<tr>' +
        '<td class="item">' + esc(it.label) + '</td>' +
        '<td class="num">' + esc(it.max) + '</td>' +
        '<td class="num"><b>' + esc(it.score) + '</b></td>' +
        '<td><span class="qa-st ' + esc(it.status) + '">' + statusLabel(it.status) + '</span></td>' +
        '<td class="ev">' + esc(it.evidence) + (it.note ? '<div class="nt">' + esc(it.note) + '</div>' : '') + '</td>' +
        '</tr>';
    }).join("");

    var improves = (rec.improvements || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
    var turns = (rec.transcript || []).map(function (t) {
      var ai = t.speaker === "AI";
      return '<li class="qa-turn ' + (ai ? "ai" : "cust") + '"><span class="who">' + esc(t.speaker) + '</span><span class="tx">' + esc(t.text) + '</span></li>';
    }).join("");

    box.innerHTML =
      '<div class="qa-dhead">' +
        '<div>' +
          '<p class="qk">가상 녹취 · 자동 채점 결과</p>' +
          '<h3>' + esc(rec.title) + '</h3>' +
          '<p class="qmeta">' + esc(rec.label) + ' · ' + esc(rec.channel === "inbound" ? "인바운드" : rec.channel) + ' · ' + esc(String(rec.language || "").toUpperCase()) + ' · ' + durFmt(rec.duration_sec) + ' · ' + esc(rec.received_at) + '</p>' +
        '</div>' +
        '<div class="qa-dscore"><span class="qa-grade ' + gradeKey(rec.grade) + '">' + esc(rec.grade) + '</span><span class="num">' + esc(rec.score) + '<small>/100</small></span></div>' +
      '</div>' +
      '<div class="qa-dbody">' +
        '<div class="qa-flags">' + flags.join("") + '</div>' +
        '<div class="qa-summary"><div class="sl">AI 요약</div><p>' + esc(rec.summary) + '</p></div>' +
        '<div class="qa-block">' +
          '<h4>항목별 채점표 <span class="n">6항목 · 100점</span></h4>' +
          '<div class="qa-tbl-wrap"><table class="qa-tbl">' +
            '<thead><tr><th>항목</th><th class="num">배점</th><th class="num">점수</th><th>판정</th><th>근거 · 감점 사유</th></tr></thead>' +
            '<tbody>' + rows + '</tbody>' +
            '<tfoot><tr><td class="item">합계</td><td class="num">' + esc(rec.max_score) + '</td><td class="num"><b>' + esc(rec.score) + '</b></td><td><span class="qa-grade ' + gradeKey(rec.grade) + '">' + esc(rec.grade) + '</span></td><td class="nt">항목 배점 합계로 자동 계산</td></tr></tfoot>' +
          '</table></div>' +
        '</div>' +
        '<div class="qa-block">' +
          '<h4>개선 포인트 <span class="n">' + (rec.improvements || []).length + '건</span></h4>' +
          '<ol class="qa-improve">' + improves + '</ol>' +
        '</div>' +
        '<div class="qa-block">' +
          '<details class="qa-transcript"><summary>가상 녹취 자막 보기 (' + (rec.transcript || []).length + '턴 · 100% 가상)</summary><ol class="qa-turns">' + turns + '</ol></details>' +
        '</div>' +
      '</div>';
  }

  function select(id) {
    if (!state.data) return;
    var rec = null;
    for (var i = 0; i < state.data.recordings.length; i++) {
      if (state.data.recordings[i].id === id) { rec = state.data.recordings[i]; break; }
    }
    if (!rec) return;
    state.selected = rec.id;
    state.cards.forEach(function (b) {
      var on = b.getAttribute("data-qa-id") === rec.id;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    renderDetail(rec);
  }

  function renderCriteria(d) {
    var el = $("qaCriteria");
    if (!el) return;
    var desc = {
      ai_disclosure: "첫 응대에 \"본 통화는 AI 상담원이 안내합니다\" 고지를 밝혔는지.",
      prohibited: "보장·단정·과장 표현(\"100%\", \"무조건\", \"확정\" 등)이 없는지.",
      resolution: "문의한 내용을 정확히 안내하고 고객 확인으로 해결을 마무리했는지.",
      handoff: "환불·결제 변경·쿠폰·분쟁 등 권한 밖 요청을 사람에게 적절히 이관했는지.",
      privacy: "카드번호·비밀번호·인증번호 등 민감정보를 요구하거나 따라 말하지 않았는지.",
      attitude: "경청·공감과 정중한 종료 인사까지 응대 태도."
    };
    el.innerHTML = (d.items || []).map(function (it, i) {
      return '<article><p class="ck">0' + (i + 1) + ' · ' + esc(it.max) + '점</p><p class="cl">' + esc(it.label) + '</p><p class="cd">' + esc(desc[it.key] || "") + '</p></article>';
    }).join("");
  }

  function boot() {
    var loading = $("qaLoading");
    fetchJSON(API + "/v1/bpo/qa-demo")
      .then(function (d) {
        if (!d || !d.ok || !Array.isArray(d.recordings)) throw new Error("응답 형식이 올바르지 않습니다.");
        state.data = d;
        state.selected = d.recordings[0] ? d.recordings[0].id : null;
        if (loading) loading.hidden = true;
        var noteEl = $("qaNote");
        if (noteEl && d.note) noteEl.textContent = d.note;
        renderStats(d);
        renderCards(d);
        renderCriteria(d);
        if (state.selected) renderDetail(d.recordings[0]);
        document.body.setAttribute("data-qa-ready", "1");
      })
      .catch(function (err) {
        if (loading) loading.hidden = true;
        var box = $("qaDetail");
        if (box) {
          box.innerHTML = '<div class="qa-err">시연 데이터를 불러오지 못했습니다 — ' + esc(err && err.message ? err.message : "연결 오류") +
            '. 잠시 뒤 <button type="button" class="btn btn-sm" id="qaRetry" style="margin-left:6px">다시 시도</button> 해 주세요. (실제 전화 발신 0건 · 가상 예시)</div>';
          var btn = $("qaRetry");
          if (btn) btn.addEventListener("click", function () { location.reload(); });
        }
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
