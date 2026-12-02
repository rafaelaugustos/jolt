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
win.title = 'Jolt · Desktop transform origin'
win.releasedWhenClosed = false
const outline = NSView.alloc().initWithFrame(rect(100, 100, 200, 80))
outline.wantsLayer = true
outline.layer.borderWidth = 1
outline.layer.borderColor = NSColor.systemOrangeColor.CGColor
win.contentView.addSubview(outline)
const card = NSButton.alloc().initWithFrame(rect(100, 100, 200, 80))
card.title = 'Jolt card'
win.contentView.addSubview(card)
const dot = NSView.alloc().initWithFrame(rect(197, 137, 6, 6))
dot.wantsLayer = true
dot.layer.cornerRadius = 3
dot.layer.backgroundColor = NSColor.systemOrangeColor.CGColor
win.contentView.addSubview(dot)
const label = NSTextField.labelWithString('Ready')
label.frame = rect(24, 8, 512, 24)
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
const frameOf = (view) => {
  const { origin, size } = (view.layer.presentationLayer() ?? view.layer).frame
  return [origin.x, origin.y, size.width, size.height]
}
const presented = () => frameOf(card)
const centre = ([x, y, width, height] = presented()) => [x + width / 2, y + height / 2]
const near = (actual, expected, tolerance, name) =>
  actual.forEach((value, i) =>
    assert(
      Math.abs(value - expected[i]) <= tolerance,
      `${name}: [${actual.map((n) => n.toFixed(2))}] ≠ [${expected}]`,
    ),
  )
const done = (animation, limit = 4000) =>
  Promise.race([animation.finished, wait(limit).then(() => 'timeout')])
async function hold(animation, pivot, name) {
  const sizes = new Set()
  while ((await Promise.race([animation.finished, wait(12).then(() => null)])) === null) {
    const frame = presented()
    near(centre(frame), pivot, 0.01, name + ' in flight')
    sizes.add(Math.round(frame[2]) + '×' + Math.round(frame[3]))
  }
  assert.equal(await animation.finished, true)
  assert(sizes.size > 4, name + ' was sampled while it moved')
  await wait(40)
}
let recording, recorded
try {
  const detached = NSView.alloc().initWithFrame(rect(100, 100, 200, 80))
  const offscreen = appKitMotion(detached, { reducedMotion: 'always' })
  assert.equal(await done(offscreen.animate({ scale: 0.5 })), true)
  near(frameOf(detached), [150, 120, 100, 40], 0.001, 'a view outside a window')
  offscreen.dispose()
  const flipped = NSButton.alloc().initWithFrame(rect(0, 0, 400, 260))
  flipped.wantsLayer = true
  const child = NSView.alloc().initWithFrame(rect(100, 100, 200, 80))
  flipped.addSubview(child)
  assert.equal(flipped.flipped, true)
  const topLeft = appKitMotion(child, { reducedMotion: 'always', origin: { x: 0, y: 0 } })
  assert.equal(await done(topLeft.animate({ scale: 0.5 })), true)
  near(
    frameOf(child),
    [100, 100, 100, 40],
    0.001,
    'top-left corner in a flipped superview',
  )
  topLeft.dispose()

  await wait(350)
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
  near(presented(), [100, 100, 200, 80], 0.001, 'creating the owner leaves the frame')

  label.stringValue = "animate('scaleX', 0.5): the centre stays on the dot"
  await hold(
    motion.animate('scaleX', 0.5, { duration: 700, ease: 'easeInOut' }),
    [200, 140],
    'scaleX',
  )
  near(presented(), [150, 100, 100, 80], 0.01, 'scaleX 0.5')
  await wait(450)

  label.stringValue = '{ scale: 0.5 }: both axes close on the centre'
  await hold(motion.animate({ scale: 0.5 }, 'snappy'), [200, 140], 'scale')
  near(presented(), [150, 120, 100, 40], 0.01, 'scale 0.5')
  await wait(450)
  assert.equal(await done(motion.animate({ scale: 1 }, 'bouncy')), true)
  await wait(300)

  label.stringValue = "animate('rotate', 90): it turns around the centre"
  await hold(
    motion.animate('rotate', 90, { duration: 900, ease: 'easeInOut' }),
    [200, 140],
    'rotate',
  )
  near(presented(), [160, 40, 80, 200], 0.01, 'rotate 90')
  await wait(450)
  assert.equal(await done(motion.animate({ rotate: 0 }, 'smooth')), true)
  await wait(300)

  label.stringValue = 'Scaled to 0.5, then the view grows to 300 × 120'
  assert.equal(
    await done(motion.animate({ scale: 0.5 }, { duration: 400, ease: 'easeOut' })),
    true,
  )
  await wait(350)
  card.setFrameSize({ width: 300, height: 120 })
  outline.setFrameSize({ width: 300, height: 120 })
  dot.setFrameOrigin({ x: 247, y: 157 })
  await wait(120)
  near(presented(), [175, 130, 150, 60], 0.01, 'resized while scaled')
  await wait(700)
  label.stringValue = 'The scale survives the resize and pivots on the new centre'
  await hold(
    motion.animate({ scale: 1 }, { duration: 700, ease: 'easeInOut' }),
    [250, 160],
    'scale after the resize',
  )
  near(presented(), [100, 100, 300, 120], 0.01, 'full size after the resize')
  await wait(400)

  label.stringValue = 'origin { x: 0, y: 0 }: the top-left corner stays'
  motion.configure({ origin: { x: 0, y: 0 } })
  near(presented(), [100, 100, 300, 120], 0.01, 'a new origin leaves the frame')
  const corner = motion.animate({ scale: 0.5 }, { duration: 700, ease: 'easeInOut' })
  while ((await Promise.race([corner.finished, wait(12).then(() => null)])) === null) {
    const [x, y, , height] = presented()
    near([x, y + height], [100, 220], 0.01, 'top-left corner in flight')
  }
  await wait(40)
  near(presented(), [100, 160, 150, 60], 0.01, 'scaled from the top-left corner')
  await wait(450)
  assert.equal(await done(motion.animate({ scale: 1 }, 'smooth')), true)
  motion.configure({ origin: 'center' })
  near(presented(), [100, 100, 300, 120], 0.01, 'back to the centre')
  await wait(250)

  label.stringValue = 'Translation and opacity keep working with the centre pivot'
  const together = motion.animate(
    { x: 60, opacity: 0.5, scale: 0.8 },
    { duration: 600, ease: 'easeInOut' },
  )
  await wait(250)
  motion.suspend()
  const held = presented()
  await wait(300)
  near(presented(), held, 0.01, 'suspended')
  motion.resume()
  assert.equal(await done(together), true)
  await wait(40)
  near(presented(), [190, 112, 240, 96], 0.01, 'translated and scaled')
  assert(Math.abs(card.layer.opacity - 0.5) < 0.001)
  card.setFrameOrigin({ x: 110, y: 100 })
  await wait(120)
  near(presented(), [200, 112, 240, 96], 0.01, 'moved while translated and scaled')
  label.stringValue = 'Finished'
  await wait(600)
  motion.dispose()
  card.setFrameSize({ width: 200, height: 80 })
  await wait(60)
  near(
    presented(),
    [110, 100, 200, 80],
    0.01,
    'a disposed owner stops following the frame',
  )
} finally {
  if (recording && recording.exitCode === null) recording.kill('SIGINT')
  if (recorded) await recorded
  clearInterval(pump)
  win.close()
}
