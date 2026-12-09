"""Record an installed Kinetic Press app using OS input. Requires Pillow and ffmpeg."""

import argparse
import io
import json
import re
import signal
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("platform", choices=["ios", "android"])
parser.add_argument("renderer", choices=["react", "vue"])
parser.add_argument("device")
parser.add_argument("output", type=Path)
parser.add_argument("--xctestrun", type=Path)
args = parser.parse_args()
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
app = "org.rafaelaugusto.kineticpress." + args.renderer
ios = args.platform == "ios"
emulator = not ios and args.device.startswith("emulator-")
bridge = Path("/tmp") / ("kinetic-press-" + args.device)
raw = out / "raw.mp4"
adb = ["adb", "-s", args.device]
sim = ["xcrun", "simctl"]
events = []


def run(command):
    return subprocess.check_output(command, stderr=subprocess.PIPE)


def android(*cmd):
    return run(adb + list(cmd)).decode()


def wait_for(condition, description, timeout=20):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        result = condition()
        if result:
            return result
        time.sleep(0.07)
    raise RuntimeError("Timed out waiting for " + description)


def native_labels():
    android("shell", "uiautomator", "dump", "/sdcard/kinetic-press-ui.xml")
    tree = ET.fromstring(android("shell", "cat", "/sdcard/kinetic-press-ui.xml"))
    labels = {}
    for node in tree.iter("node"):
        left, top, right, bottom = map(int, re.findall(r"-?\d+", node.get("bounds")))
        for key in ("text", "content-desc"):
            name = node.get(key)
            if name:
                labels[name] = (str((left + right) // 2), str((top + bottom) // 2))
    return labels


def screenshot():
    if ios or emulator:
        probe = out / ("probe.jpg" if ios else "probe.png")
        if ios:
            run(sim + ["io", args.device, "screenshot", "--type=jpeg", str(probe)])
        else:
            android("emu", "screenrecord", "screenshot", str(probe))
        with Image.open(probe) as frame:
            return frame.convert("RGB")
    command = adb + ["exec-out", "screencap", "-p"]
    return Image.open(io.BytesIO(run(command))).convert("RGB")


def has_print(color):
    sample = screenshot().resize((35, 70))
    count = sum(
        count
        for count, pixel in sample.getcolors(35 * 70)
        if max(abs(a - b) for a, b in zip(pixel, color)) < 15
    )
    return count > 35 * 70 * 0.17


def source_tap(point):
    android("shell", "input", "tap", *point)


def find_control(labels, names):
    for name in names:
        if name in labels:
            return labels[name]
    raise RuntimeError("Could not find " + str(names) + " in " + str(list(labels)))


def calibrate_android():
    android("shell", "am", "force-stop", app)
    android("shell", "am", "start", "-W", "-n", app + "/.MainActivity")
    wait_for(lambda: has_print((248, 115, 78)), "first print")
    labels = native_labels()
    points = {
        "next": find_control(labels, ["Next print"]),
        "transport": find_control(labels, ["Pause", "Replay", "Play"]),
        "notes": find_control(labels, ["Notes ↗", "Print notes"]),
    }
    source_tap(points["notes"])
    labels = native_labels()
    points.update(
        close=find_control(labels, ["Back to print"]),
        reduce=find_control(labels, ["Reduce motion"]),
    )
    source_tap(points["close"])
    android("shell", "am", "force-stop", app)
    android("shell", "input", "keyevent", "KEYCODE_HOME")
    return points


def atomic(path, data=""):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(data)
    tmp.replace(path)


def ios_step(step, command):
    atomic(bridge / ("step-" + str(step)), command)
    if command != "end":
        wait_for(
            lambda: (bridge / ("ack-" + str(step))).exists(),
            command + " acknowledgement",
            4,
        )


runner = recorder = log = None
emulator_recording = False
remote = "/sdcard/kinetic-press-" + args.renderer + ".mp4"
started = time.monotonic()
try:
    if ios:
        if not args.xctestrun:
            parser.error("--xctestrun is required for iOS")
        bridge.mkdir(exist_ok=True)
        for pattern in ("step-*", "ack-*", "ready", "record"):
            for marker in bridge.glob(pattern):
                marker.unlink()
        atomic(bridge / "record")
        log = (out / "xctest.log").open("w")
        runner = subprocess.Popen(
            [
                "xcodebuild",
                "test-without-building",
                "-xctestrun",
                str(args.xctestrun.resolve()),
                "-destination",
                "id=" + args.device,
                "-parallel-testing-enabled",
                "NO",
                "-collect-test-diagnostics",
                "never",
                "-only-testing:DocsTests/KineticPressTests/test"
                + args.renderer.title(),
            ],
            stdout=log,
            stderr=subprocess.STDOUT,
        )

        def ready():
            if runner.poll() is not None:
                raise RuntimeError("Calibration failed; see " + str(out / "xctest.log"))
            return (bridge / "ready").exists()

        wait_for(ready, "calibration", 100)
        recorder = subprocess.Popen(
            sim
            + ["io", args.device, "recordVideo", "--codec=h264", "--force", str(raw)],
            stderr=log,
        )
    else:
        points = calibrate_android()
        if emulator:
            response = android(
                "emu",
                "screenrecord",
                "start",
                "--fps",
                "30",
                "--size",
                "864x1920",
                "--bit-rate",
                "8M",
                "--time-limit",
                "75",
                str(out / "device.webm"),
            )
            if "KO" in response:
                raise RuntimeError(response)
            emulator_recording = True
        else:
            if subprocess.run(
                adb + ["shell", "pidof", "screenrecord"], capture_output=True
            ).stdout.strip():
                raise RuntimeError(
                    "A screen recording is already active on this emulator."
                )
            recorder = subprocess.Popen(
                adb
                + [
                    "shell",
                    "screenrecord",
                    "--size",
                    "864x1920",
                    "--bit-rate",
                    "10000000",
                    "--time-limit",
                    "38",
                    remote,
                ]
            )
    time.sleep(1.6)
    started = time.monotonic()
    if ios:
        run(sim + ["launch", args.device, app])
    else:
        android("shell", "am", "start", "-n", app + "/.MainActivity")
    # A previous Android task or a cached launch preview may show another print.
    wait_for(lambda: has_print((25, 27, 25)), "opening screen")
    wait_for(lambda: has_print((248, 115, 78)), "cold-launch gallery")
    gallery = time.monotonic()
    actions = [
        (0.95, "transport"),
        (1.9, "transport"),
        (3.45, "next"),
        (5.8, "notes"),
        (8.15, "close"),
        (10.05, "next"),
        (13.1, "notes"),
        (14.4, "reduce"),
        (15.45, "close"),
        (17, "next"),
    ]
    for i, (offset, action) in enumerate(actions):
        time.sleep(max(0, gallery + offset - time.monotonic()))
        actual = time.monotonic() - gallery
        if ios:
            ios_step(i, action)
        else:
            source_tap(points[action])
        events.append({"action": action, "secondsAfterGallery": round(actual, 3)})
    time.sleep(1.35)
    if ios:
        ios_step(len(actions), "end")
    else:
        labels = native_labels()
        assert "Sunsplice" in labels and any(
            k in labels for k in ("Replay", "Pause")
        ), labels.keys()
    (out / "events.json").write_text(
        json.dumps(
            {
                "renderer": args.renderer,
                "platform": args.platform,
                "coldLaunchToGallery": round(gallery - started, 3),
                "inputs": events,
            },
            indent=2,
        )
        + "\n"
    )
finally:
    if emulator_recording:
        android("emu", "screenrecord", "stop")
        video = out / "device.webm"

        def valid_video():
            return (
                subprocess.run(
                    [
                        "ffprobe",
                        "-v",
                        "error",
                        "-show_entries",
                        "stream=codec_name",
                        str(video),
                    ],
                    capture_output=True,
                ).returncode
                == 0
            )

        wait_for(valid_video, "emulator recording", 10)
        subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-i",
                str(video),
                "-an",
                "-c:v",
                "libx264",
                "-threads",
                "3",
                "-crf",
                "17",
                "-preset",
                "veryfast",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                str(raw),
            ],
            check=True,
        )
    if recorder:
        if ios:
            recorder.send_signal(signal.SIGINT)
        elif recorder.poll() is None:
            pids = android("shell", "pidof", "screenrecord").strip().split()
            if len(pids) == 1:
                android("shell", "kill", "-2", pids[0])
        recorder.wait(timeout=30)
        if not ios:
            android("pull", remote, str(raw))
    if runner:
        if not (bridge / ("step-" + str(len(events)))).exists():
            atomic(bridge / ("step-" + str(len(events))), "end")
        try:
            code = runner.wait(timeout=35)
        except subprocess.TimeoutExpired:
            runner.terminate()
            runner.wait(timeout=10)
            raise
        (bridge / "record").unlink(missing_ok=True)
        if code:
            raise RuntimeError("iOS tap test failed; see " + str(out / "xctest.log"))
    if log:
        log.close()
print(raw)
