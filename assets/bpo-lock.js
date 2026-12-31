/* 2026-12-31 · 모바일 화면 고정 — 가로 밀림(삼성 인터넷) 0 보장: scrollX가 생기면 즉시 0으로 되돌리고, 핀치 확대 제스처를 막는다(aidodo.kr과 동일). */
(function () {
  function lockX() {
    if (window.scrollX !== 0 || document.documentElement.scrollLeft !== 0 || document.body.scrollLeft !== 0) {
      try { window.scrollTo({ left: 0, top: window.scrollY, behavior: "instant" }); }
      catch (e) { window.scrollTo(0, window.scrollY); }
      document.documentElement.scrollLeft = 0;
      if (document.body) document.body.scrollLeft = 0;
    }
  }
  window.addEventListener("scroll", lockX, { passive: true });
  window.addEventListener("orientationchange", function () { setTimeout(lockX, 60); });
  window.addEventListener("resize", lockX);
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); }, { passive: false });
  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
    document.addEventListener("dblclick", function (e) { e.preventDefault(); }, { passive: false });
  }
})();
