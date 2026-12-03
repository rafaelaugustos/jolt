import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, rect } from './appkit-window.mjs'
import {
  appKitMotion,
  animateSize,
  sharedElement,
  seekableTimeline,
  withTimelineCues,
  motionScope,
  motionStates,
  motionBehaviors,
  configure,
} from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Timeline and layout', 620, 370)
function label(text, x, y, w, h, color) {
  const v = NSTextField.labelWithString(text)
  v.frame = rect(x, y, w, h)
  v.font = NSFont.boldSystemFontOfSize(21)
  v.wantsLayer = true
  v.layer.backgroundColor = color.CGColor
  v.layer.cornerRadius = 8
  demo.window.contentView.addSubview(v)
  return v
}
const one = label('  Draft', 26, 185, 160, 58, NSColor.systemIndigoColor)
const two = label('  Proof', 26, 110, 160, 58, NSColor.systemTealColor)
const dest = label('  Draft', 335, 38, 243, 100, NSColor.systemIndigoColor)
dest.hidden = true
await demo.run(async () => {
  const scope = motionScope(one),
    a = scope.own(appKitMotion(one)),
    b = scope.own(appKitMotion(two))
  demo.cleanup.push(scope.dispose)
  const positions = []
  const track = seekableTimeline(
    [
      {
        owner: a,
        keyframes: { x: [0, 140] },
        transition: { duration: 1250, ease: 'linear' },
      },
      {
        owner: b,
        keyframes: { x: [0, 75] },
        transition: { duration: 1250, ease: 'linear' },
      },
    ],
    { paused: true, onProgress: (p) => positions.push(p) },
  )
  let cues = 0
  const scene = withTimelineCues(track, [
    {
      name: 'proof',
      at: 1000,
      effect() {
        cues++
        two.stringValue = '  Proof ✓'
      },
    },
  ])
  demo.cleanup.push(scene.dispose)
  demo.label.stringValue = 'Scrub two tracks · 25% / 50% / play'
  scene.progress = 0.25
  assert(Math.abs(a.read('x') - 35) < 1)
  await wait(450)
  scene.progress = 0.5
  assert(Math.abs(b.read('x') - 37.5) < 1)
  await wait(450)
  scene.play()
  assert(await scene.finished)
  assert.equal(cues, 1)
  const final = positions.length
  await wait(100)
  assert.equal(positions.length, final)
  demo.label.stringValue = 'Resize the frame · preserve the text'
  await animateSize(two, { width: 320, height: 75 }, { duration: 750 }).finished
  assert.equal(two.frame.size.width, 320)
  a.animate({ x: 0 }, { reducedMotion: true })
  const shared = sharedElement(one, dest)
  demo.cleanup.push(shared.dispose)
  demo.label.stringValue = 'Shared element · reverse mid-flight'
  const trip = shared.present({ duration: 940 })
  await wait(400)
  const back = shared.dismiss({ duration: 580 })
  assert.equal(await trip.finished, false)
  assert(await back.finished)
  assert(!one.hidden)
  assert(await shared.present({ duration: 700 }).finished)
  await wait(240)
  assert(await shared.dismiss({ duration: 690 }).finished)
  demo.label.stringValue = 'Named state and scope suspension'
  const states = motionStates({
    shift: [{ owner: a, values: { x: 155 }, transition: { duration: 1150 } }],
  })
  demo.cleanup.push(states.dispose)
  const lane = motionBehaviors(one, {
    move: {
      run: async (ctx) => {
        await ctx.wait(states.set('shift').finished)
      },
    },
  })
  demo.cleanup.push(lane.dispose)
  const run = lane.request('move')
  await wait(240)
  scope.suspend()
  const frozen = a.read('x')
  await wait(430)
  assert(Math.abs(a.read('x') - frozen) < 1)
  scope.resume()
  assert.equal((await run.finished).status, 'completed')
  configure({ reducedMotion: 'always' })
  await a.animate({ x: 0 }).finished
  configure({ reducedMotion: 'user' })
  await wait(500)
})
