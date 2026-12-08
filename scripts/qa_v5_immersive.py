"""
V5 沉浸式 360° VR 全景 + 3D 沙盘交互推演台端到端视觉与交互质检
"""

import os
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(r"C:\Users\15156\.gemini\antigravity\brain\1449836f-bd6f-4c0f-96f0-6cb7c718dbec\qa_v5_frames")
OUT_DIR.mkdir(parents=True, exist_ok=True)
BASE = "http://127.0.0.1:8088"


def wait_server(timeout=10.0):
    import urllib.request
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(f"{BASE}/api/health", timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.25)
    return False


def main():
    env = dict(os.environ)
    env["NO_OPEN_BROWSER"] = "1"
    srv = subprocess.Popen(
        [sys.executable, str(ROOT / "scripts" / "classroom_quiz_server.py")],
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    errors = []
    try:
        assert wait_server(), "Local server failed to start"

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="msedge",
                headless=True,
                args=["--enable-webgl", "--ignore-gpu-blocklist"],
            )
            ctx = browser.new_context(viewport={"width": 1920, "height": 1080})
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
            page.on("console", lambda m: errors.append(f"console {m.type}: {m.text}") if m.type == "error" else None)

            # 1. Upgraded Hero + 360 VR 4-card strip
            page.goto(f"{BASE}/", wait_until="networkidle")
            page.wait_for_timeout(500)
            hero_info = page.evaluate("""() => ({
                vrCards: document.querySelectorAll('.ex-vr-card').length,
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
            })""")
            print("Hero check:", hero_info)
            assert hero_info["vrCards"] == 4
            assert not hero_info["overflowX"]
            page.screenshot(path=str(OUT_DIR / "v5_01_hero_upgraded.png"))

            # Scroll to 4-card VR strip & capture
            page.locator("#ex-vr-strip").scroll_into_view_if_needed()
            page.wait_for_timeout(300)
            page.screenshot(path=str(OUT_DIR / "v5_02_vr_gallery_strip.png"))

            # 2. Enter Luding Bridge 360° VR Panorama via deep link / click
            page.goto(f"{BASE}/?mode=vr&scene=0", wait_until="networkidle")
            page.wait_for_timeout(1200)
            vr_check = page.evaluate("""() => ({
                hasCanvas: !!document.querySelector('#vr-canvas-wrap canvas'),
                hotspots: document.querySelectorAll('.vr-hotspot').length,
                visibleHotspots: Array.from(document.querySelectorAll('.vr-hotspot')).filter(el => parseFloat(getComputedStyle(el).opacity) > 0.5).length,
            })""")
            print("VR Luding check:", vr_check)
            assert vr_check["hasCanvas"]
            assert vr_check["hotspots"] == 4
            assert vr_check["visibleHotspots"] >= 1
            page.screenshot(path=str(OUT_DIR / "v5_03_vr_luding.png"))

            # 3. Pause auto-orbit, then click first hotspot to verify smooth camera aim + detail card
            page.locator("#vr-btn-auto").click()
            page.wait_for_timeout(350)
            page.locator(".vr-hotspot").first.click()
            page.wait_for_timeout(1200)
            detail_open = page.locator("#vr-detail-card.open").is_visible()
            print("VR hotspot detail open:", detail_open)
            assert detail_open
            page.screenshot(path=str(OUT_DIR / "v5_04_vr_hotspot_detail.png"))

            # 4. Switch to Jiajin Snow Peak 360° VR
            page.locator("[data-vr-scene='1']").click()
            page.wait_for_timeout(1200)
            page.screenshot(path=str(OUT_DIR / "v5_05_vr_jiajin.png"))

            # 5. Enter 3D Interactive Parameter Workbench (?mode=sandbox)
            page.goto(f"{BASE}/?mode=sandbox", wait_until="networkidle")
            page.wait_for_timeout(1400)
            sb_check = page.evaluate("""() => ({
                hasCanvas: !!document.querySelector('#cinema-canvas canvas'),
                stations: document.querySelectorAll('.sb-st-btn').length,
                layers: document.querySelectorAll('input[data-sb-layer]').length,
                rightTitle: document.querySelector('#sb-rp-title')?.textContent || '',
                rightRed: document.querySelector('#sb-rp-red')?.textContent || '',
            })""")
            print("Sandbox workbench check:", sb_check)
            assert sb_check["hasCanvas"]
            assert sb_check["stations"] == 9
            assert sb_check["layers"] == 6
            assert sb_check["rightRed"] != "--"
            page.screenshot(path=str(OUT_DIR / "v5_06_sandbox_overview.png"))

            # 6. Click station 6 (飞夺泸定桥) + boost elevation scale to 1.5x
            page.locator("[data-sb-station='5']").click()
            page.evaluate("""() => {
                const s = document.getElementById('sb-elev-slider');
                s.value = '155';
                s.dispatchEvent(new Event('input', { bubbles: true }));
            }""")
            page.wait_for_timeout(1700)
            vr_jump_visible = page.locator("#sb-btn-vr-jump:not(.hidden)").is_visible()
            print("Sandbox Luding VR jump visible:", vr_jump_visible)
            assert vr_jump_visible
            page.screenshot(path=str(OUT_DIR / "v5_07_sandbox_luding_detail.png"))

            browser.close()

        print("Total console/page errors:", len(errors))
        for e in errors:
            print("  ERR:", e)
        assert len(errors) == 0, f"Errors occurred: {errors}"
        print("ALL V5 IMMERSIVE QA CHECKS PASSED!")
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=4)
        except Exception:
            srv.kill()


if __name__ == "__main__":
    main()
