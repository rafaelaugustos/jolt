import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow } from './appkit-window.mjs'
import {
  appKitMotion,
  motionScope,
  motionValue,
  springValue,
} from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Window activity')
demo.window.level = 4
demo.window.styleMask |= NSWindowStyleMask.Miniaturizable
const card = demo.card('Library', 22, 160, 140),
  status = demo.card('Pinned', 22, 75, 140)
await demo.run(async () => {
  const scope = motionScope(card),
    a = appKitMotion(card),
    b = scope.own(appKitMotion(status))
  const v = scope.own(motionValue(0, { view: card })),
    f = scope.own(springValue(v, { view: card, duration: 1500, bounce: 0 }))
  demo.cleanup.push(a.dispose, scope.dispose)
  const run = a.animate({ x: 290 }, { duration: 2100, ease: 'linear' }),
    manual = b.animate({ x: 160 }, { duration: 1200, ease: 'linear' })
  v.set(100)
  demo.label.stringValue = 'One track paused · minimize the window'
  await wait(260)
  manual.pause()
  const pinned = b.read('x')
  console.log('Minimizing test window')
  demo.window.miniaturize(null)
  await wait(600)
  assert(demo.window.miniaturized)
  const x = a.read('x'),
    value = f.get()
  await wait(600)
  assert(Math.abs(a.read('x') - x) < 1)
  assert.equal(f.get(), value)
  console.log('Verified minimized hold; restoring test window')
  demo.window.deminiaturize(null)
  demo.window.makeKeyAndOrderFront(null)
  await wait(270)
  assert(a.read('x') > x + 5)
  assert(manual.paused)
  assert(Math.abs(b.read('x') - pinned) < 1)
  demo.label.stringValue = 'Visible again · the manually paused track holds'
  assert.equal(await Promise.race([run.finished, wait(5000).then(() => false)]), true)
  manual.play()
  assert.equal(await Promise.race([manual.finished, wait(5000).then(() => false)]), true)
  const pending = scope.own(a).animate({ x: 42 })
  scope.dispose()
  assert.equal(await pending.finished, false)
})
