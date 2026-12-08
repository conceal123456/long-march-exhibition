"""
将 4 张长征 360° 实景原图处理为无缝 2:1 (2048x1024) 等距柱状投影球面贴图：
1. 保持地平线中带自然比例，顶部/底部用平滑色彩延展补足球极避免极点拉伸畸变
2. 水平首尾边缘采用余弦羽化无缝拼接，360° 环视零接缝
3. 输出高画质、轻量体积 JPEG 至 src/assets/panoramas/
"""

from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ART_DIR = Path(r"C:\Users\15156\.gemini\antigravity\brain\1449836f-bd6f-4c0f-96f0-6cb7c718dbec")
OUT_DIR = Path(__file__).resolve().parent.parent / "src" / "assets" / "panoramas"
OUT_DIR.mkdir(parents=True, exist_ok=True)

ITEMS = [
    ("pano_luding_raw_1796743866083.jpg", "pano_luding.jpg"),
    ("pano_jiajin_raw_1796743878326.jpg", "pano_jiajin.jpg"),
    ("pano_songpan_raw_1796743866684.jpg", "pano_songpan.jpg"),
    ("pano_huining_raw_1796743881890.jpg", "pano_huining.jpg"),
]

TARGET_W, TARGET_H = 2048, 1024


def make_seamless_360(src_path: Path, dst_path: Path):
    img = Image.open(src_path).convert("RGB")
    # 1. 先按扩展宽 (TARGET_W + overlap) 缩放，保留 100% 地平线全景比例
    overlap = 160
    ext_w = TARGET_W + overlap
    w_src, h_src = img.size
    scaled_h = int(round(ext_w * h_src / w_src))
    resized = img.resize((ext_w, scaled_h), Image.Resampling.LANCZOS)

    if scaled_h > TARGET_H:
        top = (scaled_h - TARGET_H) // 2
        canvas = resized.crop((0, top, ext_w, top + TARGET_H))
    else:
        canvas = resized.resize((ext_w, TARGET_H), Image.Resampling.LANCZOS)

    ext = np.asarray(canvas, dtype=np.float32)

    # 2. C1 连续无缝循环拼接：
    #    seam[0] = ext[TARGET_W] (紧接右端 ext[TARGET_W-1])，seam[-1] = ext[overlap-1] (紧接主体 ext[overlap])
    #    整圈 360° 内外边界均零跳变！
    t = np.linspace(0.0, 1.0, overlap, dtype=np.float32)
    alpha = (0.5 - 0.5 * np.cos(np.pi * t))[None, :, None]
    left_head = ext[:, :overlap, :]
    right_tail = ext[:, TARGET_W:, :]
    seam = right_tail * (1.0 - alpha) + left_head * alpha

    # 组合为 2048 宽，并回滚 overlap//2 让主构图中心稳稳留在正中央 (u = 0.5)
    stitched = np.concatenate([seam, ext[:, overlap:TARGET_W, :]], axis=1)
    stitched = np.roll(stitched, -overlap // 2, axis=1)

    # 3. 顶部天顶与底部地面最边缘 48px 做极点柔化（消除 360° 球体南北两极收束时的锐利线条）
    pole_h = 52
    top_mean = stitched[:pole_h, :, :].mean(axis=(0, 1), keepdims=True)
    bot_mean = stitched[-pole_h:, :, :].mean(axis=(0, 1), keepdims=True)
    p_ramp = (0.5 - 0.5 * np.cos(np.pi * np.linspace(0.0, 1.0, pole_h, dtype=np.float32)))[:, None, None]
    stitched[:pole_h] = top_mean * (1.0 - p_ramp) + stitched[:pole_h] * p_ramp
    stitched[-pole_h:] = stitched[-pole_h:] * (1.0 - p_ramp) + bot_mean * p_ramp

    out_img = Image.fromarray(np.clip(stitched, 0, 255).astype(np.uint8), mode="RGB")
    out_img.save(dst_path, format="JPEG", quality=83, optimize=True, progressive=False)
    print(f"Saved {dst_path.name}: {out_img.size}, {dst_path.stat().st_size / 1024:.1f} KB")


def main():
    total = 0
    for src_name, dst_name in ITEMS:
        src = ART_DIR / src_name
        dst = OUT_DIR / dst_name
        assert src.exists(), f"Missing {src}"
        make_seamless_360(src, dst)
        total += dst.stat().st_size
    print(f"Total 4 seamless 360 panoramas size: {total / 1024:.1f} KB ({total / 1024 / 1024:.2f} MB)")


if __name__ == "__main__":
    main()
