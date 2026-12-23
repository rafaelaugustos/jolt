import { expect, test } from '@playwright/test'
import { createScene } from '../../src/core/sampled-scene.js'
import type { CurveDescription } from '../../src/core/description.js'

const steps: {
  target: string
  at: number
  motion: { keyframes: Record<string, number[]>; transition: CurveDescription }
}[] = [
  {
    target: 'card',
    at: 0,
    motion: {
      keyframes: { x: [0, 240], rotate: [0, 30] },
      transition: { type: 'spring', stiffness: 170, damping: 14 },
    },
  },
  {
    target: 'card',
    at: 180,
    motion: {
      keyframes: { opacity: [0.2, 1, 0.6], scale: [1, 1.4, 0.9] },
      transition: { duration: 900, ease: 'easeInOut', times: [0, 0.3, 1] },
    },
  },
  {
    target: 'card',
    at: 60,
    motion: {
      keyframes: { y: [0, 120] },
      transition: { type: 'gravity', acceleration: 2400, restitution: 0.5 },
    },
  },
]

test('a scene sampled in Node matches the Web engine at every instant', async ({
  page,
}) => {
  const scene = createScene(
    { version: 1, sequences: { main: { steps } } },
    // A seekable timeline holds each first keyframe from zero; a sequence step does not.
    { nodes: { card: { opacity: 0.2 } } },
  )
  const times = Array.from({ length: 41 }, (_, i) => (scene.duration * i) / 40)
  await page.goto('/')
  const live = await page.evaluate(
    ({ steps, times }) => {
      const target = lab.makeTarget()
      const played = jolt.seekableTimeline(
        lab.createWebRuntime(document),
        steps.map(({ motion, at }) => ({
          target,
          at,
          keyframes: motion.keyframes,
          transition: motion.transition as never,
        })),
        { paused: true },
      )
      const poses = times.map((time) => {
        played.progress = time / played.duration!
        const matrix = new DOMMatrix(getComputedStyle(target).transform)
        return {
          x: matrix.e,
          y: matrix.f,
          rotate: (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI,
          scaleX: Math.hypot(matrix.a, matrix.b),
          opacity: Number(getComputedStyle(target).opacity),
        }
      })
      const duration = played.duration!
      played.stop()
      return { poses, duration }
    },
    { steps, times },
  )
  expect(live.duration).toBeCloseTo(scene.duration, 3)
  times.forEach((time, index) => {
    const sampled = scene.sampleAt(time).nodes.card as Record<string, number>
    for (const [property, tolerance] of Object.entries({
      x: 0.5,
      y: 0.5,
      rotate: 0.2,
      scaleX: 0.01,
      opacity: 0.01,
    }))
      expect(
        Math.abs(live.poses[index]![property as 'x'] - sampled[property]!),
        `${property} at ${time} ms`,
      ).toBeLessThan(tolerance)
  })
})
