import { createPreset } from '../core/preset-recipe.js'
import { parsePosition, type Position } from '../core/sequence.js'
import type { Preset } from '../web/types.js'
import { elementsOf, findCalls, literalArgument, type Call } from './scan.js'
import type { CompiledScroll } from '../web/compiled.js'
import { compileScroll } from './scroll.js'
import { capturePlan, describeWebMotion, type WebPlan } from './web.js'
import { prologueEnd } from './modules.js'
import type { JoltBuildReport } from './report.js'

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
  /import\s*\{([^}]*)\}\s*from\s*(['"])(@rafaelaugusto\/jolt\/web(?:\/(?:scroll|haptics))?)\2[ \t]*;?/g
const known: Record<string, string> = {
  createWebRuntime: '@rafaelaugusto/jolt/web',
  sequence: '@rafaelaugusto/jolt/web',
  createPreset: '@rafaelaugusto/jolt/web',
  scrollLinked: '@rafaelaugusto/jolt/web/scroll',
  haptic: '@rafaelaugusto/jolt/web/haptics',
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
  const result = capturePlan(motion, step)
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

/** Count escapes conservatively, including spreads and ternary operands. */
function uses(source: string, name: string) {
  const pattern = new RegExp(
    `(?:(?<![\\w$.])|(?<=\\.\\.\\.))${escape(name)}(?![\\w$])`,
    'g',
  )
  return [...source.matchAll(pattern)].map((match) => match.index!)
}

/** A non-literal argument is expected and stays silent unless reporting is enabled. */
function dynamicReason(
  call: Call,
  scrollName: string | undefined,
  hapticName: string | undefined,
) {
  if (call.callee.name === 'definePreset') return
  const args = call.args
  if (call.callee.object !== undefined) {
    if (args.length < 2 || args.length > 3)
      return 'Expected a target, an animation and optional options.'
    if (!literalArgument(args[1])) return 'The animation is only known at runtime.'
    if (!literalArgument(args[2])) return 'The options are only known at runtime.'
    return
  }
  if (call.callee.name === scrollName) {
    if (!literalArgument(args[3]))
      return 'The scroll keyframes are only known at runtime.'
    return
  }
  if (call.callee.name === hapticName) {
    const style = literalArgument(args[1])?.value
    if (
      args.length !== 2 ||
      (style !== 'light' && style !== 'medium' && style !== 'heavy')
    )
      return 'An immediate haptic needs a literal light, medium or heavy style.'
    return
  }
  const steps = args.length === 2 && elementsOf(args[1]!.text)
  if (!steps) return 'Expected a literal array of sequence steps.'
  for (const [index, step] of steps.entries()) {
    const parts = elementsOf(step)
    if (!parts) return `Sequence step ${index + 1} is not a literal tuple.`
    if (parts.slice(1).some((text) => !literalArgument({ text })))
      return `Sequence step ${index + 1} has a dynamic animation or options.`
  }
}

/** The compiled player only implements the reduced-motion policy. */
function runtimeReason(call: Call | undefined, source: string) {
  if (
    !call ||
    call.args.length < 1 ||
    call.args.length > 2 ||
    call.args[0]!.text.trimStart().startsWith('...')
  )
    return 'Expected a document and optional runtime settings.'
  if (/^\s*(?:\.|\?|\[|\(|&&|\|\|)/.test(source.slice(call.end)))
    return 'The runtime is part of a larger expression.'
  const options = literalArgument(call.args[1])
  if (options && options.value === undefined) return
  if (!options || !isRecord(options.value))
    return 'The runtime settings are only known at runtime.'
  const settings = options.value
  for (const key of Object.keys(settings)) {
    if (key === 'timeScale' && settings[key] === 1) continue
    const policy = settings[key]
    if (
      key === 'reducedMotion' &&
      (policy === 'user' || policy === 'always' || policy === 'never')
    )
      continue
    return `Runtime setting "${key}" needs the core.`
  }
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
  return compileRuntimeCalls(source, filename, options)
}

export function compileRuntimeCalls(
  source: string,
  filename: string,
  options: CallSiteOptions,
  report?: JoltBuildReport,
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
  const hapticName = imported.get('haptic')?.local
  const line = (index: number) => source.slice(0, index).split('\n').length
  const warnings: string[] = []
  const edits: { start: number; end: number; text: string }[] = []
  const hoisted = new Map<string, string>()
  let prefix = '__jolt'
  while (source.includes(prefix)) prefix += '_'
  let compiled = 0
  let sequences = 0
  let scrolls = 0
  let haptics = 0
  const names = new Set(['animate', 'definePreset', factory])
  if (sequenceName) names.add(sequenceName)
  if (scrollName) names.add(scrollName)
  if (hapticName) names.add(hapticName)
  const bare = new Set([sequenceName, scrollName, hapticName].filter(Boolean))
  const calls = findCalls(source, names)
  const hapticCalls = calls.filter(
    (call) => call.callee.object === undefined && call.callee.name === hapticName,
  )
  const bindings = source.matchAll(
    new RegExp(
      `\\b(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*(${escape(factory)})\\s*\\(`,
      'g',
    ),
  )
  for (const binding of bindings) {
    const name = binding[1]!
    const at = binding.index! + binding[0].lastIndexOf(binding[2]!)
    const own = calls.filter((call) =>
      call.callee.object === undefined
        ? bare.has(call.callee.name) && call.args[0]?.text.trim() === name
        : call.callee.object === name && !bare.has(call.callee.name),
    )
    if (!own.length) continue
    const operation = (call: Call) =>
      call.callee.object === undefined
        ? `${call.callee.name}(${name})`
        : `${name}.${call.callee.name}()`
    // Rewriting a runtime is atomic. A rejected site also keeps its static siblings.
    const retain = (reason: string, cause?: Call, reasons?: Map<Call, string>) => {
      if (!report) return
      for (const call of own)
        report.dynamic.push({
          file: filename,
          line: line(call.start),
          operation: operation(call),
          reason:
            reasons?.get(call) ??
            (!cause || call === cause
              ? reason
              : `Shares "${name}" with ${operation(cause)}. ${reason}`),
        })
    }
    if (
      /\bexport\s*$/.test(source.slice(0, binding.index)) ||
      uses(source, name).length !== own.length + 1
    ) {
      retain(`"${name}" is exported or referenced outside recognized static calls.`)
      continue
    }
    const unsupported = runtimeReason(
      calls.find((call) => call.start === at),
      source,
    )
    if (unsupported) {
      retain(unsupported)
      continue
    }
    const blocked = new Map<Call, string>()
    for (const call of own) {
      const reason = dynamicReason(call, scrollName, hapticName)
      if (reason) {
        blocked.set(call, reason)
        if (!report) break
      }
    }
    if (blocked.size) {
      const [cause, reason] = blocked.entries().next().value!
      retain(reason, cause, blocked)
      continue
    }
    if (
      hapticName &&
      own.some((call) => hapticCalls.includes(call)) &&
      uses(source, hapticName).length !== hapticCalls.length + 1
    ) {
      retain(`"${hapticName}" may be shadowed or used outside a direct call.`)
      continue
    }
    if (own.some((call, index) => index > 0 && own[index - 1]!.end > call.start)) {
      retain('Nested calls share an expression that must run at runtime.')
      continue
    }
    const presets = new Map<string, Preset>()
    const local: { start: number; end: number; text: string }[] = []
    const motions = new Map<string, string>()
    let count = 0,
      links = 0,
      groups = 0,
      impacts = 0
    const hoist = (motion: WebPlan | CompiledScroll) => {
      count++
      const serialized = JSON.stringify(motion)
      const existing = motions.get(serialized) ?? hoisted.get(serialized)
      if (existing) return existing
      const id = `${prefix}Motion${hoisted.size + motions.size}`
      motions.set(serialized, id)
      return id
    }
    let failed = false
    const fail = (call: Call, error: unknown) => {
      retain((error as Error).message, call)
      warnings.push(
        `${filename}:${line(call.start)} ${operation(call)} keeps the core: ${(error as Error).message}`,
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
            text: `${prefix}Play(${name}, ${call.args[0]!.text.trim()}, ${id})`,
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
          links++
          local.push({
            start: call.start,
            end: call.end,
            text: `${prefix}Scroll(${name}, ${source}, ${target}, ${id}, ${frames}, ${settings})`,
          })
          continue
        }
        if (call.callee.name === hapticName) {
          impacts++
          // Replace only the callee so the request stays synchronous with the event.
          local.push({ start: call.start, end: call.callee.end, text: prefix + 'Haptic' })
          continue
        }
        const steps = elementsOf(call.args[1]!.text)!.map((step) => {
          const args = elementsOf(step)!.map((text) => ({ text }))
          const { plan: motion, position } = plan(args, presets, true)
          const at = position === undefined ? '' : `, ${JSON.stringify(position)}`
          return `[${args[0]!.text}, ${hoist(motion)}${at}]`
        })
        groups++
        local.push({
          start: call.start,
          end: call.end,
          text: `${prefix}Sequence(${name}, [${steps.join(', ')}])`,
        })
      } catch (error) {
        fail(call, error)
        break
      }
    }
    if (failed) continue
    if (!count) {
      retain('No playable motion is defined on this runtime.')
      continue
    }
    edits.push(
      { start: at, end: at + binding[2]!.length, text: prefix + 'Runtime' },
      ...local,
    )
    for (const [serialized, id] of motions) hoisted.set(serialized, id)
    sequences += groups
    scrolls += links
    haptics += impacts
    compiled += count + impacts
    if (report) {
      report.waapi += count - links
      report.timelines += links
      report.haptics += impacts
      report.sequences += groups
      report.presets += presets.size
      report.reusedPlans += count - motions.size
    }
  }
  if (!hoisted.size)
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
        ? `import { ${specifiers.join(', ')} } from '${statement[3]}'${statement[0].endsWith(';') ? ';' : ''}`
        : '',
    })
  }
  const module = JSON.stringify(
    options.compiledModule ?? '@rafaelaugusto/jolt/web/compiled',
  )
  let code = source
  for (const edit of edits.sort((a, b) => b.start - a.start))
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end)
  const players = [`play as ${prefix}Play`, `compiledRuntime as ${prefix}Runtime`]
  if (sequences) players.push(`sequence as ${prefix}Sequence`)
  if (scrolls) players.push(`scrollLinked as ${prefix}Scroll`)
  if (haptics) players.push(`compiledHaptic as ${prefix}Haptic`)
  const plans = Array.from(hoisted, ([serialized, id]) => `const ${id} = ${serialized}`)
  const imports = `import { ${players.join(', ')} } from ${module}\n${plans.join('\n')}\n`
  const at = prologueEnd(code)
  code = at ? code.slice(0, at) + '\n' + imports + code.slice(at) : imports + code
  return { code, compiled, warnings }
}
