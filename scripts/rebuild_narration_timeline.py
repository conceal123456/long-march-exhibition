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

import imageio_ffmpeg
import subprocess
import tempfile

PUNCT_RE = re.compile(r"[\s，。、；：！？,.!?;:'\"“”‘’（）()《》〈〉—…·]")
# 只改 TTS 的读音，不改字幕文字。Edge TTS 会把“一块接一块地”的“地”读成 dì。
SPOKEN_FIXES = {
    "一块接一块地铺上木板": "一块接一块的铺上木板",
}
# 字级对齐时把“地/的”视为同一字，避免读音替换造成时间轴错位。
ALIGN_TABLE = str.maketrans({"地": "的"})

# 标点控制气口，分行对应单句字幕
SCRIPT = [
    ("于都夜渡", "-9%", [
        "一九三四年十月，江西于都。",
        "那一夜，于都河两岸灯火通明。",
        "乡亲们卸下自家的门板，",
        "抬到河边，帮红军搭起浮桥。",
        "八万六千多人的队伍，",
        "就这样，分批渡过了于都河。",
        "这条路的开头，是乡亲们用门板铺出来的。"]),
    ("血战湘江", "-11%", [
        "一个多月后，队伍来到了湘江边。",
        "为了掩护中央机关和主力渡江，",
        "许多战士留在了两岸的阻击阵地上。",
        "第四道封锁线，终于突破了。",
        "可再看这支队伍，",
        "出发时的八万六千多人，",
        "到这时，只剩下三万多人。"]),
    ("遵义转折 · 四渡赤水", "-7%", [
        "接下来的路，该怎么走？",
        "一九三五年一月，遵义会议召开。",
        "在生死关头，红军重新审视自己的选择。",
        "你看，地图上这条曲折的红线，",
        "四次越过赤水河。",
        "每一次转向，都让对手难以预料。",
        "随后，中央红军巧渡金沙江，",
        "跳出了包围圈。"]),
    ("飞夺泸定桥", "-9%", [
        "一九三五年五月二十九日，大渡河畔。",
        "红四团冒雨赶了一昼夜，",
        "终于赶到泸定桥。",
        "脚下是奔腾的河水，桥板大多已被拆去。",
        "二十二名突击队员，攀着铁索向前。",
        "身后的战友，一块接一块地铺上木板。",
        "一座桥，又连起了两岸。"]),
    ("雪山草地", "-11%", [
        "六月，红军来到夹金山脚下。",
        "山下已是夏天，山上却还覆盖着冰雪。",
        "许多战士身上穿着单衣，",
        "脚上还踩着草鞋。",
        "到了八月，队伍又走进了茫茫草地。",
        "看上去平坦的草丛里，藏着泥潭。",
        "一双手拉住另一双手，",
        "大家就这样，相互搀扶着往前走。"]),
    ("胜利会师", "-10%", [
        "一九三五年十月，中央红军到达陕北吴起镇。",
        "二万五千里的长征，走到了这里。",
        "一年后，红军三大主力在会宁、将台堡先后会师。",
        "再回望这条路，",
        "你还记得，于都河边的那些门板吗？",
        "有人把门板抬到河边，有人在雪地里伸出手。",
        "每一代人有每一代人的长征路。",
        "我们这一代的长征路，就在脚下。"]),
]
CHAPTERS = [dict(id=f"ch{i:02d}",title=title,rate=rate,text="".join(lines),
                 cues=[line.rstrip("，。") for line in lines])
            for i,(title,rate,lines) in enumerate(SCRIPT,1)]


def normalise(text: str) -> str:
    return PUNCT_RE.sub("", text).translate(ALIGN_TABLE)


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


async def build_chapter(chapter: dict, female: bool) -> dict:
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    folder = AUDIO_DIR / "female" if female else AUDIO_DIR
    folder.mkdir(exist_ok=True)
    out_mp3 = folder / f"{chapter['id']}.mp3"

    spoken_text = chapter["text"]
    for source, replacement in SPOKEN_FIXES.items():
        spoken_text = spoken_text.replace(source, replacement)

    communicator = edge_tts.Communicate(
        spoken_text,
        voice="zh-CN-XiaoxiaoNeural" if female else "zh-CN-YunyangNeural",
        pitch="-4Hz",
        rate=chapter["rate"],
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


async def main(only: str | None = None) -> None:
    print("Rebuilding narration and word-level subtitle timeline…")
    results: dict[str, dict] = {}
    timings: dict[str, dict] = {}
    if only:
        if only not in {ch["id"] for ch in CHAPTERS}:
            raise ValueError(only)
        results = json.loads(SUBTITLE_OUT.read_text("utf8"))
        timings = json.loads(TIMINGS_OUT.read_text("utf8"))
    for chapter in CHAPTERS:
        if only and chapter["id"] != only:
            continue
        for female in (False,True):
            for attempt in range(4):
                try:
                    track = await build_chapter(chapter, female)
                    break
                except Exception:
                    if attempt == 3:
                        raise
                    await asyncio.sleep(2**attempt)
            if not female:
                built = track
                continue
            # 对齐两轨章节长度，保留各自的逐字字幕
            ratio = track["duration"]/built["duration"]
            dest = AUDIO_DIR / "female" / (chapter["id"]+".mp3")
            with tempfile.TemporaryDirectory() as temp:
                aligned = Path(temp)/dest.name
                subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),"-loglevel","error","-i",str(dest),
                                "-af",f"atempo={ratio}","-b:a","96k",str(aligned)],check=True)
                dest.write_bytes(aligned.read_bytes())
            for cue in track["cues"]:
                for key in ("t0","t1"):
                    cue[key] = round(cue[key]/ratio,2)
        results[chapter["id"]] = {
            "duration": built["duration"],
            "cues": built["cues"],
            "femaleCues": track["cues"],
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
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=[ch["id"] for ch in CHAPTERS])
    asyncio.run(main(parser.parse_args().only))
