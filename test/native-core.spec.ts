import { Color } from '@nativescript/core'
import { describe, expect, it } from 'vitest'
import { animate, press, sequence, set } from '../src/index.js'
import { fullEngine } from '../src/full-engine.js'
import { createView, driver } from './helpers.js'

const engine =
  /runs on the full engine\. Call fullEngine\(\) from @rafaelaugusto\/jolt\/engine/

describe('native core without the full engine', () => {
  it('animates transforms, opacity and colors', async () => {
    const view = createView()
    view.backgroundColor = new Color('red')
    const animation = animate(view, { x: 40, opacity: 0.5, backgroundColor: 'blue' })
    driver.advance(10000)
    expect(await animation).toBe(true)
    expect(view.translateX).toBe(40)
    expect(view.opacity).toBe(0.5)
    expect(view.backgroundColor.argb).toBe(new Color('blue').argb)
  })

  it('presses without layers', () => {
    const view = createView()
    const remove = press(view, { scale: 0.9 })
    view.touch('down')
    driver.advance(1000)
    expect(view.scaleX).toBeCloseTo(0.9)
    remove()
  })

  it('names fullEngine() for layers, paths, haptics and decorations', () => {
    const view = createView()
    expect(() => animate(view, { x: 10 }, { layer: 'nudge' })).toThrow(engine)
    expect(() => animate(view, { path: 'M0 0 L10 10' })).toThrow(engine)
    expect(() => animate(view, { x: 10 }, { haptic: 'light' })).toThrow(engine)
    expect(() => animate(view, { borderRadius: 12 })).toThrow(engine)
    expect(() => set(view, { shadowOpacity: 0.4 })).toThrow(engine)
    expect(() => sequence([[view, { elevation: 4 }]])).toThrow(engine)
    expect(() => press(view, { scale: 0.9 }, { layer: 'press' })).toThrow(engine)
  })

  it('throws before it interrupts what is already playing', () => {
    const view = createView()
    animate(view, { x: [0, 100] }, { duration: 1000, ease: 'linear' })
    driver.advance(500)
    expect(() => animate(view, { x: 0, borderRadius: 8 })).toThrow(engine)
    expect(driver.last('x').stopped).toBe(false)
  })

  it('plays every option once fullEngine() ran', async () => {
    fullEngine()
    const view = createView()
    const played = [
      animate(view, { x: 10 }, { layer: 'nudge', duration: 100 }),
      animate(view, { borderRadius: 12 }, { duration: 100, haptic: 'light' }),
      animate(createView(), { path: 'M0 0 L10 10' }, { duration: 100 }),
    ]
    driver.advance(1000)
    expect(await Promise.all(played)).toEqual([true, true, true])
    expect(view.borderRadius).toBe(12)
  })
})
