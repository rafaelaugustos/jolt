import { describe, expect, it } from 'vitest'
import { delayPlans, prepareArrival } from '../../src/web/arrival.js'
import type { WebAnimation } from '../../src/web/public.js'
import { createViewportEntrance } from '../../src/web/viewport.js'
import { arrival } from '../../test/fixtures/viewport-arrival.js'

class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function page() {
  const observers: { callback(records: unknown[]): void }[] = []
  const window = {
    IntersectionObserver: class extends Observer {
      constructor(readonly callback: (records: unknown[]) => void) {
        super()
        observers.push(this)
      }
    },
    MutationObserver: Observer,
    ResizeObserver: Observer,
    AbortController,
    HTMLElement: class {},
    addEventListener() {},
  }
  const document = {
    defaultView: window,
    hidden: false,
    documentElement: {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as Document
  const element = () =>
    ({
      isConnected: true,
      ownerDocument: document,
      getRootNode: () => document,
      getClientRects: () => [{}],
    }) as unknown as HTMLElement
  return { document, observers, element }
}

describe('Web viewport arrival order', () => {
  it('staggers by arrival order within each pass, as the native entry does', () => {
    const { document, observers, element } = page()
    const targets = Array.from({ length: 6 }, element)
    const played: [number, number][] = []
    createViewportEntrance(
      targets,
      {},
      {
        document,
        alive: () => true,
        reduced: () => false,
        preference: () => () => {},
        stagger: arrival.stagger,
        play(index, delay) {
          played.push([index, delay])
          return { finished: new Promise(() => {}), stop() {} } as unknown as WebAnimation
        },
        forget() {},
      },
    )
    const delays = arrival.passes.map((pass) => {
      played.length = 0
      observers.at(-1)!.callback(
        pass.map((index) => ({
          target: targets[index],
          isIntersecting: true,
          intersectionRatio: 1,
          intersectionRect: { width: 10, height: 10 },
        })),
      )
      expect(played.map(([index]) => index)).toEqual(pass)
      return played.map(([, delay]) => delay)
    })
    expect(delays).toEqual(arrival.delays)
  })

  it('prepares one plan set and shifts a copy for each start', () => {
    const { plans, stagger } = prepareArrival(
      { opacity: [0, 1] },
      { duration: 300, delay: 20, stagger: { each: 70, from: 'center' } },
      new Map(),
    )
    expect(stagger).toEqual({ each: 70, from: 'center' })
    expect(plans[0]!.transition.delay).toBe(20)
    const later = delayPlans(plans, 140)
    expect(later[0]!.transition.delay).toBe(160)
    expect(plans[0]!.transition.delay).toBe(20)
    expect(() => prepareArrival({ opacity: [0, 1] }, { stagger: -1 }, new Map())).toThrow(
      RangeError,
    )
  })
})
