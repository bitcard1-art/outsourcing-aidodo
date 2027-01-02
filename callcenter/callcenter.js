/* AI 콜센터 운영 콘솔 — bpo.aidodo.kr/callcenter/ · api.aidodo.kr/v1/bpo 실연동 */
(function () {
  "use strict";

  var API = (function () {
    var h = location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return "http://127.0.0.1:8819";
    return "https://api.aidodo.kr";
  })();
  var TENANT = "krsys-edc";

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  function fmtTime(iso) {
    if (!iso) return "–";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16);
    var p = function (n) { return String(n).padStart(2, "0"); };
    return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function fmtDur(sec) {
    var n = Number(sec);
    if (!isFinite(n) || n <= 0) return "–";
    return Math.floor(n / 60) + "분 " + (n % 60) + "초";
  }
  var STATUS_LABEL = {
    awaiting_approval: "승인 대기", queued: "발신 대기", approved: "승인됨", rejected: "반려",
    dnc_blocked: "DNC 차단", night_blocked: "야간 차단", blocked: "차단", completed: "완료",
    done: "완료", in_progress: "통화 중", dialing: "발신 중", failed: "실패", "no-answer": "부재중", busy: "통화중"
  };
  function statusChip(s) {
    return '<span class="st ' + esc(s) + '">' + esc(STATUS_LABEL[s] || s || "–") + "</span>";
  }

  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", headers: {} };
    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    if (opts.signal) init.signal = opts.signal;
    return fetch(API + path, init).then(function (r) {
      var ct = r.headers.get("content-type") || "";
      if (ct.indexOf("json") < 0) return r.text().then(function (t) { throw new Error("HTTP " + r.status + " " + t.slice(0, 120)); });
      return r.json().then(function (j) {
        if (!r.ok) {
          var msg = j.detail || j.error || ("HTTP " + r.status);
          var e = new Error(msg); e.payload = j; e.status = r.status; throw e;
        }
        return j;
      });
    });
  }

  /* ───────── 상태 배지 ───────── */
  function pill(el, label, text, cls) {
    if (!el) return;
    el.className = "pill" + (cls ? " " + cls : "");
    el.innerHTML = "<b>" + esc(label) + "</b> " + esc(text);
  }

  function loadHealth() {
    api("/v1/bpo/callcenter/health").then(function (h) {
      var db = h.store === "supabase" ? "Supabase 영속화" : (h.store === "memory" ? "메모리(미적용)" : h.store);
      pill($("pillDb"), "DB", db, h.store === "supabase" ? "ok" : "warn");
      pill($("pillVoice"), "음성", h.voice && h.voice.available ? "Gemini 자연음성 " + h.voice.voices + "종" : "브라우저 합성", h.voice && h.voice.available ? "ok" : "warn");
      pill($("pillAgents"), "상담원", h.agents + "명 라우팅", "ok");
      pill($("pillApi"), "API", "연결됨 v" + h.version, "ok");
      if (h.store_error) $("kpiNote").textContent = "DB 상태: " + h.store + " · " + h.store_error;
    }).catch(function (err) {
      pill($("pillDb"), "DB", "확인 실패", "bad");
      pill($("pillApi"), "API", err.message.slice(0, 40), "bad");
    });
  }

  /* ───────── 상담원 라우팅 ───────── */
  function loadAgents() {
    api("/v1/bpo/agents").then(function (j) {
      var grid = $("agentGrid");
      grid.innerHTML = (j.agents || []).map(function (a) {
        return '<article class="agent-card">' +
          '<p class="role">' + esc(a.label) + "</p>" +
          "<b>" + esc(a.name) + "</b>" +
          '<p class="car">' + esc(a.career) + "</p>" +
          "<ul>" + (a.tags || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" +
          '<a href="' + esc(a.card_url) + '" target="_blank" rel="noopener">판크 명함 열기 ↗</a>' +
          "</article>";
      }).join("");
    }).catch(function () { $("agentGrid").innerHTML = '<p class="cc-empty">상담원 목록을 불러오지 못했습니다.</p>'; });
  }

  /* ───────── KPI · 큐 ───────── */
  var calls = [];
  var selectedId = null;

  function renderKpi(k) {
    $("kpiInbound").textContent = k.inbound;
    $("kpiOutbound").textContent = k.outbound;
    $("kpiResolved").textContent = k.ai_resolved;
    $("kpiResolvedSub").textContent = "자동 해결률 " + Math.round((k.auto_resolved_rate || 0) * 100) + "%";
    $("kpiAwaiting").textContent = k.awaiting_approval;
    $("kpiDnc").textContent = k.dnc_blocked;
    $("kpiDncSub").textContent = "수신거부 등록 " + (k.dnc_total || 0) + "건";
  }

  function renderCalls() {
    var tb = $("callRows");
    if (!calls.length) {
      tb.innerHTML = '<tr><td colspan="6" class="cc-empty">아직 콜이 없습니다 — 아래 <b>웹 음성</b>에서 한 번 말해 보면 인바운드 1건이 이 큐에 쌓입니다.</td></tr>';
      return;
    }
    tb.innerHTML = calls.map(function (c) {
      var agent = c.agent ? "<b>" + esc(c.agent.name) + " · " + esc(c.agent.career) + "</b><span>" + esc(c.agent.label) + "</span>" : "<span>–</span>";
      return '<tr data-id="' + esc(c.id) + '"' + (c.id === selectedId ? ' class="is-sel"' : "") + ">" +
        '<td data-label="시각"><span class="cc-when">' + esc(fmtTime(c.created_at)) + "</span></td>" +
        '<td data-label="구분"><span class="cc-dir ' + (c.direction === "inbound" ? "in" : "out") + '">' + (c.direction === "inbound" ? "인바운드" : "아웃바운드") + "</span></td>" +
        '<td data-label="번호"><span class="cc-phone">' + esc(c.phone_masked || "–") + '</span><span class="cc-sub2">' + esc(c.channel || "") + "</span></td>" +
        '<td data-label="고객·문의"><b>' + esc(c.customer_label || "고객") + "</b><span class=cc-sub2>" + esc((c.subject || c.transcript_masked || "").slice(0, 46)) + "</span></td>" +
        '<td data-label="상태">' + statusChip(c.status) + "</td>" +
        '<td data-label="상담원" class="cc-agent-cell">' + agent + "</td>" +
        "</tr>";
    }).join("");
    Array.prototype.forEach.call(tb.querySelectorAll("tr[data-id]"), function (tr) {
      tr.addEventListener("click", function () { selectCall(tr.getAttribute("data-id")); });
    });
  }

  function loadCalls() {
    var q = [];
    var d = $("fDirection").value, s = $("fStatus").value;
    if (d) q.push("direction=" + encodeURIComponent(d));
    if (s) q.push("status=" + encodeURIComponent(s));
    q.push("tenant=" + TENANT);
    q.push("limit=60");
    return api("/v1/bpo/calls?" + q.join("&")).then(function (j) {
      calls = j.calls || [];
      renderKpi(j.kpi || {});
      renderCalls();
      if (selectedId && !calls.some(function (c) { return c.id === selectedId; })) selectedId = null;
      return j;
    }).catch(function (err) {
      $("callRows").innerHTML = '<tr><td colspan="6" class="cc-empty">큐를 불러오지 못했습니다: ' + esc(err.message) + "</td></tr>";
    });
  }

  /* ───────── 상세 · 승인/반려 ───────── */
  var detailSeq = 0;
  function selectCall(id) {
    selectedId = id;
    renderCalls();
    // 목록 필터(예: 승인 대기)에서 빠진 콜도 상세는 열려야 하므로 단건 API 로 읽는다.
    // 늦게 도착한 이전 요청이 최신 상세를 덮어쓰지 않도록 순번으로 막는다.
    var seq = ++detailSeq;
    api("/v1/bpo/calls/" + encodeURIComponent(id)).then(function (j) {
      if (seq !== detailSeq || selectedId !== id) return;
      renderDetail(j.call, j.events || []);
    }).catch(function (err) {
      if (seq !== detailSeq) return;
      $("detailEmpty").hidden = false;
      var box = $("detailBody");
      box.hidden = false;
      box.innerHTML = '<p class="d-msg err">콜 상세를 불러오지 못했습니다: ' + esc(err.message) + "</p>";
    });
  }

  function renderDetail(c, events) {
    if (!c) return;
    $("detailEmpty").hidden = true;
    var box = $("detailBody");
    box.hidden = false;
    var agent = c.agent
      ? '<div class="d-agent"><span class="av">' + esc((c.agent.name || "AI").slice(0, 1)) + "</span>" +
        "<div><b>" + esc(c.agent.name) + " · " + esc(c.agent.career || "") + "</b><p>" + esc(c.agent.label || "") + "</p></div>" +
        '<a href="' + esc(c.agent.card_url) + '" target="_blank" rel="noopener">명함 ↗</a></div>'
      : "";
    var canDecide = ["awaiting_approval", "queued", "in_progress", "dialing"].indexOf(c.status) >= 0;
    box.innerHTML =
      '<div class="d-head"><div><h3>' + esc(c.direction === "inbound" ? "인바운드" : "아웃바운드") + " · " + esc(c.phone_masked || c.customer_label || "고객") + "</h3>" +
      "<p>" + esc(fmtTime(c.created_at)) + " · " + esc(c.channel || "") + " · " + esc(c.id) + "</p></div>" + statusChip(c.status) + "</div>" +
      (c.decision_basis ? '<p class="d-basis"><b>판정 근거</b> — ' + esc(c.decision_basis) + "</p>" : "") +
      agent +
      '<dl class="d-kv">' +
      "<dt>주제</dt><dd>" + esc(c.subject || "–") + "</dd>" +
      "<dt>분류</dt><dd>" + esc(c.category || "–") + (c.ppr_rule ? " · " + esc(c.ppr_rule) : "") + "</dd>" +
      "<dt>마스킹 발화</dt><dd>" + esc((c.transcript_masked || "–").slice(0, 240)) + "</dd>" +
      "<dt>AI 답변</dt><dd>" + esc((c.reply_text || "–").slice(0, 200)) + "</dd>" +
      "<dt>통화 시간</dt><dd>" + esc(fmtDur(c.duration_sec)) + "</dd>" +
      "<dt>발신 예약</dt><dd>" + esc(c.scheduled_at ? fmtTime(c.scheduled_at) + " (KST)" : "–") + "</dd>" +
      "<dt>수신 동의</dt><dd>" + (c.consent ? "확인" : "미확인") + "</dd>" +
      (c.decided_by ? "<dt>처리자</dt><dd>" + esc(c.decided_by) + " · " + esc(fmtTime(c.decided_at)) + "</dd>" : "") +
      "</dl>" +
      (canDecide ?
        '<div class="d-actions">' +
        '<div class="row2"><input type="text" id="dBy" placeholder="승인자 이름 (필수)"><input type="text" id="dNote" placeholder="사유·메모 (반려는 필수)"></div>' +
        '<div class="row2"><button class="btn btn-sm btn-approve" id="dApprove" type="button">승인 — D+1 09:00 발신 예약</button>' +
        '<button class="btn btn-sm btn-reject" id="dReject" type="button">반려 — 재확인으로</button></div>' +
        '<p class="d-msg" id="dMsg"></p></div>'
        : '<p class="d-msg">' + (c.decision ? "처리 완료(" + esc(STATUS_LABEL[c.decision] || c.decision) + ") — 결과는 감사로그에 남았습니다." : "이 콜은 이미 종료되어 승인 대상이 아닙니다.") + "</p>") +
      '<ul class="d-events" id="dEvents"><li>감사로그 불러오는 중…</li></ul>';

    var byInput = $("dBy");
    if (byInput) byInput.value = localStorage.getItem("aidodo.cc.approver") || "";
    if ($("dApprove")) $("dApprove").addEventListener("click", function () { decide(c.id, "approved"); });
    if ($("dReject")) $("dReject").addEventListener("click", function () { decide(c.id, "rejected"); });

    var ev = (events || []).map(function (e) {
      return "<li><b>" + esc(ACTION_LABEL[e.action] || e.action) + "</b> · " + esc(e.actor || "system") +
        ' <time>' + esc(fmtTime(e.created_at)) + "</time>" + (e.basis ? "<br>" + esc(e.basis) : "") + "</li>";
    }).join("");
    if ($("dEvents")) $("dEvents").innerHTML = ev || "<li>기록 없음</li>";
  }

  var ACTION_LABEL = {
    "call.approved": "담당자 승인", "call.rejected": "담당자 반려",
    "call.outbound.queued": "아웃바운드 큐 등록", "call.outbound.awaiting_approval": "승인 대기로 멈춤",
    "call.outbound.dnc_blocked": "DNC 차단", "call.outbound.night_blocked": "야간 차단",
    "call.outbound.blocked": "동의 미확인 차단", "dnc.registered": "수신거부 등록", "dnc.released": "수신거부 해제"
  };

  function decide(id, decision) {
    var by = ($("dBy") && $("dBy").value || "").trim();
    var note = ($("dNote") && $("dNote").value || "").trim();
    var msg = $("dMsg");
    if (!by) { msg.className = "d-msg err"; msg.textContent = "승인자 이름이 필요합니다(누가 확정했는지 감사로그에 남습니다)."; return; }
    if (decision === "rejected" && !note) { msg.className = "d-msg err"; msg.textContent = "반려에는 사유가 필요합니다."; return; }
    localStorage.setItem("aidodo.cc.approver", by);
    msg.className = "d-msg";
    msg.textContent = "처리 중…";
    api("/v1/bpo/calls/" + encodeURIComponent(id) + "/decision", { method: "POST", body: { decision: decision, by: by, note: note } })
      .then(function (j) {
        msg.className = "d-msg ok";
        msg.textContent = j.next || "처리했습니다.";
        if (j.storage && j.storage !== "supabase") msg.textContent += " (저장: " + j.storage + ")";
        return loadCalls().then(function () { selectCall(id); });
      })
      .catch(function (err) {
        msg.className = "d-msg err";
        msg.textContent = "실패: " + err.message;
      });
  }

  /* ───────── 음성: 브라우저 TTS 랭킹 + Gemini 자연음성 ───────── */
  var ttsVoices = [{ id: "Kore", label: "코레 · 차분한 여성(권장)" }];
  var ttsAvailable = true;
  var audioCache = {};
  var currentAudio = null;

  function loadVoices() {
    api("/v1/bpo/voice/voices").then(function (j) {
      ttsAvailable = !!j.available;
      ttsVoices = j.voices || ttsVoices;
      var sel = $("vVoice");
      sel.innerHTML = ttsVoices.map(function (v) {
        return '<option value="' + esc(v.id) + '">' + esc(v.label) + "</option>";
      }).join("");
      sel.value = j.default_voice || "Kore";
      if (!ttsAvailable) {
        $("vEngine").value = "instant";
        pill($("pillVoice"), "음성", "브라우저 합성(서버 TTS 미설정)", "warn");
      }
    }).catch(function () { ttsAvailable = false; $("vEngine").value = "instant"; });
  }

  // 브라우저 음성 중 가장 자연스러운 한국어 음성을 고른다(기계음 기본값 회피).
  function pickBrowserVoice() {
    if (!window.speechSynthesis) return null;
    var all = window.speechSynthesis.getVoices() || [];
    var ko = all.filter(function (v) { return /^ko([-_]|$)/i.test(v.lang || "") || /korean/i.test(v.name || ""); });
    var pool = ko.length ? ko : all;
    var score = function (v) {
      var n = (v.name || "").toLowerCase(), s = 0;
      if (/google/.test(n)) s += 6;
      if (/natural|neural|premium|enhanced|wavenet/.test(n)) s += 5;
      if (/yuna|sora|heami|seoyeon|kyuri|jimin|sumi/.test(n)) s += 3;
      if (v.localService === false) s += 2;   // 서버(네트워크) 음성이 대체로 자연스럽다
      if (/espeak|compact|fallback/.test(n)) s -= 6;
      return s;
    };
    return pool.sort(function (a, b) { return score(b) - score(a); })[0] || null;
  }

  function speakBrowser(text) {
    if (!window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      var v = pickBrowserVoice();
      if (v) { u.voice = v; u.lang = v.lang || "ko-KR"; } else { u.lang = "ko-KR"; }
      u.rate = 0.98; u.pitch = 1.02; u.volume = 1;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }

  function splitSentences(text) {
    var t = String(text || "").trim();
    if (!t) return [];
    var parts = t.match(/[^.!?。\n]+[.!?。]?/g) || [t];
    var out = [];
    parts.forEach(function (p) {
      p = p.trim();
      if (!p) return;
      if (p.length > 110) {
        p.split(/,|、/).forEach(function (q) { if (q.trim()) out.push(q.trim()); });
      } else out.push(p);
    });
    // 너무 짧은 조각("네." 등)은 자연음성 합성이 실패하기 쉬워 앞뒤 문장과 합친다.
    var merged = [];
    out.forEach(function (p) {
      if (merged.length && p.length < 12) merged[merged.length - 1] += " " + p;
      else merged.push(p);
    });
    return merged.slice(0, 6);
  }

  function ttsBlobUrl(text, voice) {
    var key = voice + "|" + text;
    if (audioCache[key]) return Promise.resolve(audioCache[key]);
    return fetch(API + "/v1/bpo/voice/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text, voice: voice })
    }).then(function (r) {
      if (!r.ok || (r.headers.get("content-type") || "").indexOf("audio") < 0) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          throw new Error(j.error || ("tts_http_" + r.status));
        });
      }
      return r.blob().then(function (b) {
        var url = URL.createObjectURL(b);
        audioCache[key] = url;
        return url;
      });
    });
  }

  function playUrl(url) {
    return new Promise(function (resolve) {
      try {
        if (currentAudio) { currentAudio.pause(); currentAudio = null; }
        var a = new Audio(url);
        currentAudio = a;
        a.onended = resolve;
        a.onerror = resolve;
        var p = a.play();
        if (p && p.catch) p.catch(function () { resolve(); });
      } catch (e) { resolve(); }
    });
  }

  // 고품질 자연음성은 Gemini TTS 가 문장 길이에 따라 10~60초 걸린다.
  //  → 서버에 비동기 합성(job)을 걸고, 준비되면 재생한다. 같은 문장은 캐시로 즉시 재생.
  var naturalJobs = {};   // text|voice → {url}
  var naturalPending = {};

  function ttsStatus(text, cls) {
    var el = $("ttsStatus");
    if (!el) return;
    el.className = "cc-voice-status" + (cls ? " " + cls : "");
    el.innerHTML = text || "";
  }

  function playUrl(url) {
    return new Promise(function (resolve) {
      try {
        if (currentAudio) { currentAudio.pause(); currentAudio = null; }
        var a = new Audio(url);
        currentAudio = a;
        a.onended = resolve;
        a.onerror = resolve;
        var p = a.play();
        if (p && p.catch) p.catch(function () { resolve(); });
      } catch (e) { resolve(); }
    });
  }

  function addReplayChip(btnText, onClick) {
    var turns = document.querySelectorAll("#talkLog .turn.ai");
    var last = turns[turns.length - 1];
    if (!last) return;
    var old = last.querySelector(".replay");
    if (old) old.remove();
    var b = document.createElement("button");
    b.type = "button";
    b.className = "chip replay";
    b.style.marginTop = "6px";
    b.textContent = btnText;
    b.addEventListener("click", onClick);
    last.appendChild(b);
  }

  // 비동기 합성 → 준비되면 blob URL 반환
  function requestNatural(text, voice, onProgress) {
    var key = voice + "|" + text;
    if (naturalJobs[key]) return Promise.resolve(naturalJobs[key]);
    if (naturalPending[key]) return naturalPending[key];
    var started = Date.now();
    naturalPending[key] = new Promise(function (resolve, reject) {
      fetch(API + "/v1/bpo/voice/tts/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text, voice: voice })
      }).then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok) throw new Error(j.error || ("job_" + r.status));
          return j;
        });
      }).then(function (job) {
        if (job.status === "ready") return job;
        var tick = setInterval(function () {
          var sec = Math.round((Date.now() - started) / 1000);
          if (onProgress) onProgress(sec);
        }, 1000);
        return new Promise(function (res2, rej2) {
          var tries = 0;
          var poll = setInterval(function () {
            tries += 1;
            if (tries > 90) { clearInterval(poll); clearInterval(tick); rej2(new Error("tts_timeout")); return; }
            fetch(API + "/v1/bpo/voice/tts/jobs/" + encodeURIComponent(job.job_id))
              .then(function (x) { return x.json(); })
              .then(function (st) {
                if (st.status === "ready") { clearInterval(poll); clearInterval(tick); res2(st); }
                else if (st.status === "failed") { clearInterval(poll); clearInterval(tick); rej2(new Error(st.error || "tts_failed")); }
              })
              .catch(function () {});
          }, 2000);
        });
      }).then(function (st) {
        return fetch(API + (st.audio_url || "")).then(function (r) {
          if (!r.ok) throw new Error("audio_" + r.status);
          return r.blob();
        });
      }).then(function (blob) {
        var url = URL.createObjectURL(blob);
        naturalJobs[key] = url;
        delete naturalPending[key];
        resolve(url);
      }).catch(function (err) {
        delete naturalPending[key];
        reject(err);
      });
    });
    return naturalPending[key];
  }

  // 문장이 길면 첫 문장 위주로 잘라 합성 시간을 줄인다(전체는 화면에 그대로).
  function spokenText(text) {
    var t = String(text || "").trim();
    if (t.length <= 90) return t;
    var m = t.match(/^[\s\S]{0,90}?[.!?。]/);
    return (m ? m[0] : t.slice(0, 90)).trim();
  }

  function speakNatural(text, voice, fallbackAtMs) {
    var say = spokenText(text);
    if (!say) return Promise.resolve(false);
    var key = voice + "|" + say;
    if (naturalJobs[key]) {
      ttsStatus("🔊 고품질 AI 음성 재생 중…", "on");
      return playUrl(naturalJobs[key]).then(function () { return true; });
    }
    var fellBack = false;
    var timer = setTimeout(function () {
      fellBack = true;
      speakBrowser(say);
      ttsStatus("고품질 음성 준비가 늦어 우선 브라우저 음성으로 읽었습니다 — 준비되면 아래 ▶ 버튼으로 다시 들을 수 있습니다.", "");
    }, fallbackAtMs || 15000);
    return requestNatural(say, voice, function (sec) {
      if (!fellBack) ttsStatus("AI 자연음성 합성 중… " + sec + "초 (문장이 길수록 오래 걸립니다)", "");
    }).then(function (url) {
      clearTimeout(timer);
      if (!fellBack) {
        ttsStatus("🔊 AI 자연음성 재생 중…", "on");
        return playUrl(url).then(function () { return true; });
      }
      addReplayChip("▶ 자연음성으로 다시 듣기", function () { playUrl(url); });
      return true;
    }).catch(function (err) {
      clearTimeout(timer);
      if (!fellBack) speakBrowser(say);
      ttsStatus("자연음성 합성 실패(" + err.message + ") — 이 기기의 한국어 음성으로 읽었습니다.", "");
      return false;
    });
  }

  function speak(text) {
    var engine = $("vEngine").value;
    var voice = $("vVoice").value || "Kore";
    var say = spokenText(text);
    if (engine === "natural" && ttsAvailable) {
      return speakNatural(text, voice, 15000);
    }
    speakBrowser(say);
    if (ttsAvailable) {
      ttsStatus("실시간 재생 — " + ((pickBrowserVoice() && pickBrowserVoice().name) || "기본 음성") + " · 고품질 AI 음성은 위 엔진을 바꿔 들을 수 있습니다.", "");
    }
    return Promise.resolve(true);
  }

  /* ───────── 웹 음성 세션 ───────── */
  function addTurn(who, text, meta) {
    var log = $("talkLog");
    var div = document.createElement("div");
    div.className = "turn " + (who === "me" ? "me" : "ai");
    div.innerHTML = "<b>" + (who === "me" ? "고객(나)" : "AI 상담원") + "</b><p>" + esc(text) + "</p>" + (meta ? '<span class="meta">' + meta + "</span>" : "");
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
  }

  function sendTurn(text) {
    text = String(text || "").trim();
    if (!text) return;
    addTurn("me", text);
    $("voiceText").value = "";
    var st = $("voiceStatus");
    st.className = "cc-voice-status";
    st.textContent = "실서버(api.aidodo.kr)가 개인정보를 마스킹하고 판정하는 중…";
    api("/v1/bpo/voice/session", { method: "POST", body: { tenant_slug: TENANT, transcript_turn: text, lang: "ko" } })
      .then(function (j) {
        addTurn("ai", j.reply_text || "(응답 없음)", "판정: " + esc(j.escalation_reason || "") + (j.assigned_agent ? " · 배정: " + esc(j.assigned_agent.name) + "(" + esc(j.assigned_agent.career) + ")" : ""));
        st.className = "cc-voice-status on";
        st.textContent = (j.escalate_to_human ? "⚠️ 사람 승인/연결 필요 — 승인 대기로 멈췄습니다" : "✅ AI 1차 응대 완료") +
          " · 상태 " + j.status + " · 저장 " + (j.storage || "–") + " · 콜 " + (j.call_id || "–");
        $("vsVerdict").textContent = j.status + (j.escalate_to_human ? " · 에스컬레이션(" + (j.escalation_reason || "") + ")" : " · 자동 처리");
        $("vsAgent").textContent = j.assigned_agent ? j.assigned_agent.name + " · " + j.assigned_agent.label + " (" + j.assigned_agent.career + ")" : "배정 없음(자동 해결)";
        $("vsMasked").textContent = j.masked_turn || "–";
        $("vsCall").textContent = (j.call_id || "–") + " · " + (j.storage || "");
        speak(j.reply_text || "");
        loadCalls();
      })
      .catch(function (err) {
        st.className = "cc-voice-status err";
        st.textContent = "연결 오류: " + err.message;
      });
  }

  var recognition = null;
  function startMic() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var btn = $("micBtn");
    if (!SR) { $("voiceStatus").textContent = "이 브라우저는 음성 인식을 지원하지 않습니다 — 아래 입력창에 문장을 입력해 주세요."; return; }
    if (recognition) { try { recognition.stop(); } catch (e) {} recognition = null; btn.classList.remove("rec"); btn.setAttribute("aria-pressed", "false"); return; }
    recognition = new SR();
    recognition.lang = "ko-KR";
    recognition.interimResults = true;
    recognition.continuous = false;
    btn.classList.add("rec");
    btn.setAttribute("aria-pressed", "true");
    $("voiceStatus").className = "cc-voice-status on";
    $("voiceStatus").textContent = "🎙️ 듣고 있습니다… 말씀을 마치면 자동으로 전송합니다.";
    var finalText = "";
    recognition.onresult = function (ev) {
      var interim = "";
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      if (interim) $("voiceText").value = (finalText + " " + interim).trim();
    };
    recognition.onerror = function (ev) {
      $("voiceStatus").className = "cc-voice-status err";
      $("voiceStatus").textContent = "마이크 인식 오류(" + (ev.error || "unknown") + ") — 텍스트로 입력해 주세요.";
      btn.classList.remove("rec"); btn.setAttribute("aria-pressed", "false"); recognition = null;
    };
    recognition.onend = function () {
      btn.classList.remove("rec"); btn.setAttribute("aria-pressed", "false");
      var said = (finalText || $("voiceText").value || "").trim();
      recognition = null;
      if (said) sendTurn(said);
      else { $("voiceStatus").textContent = "인식된 말이 없습니다 — 다시 마이크를 누르거나 문장을 입력해 주세요."; }
    };
    try { recognition.start(); } catch (e) { $("voiceStatus").textContent = "마이크를 시작할 수 없습니다: " + e.message; }
  }

  /* ───────── DNC ───────── */
  function loadDnc() {
    api("/v1/bpo/dnc?tenant=" + TENANT).then(function (j) {
      var ul = $("dncList");
      if (!j.dnc.length) { ul.innerHTML = '<li class="cc-empty">등록된 수신거부가 없습니다.</li>'; return; }
      ul.innerHTML = j.dnc.map(function (d) {
        return '<li><span class="mono">' + esc(d.phone_masked) + "</span>" +
          '<span class="why">' + esc(d.reason || "수신거부") + " · " + esc(fmtTime(d.created_at)) + " · hash " + esc(d.phone_hash8) + "</span>" +
          '<button type="button" data-dnc="' + esc(d.id) + '">해제</button></li>';
      }).join("");
      Array.prototype.forEach.call(ul.querySelectorAll("button[data-dnc]"), function (b) {
        b.addEventListener("click", function () {
          api("/v1/bpo/dnc/" + encodeURIComponent(b.getAttribute("data-dnc")), { method: "DELETE", body: { by: "console" } })
            .then(function () { $("dncMsg").className = "cc-mini ok"; $("dncMsg").textContent = "수신거부를 해제했습니다."; loadDnc(); loadCalls(); })
            .catch(function (e) { $("dncMsg").className = "cc-mini err"; $("dncMsg").textContent = "해제 실패: " + e.message; });
        });
      });
    }).catch(function () { $("dncList").innerHTML = '<li class="cc-empty">DNC 목록을 불러오지 못했습니다.</li>'; });
  }

  function guardLine(text, cls) {
    var li = document.createElement("li");
    li.className = cls || "";
    li.innerHTML = text;
    var ul = $("guardOut");
    if (ul.querySelector(".cc-empty")) ul.innerHTML = "";
    ul.insertBefore(li, ul.firstChild);
    while (ul.children.length > 6) ul.removeChild(ul.lastChild);
  }

  /* ───────── AI 응대 학습 (RSI 9단계): 미답변 결손 → 사람 보강 ───────── */
  // 원장·보강 API 는 관리자 전용(api.aidodo.kr /v1/admin/callcenter/learning)이다.
  //  ① aidodo 통합 로그인 관리자 세션(쿠키 · credentials include) ② 브라우저에 저장한 X-Admin-Key 순으로 인증한다.
  var LK_STORE = "aidodo.cc.adminKey";
  var learn = { gaps: [], scripts: [], summary: null, counts: null, denied: false, locked: false, error: null };

  function lkGet() { try { return localStorage.getItem(LK_STORE) || ""; } catch (e) { return ""; } }
  function lkSet(v) {
    try { if (v) localStorage.setItem(LK_STORE, v); else localStorage.removeItem(LK_STORE); } catch (e) {}
  }

  function adminApi(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", headers: {}, credentials: "include", cache: "no-store" };
    var key = lkGet();
    if (key) init.headers["X-Admin-Key"] = key;
    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    return fetch(API + path, init).then(function (r) {
      var ct = r.headers.get("content-type") || "";
      if (ct.indexOf("json") < 0) {
        return r.text().then(function (t) {
          var e = new Error("HTTP " + r.status + " " + String(t || "").slice(0, 100));
          e.status = r.status;
          throw e;
        });
      }
      return r.json().then(function (j) {
        if (!r.ok) {
          var e = new Error(j.detail || j.error || ("HTTP " + r.status));
          e.status = r.status;
          e.payload = j;
          throw e;
        }
        return j;
      });
    });
  }

  function learnState(state, text) {
    var el = $("lnPill");
    if (!el) return;
    el.setAttribute("data-state", state);
    el.innerHTML = "<b>학습 원장</b> " + esc(text);
  }
  function learnMsg(cls, text) {
    var el = $("lnMsg");
    if (!el) return;
    el.className = "cc-mini" + (cls ? " " + cls : "");
    el.textContent = text || "";
  }

  var GAP_REASON = {
    no_answer: "답 없음", low_confidence: "확신 낮음", no_match: "근거 없음",
    transfer: "사람 이관", gap: "응대 결손", policy: "승인선 초과", out_of_scope: "범위 밖"
  };

  function renderLearn() {
    if (!$("lnGapList")) return;
    var gaps = learn.gaps || [];
    var scripts = learn.scripts || [];
    var openGaps = (learn.summary && learn.summary.open_gaps) || 0;

    if ($("lnOpenGaps")) $("lnOpenGaps").textContent = (learn.denied || learn.locked) ? "–" : openGaps + "건";
    if ($("lnGapMeta")) {
      $("lnGapMeta").textContent = learn.locked
        ? "관리자 연결 필요"
        : (learn.denied ? "권한 필요" : (learn.error ? "조회 실패" : "유형 " + gaps.length + " · 관측 " + ((learn.counts && learn.counts.miss) || 0) + "건"));
    }
    if ($("lnScriptMeta")) {
      $("lnScriptMeta").textContent = (learn.locked || learn.denied)
        ? "권한 필요"
        : (learn.error ? "조회 실패" : "활성 " + scripts.length + "개");
    }

    var list = $("lnGapList");
    if (learn.locked) {
      list.innerHTML = '<li class="ln-denied"><b>관리자 연결이 필요합니다</b>' +
        "미답변 결손 원장·보강 등록은 관리자 API(api.aidodo.kr/v1/admin/callcenter/learning)만 열 수 있어, 키가 없을 때는 원장을 부르지 않습니다. <b>🔑 관리자 키</b>를 한 번 넣으면 이 브라우저에만 저장되어 다음부터 바로 열립니다." +
        '<span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-outline btn-sm" type="button" data-ln-key>🔑 관리자 키 입력</button>' +
        '<button class="btn btn-outline btn-sm" type="button" data-ln-sso>AIDODO 계정 로그인(관리자)으로 시도</button></span></li>';
      var kb = list.querySelector("[data-ln-key]");
      if (kb) kb.addEventListener("click", function () { openKeyForm(true); });
      var sb = list.querySelector("[data-ln-sso]");
      if (sb) sb.addEventListener("click", function () { loadLearning(true); });
    } else if (learn.denied) {
      list.innerHTML = '<li class="ln-denied"><b>관리자 키가 필요합니다</b>' +
        "미답변 결손 원장은 관리자 API(api.aidodo.kr/v1/admin/callcenter/learning)만 열 수 있습니다. 위 <b>🔑 관리자 키</b>로 연결하거나, AIDODO 계정 로그인(관리자)으로 로그인한 뒤 다시 열어 주세요.</li>";
    } else if (learn.error) {
      list.innerHTML = '<li class="cc-empty">원장을 불러오지 못했습니다: ' + esc(learn.error.message) + "</li>";
    } else if (!gaps.length) {
      list.innerHTML = '<li class="cc-empty">아직 미답변 결손이 없습니다 — <b>웹 음성</b>에서 AI가 답하지 못한 질문이 생기면 그 유형이 여기에 쌓입니다.</li>';
    } else {
      list.innerHTML = gaps.map(function (g) {
        var intent = g.intent || "일반 문의";
        var reasons = Object.keys(g.reasons || {}).map(function (k) {
          return (GAP_REASON[k] || k) + " " + (g.reasons[k] || 0);
        }).join(" · ");
        var tokens = (g.tokens || []).slice(0, 8).map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("");
        return '<li class="ln-gap">' +
          '<div class="ln-gap-top"><b>' + esc(intent) + "</b>" +
          '<span class="ln-gap-num">미해결 ' + esc(g.open == null ? 0 : g.open) + "건</span>" +
          '<span class="pr">우선순위 ' + esc(Number(g.priority || 0).toFixed(1)) + "</span></div>" +
          (tokens ? '<div class="ln-tok">' + tokens + "</div>" : "") +
          '<div class="ln-gap-foot"><span>관측 ' + esc(g.observed == null ? 0 : g.observed) + " · 닫힘 " + esc(g.closed == null ? 0 : g.closed) +
          " · " + esc(fmtTime(g.last_seen_at)) + (reasons ? " · " + esc(reasons) : "") + "</span>" +
          '<button type="button" data-gap="' + esc(intent) + '">이 결손 보강</button></div>' +
          "</li>";
      }).join("");
      Array.prototype.forEach.call(list.querySelectorAll("button[data-gap]"), function (b) {
        b.addEventListener("click", function () { fillFromGap(b.getAttribute("data-gap")); });
      });
    }

    var sl = $("lnScriptList");
    if (sl) {
      if (learn.locked) {
        sl.innerHTML = '<li class="cc-empty">관리자 키를 연결하면 지금 적용 중인 보강 스크립트가 보입니다.</li>';
      } else if (learn.denied) {
        sl.innerHTML = '<li class="cc-empty">관리자 키를 연결하면 지금 적용 중인 보강 스크립트가 보입니다.</li>';
      } else if (learn.error) {
        sl.innerHTML = '<li class="cc-empty">보강 스크립트를 불러오지 못했습니다.</li>';
      } else if (!scripts.length) {
        sl.innerHTML = '<li class="cc-empty">아직 보강 스크립트가 없습니다 — 위 폼에서 첫 답을 등록하면 다음 통화부터 적용됩니다.</li>';
      } else {
        sl.innerHTML = scripts.map(function (s) {
          return '<li class="ln-script">' +
            '<span class="k">' + esc(s.intent || "일반 문의") + "</span>" +
            '<span class="kw">' + esc((s.keywords || []).join(" · ") || "키워드 없음") + "</span>" +
            '<span class="use">적용 ' + esc(s.uses || 0) + " · 해결 " + esc(s.resolved || 0) + "</span>" +
            '<span class="ans">' + esc(s.answer || "") + (s.next_action ? " → " + esc(s.next_action) : "") + (s.by ? " · 등록 " + esc(s.by) : "") + "</span>" +
            "</li>";
        }).join("");
      }
    }

    var dl = $("lnIntents");
    if (dl) {
      dl.innerHTML = gaps.map(function (g) { return '<option value="' + esc(g.intent || "일반 문의") + '"></option>'; }).join("");
    }
  }

  function loadLearning(force) {
    if (!$("lnPill")) return;
    /* 키가 없으면 먼저 부르지 않는다 — 401 을 콘솔에 남기지 않고, 연결 방법을 화면에 낸다. */
    if (!lkGet() && force !== true) {
      learn.locked = true;
      learn.denied = false;
      learn.error = null;
      learnState("idle", "관리자 연결 필요");
      renderLearn();
      return;
    }
    learnState("idle", "확인 중…");
    adminApi("/v1/admin/callcenter/learning?limit=100").then(function (j) {
      learn.gaps = j.gaps || [];
      learn.scripts = j.scripts || [];
      learn.summary = j.summary || {};
      learn.counts = j.counts || {};
      learn.denied = false;
      learn.locked = false;
      learn.error = null;
      learnState("ok", "연결됨 · " + (j.mode === "supabase" ? "Supabase" : "저장소") + " · " + ((j.counts && j.counts.total) || 0) + "행");
      renderLearn();
      openKeyForm(false); // 연결되면 키 입력칸은 접는다
    }).catch(function (err) {
      learn.error = err;
      learn.locked = false;
      learn.denied = err.status === 401;
      if (err.status === 401) learnState("warn", "관리자 키 필요");
      else if (err.status === 503) learnState("warn", (err.payload && err.payload.error === "platform_auth_not_configured") ? "관리자 인증 미설정" : "학습 원장 미연결");
      else learnState("bad", "확인 실패");
      renderLearn();
    });
  }

  /* 질문 → 키워드 (서버 tokenize 의 화면용 축약: 2자 이상 · 숫자 제외 · 불용어 제외) */
  var KW_STOP = ["어떻게", "있나요", "있어요", "없나요", "되나요", "인가요", "주세요", "알려", "관련", "문의", "혹시", "그리고", "근데", "제가", "저는", "이거", "그거", "어디", "언제", "얼마", "무엇", "어떤", "인지", "건가요", "합니다", "입니다", "가능", "대해", "대해서", "경우", "때문", "하면", "하는", "했는데", "됩니다", "싶어요", "같아요"];
  function tokensFrom(text) {
    var out = [];
    String(text || "").toLowerCase().split(/\s+/).forEach(function (w) {
      var t = w.replace(/[^0-9a-z가-힣]/g, "");
      if (t.length < 2 || /^\d+$/.test(t)) return;
      if (KW_STOP.indexOf(t) >= 0) return;
      if (out.indexOf(t) >= 0) return;
      out.push(t);
    });
    return out.slice(0, 6);
  }

  function fillFromGap(intent) {
    var g = null;
    (learn.gaps || []).forEach(function (x) { if ((x.intent || "일반 문의") === intent && !g) g = x; });
    if (!g) return;
    if ($("lnIntent")) $("lnIntent").value = g.intent || "";
    if ($("lnKw")) $("lnKw").value = (g.tokens || []).slice(0, 6).join(", ");
    learnMsg("", "‘" + (g.intent || "일반 문의") + "’ 결손(미해결 " + (g.open || 0) + "건)의 유형·키워드를 채웠습니다 — 보강 답변을 적고 등록하세요.");
    if ($("lnA")) $("lnA").focus();
  }

  function previewLearn(question, opts) {
    opts = opts || {};
    var box = $("lnPreviewBox");
    var q = String(question || "").trim();
    if (!q) {
      q = ($("lnKw") && $("lnKw").value || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean).join(" ");
    }
    if (!q) { if (!opts.silent) learnMsg("err", "미리보기할 질문을 먼저 입력해 주세요(또는 키워드만으로 확인)."); return; }
    if (!opts.silent) learnMsg("", "학습 전/후 응답을 불러오는 중…");
    if (box) {
      box.hidden = false;
      box.innerHTML = '<p class="ln-pv-note">미리보기 불러오는 중… <code>' + esc(q.slice(0, 80)) + "</code></p>";
    }
    adminApi("/v1/admin/callcenter/learning/respond?text=" + encodeURIComponent(q)).then(function (j) {
      if (!box) return;
      var before = j.before || {}, after = j.after || {};
      box.hidden = false;
      box.innerHTML = '<p class="ln-pv-h">응답 미리보기 — 학습 전 / 학습 후</p>' +
        '<div class="ln-pv">' +
        '<div class="ln-pv-row"><b>학습 전 (규칙만)</b><p>' + esc(before.reply || "–") + "</p><span>의도 " + esc(before.intent || "–") + " · 신뢰도 " + esc(before.confidence == null ? "–" : before.confidence) + "</span></div>" +
        '<div class="ln-pv-row after"><b>학습 후 (보강 적용)</b><p>' + esc(after.reply || "–") + "</p><span>의도 " + esc(after.intent || "–") +
        (j.learning && j.learning.script ? " · 적용 스크립트 키워드 " + esc((j.learning.script.keywords || []).join(", ")) : " · 적용 스크립트 없음") + "</span></div>" +
        "</div>" +
        '<p class="ln-pv-note">' + (j.improved
          ? "✅ 등록된 보강 답이 이 질문에 적용됩니다 — 다음 통화부터 이 답이 나갑니다."
          : "ℹ️ 아직 적용되지 않습니다 — 키워드를 2개 이상(또는 6자 이상 고유어 1개)으로 등록해야 답이 바뀝니다.") + "</p>";
      if (!opts.silent) learnMsg("", "미리보기 완료 — 값은 실제 통화에 쓰이지 않습니다(쓰기 없음).");
    }).catch(function (err) {
      if (err.status === 401) { learn.denied = true; learn.error = err; renderLearn(); learnMsg("err", "관리자 키가 필요합니다."); openKeyForm(true); return; }
      if (box) box.innerHTML = '<p class="ln-pv-note">미리보기를 불러오지 못했습니다 — ' + esc(err.message) + "</p>";
      if (!opts.silent) learnMsg("err", "미리보기 실패: " + err.message);
    });
  }

  function registerAnswer(e) {
    e.preventDefault();
    var q = ($("lnQ") && $("lnQ").value || "").trim();
    var intent = ($("lnIntent") && $("lnIntent").value || "").trim();
    var answer = ($("lnA") && $("lnA").value || "").trim();
    var next = ($("lnNext") && $("lnNext").value || "").trim();
    var by = ($("lnBy") && $("lnBy").value || "").trim();
    var kw = ($("lnKw") && $("lnKw").value || "").split(",").map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 2; });
    if (!answer) { learnMsg("err", "보강 답변(고객에게 읽힐 문장)을 입력해 주세요."); if ($("lnA")) $("lnA").focus(); return; }
    if (!kw.length) kw = tokensFrom(q);
    if (!kw.length) { learnMsg("err", "키워드가 필요합니다 — [질문에서 키워드 뽑기]를 누르거나 직접 2개 이상 넣어 주세요."); return; }
    learnMsg("", "등록 중…");
    if ($("lnSubmit")) $("lnSubmit").disabled = true;
    adminApi("/v1/admin/callcenter/learning/observe", {
      method: "POST",
      body: {
        kind: "script",
        intent: intent || null,
        keywords: kw.slice(0, 8),
        answer: answer,
        next_action: next || null,
        by: by || null,
        source: "bpo:callcenter-console"
      }
    }).then(function (j) {
      if ($("lnSubmit")) $("lnSubmit").disabled = false;
      learnMsg("ok", "보강 답변을 등록했습니다 — 유형 ‘" + ((j.script && j.script.intent) || intent || "일반 문의") + "’ · 키워드 " + kw.join(", ") +
        ". 다음 통화부터 우선 적용되고 같은 유형의 열린 결손이 닫힙니다.");
      if ($("lnA")) $("lnA").value = "";
      if ($("lnNext")) $("lnNext").value = "";
      if (by) { try { localStorage.setItem("aidodo.cc.approver", by); } catch (e2) {} }
      loadLearning();
      if (q) previewLearn(q, { silent: true });
    }).catch(function (err) {
      if ($("lnSubmit")) $("lnSubmit").disabled = false;
      if (err.status === 401) { learn.denied = true; learn.error = err; renderLearn(); learnMsg("err", "관리자 키가 필요합니다."); openKeyForm(true); return; }
      var code = (err.payload && err.payload.error) || err.message;
      var why = {
        answer_required: "보강 답변이 비었습니다.",
        keywords_required: "키워드는 2자 이상이어야 합니다."
      }[code];
      if (code === "learning_not_configured") why = "학습 원장이 이 서버에 연결되지 않았습니다.";
      learnMsg("err", "등록 실패: " + (why || code));
    });
  }

  function openKeyForm(open) {
    var f = $("lnKeyForm");
    if (!f) return;
    var next = open === undefined ? f.hidden : !!open;
    f.hidden = !next;
    var btn = $("lnKeyBtn");
    if (btn) btn.setAttribute("aria-expanded", next ? "true" : "false");
    if (next && $("lnKey")) $("lnKey").focus();
  }

  /* ───────── 초기화 ───────── */
  function init() {
    loadHealth();
    loadAgents();
    loadCalls();
    loadVoices();
    loadDnc();

    $("refreshBtn").addEventListener("click", function () { loadCalls(); loadDnc(); loadHealth(); loadLearning(); });
    $("fDirection").addEventListener("change", loadCalls);
    $("fStatus").addEventListener("change", loadCalls);

    $("micBtn").addEventListener("click", startMic);
    $("sendBtn").addEventListener("click", function () { sendTurn($("voiceText").value); });
    $("voiceText").addEventListener("keydown", function (e) { if (e.key === "Enter") sendTurn($("voiceText").value); });
    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-say]"), function (b) {
      b.addEventListener("click", function () { sendTurn(b.getAttribute("data-say")); });
    });
    $("vPreview").addEventListener("click", function () {
      var sample = "안녕하세요. AIDODO AI 콜센터입니다. 확인이 필요한 내용은 담당 상담원이 이어서 안내해 드립니다.";
      speak(sample);
    });
    $("vEngine").addEventListener("change", function () {
      var st = $("voiceStatus");
      st.className = "cc-voice-status";
      st.textContent = $("vEngine").value === "natural"
        ? "AI 자연음성 — Gemini TTS(24kHz). 준비되면 자동 재생되고, 15초를 넘기면 브라우저 음성으로 먼저 읽은 뒤 ▶ 버튼을 남깁니다."
        : "실시간 재생 — 이 기기에서 가장 자연스러운 한국어 음성을 골라 즉시 읽습니다.";
    });

    $("dncForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var phone = $("dncPhone").value.trim();
      if (!phone) return;
      $("dncMsg").className = "cc-mini";
      $("dncMsg").textContent = "등록 중…";
      api("/v1/bpo/dnc", { method: "POST", body: { phone: phone, reason: $("dncReason").value.trim(), by: "console", tenant_slug: TENANT } })
        .then(function (j) {
          $("dncMsg").className = "cc-mini ok";
          $("dncMsg").textContent = (j.duplicate ? "이미 등록된 번호입니다 — " : "등록 완료 — ") + j.dnc.phone_masked + " (저장: " + j.storage + ")";
          $("dncPhone").value = ""; $("dncReason").value = "";
          loadDnc(); loadCalls();
        })
        .catch(function (err) { $("dncMsg").className = "cc-mini err"; $("dncMsg").textContent = "등록 실패: " + err.message; });
    });

    $("obForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var body = {
        tenant_slug: TENANT,
        by: "console",
        calls: [{
          phone: $("obPhone").value.trim(),
          customer_name: $("obName").value.trim() || "고객",
          subject: $("obSubject").value.trim() || "안내",
          consent: $("obConsent").checked
        }]
      };
      var h = $("obHour").value;
      if (h) body.simulate_hour = Number(h);
      api("/v1/bpo/calls/outbound", { method: "POST", body: body }).then(function (j) {
        var r = (j.results || [])[0] || {};
        if (!r.ok) { guardLine("<b>등록 실패</b>" + esc(r.error || "invalid"), "bad"); return; }
        var c = r.call;
        var cls = c.status === "queued" ? "ok" : (c.status === "awaiting_approval" ? "warn" : "bad");
        guardLine("<b>" + esc(c.phone_masked) + " → " + esc(STATUS_LABEL[c.status] || c.status) + "</b>" +
          esc(c.decision_basis || "") + "<br>배정: " + esc(c.agent ? c.agent.name + " · " + c.agent.career : "–") +
          (c.scheduled_at ? " · 예약 " + esc(fmtTime(c.scheduled_at)) + " KST" : ""), cls);
        loadCalls();
      }).catch(function (err) { guardLine("<b>등록 실패</b>" + esc(err.message), "bad"); });
    });

    if (window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = function () { /* 랭킹은 재생 시점에 계산 */ };
    }

    /* AI 응대 학습 — 결손 목록·보강 등록·미리보기 (관리자 인증 필요) */
    if ($("lnForm")) {
      if ($("lnBy")) $("lnBy").value = localStorage.getItem("aidodo.cc.approver") || "";
      $("lnForm").addEventListener("submit", registerAnswer);
      if ($("lnPreviewBtn")) $("lnPreviewBtn").addEventListener("click", function () { previewLearn($("lnQ").value); });
      if ($("lnKwAuto")) $("lnKwAuto").addEventListener("click", function () {
        var toks = tokensFrom($("lnQ").value);
        if (!toks.length) { learnMsg("err", "질문에서 키워드를 찾지 못했습니다 — 키워드를 직접 넣어 주세요."); return; }
        $("lnKw").value = toks.join(", ");
        learnMsg("", "질문에서 키워드 " + toks.length + "개를 뽑았습니다 — 조사가 붙은 단어는 다듬어 주세요(2개 이상 권장).");
      });
      if ($("lnRefresh")) $("lnRefresh").addEventListener("click", function () { loadLearning(true); });
      if ($("lnKeyBtn")) $("lnKeyBtn").addEventListener("click", function () { openKeyForm(); });
      if ($("lnKeyForm")) $("lnKeyForm").addEventListener("submit", function (e) {
        e.preventDefault();
        var v = ($("lnKey") && $("lnKey").value || "").trim();
        if (!v) { $("lnKeyMsg").className = "cc-mini err"; $("lnKeyMsg").textContent = "관리자 키를 입력해 주세요."; return; }
        lkSet(v);
        $("lnKeyMsg").className = "cc-mini ok";
        $("lnKeyMsg").textContent = "키를 이 브라우저에 저장했습니다 — 원장을 다시 읽습니다.";
        $("lnKey").value = "";
        loadLearning();
      });
      if ($("lnKeyForget")) $("lnKeyForget").addEventListener("click", function () {
        lkSet("");
        $("lnKeyMsg").className = "cc-mini";
        $("lnKeyMsg").textContent = "저장한 관리자 키를 지웠습니다.";
        loadLearning();
      });
      loadLearning();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
