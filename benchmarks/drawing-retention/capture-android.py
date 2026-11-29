"""Record and assert actual taps on the drawingRetention native benchmark.
Usage: python3 benchmarks/drawing-retention/capture-android.py SERIAL OUTPUT
"""
import json, pathlib, re, subprocess, sys, time, xml.etree.ElementTree as ET
serial, output = sys.argv[1:]
out = pathlib.Path(output).resolve(); out.mkdir(parents=True, exist_ok=True)
adb = ['adb', '-s', serial]
app = 'dev.jolt.nativeci'
def command(*args): return subprocess.check_output(adb+list(args),text=True,timeout=30)
def report():
    paths = [('shell','run-as',app,'cat','files/drawing-retention.json'), ('shell','cat','/sdcard/Android/data/'+app+'/files/drawing-retention.json')]
    for path in paths:
        try: return json.loads(subprocess.check_output(adb+list(path),text=True,stderr=subprocess.DEVNULL,timeout=10))
        except (subprocess.CalledProcessError,json.JSONDecodeError): pass
    raise RuntimeError('No native drawing report yet')
def wait(cached, paused, revision, painters, disposed=0):
    deadline = time.monotonic()+15
    while time.monotonic()<deadline:
        try:
            data=report(); event=data[-1]
            assert not any('error' in item for item in data),data
            if all(event.get(key)==value for key,value in dict(cached=cached,paused=paused,revision=revision,painters=painters,disposed=disposed).items()):
                assert event['created']==1
                return data
        except RuntimeError: pass
        time.sleep(.1)
    raise AssertionError(report()[-1])
def tap(label):
    command('shell','uiautomator','dump','/sdcard/jolt543-input.xml')
    tree=ET.fromstring(command('shell','cat','/sdcard/jolt543-input.xml'))
    candidates=[n for n in tree.iter('node') if label in [n.get('text'),n.get('content-desc'),n.get('resource-id')]]
    assert candidates,label
    left,top,right,bottom=map(int,re.findall(r'\d+',candidates[0].get('bounds')))
    command('shell','input','tap',str((left+right)//2),str((top+bottom)//2))
    time.sleep(.5)
command('shell','am','start','-S','-n',app+'/com.tns.NativeScriptActivity')
wait(False,False,0,1)
previous=command('shell','settings','get','system','show_touches').strip()
recorder=None;pid=None
try:
    command('shell','settings','put','system','show_touches','1')
    remote='/sdcard/jolt543-drawing-retention.mp4'
    recorder=subprocess.Popen(adb+['shell','screenrecord','--bit-rate','6000000','--time-limit','120',remote])
    time.sleep(.8)
    pid=command('shell','pidof','screenrecord').strip()
    assert pid.isdigit(),pid
    tap('Cache / restore');wait(True,False,0,0)
    tap('Update drawing');wait(True,False,1,0)
    tap('Cache / restore');wait(False,False,1,1)
    tap('Pause / resume');wait(False,True,1,1)
    tap('Cache / restore');wait(True,True,1,0)
    tap('Update drawing');wait(True,True,2,0)
    tap('Cache / restore');wait(False,True,2,0)
    tap('Pause / resume');wait(False,False,2,1)
    tap('Dispose drawing');data=wait(False,False,2,0,1)
    assert data[-1]['items']==0
    time.sleep(.8)
    command('shell','kill','-2',pid);pid=None
    recorder.wait(timeout=20);recorder=None
    command('pull',remote,str(out/'native.mp4'))
    (out/'report.json').write_text(json.dumps(data,indent=2)+'\n')
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(out/'native.mp4'),'-vf','fps=30,scale=-2:900','-c:v','libx264','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(out/'drawing-retention-android.mp4')],check=True)
    subprocess.run(['ffmpeg','-v','error','-i',str(out/'drawing-retention-android.mp4'),'-f','null','-'],check=True)
    subprocess.run([sys.executable,str(pathlib.Path(__file__).with_name('verify-pixels.py')),str(out/'drawing-retention-android.mp4')],check=True)
    print('Android native unload/load, deferred updates, paused reload and disposal passed.')
finally:
    if pid: subprocess.run(adb+['shell','kill','-2',pid],check=False)
    if recorder: recorder.wait(timeout=20)
    if previous=='null': command('shell','settings','delete','system','show_touches')
    else: command('shell','settings','put','system','show_touches',previous)
