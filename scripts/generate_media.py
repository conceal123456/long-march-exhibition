"""
生成「铁血长征」交互式 3D 数字纪录片全部离线媒体资产：
1. 调用 edge-tts (zh-CN-YunjianNeural, 语速 -5%) 生成 6 章纪录片旁白 MP3 并精确测算秒数
2. 基于构图透视先验 + 图像亮度/边缘梯度 + 多级高斯平滑，为 9 幅历史油画生成平滑深度图 (Depth Maps)
"""
import asyncio
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
import edge_tts
from mutagen.mp3 import MP3

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "src" / "assets" / "audio"
DEPTH_DIR = ROOT / "src" / "assets" / "depth"
PAINT_DIR = ROOT / "src" / "assets"
VOICE = "zh-CN-YunjianNeural"
RATE = "-5%"

CHAPTER_SCRIPTS = [
    {
        "id": "ch01",
        "title": "于都夜渡 · 铁血远征",
        "text": (
            "一九三四年十月，中央红军从江西于都出发。"
            "八万六千余名中央红军将士，身着单衣，脚踏草鞋，在夜色中悄然渡河。"
            "面对国民党五十余万重兵的层层封锁，一场纵横十一省区、行程二万五千里的伟大远征，就此拉开序幕。"
        ),
    },
    {
        "id": "ch02",
        "title": "血战湘江 · 突破封锁",
        "text": (
            "出发仅四十余日，湘江两岸硝烟弥漫。"
            "三十万敌军主力从三面高压合围，红军以一比三点五的悬殊兵力，在脚山铺、光华铺激战五昼夜。"
            "突破第四道封锁线后，中央红军由八万六千余人锐减至三万余人。代价沉重，却没能阻挡革命火种继续西进。"
        ),
    },
    {
        "id": "ch03",
        "title": "遵义转折 · 四渡赤水",
        "text": (
            "一九三五年一月，遵义会议在危急关头确立了正确领导。"
            "随后三个月，面对四十万敌军的铁壁围堵，三万红军在赤水河谷四次飞渡、声东击西。"
            "敌军重兵屡次扑空，红军灵巧穿插南渡乌江、巧渡金沙江，彻底跳出包围圈。"
        ),
    },
    {
        "id": "ch04",
        "title": "飞夺泸定桥 · 铁索惊雷",
        "text": (
            "一九三五年五月二十九日，大渡河畔狂风呼啸。"
            "红四团冒雨急行一昼夜二百四十里，抢抵泸定桥。"
            "面对被抽空桥板的十三根冰冷铁索与对岸熊熊烈火，二十二名突击勇士攀链强攻，硬生生为北上主力打开了唯一生路。"
        ),
    },
    {
        "id": "ch05",
        "title": "雪山草地 · 意志极限",
        "text": (
            "随后，红军以南方单衣草鞋，徒步翻越海拔四千一百一十四米的夹金山，又纵穿海拔三千五百五十米的松潘草地。"
            "高寒缺氧、断粮绝境，战士们煮皮带、啃草根、彼此搀扶。"
            "他们平均年龄不到二十岁，却凭借如磐信念，走出了人类意志的极限。"
        ),
    },
    {
        "id": "ch06",
        "title": "会宁会师 · 新时代长征",
        "text": (
            "一九三六年十月，红军三大主力在甘肃会宁与将台堡胜利会师。"
            "历经七百四十四昼夜、行程二万五千里，中国革命自此转危为安。"
            "每一代人有每一代人的长征路。作为新时代青年，让我们接过火炬，走好属于这一代人的长征。"
        ),
    },
]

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
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    timings = {}
    total_sec = 0.0
    for ch in CHAPTER_SCRIPTS:
        out_mp3 = AUDIO_DIR / f"{ch['id']}.mp3"
        if not out_mp3.exists() or out_mp3.stat().st_size < 5000:
            last_err = None
            for attempt in range(4):
                try:
                    await asyncio.sleep(0.7 * (attempt + 1))
                    comm = edge_tts.Communicate(ch["text"], voice=VOICE, rate=RATE)
                    await comm.save(str(out_mp3))
                    last_err = None
                    break
                except Exception as exc:
                    last_err = exc
                    print(f"  [TTS retry {attempt+1}] {ch['id']}: {exc}")
            if last_err is not None:
                raise last_err
        info = MP3(str(out_mp3)).info
        dur = round(float(info.length), 2)
        size_kb = round(out_mp3.stat().st_size / 1024, 1)
        timings[ch["id"]] = {"duration": dur, "sizeKB": size_kb, "title": ch["title"]}
        total_sec += dur
        print(f"  [TTS] {ch['id']}.mp3 -> {dur:5.2f}s ({size_kb} KB) | {ch['title']}")
    print(f"Total narration duration: {total_sec:.2f}s ({int(total_sec//60)}m {total_sec%60:.1f}s)")
    return timings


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
    print("=== 1/2 Generating Documentary Voiceovers (zh-CN-YunjianNeural) ===")
    timings = await generate_voiceovers()
    print("\n=== 2/2 Generating Perceptual Depth Maps ===")
    generate_all_depths()
    meta_out = ROOT / "scripts" / "media_timings.json"
    meta_out.write_text(json.dumps(timings, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSaved timing manifest -> {meta_out}")


if __name__ == "__main__":
    asyncio.run(main())
