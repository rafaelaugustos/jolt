"""Run the iOS (C) and Android (Java) interaction executors against the TypeScript one.

Requires `npm run build` first: the reference compiles each graph with dist/core. Every
scripted session feeds the same input and frame times to the three executors and compares
each frame. Events are the only output an executor hands to JavaScript, so the per-frame
event counts below are the "no callback per frame" evidence for the four acceptance graphs.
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
    lines = ["c 0 1", "b 0"]
    for _ in range(steps):
        lines.append(f"m 0 {dx} {dy} {speed if dx else 0} {speed if dy else 0}")
        lines.append(f"s {frame}")
    return lines


def settle(frames=240, frame=FRAME):
    return [f"s {frame}"] * frames


SESSIONS = {
    "drag-snap": ("drag-snap.json", "card", {"width": 300}, [
        *drag(30, dx=6, speed=360),
        "e 0 900 0 0", *settle(),
        *drag(10, dx=-12, speed=-720, frame=1 / 120), "e 0 -2400 0 0", *settle(6),
        "c 0 1", "s 0.016666666666666666", "c 0 0", *settle(),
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
        for frames, _ in counted.values():
            self.assertGreater(frames, 200)

    def test_sheet_reports_expanded_then_dismiss(self):
        events = [[float(value) for value in line[1:]] for line in self.events("sheet")]
        self.assertEqual([line[0] for line in events], [1, 0])
        self.assertEqual(events[1][1], 640)

    def test_swipe_dismisses_only_the_fast_swipe(self):
        events = [[float(value) for value in line[1:]] for line in self.events("swipe")]
        self.assertEqual(events, [[0, 360]])

    def test_release_velocity_reaches_the_spring(self):
        reference = self.traces["drag-snap"][0]
        released = next(i for i, line in enumerate(reference) if line[0] == "S" and float(line[3]) > 180)
        self.assertGreater(float(reference[released][4]), 0)


if __name__ == "__main__":
    unittest.main()
