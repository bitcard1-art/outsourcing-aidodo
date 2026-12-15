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

  /* ───────── 초기화 ───────── */
  function init() {
    loadHealth();
    loadAgents();
    loadCalls();
    loadVoices();
    loadDnc();

    $("refreshBtn").addEventListener("click", function () { loadCalls(); loadDnc(); loadHealth(); });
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
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
