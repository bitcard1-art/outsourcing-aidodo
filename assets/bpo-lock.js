/* 2026-12-31 · 모바일 화면 고정 — 가로 밀림(삼성 인터넷) 0 보장: scrollX가 생기면 즉시 0으로 되돌리고, 핀치 확대·두 손가락 제스처를 막는다(aidodo.kr과 동일). */
(function () {
  function lockX() {
    try {
      if (window.scrollX !== 0 || document.documentElement.scrollLeft !== 0 || (document.body && document.body.scrollLeft !== 0)) {
        try { window.scrollTo({ left: 0, top: window.scrollY, behavior: "instant" }); }
        catch (e) { window.scrollTo(0, window.scrollY); }
        document.documentElement.scrollLeft = 0;
        if (document.body) document.body.scrollLeft = 0;
      }
    } catch (e) { /* noop */ }
  }
  window.addEventListener("scroll", lockX, { passive: true });
  window.addEventListener("orientationchange", function () { setTimeout(lockX, 60); });
  window.addEventListener("resize", lockX);
  window.addEventListener("pageshow", lockX);
  window.addEventListener("load", lockX);
  if (window.visualViewport) {
    try {
      window.visualViewport.addEventListener("scroll", lockX);
      window.visualViewport.addEventListener("resize", lockX);
    } catch (e) { /* noop */ }
  }
  document.addEventListener("gesturestart", function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener("gesturechange", function (e) { e.preventDefault(); }, { passive: false });
  /* 핀치 확대(두 손가락) 차단 — 페이지가 확대·좌우로 밀려 보이는 것을 막는다 */
  document.addEventListener("touchstart", function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener("touchmove", function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
    document.addEventListener("dblclick", function (e) { e.preventDefault(); }, { passive: false });
  }
  /* 스크롤 이벤트가 오지 않는 웹뷰·제스처 대비 — 가끔 한 번 더 0으로 고정 */
  setInterval(lockX, 1500);
})();
