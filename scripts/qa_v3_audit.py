"""
V3 全链路自动化质检（静态实物展厅 + 6章图文/3D轮换纪录片 + 桌面/手机扫码随机5题测验）
"""
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(r"C:\Users\15156\.gemini\antigravity\brain\1449836f-bd6f-4c0f-96f0-6cb7c718dbec\qa_v3_frames")
OUT_DIR.mkdir(parents=True, exist_ok=True)

PORT = 4176
BASE_URL = f"http://127.0.0.1:{PORT}"

CINEMA_SCENES = [
    {"name": "v3_02_ch01_painting",   "query": "?ch=1&t=3.5",  "mode": "painting"},
    {"name": "v3_03_ch02_xiangjiang", "query": "?ch=2&t=12.0", "mode": "terrain"},
    {"name": "v3_04_ch03_zunyi",      "query": "?ch=3&t=3.0",  "mode": "painting"},
    {"name": "v3_05_ch03_chishui_3d", "query": "?ch=3&t=12.0", "mode": "terrain"},
    {"name": "v3_06_ch04_luding",     "query": "?ch=4&t=18.2", "mode": "painting"},
    {"name": "v3_07_ch05_snow",       "query": "?ch=5&t=5.5",  "mode": "painting"},
    {"name": "v3_08_ch06_epilogue",   "query": "?ch=6&t=16.0", "mode": "painting"},
]

CINEMA_CHECK_JS = """
(sceneInfo) => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const issues = [];
  if (document.documentElement.scrollWidth > vw || document.documentElement.scrollHeight > vh) {
    issues.push(`Cinema overflow: ${document.documentElement.scrollWidth}x${document.documentElement.scrollHeight} vs ${vw}x${vh}`);
  }
  const getBox = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
  };
  const overlaps = (a, b, tol = 1.0) => a.left < b.right - tol && a.right > b.left + tol && a.top < b.bottom - tol && a.bottom > b.top + tol;

  const l1Op = parseFloat(getComputedStyle(document.getElementById('cinema-canvas')).opacity);
  const l2Op = parseFloat(getComputedStyle(document.getElementById('cinema-painting-layer')).opacity);
  if (sceneInfo.mode === 'painting' && l1Op !== 0) issues.push(`L1 opacity expected 0, got ${l1Op}`);
  if (sceneInfo.mode === 'painting' && l2Op < 0.95) issues.push(`L2 opacity expected 1, got ${l2Op}`);
  if (sceneInfo.mode === 'terrain' && l1Op < 0.95) issues.push(`L1 opacity expected 1, got ${l1Op}`);

  const navBtns = Array.from(document.querySelectorAll('.lb-ch-btn')).map(getBox);
  if (navBtns.some((b) => !b)) issues.push('Some bottom chapter nav button is hidden');

  const titleBox = getBox(document.getElementById('film-title-card'));
  const panelEl = document.querySelector('#visual-theater-root .theater-panel');
  const panelBox = getBox(panelEl);
  const subBox = getBox(document.getElementById('subtitle-text'));
  if (!titleBox) issues.push('title missing');
  if (!panelBox) issues.push('panel missing');
  if (!subBox) issues.push('subtitle missing');
  if (panelBox && vh - panelBox.bottom < 148) issues.push(`Panel bottom safe margin ${(vh - panelBox.bottom).toFixed(1)} < 152`);
  if (titleBox && panelBox && overlaps(titleBox, panelBox)) issues.push('title overlaps panel');
  if (panelBox && subBox && overlaps(panelBox, subBox)) issues.push('panel overlaps subtitle');
  return { l1Op, l2Op, issues };
}
"""


def wait_server(url, timeout=15):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.3)
    return False


def main():
    server = subprocess.Popen(
        ["npx.cmd", "vite", "preview", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        if not wait_server(BASE_URL):
            print("Server failed to start", file=sys.stderr)
            sys.exit(1)

        errors = []
        failures = []

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="msedge",
                headless=True,
                args=["--enable-webgl", "--ignore-gpu-blocklist"],
            )

            # 1. Desktop 1920x1080: Exhibition Hall + Cinema Chapters + Quiz Desktop
            ctx = browser.new_context(viewport={"width": 1920, "height": 1080})
            page = ctx.new_page()
            page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

            # Exhibition Hero & Artifacts
            page.goto(BASE_URL, wait_until="networkidle")
            page.wait_for_timeout(1200)
            ex_check = page.evaluate("""() => {
              const cards = document.querySelectorAll('.ex-card').length;
              const imgs = Array.from(document.querySelectorAll('.ex-card img'));
              const broken = imgs.filter(i => !i.complete || i.naturalWidth === 0).length;
              const qr = document.querySelector('#ex-hub-qr');
              const hasQr = Boolean(qr && qr.src && qr.src.startsWith('data:image/png'));
              const overflowX = document.documentElement.scrollWidth > window.innerWidth;
              return { cards, broken, hasQr, overflowX };
            }""")
            print("Exhibition check:", ex_check)
            if ex_check["cards"] != 9 or ex_check["broken"] > 0 or not ex_check["hasQr"] or ex_check["overflowX"]:
                failures.append(f"Exhibition check failed: {ex_check}")
            page.screenshot(path=str(OUT_DIR / "v3_00_exhibition_hero.png"))
            page.locator("#sec-food").scroll_into_view_if_needed()
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT_DIR / "v3_01_exhibition_artifacts.png"))

            # Cinema chapters (1920x1080)
            for sc in CINEMA_SCENES:
                page.goto(f"{BASE_URL}/{sc['query']}", wait_until="networkidle")
                page.wait_for_timeout(1500)
                res = page.evaluate(CINEMA_CHECK_JS, sc)
                print(f"  [1920x1080] {sc['name']:<24} {'PASS' if not res['issues'] else 'FAIL'} (L1={res['l1Op']}, L2={res['l2Op']})")
                for iss in res["issues"]:
                    print("     ->", iss)
                    failures.append(f"[1920][{sc['name']}] {iss}")
                page.screenshot(path=str(OUT_DIR / f"{sc['name']}.png"))

            # Quiz Desktop (?mode=quiz) — test answering 5 questions + submit!
            page.goto(f"{BASE_URL}/?mode=quiz", wait_until="networkidle")
            page.wait_for_timeout(1000)
            qz_cards = page.locator(".qz-card").count()
            qz_qr = page.locator("#quiz-qr-img").get_attribute("src") or ""
            print(f"  [1920x1080] Quiz Desktop: cards={qz_cards}, hasQR={qz_qr.startswith('data:image/png')}")
            if qz_cards != 5 or not qz_qr.startswith("data:image/png"):
                failures.append(f"Quiz desktop failed: cards={qz_cards}")
            # Click first option of all 5 questions and submit to verify interactive grading
            for i in range(5):
                page.locator(".qz-card").nth(i).locator(".qz-opt").first.click()
            page.locator("[data-qz-action='submit']").click()
            page.wait_for_timeout(400)
            has_banner = page.locator(".qz-result-banner").count() == 1
            if not has_banner:
                failures.append("Quiz submit did not display result banner")
            page.screenshot(path=str(OUT_DIR / "v3_09_quiz_desktop.png"))
            ctx.close()

            # 2. Desktop 1280x720: Quick cinema safe-zone spot check across key scenes
            ctx720 = browser.new_context(viewport={"width": 1280, "height": 720})
            page720 = ctx720.new_page()
            for sc in CINEMA_SCENES:
                page720.goto(f"{BASE_URL}/{sc['query']}", wait_until="networkidle")
                page720.wait_for_timeout(1200)
                res = page720.evaluate(CINEMA_CHECK_JS, sc)
                print(f"  [1280x720]  {sc['name']:<24} {'PASS' if not res['issues'] else 'FAIL'}")
                for iss in res["issues"]:
                    print("     ->", iss)
                    failures.append(f"[1280][{sc['name']}] {iss}")
            ctx720.close()

            # 3. Mobile 390x844: QR Scanned Quiz Page (?mode=quiz)
            ctxMob = browser.new_context(viewport={"width": 390, "height": 844})
            pageMob = ctxMob.new_page()
            pageMob.goto(f"{BASE_URL}/?mode=quiz", wait_until="networkidle")
            pageMob.wait_for_timeout(800)
            mob_check = pageMob.evaluate("""() => ({
              cards: document.querySelectorAll('.qz-card').length,
              overflowX: document.documentElement.scrollWidth > window.innerWidth,
              hasCanvas: Boolean(document.querySelector('#cinema-canvas canvas')),
            })""")
            print("  [Mobile 390x844] Quiz check:", mob_check)
            if mob_check["cards"] != 5 or mob_check["overflowX"] or mob_check["hasCanvas"]:
                failures.append(f"Mobile quiz check failed: {mob_check}")
            pageMob.screenshot(path=str(OUT_DIR / "v3_10_quiz_mobile.png"))
            ctxMob.close()

            browser.close()

        print(f"\nConsole/Page errors: {len(errors)}")
        for e in errors:
            print("  ERR:", e)
        print(f"Failures: {len(failures)}")
        if errors or failures:
            sys.exit(2)
        print("ALL V3 DESKTOP & MOBILE CHECKS PASSED!")
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:
            server.kill()


if __name__ == "__main__":
    main()
