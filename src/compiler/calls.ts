import { findCalls, literalArgument, type Call } from './scan.js'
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

const webEntry = /import\s*\{([^}]*)\}\s*from\s*(['"])@rafaelaugusto\/jolt\/web\2\s*;?/g
const animate = new Set(['animate'])

const escape = (name: string) => name.replace(/\$/g, '\\$')

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Identifier uses of `name`, outside of property access and object keys. */
function uses(source: string, name: string) {
  const pattern = new RegExp(`(?<![\\w$.])${escape(name)}(?![\\w$])(?!\\s*:(?!:))`, 'g')
  return [...source.matchAll(pattern)].map((match) => match.index!)
}

/** Motion that depends on nothing at runtime, so a compiled call plays what the core would. */
function plan(call: Call): WebPlan {
  if (call.args.length < 2 || call.args.length > 3)
    throw new TypeError('Expected a target, an animation and optional options.')
  const animation = literalArgument(call.args[1])
  const options = literalArgument(call.args[2])
  if (!animation || !options || animation.value === undefined)
    throw new TypeError('The animation or its options are only known at runtime.')
  if (typeof animation.value !== 'string' && !isRecord(animation.value))
    throw new TypeError('Expected a preset name or keyframes.')
  const settings = options.value ?? undefined
  if (settings !== undefined && typeof settings !== 'string' && !isRecord(settings))
    throw new TypeError('Expected options or a spring name.')
  const motion = describeWebMotion(animation.value as never, settings as never)
  if (motion.relative) throw new TypeError('Relative values start where the element is.')
  for (const [property, value] of Object.entries(motion.keyframes))
    if (
      !Array.isArray(value) ||
      value.length < 2 ||
      value.some((frame) => frame === null)
    )
      throw new TypeError(`"${property}" starts from the element's current value.`)
  const result = planWebMotion(animation.value as never, settings as never)
  if (
    [...result.effects, ...result.reduced].some(
      (effect) => !Number.isFinite(effect.iterations),
    )
  )
    throw new TypeError('Endless motion stays with the core.')
  return result
}

/**
 * Rewrites `animate()` calls on a Web runtime whose every use is a call with static
 * arguments. Those calls play effects captured during the build, and the runtime becomes a
 * compiled one, so the module no longer needs the core. Runtimes with any other use keep
 * the core for all of their calls.
 */
export function compileCallSites(
  source: string,
  filename: string,
  options: CallSiteOptions = {},
): CallSiteResult | undefined {
  if (!source.includes('createWebRuntime') || !source.includes('@rafaelaugusto/jolt/web'))
    return undefined
  let factory: string | undefined
  let statement: RegExpMatchArray | undefined
  for (const match of source.matchAll(webEntry))
    for (const specifier of match[1]!.split(',')) {
      const parts = specifier.trim().split(/\s+as\s+/)
      if (parts[0] === 'createWebRuntime') {
        factory = parts[1] ?? parts[0]
        statement = match
      }
    }
  if (!factory || !statement) return undefined
  const line = (index: number) => source.slice(0, index).split('\n').length
  const warnings: string[] = []
  const edits: { start: number; end: number; text: string }[] = []
  const hoisted: string[] = []
  const calls = findCalls(source, animate)
  const bindings = source.matchAll(
    new RegExp(
      `\\b(?:const|let|var)\\s+([\\w$]+)\\s*=\\s*(${escape(factory)})\\s*\\(`,
      'g',
    ),
  )
  for (const binding of bindings) {
    const name = binding[1]!
    const own = calls.filter((call) => call.callee.object === name)
    if (!own.length || uses(source, name).length !== own.length + 1) continue
    const dynamic = own.some(
      (call) =>
        !literalArgument(call.args[1]) ||
        !literalArgument(call.args[2]) ||
        call.args.length < 2 ||
        call.args.length > 3,
    )
    if (dynamic) continue
    const planned: { call: Call; plan: WebPlan }[] = []
    for (const call of own)
      try {
        planned.push({ call, plan: plan(call) })
      } catch (error) {
        warnings.push(
          `${filename}:${line(call.start)} ${name}.animate() keeps the core: ${(error as Error).message}`,
        )
        break
      }
    if (planned.length !== own.length) continue
    const at = binding.index! + binding[0].lastIndexOf(binding[2]!)
    edits.push({ start: at, end: at + binding[2]!.length, text: '__joltRuntime' })
    for (const { call, plan } of planned) {
      const id = `__joltMotion${hoisted.length}`
      hoisted.push(`const ${id} = ${JSON.stringify(plan)}`)
      edits.push({
        start: call.start,
        end: call.end,
        text: `__joltPlay(${name}, ${call.args[0]!.text.trim()}, ${id})`,
      })
    }
  }
  if (!hoisted.length)
    return warnings.length ? { code: source, compiled: 0, warnings } : undefined
  const { index: from = 0 } = statement
  const to = from + statement[0].length
  const remaining = uses(source, factory).filter(
    (index) =>
      !edits.some((edit) => index >= edit.start && index < edit.end) &&
      (index < from || index >= to),
  )
  if (!remaining.length) {
    const specifiers = statement[1]!
      .split(',')
      .map((specifier) => specifier.trim())
      .filter(
        (specifier) => specifier && specifier.split(/\s+as\s+/)[0] !== 'createWebRuntime',
      )
    edits.push({
      start: from,
      end: to,
      text: specifiers.length
        ? `import { ${specifiers.join(', ')} } from '@rafaelaugusto/jolt/web'`
        : '',
    })
  }
  const module = JSON.stringify(
    options.compiledModule ?? '@rafaelaugusto/jolt/web/compiled',
  )
  let code = source
  for (const edit of edits.sort((a, b) => b.start - a.start))
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end)
  code = `import { play as __joltPlay, compiledRuntime as __joltRuntime } from ${module}\n${hoisted.join('\n')}\n${code}`
  return { code, compiled: hoisted.length, warnings }
}
