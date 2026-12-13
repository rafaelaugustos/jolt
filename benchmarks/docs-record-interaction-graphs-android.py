"""Record the interaction graph lab with real input on a dedicated Android emulator.
Usage: python3 benchmarks/docs-record-interaction-graphs-android.py ADB_SERIAL OUTPUT_MP4
Requires the normal org.nativescript.jolt.benchmark demo to be installed.
"""
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

serial, destination = sys.argv[1:]
adb = ['adb', '-s', serial]
package = 'org.nativescript.jolt.benchmark'
remote = '/sdcard/jolt-interaction-graphs.mp4'


def command(*args):
    return subprocess.check_output(adb + [str(arg) for arg in args], text=True, timeout=30)


def nodes():
    command('shell', 'uiautomator', 'dump', '/sdcard/jolt-interaction-graphs.xml')
    root = ET.fromstring(command('shell', 'cat', '/sdcard/jolt-interaction-graphs.xml'))
    found = {}
    for node in root.iter('node'):
        name = node.get('resource-id') or node.get('content-desc')
        if name and name.startswith('graph-'):
            left, top, right, bottom = map(int, re.findall(r'\d+', node.get('bounds')))
            found[name] = (left, top, right, bottom)
    return found


def counters():
    nodes()
    root = ET.fromstring(command('shell', 'cat', '/sdcard/jolt-interaction-graphs.xml'))
    for node in root.iter('node'):
        if node.get('resource-id') == 'graph-counters':
            return node.get('text')
    return None


def slow(x, y, dx, dy, steps=12, dwell=0.35):
    command('shell', 'input', 'motionevent', 'DOWN', x, y)
    for i in range(1, steps + 1):
        command('shell', 'input', 'motionevent', 'MOVE', round(x + dx * i / steps), round(y + dy * i / steps))
    time.sleep(dwell)
    command('shell', 'input', 'motionevent', 'UP', round(x + dx), round(y + dy))


def flick(x, y, dx, dy, ms=70):
    command('shell', 'input', 'swipe', x, y, round(x + dx), round(y + dy), ms)


def center(box, fx=0.5):
    left, top, right, bottom = box
    return round(left + (right - left) * fx), round((top + bottom) / 2)


previous = command('shell', 'settings', 'get', 'system', 'show_touches').strip()
recorder = None
try:
    command('shell', 'settings', 'put', 'system', 'show_touches', '1')
    command('shell', 'am', 'force-stop', package)
    command('shell', 'am', 'start', '-n', package + '/com.tns.NativeScriptActivity',
            '--es', 'showcase-example', 'interaction-graphs')
    found = {}
    for attempt in range(20):
        time.sleep(1)
        try:
            found = nodes()
        except (subprocess.CalledProcessError, ET.ParseError):
            continue
        if 'graph-handle' in found:
            break
    time.sleep(1)
    for name in ('graph-card', 'graph-button', 'graph-row', 'graph-handle'):
        assert name in found, found
    density = int(re.search(r'\d+', command('shell', 'wm', 'density')).group()) / 160
    span = (found['graph-row'][2] - found['graph-row'][0]) - (found['graph-card'][2] - found['graph-card'][0]) - 8 * density
    recorder = subprocess.Popen(adb + ['shell', 'screenrecord', '--bit-rate', '8000000', '--time-limit', '28', remote])
    time.sleep(1.2)
    x, y = center(found['graph-card'])
    slow(x, y, span * 0.45, 0)
    time.sleep(1.2)
    x, y = center(found['graph-card'])
    flick(x + span / 2, y, 70 * density, 0)
    time.sleep(1.4)
    slow(x + span, y, -span, 0)
    time.sleep(1.2)
    x, y = center(found['graph-button'])
    command('shell', 'input', 'swipe', x, y, x, y, 1200)
    time.sleep(0.9)
    x, y = center(found['graph-row'], 0.3)
    slow(x, y, 70 * density, 0)
    time.sleep(1.1)
    flick(x, y, 120 * density, 0)
    time.sleep(2.4)
    x, y = center(found['graph-handle'])
    slow(x, y, 0, -120 * density)
    time.sleep(1.4)
    flick(x, y - 132 * density, 0, 160 * density)
    time.sleep(1.8)
    final = counters()
    recorder.wait(timeout=40)
    assert recorder.returncode == 0
    Path(destination).resolve().parent.mkdir(parents=True, exist_ok=True)
    command('pull', remote, Path(destination).resolve())
    events = command('logcat', '-d', '-s', 'JS').splitlines()
    print('\n'.join(line for line in events if 'JOLT_GRAPH_EVENT' in line))
    print('Counters at the end:', final)
finally:
    if recorder and recorder.poll() is None:
        recorder.wait(timeout=40)
    if previous == 'null':
        command('shell', 'settings', 'delete', 'system', 'show_touches')
    else:
        command('shell', 'settings', 'put', 'system', 'show_touches', previous)
