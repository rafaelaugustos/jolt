import { describe, expect, it } from 'vitest'
import { animate } from '../src/index.js'
import { cubicBezier, resolveEasing, type Easing } from '../src/core/easing.js'
import { presets } from '../src/core/presets.js'
import { origamiSpring, springs } from '../src/core/transition.js'
import {
  assertDocument,
  describeMotion,
  describePreset,
  describeTransition,
  motionArguments,
  parametersOf,
  resolveParameters,
  validateDocument,
  type MotionDocument,
  type PresetName,
} from '../src/core/description.js'
import type { AnimateOptions, Keyframes } from '../src/types.js'
import { createView, driver } from './helpers.js'
import bottomSheet from './fixtures/descriptions/bottom-sheet.json'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import press from './fixtures/descriptions/press.json'
import swipeDismiss from './fixtures/descriptions/swipe-dismiss.json'

const roundTrip = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const names = Object.keys(presets) as PresetName[]

function played(keyframes: unknown, options: unknown) {
  const view = createView()
  driver.played = []
  animate(view, keyframes as Keyframes, options as AnimateOptions)
  return driver.played.map(({ track }) => ({
    property: track.property,
    delay: track.delay,
    duration: track.duration,
    repeat: track.repeat,
    reverse: track.reverse,
    times: track.times,
    values: track.values,
  }))
}

describe('presets as descriptions', () => {
  it.each(names)('%s survives JSON and validates on both platforms', (name) => {
    const motion = describePreset(name)
    expect(roundTrip(motion)).toEqual(motion)
    const document = { version: 1, motions: { [name]: motion } }
    for (const platform of ['ios', 'android', 'web'] as const)
      expect(validateDocument(document, { platform })).toEqual([])
  })

  it.each(names)('%s gives back the arguments it was described from', (name) => {
    const preset = presets[name] as { keyframes: object; transition?: object }
    const { keyframes, options } = motionArguments(roundTrip(describePreset(name)))
    expect(keyframes).toEqual(preset.keyframes)
    expect(options).toEqual(preset.transition)
  })

  it.each(names)('%s hands the driver the same tracks as the preset', (name) => {
    const { keyframes, options } = motionArguments(roundTrip(describePreset(name)))
    const preset = presets[name] as { keyframes: object; transition?: object }
    const tracks = played(preset.keyframes, preset.transition)
    expect(tracks.length).toBeGreaterThan(0)
    expect(tracks.every((track) => track.values.length > 0)).toBe(true)
    expect(played(keyframes, options)).toEqual(tracks)
  })
})

describe('curves', () => {
  it('keeps spring names and physical springs as data', () => {
    expect(describeMotion({ x: 100 }, 'bouncy')).toEqual({
      keyframes: { x: 100 },
      transition: 'bouncy',
    })
    const origami = describeTransition(origamiSpring({ friction: 7, tension: 40 }))
    expect(roundTrip(origami)).toEqual(origamiSpring({ friction: 7, tension: 40 }))
    expect(describeTransition(springs.snappy)).toEqual(springs.snappy)
  })

  it('keeps named easings and the control points of cubicBezier()', () => {
    const named = describeTransition({ duration: 200, ease: resolveEasing('easeOut') })
    expect(named.ease).toBe('easeOut')
    const custom = describeTransition({
      duration: 200,
      ease: cubicBezier(0.2, 0.8, 0.2, 1),
    })
    expect(custom.ease).toEqual([0.2, 0.8, 0.2, 1])
  })

  it('samples easing callbacks it cannot name', () => {
    const square = (p: number) => p * p
    const described = roundTrip(describeTransition({ duration: 200, ease: square }))
    const { options } = motionArguments({ keyframes: { x: 1 }, transition: described })
    const ease = resolveEasing((options as { ease: Easing }).ease)
    for (let p = 0; p <= 1; p += 0.01)
      expect(Math.abs(ease(p) - square(p))).toBeLessThan(1e-4)
  })

  it('writes endless repeats as "infinite"', () => {
    const described = describeTransition({
      duration: 400,
      repeat: Infinity,
      repeatType: 'reverse',
    })
    expect(roundTrip(described)).toEqual({
      duration: 400,
      repeat: 'infinite',
      repeatType: 'reverse',
    })
    const { options } = motionArguments({
      keyframes: { opacity: [1, 0.4] },
      transition: described,
    })
    expect((options as AnimateOptions).repeat).toBe(Infinity)
  })

  it('resolves curves by id from the document', () => {
    const document: MotionDocument = {
      version: 1,
      curves: { enter: { type: 'spring', duration: 450, bounce: 0.1 } },
      motions: { enter: { keyframes: { y: [16, 0] }, transition: 'enter', stagger: 30 } },
    }
    expect(validateDocument(document)).toEqual([])
    expect(motionArguments(document.motions!.enter!, document)).toEqual({
      keyframes: { y: [16, 0] },
      options: { type: 'spring', duration: 450, bounce: 0.1, stagger: 30 },
    })
  })

  it('refuses callbacks it cannot describe', () => {
    expect(() => describeMotion({ x: () => 1 })).toThrow(TypeError)
  })
})

describe('parameters', () => {
  const themed: MotionDocument = {
    version: 1,
    parameters: { enterDuration: 220, releaseBounce: 0.3 },
    motions: {
      enter: {
        keyframes: { opacity: [0, 1] },
        transition: { duration: { param: 'enterDuration', scale: 1.8 } },
      },
      release: {
        keyframes: { scale: 1 },
        transition: { type: 'spring', bounce: { param: 'releaseBounce', max: 0.2 } },
      },
    },
  }

  it('lists what a description still needs and resolves it with defaults', () => {
    expect([...parametersOf(themed)]).toEqual(['enterDuration', 'releaseBounce'])
    const resolved = resolveParameters(themed, {}, themed.parameters)
    expect(resolved.motions!.enter!.transition).toEqual({ duration: 396 })
    expect(resolved.motions!.release!.transition).toEqual({ type: 'spring', bounce: 0.2 })
    expect(parametersOf(resolved.motions).size).toBe(0)
    expect(validateDocument(resolved)).toEqual([])
  })

  it('needs every parameter resolved before playing', () => {
    expect(() => motionArguments(themed.motions!.enter!)).toThrow(TypeError)
    expect(() => resolveParameters({ param: 'missing' }, {})).toThrow(RangeError)
  })
})

describe('interaction graphs', () => {
  const graphs = {
    'drag with snap': dragSnap,
    press,
    'bottom sheet': bottomSheet,
    'swipe to dismiss': swipeDismiss,
  }

  it.each(Object.entries(graphs))('%s validates and survives JSON', (_, graph) => {
    expect(validateDocument(graph)).toEqual([])
    for (const platform of ['ios', 'android', 'web'] as const)
      expect(validateDocument(graph, { platform })).toEqual([])
    expect(roundTrip(graph)).toEqual(graph)
  })

  it('resolves measured sizes supplied at bind time', () => {
    assertDocument(bottomSheet)
    expect([...parametersOf(bottomSheet.interactions)]).toEqual([
      'height',
      'backdropOpacity',
    ])
    const resolved = resolveParameters(
      bottomSheet,
      { height: 600 },
      bottomSheet.parameters,
    )
    const y = resolved.interactions!.sheet!.values!.y as {
      initial: number
      release: object
    }
    expect(y.initial).toBe(360)
    expect(y.release).toMatchObject({
      snap: [0, 360],
      dismiss: { to: 600, distance: 150, velocity: 1200, event: 'dismiss' },
    })
    expect(parametersOf(resolved.interactions).size).toBe(0)
    expect(() => resolveParameters(bottomSheet, {}, bottomSheet.parameters)).toThrow(
      /height/,
    )
  })
})

describe('sequences', () => {
  it('refer to motions by name and mark cues for the app', () => {
    const document = {
      version: 1,
      motions: { enter: describePreset('fadeInUp') },
      sequences: {
        intro: {
          steps: [
            { target: 'title', motion: 'enter' },
            { target: 'cards', motion: 'enter', at: '-100' },
            { cue: 'ready', at: '+50' },
          ],
        },
      },
    }
    expect(validateDocument(document)).toEqual([])
  })
})

describe('validation', () => {
  const issues = (document: unknown, platform?: 'ios' | 'android' | 'web') =>
    validateDocument(document, { platform }).map(
      ({ path, message }) => `${path}: ${message}`,
    )

  it('rejects the wrong version and unknown keys', () => {
    expect(issues({ version: 2, extra: {} })).toEqual([
      'version: Must be 1.',
      'extra: Is not a document key.',
    ])
  })

  it('checks properties against the platform', () => {
    const motion = {
      keyframes: { elevation: 4, shadowRadius: 6, borderTopLeftRadius: 8, wobble: 1 },
    }
    const on = (platform: 'ios' | 'android' | 'web') =>
      issues({ version: 1, motions: { m: motion } }, platform)
    expect(on('web')).toEqual([
      'motions.m.keyframes.elevation: "elevation" does not play on web.',
      'motions.m.keyframes.wobble: Unknown property "wobble".',
    ])
    expect(on('ios')).toEqual([
      'motions.m.keyframes.elevation: "elevation" does not play on ios.',
      'motions.m.keyframes.borderTopLeftRadius: "borderTopLeftRadius" does not play on ios.',
      'motions.m.keyframes.wobble: Unknown property "wobble".',
    ])
    expect(on('android')).toEqual([
      'motions.m.keyframes.shadowRadius: "shadowRadius" does not play on android.',
      'motions.m.keyframes.borderTopLeftRadius: "borderTopLeftRadius" does not play on android.',
      'motions.m.keyframes.wobble: Unknown property "wobble".',
    ])
    expect(
      issues({ version: 1, motions: { m: { keyframes: { x: '10%' } } } }, 'android'),
    ).toEqual(['motions.m.keyframes.x: Native keyframes take strings for colors only.'])
  })

  it('checks curves', () => {
    const curve = (transition: unknown) =>
      issues({ version: 1, motions: { m: { keyframes: { x: 1 }, transition } } })
    expect(curve('missing')).toEqual(['motions.m.transition: Unknown curve "missing".'])
    expect(curve({ stiffness: 200, ease: 'easeOut' })).toEqual([
      'motions.m.transition: A spring has no ease, times or easeTrack.',
    ])
    expect(curve({ duration: 200, repeat: Infinity })).toEqual([
      'motions.m.transition.repeat: Must be a whole number of repeats or "infinite".',
    ])
    expect(curve({ duration: 200, ease: 'wobbly' })).toEqual([
      'motions.m.transition.ease: Must be an easing name, four control points or { samples }.',
    ])
    expect(curve({ duration: { param: 'speed' } })).toEqual([
      'motions.m.transition.duration: Parameter "speed" is not declared.',
    ])
    expect(curve({ duration: 300, times: [0, 0.6, 0.4] })).toEqual([
      'motions.m.transition.times: Must be at least two ascending offsets between 0 and 1.',
    ])
  })

  it('checks references, programs and cycles in interactions', () => {
    const graph = {
      version: 1,
      interactions: {
        loop: {
          inputs: { pan: { kind: 'pan', target: 'card' } },
          values: {
            a: { kind: 'spring', follow: 'b', spring: 'smooth' },
            b: { kind: 'program', inputs: ['a'], program: [{ op: 'input', a: 3 }] },
            c: { kind: 'drag', input: 'missing', axis: 'z' },
          },
          bindings: [
            { target: 'card', property: 'x', value: 'pan.z' },
            {
              target: 'card',
              property: 'opacity',
              value: 'a',
              map: { input: [1, 0], output: [0, 1] },
            },
          ],
        },
      },
    }
    expect(issues(graph)).toEqual([
      'interactions.loop.values.b.program: A scalar graph must be acyclic and reference existing inputs.',
      'interactions.loop.values.c.input: Must name a pan, pinch or rotate input.',
      'interactions.loop.values.c.axis: Must be x or y.',
      'interactions.loop.values.a: Depends on itself.',
      'interactions.loop.bindings.0.value: Unknown value or input channel "pan.z".',
      'interactions.loop.bindings.1.map.input: Must increase.',
    ])
  })

  it('checks sequence steps', () => {
    expect(
      issues({
        version: 1,
        sequences: { s: { steps: [{ target: 't', motion: 'gone', at: 'soon' }] } },
      }),
    ).toEqual([
      'sequences.s.steps.0.at: Must be milliseconds, "<", "+ms" or "-ms".',
      'sequences.s.steps.0.motion: Unknown motion "gone".',
    ])
  })

  it('throws every issue at once', () => {
    expect(() =>
      assertDocument({ version: 1, motions: { m: { keyframes: {} } } }),
    ).toThrow(/motions\.m\.keyframes: Needs at least one property or a path\./)
  })
})
