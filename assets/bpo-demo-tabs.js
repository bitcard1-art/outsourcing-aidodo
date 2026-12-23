/* BPO 1순위 시연 전환기 — 1호(피부과)·4호(커머스 CS)·3호(AS 접수) 탭 + ?wf= 딥링크.
 *
 * bpo-live-voice.js 가 만든 위젯의 '업무 시나리오' select([data-b="wf"])를 대신 조작한다.
 *  - 페이지에 .bpo-demo-tab[data-demo-wf] 버튼이 있으면 클릭으로 시나리오를 바로 전환(탭).
 *  - ?wf=<id> 로 들어오면 그 시나리오로 시작한다(in_call · out_call 공용).
 *  - 탭이 있으면 위젯 자체의 업무 시나리오 select 는 숨기고 언어 select 는 그대로 둔다.
 * 서버·키·발신 없음 — 위젯의 기존 WebSocket(AIDODO Voice 1·2·3) 연결만 그대로 쓴다.
 */
(function () {
  "use strict";

  /* 시나리오별 하단 안내 문구 (탭 전환 시 함께 바뀐다) */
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
