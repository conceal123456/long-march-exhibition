"""
从真实 AWS Terrarium Z6 高度图 (src/assets/dem_height.png) 离线重烘焙高清博物馆级贴图：
1. src/assets/dem_albedo_hillshade.jpg (2560x1920, 4 倍像素密度)：
   - 三次样条升采样 + 按坡度调制的地质脊状微地貌雕刻（平缓盆地保持沉静，横断山脉/夹金山/大渡河峡谷呈现锐利岩脊与沟壑）
   - 瑞士地图学 4 方向斜射阴影 + 细尺度山谷环境光遮蔽 (AO) + 极细 1px 暗黄铜等高线
2. src/assets/dem_normal.jpg (2048x1536 切线空间法线贴图)：
   - 供 Three.js MeshStandardMaterial 近景特写（如泸定桥/夹金山推镜）实现像素级雕刻立体感，杜绝放大发糊
"""
import math
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_ASSETS = ROOT / "src" / "assets"

MAX_M = 5400.0
OUT_W, OUT_H = 2560, 1920
NORM_W, NORM_H = 2048, 1536


def ridged_micro_detail(h: int, w: int, seed: int = 1934) -> np.ndarray:
    """生成确定性多频地质脊状微浮雕（仅用于强化高坡山脊雕刻质感，绝不改变宏观真实海拔）"""
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 1.0
    total_amp = 0.0
    for grid_h, grid_w in [(96, 128), (192, 256), (384, 512), (768, 1024)]:
        noise = rng.standard_normal((grid_h, grid_w)).astype(np.float32)
        up = cv2.resize(noise, (w, h), interpolation=cv2.INTER_CUBIC)
        # 脊状绝对值折叠：模拟真实岩层折皱与冲沟
        ridge = 1.0 - np.abs(np.clip(up, -2.5, 2.5)) / 2.5
        ridge = ridge * ridge
        acc += ridge * amp
        total_amp += amp
        amp *= 0.52
    acc /= total_amp
    return (acc - 0.5) * 2.0  # [-1, 1]


def main():
    h_path = SRC_ASSETS / "dem_height.png"
    with Image.open(h_path) as im:
        h_u8 = np.asarray(im.convert("L"), dtype=np.float32)

    # 1. 平滑升采样至 2560x1920（4 倍像素密度）
    dem_base = (h_u8 / 255.0) * MAX_M
    dem_hi = cv2.resize(dem_base, (OUT_W, OUT_H), interpolation=cv2.INTER_CUBIC)
    dem_hi = cv2.GaussianBlur(dem_hi, (3, 3), 0.55)

    # 计算宏观坡度用于调制地质微浮雕
    gy0, gx0 = np.gradient(dem_hi * 0.008)
    macro_slope = np.clip(np.sqrt(gx0 * gx0 + gy0 * gy0) * 0.9, 0.0, 1.0)
    alpine_boost = np.clip((dem_hi - 550.0) / 2200.0, 0.0, 1.0)
    micro = ridged_micro_detail(OUT_H, OUT_W, seed=1934)
    # 高山峡谷区叠加强化的细微地质岩纹（最大 ±65m 视觉微浮雕，不影响 3D 顶点高度）
    dem_sculpt = dem_hi + micro * (24.0 + 78.0 * macro_slope * (0.45 + 0.55 * alpine_boost))

    # 2. 计算高精度雕刻法线
    z_scale = 0.0092
    gy, gx = np.gradient(dem_sculpt * z_scale)
    nx = -gx
    ny = -gy
    nz = np.ones_like(gx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len

    # 3. 烘焙 2048x1536 切线空间法线贴图 (Three.js OpenGL 切线空间约定)
    n_rgb = np.stack(
        [
            np.clip(nx * 0.5 + 0.5, 0.0, 1.0),
            np.clip(-ny * 0.5 + 0.5, 0.0, 1.0),
            np.clip(nz * 0.5 + 0.5, 0.0, 1.0),
        ],
        axis=-1,
    )
    n_u8 = (n_rgb * 255.0).astype(np.uint8)
    n_img = Image.fromarray(n_u8, mode="RGB").resize((NORM_W, NORM_H), Image.Resampling.LANCZOS)
    norm_out = SRC_ASSETS / "dem_normal.jpg"
    n_img.save(norm_out, format="JPEG", quality=86, optimize=True)

    # 4. 瑞士地图学 4 方向斜射山体阴影
    def dir_shade(az_deg, alt_deg):
        az = math.radians(az_deg)
        alt = math.radians(alt_deg)
        lx = math.sin(az) * math.cos(alt)
        ly = -math.cos(az) * math.cos(alt)
        lz = math.sin(alt)
        return np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)

    hs_main = dir_shade(312, 30)
    hs_fill = dir_shade(245, 22)
    hs_rim = dir_shade(48, 20)
    hs_zenith = dir_shade(330, 58)
    hillshade = hs_main * 0.50 + hs_fill * 0.24 + hs_rim * 0.16 + hs_zenith * 0.10

    # 5. 三尺度山谷环境光遮蔽 (Crevice + Valley AO)
    m_fine = cv2.GaussianBlur(dem_sculpt, (11, 11), 3.2)
    m_mid = cv2.GaussianBlur(dem_sculpt, (31, 31), 10.0)
    m_broad = cv2.GaussianBlur(dem_sculpt, (85, 85), 28.0)
    tpi = np.clip(
        (dem_sculpt - m_fine) / 140.0 * 0.38
        + (dem_sculpt - m_mid) / 360.0 * 0.37
        + (dem_sculpt - m_broad) / 720.0 * 0.25,
        -1.0,
        1.0,
    )
    ao = np.clip(0.86 + 0.40 * tpi, 0.28, 1.22)

    def lerp3(c0, c1, t):
        t3 = np.clip(t, 0.0, 1.0)[:, :, None]
        return c0 * (1.0 - t3) + c1 * t3

    # 博物馆青铜岩雕配色（深化峡谷与雪脊层次对比，保持纯哑光不泛白）
    c_basin = np.array([20.0, 23.0, 29.0], dtype=np.float32)
    c_hill = np.array([62.0, 53.0, 42.0], dtype=np.float32)
    c_plat = np.array([92.0, 82.0, 70.0], dtype=np.float32)
    c_alpine = np.array([124.0, 122.0, 119.0], dtype=np.float32)
    c_snow = np.array([188.0, 198.0, 208.0], dtype=np.float32)

    t1 = np.clip((dem_hi - 120.0) / 950.0, 0.0, 1.0)
    t2 = np.clip((dem_hi - 1020.0) / 1420.0, 0.0, 1.0)
    t3 = np.clip((dem_hi - 2420.0) / 1020.0, 0.0, 1.0)
    t4 = np.clip((dem_hi - 3420.0) / 860.0, 0.0, 1.0)

    slope = 1.0 - nz
    snow_mask = t4 * np.clip(1.0 - slope * 0.92, 0.26, 1.0)

    albedo = lerp3(c_basin, c_hill, t1)
    albedo = lerp3(albedo, c_plat, t2)
    albedo = lerp3(albedo, c_alpine, t3)
    albedo = lerp3(albedo, c_snow, snow_mask)

    shade = np.clip((0.44 + hillshade * 1.02) * ao, 0.20, 1.28)[:, :, None]
    lit = albedo * shade

    # 极细 1px 复古暗黄铜等高线（基于真实宏观高度 dem_hi，线条流畅锐利）
    gy_c, gx_c = np.gradient(dem_hi)
    grad_mag = np.sqrt(gx_c * gx_c + gy_c * gy_c) + 1.2

    def contour_mask(elev_arr, interval, px_width):
        rem = np.abs(((elev_arr + interval * 0.5) % interval) - interval * 0.5)
        return np.clip(1.0 - rem / (grad_mag * px_width), 0.0, 1.0)

    minor_c = contour_mask(dem_hi, 400.0, 0.65) * (dem_hi > 240.0)
    major_c = contour_mask(dem_hi, 1200.0, 1.05) * (dem_hi > 450.0)
    brass = np.array([204.0, 172.0, 112.0], dtype=np.float32)
    lit = lit * (1.0 - minor_c[:, :, None] * 0.14) + brass * (minor_c[:, :, None] * 0.14)
    lit = lit * (1.0 - major_c[:, :, None] * 0.32) + brass * (major_c[:, :, None] * 0.32)

    # 轻微锐化进一步提升远景与近景清晰度
    rgb_u8 = np.clip(lit, 0, 255).astype(np.uint8)
    blur = cv2.GaussianBlur(rgb_u8, (0, 0), 1.0)
    sharp = cv2.addWeighted(rgb_u8, 1.24, blur, -0.24, 0)

    albedo_out = SRC_ASSETS / "dem_albedo_hillshade.jpg"
    Image.fromarray(sharp, mode="RGB").save(albedo_out, format="JPEG", quality=87, optimize=True)
    print(f"Rebaked HD DEM Albedo ({OUT_W}x{OUT_H}): {albedo_out.stat().st_size / 1024:.1f} KB")
    print(f"Baked HD DEM Normal ({NORM_W}x{NORM_H}): {norm_out.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
