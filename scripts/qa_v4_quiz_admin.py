"""
V4 端到端全量质检脚本：
1. 启动 scripts/classroom_quiz_server.py（真实 SQLite + HTTP 课堂服务）
2. 手机端 (390x844) 测试独立 quiz.html：验证零外链/零其它路由、零 WebGL、身份登记 -> 5 题随机作答 -> 提交上榜 -> 实时名次
3. 管理员端 (1440x900) 测试 admin.html：验证口令门禁(1934) -> 实时榜单/领奖台/KPI/错题诊断/二维码
4. 主展馆大屏 (1920x1080) 测试幕三内置「实时排行榜（管理员端）」与旧 ?mode=quiz 自动跳转隔离
"""

import tempfile
from http.server import ThreadingHTTPServer
from threading import Thread
import classroom_quiz_server as classroom
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "node_modules" / "classroom-qa"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def complete_round(page, choice):
    page.wait_for_selector(".exam")
    assert page.locator(".exam nav button").count() == 5
    assert page.locator(".answer").count() == 4
    for i in range(5):
        page.locator(".answer").nth(choice).click()
        if i == 0:
            page.locator(".answer").nth((choice + 1) % 4).click()
            page.locator(".answer").nth(choice).click()
        if i < 4:
            page.click(".exam .continue")
    page.click("[data-exam-action=submit]")
    page.wait_for_selector(".sq-result .sq-sync-row.ok")
    page.click('[data-step-question="4"]')
    assert page.locator(".insight").count() == 1


def main():
    # Never open the production database or an externally reachable socket.
    temporary = tempfile.TemporaryDirectory()
    classroom.DB_PATH = Path(temporary.name) / "test.db"
    classroom.init_db()
    srv = ThreadingHTTPServer(("127.0.0.1", 0), classroom.ClassroomQuizHandler)
    BASE = f"http://127.0.0.1:{srv.server_port}"
    Thread(target=srv.serve_forever, daemon=True).start()

    def isolated(context):
        context.add_init_script("window.__LM_LOCAL_API__=true")
        context.route("**/*", lambda route: route.continue_() if route.request.url.startswith(BASE + "/") else route.abort())
        return context

    errors = []
    try:

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="chrome",
                headless=True,
                args=["--enable-webgl", "--ignore-gpu-blocklist"],
            )

            # ---- 1. Mobile standalone quiz.html (390x844) ----
            mctx = isolated(browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True))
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
            mpage.screenshot(path=str(OUT_DIR / "v4_02_quiz_mobile_questions.png"))
            complete_round(mpage, 0)
            mpage.wait_for_selector(".sq-result")
            mpage.wait_for_timeout(800)
            sync_txt = mpage.locator("#sq-sync-row").inner_text()
            rank_txt = mpage.locator("#sq-live-rank").inner_text()
            print("Student 1 result:", sync_txt, "|", rank_txt)
            assert "实时上传" in sync_txt, f"Sync failed: {sync_txt}"
            assert "第 1 名" in rank_txt, f"Rank text unexpected: {rank_txt}"
            mpage.screenshot(path=str(OUT_DIR / "v4_03_quiz_mobile_result.png"))

            # Student 2 submits via second mobile context
            mctx2 = isolated(browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True))
            mpage2 = mctx2.new_page()
            mpage2.goto(f"{BASE}/quiz.html", wait_until="networkidle")
            mpage2.fill("#sq-name", "李思琪")
            mpage2.fill("#sq-group", "第二党小组")
            mpage2.click("button[type='submit']")
            complete_round(mpage2, 1)
            mpage2.wait_for_timeout(700)
            mctx2.close()

            # Legacy ?mode=quiz redirect check
            mpage.goto(f"{BASE}/?mode=quiz", wait_until="networkidle")
            print("Legacy ?mode=quiz redirected to:", mpage.url)
            assert mpage.url.endswith("/quiz.html"), f"Expected redirect to /quiz.html, got {mpage.url}"
            mctx.close()

            # ---- 2. Standalone Admin Dashboard (1440x900) ----
            actx = isolated(browser.new_context(viewport={"width": 1440, "height": 900}))
            apage = actx.new_page()
            apage.on("pageerror", lambda e: errors.append(f"admin pageerror: {e}"))
            apage.on("console", lambda m: errors.append(f"admin console {m.type}: {m.text}") if m.type == "error" else None)

            apage.goto(f"{BASE}/admin.html", wait_until="networkidle")
            assert apage.locator("#adm-pass-input").is_visible(), "Admin passcode gate did not render"
            apage.fill("#adm-pass-input", "1934")
            apage.click("#adm-gate-form button[type='submit']")
            apage.click("[data-adm-filter=all]")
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
            dctx = isolated(browser.new_context(viewport={"width": 1920, "height": 1080}))
            dpage = dctx.new_page()
            dpage.on("pageerror", lambda e: errors.append(f"desktop pageerror: {e}"))
            dpage.on("console", lambda m: errors.append(f"desktop console {m.type}: {m.text}") if m.type == "error" else None)

            dpage.goto(f"{BASE}/", wait_until="networkidle")
            dpage.wait_for_timeout(400)
            dpage.keyboard.press("End")
            dpage.click("[data-action=quiz]")
            dpage.click("[data-qz-filter=all]")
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
        srv.shutdown()
        srv.server_close()
        temporary.cleanup()


if __name__ == "__main__":
    main()
