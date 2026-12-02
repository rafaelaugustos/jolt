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
const win = NSWindow.alloc().initWithContentRectStyleMaskBackingDefer(
  rect(0, 0, 560, 280),
  NSWindowStyleMask.Titled | NSWindowStyleMask.Closable,
  NSBackingStoreType.Buffered,
  false,
)
win.title = 'Jolt · Desktop springs and groups'
win.releasedWhenClosed = false
const card = NSButton.alloc().initWithFrame(rect(40, 130, 188, 52))
card.title = 'Jolt card'
win.contentView.addSubview(card)
const label = NSTextField.labelWithString('Ready')
label.frame = rect(40, 40, 480, 32)
win.contentView.addSubview(label)
const motion = appKitMotion(card, { reducedMotion: 'never' })
app.finishLaunching()
win.center()
win.makeKeyAndOrderFront(null)
app.activateIgnoringOtherApps(true)
const pump = setInterval(() => {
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
}, 4)
const shown = (key) =>
  Number((card.layer.presentationLayer() ?? card.layer).valueForKeyPath(key))
const x = () => shown('transform.translation.x')
const y = () => shown('transform.translation.y')
const opacity = () => shown('opacity')
const scale = (axis) => shown('transform.scale.' + axis)
const angle = () => (shown('transform.rotation.z') * 180) / Math.PI
const done = (animation, limit = 4000) =>
  Promise.race([animation.finished, wait(limit).then(() => 'timeout')])
const near = (actual, expected, tolerance, name) =>
  assert(Math.abs(actual - expected) <= tolerance, `${name}: ${actual} ≠ ${expected}`)
let recording, recorded
try {
  await wait(350)
  if (process.argv[2]) {
    recording = spawn(
      'screencapture',
      ['-v', '-l', String(win.windowNumber), process.argv[2]],
      { stdio: 'inherit' },
    )
    recorded = once(recording, 'exit')
    await wait(900)
  }

  label.stringValue = 'Placed without playback: opacity 0.1, y −36'
  assert.equal(
    await done(motion.animate({ opacity: 0.1, y: -36 }, { reducedMotion: true })),
    true,
  )
  await wait(40)
  near(opacity(), 0.1, 0.001, 'placed opacity')
  near(y(), -36, 0.001, 'placed y')
  await wait(700)

  label.stringValue = 'Reveal: opacity and y under one handle, 200 ms delay'
  const reveal = motion.animate(
    { opacity: 1, y: 0 },
    { duration: 700, delay: 200, ease: [0.2, 0, 0, 1] },
  )
  await wait(110)
  near(opacity(), 0.1, 0.02, 'opacity waits for the delay')
  near(y(), -36, 0.5, 'y waits for the delay')
  await wait(330)
  assert(opacity() > 0.15 && opacity() < 1, 'opacity in flight: ' + opacity())
  assert(y() > -35 && y() < 0, 'y in flight: ' + y())
  assert.equal(await done(reveal), true)
  near(opacity(), 1, 0.001, 'revealed opacity')
  near(y(), 0, 0.001, 'revealed y')
  await wait(500)

  label.stringValue = "Spring by name: x 240, 'bouncy'"
  const bounce = motion.animate({ x: 240 }, 'bouncy')
  let farthest = 0
  const until = performance.now() + 900
  while (performance.now() < until) {
    farthest = Math.max(farthest, x())
    await wait(8)
  }
  assert(farthest > 244, 'The bouncy spring overshoots its target: ' + farthest)
  assert.equal(await done(bounce), true)
  near(x(), 240, 0.01, 'spring target')
  await wait(350)

  label.stringValue = 'Moving left at 1,100 pt/s…'
  const sweep = motion.animate({ x: -200 }, { duration: 400, ease: 'linear' })
  await wait(170)
  const caught = x()
  assert(caught < 200 && caught > -150, 'Caught in flight: ' + caught)
  label.stringValue = 'Spring from the presented position and velocity'
  const settle = motion.animate({ x: caught + 20 }, { duration: 900, bounce: 0 })
  assert.equal(await sweep.finished, false)
  await wait(110)
  const carried = x()
  assert(
    carried < caught - 15,
    `The spring keeps the leftward velocity: ${carried} from ${caught}`,
  )
  assert.equal(await done(settle), true)
  near(x(), caught + 20, 0.01, 'spring rest')
  await wait(350)

  label.stringValue = "scale sets both axes: { scale: 1.3, rotate: 8 }, 'snappy'"
  const grow = motion.animate({ scale: 1.3, rotate: 8, x: 150 }, 'snappy')
  assert.equal(await done(grow), true)
  near(scale('x'), 1.3, 0.001, 'scale x')
  near(scale('y'), 1.3, 0.001, 'scale y')
  near(angle(), 8, 0.01, 'rotation')
  await wait(450)

  label.stringValue = 'Fading and moving…'
  const fade = motion.animate(
    { opacity: 0.15, x: 20 },
    { duration: 1400, ease: 'linear' },
  )
  await wait(450)
  motion.suspend()
  label.stringValue = 'owner.suspend(): held at the presented values'
  const held = { x: x(), opacity: opacity() }
  assert(held.opacity > 0.2 && held.opacity < 0.95, 'Held opacity: ' + held.opacity)
  assert(held.x > 25 && held.x < 145, 'Held x: ' + held.x)
  const waiting = motion.animate({ rotate: 0 }, { duration: 300, ease: 'linear' })
  await wait(900)
  near(x(), held.x, 0.5, 'x stays held')
  near(opacity(), held.opacity, 0.01, 'opacity stays held')
  near(angle(), 8, 0.01, 'a track created while suspended waits')
  assert.equal(
    await Promise.race([fade.finished, wait(20).then(() => 'pending')]),
    'pending',
  )
  label.stringValue = 'owner.resume(): the remaining time plays'
  const resumed = performance.now()
  motion.resume()
  assert.equal(await done(fade), true)
  const remaining = performance.now() - resumed
  assert(remaining > 700 && remaining < 1300, 'Remaining duration: ' + remaining)
  assert.equal(await done(waiting), true)
  near(x(), 20, 0.01, 'resumed x')
  near(opacity(), 0.15, 0.001, 'resumed opacity')
  near(angle(), 0, 0.01, 'resumed rotation')
  await wait(400)

  label.stringValue = 'Moving and fading in…'
  const reduced = motion.animate(
    { x: 230, opacity: 1 },
    { duration: 1500, ease: 'linear' },
  )
  await wait(350)
  const before = x()
  assert(before > 30 && before < 200, 'Before reduction: ' + before)
  motion.configure({ reducedMotion: 'always' })
  label.stringValue = 'Reduced motion: position jumps, opacity keeps its fade'
  await wait(40)
  near(x(), 230, 0.01, 'x jumps to its end')
  assert(opacity() < 0.9, 'Opacity is still fading: ' + opacity())
  await wait(300)
  assert(opacity() < 0.99, 'Opacity keeps its duration: ' + opacity())
  assert.equal(await done(reduced), true)
  near(opacity(), 1, 0.001, 'opacity end')
  const instant = motion.animate({ scale: 1, x: 60 }, 'bouncy')
  assert.equal(await done(instant, 50), true)
  await wait(40)
  near(scale('x'), 1, 0.001, 'reduced scale')
  near(x(), 60, 0.01, 'reduced x')
  NSWorkspace.sharedWorkspace.notificationCenter.postNotificationNameObject(
    'NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification',
    null,
  )
  motion.configure({ reducedMotion: 'never' })
  await wait(600)

  label.stringValue = 'timeScale 0.5: 400 ms plays in 800 ms'
  motion.configure({ timeScale: 0.5 })
  const slowStart = performance.now()
  assert.equal(
    await done(motion.animate({ x: 220 }, { duration: 400, ease: 'easeInOut' })),
    true,
  )
  const slow = performance.now() - slowStart
  assert(slow > 700 && slow < 1100, 'Scaled duration: ' + slow)
  motion.configure({ timeScale: 1 })
  label.stringValue = 'Finished'
  await wait(600)
  const end = motion.animate({ y: 32 })
  motion.dispose()
  assert.equal(await end.finished, false)
  NSWorkspace.sharedWorkspace.notificationCenter.postNotificationNameObject(
    'NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification',
    null,
  )
} finally {
  if (recording && recording.exitCode === null) recording.kill('SIGINT')
  if (recorded) await recorded
  clearInterval(pump)
  win.close()
}
