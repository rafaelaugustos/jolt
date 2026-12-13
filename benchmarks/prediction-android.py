"""Trace the demo's prediction lab with injected touch paths; pass SERIAL OUTPUT_DIR INPUT_JAR [ROUNDS].

Each round records the same paths with prediction off, then on, and pulls
prediction-off-N.json and prediction-on-N.json for benchmarks/prediction-summary.py.
Build the demo with JOLT_BENCHMARK=1 and INPUT_JAR with benchmarks/gesture-input/build.py.
"""
import pathlib
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = 'org.nativescript.jolt.benchmark'
PATHS = ['slow', 'medium', 'fast', 'zigzag', 'circle', 'settle']

serial, folder, jar = sys.argv[1:4]
rounds = int(sys.argv[4]) if len(sys.argv) > 4 else 2
output = pathlib.Path(folder).resolve()
output.mkdir(parents=True, exist_ok=True)


def adb(*args):
    return subprocess.check_output(['adb', '-s', serial, *map(str, args)], text=True)


def center(name):
    adb('shell', 'uiautomator', 'dump', '/data/local/tmp/jolt-prediction.xml')
    root = ET.fromstring(adb('shell', 'cat', '/data/local/tmp/jolt-prediction.xml'))
    for node in root.iter('node'):
        if node.get('text') == name:
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', node.get('bounds')))
            return (x1 + x2) // 2, (y1 + y2) // 2
    raise AssertionError('Missing control: ' + name)


def tap(name, delay=1.0):
    adb('shell', 'input', 'tap', *center(name))
    time.sleep(delay)


density = int(re.findall(r'\d+', adb('shell', 'wm', 'density'))[-1]) / 160
adb('push', jar, '/data/local/tmp/jolt-gesture-input.jar')
adb('shell', 'am', 'start', '-W', '-S', '-n', APP + '/com.tns.NativeScriptActivity', '--es', 'prediction-lab', 'true')
time.sleep(4)
card = center('Real touch')
take = 0
for _ in range(rounds):
    for mode in ('off', 'on'):
        if mode == 'on':
            tap('Prediction: off')
        tap('Record trace')
        adb('shell', 'CLASSPATH=/data/local/tmp/jolt-gesture-input.jar', 'app_process', '/system/bin',
            'NativeGestureInput', *card, 'prediction', density, *PATHS)
        time.sleep(1)
        tap('Stop trace')
        take += 1
        name = f'prediction-{mode}-{take}.json'
        (output / name).write_text(adb('shell', 'run-as', APP, 'cat', 'files/' + name))
        print(name, (output / name).stat().st_size)
        if mode == 'on':
            tap('Prediction: on')
