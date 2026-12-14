import { createPreset } from '../core/preset-recipe.js'
import { parsePosition, type Position } from '../core/sequence.js'
import type { Preset } from '../web/types.js'
import { elementsOf, findCalls, literalArgument, type Call } from './scan.js'
import type { CompiledScroll } from '../web/compiled.js'
import { compileScroll } from './scroll.js'
import { describeWebMotion, planWebMotion, type WebPlan } from './web.js'

export interface CallSiteOptions {
  /** The module compiled calls import their player from. */
  compiledModule?: string
}

export interface CallSiteResult {
  code: string
  compiled: number
  warnings: string[]
}

const webEntry =
  /import\s*\{([^}]*)\}\s*from\s*(['"])(@rafaelaugusto\/jolt\/web(?:\/scroll)?)\2\s*;?/g
const known: Record<string, string> = {
  createWebRuntime: '@rafaelaugusto/jolt/web',
  sequence: '@rafaelaugusto/jolt/web',
  createPreset: '@rafaelaugusto/jolt/web',
  scrollLinked: '@rafaelaugusto/jolt/web/scroll',
}

const escape = (name: string) => name.replace(/\$/g, '\\$')

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Motion that depends on nothing at runtime, so a compiled call plays what the core would. */
function plan(
  args: readonly { text: string }[],
  presets: ReadonlyMap<string, Preset>,
  step = false,
): { plan: WebPlan; position?: Position } {
  if (args.length < 2 || args.length > 3)
    throw new TypeError('Expected a target, an animation and optional options.')
  const animation = literalArgument(args[1])
  const options = literalArgument(args[2])
  if (!animation || !options || animation.value === undefined)
    throw new TypeError('The animation or its options are only known at runtime.')
  if (typeof animation.value !== 'string' && !isRecord(animation.value))
    throw new TypeError('Expected a preset name or keyframes.')
  let settings = options.value ?? undefined
  if (settings !== undefined && typeof settings !== 'string' && !isRecord(settings))
    throw new TypeError('Expected options or a spring name.')
  let position: Position
  if (step && isRecord(settings)) {
    const { at, ...rest } = settings
    position = parsePosition(at as never)
    settings = rest
  }
  const motion = describeWebMotion(animation.value as never, settings as never, presets)
  if (motion.relative) throw new TypeError('Relative values start where the element is.')
  for (const [property, value] of Object.entries(motion.keyframes))
    if (
      !Array.isArray(value) ||
      value.length < 2 ||
      value.some((frame) => frame === null)
    )
      throw new TypeError(`"${property}" starts from the element's current value.`)
  const result = planWebMotion(animation.value as never, settings as never, {
    presets,
    arrival: step,
  })
  if (
    [...result.effects, ...result.reduced].some(
      (effect) => !Number.isFinite(effect.iterations),
    )
  )
    throw new TypeError('Endless motion stays with the core.')
  return { plan: result, position }
}

/** A preset definition the build can read: a literal, or `createPreset()` with literals. */
function presetOf(text: string, factory: string | undefined): Preset {
  const literal = literalArgument({ text })
  if (literal && isRecord(literal.value)) return literal.value as unknown as Preset
  const call = factory
    ? findCalls(text, new Set([factory])).find((found) => !found.start)
    : undefined
  if (!call || call.end !== text.length || call.callee.object !== undefined)
    throw new TypeError('The preset is only known at runtime.')
  const args = call.args.map((arg) => literalArgument(arg))
  if (call.args.length < 1 || call.args.length > 2 || args.some((arg) => !arg))
    throw new TypeError('The preset is only known at runtime.')
  return createPreset(
    args[0]!.value as never,
    (args[1]?.value ?? undefined) as never,
  ) as unknown as Preset
}

/** Identifier uses of `name`, outside of property access and object keys. */
function uses(source: string, name: string) {
  const pattern = new RegExp(`(?<![\\w$.])${escape(name)}(?![\\w$])(?!\\s*:(?!:))`, 'g')
  return [...source.matchAll(pattern)].map((match) => match.index!)
}

/**
 * Rewrites a Web runtime whose every use is a static `animate()` call, a `sequence()` of
 * static steps, or a `definePreset()` with a literal preset. Those calls play effects
 * captured during the build, the presets resolve during the build, and the runtime becomes
 * a compiled one, so the module no longer needs the core. Runtimes with any other use keep
 * the core for all of their calls.
 */
export function compileCallSites(
  source: string,
  filename: string,
  options: CallSiteOptions = {},
): CallSiteResult | undefined {
  if (!source.includes('createWebRuntime') || !source.includes('@rafaelaugusto/jolt/web'))
    return undefined
  const imported = new Map<string, { local: string; statement: RegExpMatchArray }>()
  for (const match of source.matchAll(webEntry))
    for (const specifier of match[1]!.split(',')) {
      const parts = specifier.trim().split(/\s+as\s+/)
      if (known[parts[0]!] === match[3])
        imported.set(parts[0]!, { local: parts[1] ?? parts[0]!, statement: match })
    }
  const factory = imported.get('createWebRuntime')?.local
  if (!factory) return undefined
  const sequenceName = imported.get('sequence')?.local
  const presetFactory = imported.get('createPreset')?.local
  const scrollName = imported.get('scrollLinked')?.local
  const line = (index: number) => source.slice(0, index).split('\n').length
  const warnings: string[] = []
  const edits: { start: number; end: number; text: string }[] = []
  const hoisted: string[] = []
  let sequences = 0
  let scrolls = 0
  const names = new Set(['animate', 'definePreset'])
  if (sequenceName) names.add(sequenceName)
  if (scrollName) names.add(scrollName)
  const bare = new Set([sequenceName, scrollName].filter(Boolean))
  const calls = findCalls(source, names)
  const bindings = source.matchAll(
    new RegExp(
      `\\b(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*(${escape(factory)})\\s*\\(`,
      'g',
    ),
  )
  for (const binding of bindings) {
    const name = binding[1]!
    const own = calls.filter((call) =>
      call.callee.object === undefined
        ? bare.has(call.callee.name) && call.args[0]?.text.trim() === name
        : call.callee.object === name && !bare.has(call.callee.name),
    )
    if (!own.length || uses(source, name).length !== own.length + 1) continue
    const literal = (call: Call) =>
      call.callee.name === 'definePreset' ||
      (call.callee.object === undefined && call.callee.name === scrollName
        ? !!literalArgument(call.args[3])
        : call.callee.object === undefined
          ? call.args.length === 2 &&
            !!elementsOf(call.args[1]!.text)?.every((step) =>
              elementsOf(step)
                ?.slice(1)
                .every((arg) => literalArgument({ text: arg })),
            )
          : call.args.length >= 2 &&
            call.args.length <= 3 &&
            !!literalArgument(call.args[1]) &&
            !!literalArgument(call.args[2]))
    if (!own.every(literal)) continue
    const presets = new Map<string, Preset>()
    const local: { start: number; end: number; text: string }[] = []
    const motions: string[] = []
    const hoist = (motion: WebPlan | CompiledScroll) => {
      const id = `__joltMotion${hoisted.length + motions.length}`
      motions.push(`const ${id} = ${JSON.stringify(motion)}`)
      return id
    }
    let failed = false
    const fail = (call: Call, error: unknown) => {
      warnings.push(
        `${filename}:${line(call.start)} ${call.callee.object === undefined ? `${call.callee.name}(${name})` : `${name}.${call.callee.name}()`} keeps the core: ${(error as Error).message}`,
      )
      failed = true
    }
    for (const call of own.filter((call) => call.callee.name === 'definePreset'))
      try {
        const key = literalArgument(call.args[0])?.value
        if (call.args.length !== 2 || typeof key !== 'string' || !key)
          throw new TypeError('The preset name is only known at runtime.')
        if (presets.has(key)) throw new TypeError(`"${key}" is defined more than once.`)
        const preset = presetOf(call.args[1]!.text.trim(), presetFactory)
        presets.set(key, preset)
        describeWebMotion(key, undefined, presets)
        local.push({ start: call.start, end: call.end, text: 'void 0' })
      } catch (error) {
        fail(call, error)
        break
      }
    if (failed) continue
    for (const call of own) {
      if (call.callee.name === 'definePreset') continue
      try {
        if (call.callee.object !== undefined) {
          const id = hoist(plan(call.args, presets).plan)
          local.push({
            start: call.start,
            end: call.end,
            text: `__joltPlay(${name}, ${call.args[0]!.text.trim()}, ${id})`,
          })
          continue
        }
        if (call.callee.name === scrollName) {
          if (call.args.length !== 5)
            throw new TypeError('Expected a source, a target, keyframes and options.')
          const [, source, target, frames, settings] = call.args.map((arg) =>
            arg.text.trim(),
          )
          const id = hoist(compileScroll(frames, settings))
          scrolls++
          local.push({
            start: call.start,
            end: call.end,
            text: `__joltScroll(${name}, ${source}, ${target}, ${id}, ${frames}, ${settings})`,
          })
          continue
        }
        const steps = elementsOf(call.args[1]!.text)!.map((step) => {
          const args = elementsOf(step)!.map((text) => ({ text }))
          const { plan: motion, position } = plan(args, presets, true)
          const at = position === undefined ? '' : `, ${JSON.stringify(position)}`
          return `[${args[0]!.text}, ${hoist(motion)}${at}]`
        })
        sequences++
        local.push({
          start: call.start,
          end: call.end,
          text: `__joltSequence(${name}, [${steps.join(', ')}])`,
        })
      } catch (error) {
        fail(call, error)
        break
      }
    }
    if (failed) continue
    const at = binding.index! + binding[0].lastIndexOf(binding[2]!)
    edits.push(
      { start: at, end: at + binding[2]!.length, text: '__joltRuntime' },
      ...local,
    )
    hoisted.push(...motions)
  }
  if (!hoisted.length)
    return warnings.length ? { code: source, compiled: 0, warnings } : undefined
  const statements = new Map<RegExpMatchArray, Set<string>>()
  for (const [name, { local, statement }] of imported) {
    const from = statement.index ?? 0
    const to = from + statement[0].length
    const remaining = uses(source, local).filter(
      (index) =>
        !edits.some((edit) => index >= edit.start && index < edit.end) &&
        (index < from || index >= to),
    )
    if (!remaining.length)
      statements.set(statement, (statements.get(statement) ?? new Set()).add(name))
  }
  for (const [statement, dropped] of statements) {
    const from = statement.index ?? 0
    const specifiers = statement[1]!
      .split(',')
      .map((specifier) => specifier.trim())
      .filter((specifier) => specifier && !dropped.has(specifier.split(/\s+as\s+/)[0]!))
    edits.push({
      start: from,
      end: from + statement[0].length,
      text: specifiers.length
        ? `import { ${specifiers.join(', ')} } from '${statement[3]}'`
        : '',
    })
  }
  const module = JSON.stringify(
    options.compiledModule ?? '@rafaelaugusto/jolt/web/compiled',
  )
  let code = source
  for (const edit of edits.sort((a, b) => b.start - a.start))
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end)
  const players = ['play as __joltPlay', 'compiledRuntime as __joltRuntime']
  if (sequences) players.push('sequence as __joltSequence')
  if (scrolls) players.push('scrollLinked as __joltScroll')
  code = `import { ${players.join(', ')} } from ${module}\n${hoisted.join('\n')}\n${code}`
  return { code, compiled: hoisted.length, warnings }
}
