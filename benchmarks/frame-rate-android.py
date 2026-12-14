"""Frame-rate lab on a physical Android phone.

  python3 benchmarks/frame-rate-android.py check SERIAL OUT [APP_ID] [LOOPS]
      For each policy: opens the lab, reads the active display mode from SurfaceFlinger,
      counts the frames the app drew in 10 s (gfxinfo framestats), reads the rate each
      loop asked for from the screen, and records 10 s of the screen at its own rate.
  python3 benchmarks/frame-rate-android.py power SERIAL [APP_ID] [LAB ARGUMENTS...]
      Opens the lab in power-run mode. Unplug the phone and tap Start on it; the app
      samples the fuel gauge and its frames by itself.
  python3 benchmarks/frame-rate-android.py pull SERIAL OUT
      After the run, with the phone plugged in again: copies Documents/jolt-device-lab,
      where each run has its own folder.

The app ID defaults to org.nativescript.jolt.benchmark.
"""

import json
import re
import subprocess
import sys
import time
from pathlib import Path


def adb(serial, *args, check=True):
    return subprocess.run(
        ["adb", "-s", serial, *args], capture_output=True, text=True, check=check
    ).stdout


def launch(serial, app, *extras):
    adb(serial, "logcat", "-c", check=False)
    adb(serial, "shell", "am", "force-stop", app)
    adb(
        serial, "shell", "am", "start", "-W", "-n", f"{app}/com.tns.NativeScriptActivity",
        "--es", "frame-rate-lab", "true", *extras,
    )


def frames(serial, app, seconds):
    adb(serial, "shell", "dumpsys", "gfxinfo", app, "reset")
    time.sleep(seconds)
    text = adb(serial, "shell", "dumpsys", "gfxinfo", app)
    total = int(re.search(r"Total frames rendered: (\d+)", text).group(1))
    return {"frames": total, "perSecond": round(total / seconds, 1)}


def requested(serial):
    lines = adb(serial, "logcat", "-d", "-v", "raw", "-s", "JoltDeviceLab:I").splitlines()
    found = [line for line in lines if line.startswith("frame-rate ")]
    return dict(item.split("=", 1) for item in found[-1].split()[2:]) if found else {}


def display(serial, app):
    text = adb(serial, "shell", "dumpsys", "SurfaceFlinger")
    mode = re.search(r"activeMode=\{[^}]*vsyncRate=([\d.]+) Hz", text)
    vote = re.search(re.escape(app) + r"/\S+ requestedFrameRate: \{([^}]*)\}", text)
    return float(mode.group(1)) if mode else None, vote.group(1) if vote else None


def check(serial, output, app, loops=None):
    output.mkdir(parents=True, exist_ok=True)
    report = {
        "fingerprint": adb(serial, "shell", "getprop", "ro.build.fingerprint").strip(),
        "sdk": adb(serial, "shell", "getprop", "ro.build.version.sdk").strip(),
        "policies": {},
    }
    for policy in ("maximum", "motion"):
        launch(serial, app, "--es", "frame-rate", policy, *(["--es", "loops", loops] if loops else []))
        time.sleep(6)
        modes = []
        result = {"requested": requested(serial)}
        result["frames"] = frames(serial, app, 10)
        votes = set()
        for _ in range(5):
            mode, vote = display(serial, app)
            modes.append(mode)
            votes.add(vote)
            time.sleep(0.5)
        result["displayHz"] = modes
        result["layerVote"] = sorted(str(vote) for vote in votes)
        remote = f"/sdcard/jolt-frame-rate-{policy}.mp4"
        adb(serial, "shell", "screenrecord", "--time-limit", "10", "--bit-rate", "20000000", remote)
        name = f"frame-rate-{policy}{'-' + loops.replace(',', '-') if loops else ''}-android.mp4"
        adb(serial, "pull", remote, str(output / name))
        adb(serial, "shell", "rm", "-f", remote)
        report["policies"][policy] = result
        print(policy, json.dumps(result), flush=True)
    adb(serial, "shell", "am", "force-stop", app)
    report["loops"] = loops or "all"
    (output / f"check{'-' + loops.replace(',', '-') if loops else ''}.json").write_text(
        json.dumps(report, indent=2) + "\n"
    )


def main(arguments):
    if len(arguments) < 2 or arguments[0] not in ("check", "power", "pull"):
        sys.exit(__doc__)
    command, serial = arguments[:2]
    if command == "power":
        app = arguments[2] if len(arguments) > 2 else "org.nativescript.jolt.benchmark"
        label = time.strftime("power-%Y%m%d-%H%M%S")
        extras = ["--es", "power-run", "true", "--es", "lab-run", label]
        for argument in arguments[3:]:
            name, _, value = argument.lstrip("-").partition("=")
            extras += ["--es", name, value]
        launch(serial, app, *extras)
        print(f"Run {label}. Unplug the phone, then tap Start on it.")
        return
    output = Path(arguments[2])
    app = arguments[3] if len(arguments) > 3 else "org.nativescript.jolt.benchmark"
    if command == "check":
        return check(serial, output, app, arguments[4] if len(arguments) > 4 else None)
    output.mkdir(parents=True, exist_ok=True)
    adb(serial, "pull", "/sdcard/Documents/jolt-device-lab", str(output))
    print(f"Saved {output / 'jolt-device-lab'}")


if __name__ == "__main__":
    main(sys.argv[1:])
