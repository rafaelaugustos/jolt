import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, rect } from './appkit-window.mjs'
import {
  shimmer,
  loader,
  particles,
  confetti,
  reveal,
  conceal,
  configure,
} from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Loading and celebration', 570, 350)
function panel(x, y, w, h, color) {
  const v = NSView.alloc().initWithFrame(rect(x, y, w, h))
  v.wantsLayer = true
  v.layer.backgroundColor = color.CGColor
  v.layer.cornerRadius = 12
  demo.window.contentView.addSubview(v)
  return v
}
const placeholder = panel(30, 161, 510, 88, NSColor.systemTealColor)
const indicators = [0, 1, 2].map((i) =>
  panel(30 + 175 * i, 55, 156, 78, NSColor.controlBackgroundColor),
)
await demo.run(async () => {
  demo.label.stringValue = 'Loading a collection'
  const sweep = shimmer(placeholder),
    styles = ['dots', 'bars', 'ring']
  const effects = styles.map((style, i) =>
    loader(indicators[i], { style, color: '#9470ed', size: 44 }),
  )
  demo.cleanup.push(sweep, ...effects)
  await wait(1300)
  sweep.pause()
  assert(sweep.paused)
  await wait(450)
  sweep.play()
  demo.label.stringValue = 'Reduced motion · static indicators'
  configure({ reducedMotion: 'always' })
  await wait(500)
  configure({ reducedMotion: 'user' })
  sweep.dispose()
  demo.label.stringValue = 'Circular conceal and reveal'
  assert(await conceal(placeholder, { duration: 750 }).finished)
  assert(placeholder.hidden)
  assert(await reveal(placeholder, { duration: 750 }).finished)
  assert(!placeholder.hidden)
  demo.label.stringValue = 'Particles and confetti'
  const source = particles(placeholder, {
    rate: 55,
    colors: ['#ffffff', '#facf83'],
    size: 9,
    velocity: 75,
    spread: 135,
  })
  demo.cleanup.push(source)
  await wait(1050)
  const burst = confetti(placeholder, { count: 125 })
  demo.cleanup.push(burst)
  await wait(1550)
  source.pause()
  await wait(450)
  source.play()
  await wait(650)
})
