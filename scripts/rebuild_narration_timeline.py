"""重新生成六章旁白，并用 Edge TTS 字级时间戳校准逐句字幕。

运行：
    python scripts/rebuild_narration_timeline.py

产物：
    src/assets/audio/ch01.mp3 ... ch06.mp3
    src/data/exactSubtitles.json
    scripts/media_timings.json
"""

from __future__ import annotations

import asyncio
import json
import re
from pathlib import Path

import edge_tts
from mutagen.mp3 import MP3

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "src" / "assets" / "audio"
SUBTITLE_OUT = ROOT / "src" / "data" / "exactSubtitles.json"
TIMINGS_OUT = ROOT / "scripts" / "media_timings.json"

VOICE = "zh-CN-YunjianNeural"
RATE = "-5%"
PUNCT_RE = re.compile(r"[\s，。、；：！？,.!?;:'\"“”‘’（）()《》〈〉—…·]")

CHAPTERS = [
    {
        "id": "ch01",
        "title": "于都夜渡",
        "text": (
            "一九三四年十月，中央红军从江西于都出发。"
            "八万六千余名将士，身着单衣，脚踏草鞋，在夜色中悄然渡河。"
            "面对国民党五十余万重兵的层层封锁，一场纵横十一省区、行程二万五千里的远征，就此拉开序幕。"
        ),
        "cues": [
            "一九三四年十月，中央红军从江西于都出发",
            "八万六千余名将士，身着单衣，脚踏草鞋",
            "在夜色中悄然渡河",
            "面对国民党五十余万重兵的层层封锁",
            "一场纵横十一省区、行程二万五千里的远征",
            "就此拉开序幕",
        ],
    },
    {
        "id": "ch02",
        "title": "血战湘江",
        "text": (
            "出发仅四十余日，湘江两岸硝烟弥漫。"
            "三十万敌军主力从三面高压合围，红军以一比三点五的悬殊兵力，在脚山铺、光华铺激战五昼夜。"
            "突破第四道封锁线后，中央红军由八万六千余人锐减至三万余人。"
            "代价沉重，却没能阻挡革命火种继续西进。"
        ),
        "cues": [
            "出发仅四十余日，湘江两岸硝烟弥漫",
            "三十万敌军主力从三面高压合围",
            "红军以一比三点五的悬殊兵力",
            "在脚山铺、光华铺激战五昼夜",
            "突破第四道封锁线后",
            "中央红军由八万六千余人锐减至三万余人",
            "代价沉重，却没能阻挡革命火种继续西进",
        ],
    },
    {
        "id": "ch03",
        "title": "遵义转折 · 四渡赤水",
        "text": (
            "一九三五年一月，遵义会议在危急关头确立了正确领导。"
            "随后三个月，面对四十万敌军的铁壁围堵，三万红军在赤水河谷四次飞渡、声东击西。"
            "敌军重兵屡次扑空，红军灵巧穿插南渡乌江、巧渡金沙江，彻底跳出包围圈。"
        ),
        "cues": [
            "一九三五年一月，遵义会议在危急关头确立了正确领导",
            "随后三个月，面对四十万敌军的铁壁围堵",
            "三万红军在赤水河谷四次飞渡、声东击西",
            "敌军重兵屡次扑空",
            "红军灵巧穿插南渡乌江、巧渡金沙江",
            "彻底跳出包围圈",
        ],
    },
    {
        "id": "ch04",
        "title": "飞夺泸定桥",
        "text": (
            "一九三五年五月二十九日，大渡河畔狂风呼啸。"
            "红四团冒雨急行一昼夜二百四十里，抢抵泸定桥。"
            "面对被抽空桥板的十三根冰冷铁索与对岸熊熊烈火，二十二名突击勇士攀链强攻，硬生生为北上主力打开了唯一生路。"
        ),
        "cues": [
            "一九三五年五月二十九日，大渡河畔狂风呼啸",
            "红四团冒雨急行一昼夜二百四十里，抢抵泸定桥",
            "面对被抽空桥板的十三根冰冷铁索",
            "与对岸熊熊烈火",
            "二十二名突击勇士攀链强攻",
            "硬生生为北上主力打开了唯一生路",
        ],
    },
    {
        "id": "ch05",
        "title": "雪山草地",
        "text": (
            "随后，红军以南方单衣草鞋，徒步翻越海拔四千一百一十四米的夹金山，又穿越海拔约三千五百米的松潘草地。"
            "高寒缺氧、断粮绝境，战士们煮皮带、啃草根、彼此搀扶。"
            "他们平均年龄不到二十岁，却凭借如磐信念，走出了人类意志的极限。"
        ),
        "cues": [
            "随后，红军以南方单衣草鞋",
            "徒步翻越海拔四千一百一十四米的夹金山",
            "又穿越海拔约三千五百米的松潘草地",
            "高寒缺氧、断粮绝境",
            "战士们煮皮带、啃草根、彼此搀扶",
            "他们平均年龄不到二十岁",
            "却凭借如磐信念，走出了人类意志的极限",
        ],
    },
    {
        "id": "ch06",
        "title": "会宁会师",
        "text": (
            "一九三六年十月，红军三大主力在甘肃会宁与将台堡胜利会师。"
            "历经七百四十四昼夜、行程二万五千里，中国革命自此转危为安。"
            "每一代人有每一代人的长征路。作为新时代青年，让我们接过火炬，走好属于这一代人的长征。"
        ),
        "cues": [
            "一九三六年十月",
            "红军三大主力在甘肃会宁与将台堡胜利会师",
            "历经七百四十四昼夜、行程二万五千里",
            "中国革命自此转危为安",
            "每一代人有每一代人的长征路",
            "作为新时代青年，让我们接过火炬",
            "走好属于这一代人的长征",
        ],
    },
]


def normalise(text: str) -> str:
    return PUNCT_RE.sub("", text)


def char_time_map(narration: str, boundaries: list[dict]) -> list[tuple[float, float]]:
    """把字级起止时间映射到旁白正文的每个汉字，容忍 TTS 对数字读法的细微差异。"""
    norm = normalise(narration)
    spans: list[tuple[int, int, float, float]] = []
    cursor = 0
    for item in boundaries:
        token = normalise(item["text"])
        if not token:
            continue
        start = norm.find(token, cursor)
        if start < 0:
            start = cursor
        if start + len(token) > len(norm):
            token = norm[start:]
        end = min(len(norm), start + len(token))
        if end <= start:
            continue
        spans.append((start, end, item["start"], item["end"]))
        cursor = end

    if not spans:
        raise RuntimeError("No usable word boundaries returned by Edge TTS")

    char_times: list[tuple[float, float]] = []
    for pos in range(len(norm)):
        chosen = next((s for s in spans if s[0] <= pos < s[1]), None)
        if chosen is None:
            chosen = min(spans, key=lambda s: min(abs(pos - s[0]), abs(pos - s[1])))
        char_times.append((chosen[2], chosen[3]))
    return char_times


async def build_chapter(chapter: dict) -> dict:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    out_mp3 = AUDIO_DIR / f"{chapter['id']}.mp3"

    communicator = edge_tts.Communicate(
        chapter["text"],
        voice=VOICE,
        rate=RATE,
        boundary="WordBoundary",
    )

    audio_parts: list[bytes] = []
    boundaries: list[dict] = []
    async for chunk in communicator.stream():
        if chunk["type"] == "audio":
            audio_parts.append(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            boundaries.append(
                {
                    "text": chunk["text"],
                    "start": round(chunk["offset"] / 10_000_000, 4),
                    "end": round((chunk["offset"] + chunk["duration"]) / 10_000_000, 4),
                }
            )

    if not audio_parts:
        raise RuntimeError(f"{chapter['id']}: Edge TTS returned no audio")
    out_mp3.write_bytes(b"".join(audio_parts))
    duration = round(float(MP3(str(out_mp3)).info.length), 2)

    narration = chapter["text"]
    norm = normalise(narration)
    char_times = char_time_map(narration, boundaries)

    # 逐句锁定文字在旁白中的字符区间，再从字级时间戳读取起止时间
    cue_ranges: list[tuple[int, int]] = []
    cursor = 0
    for cue in chapter["cues"]:
        cue_norm = normalise(cue)
        start = norm.find(cue_norm, cursor)
        if start < 0:
            raise RuntimeError(
                f"{chapter['id']}: cue not found in narration: {cue!r}\nNarration: {norm}"
            )
        end = start + len(cue_norm)
        cue_ranges.append((start, end))
        cursor = end

    starts: list[float] = []
    ends: list[float] = []
    for start, end in cue_ranges:
        starts.append(max(0.08, char_times[start][0] - 0.06))
        ends.append(min(duration - 0.12, char_times[end - 1][1] + 0.10))

    cues: list[dict] = []
    for idx, cue in enumerate(chapter["cues"]):
        t0 = starts[idx]
        if idx < len(chapter["cues"]) - 1:
            t1 = max(t0 + 0.8, starts[idx + 1] - 0.035)
        else:
            t1 = ends[idx]
        cues.append(
            {
                "t0": round(t0, 2),
                "t1": round(t1, 2),
                "text": cue,
            }
        )

    print(
        f"  [{chapter['id']}] {duration:>5.2f}s  "
        f"{len(cues)} cues  last_end={cues[-1]['t1']:.2f}s"
    )
    return {
        "duration": duration,
        "cues": cues,
        "sizeKB": round(out_mp3.stat().st_size / 1024, 1),
        "title": chapter["title"],
    }


async def main() -> None:
    print("Rebuilding narration and word-level subtitle timeline…")
    results: dict[str, dict] = {}
    timings: dict[str, dict] = {}
    for chapter in CHAPTERS:
        built = await build_chapter(chapter)
        results[chapter["id"]] = {
            "duration": built["duration"],
            "cues": built["cues"],
        }
        timings[chapter["id"]] = {
            "duration": built["duration"],
            "sizeKB": built["sizeKB"],
            "title": built["title"],
        }

    SUBTITLE_OUT.write_text(
        json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    TIMINGS_OUT.write_text(
        json.dumps(timings, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    total = sum(item["duration"] for item in results.values())
    print(f"Done. Total narration: {total:.2f}s ({int(total // 60)}m {total % 60:.1f}s)")


if __name__ == "__main__":
    asyncio.run(main())
