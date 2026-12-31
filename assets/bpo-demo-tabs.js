/* BPO 시연 단독 화면 설정기 — in_call 의 1호(피부과)·4호(커머스 CS)·3호(AS 접수)는 한 번에 하나만 보여 준다.
 *
 *  1) in_call/index.html 처럼 [data-bpo-solo] 영역이 있으면 '단독 모드':
 *     - ?wf=dermatology | commerce | as_intake (짧게 derm / commerce / as 도 허용) 하나만 골라
 *       그 방 1개만 표시한다. 3개 전환 탭·"다른 시연:" 링크는 두지 않는다.
 *     - 제목·설명·안내 문구·기본 보이스(Voice 2/3)를 그 방 값으로 맞춘 뒤,
 *       bpo-live-voice.js 가 위젯을 붙이기 전에 [data-bpo-live] 의 data-* 를 고쳐 둔다(스크립트 순서: 이 파일 → bpo-live-voice.js).
 *     - 파라미터가 없으면 기본 1호(피부과) 단독으로 연다.
 *  2) [data-bpo-solo] 가 없으면 예전 동작 그대로 — bpo-live-voice.js 가 만든 '업무 시나리오' select([data-b="wf"])를
 *     ?wf= 로 고르고, .bpo-demo-tab 버튼이 있으면 그것으로 전환한다(out_call 공용).
 * 서버·키·발신 없음 — 위젯의 기존 WebSocket(AIDODO Voice 1·2·3) 연결만 그대로 쓴다.
 */
(function () {
  "use strict";

  /* 방별 단독 화면 문구 — 홈(bpo.aidodo.kr #rooms) 카드의 이름·설명과 같은 말로 맞춘다. */
  var SOLO = {
    dermatology: {
      wf: "dermatology",
      title: "BPO 1호 · 피부과·성형외과 24시간 상담",
      sub: "예약·위치·진료시간 안내, 밤에도 외국인 환자 예약 접수",
      voice: "voice_2",
      notice: "본 통화는 <b>AI 상담원이 안내합니다</b> · 진단·처방·수술 결과 보장 없음 · 응급 증상 시 <b>119</b> 또는 병원 직접 연락 안내 · 실제 예약 확정·전화 발신 없음(웹 시연 최대 2분)."
    },
    commerce: {
      wf: "commerce",
      title: "BPO 4호 · 커머스 24시간 상담",
      sub: "주문·배송·교환·반품 1차 안내 (환불은 사람 승인)",
      voice: "voice_3",
      notice: "본 통화는 <b>AI 상담원이 안내합니다</b> · 주문·배송·교환 일반 안내 · 환불·결제 변경·쿠폰 발급은 <b>담당자 확인 후 처리(사람 이관)</b> · 카드번호·비밀번호는 절대 요구하지 않습니다 · 실제 주문·결제·전화 발신 없음(웹 시연 최대 2분)."
    },
    as_intake: {
      wf: "as_intake",
      title: "BPO 3호 · 렌탈·가전 고장 접수",
      sub: "고장 신고 → 자가점검 → 방문 예약 접수 (기사 배정은 사람)",
      voice: "voice_3",
      notice: "본 통화는 <b>AI 상담원이 안내합니다</b> · 상담 내용은 처리·품질 확인을 위해 기록됩니다 · 증상 분류 → 간단 자가점검 → <b>AS 고장 접수·방문 예약 접수</b> · <b>가스·CO·연기·불꽃·화재·감전·누전·화상</b>은 즉시 중단 후 <b>119</b>, 단순 누수·동파·냉동은 <b>전원·급수 밸브 차단 + 사람 콜백</b>, 누수가 콘센트·분전반에 닿으면 <b>119</b>로 승격 · 기사 배정·방문 확정·수리비 판정은 담당자·기사 권한 · 실제 방문 확정·전화 발신 없음(웹 시연 최대 2분)."
    }
  };
  var DEFAULT_WF = "dermatology";

  function normWf(w) {
    w = String(w || "").trim().toLowerCase();
    if (w === "dermatology" || w === "derm" || w === "skin" || w === "bpo-01" || w === "bpo01" || w === "1") return "dermatology";
    if (w === "commerce" || w === "comm" || w === "bpo-04" || w === "bpo04" || w === "4") return "commerce";
    if (w === "as_intake" || w === "as-intake" || w === "as" || w === "bpo-03" || w === "bpo03" || w === "3") return "as_intake";
    return "";
  }

  function paramWf() {
    try {
      var p = new URLSearchParams(location.search);
      return normWf(p.get("wf") || p.get("workflow") || "");
    } catch (e) {
      return "";
    }
  }

  /* ── 1) 단독 모드 (in_call) ─────────────────────────────── */
  function applySolo() {
    var sec = document.querySelector("[data-bpo-solo]");
    if (!sec) return false;
    var host = sec.querySelector("[data-bpo-live]");
    if (!host) return false;

    var wf = paramWf() || DEFAULT_WF;
    var c = SOLO[wf] || SOLO[DEFAULT_WF];

    /* 위젯이 붙기 전에 단일 시나리오로 고정한다 — 시나리오 select 없이 언어·음성만 고른다. */
    host.setAttribute("data-workflow", c.wf);
    host.removeAttribute("data-workflows");
    host.setAttribute("data-title", c.title);
    host.setAttribute("data-sub", "언어와 AIDODO Voice를 고르고 시작을 누른 뒤 말을 걸면 AI가 받습니다");
    host.setAttribute("data-voice", c.voice);

    /* 제목·설명·안내 문구를 그 방 1개로 맞춘다 */
    var h2 = document.getElementById("soloTitle") || sec.querySelector("h2");
    if (h2) h2.textContent = c.title;
    var sub = document.getElementById("soloSub");
    if (sub) sub.textContent = c.sub;
    var note = document.getElementById("bpoDemoNote");
    if (note) note.innerHTML = c.notice;

    /* 브라우저 제목·메타도 그 방으로 */
    document.title = c.title + " · AIDODO BPO";
    var desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute("content", c.title + " 시연 — " + c.sub + ". 웹 시연 · 실제 전화망 미연결.");
    var og = document.querySelector('meta[property="og:title"]');
    if (og) og.setAttribute("content", c.title + " · AIDODO BPO");

    /* 혹시 남아 있는 다른 방 전환 UI 는 지운다 — 화면에는 이 방 하나만 */
    var tabs = sec.querySelector(".bpo-demo-tabs");
    if (tabs && tabs.parentNode) tabs.parentNode.removeChild(tabs);
    var old = sec.querySelectorAll("[data-other-demos]");
    for (var i = 0; i < old.length; i++) if (old[i].parentNode) old[i].parentNode.removeChild(old[i]);

    document.documentElement.setAttribute("data-bpo-wf", c.wf);
    return true;
  }

  if (applySolo()) return; /* 단독 모드 끝 — 위젯은 이어서 bpo-live-voice.js 가 붙인다. */

  /* ── 2) 예전 동작 (out_call 등 — 위젯 자체의 시나리오 select 를 ?wf= 로 고른다) ── */
  var NOTES = {
    dermatology:
      '본 통화는 <b>AI 상담원이 안내합니다</b> · 진단·처방·수술 결과 보장 없음 · 응급 증상 시 <b>119</b> 또는 병원 직접 연락 안내 · 실제 예약 확정·전화 발신 없음(웹 시연 최대 2분).',
    commerce:
      '본 통화는 <b>AI 상담원이 안내합니다</b> · 주문·배송·교환 일반 안내 · 환불·결제 변경·쿠폰 발급은 <b>담당자 확인 후 처리(사람 이관)</b> · 카드번호·비밀번호는 절대 요구하지 않습니다 · 실제 주문·결제·전화 발신 없음(웹 시연 최대 2분).',
    as_intake:
      '본 통화는 <b>AI 상담원이 안내합니다</b> · 상담 내용은 처리·품질 확인을 위해 기록됩니다 · 증상 분류 → 간단 자가점검 → <b>AS 고장 접수·방문 예약 접수</b> · <b>가스·CO·연기·불꽃·화재·감전·누전·화상</b>은 즉시 중단 후 <b>119</b>, 단순 누수·동파·냉동은 <b>전원·급수 밸브 차단 + 사람 콜백</b>, 누수가 콘센트·분전반에 닿으면 <b>119</b>로 승격 · 기사 배정·방문 확정·수리비 판정은 담당자·기사 권한 · 실제 방문 확정·전화 발신 없음(웹 시연 최대 2분).',
    inbound:
      '본 통화는 <b>AI 상담원이 안내합니다</b> · 케이알시스 지식팩 일반 인바운드 응대 · 실제 발신·과금 없음(웹 시연 최대 2분).'
  };

  function boot() {
    var tries = 0;
    (function wait() {
      var host = document.querySelector("[data-bpo-live]");
      var sel = host && host.querySelector('[data-b="wf"]');
      if (!sel) {
        if (tries++ < 80) setTimeout(wait, 50);
        return;
      }
      init(host, sel);
    })();
  }

  function init(host, sel) {
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".bpo-demo-tab[data-demo-wf]"));
    var noteEl = document.getElementById("bpoDemoNote");
    var want = "";
    try {
      var p = new URLSearchParams(location.search);
      want = String(p.get("wf") || p.get("workflow") || "").trim().toLowerCase();
    } catch (e) {
      want = "";
    }

    function hasOption(wf) {
      if (!wf || !sel.options) return false;
      for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === wf) return true;
      return false;
    }
    function syncTab(wf) {
      for (var i = 0; i < tabs.length; i++) {
        var on = tabs[i].getAttribute("data-demo-wf") === wf;
        tabs[i].classList.toggle("is-on", on);
        tabs[i].setAttribute("aria-selected", on ? "true" : "false");
      }
      if (noteEl && NOTES[wf]) noteEl.innerHTML = NOTES[wf];
    }
    function selectWf(wf) {
      if (!hasOption(wf)) return;
      if (sel.value !== wf) {
        sel.value = wf;
        try {
          sel.dispatchEvent(new Event("change"));
        } catch (e) {
          /* noop */
        }
      }
      syncTab(wf);
    }

    for (var i = 0; i < tabs.length; i++) {
      (function (btn) {
        btn.addEventListener("click", function () {
          selectWf(String(btn.getAttribute("data-demo-wf") || "").toLowerCase());
        });
      })(tabs[i]);
    }

    // 탭이 있으면 위젯 자체의 업무 시나리오 select 는 탭과 겹치므로 숨긴다(언어 선택은 유지).
    if (tabs.length) {
      var field = sel.closest ? sel.closest(".blv-f") : null;
      if (field) field.style.display = "none";
    }

    sel.addEventListener("change", function () { syncTab(sel.value); });
    if (want) selectWf(want);
    syncTab(sel.value);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
