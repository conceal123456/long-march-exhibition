"""重新打包会议现场使用的两个离线压缩包。

运行：
    python scripts/package_meeting_zips.py

产物（项目根目录）：
    铁血长征-会议展示包.zip
    铁血长征-双声版会议包.zip
"""

from __future__ import annotations

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
MATERIALS = ROOT / "会议材料"

SINGLE_README = """铁血长征  ·  会议展示版

请先解压到电脑，再打开文件。建议在正式展示前，用会场电脑试放一次。

一、单机展示
双击「铁血长征.html」，用 Chrome 或 Edge 打开，按 F 全屏。全景与沙盘需要 WebGL 2。
播放影片也可以直接打开「铁血长征_宣传片_1080p.mp4」，约 2 分 35 秒。

二、全景演示
打开「四境全景」，进入松潘草地，点「环境声」，再点「转身」。
选择溪边草鞋的地标，点「对照馆藏」查看实物照片。按 Esc 返回。
「净览」可以隐藏界面。拖动环视，滚轮缩放，点「四境连播」自动游览。
全景画面采用 AI 艺术绘景，环境声为程序合成。

三、现场答题
按 End 打开「影像·测验」，点「打开测验与排名」，选择「现场答题」。
演示答题无需网络，不计入班级榜单。选完答案点下一题，点题号可以回改。

四、让同学扫码做新版题目
先确认电脑安装了 Python 3，能运行 python 命令。电脑和手机需接入同一可互访的 Wi-Fi 或热点。
双击「启动课堂极速扫码服务.bat」，保持窗口开启。使用自动弹出的网页，或打开窗口显示的「展馆主展示端」地址。
按 End 后点「打开测验与排名」。点击二维码可以放大，先用一部手机试扫。
直接打开单机 HTML 时，二维码默认指向原线上站点。如果曾改过链接，在局域网展馆的榜单页中点「恢复默认」。
学生建议用昵称。默认只展示满分同学，可在「全部答卷」中查看其他成绩。结束后在命令窗口按 Ctrl+C 停止服务。
"""

DUAL_README = """铁血长征　｜　双声版会议包

请先完整解压。建议用 Edge 或 Chrome 浏览器，按 F11 全屏。
先打开“会议材料”中的现场讲稿。方括号里是操作提示，不用读出。

一、直接展示
打开 dist 里的“铁血长征.html”。展馆、全景、沙盘和纪录片可以离线运行。
放映时将鼠标移到底部，点“旁白·男声”切换到女声。空格暂停，数字 1 至 6 跳到对应章节。
短片结束自动进入测验。离线请点“现场答题”，由同学们举手选答案，不参与排名。
从磁盘直接打开的展馆，默认二维码指向线上版本，题目可能不同。新版扫码请按下方步骤操作。

二、同学用手机参加新版测验
电脑需有 Python 3。让手机和电脑连接同一可互访的 Wi-Fi 或热点。
双击“启动课堂极速扫码服务.bat”，保持命令窗口开启。使用它自动打开的展馆，
在“影像·测验”点击二维码放大。请先用一部手机试交卷，确认大屏出现成绩。
每人填昵称，随机抽 5 题。会后在命令窗口按 Ctrl+C 停止服务。

三、备用方案
若教室的电脑没有图形加速，直接播放 dist 文件夹中的 MP4。
文件名含 1080p 的是云扬男声，含“女声”的是晓晓女声，两版均为合成旁白，时长约 2 分 35 秒。
题库 PDF 第 1 至 4 页是练习题，第 5 至 6 页是答案与解析，第 7 页为资料索引。
"""


def require(path: Path) -> Path:
    if not path.is_file():
        raise SystemExit(f"缺少文件：{path}")
    return path


def add_file(zf: ZipFile, src: Path, arcname: str | None = None) -> None:
    zf.write(require(src), arcname or src.name)


def build_single() -> Path:
    out = ROOT / "铁血长征-会议展示包.zip"
    with ZipFile(out, "w", ZIP_DEFLATED, compresslevel=6) as zf:
        zf.writestr("先看这里.txt", SINGLE_README)
        add_file(zf, ROOT / "启动课堂极速扫码服务.bat")
        add_file(zf, ROOT / "scripts" / "classroom_quiz_server.py", "scripts/classroom_quiz_server.py")
        for name in ("index.html", "quiz.html", "admin.html"):
            add_file(zf, DIST / name, f"dist/{name}")
        add_file(zf, DIST / "铁血长征.html")
        add_file(zf, DIST / "铁血长征_宣传片_1080p.mp4")
    return out


def build_dual() -> Path:
    out = ROOT / "铁血长征-双声版会议包.zip"
    with ZipFile(out, "w", ZIP_DEFLATED, compresslevel=6) as zf:
        zf.writestr("先看这里.txt", DUAL_README)
        for name in ("铁血长征.html", "index.html", "quiz.html", "admin.html",
                     "铁血长征_宣传片_1080p.mp4", "铁血长征_宣传片_女声.mp4"):
            add_file(zf, DIST / name, f"dist/{name}")
        add_file(zf, ROOT / "启动课堂极速扫码服务.bat")
        add_file(zf, ROOT / "scripts" / "classroom_quiz_server.py", "scripts/classroom_quiz_server.py")
        for name in ("铁血长征-现场讲稿.docx", "铁血长征-现场讲稿.pdf",
                     "铁血长征-20题与解析.docx", "铁血长征-20题与解析.pdf"):
            add_file(zf, MATERIALS / name, f"会议材料/{name}")
    return out


if __name__ == "__main__":
    for path in (build_single(), build_dual()):
        print(f"{path.name}  {path.stat().st_size / 1024 / 1024:.1f} MB")
