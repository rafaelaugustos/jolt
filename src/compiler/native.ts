import type { CurveTable } from '../core/curve-tables.js'
import { presets } from '../core/presets.js'
import type { Property } from '../core/properties.js'
import { curveTableKey, sampleCurveTable } from '../core/track.js'
import {
  fitTransition,
  hasCurve,
  mergeTransitions,
  resolveTransition,
  springs,
  type SpringName,
  type Transition,
} from '../core/transition.js'
import type { StaticCall } from './scan.js'

const viewProperties = new Set([
  'opacity',
  'x',
  'y',
  'scaleX',
  'scaleY',
  'rotate',
  'rotateX',
  'rotateY',
])
const transitionKeys = new Set([
  'type',
  'duration',
  'ease',
  'times',
  'easeTrack',
  'stiffness',
  'damping',
  'mass',
  'bounce',
  'velocity',
  'acceleration',
  'restitution',
  'delay',
  'repeat',
  'repeatType',
  'repeatDelay',
])

interface Normalized {
  base: Transition
  overrides: Record<string, Transition>
  relative?: boolean
  layer?: string
}

function spring(name: string): Transition {
  const found = springs[name as SpringName]
  if (!found) throw new TypeError(`Unknown spring "${name}".`)
  return found
}

function normalize(options: unknown): Normalized {
  if (options === undefined) return { base: {}, overrides: {} }
  if (typeof options === 'string') return { base: spring(options), overrides: {} }
  if (!options || typeof options !== 'object' || Array.isArray(options))
    throw new TypeError('Animation options must be an object or a spring name.')
  const base: Record<string, unknown> = {}
  const overrides: Record<string, Transition> = {}
  const normalized: Normalized = { base, overrides }
  for (const [key, value] of Object.entries(options)) {
    if (value === undefined || key === 'stagger' || key === 'haptic') continue
    if (key === 'relative') normalized.relative = value as boolean
    else if (key === 'layer') normalized.layer = value as string
    else if (transitionKeys.has(key)) base[key] = value
    else
      overrides[key] = typeof value === 'string' ? spring(value) : (value as Transition)
  }
  return normalized
}

/**
 * The trajectories a native `animate()` call samples when it starts from rest at normal
 * speed, as tables the app registers at startup. Calls that depend on the current value,
 * a layer, a path or a color are left to the runtime.
 */
export function nativeCurveTables(
  call: StaticCall,
  custom?: ReadonlyMap<string, unknown>,
): CurveTable[] {
  return missingCurveTables(call, custom)
}

/** Match the runtime's exact key before spending build time sampling a curve again. */
export function missingCurveTables(
  call: StaticCall,
  custom?: ReadonlyMap<string, unknown>,
  known?: ReadonlyMap<string, CurveTable>,
): CurveTable[] {
  const { animation, options } = call
  const user = normalize(options)
  let keyframes: Record<string, unknown>
  let base: Transition
  let overrides: Record<string, Transition>
  let relative = user.relative
  if (typeof animation === 'string') {
    const preset = (
      Object.hasOwn(presets, animation)
        ? presets[animation as keyof typeof presets]
        : custom?.get(animation)
    ) as { keyframes: Record<string, unknown>; transition?: Record<string, unknown> }
    if (!preset || typeof preset.keyframes !== 'object' || !preset.keyframes) return []
    const own = normalize(preset.transition)
    keyframes = preset.keyframes
    base = mergeTransitions(own.base, user.base)
    overrides = hasCurve(user.base)
      ? user.overrides
      : { ...own.overrides, ...user.overrides }
    relative ??= own.relative
  } else {
    keyframes = animation
    base = user.base
    overrides = user.overrides
  }
  if (relative || user.layer !== undefined) return []
  if ('path' in keyframes || 'orient' in keyframes) return []
  const tables: CurveTable[] = []
  for (const [key, value] of Object.entries(keyframes)) {
    if (value === undefined) continue
    const properties = key === 'scale' ? ['scaleX', 'scaleY'] : [key]
    for (const property of properties) {
      if (!viewProperties.has(property)) continue
      if (key === 'scale' && keyframes[property] !== undefined) continue
      if (!Array.isArray(value) || value.length < 2) continue
      if (!value.every((frame) => typeof frame === 'number' && Number.isFinite(frame)))
        continue
      const override =
        overrides[property] ??
        (property.startsWith('scale') ? overrides.scale : undefined)
      const transition = resolveTransition(
        fitTransition(override ? mergeTransitions(base, override) : base, value.length),
        property as Property,
        value.length,
      )
      if (known?.size) {
        const key = curveTableKey(
          property as Property,
          value as number[],
          transition.curve,
          0,
          1,
        )
        if (key !== undefined && known.has(key)) continue
      }
      const table = sampleCurveTable(
        property as Property,
        value as number[],
        transition,
        0,
        {
          timeScale: 1,
          reducedMotion: false,
        },
      )
      if (table) tables.push(table)
    }
  }
  return tables
}

/** The module a NativeScript build runs at startup to register its sampled curves. */
export function curveTableModule(
  tables: readonly CurveTable[],
  source = '@rafaelaugusto/jolt/compiled',
) {
  const unique = new Map(tables.map((table) => [table[0], table]))
  return `import { registerCurveTables } from ${JSON.stringify(source)}\nregisterCurveTables(${JSON.stringify([...unique.values()])})\n`
}
