import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import {
  appKitMotion,
  motionValue,
  springValue,
  bind,
  presence,
} from '../../dist/desktop/appkit.js'
import { demoWindow } from './appkit-window.mjs'
const demo = demoWindow('Jolt · Values and presence')
const leader = demo.card('Source', 35, 160)
const follower = demo.card('Follower', 35, 105)
const detail = demo.card('Details', 35, 35)
await demo.run(async () => {
  const options = { view: leader, reducedMotion: 'never' }
  const a = appKitMotion(leader, options),
    b = appKitMotion(follower, options),
    c = appKitMotion(detail, options)
  const source = motionValue(0, options)
  const spring = springValue(source, { ...options, duration: 430, bounce: 0.25 })
  const placed = presence(c, {
    enter: 'popIn',
    exit: 'fadeOutLeft',
    transition: { duration: 600 },
  })
  demo.cleanup.push(() => {
    placed.dispose()
    source.dispose()
    spring.dispose()
    a.dispose()
    b.dispose()
    c.dispose()
  })
  const track = a.animate({ x: 40 }, { duration: 2000 })
  bind(a, { x: source })
  bind(b, { x: spring, scale: spring.to([0, 225], [1, 1.2]) })
  assert.equal(await track.finished, false)
  demo.label.stringValue = 'A spring follows a moving target'
  source.set(205)
  for (let i = 0; i < 40 && spring.get() === 0; i++) await wait(10)
  console.log(
    'Follower first frame',
    spring.get(),
    spring.getVelocity(),
    'occlusion',
    leader.window.occlusionState,
    'visible',
    leader.window.visible,
    'reduced',
    NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion,
  )
  assert(b.read('x') > 0 && b.read('x') < 205, 'follower position ' + b.read('x'))
  const incoming = spring.getVelocity()
  assert(incoming > 0)
  source.set(120)
  await wait(650)
  assert(Math.abs(b.read('x') - 120) < 2)
  demo.label.stringValue = 'Decay stops at the edge'
  const decay = source.decay(700, { bounds: [0, 255] })
  assert.equal(await Promise.race([decay.finished, wait(3000).then(() => false)]), true)
  assert.equal(source.get(), 255)
  await wait(450)
  demo.label.stringValue = 'Interruption keeps the detail view'
  const exit = placed.hide()
  await wait(160)
  assert.equal(detail.enabled, false)
  const show = placed.show()
  assert.equal(await exit.finished, false)
  assert.equal(await show.finished, true)
  assert(!detail.hidden && detail.enabled)
  await wait(300)
  demo.label.stringValue = 'Exit finishes before hiding'
  await placed.hide().finished
  assert(detail.hidden)
  await wait(300)
  demo.label.stringValue = 'Pop in'
  await placed.show().finished
  assert(!detail.hidden)
  const reduced = motionValue(0, { ...options, reducedMotion: 'always' })
  const handle = reduced.springTo(70)
  assert.equal(await handle.finished, true)
  assert.equal(reduced.get(), 70)
  reduced.dispose()
  console.log(
    'AppKit source, follower, mapping, decay, interrupted presence and reduced motion passed.',
  )
})
