import { describe, expect, it } from 'vitest'
import { sheetDescription, sheetScrollPlan } from '../src/web/scroll-sheet.js'
import { sheetGeometry } from '../src/core/sheet-geometry.js'
import { compileScrollPlan, sampleCurve } from '../src/core/scroll-interaction.js'

describe('specialized sheet scroll plan', () => {
  it('matches the interaction compiler at every stop and across clamped and tied ranges', () => {
    for (const height of [0, 1, 320, 720.5])
      for (const bottom of [0, 30])
        for (const dismissible of [true, false])
          for (const opacity of [0, 0.35, 1]) {
            const geometry = sheetGeometry(
              [150, '75%', 'content', 820],
              height,
              height,
              800,
              0,
              0,
              bottom,
              300,
            )
            const actual = sheetScrollPlan(geometry, opacity, dismissible)
            const expected = compileScrollPlan(
              sheetDescription(geometry, opacity, dismissible),
              'sheet',
            )
            expect(actual.range).toEqual(expected.range)
            expect(actual.stops).toEqual(expected.stops)
            const [from, to] = expected.range
            for (const offset of [
              geometry.height,
              ...expected.stops.map((s) => s.value),
              ...Array.from({ length: 65 }, (_, i) => from + ((to - from) * i) / 64),
            ])
              expect(sampleCurve(actual.bindings[0].curve, offset)).toBeCloseTo(
                sampleCurve(expected.bindings[0].curve, offset),
                9,
              )
          }
  })
})
