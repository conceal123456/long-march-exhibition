"""
强制全状态自动化视觉 + DOM 几何质检闭环脚本：
- 双分辨率运行：1920x1080 与 1280x720
- 断言：
  1. 0 控制台 Error / PageError / WebGL 上下文警告
  2. 0 横竖向滚动条溢出
  3. 字幕、左上标题、右侧剧场卡片、底栏 6 个章节导航按钮、控制胶囊两两零重叠，且 100% 处于视口内
  4. L3 右侧剧场卡片严格遵守安全区 (top >= 84px, bottom 距底边 >= 152px)
  5. 油画剧场帧 (04_luding / 05_snow_grass / 07_epilogue) 时，3D Canvas 实际 opacity === 0
  6. 3D 沙盘帧所有可见番号军标 (unit-callout) 两两零重叠且不压盖标题/右侧卡片
- 输出全部 9 张 1920x1080 验收截图至指定目录供逐张视觉自审
"""
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = Path(r"C:\Users\15156\.gemini\antigravity\brain\1449836f-bd6f-4c0f-96f0-6cb7c718dbec\qa_v2_frames")
OUT_DIR.mkdir(parents=True, exist_ok=True)

PORT = 4175
BASE_URL = f"http://127.0.0.1:{PORT}"

SCENES = [
    {"name": "00_opening",        "query": "",                     "mode": "opening", "waitMs": 1400},
    {"name": "01_yudu",           "query": "?ch=1&t=8.5",          "mode": "terrain", "waitMs": 1600},
    {"name": "02_xiangjiang",     "query": "?ch=2&t=21.2",         "mode": "terrain", "waitMs": 1600},
    {"name": "03_chishui",        "query": "?ch=3&t=15.2",         "mode": "terrain", "waitMs": 1600},
    {"name": "04_luding",         "query": "?ch=4&t=18.2",         "mode": "painting","waitMs": 1400},
    {"name": "05_snow_grass",     "query": "?ch=5&t=5.5",          "mode": "painting","waitMs": 1400},
    {"name": "06_huining",        "query": "?ch=6&t=5.0",          "mode": "terrain", "waitMs": 1600},
    {"name": "07_epilogue",       "query": "?ch=6&t=16.0",         "mode": "painting","waitMs": 1400},
    {"name": "08_archive_drawer", "query": "?ch=2&t=21.2&drawer=1","mode": "drawer",  "waitMs": 1400},
]

CHECK_JS = """
(sceneInfo) => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const issues = [];

  // 1. 零滚动条溢出检查
  if (document.documentElement.scrollWidth > vw || document.documentElement.scrollHeight > vh) {
    issues.push(`Overflow detected: scroll=${document.documentElement.scrollWidth}x${document.documentElement.scrollHeight}, viewport=${vw}x${vh}`);
  }

  const getBox = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };

  const overlaps = (a, b, tol = 1.0) => {
    return (
      a.left < b.right - tol &&
      a.right > b.left + tol &&
      a.top < b.bottom - tol &&
      a.bottom > b.top + tol
    );
  };

  const inViewport = (box, label) => {
    if (box.left < -1 || box.top < -1 || box.right > vw + 1 || box.bottom > vh + 1) {
      issues.push(`Out of viewport [${label}]: ${JSON.stringify(box)} vs ${vw}x${vh}`);
    }
  };

  // 2. 油画剧场 L1 3D Canvas 必须严格 opacity === 0
  const l1 = document.getElementById('cinema-canvas');
  const l2 = document.getElementById('cinema-painting-layer');
  const l1Op = parseFloat(getComputedStyle(l1).opacity);
  const l2Op = parseFloat(getComputedStyle(l2).opacity);
  if (sceneInfo.mode === 'painting') {
    if (l1Op !== 0) issues.push(`L1 cinema-canvas opacity expected 0 in painting mode, got ${l1Op}`);
    if (l2Op < 0.95) issues.push(`L2 painting-layer opacity expected 1 in painting mode, got ${l2Op}`);
  } else if (sceneInfo.mode === 'terrain' || sceneInfo.mode === 'opening') {
    if (l1Op < 0.95) issues.push(`L1 cinema-canvas opacity expected 1 in ${sceneInfo.mode}, got ${l1Op}`);
    if (l2Op > 0.05) issues.push(`L2 painting-layer opacity expected 0 in ${sceneInfo.mode}, got ${l2Op}`);
  }

  // 3. 底栏 6 章导航按钮 + 控制胶囊全可见、在视口内且互不重叠
  const navBtns = Array.from(document.querySelectorAll('.lb-ch-btn'));
  if (navBtns.length !== 6) {
    issues.push(`Expected 6 chapter nav buttons, found ${navBtns.length}`);
  }
  const navBoxes = [];
  navBtns.forEach((btn, idx) => {
    const b = getBox(btn);
    if (!b) {
      issues.push(`Chapter nav button #${idx + 1} is hidden!`);
    } else {
      inViewport(b, `navBtn#${idx + 1}`);
      navBoxes.push({ label: `navBtn#${idx + 1}`, box: b });
    }
  });
  const capsuleBox = getBox(document.querySelector('.control-capsule'));
  if (!capsuleBox) issues.push('Control capsule is hidden!');
  else {
    inViewport(capsuleBox, 'controlCapsule');
    navBoxes.push({ label: 'controlCapsule', box: capsuleBox });
  }
  for (let i = 0; i < navBoxes.length; i++) {
    for (let j = i + 1; j < navBoxes.length; j++) {
      if (overlaps(navBoxes[i].box, navBoxes[j].box, 0.5)) {
        issues.push(`Bottom nav overlap: ${navBoxes[i].label} vs ${navBoxes[j].label}`);
      }
    }
  }

  // 4. 章节画面核心元素安全区与零重叠断言
  if (sceneInfo.mode === 'terrain' || sceneInfo.mode === 'painting') {
    const titleBox = getBox(document.getElementById('film-title-card'));
    const panelEl = document.querySelector('#visual-theater-root .theater-panel');
    const panelBox = getBox(panelEl);
    const subBox = getBox(document.getElementById('subtitle-text'));
    const footerBox = getBox(document.querySelector('.letterbox-bottom'));

    if (!titleBox) issues.push('film-title-card not visible');
    if (!panelBox) issues.push('right theater-panel not visible');
    if (!subBox) issues.push('subtitle-text not visible');

    const coreBoxes = [];
    if (titleBox) {
      inViewport(titleBox, 'titleCard');
      if (titleBox.top < 83) issues.push(`Title top ${titleBox.top.toFixed(1)} < 84px safe zone`);
      coreBoxes.push({ label: 'titleCard', box: titleBox });
    }
    if (panelBox) {
      inViewport(panelBox, 'theaterPanel');
      if (panelBox.top < 83) issues.push(`Panel top ${panelBox.top.toFixed(1)} < 84px safe zone`);
      if (vh - panelBox.bottom < 150) {
        issues.push(`Panel bottom margin ${(vh - panelBox.bottom).toFixed(1)}px < 152px safe zone (bottom=${panelBox.bottom.toFixed(1)})`);
      }
      if (panelEl.scrollHeight > panelEl.clientHeight + 2) {
        issues.push(`Panel internal vertical clipping: scrollH=${panelEl.scrollHeight} > clientH=${panelEl.clientHeight}`);
      }
      coreBoxes.push({ label: 'theaterPanel', box: panelBox });
    }
    if (subBox) {
      inViewport(subBox, 'subtitle');
      coreBoxes.push({ label: 'subtitle', box: subBox });
    }
    if (footerBox) {
      coreBoxes.push({ label: 'footerBar', box: footerBox });
    }

    for (let i = 0; i < coreBoxes.length; i++) {
      for (let j = i + 1; j < coreBoxes.length; j++) {
        if (overlaps(coreBoxes[i].box, coreBoxes[j].box, 1.0)) {
          issues.push(`Core overlap: ${coreBoxes[i].label} ${JSON.stringify(coreBoxes[i].box)} vs ${coreBoxes[j].label} ${JSON.stringify(coreBoxes[j].box)}`);
        }
      }
    }

    // 5. 3D 空间番号标注防碰撞检查
    if (sceneInfo.mode === 'terrain') {
      const callouts = Array.from(document.querySelectorAll('.unit-callout'))
        .map((el, i) => ({ label: el.querySelector('.uc-name')?.textContent || `c${i}`, box: getBox(el) }))
        .filter((x) => x.box !== null);

      for (let i = 0; i < callouts.length; i++) {
        const c = callouts[i];
        inViewport(c.box, `callout:${c.label}`);
        if (titleBox && overlaps(c.box, titleBox, 1.0)) {
          issues.push(`Callout [${c.label}] overlaps titleCard`);
        }
        if (panelBox && overlaps(c.box, panelBox, 1.0)) {
          issues.push(`Callout [${c.label}] overlaps theaterPanel`);
        }
        if (subBox && overlaps(c.box, subBox, 1.0)) {
          issues.push(`Callout [${c.label}] overlaps subtitle`);
        }
        for (let j = i + 1; j < callouts.length; j++) {
          if (overlaps(c.box, callouts[j].box, 1.0)) {
            issues.push(`Callout overlap: [${c.label}] vs [${callouts[j].label}]`);
          }
        }
      }
    }
  }

  // 6. 档案抽屉检查（不遮挡或挤压底栏）
  if (sceneInfo.mode === 'drawer') {
    const drawerBox = getBox(document.getElementById('archive-drawer'));
    const footerBox = getBox(document.querySelector('.letterbox-bottom'));
    if (!drawerBox) issues.push('Archive drawer not visible!');
    else {
      inViewport(drawerBox, 'archiveDrawer');
      if (footerBox && overlaps(drawerBox, footerBox, 0.5)) {
        issues.push('Archive drawer overlaps bottom letterbox bar!');
      }
    }
  }

  return {
    vw,
    vh,
    l1Op,
    l2Op,
    issues,
  };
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
            time.sleep(0.35)
    return False


def main():
    # 启动本地 vite preview 托管刚打包好的 dist/index.html
    server = subprocess.Popen(
        ["npx.cmd", "vite", "preview", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        cwd=str(ROOT),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    try:
        if not wait_server(BASE_URL):
            print("ERROR: preview server failed to start", file=sys.stderr)
            sys.exit(1)

        all_failures = []
        console_errors = []

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="msedge",
                headless=True,
                args=["--enable-webgl", "--ignore-gpu-blocklist"],
            )

            for vp_name, width, height, take_shots in [
                ("1920x1080", 1920, 1080, True),
                ("1280x720", 1280, 720, False),
            ]:
                print(f"\n=== Auditing viewport {vp_name} ===")
                ctx = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1)
                page = ctx.new_page()

                def on_console(msg):
                    txt = msg.text
                    if msg.type == "error" or ("webgl" in txt.lower() and msg.type == "warning"):
                        console_errors.append(f"[{vp_name}] console.{msg.type}: {txt}")

                def on_pageerr(err):
                    console_errors.append(f"[{vp_name}] pageerror: {err}")

                page.on("console", on_console)
                page.on("pageerror", on_pageerr)

                for sc in SCENES:
                    url = f"{BASE_URL}/{sc['query']}"
                    page.goto(url, wait_until="networkidle")
                    page.wait_for_timeout(sc["waitMs"])

                    res = page.evaluate(CHECK_JS, sc)
                    status = "PASS" if len(res["issues"]) == 0 else "FAIL"
                    print(f"  [{vp_name}] {sc['name']:<18} {status}  (L1={res['l1Op']}, L2={res['l2Op']})")
                    for iss in res["issues"]:
                        print(f"      -> {iss}")
                        all_failures.append(f"[{vp_name}][{sc['name']}] {iss}")

                    if take_shots:
                        shot_path = OUT_DIR / f"{sc['name']}.png"
                        page.screenshot(path=str(shot_path))

                ctx.close()

            browser.close()

        print(f"\nTotal console/page/WebGL errors: {len(console_errors)}")
        for e in console_errors:
            print(f"  ERR: {e}")
        print(f"Total geometric/safe-zone failures: {len(all_failures)}")

        if console_errors or all_failures:
            sys.exit(2)
        print("ALL DUAL-RESOLUTION DOM ASSERTIONS PASSED!")
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:
            server.kill()


if __name__ == "__main__":
    main()
