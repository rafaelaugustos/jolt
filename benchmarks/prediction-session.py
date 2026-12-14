"""Run the guided touch prediction session on a physical phone and collect its files.

The person holding the phone follows the instructions in the app; this script starts the
session, records the screen during its last part on Android (with the system touch
indicator on, restored afterwards), waits for the session to finish and copies the traces.

  python3 benchmarks/prediction-session.py android SERIAL OUT [APP_ID] [--inject JAR]
  python3 benchmarks/prediction-session.py ios UDID OUT [APP_ID]

Then summarize with `python3 benchmarks/prediction-session-summary.py OUT/prediction-session`.
The app ID defaults to org.nativescript.jolt.benchmark. On Android, `--inject JAR` (from
benchmarks/gesture-input/build.py) plays every pass with injected touches instead of a
hand, for testing the session or comparing both states over identical paths; injected
events bypass the digitizer and are not real-finger evidence.
"""

import json
import re
import shutil
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET
from pathlib import Path

EXERCISES = ["line", "shake", "circle", "stop"]
DEMOS = ["shake", "shake", "circle", "circle"]


def driver(adb, jar):
    """Taps through the session and injects each exercise's passes from the card's center."""
    run = lambda *args: subprocess.run(
        [*adb, *args], capture_output=True, text=True, check=True
    ).stdout
    density = int(re.findall(r"\d+", run("shell", "wm", "density"))[-1]) / 160
    run("push", jar, "/data/local/tmp/jolt-gesture-input.jar")

    def find(**match):
        run("shell", "uiautomator", "dump", "/data/local/tmp/jolt-session.xml")
        root = ET.fromstring(run("shell", "cat", "/data/local/tmp/jolt-session.xml"))
        for node in root.iter("node"):
            if all(node.get(key) == value for key, value in match.items()):
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
                return (x1 + x2) // 2, (y1 + y2) // 2
        return None

    def tap(text):
        for _ in range(20):
            point = find(text=text)
            if point:
                run("shell", "input", "tap", *map(str, point))
                time.sleep(1.5)
                return
            time.sleep(1)
        raise AssertionError(f"Missing button {text}")

    def inject(name, count):
        card = find(**{"resource-id": "Prediction card"})
        run(
            "shell", "CLASSPATH=/data/local/tmp/jolt-gesture-input.jar", "app_process",
            "/system/bin", "NativeGestureInput", *map(str, card), "session", str(density),
            name, str(count),
        )

    tap("Start")
    for index, name in enumerate(EXERCISES):
        tap("Continue")
        inject(name, 12)
        following = "Continue" if index + 1 < len(EXERCISES) else "Start recording"
        for _ in range(4):
            if find(text=following):
                break
            inject(name, 1)
    tap("Start recording")
    for name in DEMOS:
        inject(name, 1)


def android(serial, output, app, jar=None):
    adb = ["adb", "-s", serial]
    run = lambda *args: subprocess.run(
        [*adb, *args], capture_output=True, text=True, check=True
    ).stdout.strip()
    touches = run("shell", "settings", "get", "system", "show_touches")
    restore = (
        ["shell", "settings", "delete", "system", "show_touches"]
        if touches in ("", "null")
        else ["shell", "settings", "put", "system", "show_touches", touches]
    )
    label = time.strftime("session-%Y%m%d-%H%M%S")
    run("logcat", "-c")
    run("shell", "am", "force-stop", app)
    run(
        "shell", "am", "start", "-W", "-n", f"{app}/com.tns.NativeScriptActivity",
        "--es", "prediction-session", "true", "--es", "lab-run", label,
    )
    log = subprocess.Popen(
        [*adb, "logcat", "-v", "raw", "-s", "JoltDeviceLab:I"],
        stdout=subprocess.PIPE, text=True,
    )
    recorder = None
    remote = "/sdcard/jolt-prediction-demo.mp4"
    try:
        for line in log.stdout:
            line = line.strip()
            if line:
                print(time.strftime("%H:%M:%S"), line, flush=True)
            if line == "session-ready" and jar:
                threading.Thread(target=driver, args=(adb, jar), daemon=True).start()
            if line == "record-start" and recorder is None:
                run("shell", "settings", "put", "system", "show_touches", "1")
                recorder = subprocess.Popen(
                    [*adb, "shell", "screenrecord", "--bit-rate", "16000000",
                     "--time-limit", "180", remote]
                )
            elif line == "record-stop" and recorder is not None:
                run("shell", "pkill", "-INT", "screenrecord")
                recorder.wait(timeout=20)
                time.sleep(1)
                run("pull", remote, str(output / "prediction-demo-android.mp4"))
                run("shell", "rm", "-f", remote)
                run(*restore)
            elif line == "session-done":
                break
    finally:
        log.terminate()
        if recorder is not None and recorder.poll() is None:
            subprocess.run([*adb, "shell", "pkill", "-INT", "screenrecord"])
        subprocess.run([*adb, *restore])
    folder = output / "prediction-session"
    if folder.exists():
        shutil.rmtree(folder)
    run("pull", f"/sdcard/Documents/jolt-device-lab/{label}/prediction-session", str(output))
    return folder


def ios(udid, output, app):
    device = ["xcrun", "devicectl", "device"]
    launched = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() - 5))
    subprocess.run(
        [*device, "process", "launch", "--device", udid, "--terminate-existing",
         app, "--prediction-session"],
        check=True, capture_output=True,
    )
    folder = output / "prediction-session"
    folder.mkdir(parents=True, exist_ok=True)
    manifest = folder / "session.json"
    copy = lambda source, destination: subprocess.run(
        [*device, "copy", "from", "--device", udid, "--domain-type", "appDataContainer",
         "--domain-identifier", app, "--source", source, "--destination", str(destination)],
        capture_output=True, text=True,
    )
    print("Waiting for the session to finish on the iPhone…", flush=True)
    while True:
        time.sleep(15)
        if copy("Documents/prediction-session/session.json", manifest).returncode:
            continue
        state = json.loads(manifest.read_text())
        if state["started"] < launched:
            continue
        print(time.strftime("%H:%M:%S"), f"{len(state['blocks'])} blocks saved", flush=True)
        if state.get("complete"):
            break
    for block in state["blocks"]:
        copy(f"Documents/prediction-session/{block['file']}", folder / block["file"])
    copy("Documents/prediction-session/prediction-demo-ios.mp4", output / "prediction-demo-ios.mp4")
    return folder


def main(arguments):
    jar = None
    if "--inject" in arguments:
        index = arguments.index("--inject")
        jar = arguments[index + 1]
        arguments = arguments[:index] + arguments[index + 2 :]
    if len(arguments) < 3 or arguments[0] not in ("android", "ios"):
        sys.exit(__doc__)
    platform, device, output = arguments[:3]
    app = arguments[3] if len(arguments) > 3 else "org.nativescript.jolt.benchmark"
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    if platform == "android":
        folder = android(device, output, app, jar)
    else:
        folder = ios(device, output, app)
    print(f"Saved {folder}")


if __name__ == "__main__":
    main(sys.argv[1:])
