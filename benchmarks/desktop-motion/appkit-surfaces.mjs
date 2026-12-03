import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { resolve } from 'node:path'
import { demoWindow, rect } from './appkit-window.mjs'
import { gradient, blur, shape, imageEffect, liquid } from '../../dist/desktop/appkit.js'
objc.import('CoreImage')
const demo = demoWindow('Jolt · Surfaces', 620, 370)
const panel = NSView.alloc().initWithFrame(rect(30, 140, 250, 145))
demo.window.contentView.addSubview(panel)
const vector = NSView.alloc().initWithFrame(rect(48, 160, 205, 100))
demo.window.contentView.addSubview(vector)
const photo = NSImageView.alloc().initWithFrame(rect(302, 105, 285, 196))
const img = (path) =>
  NSImage.alloc().initWithContentsOfFile(resolve('docs/public/media', path))
photo.image = img('jolt-drive-garage.png')
assert(photo.image)
photo.imageScaling = 3
demo.window.contentView.addSubview(photo)
const t = { duration: 930, ease: 'easeInOut' }
await demo.run(async () => {
  const fill = gradient(panel, { colors: ['#d5496b', '#cba92a'] })
  const line = shape(vector, {
    viewBox: [0, 0, 150, 80],
    d: 'M 0 58 Q 45 10 75 50 Q 105 72 145 12',
    stroke: '#ffffef',
    strokeWidth: 4,
    strokeEnd: 0,
  })
  demo.cleanup.push(fill.dispose, line.dispose)
  demo.label.stringValue = 'Gradient and stroke'
  assert(await line.animate({ strokeEnd: 1 }, t).finished)
  const change = fill.animate({ colors: ['#214f8e', '#e382a7'], angle: 90 }, t)
  assert(await line.animate({ d: 'M 0 28 Q 30 70 75 18 Q 113 8 145 48' }, t).finished)
  assert(await change.finished)
  const soft = blur(vector)
  demo.cleanup.push(soft.dispose)
  demo.label.stringValue = 'Blur radius'
  assert(await soft.to(6, t).finished)
  assert(await soft.to(0, t).finished)
  for (const name of ['ripple', 'distortion', 'liquid', 'dissolve']) {
    demo.label.stringValue = 'Loaded image · ' + name
    const effect =
      name === 'liquid'
        ? liquid(photo)
        : imageEffect(photo, name, {
            to: name === 'dissolve' ? img('auralis-mark.png') : undefined,
          })
    try {
      assert(await effect.animate(1, { duration: 1050, ease: 'linear' }).finished)
      await wait(200)
    } finally {
      effect.dispose()
    }
  }
})
