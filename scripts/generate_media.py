"""
生成「铁血长征」交互式 3D 数字纪录片全部离线媒体资产：
1. 调用 edge-tts 生成 6 章纪录片旁白 MP3 并精确测算秒数
2. 基于构图透视先验 + 图像亮度/边缘梯度 + 多级高斯平滑，为 9 幅历史油画生成平滑深度图 (Depth Maps)
"""
import asyncio
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "src" / "assets" / "audio"
DEPTH_DIR = ROOT / "src" / "assets" / "depth"
PAINT_DIR = ROOT / "src" / "assets"
# 每幅油画的构图深度先验类型，确保 2.5D 视差立体纵深自然无撕裂
DEPTH_PROFILES = {
    "01_ruijin.jpg": "ground_recede",
    "02_xiangjiang.jpg": "ground_recede",
    "03_zunyi.jpg": "center_building",
    "04_chishui.jpg": "valley_canyon",
    "05_jinsha.jpg": "valley_canyon",
    "06_luding.jpg": "bridge_tunnel",
    "07_jiajin.jpg": "diagonal_ridge",
    "08_songpan.jpg": "ground_recede",
    "09_huining.jpg": "foreground_crowd",
}


async def generate_voiceovers():
    from rebuild_narration_timeline import main as rebuild, TIMINGS_OUT
    await rebuild()
    return json.loads(TIMINGS_OUT.read_text("utf8"))


def build_depth_map(img_path: Path, profile: str, out_path: Path):
    """生成平滑 512x288 感知深度图：白色(255)=前景近处，黑色(0)=远景天空。"""
    with Image.open(img_path) as im:
        im = im.convert("RGB").resize((512, 288), Image.Resampling.LANCZOS)
        arr = np.asarray(im, dtype=np.float32) / 255.0

    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    yn = yy / (H - 1)  # 0=top(far sky), 1=bottom(near foreground)
    xn = xx / (W - 1)  # 0=left, 1=right

    # 亮度与局部饱和度/暗部特征（前景人物/铁索/山脊往往对比度更强）
    luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    darkness = 1.0 - luma

    # 简单 Sobel 梯度凸显前景主体轮廓
    gx = np.abs(np.diff(luma, axis=1, prepend=luma[:, :1]))
    gy = np.abs(np.diff(luma, axis=0, prepend=luma[:1, :]))
    edge = np.clip((gx + gy) * 3.5, 0.0, 1.0)

    if profile == "bridge_tunnel":
        # 泸定桥：左右近处桥链与下方人物极近，中央远方桥头堡深远
        cx = np.abs(xn - 0.52) * 2.0
        cy = np.maximum(0.0, yn - 0.15)
        prior = 0.58 * np.power(cy, 0.85) + 0.36 * np.power(cx, 1.2) + 0.14 * edge
        # 压低中央远方火光桥堡区域深度，产生强烈走廊纵深
        far_gate = np.exp(-(((xn - 0.62) / 0.18) ** 2 + ((yn - 0.26) / 0.22) ** 2))
        prior -= 0.34 * far_gate
    elif profile == "diagonal_ridge":
        # 夹金山：右下方红军主力与红旗近景，左上方险峻雪山群峰远景
        prior = 0.62 * np.power(yn, 0.9) + 0.24 * xn + 0.12 * edge + 0.08 * darkness
    elif profile == "valley_canyon":
        # 赤水/金沙江：两侧峡谷峭壁极近，中央江面蜿蜒向远方延伸
        side_cliffs = np.power(np.abs(xn - 0.5) * 2.0, 1.35)
        prior = 0.52 * yn + 0.36 * side_cliffs + 0.12 * darkness
    elif profile == "foreground_crowd":
        # 会宁会师：下半幅欢呼战士近景弹出，中景城楼居中，上方天空云海深远
        crowd = np.clip((yn - 0.42) / 0.58, 0.0, 1.0)
        tower = np.exp(-(((xn - 0.42) / 0.22) ** 2 + ((yn - 0.38) / 0.22) ** 2)) * 0.22
        prior = 0.72 * np.power(crowd, 0.75) + tower + 0.10 * edge
    elif profile == "center_building":
        # 遵义会议旧址：前景卫兵与下部庭院近，中景二层小楼突出，夜空远
        prior = 0.66 * np.power(yn, 0.95) + 0.18 * (1.0 - np.abs(xn - 0.5)) * (yn > 0.22) + 0.12 * edge
    else:
        # 经典地平线透视（瑞金、湘江、松潘草地）
        prior = 0.78 * np.power(yn, 0.92) + 0.12 * darkness * yn + 0.10 * edge

    prior = np.clip(prior, 0.0, 1.0)
    # 归一化后多级强高斯模糊，杜绝 2.5D 视差边缘锯齿撕裂
    pmin, pmax = prior.min(), prior.max()
    if pmax > pmin:
        prior = (prior - pmin) / (pmax - pmin)

    depth_img = Image.fromarray((prior * 255).astype(np.uint8), mode="L")
    depth_img = depth_img.filter(ImageFilter.GaussianBlur(radius=11))
    depth_img = depth_img.filter(ImageFilter.GaussianBlur(radius=5))
    depth_img.save(out_path, format="PNG", optimize=True)
    return out_path.stat().st_size


def generate_all_depths():
    DEPTH_DIR.mkdir(parents=True, exist_ok=True)
    total = 0
    for fname, profile in DEPTH_PROFILES.items():
        src = PAINT_DIR / fname
        out = DEPTH_DIR / fname.replace(".jpg", "_depth.png")
        sz = build_depth_map(src, profile, out)
        total += sz
        print(f"  [DEPTH] {out.name} ({sz/1024:.1f} KB, profile={profile})")
    print(f"Generated 9 smooth depth maps ({total/1024:.1f} KB total)")


async def main():
    print("=== 1/2 Generating Documentary Voiceovers (Yunyang + Xiaoxiao) ===")
    timings = await generate_voiceovers()
    print("\n=== 2/2 Generating Perceptual Depth Maps ===")
    generate_all_depths()
    meta_out = ROOT / "scripts" / "media_timings.json"
    meta_out.write_text(json.dumps(timings, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSaved timing manifest -> {meta_out}")


if __name__ == "__main__":
    asyncio.run(main())
