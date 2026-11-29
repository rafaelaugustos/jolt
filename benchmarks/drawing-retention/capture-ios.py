"""Record actual XCTest taps and verify native drawing unload/load resource counts.
Usage: python3 benchmarks/drawing-retention/capture-ios.py SIMULATOR_UUID OUTPUT
The built drawingRetention benchmark must already be installed on the simulator.
"""
import json, pathlib, select, signal, subprocess, sys, time

device, output = sys.argv[1:]
root = pathlib.Path(__file__).resolve().parents[2]
out = pathlib.Path(output).resolve(); out.mkdir(parents=True, exist_ok=True)
control = pathlib.Path('/tmp/jolt-drawing-retention-' + device); control.mkdir()
recorder = runner = None
try:
    subprocess.run(['ruby', str(root/'benchmarks/docs-ios-ui.rb'), str(out/'project'), str(root/'benchmarks/drawing-retention/RetentionTests.swift')], check=True)
    with (out/'xctest.log').open('w') as log:
        runner = subprocess.Popen(['xcodebuild','test','-project',str(out/'project/DocsTests.xcodeproj'),'-scheme','DocsTests','-destination','platform=iOS Simulator,id='+device,'-parallel-testing-enabled','NO','-collect-test-diagnostics','never','-derivedDataPath',str(out/'build'),'-resultBundlePath',str(out/'result.xcresult'),'-only-testing:DocsTests/DrawingRetentionTests/testRetainedDrawing','CODE_SIGNING_ALLOWED=NO'],stdout=log,stderr=subprocess.STDOUT)
        last = None
        while runner.poll() is None:
            request = (control/'request').read_text() if (control/'request').exists() else None
            if request and request != last:
                if request == 'start':
                    recorder = subprocess.Popen(['xcrun','simctl','io',device,'recordVideo','--codec=h264',str(out/'drawing-retention-ios.mov')],stderr=subprocess.PIPE,bufsize=0)
                    deadline = time.monotonic() + 8
                    started = False
                    while time.monotonic() < deadline and recorder.poll() is None:
                        if select.select([recorder.stderr], [], [], .5)[0]:
                            if b'Recording started' in recorder.stderr.readline():
                                started = True
                                break
                    assert started, 'Simulator recording did not start'
                elif request == 'stop':
                    recorder.send_signal(signal.SIGINT); recorder.communicate(timeout=20)
                    assert recorder.returncode == 0
                    recorder = None
                else: raise ValueError(request)
                (control/'ack').write_text(request); last = request
            time.sleep(.05)
        assert runner.returncode == 0, 'XCTest failed; inspect xctest.log'
        assert last == 'stop'
    container = pathlib.Path(subprocess.check_output(['xcrun','simctl','get_app_container',device,'dev.jolt.nativeci','data'],text=True).strip())
    report = json.loads((container/'Documents/drawing-retention.json').read_text())
    assert not any('error' in event for event in report)
    assert report[-1]['disposed'] == 1 and report[-1]['painters'] == 0 and report[-1]['items'] == 0
    assert any(event['loaded'] and event['paused'] and not event['attached'] and event['revision'] == 2 for event in report)
    (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(out/'drawing-retention-ios.mov'),'-vf','scale=-2:900','-c:v','libx264','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(out/'drawing-retention-ios.mp4')],check=True)
    subprocess.run(['ffmpeg','-v','error','-i',str(out/'drawing-retention-ios.mp4'),'-f','null','-'],check=True)
    subprocess.run([sys.executable,str(root/'benchmarks/drawing-retention/verify-pixels.py'),str(out/'drawing-retention-ios.mp4')],check=True)
    print('iOS native unload/load, deferred updates, paused reload and disposal passed.')
finally:
    if recorder and recorder.poll() is None:
        recorder.send_signal(signal.SIGINT); recorder.communicate(timeout=20)
    if runner and runner.poll() is None:
        runner.terminate(); runner.wait(timeout=30)
    import shutil
    shutil.rmtree(control)
