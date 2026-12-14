import os
os.environ["LD_LIBRARY_PATH"] = "/workspace/.libs/ext/usr/lib/x86_64-linux-gnu"
#!/usr/bin/env python3
"""bpo.aidodo.kr/consult/ 로컬 QA — 협의 데스크 워크스페이스.

확인: 로드 · 프리셋(EDC) 적용 · 자료 체크 · 가견적/사업성 계산 · 조건 상태 ·
      EN 전환 · 1440/390 가로 넘침 · 콘솔 오류 · 접수 경로(허니팟으로 부작용 없이 200 확인).
"""
import json, os, sys, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright

ROOT = "/workspace/work/outsourcing-aidodo"
PORT = 8153
CHROME = "/workspace/tools/chrome-headless-shell-linux64/chrome-headless-shell"
OUT = "/workspace/work/outsourcing-aidodo/screenshots/consult"
os.makedirs(OUT, exist_ok=True)

Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a):
        pass

socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(("127.0.0.1", PORT), Q)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{PORT}"

report = {"console": [], "layout": {}, "flow": {}}

def attach(page, tag):
    page.on("console", lambda m: report["console"].append({"where": tag, "type": m.type, "text": m.text[:300]}) if m.type == "error" else None)
    page.on("pageerror", lambda e: report["console"].append({"where": tag, "type": "pageerror", "text": str(e)[:300]}))

def overflow(page):
    return page.evaluate("""() => {
      const d = document.documentElement;
      const w = d.clientWidth;
      let over = [];
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > w + 1.5 || r.left < -1.5)) {
          const cs = getComputedStyle(el);
          if (cs.position === 'fixed') return;
          over.push({tag: el.tagName, cls: (el.className||'').toString().slice(0,60), right: Math.round(r.right), left: Math.round(r.left)});
        }
      });
      return {scrollW: d.scrollWidth, clientW: w, docOverflow: d.scrollWidth - w, items: over.slice(0, 8)};
    }""")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])

    # ---------- 1440 ----------
    pg = b.new_page(viewport={"width": 1440, "height": 900})
    attach(pg, "1440")
    pg.goto(f"{BASE}/consult/", wait_until="load")
    pg.wait_for_timeout(900)
    report["layout"]["1440"] = overflow(pg)
    pg.screenshot(path=f"{OUT}/local-1440-01-hero.png")
    pg.locator("#agents").scroll_into_view_if_needed()
    pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/local-1440-02-agents.png")
    pg.locator("#preset").scroll_into_view_if_needed()
    pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/local-1440-03-presets.png")

    # 프리셋 EDC
    pg.click('[data-preset="edc"]')
    pg.wait_for_timeout(700)
    report["flow"]["after_preset"] = pg.evaluate("""() => ({
      svc: document.querySelector('#svcGrid input:checked') ? document.querySelector('#svcGrid input:checked').value : null,
      title: document.getElementById('f_title').value,
      volume: document.getElementById('f_volume').value,
      mat: document.getElementById('matDone').textContent + '/' + document.getElementById('matTotal').textContent,
      est: document.getElementById('estValue').textContent,
      score: document.getElementById('scoreNum').textContent,
      verdict: document.getElementById('scoreVerdict').textContent,
      rail: document.getElementById('railPct').textContent,
      terms: document.getElementById('st5').textContent
    })""")
    pg.locator("#s3").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/local-1440-04-materials.png")
    pg.locator("#s4").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/local-1440-05-viability.png")
    pg.locator("#s5").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/local-1440-06-terms.png")
    pg.locator("#s6").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/local-1440-07-submit.png")

    # 자료 상태 토글 → 점수/게이지 변화
    before = pg.evaluate("() => document.getElementById('scoreNum').textContent")
    pg.click('#matList button[data-mat="6"][data-v="got"]')
    pg.click('#matList button[data-mat="7"][data-v="got"]')
    pg.wait_for_timeout(400)
    after = pg.evaluate("() => document.getElementById('scoreNum').textContent")
    report["flow"]["toggle"] = {"before": before, "after": after,
        "mat": pg.evaluate("() => document.getElementById('matDone').textContent + '/' + document.getElementById('matTotal').textContent")}

    # 수주 조건 변경
    pg.select_option('[data-tf="pii"]', "raw")
    pg.wait_for_timeout(300)
    report["flow"]["pii_raw"] = {
        "chip": pg.evaluate("() => document.querySelector('.term[data-term=security] [data-chip]').textContent"),
        "score": pg.evaluate("() => document.getElementById('scoreNum').textContent"),
        "st5": pg.evaluate("() => document.getElementById('st5').textContent"),
    }
    pg.select_option('[data-tf="pii"]', "masked")

    # EN
    pg.select_option("[data-lang-select]", "en")
    pg.wait_for_timeout(700)
    report["flow"]["en"] = pg.evaluate("""() => ({
      h1: document.querySelector('.cf-h1').textContent.trim().slice(0,60),
      svc: document.querySelector('.svc-n') ? document.querySelector('.svc-n').textContent : '',
      est: document.getElementById('estValue').textContent,
      verdict: document.getElementById('scoreVerdict').textContent
    })""")
    pg.screenshot(path=f"{OUT}/local-1440-08-en.png")
    report["layout"]["1440_en"] = overflow(pg)
    pg.select_option("[data-lang-select]", "ko")
    pg.wait_for_timeout(500)

    # 접수 경로(허니팟 → dropped, 저장·메일 없음)
    pg.fill("#c_company", "QA 협의 데스크 (검증)")
    pg.fill("#c_name", "QA")
    pg.fill("#c_email", "qa@example.com")
    pg.check("#c_consent")
    pg.evaluate("() => { document.getElementById('c_url').value = 'https://spam.example'; }")
    resp = {"status": None, "body": None}
    def on_resp(r):
        if "/api/rfq" in r.url:
            resp["status"] = r.status
            try: resp["body"] = r.json()
            except Exception: resp["body"] = None
    pg.on("response", on_resp)
    pg.click("#submitBtn")
    pg.wait_for_timeout(4000)
    report["flow"]["submit"] = resp
    pg.screenshot(path=f"{OUT}/local-1440-09-submitted.png")
    pg.close()

    # ---------- 390 ----------
    m = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    attach(m, "390")
    m.goto(f"{BASE}/consult/", wait_until="load")
    m.wait_for_timeout(900)
    report["layout"]["390"] = overflow(m)
    m.screenshot(path=f"{OUT}/local-390-01-hero.png")
    m.locator("#preset").scroll_into_view_if_needed(); m.wait_for_timeout(300)
    m.screenshot(path=f"{OUT}/local-390-02-presets.png")
    m.click('[data-preset="sales"]'); m.wait_for_timeout(700)
    m.locator("#s3").scroll_into_view_if_needed(); m.wait_for_timeout(400)
    m.screenshot(path=f"{OUT}/local-390-03-materials.png")
    m.locator("#s4").scroll_into_view_if_needed(); m.wait_for_timeout(300)
    m.screenshot(path=f"{OUT}/local-390-04-viability.png")
    m.locator("#s5").scroll_into_view_if_needed(); m.wait_for_timeout(300)
    m.screenshot(path=f"{OUT}/local-390-05-terms.png")
    m.locator("#s6").scroll_into_view_if_needed(); m.wait_for_timeout(300)
    m.screenshot(path=f"{OUT}/local-390-06-submit.png")
    report["flow"]["390_preset_sales"] = m.evaluate("""() => ({
      mat: document.getElementById('matDone').textContent + '/' + document.getElementById('matTotal').textContent,
      est: document.getElementById('estValue').textContent,
      score: document.getElementById('scoreNum').textContent,
      verdict: document.getElementById('scoreVerdict').textContent,
      rail: document.getElementById('railPct').textContent
    })""")
    m.close()
    b.close()

srv.shutdown()
json.dump(report, open(os.path.join(OUT, "qa-report.json"), "w"), ensure_ascii=False, indent=2)
con = [c for c in report["console"]]
print("console_errors:", len(con))
for c in con[:6]: print(" -", c)
print("overflow:", {k: v["docOverflow"] for k, v in report["layout"].items()})
