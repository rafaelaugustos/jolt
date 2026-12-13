import { describe, expect, it } from 'vitest'
import type { MotionDocument } from '../src/core/description.js'
import { crossedEvents, sampleCurve, scrollPlan } from '../src/core/scroll-interaction.js'
import bottomSheet from './fixtures/descriptions/bottom-sheet.json'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import press from './fixtures/descriptions/press.json'
import swipeDismiss from './fixtures/descriptions/swipe-dismiss.json'

const doc = (value: unknown) => value as MotionDocument

describe('scroll plans from interaction descriptions', () => {
  it('runs the #630 bottom sheet graph on vertical scrolling', () => {
    const plan = scrollPlan(doc(bottomSheet), 'sheet', { height: 600 })
    expect(plan).toMatchObject({
      input: 'drag',
      target: 'panel',
      handle: 'handle',
      axis: 'y',
      value: 'y',
      range: [0, 600],
      initial: 360,
    })
    expect(plan.stops).toEqual([
      { value: 0 },
      { value: 360 },
      { value: 600, event: 'dismiss' },
    ])
    expect(plan.bindings).toEqual([
      {
        target: 'backdrop',
        property: 'opacity',
        curve: [
          [0, 0.4],
          [600, 0],
        ],
      },
    ])
    expect(crossedEvents(plan, 360, 0)).toEqual(['expanded'])
    expect(crossedEvents(plan, 0, 360)).toEqual([])
  })

  it('samples programs so a swipe fades the same way in both directions', () => {
    const plan = scrollPlan(doc(swipeDismiss), 'row', { width: 300 })
    expect(plan.range).toEqual([-300, 300])
    expect(plan.stops).toEqual([
      { value: -300, event: 'dismiss' },
      { value: 0 },
      { value: 300, event: 'dismiss' },
    ])
    const [opacity] = plan.bindings
    expect(opacity!.curve).toEqual([
      [-300, 0],
      [0, 1],
      [300, 0],
    ])
    expect(sampleCurve(opacity!.curve, -150)).toBeCloseTo(0.5)
    expect(sampleCurve(opacity!.curve, 1000)).toBe(0)
  })

  it('keeps bounds and stops and ignores physics the browser replaces', () => {
    const plan = scrollPlan(doc(dragSnap), 'card', { width: 240 })
    expect(plan.range).toEqual([0, 240])
    expect(plan.stops.map((stop) => stop.value)).toEqual([0, 120, 240])
    expect(plan.bindings).toEqual([])
  })

  it('rejects graphs that depend on time or on other input', () => {
    expect(() => scrollPlan(doc(press), 'button')).toThrow(/exactly one pan input/)
    const spring = structuredClone(bottomSheet) as unknown as MotionDocument
    ;(spring.interactions!.sheet as { values: Record<string, unknown> }).values.lag = {
      kind: 'spring',
      follow: 'y',
      spring: 'smooth',
    }
    expect(() => scrollPlan(spring, 'sheet', { height: 600 })).toThrow(/follows a spring/)
    const velocity = structuredClone(bottomSheet) as unknown as MotionDocument
    ;(velocity.interactions!.sheet!.bindings as unknown[]).push({
      target: 'panel',
      property: 'opacity',
      value: 'drag.velocityY',
    })
    expect(() => scrollPlan(velocity, 'sheet', { height: 600 })).toThrow(
      /only the drag position/,
    )
    const paint = structuredClone(bottomSheet) as unknown as MotionDocument
    ;(paint.interactions!.sheet!.bindings as unknown[]).push({
      target: 'panel',
      property: 'borderRadius',
      value: 'y',
    })
    expect(() => scrollPlan(paint, 'sheet', { height: 600 })).toThrow(/repaint/)
    expect(() => scrollPlan(doc(bottomSheet), 'sheet')).toThrow(/height/)
    expect(() => scrollPlan(doc(bottomSheet), 'missing', { height: 1 })).toThrow(
      /Unknown interaction/,
    )
  })

  it('needs the pan target to move with the drag value', () => {
    const moved = structuredClone(dragSnap) as unknown as {
      interactions: { card: { bindings: unknown[] } }
    }
    moved.interactions.card.bindings = [
      { target: 'card', property: 'opacity', value: 'x' },
    ]
    expect(() => scrollPlan(doc(moved), 'card', { width: 100 })).toThrow(/pan target/)
  })
})
