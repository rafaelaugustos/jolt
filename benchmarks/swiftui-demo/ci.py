"""Real standalone app interaction on a dedicated iOS simulator and the macOS runner.

Usage: python3 benchmarks/swiftui-demo/ci.py [ios] [macos]   (both when omitted)
Set JOLT_SWIFT_UI_PASSES=3 to require three consecutive passes of one build.
"""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[2]
RESULTS = ROOT / 'benchmarks/swiftui-demo/results'
PROJECT = 'benchmarks/swiftui-demo/JoltSwiftUIDemo.xcodeproj'
# Baseline cases shared across toolchains. Newer iOS SDKs also run VoiceOver.
MINIMUM_PASSED = {'ios': 43, 'macos': 41}


def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)


def read(*args):
    return json.loads(subprocess.check_output(args, cwd=ROOT, text=True))


def interact(platform, scheme, destination, *signing):
    passes = int(os.environ.get('JOLT_SWIFT_UI_PASSES', '1'))
    if passes not in (1, 3):
        raise ValueError('JOLT_SWIFT_UI_PASSES must be 1 or 3.')
    RESULTS.mkdir(parents=True, exist_ok=True)
    previous = None
    # Reuse the build only within this invocation, never across PRs, SDKs or hosts.
    with tempfile.TemporaryDirectory(prefix='jolt-ui-') as derived:
        for index in range(1, passes + 1):
            name = platform if passes == 1 else f'{platform}-{index}'
            bundle = str(RESULTS / f'{name}.xcresult')
            print(f'{platform} UI acceptance pass {index}/{passes}', flush=True)
            run('xcodebuild', '-project', PROJECT, '-scheme', scheme, '-destination', destination,
                '-derivedDataPath', derived, '-parallel-testing-enabled', 'NO',
                '-resultBundlePath', bundle, 'test' if index == 1 else 'test-without-building', *signing)
            report = read('xcrun', 'xcresulttool', 'get', 'test-results', 'summary', '--path', bundle)
            counts = {key: report[key] for key in ('passedTests', 'failedTests', 'skippedTests', 'totalTestCount')}
            print(f'{name}: {counts}', flush=True)
            if counts['failedTests'] or counts['passedTests'] < MINIMUM_PASSED[platform]:
                raise RuntimeError(f'{name} did not pass the full SwiftUI suite')
            if previous is not None and previous != counts:
                raise RuntimeError(f'{name} test counts changed between passes')
            previous = counts


def create_iphone():
    runtimes = [r for r in read('xcrun', 'simctl', 'list', 'runtimes', '--json')['runtimes']
                if r.get('isAvailable') and 'iOS' in r['name']]
    if not runtimes:
        raise RuntimeError('No available iOS runtime. Interaction acceptance cannot be replaced by a build.')
    runtime = max(runtimes, key=lambda r: tuple(map(int, r['version'].split('.'))))
    devices = [d for d in read('xcrun', 'simctl', 'list', 'devicetypes', '--json')['devicetypes']
               if d['name'].startswith('iPhone') and d['name'].endswith(' Pro')]
    return subprocess.check_output([
        'xcrun', 'simctl', 'create', 'Jolt-SwiftUI-CI-' + uuid.uuid4().hex[:8],
        devices[-1]['identifier'], runtime['identifier'],
    ], text=True).strip()


def reserved_iphone():
    reserved = os.environ['JOLT_CI_IPHONE']
    devices = read('xcrun', 'simctl', 'list', 'devices', 'available', '--json')['devices']
    matches = [d['udid'] for runtime, group in devices.items() if '.iOS-' in runtime
               for d in group if d['name'] == reserved]
    if not reserved or len(matches) != 1:
        raise RuntimeError('JOLT_CI_IPHONE must identify exactly one available iOS simulator.')
    return matches[0]


def main(platforms):
    if not set(platforms) <= {'ios', 'macos'}:
        raise SystemExit('Platforms are ios and macos.')
    # runner-images/configure-system.sh enables Reduce Motion. Control only the disposable
    # CI runner's preference for full-motion interaction. Unit tests inject both policies.
    self_hosted = os.environ.get('RUNNER_ENVIRONMENT') == 'self-hosted'
    if os.environ.get('CI') == 'true' and not self_hosted:
        run('defaults', 'write', 'com.apple.universalaccess', 'reduceMotion', '-bool', 'false')
    run('ruby', 'benchmarks/swiftui-demo/project.rb')
    if 'ios' in platforms:
        identifier = reserved_iphone() if self_hosted else create_iphone()
        try:
            run('xcrun', 'simctl', 'bootstatus', identifier, '-b')
            interact('ios', 'JoltSwiftUIDemo', 'platform=iOS Simulator,id=' + identifier,
                     'CODE_SIGNING_ALLOWED=NO',
                     'SWIFT_ACTIVE_COMPILATION_CONDITIONS=$(inherited) JOLT_CI_SIMULATOR')
        finally:
            subprocess.run(['xcrun', 'simctl', 'shutdown', identifier], check=False)
            if not self_hosted:
                subprocess.run(['xcrun', 'simctl', 'delete', identifier], check=False)
    if 'macos' in platforms:
        interact('macos', 'JoltSwiftUIMac', 'platform=macOS', 'CODE_SIGN_IDENTITY=-', 'CODE_SIGNING_ALLOWED=YES')


if __name__ == '__main__':
    main(sys.argv[1:] or ['ios', 'macos'])
