import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { appKitMotion, pinch, rotate, drag, haptic } from '../../dist/desktop/appkit.js'
import { demoWindow, rect } from './appkit-window.mjs'
const demo = demoWindow('Jolt · Trackpad', 640, 420)
demo.window.level = 3
demo.window.collectionBehavior = 1 | 256
const tile = NSView.alloc().initWithFrame(rect(170, 95, 240, 200))
tile.wantsLayer = true
tile.layer.cornerRadius = 18
tile.layer.backgroundColor = NSColor.systemIndigoColor.CGColor
const title = NSTextField.labelWithString('POSTCARD')
title.frame = rect(24, 85, 180, 42)
title.font = NSFont.boldSystemFontOfSize(26)
tile.addSubview(title)
demo.window.contentView.addSubview(tile)
const status = NSTextField.labelWithString('')
status.frame = rect(26, 28, 585, 32)
demo.window.contentView.addSubview(status)
await demo.run(async () => {
  const owner = appKitMotion(tile)
  const releases = [
    drag(owner, { axis: 'x', bounds: { x: [-110, 110] }, snap: { x: [-85, 0, 85] } }),
    pinch(owner, [0.6, 1.5]),
    rotate(owner),
  ]
  demo.cleanup.push(() => owner.dispose(), ...releases)
  if (process.env.JOLT_TRACKPAD_SETUP_ONLY === '1') {
    assert.equal(tile.gestureRecognizers.count, 3)
    assert.notEqual(haptic('light', { view: tile }).status, 'requested')
    console.log('Installed three native gesture recognizers; no physical contact.')
    return
  }
  let tactile = false
  const monitor = NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
    NSEventMask.Pressure,
    (event) => {
      if (
        event.windowNumber === demo.window.windowNumber &&
        event.stage === 2 &&
        !tactile
      ) {
        const result = haptic('medium', { view: tile, event })
        console.log('Pressure result', result)
        tactile ||= result.status === 'requested'
        status.stringValue = 'Force Touch · ' + result.status
      }
      return event
    },
  )
  demo.cleanup.push(() => NSEvent.removeMonitor(monitor))
  demo.label.stringValue = 'Pinch, rotate, then press firmly on the postcard'
  demo.window.orderFrontRegardless()
  demo.window.makeKeyWindow()
  console.log(
    'READY',
    process.pid,
    demo.window.windowNumber,
    demo.window.visible,
    'Jolt Trackpad; awaiting pinch, rotation and Force Touch.',
  )
  let scaled = false,
    rotated = false
  const started = performance.now()
  const interactive = process.env.JOLT_KEEP_WINDOW === '1'
  while (demo.window.visible && (interactive || performance.now() - started < 600000)) {
    await wait(40)
    scaled ||= Math.abs(owner.read('scaleX') - 1) > 0.08
    rotated ||= Math.abs(owner.read('rotate')) > 6
    status.stringValue = [
      scaled ? 'Pinch ✓' : 'Pinch',
      rotated ? 'Rotate ✓' : 'Rotate',
      tactile ? 'Force Touch requested ✓' : 'Force Touch',
    ].join('     ·     ')
    if (!interactive && scaled && rotated && tactile) {
      await wait(1000)
      break
    }
  }
  if (interactive) return
  assert(scaled, 'Awaiting physical magnification')
  assert(rotated, 'Awaiting physical rotation')
  assert(tactile, 'Awaiting physical pressure input')
  console.log(
    'Native magnification, rotation, and haptic request observed. Tactile delivery requires the participant’s confirmation.',
  )
})
