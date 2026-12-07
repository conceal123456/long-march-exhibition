"""
V4 端到端全量质检脚本：
1. 启动 scripts/classroom_quiz_server.py（真实 SQLite + HTTP 课堂服务）
2. 手机端 (390x844) 测试独立 quiz.html：验证零外链/零其它路由、零 WebGL、身份登记 -> 5 题随机作答 -> 提交上榜 -> 实时名次
3. 管理员端 (1440x900) 测试 admin.html：验证口令门禁(1934) -> 实时榜单/领奖台/KPI/错题诊断/二维码
4. 主展馆大屏 (1920x1080) 测试幕三内置「实时排行榜（管理员端）」与旧 ?mode=quiz 自动跳转隔离
"""

import os
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(r"C:\Users\15156\.gemini\antigravity\brain\1449836f-bd6f-4c0f-96f0-6cb7c718dbec\qa_v4_frames")
OUT_DIR.mkdir(parents=True, exist_ok=True)
BASE = "http://127.0.0.1:8088"
DB_FILE = ROOT / "classroom_quiz_records.db"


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
    if DB_FILE.exists():
        DB_FILE.unlink()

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
        assert wait_server(), "Classroom quiz server failed to start on 8088"

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="msedge",
                headless=True,
                args=["--enable-webgl", "--ignore-gpu-blocklist"],
            )

            # ---- 1. Mobile standalone quiz.html (390x844) ----
            mctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
            mpage = mctx.new_page()
            mpage.on("pageerror", lambda e: errors.append(f"mobile pageerror: {e}"))
            mpage.on("console", lambda m: errors.append(f"mobile console {m.type}: {m.text}") if m.type == "error" else None)

            mpage.goto(f"{BASE}/quiz.html", wait_until="networkidle")
            isolation = mpage.evaluate("""() => ({
                links: document.querySelectorAll('a').length,
                canvases: document.querySelectorAll('canvas').length,
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
                hasOtherRoutes: /实物展厅|3D\\s*纪录片|管理员/.test(document.body.innerText),
            })""")
            print("Mobile quiz isolation check:", isolation)
            assert isolation["links"] == 0, f"Found unexpected <a> links: {isolation}"
            assert isolation["canvases"] == 0, "WebGL canvas should not exist on quiz.html"
            assert not isolation["overflowX"], "Mobile horizontal overflow detected"
            assert not isolation["hasOtherRoutes"], "Other routes leaked into quiz.html!"
            mpage.screenshot(path=str(OUT_DIR / "v4_01_quiz_mobile_welcome.png"))

            # Student 1 submits
            mpage.fill("#sq-name", "张明远")
            mpage.fill("#sq-group", "第一党小组")
            mpage.click("button[type='submit']")
            mpage.wait_for_selector(".sq-card")
            card_cnt = mpage.locator(".sq-card").count()
            assert card_cnt == 5, f"Expected 5 random cards, got {card_cnt}"
            mpage.screenshot(path=str(OUT_DIR / "v4_02_quiz_mobile_questions.png"))

            for i in range(5):
                mpage.locator(".sq-card").nth(i).locator(".sq-opt").first.click()
            mpage.click("[data-sq-action='submit']")
            mpage.wait_for_selector(".sq-result")
            mpage.wait_for_timeout(800)
            sync_txt = mpage.locator("#sq-sync-row").inner_text()
            rank_txt = mpage.locator("#sq-live-rank").inner_text()
            print("Student 1 result:", sync_txt, "|", rank_txt)
            assert "实时上传" in sync_txt, f"Sync failed: {sync_txt}"
            assert "第 1 名" in rank_txt, f"Rank text unexpected: {rank_txt}"
            mpage.screenshot(path=str(OUT_DIR / "v4_03_quiz_mobile_result.png"))

            # Student 2 submits via second mobile context
            mctx2 = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
            mpage2 = mctx2.new_page()
            mpage2.goto(f"{BASE}/quiz.html", wait_until="networkidle")
            mpage2.fill("#sq-name", "李思琪")
            mpage2.fill("#sq-group", "第二党小组")
            mpage2.click("button[type='submit']")
            mpage2.wait_for_selector(".sq-card")
            for i in range(5):
                mpage2.locator(".sq-card").nth(i).locator(".sq-opt").nth(1).click()
            mpage2.click("[data-sq-action='submit']")
            mpage2.wait_for_selector(".sq-result")
            mpage2.wait_for_timeout(700)
            mctx2.close()

            # Legacy ?mode=quiz redirect check
            mpage.goto(f"{BASE}/?mode=quiz", wait_until="networkidle")
            print("Legacy ?mode=quiz redirected to:", mpage.url)
            assert mpage.url.endswith("/quiz.html"), f"Expected redirect to /quiz.html, got {mpage.url}"
            mctx.close()

            # ---- 2. Standalone Admin Dashboard (1440x900) ----
            actx = browser.new_context(viewport={"width": 1440, "height": 900})
            apage = actx.new_page()
            apage.on("pageerror", lambda e: errors.append(f"admin pageerror: {e}"))
            apage.on("console", lambda m: errors.append(f"admin console {m.type}: {m.text}") if m.type == "error" else None)

            apage.goto(f"{BASE}/admin.html", wait_until="networkidle")
            assert apage.locator("#adm-pass-input").is_visible(), "Admin passcode gate did not render"
            apage.fill("#adm-pass-input", "1934")
            apage.click("#adm-gate-form button[type='submit']")
            apage.wait_for_selector(".adm-table tbody tr")
            apage.wait_for_timeout(600)
            admin_check = apage.evaluate("""() => ({
                rows: document.querySelectorAll('.adm-table tbody tr').length,
                qrSrc: (document.querySelector('#adm-qr-img')?.src || '').startsWith('data:image/png'),
                qrUrl: document.querySelector('#adm-qr-url-box')?.textContent || '',
                qstats: document.querySelectorAll('.adm-qstat-item').length,
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
            })""")
            print("Admin console check:", admin_check)
            assert admin_check["rows"] == 2, f"Expected 2 ranked rows, got {admin_check}"
            assert admin_check["qrSrc"], "Admin QR did not generate"
            assert admin_check["qrUrl"].endswith("/quiz.html"), f"QR should point to quiz.html: {admin_check['qrUrl']}"
            assert admin_check["qstats"] >= 1, "Question diagnostics empty"
            assert not admin_check["overflowX"], "Admin horizontal overflow"
            apage.screenshot(path=str(OUT_DIR / "v4_04_admin_desktop.png"))

            # Verify in-page reset modal actually clears leaderboard to 0 rows!
            apage.click("[data-adm-action='reset']")
            apage.wait_for_selector("#adm-reset-modal.open")
            apage.click("#adm-confirm-reset-btn")
            apage.wait_for_timeout(700)
            after_reset_rows = apage.locator(".adm-table tbody tr").count()
            print("Admin rows after UI reset:", after_reset_rows)
            assert after_reset_rows == 0, f"Expected 0 rows after reset, got {after_reset_rows}"

            # Reload admin page to confirm persistence of reset!
            apage.reload(wait_until="networkidle")
            apage.wait_for_timeout(500)
            after_reload_rows = apage.locator(".adm-table tbody tr").count()
            print("Admin rows after reload:", after_reload_rows)
            assert after_reload_rows == 0, f"Reset did not persist after reload: {after_reload_rows}"

            # Add 1 fresh demo entry so Act 3 embedded leaderboard check verifies live data
            apage.click("[data-adm-action='demo']")
            apage.wait_for_selector(".adm-table tbody tr")
            actx.close()

            # ---- 3. Main Exhibition -> Act 3 Embedded Admin Leaderboard (1920x1080) ----
            dctx = browser.new_context(viewport={"width": 1920, "height": 1080})
            dpage = dctx.new_page()
            dpage.on("pageerror", lambda e: errors.append(f"desktop pageerror: {e}"))
            dpage.on("console", lambda m: errors.append(f"desktop console {m.type}: {m.text}") if m.type == "error" else None)

            dpage.goto(f"{BASE}/", wait_until="networkidle")
            dpage.wait_for_timeout(400)
            ex_qr_url = dpage.locator(".ex-qr-url").inner_text()
            print("Exhibition Hall QR URL:", ex_qr_url)
            assert ex_qr_url.endswith("/quiz.html"), f"Exhibition QR URL should end with /quiz.html: {ex_qr_url}"

            dpage.click(".ex-nav-actions [data-action='quiz']")
            dpage.wait_for_selector(".qz-lb-table tbody tr")
            dpage.wait_for_timeout(500)
            emb_check = dpage.evaluate("""() => ({
                rows: document.querySelectorAll('.qz-lb-table tbody tr').length,
                qrSrc: (document.querySelector('#quiz-qr-img')?.src || '').startsWith('data:image/png'),
                qrUrl: document.querySelector('#quiz-qr-url-box')?.textContent || '',
                overflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
            })""")
            print("Embedded Act 3 leaderboard check:", emb_check)
            assert emb_check["rows"] == 1, f"Expected 1 post-reset row in Act 3 leaderboard: {emb_check}"
            assert emb_check["qrSrc"], "Act 3 QR failed"
            assert emb_check["qrUrl"].endswith("/quiz.html"), f"Act 3 QR URL wrong: {emb_check['qrUrl']}"
            assert not emb_check["overflowX"], "Act 3 horizontal overflow"
            dpage.screenshot(path=str(OUT_DIR / "v4_05_main_embedded_leaderboard.png"))
            dctx.close()

            browser.close()

        print("Total console/page errors:", len(errors))
        if errors:
            for e in errors:
                print("  ERR:", e)
        assert len(errors) == 0, f"Console/Page errors occurred: {errors}"
        print("ALL V4 QA CHECKS PASSED!")
    finally:
        srv.terminate()
        try:
            srv.wait(timeout=4)
        except Exception:
            srv.kill()
        if DB_FILE.exists():
            DB_FILE.unlink()


if __name__ == "__main__":
    main()
