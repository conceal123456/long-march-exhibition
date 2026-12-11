"""V11 生产单文件核验与预览截图。"""

from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DIST = (ROOT / "dist" / "index.html").as_uri()
OUT = ROOT / "preview"
OUT.mkdir(exist_ok=True)
errors: list[str] = []


def wait(page, ms=1200):
    page.wait_for_timeout(ms)


with sync_playwright() as p:
    browser = p.chromium.launch(
        channel="chrome",
        headless=True,
        args=["--enable-webgl", "--ignore-gpu-blocklist", "--use-angle=swiftshader"],
    )
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))
    page.on(
        "console",
        lambda msg: errors.append(f"console {msg.type}: {msg.text}") if msg.type == "error" else None,
    )
    page.on("requestfailed", lambda req: errors.append(f"request failed: {req.url}"))
    page.goto(DIST, wait_until="domcontentloaded")
    wait(page, 1200)

    print(
        "base:",
        page.evaluate(
            """() => ({
                pages: document.querySelectorAll('.ex-page').length,
                active: document.querySelector('.ex-page.is-active')?.id,
                bodyOverflow: getComputedStyle(document.body).overflowY,
                docOverflow: document.documentElement.scrollWidth - innerWidth,
                radius: getComputedStyle(document.querySelector('.ex-entry')).borderRadius,
                archiveLoaded: document.querySelector('.ex-archive-photo img')?.complete
            })"""
        ),
    )
    page.screenshot(path=str(OUT / "01-展馆首页.png"))

    page_checks = []
    for idx, name in enumerate(["首页", "四境实景", "文物食", "文物衣", "文物械", "影像测验"]):
        page.click(f'.ex-nav-link[data-page-to="{idx}"]')
        page.wait_for_function(
            "() => !document.querySelector('.exhibition-hall').classList.contains('is-turning')",
            timeout=6000,
        )
        checks = page.evaluate(
            """() => {
                const p = document.querySelector('.ex-page.is-active:not(.is-leaving)');
                const c = p.querySelector('.ex-page-content');
                return {
                    active: p.id,
                    contentOverflow: c.scrollHeight - c.clientHeight,
                    counter: document.querySelector('#ex-deck-count').textContent,
                    activeNav: document.querySelector('.ex-nav-link.active')?.textContent
                };
            }"""
        )
        page_checks.append(checks)
        if idx == 1:
            page.screenshot(path=str(OUT / "02-四境实景.png"))
        if idx == 2:
            page.screenshot(path=str(OUT / "03-文物展陈.png"))
    print("pages:", page_checks)

    # 滚轮翻页
    page.click('.ex-nav-link[data-page-to="0"]')
    wait(page, 1250)
    page.mouse.move(720, 450)
    page.mouse.wheel(0, 120)
    wait(page, 1250)
    print("wheel page:", page.evaluate("() => document.querySelector('.ex-page.is-active:not(.is-leaving)')?.id"))

    # 弹窗
    page.click('.ex-nav-link[data-page-to="2"]')
    wait(page, 1250)
    page.locator('.ex-artifact').first.click()
    wait(page, 300)
    print("modal open:", page.locator('#ex-modal.open').is_visible())
    page.keyboard.press("Escape")
    wait(page, 300)
    print("modal closed:", not page.locator('#ex-modal.open').is_visible())

    # 进入纪录片并返回
    page.evaluate("() => document.querySelectorAll('.ex-nav-link')[0].click()")
    wait(page, 1250)
    page.evaluate("() => document.querySelector('.ex-entry--primary').click()")
    wait(page, 1500)
    print("cinema entered:", page.evaluate("() => document.body.classList.contains('view-cinema')"))
    page.evaluate("() => document.querySelector('#btn-back-exhibition').click()")
    wait(page, 1000)
    print("deck returned:", page.evaluate("() => document.body.classList.contains('view-exhibition') && !!document.querySelector('.ex-page.is-active')"))
    context.close()

    # 1280x720：使用新页面，避免 headless 环境下多个 WebGL/Audio 上下文造成的计时冻结
    context = browser.new_context(viewport={"width": 1280, "height": 720})
    page = context.new_page()
    page.goto(DIST, wait_until="domcontentloaded")
    wait(page, 1000)
    for idx in range(6):
        page.evaluate(f"() => document.querySelectorAll('.ex-nav-link')[{idx}].click()")
        page.wait_for_function(
            "() => !document.querySelector('.exhibition-hall').classList.contains('is-turning')",
            timeout=6000,
        )
        print(
            "720p",
            page.evaluate(
                """() => {
                    const p = document.querySelector('.ex-page.is-active:not(.is-leaving)');
                    const c = p.querySelector('.ex-page-content');
                    return {active: p.id, contentOverflow: c.scrollHeight - c.clientHeight};
                }"""
            ),
        )
    context.close()

    # 手机首屏：同样使用干净上下文
    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = context.new_page()
    page.goto(DIST, wait_until="domcontentloaded")
    wait(page, 1000)
    print(
        "mobile:",
        page.evaluate(
            """() => ({
                overflow: document.documentElement.scrollWidth - innerWidth,
                active: document.querySelector('.ex-page.is-active')?.id,
                header: document.querySelector('.ex-nav').getBoundingClientRect().height,
                bar: document.querySelector('.ex-deck-bar').getBoundingClientRect().height
            })"""
        ),
    )
    page.screenshot(path=str(OUT / "06-手机端.png"), animations="disabled", timeout=60000)
    context.close()

    # 3D 沙盘
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(f"sandbox pageerror: {exc}"))
    page.goto(DIST + "?mode=sandbox", wait_until="domcontentloaded")
    wait(page, 1800)
    page.screenshot(path=str(OUT / "04-3D沙盘.png"))
    print(
        "sandbox:",
        page.evaluate("() => ({canvas: !!document.querySelector('#cinema-canvas canvas'), stations: document.querySelectorAll('.sb-st-btn').length, overflow: document.documentElement.scrollWidth - innerWidth})"),
    )
    context.close()

    # 纪录片字幕
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    page.on("pageerror", lambda exc: errors.append(f"film pageerror: {exc}"))
    page.goto(DIST + "?ch=3&t=11", wait_until="domcontentloaded")
    wait(page, 1700)
    page.screenshot(path=str(OUT / "05-纪录片字幕.png"))
    print("film subtitle:", page.evaluate("() => document.querySelector('#subtitle-text')?.textContent"))
    context.close()

    browser.close()

print("errors:", len(errors))
for error in errors:
    print(error)
if errors:
    raise SystemExit(1)
print("V11 DIST AUDIT PASSED")
