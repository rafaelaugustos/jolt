"""Record and assert actual taps on the portableLifecycle native benchmark.
Usage: python3 benchmarks/portable-lifecycle/capture-android.py SERIAL OUTPUT
"""
import json, pathlib, re, subprocess, sys, time, xml.etree.ElementTree as ET
serial, output = sys.argv[1:]
out = pathlib.Path(output).resolve(); out.mkdir(parents=True, exist_ok=True)
adb = ['adb', '-s', serial]
app = 'dev.jolt.nativeci'
def command(*args): return subprocess.check_output(adb+list(args),text=True,timeout=30)
def report():
    paths = [('shell','run-as',app,'cat','files/portable-lifecycle.json'), ('shell','cat','/sdcard/Android/data/'+app+'/files/portable-lifecycle.json')]
    for path in paths:
        try: return json.loads(subprocess.check_output(adb+list(path),text=True,stderr=subprocess.DEVNULL,timeout=10))
        except (subprocess.CalledProcessError,json.JSONDecodeError): pass
    raise RuntimeError('No native drawing report yet')
def wait(step):
    deadline = time.monotonic()+15
    while time.monotonic()<deadline:
        try:
            data=report()
            assert not any(item.get('error') for item in data),data
            if data[-1]['event'] == ('step-'+str(step) if step else 'ready'): return data
        except RuntimeError: pass
        time.sleep(.1)
    raise AssertionError(report()[-1])
def tap(label):
    command('shell','uiautomator','dump','/sdcard/jolt540544-input.xml')
    tree=ET.fromstring(command('shell','cat','/sdcard/jolt540544-input.xml'))
    candidates=[n for n in tree.iter('node') if label in [n.get('text'),n.get('content-desc'),n.get('resource-id')]]
    assert candidates,label
    left,top,right,bottom=map(int,re.findall(r'\d+',candidates[0].get('bounds')))
    command('shell','input','tap',str((left+right)//2),str((top+bottom)//2))
    time.sleep(.5)
command('shell','am','start','-S','-n',app+'/com.tns.NativeScriptActivity')
wait(0)
previous=command('shell','settings','get','system','show_touches').strip()
recorder=None;pid=None
try:
    command('shell','settings','put','system','show_touches','1')
    remote='/sdcard/jolt540544-portable-lifecycle.mp4'
    recorder=subprocess.Popen(adb+['shell','screenrecord','--bit-rate','6000000','--time-limit','120',remote])
    time.sleep(.8)
    pid=command('shell','pidof','screenrecord').strip()
    assert pid.isdigit(),pid
    for step in range(1,13):
        tap('Next');data=wait(step)
        time.sleep(.7)
    assert any(e.get('event') == 'disposed' and e.get('sources') == 0 for e in data)
    time.sleep(.8)
    command('shell','kill','-2',pid);pid=None
    recorder.wait(timeout=20);recorder=None
    command('pull',remote,str(out/'native.mp4'))
    (out/'report.json').write_text(json.dumps(data,indent=2)+'\n')
    subprocess.run(['ffmpeg','-y','-v','error','-i',str(out/'native.mp4'),'-vf','fps=30,scale=-2:900','-c:v','libx264','-crf','22','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(out/'portable-lifecycle-android.mp4')],check=True)
    subprocess.run(['ffmpeg','-v','error','-i',str(out/'portable-lifecycle-android.mp4'),'-f','null','-'],check=True)
    print('Android native layout anchors and sensor replay controls passed.')
finally:
    if pid: subprocess.run(adb+['shell','kill','-2',pid],check=False)
    if recorder: recorder.wait(timeout=20)
    if previous=='null': command('shell','settings','delete','system','show_touches')
    else: command('shell','settings','put','system','show_touches',previous)
