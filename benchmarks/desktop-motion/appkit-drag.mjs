import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, rect, inputFor } from './appkit-window.mjs'
import { appKitMotion, drag } from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Bounded drag', 650, 340)
const card = NSView.alloc().initWithFrame(rect(190, 70, 215, 135))
card.wantsLayer = true
card.layer.backgroundColor = NSColor.systemIndigoColor.CGColor
card.layer.cornerRadius = 15
demo.window.contentView.addSubview(card)
const title = NSTextField.labelWithString('Postcard')
title.font = NSFont.boldSystemFontOfSize(21)
title.frame = rect(20, 85, 175, 31)
card.addSubview(title)
const button = NSButton.alloc().initWithFrame(rect(16, 10, 105, 34))
button.title = 'Open'
card.addSubview(button)
await demo.run(async () => {
  const input = await inputFor(demo),
    owner = appKitMotion(card),
    samples = []
  let count = 0,
    activated = 0
  class Open extends NSObject {
    static ObjCExposedMethods = {
      open: { returns: interop.types.void, params: [interop.types.id] },
    }
    static {
      NativeClass(this)
    }
    open() {
      button.title = 'Opened ' + ++activated
    }
  }
  const action = Open.new()
  button.target = action
  button.action = 'open'
  const off = drag(owner, {
    axis: 'x',
    bounds: { x: [-110, 110] },
    snap: { x: [-82, 0, 82] },
    onPan: (s) => {
      if (s.phase === 'end') count++
      samples.push(owner.read('x'))
    },
  })
  demo.cleanup.push(owner.dispose, off)
  demo.label.stringValue = 'Drag to the limit · snap on release'
  console.log('Dragging to positive bound')
  await input.move(card, 170, 0)
  await wait(550)
  assert.equal(count, 1)
  assert(
    Math.min(...samples) >= -110.1 &&
      Math.max(...samples) <= 110.1 &&
      Math.max(...samples) > 109,
  )
  assert(Math.abs(owner.read('x') - 82) < 2)
  demo.label.stringValue = 'Drag in the opposite direction'
  await input.move(card, -230, 0)
  await wait(600)
  assert(Math.abs(owner.read('x') + 82) < 2)
  demo.label.stringValue = 'Click the button inside the gesture view'
  console.log('Testing child button')
  await input.press(button)
  await wait(400)
  assert.equal(activated, 1)
})
