"""Exercise an installed NitroUI fixture through Android input and its accessibility tree."""

import argparse
import re
import subprocess
import time
import xml.etree.ElementTree as ET


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("host", choices=["react", "vue"])
parser.add_argument("serial")
args = parser.parse_args()
app = "org.rafaelaugusto.jolt.nitro." + args.host


def adb(*command):
    return subprocess.check_output(["adb", "-s", args.serial, *command], text=True)


def controls(label):
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        adb("shell", "uiautomator", "dump", "/sdcard/jolt-nitro.xml")
        tree = ET.fromstring(adb("shell", "cat", "/sdcard/jolt-nitro.xml"))
        found = {}
        for node in tree.iter("node"):
            name = node.get("content-desc") or node.get("text")
            if name in {"Send right", "Catch left", "Remove tile", "Restore tile"}:
                left, top, right, bottom = map(int, re.findall(r"-?\d+", node.get("bounds")))
                found[name] = (str((left + right) // 2), str((top + bottom) // 2))
        if label in found:
            return found
    raise AssertionError(f"Timed out waiting for {label}")


def tap(point):
    adb("shell", "input", "tap", *point)


adb("shell", "am", "force-stop", app)
adb("shell", "am", "start", "-W", "-n", app + "/.MainActivity")
mounted = controls("Remove tile")
tap(mounted["Send right"])
time.sleep(0.12)
tap(mounted["Catch left"])
time.sleep(1.8)
tap(mounted["Send right"])
time.sleep(0.15)
tap(mounted["Remove tile"])
unmounted = controls("Restore tile")
tap(unmounted["Restore tile"])
mounted = controls("Remove tile")
tap(mounted["Send right"])
time.sleep(1.8)

pid = adb("shell", "pidof", app).strip()
log = adb("logcat", "--pid", pid, "-d")
events = [line[line.index("jolt:nitro:"):] for line in log.splitlines() if "jolt:nitro:" in line]
ends = [line for line in events if line.startswith("jolt:nitro:end ")]
positions = [float(line.split()[-1]) for line in events if line.startswith("jolt:nitro:travel left ")]
assert any(0 < position < 170 for position in positions), events
assert ends == ["jolt:nitro:end " + value for value in ("false", "true", "false", "true")], events
pulses = [line for line in events if line.startswith("jolt:nitro:pulse ")]
assert pulses[0] == pulses[-1] == "jolt:nitro:pulse true true", events
assert len(pulses) == 3 and "false" in pulses[1], events
print("\n".join(events))
