"""Real standalone app interaction on a dedicated iOS simulator and the macOS runner.
Usage: python3 benchmarks/swiftui-demo/ci.py [ios] [macos]   (both when omitted)"""
import json
import os
import pathlib
import subprocess
import sys
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[2]
RESULTS = ROOT / 'benchmarks/swiftui-demo/results'
RESULTS.mkdir(parents=True, exist_ok=True)

def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)

def read(*args):
    return json.loads(subprocess.check_output(args, cwd=ROOT, text=True))

# runner-images/configure-system.sh enables Reduce Motion. Control only the disposable
# CI runner's preference for full-motion interaction; unit tests inject both policies.
# A self-hosted Mac keeps its owner's preference.
self_hosted = os.environ.get('RUNNER_ENVIRONMENT') == 'self-hosted'
if os.environ.get('CI') == 'true' and not self_hosted:
    run('defaults','write','com.apple.universalaccess','reduceMotion','-bool','false')
platforms = sys.argv[1:] or ['ios', 'macos']
if not set(platforms) <= {'ios', 'macos'}:
    raise SystemExit('Platforms are ios and macos.')
run('ruby', 'benchmarks/swiftui-demo/project.rb')
project = 'benchmarks/swiftui-demo/JoltSwiftUIDemo.xcodeproj'
if 'ios' in platforms:
    runtimes = [r for r in read('xcrun','simctl','list','runtimes','--json')['runtimes'] if r.get('isAvailable') and 'iOS' in r['name']]
    if not runtimes:
        raise RuntimeError('No available iOS runtime; interaction acceptance cannot be replaced by a build.')
    runtime = max(runtimes, key=lambda r: tuple(map(int,r['version'].split('.'))))
    devices = [d for d in read('xcrun','simctl','list','devicetypes','--json')['devicetypes'] if d['name'].startswith('iPhone') and d['name'].endswith(' Pro')]
    device = devices[-1]
    # A self-hosted runner reuses the iPhone its .env reserves; a hosted one creates a disposable one.
    reserved = os.environ['JOLT_CI_IPHONE'] if self_hosted else None
    if reserved:
        identifier = next(d['udid'] for group in read('xcrun','simctl','list','devices','available','--json')['devices'].values() for d in group if d['name'] == reserved)
    else:
        identifier = subprocess.check_output(['xcrun','simctl','create','Jolt-SwiftUI-CI-'+uuid.uuid4().hex[:8],device['identifier'],runtime['identifier']],text=True).strip()
    try:
        subprocess.run(['xcrun','simctl','boot',identifier],check=not reserved)
        run('xcrun','simctl','bootstatus',identifier,'-b')
        run('xcodebuild','-project',project,'-scheme','JoltSwiftUIDemo','-destination','platform=iOS Simulator,id='+identifier,'-parallel-testing-enabled','NO','-resultBundlePath',str(RESULTS/'ios.xcresult'),'test','CODE_SIGNING_ALLOWED=NO')
    finally:
        subprocess.run(['xcrun','simctl','shutdown',identifier],check=False)
        if not reserved:
            subprocess.run(['xcrun','simctl','delete',identifier],check=False)
if 'macos' in platforms:
    run('xcodebuild','-project',project,'-scheme','JoltSwiftUIMac','-destination','platform=macOS','-parallel-testing-enabled','NO','-resultBundlePath',str(RESULTS/'macos.xcresult'),'test','CODE_SIGN_IDENTITY=-','CODE_SIGNING_ALLOWED=YES')
