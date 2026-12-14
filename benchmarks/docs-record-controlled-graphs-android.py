"""Record the controlled graph lab with real OS input on a dedicated Android emulator.
Usage: python3 benchmarks/docs-record-controlled-graphs-android.py ADB_SERIAL OUTPUT_MP4 INPUT_JAR [ACCESSIBILITY_JAR]
INPUT_JAR is benchmarks/gesture-input/NativeGestureInput.java compiled with javac and d8, and
ACCESSIBILITY_JAR is AccessibilityAction.java from the same folder; with it, the pager's
Previous and Next accessibility actions run after the recording.
Requires the org.nativescript.jolt.benchmark demo (JOLT_BENCHMARK=1) to be installed.
"""
from pathlib import Path
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

serial, destination, jar, *accessibility = sys.argv[1:]
adb = ['adb', '-s', serial]
package = 'org.nativescript.jolt.benchmark'
remote = '/sdcard/jolt-controlled-graphs.mp4'
dump = '/sdcard/jolt-controlled-graphs.xml'


def command(*args):
    return subprocess.check_output(adb + [str(arg) for arg in args], text=True, timeout=60)


def bounds(node):
    return tuple(map(int, re.findall(r'\d+', node.get('bounds'))))


def tree():
    for attempt in range(5):
        try:
            command('shell', 'uiautomator', 'dump', dump)
            root = ET.fromstring(command('shell', 'cat', dump))
        except (subprocess.CalledProcessError, ET.ParseError):
            time.sleep(1)
            continue
        busy = root.find(".//node[@resource-id='android:id/aerr_wait']")
        if busy is None:
            return root
        command('shell', 'input', 'tap', *at(bounds(busy)))
        time.sleep(1)
    raise RuntimeError('No view hierarchy')


def nodes():
    found = {}
    for node in tree().iter('node'):
        for key in ('resource-id', 'content-desc', 'text'):
            name = node.get(key) or ''
            if name.startswith('controlled-') and name not in found:
                found[name] = bounds(node)
    return found


def text(name):
    for node in tree().iter('node'):
        if name in (node.get('resource-id'), node.get('content-desc')):
            return node.get('text')
    return None


def at(box, fx=0.5, fy=0.5):
    left, top, right, bottom = box
    return round(left + (right - left) * fx), round(top + (bottom - top) * fy)


def contact(point, dx, dy, hold=250, after=250):
    x, y = point
    command('shell', 'CLASSPATH=/data/local/tmp/jolt-controlled-input.jar', 'app_process',
            '/system/bin', 'NativeGestureInput', x, y, 'scroll-contact', round(dx), round(dy), 0, 0, hold, after)


def pinch_turn(point, radius, scale, degrees, ms):
    x, y = point
    command('shell', 'CLASSPATH=/data/local/tmp/jolt-controlled-input.jar', 'app_process',
            '/system/bin', 'NativeGestureInput', x, y, 'pinch-turn', round(radius), scale, degrees, ms)


seen = 0


def events():
    return [line.split('JOLT_GRAPH_EVENT ', 1)[1].strip()
            for line in command('logcat', '-d', '-s', 'JS').splitlines() if 'JOLT_GRAPH_EVENT ' in line]


def expect(*messages, timeout=40):
    global seen
    deadline = time.time() + timeout
    opens = any(message.startswith('Opened') for message in messages)
    while time.time() < deadline:
        fresh = events()[seen:]
        found = [next((index for index, line in enumerate(fresh) if line.startswith(message)), None)
                 for message in messages]
        if None not in found:
            position = max(found) + 1
            assert opens or not any(line.startswith('Opened') for line in fresh[:position]), fresh
            seen += position
            return
        time.sleep(0.3)
    raise AssertionError(f'Expected {messages}, saw {events()[seen:]}')


def tap(point, wait):
    command('shell', 'input', 'tap', *point)
    time.sleep(wait)


previous = command('shell', 'settings', 'get', 'system', 'show_touches').strip()
recorder = None
try:
    command('push', jar, '/data/local/tmp/jolt-controlled-input.jar')
    command('shell', 'settings', 'put', 'system', 'show_touches', '1')
    command('shell', 'am', 'force-stop', package)
    command('logcat', '-c')
    command('shell', 'am', 'start', '-n', package + '/com.tns.NativeScriptActivity',
            '--es', 'showcase-example', 'controlled-graphs')
    found = {}
    for attempt in range(25):
        time.sleep(1)
        try:
            found = nodes()
        except RuntimeError:
            continue
        if 'controlled-compare' in found and 'controlled-pager' in found:
            break
    time.sleep(1)
    for name in ('controlled-pager', 'controlled-next', 'controlled-previous', 'controlled-reject',
                 'controlled-chip', 'controlled-frame', 'controlled-compare'):
        assert name in found, found
    density = int(re.search(r'\d+', command('shell', 'wm', 'density')).group()) / 160
    width = found['controlled-pager'][2] - found['controlled-pager'][0]
    pager = found['controlled-pager']
    recorder = subprocess.Popen(adb + ['shell', 'screenrecord', '--bit-rate', '8000000',
                                       '--time-limit', '170', remote])
    time.sleep(1.5)
    tap(at(found['controlled-next']), 0)
    expect('June', 'settled 1')
    tap(at(found['controlled-next']), 0)
    expect('July', 'settled 2')
    contact(at(pager, 0.8, 0.3), -width * 0.6, 0)
    expect('August', 'settled 3')
    tap(at(found['controlled-previous']), 0)
    expect('July', 'settled 2')
    tap(at(found['controlled-reject']), 0.7)
    contact(at(pager, 0.8, 0.3), -width * 0.6, 0)
    expect('Kept July', 'settled 2')
    tap(at(found['controlled-reject']), 0.7)
    details = (pager[0] + width // 2, round(pager[1] + (pager[3] - pager[1]) * 0.68))
    contact(details, -width * 0.6, 0)
    expect('August', 'settled 3')
    tap(details, 0)
    expect('Opened August')
    contact(at(found['controlled-chip']), 0, 46 * density)
    time.sleep(1.5)
    frame = found['controlled-frame']
    pinch_turn(at(frame), 40 * density, 2, 80, 1200)
    expect('Turned to 90°', 'Zoom 2.00×')
    time.sleep(0.8)
    contact(at(frame, 0.3, 0.4), 70 * density, 30 * density, hold=250, after=300)
    time.sleep(1.5)
    pinch_turn(at(frame), 80 * density, 0.5, -80, 1200)
    expect('Turned to 0°', 'Zoom 1.00×')
    time.sleep(0.8)
    tap(at(found['controlled-compare'], 0.25), 0)
    expect('Divider at')
    contact(at(found['controlled-compare'], 0.3), width * 0.45, 0, hold=250, after=300)
    expect('Divider at')
    time.sleep(8)
    command('shell', 'pkill', '-INT', 'screenrecord')
    recorder.wait(timeout=60)
    final = (text('controlled-counters'), text('controlled-status'))
    Path(destination).resolve().parent.mkdir(parents=True, exist_ok=True)
    command('pull', remote, Path(destination).resolve())
    logged = command('logcat', '-d', '-s', 'JS').splitlines()
    print('\n'.join(line for line in logged if 'JOLT_GRAPH_EVENT' in line))
    print('At the end:', final)
    if accessibility:
        command('push', accessibility[0], '/data/local/tmp/jolt-controlled-a11y.jar')
        for action, expected in (('Previous', 'Month. July'), ('Next', 'Month. August')):
            output = command('shell', 'CLASSPATH=/data/local/tmp/jolt-controlled-a11y.jar', 'app_process',
                             '/system/bin', 'AccessibilityAction', 'Month', action)
            print(output.strip())
            assert 'after ' + expected in output, output
        expect('July', 'settled 2', 'August', 'settled 3')
        print('Accessibility actions:', events()[-4:])
finally:
    if recorder and recorder.poll() is None:
        recorder.wait(timeout=60)
    if previous == 'null':
        command('shell', 'settings', 'delete', 'system', 'show_touches')
    else:
        command('shell', 'settings', 'put', 'system', 'show_touches', previous)
