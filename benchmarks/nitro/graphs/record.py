"""Drive and record an installed NitroUI interaction graph fixture with OS input.

iOS runs GraphsUITests through an xctestrun and records the simulator display between its
ready and done markers. Android sends adb motion events and checks the native labels; a
take whose injected flick stalls (VelocityTracker reports no velocity after a 40 ms pause) is
retried from a fresh launch, up to --takes times. Flicks travel far enough to settle by
distance when a loaded host delays the injected events.
"""

import argparse
import re
import shutil
import signal
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("platform", choices=["ios", "android"])
parser.add_argument("renderer", choices=["react", "vue"])
parser.add_argument("device")
parser.add_argument("output", type=Path)
parser.add_argument("--xctestrun", type=Path)
parser.add_argument("--takes", type=int, default=3)
args = parser.parse_args()
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
package = "org.rafaelaugusto.jolt.graphs." + args.renderer
title = "JOLT · NITROUI " + args.renderer.upper()


def ios():
    if not args.xctestrun:
        raise SystemExit("Pass --xctestrun from the generated DocsTests build.")
    bridge = Path("/tmp") / ("jolt-nitro-record-" + args.device)
    shutil.rmtree(bridge, ignore_errors=True)
    bridge.mkdir()
    raw = out / "raw.mov"
    test = subprocess.Popen(
        ["xcrun", "xcodebuild", "test-without-building", "-xctestrun", str(args.xctestrun),
         "-destination", "id=" + args.device, "-parallel-testing-enabled", "NO",
         "-only-testing:DocsTests/GraphsUITests/test" + args.renderer.capitalize()],
        stdout=open(out / "test.log", "w"), stderr=subprocess.STDOUT)
    recorder = None
    try:
        while not (bridge / "ready").exists():
            if test.poll() is not None:
                raise SystemExit("The UI test ended before it was ready; see test.log.")
            time.sleep(0.05)
        recorder = subprocess.Popen(
            ["xcrun", "simctl", "io", args.device, "recordVideo", "--codec", "h264", "--force",
             str(raw)], stderr=subprocess.PIPE)
        time.sleep(0.8)
        (bridge / "started").touch()
        while not (bridge / "done").exists():
            if test.poll() is not None:
                break
            time.sleep(0.05)
        time.sleep(0.4)
    finally:
        if recorder:
            recorder.send_signal(signal.SIGINT)
            recorder.wait(timeout=30)
        test.wait(timeout=120)
        shutil.rmtree(bridge, ignore_errors=True)
    if test.returncode != 0:
        raise SystemExit("GraphsUITests failed; see " + str(out / "test.log"))
    return raw


def android():
    adb = ["adb", "-s", args.device]

    def command(*parts):
        return subprocess.check_output(adb + [str(p) for p in parts], text=True, timeout=30)

    def labels():
        command("shell", "uiautomator", "dump", "/sdcard/jolt-graphs.xml")
        root = ET.fromstring(command("shell", "cat", "/sdcard/jolt-graphs.xml"))
        found = {}
        for node in root.iter("node"):
            for key in ("text", "content-desc"):
                name = node.get(key)
                if name:
                    found[name] = tuple(map(int, re.findall(r"-?\d+", node.get("bounds"))))
        return found

    def center(box):
        left, top, right, bottom = box
        return round((left + right) / 2), round((top + bottom) / 2)

    def slow(x, y, dx, dy, steps=12, dwell=0.35):
        command("shell", "input", "motionevent", "DOWN", x, y)
        for i in range(1, steps + 1):
            command("shell", "input", "motionevent", "MOVE", round(x + dx * i / steps),
                    round(y + dy * i / steps))
        time.sleep(dwell)
        command("shell", "input", "motionevent", "UP", round(x + dx), round(y + dy))

    def flick(x, y, dx, dy, ms=160):
        command("shell", "input", "swipe", x, y, round(x + dx), round(y + dy), ms)

    def waits(label, timeout=4):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            if label in labels():
                return True
            time.sleep(0.2)
        return False

    density = int(re.search(r"\d+", command("shell", "wm", "density")).group()) / 160
    previous = command("shell", "settings", "get", "system", "show_touches").strip()
    remote = "/sdcard/jolt-graphs.mp4"
    raw = out / "raw.mp4"
    recorder = None
    try:
        command("shell", "settings", "put", "system", "show_touches", "1")
        command("shell", "am", "force-stop", package)
        command("shell", "am", "start", "-W", "-n", f"{package}/.MainActivity")
        found = {}
        for _ in range(40):
            time.sleep(0.5)
            try:
                found = labels()
            except (subprocess.CalledProcessError, ET.ParseError):
                continue
            if title in found and "Sheet" in found:
                break
        for name in ("Snap", "Hold", "Swipe me away", "Sheet"):
            assert name in found, found
        recorder = subprocess.Popen(adb + ["shell", "screenrecord", "--bit-rate", "8000000",
                                           "--time-limit", "120", remote])
        time.sleep(1.2)
        x, y = center(found["Snap"])
        slow(x, y, 100 * density, 0)
        time.sleep(1.2)
        middle = center(labels()["Snap"])
        assert abs(middle[0] - x - 118 * density) < 4 * density, (middle, x)
        flick(*middle, 70 * density, 0)
        time.sleep(1.4)
        end = center(labels()["Snap"])
        assert abs(end[0] - x - 236 * density) < 4 * density, (end, x)
        slow(*end, -230 * density, 0)
        time.sleep(1.2)
        assert abs(center(labels()["Snap"])[0] - x) < 4 * density
        hx, hy = center(found["Hold"])
        command("shell", "input", "swipe", hx, hy, hx, hy, 1200)
        time.sleep(0.9)
        row = found["Swipe me away"]
        rx, ry = row[0] + round(20 * density), center(row)[1]
        slow(rx, ry, 70 * density, 0)
        time.sleep(1.1)
        assert abs(labels()["Swipe me away"][0] - row[0]) < 4 * density
        flick(rx, ry, 140 * density, 0)
        assert waits("Row dismissed right")
        time.sleep(1.2)
        sheet = found["Sheet"]
        sx, sy = center(sheet)[0], sheet[1] - round(22 * density)
        slow(sx, sy, 0, -120 * density)
        assert waits("Sheet expanded")
        time.sleep(1.2)
        top = labels()["Sheet"][1] - round(22 * density)
        flick(sx, top, 0, 220 * density)
        assert waits("Sheet dismissed")
        time.sleep(1.6)
        final = next(name for name in labels() if name.startswith("Native frames"))
        print("Counter at the end:", final)
        assert final.endswith("JS events: 3"), final
        command("shell", "pkill", "-INT", "screenrecord")
        recorder.wait(timeout=40)
        time.sleep(1)
        command("pull", remote, raw)
    finally:
        if recorder and recorder.poll() is None:
            command("shell", "pkill", "-INT", "screenrecord")
            recorder.wait(timeout=40)
        if previous == "null":
            command("shell", "settings", "delete", "system", "show_touches")
        else:
            command("shell", "settings", "put", "system", "show_touches", previous)
    return raw


def takes():
    for take in range(1, args.takes + 1):
        try:
            return android()
        except AssertionError as error:
            print("Take %d failed: %r" % (take, error))
            if take == args.takes:
                raise


raw = ios() if args.platform == "ios" else takes()
final = out / ("nitro-graphs-%s-%s.mp4" % (args.renderer, args.platform))
subprocess.check_call(
    ["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-vf", "scale=-2:900,fps=60", "-c:v",
     "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags",
     "+faststart", "-an", str(final)])
print(final)
