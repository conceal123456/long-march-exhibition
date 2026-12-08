"""
将 4 张长征 360° 实景原图处理为超清无缝 2:1 (3840x1920, 4:4:4 无色度抽样) 等距柱状投影贴图：
1. OpenCV 边缘保持细节增强 (detailEnhance) + LAB 局部微对比度 (CLAHE) + 双半径 Unsharp Mask 锐化
2. C1 连续余弦羽化无缝首尾拼接，360° 环视零接缝
3. subsampling=0 (4:4:4) 高清输出，确保铁索、红旗、火光与雪脊在 1080p/2K/4K 大屏近看依然锐利
"""

from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ART_DIR = Path(r"C:\Users\15156\.gemini\antigravity\brain\1449836f-bd6f-4c0f-96f0-6cb7c718dbec")
OUT_DIR = Path(__file__).resolve().parent.parent / "src" / "assets" / "panoramas"
OUT_DIR.mkdir(parents=True, exist_ok=True)

ITEMS = [
    ("pano_luding_raw_1796743866083.jpg", "pano_luding.jpg"),
    ("pano_jiajin_raw_1796743878326.jpg", "pano_jiajin.jpg"),
    ("pano_songpan_raw_1796743866684.jpg", "pano_songpan.jpg"),
    ("pano_huining_raw_1796743881890.jpg", "pano_huining.jpg"),
]

TARGET_W, TARGET_H = 3840, 1920


def enhance_clarity_bgr(bgr: np.ndarray) -> np.ndarray:
    """无噪点边缘保持超分清晰化管线"""
    # 1. 轻度边缘保持细节强化（保留笔触与山脊锐度，不产生涂抹或塑料感）
    det = cv2.detailEnhance(bgr, sigma_s=7, sigma_r=0.14)
    mix = cv2.addWeighted(bgr, 0.74, det, 0.26, 0)

    # 2. LAB 亮度通道轻度局部微对比度 (CLAHE)
    lab = cv2.cvtColor(mix, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=1.55, tileGridSize=(12, 6))
    l_eq = clahe.apply(l_ch)
    l_out = cv2.addWeighted(l_ch, 0.68, l_eq, 0.32, 0)
    mix = cv2.cvtColor(cv2.merge([l_out, a_ch, b_ch]), cv2.COLOR_LAB2BGR)

    # 3. 双半径 Unsharp Mask（细半径 1.05px 提锐边缘 + 中半径 2.8px 提立体层次）
    b_fine = cv2.GaussianBlur(mix, (0, 0), 1.05)
    s1 = cv2.addWeighted(mix, 1.48, b_fine, -0.48, 0)
    b_mid = cv2.GaussianBlur(s1, (0, 0), 2.8)
    s2 = cv2.addWeighted(s1, 1.16, b_mid, -0.16, 0)
    return s2


def make_seamless_360(src_path: Path, dst_path: Path):
    # 读取原图并在高分辨率下做清晰化
    bgr_src = cv2.imdecode(np.fromfile(str(src_path), dtype=np.uint8), cv2.IMREAD_COLOR)
    assert bgr_src is not None, f"Failed to read {src_path}"

    overlap = 260
    ext_w = TARGET_W + overlap
    h_src, w_src = bgr_src.shape[:2]
    scaled_h = int(round(ext_w * h_src / w_src))

    # 两步 Lanczos 升采样至 4K，减少单步振铃
    mid_w = int((w_src + ext_w) * 0.5)
    mid_h = int((h_src + scaled_h) * 0.5)
    up = cv2.resize(bgr_src, (mid_w, mid_h), interpolation=cv2.INTER_LANCZOS4)
    up = cv2.resize(up, (ext_w, scaled_h), interpolation=cv2.INTER_LANCZOS4)

    if scaled_h > TARGET_H:
        top = (scaled_h - TARGET_H) // 2
        crop = up[top : top + TARGET_H, :, :]
    else:
        crop = cv2.resize(up, (ext_w, TARGET_H), interpolation=cv2.INTER_LANCZOS4)

    # 高清细节增强
    sharp_bgr = enhance_clarity_bgr(crop)
    rgb = cv2.cvtColor(sharp_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)

    # C1 连续无缝首尾拼接（内外边界均零跳变）
    t = np.linspace(0.0, 1.0, overlap, dtype=np.float32)
    alpha = (0.5 - 0.5 * np.cos(np.pi * t))[None, :, None]
    left_head = rgb[:, :overlap, :]
    right_tail = rgb[:, TARGET_W:, :]
    seam = right_tail * (1.0 - alpha) + left_head * alpha

    stitched = np.concatenate([seam, rgb[:, overlap:TARGET_W, :]], axis=1)
    stitched = np.roll(stitched, -overlap // 2, axis=1)

    # 极区最边缘 76px 柔化避免球体两极收束畸变
    pole_h = 76
    top_mean = stitched[:pole_h, :, :].mean(axis=(0, 1), keepdims=True)
    bot_mean = stitched[-pole_h:, :, :].mean(axis=(0, 1), keepdims=True)
    p_ramp = (0.5 - 0.5 * np.cos(np.pi * np.linspace(0.0, 1.0, pole_h, dtype=np.float32)))[:, None, None]
    stitched[:pole_h] = top_mean * (1.0 - p_ramp) + stitched[:pole_h] * p_ramp
    stitched[-pole_h:] = stitched[-pole_h:] * (1.0 - p_ramp) + bot_mean * p_ramp

    out_img = Image.fromarray(np.clip(stitched, 0, 255).astype(np.uint8), mode="RGB")
    # quality=84 + subsampling=0 (4:4:4) 保留红色火光、红旗与山脊锐度
    out_img.save(dst_path, format="JPEG", quality=84, subsampling=0, optimize=True)
    print(f"Saved HD 4K {dst_path.name}: {out_img.size}, {dst_path.stat().st_size / 1024:.1f} KB")


def main():
    total = 0
    for src_name, dst_name in ITEMS:
        src = ART_DIR / src_name
        dst = OUT_DIR / dst_name
        assert src.exists(), f"Missing {src}"
        make_seamless_360(src, dst)
        total += dst.stat().st_size
    print(f"Total 4 HD 4K seamless panoramas: {total / 1024:.1f} KB ({total / 1024 / 1024:.2f} MB)")


if __name__ == "__main__":
    main()
