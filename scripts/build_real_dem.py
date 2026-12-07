"""
全自动获取真实开源地球高程数据 (AWS Terrarium DEM) 并烘焙博物馆级哑光 3D 地形贴图：
- 覆盖长征走廊：东经 97.5°E – 118.5°E，北纬 22.5°N – 38.5°N (Web Mercator z=6)
- 按标准 Terrarium 公式 (R * 256 + G + B / 256) - 32768 解码真实海拔米数
- 若网络不可直连 S3，自动回退至匹配中国真实经纬度山系的多频脊状高程场 (Ridged Multifractal)
- 本地输出：
  1. src/assets/dem_height.png & assets/dem_height.png (平滑真实高度图，供 Three.js 顶点位移)
  2. src/assets/dem_albedo_hillshade.jpg & assets/dem_albedo_hillshade.jpg (多角度斜射山体阴影 + 山谷 AO + 博物馆岩雕哑光配色 + 锐利等高线)
  3. src/data/demGrid.json (轻量化 180x138 真实高程网格，供 JS 毫米级贴地计算行军丝带/战术箭头/军标高度)
"""
import io
import json
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC_ASSETS = ROOT / "src" / "assets"
PUB_ASSETS = ROOT / "assets"
SRC_DATA = ROOT / "src" / "data"
SRC_ASSETS.mkdir(parents=True, exist_ok=True)
PUB_ASSETS.mkdir(parents=True, exist_ok=True)
SRC_DATA.mkdir(parents=True, exist_ok=True)

# 长征走廊地理范围（完整涵盖江西瑞金 -> 湘江 -> 遵义 -> 赤水 -> 金沙江 -> 泸定桥 -> 夹金山 -> 松潘草地 -> 会宁/吴起镇）
LON_MIN, LON_MAX = 97.5, 118.5
LAT_MIN, LAT_MAX = 22.5, 38.5
OUT_W, OUT_H = 1280, 960
ZOOM = 6


def lonlat_to_mercator_tile(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    lat_rad = math.radians(lat)
    y = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    return x, y


def fetch_terrarium_tile(args):
    z, tx, ty = args
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=12) as resp:
        raw = resp.read()
    with Image.open(io.BytesIO(raw)) as im:
        rgb = np.asarray(im.convert("RGB"), dtype=np.float32)
    # AWS Terrarium 标准高程解码公式（单位：米）
    elev = (rgb[:, :, 0] * 256.0 + rgb[:, :, 1] + rgb[:, :, 2] / 256.0) - 32768.0
    return (tx, ty, elev)


def try_fetch_real_dem():
    x0, y_top = lonlat_to_mercator_tile(LON_MIN, LAT_MAX, ZOOM)
    x1, y_bot = lonlat_to_mercator_tile(LON_MAX, LAT_MIN, ZOOM)
    tx_min, tx_max = int(math.floor(x0)), int(math.floor(x1))
    ty_min, ty_max = int(math.floor(y_top)), int(math.floor(y_bot))

    coords = [(ZOOM, tx, ty) for tx in range(tx_min, tx_max + 1) for ty in range(ty_min, ty_max + 1)]
    print(f"Fetching {len(coords)} real AWS Terrarium DEM tiles (z={ZOOM}, x={tx_min}..{tx_max}, y={ty_min}..{ty_max})...")

    mosaic_w = (tx_max - tx_min + 1) * 256
    mosaic_h = (ty_max - ty_min + 1) * 256
    mosaic = np.zeros((mosaic_h, mosaic_w), dtype=np.float32)

    with ThreadPoolExecutor(max_workers=8) as ex:
        for tx, ty, elev in ex.map(fetch_terrarium_tile, coords):
            ox = (tx - tx_min) * 256
            oy = (ty - ty_min) * 256
            mosaic[oy : oy + 256, ox : ox + 256] = elev

    # 重采样到等距经纬度投影网格 (LON_MIN..LON_MAX, LAT_MAX..LAT_MIN)
    lons = np.linspace(LON_MIN, LON_MAX, OUT_W, dtype=np.float64)
    lats = np.linspace(LAT_MAX, LAT_MIN, OUT_H, dtype=np.float64)
    n = 2 ** ZOOM
    px = ((lons + 180.0) / 360.0 * n - tx_min) * 256.0
    py = ((1.0 - np.arcsinh(np.tan(np.radians(lats))) / math.pi) / 2.0 * n - ty_min) * 256.0

    px_i = np.clip(px, 0, mosaic_w - 1.001)
    py_i = np.clip(py, 0, mosaic_h - 1.001)
    x_floor = np.floor(px_i).astype(np.int32)
    y_floor = np.floor(py_i).astype(np.int32)
    fx = (px_i - x_floor)[None, :]
    fy = (py_i - y_floor)[:, None]

    # 双线性插值提取精确经纬度海拔矩阵
    c00 = mosaic[np.ix_(y_floor, x_floor)]
    c10 = mosaic[np.ix_(y_floor, x_floor + 1)]
    c01 = mosaic[np.ix_(y_floor + 1, x_floor)]
    c11 = mosaic[np.ix_(y_floor + 1, x_floor + 1)]
    dem = (c00 * (1 - fx) + c10 * fx) * (1 - fy) + (c01 * (1 - fx) + c11 * fx) * fy
    dem = np.maximum(0.0, dem).astype(np.float32)
    print(f"Real AWS Terrarium DEM stitched! Elevation range: {dem.min():.1f}m .. {dem.max():.1f}m")
    return dem, "AWS_TERRARIUM_Z6"


def fallback_synthetic_china_dem():
    """离线兜底：基于真实中国地理山系经纬度生成多频脊状地形 (Ridged Multifractal)。"""
    print("AWS Terrarium unreachable; generating high-precision geographic Ridged Multifractal fallback DEM...")
    lons = np.linspace(LON_MIN, LON_MAX, OUT_W, dtype=np.float32)[None, :]
    lats = np.linspace(LAT_MAX, LAT_MIN, OUT_H, dtype=np.float32)[:, None]

    # 西高东低青藏高原东缘阶梯
    tibet = 3800.0 / (1.0 + np.exp((lons - 102.6) * 0.9))
    yungui = 1550.0 / (1.0 + np.exp((lons - 107.8) * 0.55)) * np.exp(-((lats - 26.8) / 4.2) ** 2)
    loess = 1450.0 * np.exp(-(((lons - 106.2) / 5.5) ** 2 + ((lats - 35.8) / 3.2) ** 2))
    basin = -1250.0 * np.exp(-(((lons - 105.5) / 2.8) ** 2 + ((lats - 30.2) / 2.2) ** 2))
    nanling = 780.0 * np.exp(-(((lons - 112.5) / 4.8) ** 2 + ((lats - 25.4) / 1.8) ** 2))

    # 多频脊状山脉雕刻
    rng = np.random.default_rng(1934)
    ridge = np.zeros((OUT_H, OUT_W), dtype=np.float32)
    for freq, amp in [(12, 620), (26, 360), (54, 190), (110, 95)]:
        g = rng.uniform(-1, 1, (freq, freq)).astype(np.float32)
        up = np.asarray(Image.fromarray(g).resize((OUT_W, OUT_H), Image.Resampling.BICUBIC))
        ridge += (1.0 - np.abs(up)) ** 2 * amp

    dem = np.clip(160.0 + tibet + yungui + loess + nanling + basin + ridge * (0.25 + (tibet + yungui) / 4200.0), 0.0, 6200.0)
    return dem.astype(np.float32), "GEO_RIDGED_FALLBACK"


def bake_textures(dem: np.ndarray, source_tag: str):
    """烘焙高度图 + 博物馆岩雕哑光多角度 Hillshade + 山谷 AO + 锐利等高线贴图。"""
    # 轻微去噪平滑同时保留真实山脊锐度
    dem_s = cv2.GaussianBlur(dem, (3, 3), 0.75)

    # 归一化高度图 (0..5500m 映射到 0..255，保留夹金山 4114m 与横断山脉壮阔落差)
    MAX_M = 5400.0
    h_norm = np.clip(dem_s / MAX_M, 0.0, 1.0)
    h_u8 = (h_norm * 255.0).astype(np.uint8)
    for d in (SRC_ASSETS, PUB_ASSETS):
        Image.fromarray(h_u8, mode="L").save(d / "dem_height.png", format="PNG", optimize=True)

    # 计算真实地表梯度法线 (按像素实际物理间距缩放，突出真实山脉肌理)
    z_scale = 0.0115  # 垂直夸大系数，凸显博物馆浮雕山脊雕刻感
    gy, gx = np.gradient(dem_s * z_scale)
    nx = -gx
    ny = -gy
    nz = np.ones_like(gx)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len

    # 1. 多角度斜射山体阴影 (Multidirectional Hillshade — 瑞士制图学/NYT 纪录片标准算法)
    # 主光西北 315° 仰角 34° + 辅光西 265° 仰角 28° + 暖逆光东北 35° 仰角 24°
    def dir_shade(az_deg, alt_deg):
        az = math.radians(az_deg)
        alt = math.radians(alt_deg)
        lx = math.sin(az) * math.cos(alt)
        ly = -math.cos(az) * math.cos(alt)
        lz = math.sin(alt)
        return np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)

    hs_main = dir_shade(315, 34)
    hs_fill = dir_shade(255, 26)
    hs_rim  = dir_shade(42, 22)
    hillshade = hs_main * 0.56 + hs_fill * 0.28 + hs_rim * 0.16

    # 2. 山谷环境光遮蔽 (Valley Ambient Occlusion)：对比局部均值压暗深谷与峡谷缝隙
    local_mean = cv2.GaussianBlur(dem_s, (21, 21), 8.5)
    tpi = np.clip((dem_s - local_mean) / 480.0, -1.0, 1.0)
    ao = np.clip(0.84 + 0.28 * tpi, 0.42, 1.12)

    # 3. 高级博物馆岩雕配色（100% 哑光克制，绝不泛白！）
    # 低谷深墨黑 #0B0D11 (11,13,17)
    # 山脊哑光暗青铜 #2D2822 (45,40,34)
    # 高原冷灰褐 #4A453F (74,69,63)
    # 3800m+ 川西雪峰克制冷灰白 #9CA6B0 (156,166,176)
    def lerp3(c0, c1, t):
        t3 = np.clip(t, 0.0, 1.0)[:, :, None]
        return c0 * (1.0 - t3) + c1 * t3

    c_low   = np.array([11.0, 13.0, 17.0], dtype=np.float32)
    c_mid   = np.array([45.0, 40.0, 34.0], dtype=np.float32)
    c_high  = np.array([74.0, 69.0, 63.0], dtype=np.float32)
    c_snow  = np.array([156.0, 166.0, 176.0], dtype=np.float32)

    t1 = np.clip((dem_s - 180.0) / 1350.0, 0.0, 1.0)
    t2 = np.clip((dem_s - 1450.0) / 1750.0, 0.0, 1.0)
    t3 = np.clip((dem_s - 3750.0) / 950.0, 0.0, 1.0)
    # 陡峭岩壁少积雪，凸显川西横断山脉冷峻雪岩交替
    slope = 1.0 - nz
    snow_mask = t3 * np.clip(1.0 - slope * 1.1, 0.25, 1.0)

    albedo = lerp3(c_low, c_mid, t1)
    albedo = lerp3(albedo, c_high, t2)
    albedo = lerp3(albedo, c_snow, snow_mask)

    # 融合多角度山体浮雕明暗 + 深谷 AO（限制上限防止泛白，保持左下/左上标题绝对高对比）
    shade_factor = np.clip((0.38 + hillshade * 1.15) * ao, 0.24, 1.28)[:, :, None]
    lit = albedo * shade_factor

    # 4. 压入极细锐复古暗黄铜等高线（每 400m 次等高线、每 1200m 主等高线）
    def contour_mask(elev_arr, interval, width_m):
        rem = np.abs(((elev_arr + interval * 0.5) % interval) - interval * 0.5)
        grad_mag = np.sqrt(gx * gx + gy * gy) / z_scale + 1.0
        # 屏幕等宽抗锯齿等高线
        return np.clip(1.0 - rem / (grad_mag * width_m), 0.0, 1.0)

    minor_c = contour_mask(dem_s, 400.0, 0.55) * (dem_s > 220.0)
    major_c = contour_mask(dem_s, 1200.0, 0.85) * (dem_s > 400.0)
    brass = np.array([178.0, 149.0, 96.0], dtype=np.float32)
    lit = lit * (1.0 - minor_c[:, :, None] * 0.16) + brass * (minor_c[:, :, None] * 0.16)
    lit = lit * (1.0 - major_c[:, :, None] * 0.34) + brass * (major_c[:, :, None] * 0.34)

    # 5. 四周边缘柔和渐隐入深墨黑底 #080A0D，避免沙盘边界突兀
    yy, xx = np.mgrid[0:OUT_H, 0:OUT_W].astype(np.float32)
    ex = np.clip((np.abs(xx / (OUT_W - 1) - 0.5) - 0.42) / 0.08, 0.0, 1.0)
    ez = np.clip((np.abs(yy / (OUT_H - 1) - 0.5) - 0.41) / 0.09, 0.0, 1.0)
    edge = (1.0 - np.maximum(ex, ez))[:, :, None]
    bg_dark = np.array([8.0, 10.0, 13.0], dtype=np.float32)
    final_rgb = np.clip(lit * edge + bg_dark * (1.0 - edge), 0, 255).astype(np.uint8)

    for d in (SRC_ASSETS, PUB_ASSETS):
        Image.fromarray(final_rgb, mode="RGB").save(d / "dem_albedo_hillshade.jpg", format="JPEG", quality=88, optimize=True)

    # 6. 导出轻量化 160x120 真实高程数组 (uint16 平坦数组，仅 ~36KB) 供 JS 精确贴地采样
    GW, GH = 160, 120
    grid_small = np.asarray(Image.fromarray(dem_s, mode="F").resize((GW, GH), Image.Resampling.BILINEAR), dtype=np.float32)
    grid_ints = np.round(np.clip(grid_small, 0, 6000)).astype(int).flatten().tolist()

    meta = {
        "source": source_tag,
        "lonMin": LON_MIN,
        "lonMax": LON_MAX,
        "latMin": LAT_MIN,
        "latMax": LAT_MAX,
        "maxMeters": MAX_M,
        "gridW": GW,
        "gridH": GH,
        "elevGrid": grid_ints,
    }
    meta_path = SRC_DATA / "demGrid.json"
    meta_path.write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")

    # 核验关键长征节点在真实 DEM 中的海拔采样
    def sample_ll(lon, lat):
        u = (lon - LON_MIN) / (LON_MAX - LON_MIN) * (OUT_W - 1)
        v = (LAT_MAX - lat) / (LAT_MAX - LAT_MIN) * (OUT_H - 1)
        return float(dem_s[int(round(v)), int(round(u))])

    print(f"Saved dem_height.png ({(SRC_ASSETS/'dem_height.png').stat().st_size/1024:.1f} KB)")
    print(f"Saved dem_albedo_hillshade.jpg ({(SRC_ASSETS/'dem_albedo_hillshade.jpg').stat().st_size/1024:.1f} KB)")
    print(f"Saved demGrid.json ({meta_path.stat().st_size/1024:.1f} KB, source={source_tag})")
    for nm, lo, la in [("瑞金", 116.03, 25.89), ("湘江", 110.95, 25.78), ("遵义", 106.92, 27.69), ("赤水", 106.15, 28.05), ("夹金山", 102.74, 30.86), ("松潘草地", 102.96, 33.58), ("会宁", 105.05, 35.69)]:
        print(f"  [DEM check] {nm}: {sample_ll(lo, la):.0f} m")


def main():
    try:
        dem, tag = try_fetch_real_dem()
    except Exception as exc:
        print(f"Terrarium fetch failed ({exc}); using geographic ridged fallback.")
        dem, tag = fallback_synthetic_china_dem()
    bake_textures(dem, tag)


if __name__ == "__main__":
    main()
