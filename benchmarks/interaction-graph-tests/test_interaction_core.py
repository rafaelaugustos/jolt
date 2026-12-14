"""Run the iOS (C) and Android (Java) interaction executors against the TypeScript one.

Requires `npm run build` first: the reference compiles each graph with dist/core. Every
scripted session feeds the same input and frame times to the three executors and compares
each frame. Events are the only output an executor hands to JavaScript, so the per-frame
event counts below are the "no callback per frame" evidence: for the drag, press, sheet and
swipe graphs, and for the controlled tabs (app-set targets, release and settle events), the
pinch and rotate cropper and the pointer-start divider of program format 2.
"""
import json
import math
import pathlib
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
HERE = ROOT / "benchmarks/interaction-graph-tests"
FIXTURES = ROOT / "test/fixtures/descriptions"
FRAME = 1 / 60


def drag(steps, dx=0, dy=0, speed=0, frame=FRAME):
    lines = ["c 0 1 0", "b 0"]
    for _ in range(steps):
        lines.append(f"m 0 {dx} {dy} {speed if dx else 0} {speed if dy else 0}")
        lines.append(f"s {frame}")
    return lines


def point(steps, x, y, dx=0, dy=0, speed=0, frame=FRAME):
    lines = [f"l 0 {x} {y}", "c 0 1 0", "s 0", "b 0"]
    for _ in range(steps):
        x, y = x + dx, y + dy
        lines += [f"l 0 {x} {y}", f"m 0 {dx} {dy} {speed if dx else 0} {speed if dy else 0}", f"s {frame}"]
    return lines


def gesture(input, command, steps, amount, speed, frame=FRAME):
    lines = [f"c {input} 1 0", f"b {input}"]
    for _ in range(steps):
        lines += [f"{command} {input} {amount} {speed}", f"s {frame}"]
    return lines


def settle(frames=240, frame=FRAME):
    return [f"s {frame}"] * frames


SESSIONS = {
    "drag-snap": ("drag-snap.json", "card", {"width": 300}, [
        *drag(30, dx=6, speed=360),
        "e 0 900 0 0", *settle(),
        *drag(10, dx=-12, speed=-720, frame=1 / 120), "e 0 -2400 0 0", *settle(6),
        "c 0 1 0", "s 0.016666666666666666", "c 0 0 0", *settle(),
        *drag(20, dx=-9), "e 0 0 0 0", *settle(),
        *drag(8, dx=20), "e 0 1500 0 1", *settle(),
        "s 0.1", "r 1", *drag(4, dx=50), "e 0 0 0 0", *settle(3),
    ]),
    "press": ("press.json", "button", {}, [
        "p 0 1", *settle(12), "p 0 0", *settle(4), "p 0 1", *settle(90), "p 0 0", *settle(),
        "p 0 1", "x", *settle(),
    ]),
    "sheet": ("bottom-sheet.json", "sheet", {"height": 640}, [
        *drag(11, dy=-30, speed=-1500), "e 0 0 -1500 0", *settle(),
        *drag(25, dy=22, speed=900), "e 0 0 900 0", *settle(),
        *drag(5, dy=-40), "x", *settle(),
    ]),
    "swipe": ("swipe-dismiss.json", "row", {"width": 360}, [
        *drag(12, dx=-4, speed=-240), "e 0 -240 0 0", *settle(),
        *drag(8, dx=9, speed=1100, frame=1 / 120), "e 0 1100 0 0", *settle(),
    ]),
    "tabs": ("tabs.json", "tabs", {"width": 300, "tabWidth": 80}, [
        *drag(20, dx=-9, speed=-540), "e 0 -540 0 0", *settle(),
        "t 0 -900 NaN 1", *settle(8), "s 0", "t 0 0 NaN 1", "s 0", *settle(),
        *drag(10, dx=-12, speed=-720), "e 0 -720 0 0", *settle(3), "t 0 0 NaN 1", *settle(),
        "t 0 -600 0 0", *settle(2), "t 0 5000 NaN 1", *settle(),
        *drag(6, dx=-15), "x", *settle(),
        "t 0 -300 NaN 1", *settle(6), "c 0 1 0", *settle(4), "c 0 0 0", *settle(),
        "t 0 -600 NaN 1", *settle(6), *drag(4, dx=10), "t 0 -900 1200 1", *settle(4), "e 0 0 0 0", *settle(),
    ]),
    "cropper": ("cropper.json", "cropper", {"width": 300, "height": 400}, [
        *point(20, 100, 120, dx=4, dy=-3, speed=240), "e 0 240 -180 0", *settle(),
        *gesture(1, "n", 20, 1.05, 2.4), "e 1 2.4 0 0", *settle(),
        *gesture(1, "n", 30, 1.08, 3), "e 1 0 0 0", *settle(),
        *gesture(2, "o", 15, 4, 240), "e 2 240 0 0", *settle(),
        "c 1 1 0", "c 2 1 0", "b 1", "b 2",
        *[line for _ in range(12) for line in ("n 1 0.97 -1.2", "o 2 -6 -360", f"s {FRAME}")],
        "e 1 -1.2 0 0", "e 2 -360 0 0", *settle(),
        *gesture(1, "n", 6, 1.1, 4), "x", *settle(),
    ]),
    "divider": ("divider.json", "compare", {"width": 300}, [
        "l 0 60 10", "c 0 1 0", *settle(3), "c 0 0 0", *settle(),
        *point(15, 200, 10, dx=6, speed=360), "e 0 360 0 0", *settle(),
        "l 0 20 10", "c 0 1 0", *settle(2), "c 0 0 1", *settle(),
        *point(10, 250, 10, dx=12, speed=720), "e 0 0 0 0", *settle(),
    ]),
}


def parse(output):
    return [line.split() for line in output.strip().splitlines()]


class InteractionExecutors(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not (ROOT / "dist/core/interaction-core.js").exists():
            raise unittest.SkipTest("Run npm run build first")
        cls.temp = tempfile.TemporaryDirectory(prefix="jolt-interaction-tests-")
        cls.path = pathlib.Path(cls.temp.name)
        subprocess.run(["cc", "-std=c11", "-O2", "-Wall", "-Wextra", "-Werror", "-I", str(ROOT / "platforms/ios/src"),
                        str(HERE / "trace.c"), "-lm", "-o", str(cls.path / "trace")], check=True)
        subprocess.run(["javac", "-d", str(cls.path),
                        str(ROOT / "platforms/android/java/org/rafaelaugusto/jolt/SpringState.java"),
                        str(ROOT / "platforms/android/java/org/rafaelaugusto/jolt/InteractionCore.java"),
                        str(HERE / "Trace.java")], check=True)
        cls.traces = {}
        for name, (fixture, interaction, parameters, script) in SESSIONS.items():
            commands = "\n".join(script) + "\n"
            reference = subprocess.run(["node", str(HERE / "reference.mjs"), str(FIXTURES / fixture), interaction,
                                        json.dumps(parameters)], input=commands, text=True, capture_output=True, check=True).stdout
            lines = parse(reference)
            packed = " ".join(lines[0][1:])
            native = packed + "\n" + commands
            c = subprocess.run([str(cls.path / "trace")], input=native, text=True, capture_output=True, check=True).stdout
            java = subprocess.run(["java", "-cp", str(cls.path), "org.rafaelaugusto.jolt.Trace"], input=native, text=True,
                                  capture_output=True, check=True).stdout
            cls.traces[name] = (lines[1:], parse(c), parse(java))

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def assertSame(self, name, expected, actual, platform):
        self.assertEqual(len(expected), len(actual), f"{name} {platform}: line count")
        for index, (left, right) in enumerate(zip(expected, actual)):
            self.assertEqual(left[0], right[0], f"{name} {platform} line {index}")
            self.assertEqual(len(left), len(right), f"{name} {platform} line {index}")
            start = 3 if left[0] == "S" else 1
            self.assertEqual(left[1:start], right[1:start], f"{name} {platform} line {index}")
            for a, b in zip(left[start:], right[start:]):
                a, b = float(a), float(b)
                self.assertTrue(math.isfinite(a) and math.isfinite(b))
                self.assertAlmostEqual(a, b, delta=1e-6 + abs(a) * 1e-9, msg=f"{name} {platform} line {index}")

    def test_ios_and_android_match_the_typescript_executor(self):
        for name, (reference, c, java) in self.traces.items():
            self.assertSame(name, reference, c, "iOS core")
            self.assertSame(name, reference, java, "Android core")

    def events(self, name):
        return [line for line in self.traces[name][0] if line[0] == "E"]

    def test_frames_hand_nothing_to_javascript_except_declared_events(self):
        counted = {}
        for name, (reference, _, _) in self.traces.items():
            frames = sum(1 for line in reference if line[0] == "S")
            events = sum((len(line) - 1) // 2 for line in reference if line[0] == "E")
            counted[name] = (frames, events)
        print("\nframes and events per session:", counted)
        self.assertEqual(counted["drag-snap"][1], 0)
        self.assertEqual(counted["press"][1], 0)
        self.assertEqual(counted["sheet"][1], 2)
        self.assertEqual(counted["swipe"][1], 1)
        for name in ("drag-snap", "press", "sheet", "swipe"):
            self.assertGreater(counted[name][0], 200)
        self.assertEqual(counted["tabs"][1], 10)
        self.assertEqual(counted["cropper"][1], 6)
        self.assertEqual(counted["divider"][1], 7)
        for name in ("tabs", "cropper", "divider"):
            self.assertGreater(counted[name][0], 900)

    def test_sheet_reports_expanded_then_dismiss(self):
        events = [[float(value) for value in line[1:]] for line in self.events("sheet")]
        self.assertEqual([line[0] for line in events], [1, 0])
        self.assertEqual(events[1][1], 640)

    def test_swipe_dismisses_only_the_fast_swipe(self):
        events = [[float(value) for value in line[1:]] for line in self.events("swipe")]
        self.assertEqual(events, [[0, 360]])

    def pairs(self, name):
        return [(int(line[i]), line[i + 1]) for line in (
            [float(value) for value in raw[1:]] for raw in self.traces[name][0] if raw[0] == "E"
        ) for i in range(0, len(line), 2)]

    def test_release_reports_the_chosen_stop_and_settle_fires_once_at_rest(self):
        events = self.pairs("tabs")
        changes = [value for event, value in events if event == 0]
        settles = [value for event, value in events if event == 1]
        self.assertEqual(changes, [-300, -300])
        self.assertEqual(settles, [-300, 0, 0, -600, 0, 0, -300, -900])
        reference = self.traces["tabs"][0]
        for index, line in enumerate(reference):
            if line[0] != "E":
                continue
            values = [float(value) for value in line[1:]]
            for event, value in zip(values[::2], values[1::2]):
                if event != 1:
                    continue
                frame = next(row for row in reference[index + 1:] if row[0] == "S")
                self.assertEqual(float(frame[3]), value)
                self.assertEqual(float(frame[4]), 0)

    def test_to_keeps_velocity_when_it_interrupts_a_moving_spring(self):
        reference = self.traces["tabs"][0]
        frames = [line for line in reference if line[0] == "S"]
        script = SESSIONS["tabs"][3]
        at = script.index("t 0 0 NaN 1")
        before = sum(1 for line in script[:at] if line.startswith("s "))
        moving = frames[before - 1]
        after = frames[before]
        self.assertNotEqual(float(moving[4]), 0)
        self.assertEqual(float(moving[4]), float(after[4]))
        self.assertEqual(float(moving[3]), float(after[3]))
        following = frames[before + 1]
        self.assertGreater(float(following[3]), float(after[3]) + float(after[4]) * FRAME - 10)

    def test_cropper_pinches_and_rotates_inside_its_rules(self):
        frames = [[float(value) for value in line[3:]] for line in self.traces["cropper"][0] if line[0] == "S"]
        scale = [frame[10] for frame in frames]
        angle = [frame[12] for frame in frames]
        self.assertGreater(max(scale), 4)
        self.assertEqual(scale[-1], 1)
        self.assertTrue(any(abs(value - 2.6533) < 0.001 for value in scale))
        self.assertEqual(angle[-1], -90)
        self.assertIn(180.0, angle)
        events = self.pairs("cropper")
        self.assertEqual([value for event, value in events if event == 1], [180, -90])
        zoomed = [value for event, value in events if event == 0]
        self.assertAlmostEqual(zoomed[0], 1.05 ** 20 + 2.4 * 0.998 / 0.002 / 1000, delta=0.01)
        self.assertEqual(zoomed[1:], [4, 1, 1])
        dot = [(frame[14], frame[16]) for frame in frames[:21]]
        self.assertEqual(dot[0], (90, 110))
        self.assertEqual(dot[20], (170, 50))

    def test_pointer_start_jumps_follows_and_returns_on_cancel(self):
        frames = [float(line[3]) for line in self.traces["divider"][0] if line[0] == "S"]
        self.assertEqual(frames[0], 60)
        events = self.pairs("divider")
        self.assertEqual([value for event, value in events if event == 0], [60, 290, 300])
        self.assertEqual([value for event, value in events if event == 1], [60, 290, 290, 300])
        self.assertIn(20.0, frames)
        self.assertLess(max(frames), 330)
        self.assertEqual(frames[-1], 300)

    def test_release_velocity_reaches_the_spring(self):
        reference = self.traces["drag-snap"][0]
        released = next(i for i, line in enumerate(reference) if line[0] == "S" and float(line[3]) > 180)
        self.assertGreater(float(reference[released][4]), 0)


if __name__ == "__main__":
    unittest.main()
