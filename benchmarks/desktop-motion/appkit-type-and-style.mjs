import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, rect } from './appkit-window.mjs'
import {
  appKitMotion,
  animateText,
  rollTo,
  gradientText,
} from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Type and style', 600, 340)
demo.window.appearance = NSAppearance.appearanceNamed('NSAppearanceNameAqua')
const label = (s, size, x, y, w) => {
  const field = NSTextField.labelWithString(s)
  field.frame = rect(x, y, w, size * 1.6)
  field.font = NSFont.boldSystemFontOfSize(size)
  demo.window.contentView.addSubview(field)
  return field
}
const heading = label('Evening edition', 43, 36, 170, 380),
  counter = label('129', 36, 36, 82, 185)
const tile = label(' Aa', 27, 384, 89, 140)
tile.frame = rect(385, 88, 142, 110)
const owner = appKitMotion(tile)
demo.cleanup.push(() => owner.dispose())
await demo.run(async () => {
  demo.label.stringValue = 'Words, then letters'
  const words = animateText(heading, { by: 'word', duration: 620, stagger: 140 })
  await wait(240)
  words.pause()
  assert.equal(heading.stringValue, 'Evening edition')
  await wait(380)
  words.play()
  assert(await words.finished)
  assert(
    await animateText(heading, { by: 'letter', duration: 510, stagger: 48 }).finished,
  )
  demo.label.stringValue = 'Rolling digits · interrupt and continue'
  const first = rollTo(counter, 904, { duration: 1200 })
  await wait(320)
  const second = rollTo(counter, 462, { duration: 750 })
  assert.equal(await first.finished, false)
  assert(await second.finished)
  assert.equal(counter.stringValue, '462')
  demo.label.stringValue = 'Gradient glyphs and layer properties'
  const text = gradientText(heading, {
    colors: ['#e87a36', '#a93e95', '#5358c8'],
    sheen: { width: 0.35 },
  })
  demo.cleanup.push(text.dispose)
  const pose = {
    backgroundColor: 0xffffbe85,
    borderColor: 0xff134652,
    color: 0xff2d2336,
    borderRadius: 24,
    borderWidth: 5,
    shadowOffsetX: 3,
    shadowOffsetY: -5,
    shadowRadius: 5,
    shadowOpacity: 0.65,
    rotateX: 18,
    rotateY: 25,
  }
  const style = owner.animate(pose, { duration: 1400, ease: 'linear' })
  await wait(450)
  style.pause()
  const showing = owner.read('borderRadius')
  assert(showing > 0 && showing < 24, String(showing))
  await wait(240)
  assert.equal(owner.read('borderRadius'), showing)
  style.play()
  assert(await text.sheen(1100).finished)
  assert(await style.finished)
  for (const [key, n] of Object.entries(pose)) {
    const actual = owner.read(key)
    assert(
      Math.abs(actual - n) < (key.startsWith('rotate') ? 2 : 0.1),
      key + ' ' + actual + ' wanted ' + n,
    )
  }
  demo.window.appearance = NSAppearance.appearanceNamed('NSAppearanceNameDarkAqua')
  await wait(360)
  assert.equal(owner.read('color'), pose.color)
  await text.sheen(800).finished
  await wait(550)
})
