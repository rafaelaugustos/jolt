"""Compose actual React and Vue screen recordings at normal speed. Requires Pillow, NumPy and ffmpeg."""

import argparse
import hashlib
import json
import subprocess
import tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "captures",
    type=Path,
    help="Parent of ios/react, ios/vue, android/react and android/vue",
)
parser.add_argument("output", type=Path)
args = parser.parse_args()
fonts = Path(__file__).resolve().parents[3] / "examples/kinetic-press/fonts"
width, height, screen = 1280, 1440, 500
left, right, screen_y = 101, 679, 193
rate = 30


def ffmpeg(*cmd):
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *map(str, cmd)],
        check=True,
    )


def marks(path):
    pixels = subprocess.check_output(
        [
            "ffmpeg",
            "-hide_banner",
            "-loglevel",
            "error",
            "-i",
            str(path),
            "-vf",
            "fps=30,scale=42:94",
            "-f",
            "rawvideo",
            "-pix_fmt",
            "rgb24",
            "-",
        ]
    )
    frames = (
        np.frombuffer(pixels, dtype=np.uint8).reshape(-1, 94, 42, 3).astype(np.int16)
    )

    def proportion(rgb, tolerance):
        return (np.abs(frames - np.array(rgb)).max(axis=3) < tolerance).mean(
            axis=(1, 2)
        )

    def onset(mask, after=0, hold=3):
        for i in range(max(0, int(after * rate)), len(mask) - hold + 1):
            if mask[i : i + hold].all():
                return i / rate
        raise ValueError("Scene missing from " + str(path))

    red = proportion([248, 115, 78], 21)
    brand = onset((proportion([25, 27, 25], 15) > 0.70) & (red > 0.001))
    solar = onset(red > 0.16, brand)
    tide = onset(proportion([38, 79, 175], 20) > 0.16, solar + 1)
    bloom = onset(proportion([57, 44, 69], 18) > 0.16, tide + 2)
    # simctl can finish with a single presented frame when reduced motion settles.
    restored = onset(red > 0.16, bloom + 2, hold=1)
    assert brand < solar < tide < bloom < restored
    assert 1 < solar - brand < 6
    return {
        "intro": brand,
        "sun": solar,
        "tide": tide,
        "bloom": bloom,
        "restored": restored,
        "end": len(frames) / rate,
    }


def font(filename, size):
    return ImageFont.truetype(str(fonts / filename), size)


display = lambda size: font("ArchivoBlack-Regular.ttf", size)
mono = lambda size: font("SpaceMono-Regular.ttf", size)


def matte(platform, dest):
    ground, ink, muted, line = "#e9e5d9", "#20231f", "#54594f", "#b9b9a9"
    image = Image.new("RGB", (width, height), ground)
    d = ImageDraw.Draw(image)
    d.text((left, 31), "Kinetic Press", fill=ink, font=display(53))
    device = "iPhone 17 Pro simulator" if platform == "ios" else "Pixel 6 emulator"
    system = "iOS 27.0" if platform == "ios" else "Android 15"
    d.text((width - left, 44), system, anchor="ra", fill=ink, font=display(24))
    d.text((width - left, 82), device, anchor="ra", fill=muted, font=mono(17))
    d.line((left, 121, width - left, 121), fill=line, width=2)
    for x, label, detail in [
        (left, "React", "NitroUI SDK 0.4.0"),
        (right, "Vue", "NitroUI Vue 0.4.0"),
    ]:
        d.text((x, 141), label, fill=ink, font=display(29))
        d.text((x + screen, 152), detail, anchor="ra", fill=muted, font=mono(16))
    d.line((left, 1340, width - left, 1340), fill=line, width=2)
    d.text((left, 1360), "Jolt Nitro   /   0.1.0-beta.1", fill=ink, font=mono(20))
    d.text(
        (width - left, 1361),
        "Native playback   /   1×",
        anchor="ra",
        fill=muted,
        font=mono(19),
    )
    image.save(dest)


def render(temp, platform, inputs, starts, duration, n):
    destination = temp / ("shot-%02d.mp4" % n)
    lengths = [
        float(
            subprocess.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-select_streams",
                    "v:0",
                    "-show_entries",
                    "stream=duration",
                    "-of",
                    "csv=p=0",
                    str(path),
                ]
            )
        )
        for path in inputs
    ]
    duration = min(
        duration, *(length - start for length, start in zip(lengths, starts))
    )
    assert duration > 0.5
    branches = "".join(
        "[%d:v]fps=30,scale=%d:-2:flags=lanczos,setsar=1,setpts=PTS-STARTPTS[%s];"
        % (i + 1, screen, label)
        for i, label in enumerate(["l", "r"])
    )
    overlay = f"[0:v][l]overlay={left}:{screen_y}[pair];[pair][r]overlay={right}:{screen_y},format=yuv420p[out]"
    ffmpeg(
        "-loop",
        "1",
        "-framerate",
        rate,
        "-i",
        temp / (platform + ".png"),
        "-ss",
        starts[0],
        "-i",
        inputs[0],
        "-ss",
        starts[1],
        "-i",
        inputs[1],
        "-filter_complex",
        branches + overlay,
        "-map",
        "[out]",
        "-t",
        duration,
        "-an",
        "-c:v",
        "libx264",
        "-threads",
        "4",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        destination,
    )
    return destination


args.output.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as work:
    temp = Path(work)
    shots = []
    for platform in ["ios", "android"]:
        dirs = [args.captures / platform / renderer for renderer in ("react", "vue")]
        raw = [d / "raw.mp4" for d in dirs]
        assert (
            hashlib.sha256(raw[0].read_bytes()).digest()
            != hashlib.sha256(raw[1].read_bytes()).digest()
        )
        for d, renderer in zip(dirs, ["react", "vue"]):
            info = json.loads((d / "events.json").read_text())
            assert (
                info["renderer"] == renderer
                and info["platform"] == platform
                and len(info["inputs"]) == 10
            )
        cues = [marks(p) for p in raw]
        print(platform, json.dumps(cues), flush=True)
        matte(platform, temp / (platform + ".png"))

        def pair(key, padding=0):
            return [max(0, round((c[key] - padding) * rate) / rate) for c in cues]

        # Align the start of each shot by actual printed ink. No footage is retimed.
        intro_duration = (
            min(c["tide"] - c["intro"] - 0.22 for c in cues)
            if platform == "ios"
            else min(c["sun"] - c["intro"] + 1.48 for c in cues)
        )
        shots.append(
            render(temp, platform, raw, pair("intro", 0.18), intro_duration, len(shots))
        )
        wave_duration = (
            min(c["bloom"] - c["tide"] - 0.05 for c in cues)
            if platform == "ios"
            else 2.0
        )
        shots.append(
            render(temp, platform, raw, pair("tide", 0.22), wave_duration, len(shots))
        )
        bloom_duration = (
            2.85
            if platform == "ios"
            else min(c["restored"] - c["bloom"] + 1.0 for c in cues)
        )
        shots.append(
            render(temp, platform, raw, pair("bloom", 0.22), bloom_duration, len(shots))
        )
    playlist = temp / "shots.txt"
    playlist.write_text("".join("file '" + p.name + "'\n" for p in shots))
    ffmpeg(
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        playlist,
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        args.output,
    )
