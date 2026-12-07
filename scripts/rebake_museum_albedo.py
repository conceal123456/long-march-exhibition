"""
从已下载的真实 AWS Terrarium Z6 高度图 (src/assets/dem_height.png) 离线重烘焙
「博物馆青铜岩雕展台」全幅哑光 Albedo + 多方向 Hillshade + 山谷 AO 贴图。
- 不依赖外网、不覆盖真实高程数据 dem_height.png / demGrid.json
- 去除外缘黑框渐隐，使山脉肌理严密衔接实体玄武岩切面底座四周边缘
- 强化 3,500m 以上川西横断山脉克制冷灰白岩雪质感与山谷深邃 AO 对比
"""
import math
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_ASSETS = ROOT / "src" / "assets"
PUB_ASSETS = ROOT / "assets"

MAX_M = 5400.0


def main():
    h_path = SRC_ASSETS / "dem_height.png"
    with Image.open(h_path) as im:
        h_u8 = np.asarray(im.convert("L"), dtype=np.float32)

    dem_s = (h_u8 / 255.0) * MAX_M
    dem_s = cv2.GaussianBlur(dem_s, (3, 3), 0.6)

    # 计算增强雕刻感法线
    z_scale = 0.0145
    gy, gx = np.gradient(dem_s * z_scale)
    nx = -gx
    ny = -gy
    nz = np.ones_like(gx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len

    def dir_shade(az_deg, alt_deg):
        az = math.radians(az_deg)
        alt = math.radians(alt_deg)
        lx = math.sin(az) * math.cos(alt)
        ly = -math.cos(az) * math.cos(alt)
        lz = math.sin(alt)
        return np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)

    # 瑞士地图学多方向斜射山体阴影
    hs_main = dir_shade(312, 32)
    hs_fill = dir_shade(245, 24)
    hs_rim = dir_shade(48, 22)
    hillshade = hs_main * 0.54 + hs_fill * 0.28 + hs_rim * 0.18

    # 山谷环境光遮蔽 (Valley AO) + 山脊微亮增强
    local_mean_fine = cv2.GaussianBlur(dem_s, (15, 15), 5.5)
    local_mean_broad = cv2.GaussianBlur(dem_s, (45, 45), 16.0)
    tpi = np.clip((dem_s - local_mean_fine) / 360.0 * 0.65 + (dem_s - local_mean_broad) / 680.0 * 0.35, -1.0, 1.0)
    ao = np.clip(0.86 + 0.36 * tpi, 0.34, 1.18)

    def lerp3(c0, c1, t):
        t3 = np.clip(t, 0.0, 1.0)[:, :, None]
        return c0 * (1.0 - t3) + c1 * t3

    # 博物馆深墨岩雕 × 哑光暗青铜 × 3500m+ 川西哑光冷灰白岩雪
    c_basin = np.array([22.0, 24.0, 29.0], dtype=np.float32)      # 低谷深墨灰蓝
    c_hill  = np.array([58.0, 50.0, 41.0], dtype=np.float32)      # 丘陵与五岭哑光暗青铜
    c_plat  = np.array([86.0, 77.0, 67.0], dtype=np.float32)      # 云贵/黄土高原冷灰褐
    c_alpine = np.array([116.0, 114.0, 112.0], dtype=np.float32)  # 3000m+ 高山岩灰
    c_snow  = np.array([176.0, 185.0, 194.0], dtype=np.float32)   # 3500m+ 克制冷灰白岩雪（纯哑光，不泛白）

    t1 = np.clip((dem_s - 120.0) / 980.0, 0.0, 1.0)
    t2 = np.clip((dem_s - 1050.0) / 1450.0, 0.0, 1.0)
    t3 = np.clip((dem_s - 2450.0) / 1050.0, 0.0, 1.0)
    t4 = np.clip((dem_s - 3480.0) / 880.0, 0.0, 1.0)

    slope = 1.0 - nz
    snow_mask = t4 * np.clip(1.0 - slope * 0.95, 0.28, 1.0)

    albedo = lerp3(c_basin, c_hill, t1)
    albedo = lerp3(albedo, c_plat, t2)
    albedo = lerp3(albedo, c_alpine, t3)
    albedo = lerp3(albedo, c_snow, snow_mask)

    # 结合 Hillshade 与 Valley AO（供 Three.js MeshStandardMaterial(roughness=0.96) 二次三点光微调）
    shade = np.clip((0.46 + hillshade * 0.96) * ao, 0.22, 1.24)[:, :, None]
    lit = albedo * shade

    # 极细锐复古暗黄铜等高线（每 400m 次线、每 1200m 主线）
    def contour_mask(elev_arr, interval, width_m):
        rem = np.abs(((elev_arr + interval * 0.5) % interval) - interval * 0.5)
        grad_mag = np.sqrt(gx * gx + gy * gy) / z_scale + 1.0
        return np.clip(1.0 - rem / (grad_mag * width_m), 0.0, 1.0)

    minor_c = contour_mask(dem_s, 400.0, 0.5) * (dem_s > 240.0)
    major_c = contour_mask(dem_s, 1200.0, 0.8) * (dem_s > 450.0)
    brass = np.array([194.0, 162.0, 104.0], dtype=np.float32)
    lit = lit * (1.0 - minor_c[:, :, None] * 0.14) + brass * (minor_c[:, :, None] * 0.14)
    lit = lit * (1.0 - major_c[:, :, None] * 0.30) + brass * (major_c[:, :, None] * 0.30)

    final_rgb = np.clip(lit, 0, 255).astype(np.uint8)
    for d in (SRC_ASSETS, PUB_ASSETS):
        Image.fromarray(final_rgb, mode="RGB").save(
            d / "dem_albedo_hillshade.jpg", format="JPEG", quality=89, optimize=True
        )
    print(
        f"Rebaked museum bronze-rock DEM albedo: {(SRC_ASSETS / 'dem_albedo_hillshade.jpg').stat().st_size / 1024:.1f} KB"
    )


if __name__ == "__main__":
    main()
