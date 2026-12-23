import { expect, test } from '@playwright/test'
import { createScene } from '../../src/core/sampled-scene.js'
import { stageScene } from '../../src/core/scene-stage.js'
import type { MotionDocument } from '../../src/core/description.js'
import { directedDocument, directedStaging } from './directed.js'

test('recordElements turns a running Web animation into a document', async ({ page }) => {
  await page.goto('/')
  const recorded = await page.evaluate(async () => {
    const runtime = lab.createWebRuntime(document, { reducedMotion: 'never' })
    const card = lab.makeTarget()
    const still = lab.makeTarget()
    runtime.set(card, { x: 0, rotate: 0, opacity: 1 })
    const recording = lab.recordElements({ card, still })
    await runtime.animate(
      card,
      { x: [0, 240], rotate: [0, 150], opacity: [1, 0.4], scale: [1, 1.5] },
      { duration: 500, ease: 'linear' },
    )
    recording.cue('landed')
    await new Promise((resolve) => setTimeout(resolve, 120))
    const result = recording.stop()
    const again = recording.stop()
    const copy = lab.makeTarget()
    const take = result.motions.card!
    const replay = runtime.animate(copy, take.keyframes, take.transition)
    await replay.ready
    replay.pause()
    replay.progress = 0.5
    const half = new DOMMatrix(getComputedStyle(copy).transform)
    replay.play()
    await replay
    const final = new DOMMatrix(getComputedStyle(copy).transform)
    const replayed = {
      half: half.e,
      x: final.e,
      turn: Math.atan2(final.b, final.a) * (180 / Math.PI),
      opacity: Number(getComputedStyle(copy).opacity),
    }
    const spun = lab.makeTarget()
    runtime.set(spun, { rotate: 0 })
    const turning = lab.recordElements({ spun })
    for (const rotate of [100, 200, 300, 400]) {
      runtime.set(spun, { rotate })
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      )
    }
    const turns = turning.stop().motions.spun!.keyframes.rotate!
    const cancelled = lab.recordElements({ card })
    cancelled.cancel()
    let refused = ''
    try {
      cancelled.stop()
    } catch (error) {
      refused = String(error)
    }
    runtime.dispose()
    return { result, same: result === again, refused, replayed, turns }
  })
  const motions = recorded.result as MotionDocument
  expect(recorded.same).toBe(true)
  expect(recorded.refused).toContain('cancelled')
  expect(Object.keys(motions.motions!)).toEqual(['card'])
  const scene = createScene(motions)
  expect(scene.duration).toBeGreaterThan(500)
  expect(scene.duration).toBeLessThan(5000)
  expect(scene.cues.map((cue) => cue.name)).toEqual(['landed'])
  const end = scene.sampleAt(scene.duration).nodes.card as Record<string, number>
  expect(end.x).toBeCloseTo(240, 0)
  expect(end.rotate).toBeCloseTo(150, 0)
  expect(recorded.turns.at(-1), 'a turn past 180° keeps its direction').toBeCloseTo(
    400,
    0,
  )
  expect(end.opacity).toBeCloseTo(0.4, 1)
  expect(end.scaleX).toBeCloseTo(1.5, 1)
  expect(end.scaleY).toBeCloseTo(1.5, 1)
  const at = (time: number) => scene.sampleAt(time).nodes.card as Record<string, number>
  let before = 0
  let after = scene.duration
  for (let step = 0; step < 30; step++) {
    const time = (before + after) / 2
    if (at(time).x! < 120) before = time
    else after = time
  }
  const middle = at(after)
  expect(middle.x).toBeCloseTo(120, 0)
  expect(Math.abs(middle.rotate! - 75), 'channels stay in step').toBeLessThan(4)
  expect(Math.abs(middle.opacity! - 0.7)).toBeLessThan(0.03)
  expect(Math.abs(middle.scaleX! - 1.25)).toBeLessThan(0.03)
  const half = scene.sampleAt(scene.duration / 2).nodes.card as Record<string, number>
  expect(recorded.replayed.half, 'animate() follows the recorded timing').toBeCloseTo(
    half.x!,
    0,
  )
  expect(recorded.replayed.x).toBeCloseTo(240, 0)
  expect(recorded.replayed.turn).toBeCloseTo(150, 0)
  expect(recorded.replayed.opacity).toBeCloseTo(0.4, 1)
  const keyframes = motions.motions!.card!.keyframes.x as number[]
  expect(keyframes.length, 'a straight move needs few keyframes').toBeLessThan(12)
})

test('a staged scene gives the same frames in the browser and in Node', async ({
  page,
}) => {
  await page.goto('/')
  for (const camera of [undefined, 'follow', 'frame'] as const) {
    const staged = stageScene(createScene(directedDocument), directedStaging(760, camera))
    const times = Array.from({ length: 25 }, (_, index) => (staged.duration * index) / 24)
    const live = await page.evaluate(
      ({ camera, times }) => {
        const staged = lab.stageScene(
          lab.createScene(lab.directedDocument),
          lab.directedStaging(760, camera),
        )
        return {
          duration: staged.duration,
          frames: [...times].reverse().map(staged.sampleAt),
        }
      },
      { camera, times },
    )
    expect(live.duration).toBe(staged.duration)
    live.frames.reverse().forEach((frame, index) => {
      const expected = staged.sampleAt(times[index]!)
      expect(Object.keys(frame.nodes).sort()).toEqual(Object.keys(expected.nodes).sort())
      for (const [node, values] of Object.entries(expected.nodes))
        for (const [property, value] of Object.entries(values))
          expect(
            Math.abs((frame.nodes[node]![property] as number) - (value as number)),
            `${camera} ${node}.${property} at ${times[index]}`,
          ).toBeLessThan(1e-6)
      expect(frame.camera?.zoom ?? 1).toBeCloseTo(expected.camera?.zoom ?? 1, 6)
    })
  }
})

test('the directed demo draws what the scene samples and keeps its rules', async ({
  page,
}) => {
  await page.goto('/?demo=directed')
  const inside = async () => {
    const [label, view, wall] = await Promise.all(
      ['#label', '#viewport', '#wall'].map((id) => page.locator(id).boundingBox()),
    )
    expect(label!.x).toBeGreaterThanOrEqual(view!.x)
    expect(label!.x + label!.width).toBeLessThanOrEqual(view!.x + view!.width + 0.5)
    const apart =
      label!.x + label!.width <= wall!.x + 1 ||
      label!.x >= wall!.x + wall!.width - 1 ||
      label!.y + label!.height <= wall!.y + 1 ||
      label!.y >= wall!.y + wall!.height - 1
    expect(apart, 'the label never covers the wall').toBe(true)
  }
  for (const time of [0, 900, 1300, 2000, 2350]) {
    await page.locator('#time').fill(String(time))
    await inside()
    const drawn = await page.evaluate((time) => {
      const expected = directed.sample(time).nodes.lead as Record<string, number>
      const matrix = new DOMMatrix(
        getComputedStyle(document.querySelector('#lead')!).transform,
      )
      return { x: matrix.e - expected.x!, y: matrix.f - expected.y! }
    }, time)
    expect(Math.abs(drawn.x)).toBeLessThan(0.01)
    expect(Math.abs(drawn.y)).toBeLessThan(0.01)
  }
  await page.locator('#time').fill('1300')
  const wide = await page.locator('#label').boundingBox()
  await page.click('#narrow')
  await inside()
  const narrow = await page.locator('#label').boundingBox()
  expect(narrow!.x).toBeLessThan(wide!.x)
  await page.locator('#time').fill('0')
  await page.click('#camera-frame')
  const framed = await page.evaluate(() => directed.shown()!.camera!.zoom)
  await page.click('#narrow')
  expect(await page.evaluate(() => directed.shown()!.camera!.zoom)).toBeGreaterThan(
    framed,
  )
  await page.click('#camera-follow')
  await page.click('#play')
  await expect(page.locator('#status')).toContainText(/^3\d\d\d of (3\d\d\d) ms/, {
    timeout: 8000,
  })
  expect(
    await page.locator('#sun').evaluate((sun) => getComputedStyle(sun).filter),
  ).toContain('blur')
})

test('the record demo captures a real drag and replays it', async ({ page }) => {
  await page.goto('/?demo=record')
  await page.click('#record')
  const card = (await page.locator('#card').boundingBox())!
  const x = card.x + card.width / 2
  const y = card.y + card.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 20; step++) {
    await page.mouse.move(x + step * 9, y - step * 3)
    await page.waitForTimeout(16)
  }
  await page.mouse.up()
  await page.waitForTimeout(1500)
  await page.click('#stop')
  const status = (await page.locator('#status').textContent())!
  const [keyframes, duration, reach] = status.match(/\d+/g)!.map(Number)
  expect(keyframes).toBeGreaterThan(4)
  expect(duration).toBeGreaterThan(1500)
  expect(Math.abs(reach! - 180)).toBeLessThan(12)
  expect(status).toContain('cues release')
  await expect(page.locator('#json')).toContainText('"motions"')
  await page.locator('#time').fill(String(Math.round(duration! * 0.2)))
  const ghost = await page.evaluate(
    () => new DOMMatrix(getComputedStyle(document.querySelector('#ghost')!).transform).e,
  )
  expect(ghost).toBeGreaterThan(20)
})

declare global {
  var directed: {
    sample(time: number): ReturnType<ReturnType<typeof stageScene>['sampleAt']>
    shown(): ReturnType<ReturnType<typeof stageScene>['sampleAt']> | undefined
  }
}
