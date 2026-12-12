"""
电影级离线视听资产生成器：
1. 生成云扬与晓晓两版逐章配音，按各自的字级时间戳导出字幕。
2. 基于 9 幅历史油画 + 深度图，使用 OpenCV 深度映射 2.5D 光学推拉 + 电影光影/风雪/火光/晨光渲染 + imageio-ffmpeg (H.264)
   合成 6 段 2.39:1 宽银幕真视频 MP4 (供 Three.js THREE.VideoTexture 曲面银幕播放)
"""
import asyncio
import json
import math
from pathlib import Path
import cv2
import imageio.v2 as imageio
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PAINT_DIR = ROOT / "src" / "assets"
DEPTH_DIR = ROOT / "src" / "assets" / "depth"
AUDIO_DIR = ROOT / "src" / "assets" / "audio"
VIDEO_DIR = ROOT / "src" / "assets" / "videos"
VIDEO_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

from rebuild_narration_timeline import main as build_exact_subtitles


def load_plate(img_name: str, W: int, H: int):
    """载入油画与平滑深度图并裁切为 2.39:1 宽银幕电影画幅（使用 Pillow 完美兼容中文路径）。"""
    pad_w = int(W * 1.12)
    pad_h = int(H * 1.12)

    with Image.open(PAINT_DIR / img_name) as pim:
        img = np.asarray(pim.convert("RGB"))
    ih, iw = img.shape[:2]
    target_aspect = pad_w / pad_h
    crop_h = int(iw / target_aspect)
    if crop_h < ih:
        y0 = int((ih - crop_h) * 0.48)
        img = img[y0 : y0 + crop_h, :]
    img = cv2.resize(img, (pad_w, pad_h), interpolation=cv2.INTER_AREA)

    depth_name = img_name.replace(".jpg", "_depth.png")
    with Image.open(DEPTH_DIR / depth_name) as dim:
        dep = np.asarray(dim.convert("L"))
    if crop_h < ih:
        dh, dw = dep.shape[:2]
        dcrop = int(dw / target_aspect)
        dy0 = int((dh - dcrop) * 0.48)
        dep = dep[dy0 : dy0 + dcrop, :]
    dep = cv2.resize(dep, (pad_w, pad_h), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255.0
    dep = cv2.GaussianBlur(dep, (21, 21), 0)
    return img, dep


def render_parallax_frame(img, dep, base_x, base_y, W, H, t_norm, dx_amp, dy_amp, zoom_start, zoom_end, fx_mode, frame_idx):
    """真实深度图 2.5D 光学视差重映射 + 电影光影微动画（零大圆点塑料感）。"""
    ph, pw = dep.shape
    zoom = zoom_start + (zoom_end - zoom_start) * t_norm
    # 缓慢电影轨道弧线移动
    cam_x = math.sin(t_norm * math.pi) * dx_amp
    cam_y = math.cos(t_norm * math.pi * 0.85) * dy_amp

    # 以中心缩放采样网格
    cx = pw * 0.5
    cy = ph * 0.5
    sx = cx + (base_x - W * 0.5) / zoom
    sy = cy + (base_y - H * 0.5) / zoom

    # 读取局部深度并做前景/远景视差偏移
    d_sample = cv2.remap(dep, sx, sy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    map_x = (sx - cam_x * (d_sample - 0.42)).astype(np.float32)
    map_y = (sy - cam_y * (d_sample - 0.42)).astype(np.float32)

    frame = cv2.remap(img, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)

    # 电影级实景微光动态（极克制、逼真，无卡通塑料球）
    if fx_mode == "fire":
        # 温暖微闪火光呼吸（模拟火把/炮火/桥头烈焰环境漫反射）
        flicker = 1.0 + 0.055 * math.sin(frame_idx * 0.45) + 0.03 * math.sin(frame_idx * 1.13)
        frame[:, :, 0] = np.clip(frame[:, :, 0] * flicker, 0, 255)
        frame[:, :, 1] = np.clip(frame[:, :, 1] * (0.985 + 0.025 * math.sin(frame_idx * 0.45)), 0, 255)
    elif fx_mode == "snow":
        # 高寒雪峰微冷光脉动 + 极细斜向风雪丝线
        frame[:, :, 2] = np.clip(frame[:, :, 2] * 1.04, 0, 255)
        rng = np.random.default_rng(1000 + frame_idx)
        for _ in range(55):
            x0 = int(rng.integers(0, W))
            y0 = int(rng.integers(0, H))
            length = int(rng.integers(4, 10))
            alpha = float(rng.uniform(0.18, 0.45))
            x1 = max(0, x0 - length)
            y1 = min(H - 1, y0 + int(length * 0.65))
            col = (
                float(235.0 * alpha + float(frame[y0, x0, 0]) * (1.0 - alpha)),
                float(242.0 * alpha + float(frame[y0, x0, 1]) * (1.0 - alpha)),
                float(250.0 * alpha + float(frame[y0, x0, 2]) * (1.0 - alpha)),
            )
            cv2.line(frame, (x0, y0), (x1, y1), col, 1, cv2.LINE_AA)
    elif fx_mode == "mist":
        # 松潘草地低空冷雾缓移纱幕
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        mist = 0.5 + 0.5 * np.sin(xx * 0.009 - frame_idx * 0.045) * np.cos(yy * 0.014 + frame_idx * 0.02)
        mist_mask = (mist * np.clip((yy / H - 0.25) / 0.75, 0, 1) * 0.18)[:, :, None]
        frame = frame * (1.0 - mist_mask) + np.array([175.0, 188.0, 192.0], dtype=np.float32) * mist_mask
    elif fx_mode == "gold":
        # 会宁会师暖金圣光斜向缓缓流淌
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        ray = np.exp(-(((xx / W - 0.72) + (yy / H - 0.15) * 0.55) ** 2) / 0.09)
        pulse = (0.09 + 0.04 * math.sin(frame_idx * 0.14)) * ray[:, :, None]
        frame = np.clip(frame + np.array([255.0, 215.0, 130.0], dtype=np.float32) * pulse, 0, 255)

    return np.clip(frame, 0, 255).astype(np.uint8)


def build_cinema_videos():
    """生成 6 段 2.39:1 宽银幕 24fps H.264 电影动效视频（约 8-10s 循环/全段，总计仅 ~2.5MB）。"""
    W, H = 960, 402  # 精确 2.39:1 宽银幕，偶数尺寸兼容 H.264 yuv420p
    FPS = 24
    base_y, base_x = np.mgrid[0:H, 0:W].astype(np.float32)

    specs = [
        {"id": "ch01", "shots": [("01_ruijin.jpg", "fire", 26, 8, 1.02, 1.11)], "sec": 8.0},
        {"id": "ch02", "shots": [("02_xiangjiang.jpg", "fire", 30, 10, 1.03, 1.12)], "sec": 8.0},
        {"id": "ch03", "shots": [("03_zunyi.jpg", "fire", 20, 6, 1.02, 1.08), ("04_chishui.jpg", "mist", 28, 8, 1.02, 1.10), ("05_jinsha.jpg", "fire", 26, 8, 1.03, 1.11)], "sec": 12.0},
        {"id": "ch04", "shots": [("06_luding.jpg", "fire", 34, 10, 1.02, 1.13)], "sec": 9.0},
        {"id": "ch05", "shots": [("07_jiajin.jpg", "snow", 30, 8, 1.02, 1.11), ("08_songpan.jpg", "mist", 26, 6, 1.02, 1.10)], "sec": 12.0},
        {"id": "ch06", "shots": [("09_huining.jpg", "gold", 26, 8, 1.10, 1.01)], "sec": 9.0},
    ]

    total_bytes = 0
    for sp in specs:
        out_mp4 = VIDEO_DIR / f"{sp['id']}.mp4"
        n_frames = int(sp["sec"] * FPS)
        loaded = [(load_plate(fn, W, H), fx, dx, dy, z0, z1) for fn, fx, dx, dy, z0, z1 in sp["shots"]]
        n_shots = len(loaded)
        shot_len = n_frames / n_shots
        xfade = 18  # 0.75s 电影叠化转场

        writer = imageio.get_writer(
            str(out_mp4),
            fps=FPS,
            codec="libx264",
            quality=None,
            pixelformat="yuv420p",
            macro_block_size=2,
            ffmpeg_params=["-crf", "24", "-preset", "medium", "-movflags", "+faststart"],
        )

        for f in range(n_frames):
            s_idx = min(n_shots - 1, int(f / shot_len))
            local_f = f - s_idx * shot_len
            local_t = min(1.0, local_f / max(1.0, shot_len))
            (img, dep), fx, dx, dy, z0, z1 = loaded[s_idx]
            frame = render_parallax_frame(img, dep, base_x, base_y, W, H, local_t, dx, dy, z0, z1, fx, f)

            # 多镜头章节平滑叠化
            if s_idx < n_shots - 1 and (shot_len - local_f) < xfade:
                alpha = 1.0 - (shot_len - local_f) / xfade
                (img2, dep2), fx2, dx2, dy2, z02, z12 = loaded[s_idx + 1]
                frame2 = render_parallax_frame(img2, dep2, base_x, base_y, W, H, 0.0, dx2, dy2, z02, z12, fx2, f)
                frame = cv2.addWeighted(frame, 1.0 - alpha, frame2, alpha, 0)

            writer.append_data(frame)
        writer.close()
        sz = out_mp4.stat().st_size
        total_bytes += sz
        print(f"  [VIDEO] {out_mp4.name} -> {sp['sec']}s ({W}x{H} @ {FPS}fps, {sz/1024:.1f} KB)")

    print(f"Generated 6 cinema H.264 2.39:1 videos ({total_bytes/1024/1024:.2f} MB total)")


async def main():
    print("=== 1/2 Building Exact-Timed Single-Line Subtitles & Voiceovers ===")
    await build_exact_subtitles()
    print("\n=== 2/2 Rendering 6 H.264 2.39:1 2.5D Depth-Parallax Cinema Videos ===")
    build_cinema_videos()


if __name__ == "__main__":
    asyncio.run(main())
