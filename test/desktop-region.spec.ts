import { expect, it, vi } from 'vitest'
import { finiteMotion, type DesktopProperty } from '../src/desktop/finite.js'
import {
  animateLayout,
  viewportEnter,
  scrollLinked,
  scrollValue,
  stagger,
} from '../src/desktop/region.js'
function surface(x = 0, y = 0) {
  const target = { x, y, width: 40, height: 40 }
  const values: Record<DesktopProperty, number> = {
    x: 0,
    y: 0,
    opacity: 1,
    scaleX: 1,
    scaleY: 1,
    rotate: 0,
  }
  const plays: {
    property: DesktopProperty
    values: readonly number[]
    duration: number
    finish(): void
  }[] = []
  const owner = finiteMotion(
    target,
    (property) => ({
      read: () => values[property],
      write: (value) => {
        values[property] = value
      },
      play(track, done) {
        plays.push({
          property,
          values: track.values,
          duration: track.duration,
          finish() {
            values[property] = track.to
            done()
          },
        })
        return () => {}
      },
    }),
    () => false,
  )
  return { target, owner, plays, values }
}
const frame = (target: object) => target as ReturnType<typeof surface>['target']
function scroll() {
  const port = { x: 0, y: 0, width: 100, height: 100 }
  const events = new Set<() => void>()
  return {
    source: {
      viewport: () => port,
      frame,
      subscribe(listener: () => void) {
        events.add(listener)
        return () => {
          events.delete(listener)
        }
      },
    },
    events,
    move(y: number) {
      port.y = y
      for (const event of events) event()
    },
  }
}
it('staggers only the current arrivals and disconnects event-driven scroll work', async () => {
  const root = scroll(),
    first = surface(0, 60),
    second = surface(0, 140)
  const entry = viewportEnter(
    root.source,
    [first.owner, second.owner],
    { x: [20, 0] },
    { amount: 'all', margin: { bottom: 10 }, transition: { duration: 50, stagger: 200 } },
  )
  expect(first.plays).toHaveLength(1)
  expect(second.plays).toHaveLength(0)
  root.move(75)
  expect(second.plays[0]?.duration).toBe(50)
  second.plays[0]!.finish()
  await Promise.resolve()
  root.move(0)
  root.move(75)
  expect(second.plays).toHaveLength(1)
  const off = scrollLinked(
    root.source,
    first.owner,
    { scale: [1, 2, 1], opacity: [1, 0] },
    { range: [0, 100] },
  )
  expect(first.values.scaleX).toBe(1.5)
  expect(first.values.opacity).toBe(0.25)
  const changed = vi.fn()
  const unsubscribe = scrollValue(root.source).subscribe(changed)
  root.move(0)
  expect(first.values.opacity).toBe(1)
  expect(changed).toHaveBeenCalledWith(0)
  off()
  unsubscribe()
  entry.dispose()
  expect(root.events.size).toBe(0)
})
it('captures the presented translation during retargeting and only hands back completed exits', async () => {
  const a = surface(),
    b = surface(0, 50),
    inserted = surface(0, 55)
  a.values.y = 18
  const play = animateLayout([a.owner, b.owner], frame)
  a.target.y = 50
  const remove = vi.fn()
  const group = play([a.owner, inserted.owner], {
    exit: 'fadeOut',
    enter: { opacity: [0, 1] },
    onExit: remove,
    transition: { duration: 120 },
  })
  expect(a.plays.find((p) => p.property === 'y')?.values[0]).toBe(-32)
  expect(inserted.plays[0]?.values[0]).toBe(0)
  expect(remove).not.toHaveBeenCalled()
  b.owner.animate({ opacity: 1 }, { reducedMotion: true })
  for (const play of [...a.plays, ...b.plays, ...inserted.plays]) play.finish()
  expect(await group.finished).toBe(false)
  expect(remove).not.toHaveBeenCalled()
})
it('stops only the handles it created when a later group member rejects the request', async () => {
  const a = surface(),
    b = surface()
  b.owner.dispose()
  expect(() => stagger([a.owner, b.owner], { x: 20 })).toThrow(/disposed/)
  expect(a.plays.length).toBe(1)
})
