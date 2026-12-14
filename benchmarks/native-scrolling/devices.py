"""Native scrolling with real touch in phone browsers.

Safari on an iOS simulator gets touches from XCUITest; Chrome on an Android emulator or
phone gets them from adb input. Both are the operating system's own touch input.

  python3 benchmarks/native-scrolling/devices.py ios SIMULATOR_UDID check OUT
  python3 benchmarks/native-scrolling/devices.py android SERIAL measure OUT
  python3 benchmarks/native-scrolling/devices.py ios SIMULATOR_UDID clip OUT

check   drives the sheet, carousel, swipe rows and header of the test fixture and checks
        the state each gesture leaves.
measure starts a move with a touch or a tap on Go, blocks the main thread for 2 s and
        reads the share of the move made during the block from a screen recording.
clip    records the fixture demonstration for the guides.

RUNS, SCENES, VARIANTS and INPUTS select a subset of measure. Needs ffmpeg, and for iOS
Xcode and the xcodeproj gem; Chrome on Android must be past its first-run screens.
"""
import json
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
FIXTURE_PORT = int(os.environ.get('JOLT_NATIVE_SCROLL_PORT', 4351))
BENCH_PORT = int(os.environ.get('JOLT_NATIVE_SCROLLING_PORT', 4352))


class Server:
    def __init__(self, script, port, env_name):
        self.port = port
        self.process = subprocess.Popen(
            ['node', str(ROOT / script)], cwd=ROOT,
            env={**os.environ, env_name: str(port)},
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        line = self.process.stdout.readline()
        assert 'http://' in line, line

    def reports(self):
        with urllib.request.urlopen(f'http://127.0.0.1:{self.port}/report') as response:
            return json.loads(response.read())

    def close(self):
        self.process.terminate()
        self.process.wait()


class Ios:
    """Coordinates are points; the recording has three pixels per point."""
    name = 'ios'
    video_scale = 3

    def __init__(self, udid, out):
        self.udid = udid
        self.out = out
        self.control = Path('/tmp/jolt-safari-touch-' + udid)
        self.control.mkdir()
        self.id = 0
        subprocess.run(['ruby', str(ROOT / 'benchmarks/native-scrolling/safari-ui.rb'),
                        str(out / 'project')], check=True)
        self.log = (out / 'xctest.log').open('w')
        self.runner = subprocess.Popen([
            'xcodebuild', 'test', '-project', str(out / 'project/SafariTouchTests.xcodeproj'),
            '-scheme', 'SafariTouchTests', '-destination', 'platform=iOS Simulator,id=' + udid,
            '-derivedDataPath', str(out / 'build'), '-collect-test-diagnostics', 'never',
            '-only-testing:SafariTouchTests/SafariTouchTests/testDrive',
            'CODE_SIGNING_ALLOWED=NO'], stdout=self.log, stderr=subprocess.STDOUT)
        self.send({'type': 'activate'}, timeout=600)
        self.recorder = None

    def send(self, command, timeout=60):
        self.id += 1
        temporary = self.control / 'command.tmp'
        temporary.write_text(json.dumps({**command, 'id': self.id}))
        temporary.replace(self.control / 'command.json')
        end = time.time() + timeout
        while time.time() < end:
            if self.runner.poll() is not None:
                raise RuntimeError('XCUITest runner ended; see ' + str(self.out / 'xctest.log'))
            try:
                if json.loads((self.control / 'ack.json').read_text())['id'] == self.id:
                    return
            except (FileNotFoundError, json.JSONDecodeError):
                pass
            time.sleep(0.02)
        raise TimeoutError(command)

    def open(self, url):
        subprocess.run(['xcrun', 'simctl', 'openurl', self.udid, url], check=True)
        self.send({'type': 'activate'})

    def tap(self, x, y):
        self.send({'type': 'tap', 'at': [x, y]})

    def drag(self, start, end, velocity, press=0.05, hold=0.0):
        self.send({'type': 'drag', 'from': list(start), 'to': list(end),
                   'velocity': velocity, 'press': press, 'hold': hold})

    def record(self, path):
        self.recording = path
        self.recorder = subprocess.Popen(
            ['xcrun', 'simctl', 'io', self.udid, 'recordVideo', '--codec', 'h264', '--force',
             str(path)], stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
        end = time.time() + 10
        while time.time() < end and not path.exists():
            time.sleep(0.05)
        time.sleep(0.3)

    def stop(self):
        self.recorder.send_signal(signal.SIGINT)
        self.recorder.wait(timeout=30)
        self.recorder = None
        return self.recording

    def describe(self):
        return 'iOS simulator ' + subprocess.check_output(
            ['xcrun', 'simctl', 'getenv', self.udid, 'SIMULATOR_RUNTIME_VERSION'],
            text=True).strip()

    def close(self):
        try:
            self.send({'type': 'quit'}, timeout=20)
        except Exception:
            pass
        self.runner.wait(timeout=120)
        self.log.close()
        shutil.rmtree(self.control, ignore_errors=True)


class Android:
    """Coordinates are screen pixels; so is the recording."""
    name = 'android'
    video_scale = 1

    def __init__(self, serial, out):
        self.serial = serial
        self.out = out
        adb = Path(os.environ.get('ANDROID_HOME', Path.home() / 'Library/Android/sdk'))
        self.adb_path = str(adb / 'platform-tools/adb')
        for port in (FIXTURE_PORT, BENCH_PORT):
            self.adb('reverse', f'tcp:{port}', f'tcp:{port}')
        self.recorder = None
        # The emulator records its display from the host, which keeps up under load.
        self.host = False

    def adb(self, *args, **kwargs):
        return subprocess.run([self.adb_path, '-s', self.serial, *args], check=True,
                              capture_output=True, text=True, **kwargs).stdout

    def open(self, url):
        # One application id keeps every page in the same tab.
        self.adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d',
                 f"'{url}'", '--es', 'com.android.browser.application_id', 'jolt.devices',
                 'com.android.chrome')

    def tap(self, x, y):
        self.adb('shell', 'input', 'touchscreen', 'tap', str(round(x)), str(round(y)))

    def drag(self, start, end, velocity, press=0.05, hold=0.0):
        distance = ((end[0] - start[0]) ** 2 + (end[1] - start[1]) ** 2) ** 0.5
        if not hold:
            duration = max(30, round(distance / velocity * 1000))
            self.adb('shell', 'input', 'touchscreen', 'swipe',
                     *[str(round(v)) for v in (*start, *end)], str(duration))
            return
        # A held release needs separate events; each input call takes a while, so moves are coarse.
        steps = 6
        events = [f'input touchscreen motionevent DOWN {round(start[0])} {round(start[1])}']
        for step in range(1, steps + 1):
            x = start[0] + (end[0] - start[0]) * step / steps
            y = start[1] + (end[1] - start[1]) * step / steps
            events.append(f'input touchscreen motionevent MOVE {round(x)} {round(y)}')
        events += [f'sleep {hold}',
                   f'input touchscreen motionevent UP {round(end[0])} {round(end[1])}']
        self.adb('shell', '; '.join(events))

    def record(self, path):
        self.recording = path
        if self.host:
            path.unlink(missing_ok=True)
            self.adb('emu', 'screenrecord', 'start', '--fps', '30', str(path))
            self.recorder = 'host'
            time.sleep(0.5)
            return
        self.adb('shell', 'rm', '-f', '/sdcard/jolt-native-scrolling.mp4')
        self.recorder = subprocess.Popen(
            [self.adb_path, '-s', self.serial, 'shell', 'screenrecord', '--bit-rate', '12000000',
             '/sdcard/jolt-native-scrolling.mp4'],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        end = time.time() + 10
        while time.time() < end and 'screenrecord' not in self.adb('shell', 'ps', '-A'):
            time.sleep(0.1)
        time.sleep(0.8)

    def stop(self):
        if self.host:
            self.adb('emu', 'screenrecord', 'stop')
            self.recorder = None
            size, end = -1, time.time() + 30
            while time.time() < end:
                time.sleep(1)
                current = self.recording.stat().st_size if self.recording.exists() else 0
                if current and current == size:
                    return self.recording
                size = current
            raise RuntimeError('The emulator recording never finished.')
        self.adb('shell', 'pkill', '-INT', 'screenrecord')
        self.recorder.wait(timeout=30)
        self.recorder = None
        end = time.time() + 15
        while time.time() < end and 'screenrecord' in self.adb('shell', 'ps', '-A'):
            time.sleep(0.2)
        self.adb('pull', '/sdcard/jolt-native-scrolling.mp4', str(self.recording))
        assert self.recording.stat().st_size > 0, 'empty screen recording'
        return self.recording

    def describe(self):
        release = self.adb('shell', 'getprop', 'ro.build.version.release').strip()
        model = self.adb('shell', 'getprop', 'ro.product.model').strip()
        chrome = [line.split('=')[1] for line in
                  self.adb('shell', 'dumpsys', 'package', 'com.android.chrome').splitlines()
                  if 'versionName=' in line][0]
        return f'{model}, Android {release}, Chrome {chrome}'

    def close(self):
        if self.recorder:
            self.stop()


class Page:
    """Maps CSS pixels to the device's input coordinates from one real calibration tap."""

    def __init__(self, device, server, url, guess, id):
        self.device = device
        self.server = server
        self.id = id
        server.reports()
        device.open(url)
        self.state = None
        if not self.wait(lambda report: True, 60):
            raise RuntimeError('The page never loaded: ' + url)
        time.sleep(1)
        for _ in range(3):
            device.tap(*guess)
            touch = self.wait(lambda report: 'touch' in report, 5)
            if touch:
                break
        else:
            raise RuntimeError('The calibration tap never reached the page.')
        if not hasattr(self, 'dpr'):
            self.wait(lambda report: 'dpr' in report, 10)
        self.scale = 1 if device.name == 'ios' else self.dpr
        self.offset = (guess[0] - touch['touch'][0] * self.scale,
                       guess[1] - touch['touch'][1] * self.scale)

    def wait(self, accept, timeout):
        end = time.time() + timeout
        while time.time() < end:
            for report in self.server.reports():
                if report.get('id') != self.id:
                    continue
                if 'dpr' in report:
                    self.dpr = report['dpr']
                if 'status' in report:
                    self.state = report
                if accept(report):
                    return report
            time.sleep(0.1)
        return None

    def at(self, x, y):
        return (self.offset[0] + x * self.scale, self.offset[1] + y * self.scale)

    def video(self, x, y):
        point = self.at(x, y)
        return (point[0] * self.device.video_scale, point[1] * self.device.video_scale)

    def drag(self, start, end, velocity, **kwargs):
        self.device.drag(self.at(*start), self.at(*end), velocity * self.scale, **kwargs)

    def tap(self, x, y):
        self.device.tap(*self.at(x, y))

    def settle(self, seconds=1.5):
        time.sleep(seconds)
        self.wait(lambda report: False, 0.6)
        return self.state

    def until(self, accept, timeout=10):
        """The state once it satisfies `accept` and keeps it for a moment; load delays it."""
        end = time.time() + timeout
        while time.time() < end:
            if self.state and accept(self.state):
                settled = self.settle(0.4)
                if accept(settled):
                    return settled
            self.wait(lambda report: False, 0.3)
        return self.state


def frames(path, crop):
    """Each frame's time and RGB bytes in a crop of the recording: x, y, width, height."""
    x, y, width, height = (round(v) for v in crop)
    times = [float(line) for line in subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=pts_time',
        '-of', 'csv=p=0', str(path)], text=True).split() if line and line != 'N/A']
    raw = subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(path), '-fps_mode', 'passthrough', '-vf',
        f'format=rgb24,crop={width}:{height}:{x}:{y}', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
        '-'])
    size = width * height * 3
    count = min(len(times), len(raw) // size)
    return [(times[i], raw[i * size:(i + 1) * size], width, height) for i in range(count)]


def analyse(page, path, scene):
    """The same measures as measure.mjs, with the block window read from the marker."""
    scale = page.scale * page.device.video_scale
    stage = page.video(0, 0)
    marker = page.video(80, 674)
    left, top = min(stage[0], marker[0]), stage[1]
    bottom = marker[1] + 2
    right = page.video(400, 0)[0]
    shots = frames(path, (left, top, right - left, bottom - top))

    def pixel(data, width, x, y):
        i = (round(y) * width + round(x)) * 3
        return data[i], data[i + 1], data[i + 2]

    def red(p):
        return p[0] > 150 and p[0] - p[1] > 70 and p[0] - p[2] > 70

    def green(p):
        return p[1] > 150 and p[1] - p[0] > 70 and p[1] - p[2] > 70

    def blue(p):
        return p[2] > 150 and p[2] - p[0] > 70 and p[2] - p[1] > 70

    series, marks = [], []
    for t, data, width, height in shots:
        lit = sum(pixel(data, width, marker[0] - left, marker[1] - top)) > 600
        marks.append((t, lit))
        value = None
        if scene == 'sheet':
            column = 200 * scale
            for row in range(0, round(640 * scale)):
                if red(pixel(data, width, column, row)):
                    value = 640 - row / scale
                    break
            value = value if value is not None else 0
        elif scene == 'header':
            column = 300 * scale
            found = 0
            for row in range(0, round(640 * scale)):
                if blue(pixel(data, width, column, row)):
                    found = row + 1
                elif found:
                    break
            value = found / scale
        else:
            row = 340 * scale
            first = last = None
            for col in range(0, round(400 * scale)):
                if green(pixel(data, width, col, row)):
                    first = col if first is None else first
                    last = col
            if first is not None:
                edge = first / scale if first > 1 else last / scale - 279
                value = 340 - edge
        if value is not None:
            series.append((t, value))
    window = [t for t, lit in marks if lit]
    if not window or not series:
        return {'error': 'no marker or position', 'frames': len(shots)}
    start = window[0]
    after = [t for t, lit in marks if not lit and t > start]
    end = after[0] if after else marks[-1][0]
    initial, final = series[0][1], series[-1][1]

    def before(t, inclusive=True):
        earlier = [s for s in series if s[0] < t or inclusive and s[0] == t]
        return earlier[-1] if earlier else series[0]

    # The frame that turns the marker black can also carry the first move after the block.
    a, b = before(start), before(end, False)
    inside = [s for s in series if start < s[0] < end]
    moving, previous, gap, last = 0, a[1], 0, start
    arrived = next((s for s in series if s[0] >= start and abs(s[1] - final) <= 2), None)
    for t, v in inside:
        if abs(v - previous) >= 1:
            moving += 1
            if not arrived or t <= arrived[0]:
                gap = max(gap, t - last)
            last = t
        previous = v
    if not arrived or arrived[0] > end:
        gap = max(gap, end - last)
    total = abs(final - initial)
    return {
        'frames': len(shots), 'blockSeconds': round(end - start, 3),
        'initial': round(initial, 1), 'final': round(final, 1), 'total': round(total, 1),
        'shareDuringBlock': round(abs(b[1] - a[1]) / total, 3) if total else 0,
        'movingFramesDuringBlock': moving,
        'restedBeforeBlockEnded': abs(b[1] - final) <= 2,
        'longestStillDuringMotion': round(gap * 1000),
    }


GESTURES = {
    'sheet': ((200, 512), (200, 212), 1500),
    'carousel': ((340, 340), (80, 340), 1300),
    'header': ((220, 500), (220, 200), 1000),
}


def measure(device, out):
    server = Server('benchmarks/native-scrolling/server.mjs', BENCH_PORT,
                    'JOLT_NATIVE_SCROLLING_PORT')
    results = []
    runs = int(os.environ.get('RUNS', 3))
    scenes = os.environ.get('SCENES', 'sheet,carousel,header').split(',')
    variants = os.environ.get('VARIANTS', 'jolt-gestures,jolt-scroll,motion,gsap').split(',')
    inputs = os.environ.get('INPUTS', 'touch,call').split(',')
    load = {'start': os.getloadavg()}
    extension = 'mp4'
    if device.name == 'android' and device.serial.startswith('emulator-'):
        device.host = True
        extension = 'webm'
    try:
        for kind in inputs:
            for scene in scenes:
                for variant in variants:
                    for run in range(runs):
                        id = f'{time.time():.3f}'
                        query = urllib.parse.urlencode({
                            'device': 1, 'scene': scene, 'variant': variant, 'input': kind,
                            'delay': 120, 'run': id})
                        page = Page(device, server, f'http://127.0.0.1:{BENCH_PORT}/?{query}',
                                    guess_marker(device), id)
                        clip = out / f'{device.name}-{kind}-{scene}-{variant}-{run}.{extension}'
                        device.record(clip)
                        time.sleep(0.4)
                        if kind == 'touch':
                            start, end, velocity = GESTURES[scene]
                            page.drag(start, end, velocity)
                        else:
                            page.tap(280, 674)
                        time.sleep(4)
                        device.stop()
                        result = {'scenario': kind, 'scene': scene, 'variant': variant,
                                  'run': run, **analyse(page, clip, scene)}
                        results.append(result)
                        print('\t'.join(str(result.get(key)) for key in (
                            'scenario', 'scene', 'variant', 'run', 'shareDuringBlock',
                            'movingFramesDuringBlock', 'restedBeforeBlockEnded',
                            'longestStillDuringMotion', 'total', 'blockSeconds')), flush=True)
                        if not os.environ.get('KEEP_VIDEOS'):
                            clip.unlink(missing_ok=True)
    finally:
        server.close()
    load['end'] = os.getloadavg()
    report = {'date': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'device': device.describe(),
              'load': load, 'blockMs': 2000, 'results': results}
    (out / f'{device.name}-results.json').write_text(json.dumps(report, indent=2) + '\n')


def guess_marker(device):
    """A first guess at the marker's screen position, refined by the calibration tap."""
    if device.name == 'ios':
        return (80, 674 + 62)
    return (80 * 2.625, 287 + 674 * 2.625)


def open_fixture(device, server, mode, settings=None, **extra):
    """Opens the test fixture in a fresh page that reports under its own id."""
    id = f'{time.time():.3f}'
    query = urllib.parse.urlencode({'mode': mode, 'report': id,
                                    'settings': json.dumps(settings or {}), **extra})
    guess = (60, 70 + 62) if device.name == 'ios' else (60 * 2.625, 287 + 70 * 2.625)
    page = Page(device, server, f'http://127.0.0.1:{FIXTURE_PORT}/?{query}', guess, id)
    page.settle(0.5)
    if page.state is None:
        page.wait(lambda report: 'status' in report, 10)
    return page


def rect(page, selector, index=0):
    x, y, width, height = page.state['rects'][selector][index]
    return {'x': x, 'y': y, 'w': width, 'h': height, 'cx': x + width / 2, 'cy': y + height / 2}


def clip(device, out):
    """The fixture under real touch at original speed, for the guides.

    Each scene is its own take, retried when its gestures do not reach the state they
    show, since a loaded machine can turn a drag into a long press. The takes are joined
    in order without changing their speed.
    """
    server = Server('benchmarks/web-native-scroll/server.mjs', FIXTURE_PORT,
                    'JOLT_NATIVE_SCROLL_PORT')
    extension = 'mov' if device.name == 'ios' else 'webm'
    if device.name == 'android':
        device.host = True

    def sheet(page):
        action = rect(page, '#action')
        page.tap(action['cx'], action['cy'])
        page.until(lambda state: abs(state['sheet']['height'] - 160) <= 1)
        handle = rect(page, '#handle')
        page.drag((handle['cx'], handle['cy']), (handle['cx'], handle['cy'] - 220), 900)
        page.until(lambda state: abs(state['sheet']['height'] - 315) <= 1)
        listing = rect(page, '#list')
        page.drag((listing['cx'], listing['y'] + 160), (listing['cx'], listing['y'] + 20), 600)
        page.settle(1.2)
        page.drag((listing['cx'], listing['y'] + 20), (listing['cx'], listing['y'] + 260), 1400)
        page.settle(1)
        page.drag((listing['cx'], listing['y'] + 20), (listing['cx'], listing['y'] + 300), 2000)
        page.settle(1.5)
        page.tap(action['cx'], action['cy'])
        page.until(lambda state: abs(state['sheet']['height'] - 160) <= 1)
        handle = rect(page, '#handle')
        page.tap(handle['cx'], handle['y'] - 80)
        state = page.until(lambda state: ['dismiss', 'backdrop'] in state['changes'])
        return ['change', '75%', 'drag'] in state['changes'] \
            and ['dismiss', 'backdrop'] in state['changes']

    def busy(page):
        action = rect(page, '#action')
        for _ in range(2):
            page.tap(action['cx'], action['cy'])
            page.settle(3.4)
        return True

    def carousel(page):
        track = rect(page, '#track')
        page.drag((track['cx'] + 95, track['cy']), (track['cx'] - 95, track['cy']), 300, hold=0.2)
        first = page.until(lambda state: state['carousel']['index'] == 1)['carousel']['index']
        page.drag((track['cx'] + 120, track['cy']), (track['cx'] - 120, track['cy']), 2500)
        reached = page.until(lambda state: state['carousel']['index'] >= 2, 4)
        reached = reached['carousel']['index']
        page.drag((track['cx'] - 120, track['cy']), (track['cx'] + 120, track['cy']), 2500)
        back = page.until(lambda state: state['carousel']['index'] < reached, 4)
        return first == 1 and reached >= 2 and back['carousel']['index'] < reached

    def swipe(page):
        row = rect(page, '.row', 0)
        page.drag((row['cx'] + 60, row['cy']), (row['x'] - 40, row['cy']), 1500)
        page.until(lambda state: state['rows'][0] == 'left')
        row = rect(page, '.row', 1)
        page.drag((row['cx'] - 60, row['cy']), (row['x'] + row['w'] + 40, row['cy']), 1500)
        page.until(lambda state: state['rows'][1] == 'right')
        row = rect(page, '.row', 2)
        page.drag((row['cx'], row['cy']), (row['cx'] - 50, row['cy']), 200, hold=0.3)
        state = page.settle(1.2)
        return state['rows'][:3] == ['left', 'right', None]

    def header(page):
        feed = rect(page, '.feed')
        page.drag((feed['cx'], feed['y'] + feed['h'] - 40),
                  (feed['cx'], feed['y'] + feed['h'] - 100), 150, hold=0.6)
        page.settle(1)
        page.drag((feed['cx'], feed['y'] + feed['h'] - 40), (feed['cx'], feed['y'] + 80), 1500)
        collapsed = page.until(lambda state: state['header']['offset'] > 136)
        collapsed = collapsed['header']['offset'] > 136
        for _ in range(4):
            if page.state['header']['offset'] == 0:
                break
            page.drag((feed['cx'], feed['y'] + 120), (feed['cx'], feed['y'] + feed['h'] - 20),
                      3000)
            page.settle(1.2)
        page.drag((feed['cx'], feed['y'] + 240), (feed['cx'], feed['y'] + 420), 300, hold=0.3)
        state = page.until(lambda state: ['refresh'] in state['changes'])
        page.settle(2.2)
        return collapsed and state['changes'].count(['refresh']) == 1

    scenes = [('sheet', None, {}, sheet), ('busy', None, {}, busy),
              ('carousel', None, {}, carousel), ('swipe', None, {}, swipe),
              ('header', {'refresh': True}, {'complete': 1}, header),
              ('headers', None, {}, busy)]
    takes = []
    try:
        for mode, settings, extra, act in scenes:
            for attempt in range(4):
                page = open_fixture(device, server, mode, settings, touches=1, **extra)
                take = out / f'{device.name}-{mode}.{extension}'
                device.record(take)
                time.sleep(0.6)
                try:
                    shown = act(page)
                finally:
                    time.sleep(0.6)
                    device.stop()
                print(f'{mode} take {attempt + 1}: {"kept" if shown else "retried"}',
                      flush=True)
                if shown:
                    takes.append(take)
                    break
            else:
                raise RuntimeError(f'The {mode} scene never reached its states.')
    finally:
        if device.recorder:
            device.stop()
        server.close()
    listing = out / 'takes.txt'
    listing.write_text(''.join(f"file '{take}'\n" for take in takes))
    recording = out / f'{device.name}-clip.{extension}'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i',
                    str(listing), '-c', 'copy', str(recording)], check=True)
    return recording


def check(device, out):
    """Real touch against the fixture: each step names the state it expects."""
    server = Server('benchmarks/web-native-scroll/server.mjs', FIXTURE_PORT,
                    'JOLT_NATIVE_SCROLL_PORT')
    results = []

    def visit(mode, settings=None, **extra):
        return open_fixture(device, server, mode, settings, **extra)

    # Phones snap scroll offsets to device pixels, so a stop can round a pixel away.
    def expect(name, state, ok):
        results.append({'check': name, 'ok': bool(ok), 'state': state})
        print(('ok  ' if ok else 'FAIL') + ' ' + name, flush=True)

    def expect_until(page, name, accept):
        state = page.until(accept)
        expect(name, state, accept(state))
        return state

    try:
        page = visit('sheet')
        state = page.state
        expect('the sheet runs on native scrolling', state, state['sheet']['execution'] == 'scroll')
        action = rect(page, '#action')
        page.tap(action['cx'], action['cy'])
        state = expect_until(page, 'a tap on Open opens the sheet at 160',
                             lambda state: abs(state['sheet']['height'] - 160) <= 1)
        listing = rect(page, '#list')
        page.drag((listing['cx'], listing['y'] + 60), (listing['cx'], listing['y'] - 40), 500,
                  hold=0.2)
        state = expect_until(page, 'a drag on the list scrolls the list and keeps the stop',
                             lambda state: state['list'] > 40
                             and abs(state['sheet']['height'] - 160) <= 1)
        page.drag((listing['cx'], listing['y'] + 20), (listing['cx'], listing['y'] + 220), 500,
                  hold=0.2)
        state = expect_until(page, 'a drag down scrolls the list back to its top',
                             lambda state: state['list'] == 0)
        page.tap(action['cx'], action['cy'])
        state = page.until(lambda state: abs(state['sheet']['height'] - 160) <= 1)
        handle = rect(page, '#handle')
        page.drag((handle['cx'], handle['cy']), (handle['cx'], handle['cy'] - 220), 900)
        state = expect_until(page, 'a drag up on the handle expands the sheet to 75%',
                             lambda state: abs(state['sheet']['height'] - 315) <= 1)
        listing = rect(page, '#list')
        page.drag((listing['cx'], listing['y'] + 20), (listing['cx'], listing['y'] + 300), 2000)
        state = expect_until(page, 'a fling down from the list top moves the sheet down',
                             lambda state: state['sheet']['height'] < 315)
        page.tap(action['cx'], action['cy'])
        state = page.until(lambda state: abs(state['sheet']['height'] - 160) <= 1)
        handle = rect(page, '#handle')
        page.tap(handle['cx'], handle['y'] - 80)
        state = expect_until(page, 'a tap on the backdrop dismisses the sheet',
                             lambda state: state['sheet']['height'] == 0
                             and ['dismiss', 'backdrop'] in state['changes'])

        page = visit('sheet', {'modal': 'content'}, open=1)
        state = page.state
        expected = 'gestures' if device.name == 'ios' else 'scroll'
        expect(f'a sheet without a backdrop runs on {expected}', state,
               state['sheet']['execution'] == expected and state['sheet']['height'] > 0)
        handle = rect(page, '#handle')
        page.drag((handle['cx'], handle['cy']), (handle['cx'], handle['cy'] + 400), 2500)
        state = expect_until(page, 'a fling down on its handle dismisses it',
                             lambda state: state['sheet']['height'] == 0
                             and ['dismiss', 'drag'] in state['changes'])

        page = visit('carousel')
        state = page.state
        expect('the carousel runs on a scroll timeline', state,
               state['carousel']['execution'] == 'scroll-timeline')
        track = rect(page, '#track')
        page.drag((track['cx'] + 95, track['cy']), (track['cx'] - 95, track['cy']), 300, hold=0.2)
        state = expect_until(page, 'a slow swipe past half a slide moves one slide',
                             lambda state: state['carousel']['index'] == 1)
        page.drag((track['cx'] + 120, track['cy']), (track['cx'] - 120, track['cy']), 2500)
        state = expect_until(page, 'a fling moves at least one more slide',
                             lambda state: state['carousel']['index'] >= 2)
        reached = state['carousel']['index']
        page.drag((track['cx'] - 95, track['cy']), (track['cx'] + 95, track['cy']), 300, hold=0.2)
        state = expect_until(page, 'a slow swipe back moves one slide back',
                             lambda state: state['carousel']['index'] == reached - 1)
        page.drag((track['cx'] + 40, track['cy']), (track['cx'] - 40, track['cy']), 300, hold=0.2)
        state = page.settle()
        expect('a slow swipe short of half a slide returns', state,
               state['carousel']['index'] == reached - 1)
        page.drag((track['cx'], track['cy'] + 40), (track['cx'], track['cy'] - 40), 300, hold=0.2)
        state = page.settle()
        expect('a vertical drag leaves the slide in place', state,
               state['carousel']['index'] == reached - 1)

        page = visit('swipe')
        state = page.state
        expect('swipe rows run on a scroll timeline', state, 'scroll-timeline' in state['status'])
        expect('rows at rest are fully opaque', state, all(fade == 1 for fade in state['fades']))
        row = rect(page, '.row', 0)
        page.drag((row['cx'] + 60, row['cy']), (row['x'] - 40, row['cy']), 1500)
        state = expect_until(page, 'a fling left dismisses the first row',
                             lambda state: ['dismiss', 0, 'left'] in state['changes'])
        row = rect(page, '.row', 1)
        page.drag((row['cx'] - 60, row['cy']), (row['x'] + row['w'] + 40, row['cy']), 1500)
        state = expect_until(page, 'a fling right dismisses the second row',
                             lambda state: ['dismiss', 1, 'right'] in state['changes'])
        row = rect(page, '.row', 2)
        page.drag((row['cx'], row['cy']), (row['cx'] - 50, row['cy']), 200, hold=0.3)
        state = page.settle(1.5)
        expect('a short slow swipe returns the third row', state,
               state['rows'][2] is None)
        page.drag((row['cx'], row['cy'] - 15), (row['cx'], row['cy'] + 60), 300, hold=0.2)
        state = page.settle()
        expect('a vertical drag leaves the third row in place', state,
               state['rows'][2] is None)

        page = visit('header', {'refresh': True})
        state = page.state
        expect('the header runs on a scroll timeline', state,
               state['header']['execution'] == 'scroll-timeline')
        feed = rect(page, '.feed')
        page.drag((feed['cx'], feed['y'] + feed['h'] - 40),
                  (feed['cx'], feed['y'] + feed['h'] - 100), 150, hold=0.6)
        state = expect_until(page, 'a slow drag moves the cover with the list',
                             lambda state: 20 < state['header']['offset'] < 136
                             and abs(state['header']['cover'] + state['header']['offset']) <= 2)
        page.drag((feed['cx'], feed['y'] + feed['h'] - 40), (feed['cx'], feed['y'] + 80), 1500)
        state = expect_until(page, 'a touch fling scrolls the list and collapses the header',
                             lambda state: state['header']['offset'] > 136
                             and round(state['header']['cover']) == -136)
        for _ in range(6):
            if page.state['header']['offset'] == 0:
                break
            page.drag((feed['cx'], feed['y'] + 120), (feed['cx'], feed['y'] + feed['h'] - 20),
                      3000)
            page.settle(1.5)
        state = page.state
        expect('flings down return to the top without a refresh', state,
               state['header']['offset'] == 0 and round(state['header']['cover']) == 0
               and ['refresh'] not in state['changes'])
        page.drag((feed['cx'], feed['y'] + 240), (feed['cx'], feed['y'] + 290), 200, hold=0.3)
        state = page.settle(1)
        expect('a short pull at the top does not refresh', state,
               ['refresh'] not in state['changes'] and abs(state['header']['pull']) < 0.5)
        page.drag((feed['cx'], feed['y'] + 240), (feed['cx'], feed['y'] + 420), 300, hold=0.3)
        state = expect_until(page, 'a long pull at the top refreshes once',
                             lambda state: state['changes'].count(['refresh']) == 1
                             and state['header']['refreshing'])
    finally:
        server.close()
    (out / f'{device.name}-checks.json').write_text(json.dumps(
        {'date': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'device': device.describe(),
         'results': results}, indent=2) + '\n')
    return all(result['ok'] for result in results)


def main():
    platform, serial, action, destination = sys.argv[1:5]
    out = Path(destination).resolve()
    out.mkdir(parents=True, exist_ok=True)
    device = (Ios if platform == 'ios' else Android)(serial, out)
    try:
        if action == 'check':
            sys.exit(0 if check(device, out) else 1)
        elif action == 'measure':
            measure(device, out)
        elif action == 'clip':
            print(clip(device, out))
    finally:
        device.close()


if __name__ == '__main__':
    main()
