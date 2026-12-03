import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import '@nativescript/macos-node-api'
import { appKitMotion } from '../../dist/desktop/appkit.js'
objc.import('AppKit')
objc.import('QuartzCore')
const rect = (x, y, width, height) => ({ origin: { x, y }, size: { width, height } })
const app = NSApplication.sharedApplication
app.setActivationPolicy(NSApplicationActivationPolicy.Regular)
const pumpOnce = () => {
  for (let i = 0; i < 64; i++) {
    const ev = app.nextEventMatchingMaskUntilDateInModeDequeue(
      NSEventMask.Any,
      null,
      'kCFRunLoopDefaultMode',
      true,
    )
    if (!ev) break
    app.sendEvent(ev)
  }
  app.updateWindows()
}
const pumpFor = async (ms) => {
  const until = performance.now() + ms
  while (performance.now() < until) {
    pumpOnce()
    await wait(4)
  }
}
const keyframes = (view, key) => {
  const values = view.layer.animationForKey('jolt.' + key)?.values
  return Array.from({ length: values?.count ?? 0 }, (_, i) =>
    Number(values.objectAtIndex(i)),
  )
}
const shown = (view, key) =>
  Number((view.layer.presentationLayer() ?? view.layer).valueForKeyPath(key))
const window = (x, title) => {
  const win = NSWindow.alloc().initWithContentRectStyleMaskBackingDefer(
    rect(x, 240, 560, 280),
    NSWindowStyleMask.Titled | NSWindowStyleMask.Closable,
    NSBackingStoreType.Buffered,
    false,
  )
  win.title = title
  win.releasedWhenClosed = false
  return win
}
app.finishLaunching()

const offscreen = window(-4000, 'Jolt · offscreen pose')
const probe = NSButton.alloc().initWithFrame(rect(40, 60, 160, 50))
probe.title = 'probe'
offscreen.contentView.addSubview(probe)
offscreen.orderFrontRegardless()
const owner = appKitMotion(probe, { reducedMotion: 'never' })
await pumpFor(150)
probe.setFrameOrigin({ x: 60, y: 60 })
await pumpFor(150)
assert.equal(shown(probe, 'transform.translation.x'), 0)
const pose = owner.animate('x', 40, { reducedMotion: true })
const move = owner.animate('x', 0, { duration: 400 })
const values = keyframes(probe, 'transform.translation.x')
console.log(
  'Same-turn keyframes',
  values.slice(0, 4).map((v) => +v.toFixed(2)),
)
assert.equal(values[0], 40)
assert(values[1] < 40 && values[1] > 0, 'The second keyframe moves towards 0')
assert.equal(values.at(-1), 0)
assert.equal(await pose.finished, true)
await pumpFor(120)
const travelled = shown(probe, 'transform.translation.x')
assert(travelled > 0 && travelled < 40, 'The presented x leaves 40: ' + travelled)
await pumpFor(500)
assert.equal(await move.finished, true)
assert.equal(shown(probe, 'transform.translation.x'), 0)
owner.dispose()
offscreen.close()

const win = window(0, 'Jolt · Instant pose, then motion')
const counter = NSTextField.labelWithString('0')
counter.font = NSFont.monospacedDigitSystemFontOfSizeWeight(64, 0.3)
counter.alignment = 1
counter.frame = rect(60, 120, 160, 80)
win.contentView.addSubview(counter)
const word = NSTextField.labelWithString('Ready')
word.font = NSFont.systemFontOfSizeWeight(30, 0.3)
word.frame = rect(270, 140, 250, 44)
win.contentView.addSubview(word)
const label = NSTextField.labelWithString('Pose and motion start in the same turn')
label.frame = rect(24, 24, 512, 24)
win.contentView.addSubview(label)
const digits = appKitMotion(counter, { reducedMotion: 'never' })
const text = appKitMotion(word, { reducedMotion: 'never' })
win.center()
win.makeKeyAndOrderFront(null)
app.activateIgnoringOtherApps(true)
const pump = setInterval(pumpOnce, 4)
let recording, recorded
try {
  await wait(400)
  if (process.argv[2]) {
    const screen = win.screen.visibleFrame
    const mouse = NSEvent.mouseLocation
    const right = mouse.x < screen.origin.x + screen.size.width / 2
    win.setFrameOrigin({
      x: right
        ? screen.origin.x + screen.size.width - win.frame.size.width - 48
        : screen.origin.x + 48,
      y: win.frame.origin.y,
    })
    await wait(250)
    recording = spawn(
      'screencapture',
      ['-v', '-l', String(win.windowNumber), process.argv[2]],
      { stdio: 'inherit' },
    )
    recorded = once(recording, 'exit')
    await wait(900)
  }
  const words = ['Rolling', 'numbers', 'enter', 'from', 'below']
  for (let n = 1; n <= 5; n++) {
    counter.stringValue = String(n)
    digits.animate({ y: -36, opacity: 0 }, { reducedMotion: true })
    const roll = digits.animate({ y: 0, opacity: 1 }, { duration: 420, ease: 'easeOut' })
    word.stringValue = words[n - 1]
    text.animate({ x: -40, opacity: 0 }, { reducedMotion: true })
    const slide = text.animate({ x: 0, opacity: 1 }, { duration: 420, ease: 'easeOut' })
    assert.equal(keyframes(counter, 'transform.translation.y')[0], -36)
    assert.equal(keyframes(counter, 'opacity')[0], 0)
    assert.equal(keyframes(word, 'transform.translation.x')[0], -40)
    await wait(90)
    const rising = shown(counter, 'transform.translation.y')
    assert(rising < -4, `Number ${n} starts below its place: ${rising}`)
    assert.equal(await roll.finished, true)
    assert.equal(await slide.finished, true)
    assert.equal(shown(counter, 'transform.translation.y'), 0)
    await wait(650)
  }
  label.stringValue = 'Finished'
  await wait(500)
} finally {
  if (recording && recording.exitCode === null) recording.kill('SIGINT')
  if (recorded) await recorded
  digits.dispose()
  text.dispose()
  clearInterval(pump)
  win.close()
}
