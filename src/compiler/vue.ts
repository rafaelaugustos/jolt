import {
  entranceCss,
  inViewCss,
  interactionCss,
  planWebMotion,
  stateGroups,
  type StateMotion,
} from './web.js'
import { parseLiteral, staticCall, type Literal, type StaticCall } from './scan.js'

interface Position {
  offset: number
}
interface Location {
  start: Position
  end: Position
}
interface Prop {
  type: number
  name: string
  loc: Location
  arg?: { content: string; isStatic: boolean }
  exp?: { content: string }
  value?: { content: string; loc: Location }
  modifiers?: unknown[]
}
interface Node {
  type: number
  tag?: string
  tagType?: number
  props?: Prop[]
  children?: Node[]
  loc: Location
}
interface Block {
  content: string
  lang?: string
  setup?: boolean | string
  attrs: Record<string, string | true>
  loc: Location
}
interface Descriptor {
  template: { ast?: Node } | null
  script: Block | null
  scriptSetup: Block | null
}
type Parse = (source: string, options: { filename: string }) => { descriptor: Descriptor }

let parser: Promise<Parse> | undefined
function sfcParser(): Promise<Parse> {
  parser ??= import('vue/compiler-sfc' as string)
    .catch(() => import('@vue/compiler-sfc' as string))
    .then((module: { parse: Parse }) => module.parse)
  return parser
}

const ELEMENT = 1,
  ATTRIBUTE = 6,
  DIRECTIVE = 7,
  TEMPLATE = 3,
  SLOT = 2

function walk(node: Node, visit: (node: Node) => void) {
  if (node.type === ELEMENT) visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

export interface VueMotionOptions {
  /** `animation-range` for `v-motion:inview`. Default `entry 0% cover 30%`. */
  inViewRange?: string
  /**
   * In browsers without view timelines, load the Web core and play `v-motion:inview`
   * when the element scrolls in. Default true; false leaves those elements still.
   */
  runtimeFallback?: boolean
  /** The module the in-view fallback loads. */
  fallbackModule?: string
}

export interface VueMotionResult {
  code: string
  /** The CSS added to the component, one rule set per distinct motion. */
  css: string
  compiled: number
  warnings: string[]
}

function entrance(value: Literal | undefined): StaticCall {
  if (Array.isArray(value)) {
    const call = staticCall(value[0], value[1])
    if (call && value.length <= 2) return call
  } else {
    const call = staticCall(value)
    if (call) return call
  }
  throw new TypeError('Expected a preset name or keyframes, alone or with options.')
}

function state(
  value: Literal | undefined,
  fallback?: Record<string, Literal>,
): StateMotion {
  if (value === undefined && fallback) return { values: fallback }
  const [values, transition] = Array.isArray(value) ? value : [value]
  if (
    !values ||
    typeof values !== 'object' ||
    Array.isArray(values) ||
    (transition !== undefined &&
      typeof transition !== 'string' &&
      (typeof transition !== 'object' || Array.isArray(transition)))
  )
    throw new TypeError('Expected values, alone or with a transition.')
  return transition === undefined
    ? { values: values as Record<string, Literal> }
    : {
        values: values as Record<string, Literal>,
        transition: transition as StateMotion['transition'],
      }
}

const kinds = new Set(['enter', 'hover', 'press', 'inview'])

/**
 * Compiles every static `v-motion` in a single-file component to CSS: the directive
 * becomes a class and the rules join the component as a `<style>` block. Directives with
 * values known only at runtime stay for the runtime `v-motion` directive.
 */
export async function compileVueMotion(
  source: string,
  filename: string,
  options: VueMotionOptions = {},
): Promise<VueMotionResult | undefined> {
  if (!source.includes('v-motion')) return undefined
  const parse = await sfcParser()
  const { descriptor } = parse(source, { filename })
  const root = descriptor.template?.ast
  if (!root) return undefined
  const edits: { start: number; end: number; text: string }[] = []
  const rules = new Map<string, string>()
  const fallbacks = new Map<string, StaticCall>()
  const warnings: string[] = []
  let compiled = 0
  walk(root, (element) => {
    const directives = (element.props ?? []).filter(
      (prop) => prop.type === DIRECTIVE && prop.name === 'motion',
    )
    if (!directives.length) return
    const line = (prop: Prop) => source.slice(0, prop.loc.start.offset).split('\n').length
    if (element.tagType === TEMPLATE || element.tagType === SLOT) {
      warnings.push(`${filename}:${line(directives[0]!)} v-motion needs an element.`)
      return
    }
    const classes: string[] = []
    const removed: Prop[] = []
    let hover: StateMotion | undefined, press: StateMotion | undefined
    const interactions: Prop[] = []
    const entrances: { prop: Prop; kind: string; call: StaticCall }[] = []
    const fail = (prop: Prop, error: unknown) =>
      warnings.push(
        `${filename}:${line(prop)} v-motion${prop.arg ? ':' + prop.arg.content : ''} stays at runtime: ${(error as Error).message}`,
      )
    for (const prop of directives) {
      const kind = prop.arg ? prop.arg.content : 'enter'
      try {
        if (prop.arg && !prop.arg.isStatic)
          throw new TypeError('The argument is dynamic.')
        if (!kinds.has(kind)) throw new TypeError(`Unknown v-motion:${kind}.`)
        if (prop.modifiers?.length) throw new TypeError('v-motion takes no modifiers.')
        const parsed = prop.exp ? parseLiteral(prop.exp.content) : { value: undefined }
        if (!parsed) throw new TypeError('The value is only known at runtime.')
        if (kind === 'hover') hover = state(parsed.value)
        else if (kind === 'press') press = state(parsed.value, { scale: 0.96 })
        else entrances.push({ prop, kind, call: entrance(parsed.value) })
        if (kind === 'hover' || kind === 'press') interactions.push(prop)
      } catch (error) {
        fail(prop, error)
      }
    }
    let released: string[] = []
    if (interactions.length)
      try {
        const rule = interactionCss(hover, press)
        released = [...stateGroups(hover), ...stateGroups(press)]
        rules.set(rule.className, rule.css)
        classes.push(rule.className)
        removed.push(...interactions)
      } catch (error) {
        warnings.push(
          `${filename}:${line(interactions[0]!)} v-motion hover and press stay at runtime: ${(error as Error).message}`,
        )
      }
    for (const { prop, kind, call } of entrances)
      try {
        const plan = planWebMotion(call.animation, call.options)
        const rule =
          kind === 'inview'
            ? inViewCss(plan, options.inViewRange, released)
            : entranceCss(plan, released)
        if (kind === 'inview' && options.runtimeFallback !== false)
          fallbacks.set(rule.className, call)
        rules.set(rule.className, rule.css)
        classes.unshift(rule.className)
        removed.push(prop)
      } catch (error) {
        fail(prop, error)
      }
    if (!classes.length) return
    compiled += removed.length
    const staticClass = (element.props ?? []).find(
      (prop) => prop.type === ATTRIBUTE && prop.name === 'class',
    )
    removed.sort((a, b) => a.loc.start.offset - b.loc.start.offset)
    for (const [index, prop] of removed.entries()) {
      let start = prop.loc.start.offset
      while (start > 0 && /[ \t]/.test(source[start - 1]!)) start--
      const text = index === 0 && !staticClass ? ` class="${classes.join(' ')}"` : ''
      edits.push({ start, end: prop.loc.end.offset, text })
    }
    if (staticClass) {
      const value = staticClass.value
      if (!value)
        edits.push({
          start: staticClass.loc.end.offset,
          end: staticClass.loc.end.offset,
          text: `="${classes.join(' ')}"`,
        })
      else {
        const end = value.loc.end.offset
        const quoted = /["']/.test(source[end - 1]!) && end - value.loc.start.offset > 1
        const at = quoted ? end - 1 : end
        edits.push({
          start: at,
          end: at,
          text: `${value.content ? ' ' : ''}${classes.join(' ')}`,
        })
      }
    }
  })
  if (!rules.size)
    return warnings.length ? { code: source, css: '', compiled, warnings } : undefined
  const css = [...rules.values()].join('\n')
  let appended = ''
  if (fallbacks.size) {
    const module = JSON.stringify(
      options.fallbackModule ?? '@rafaelaugusto/jolt/web/compiled',
    )
    const statement = `if (typeof CSS == 'object' && !CSS.supports('animation-timeline: view()')) import(${module}).then((jolt) => jolt.inViewFallback(${JSON.stringify(Object.fromEntries(fallbacks))}))\n`
    const script = descriptor.script
    if (script) {
      const at = script.loc.start.offset
      edits.push({ start: at, end: at, text: '\n' + statement })
    } else {
      const lang = descriptor.scriptSetup?.lang
      appended += `\n<script${lang ? ` lang="${lang}"` : ''}>\n${statement}</script>\n`
    }
  }
  let code = source
  for (const edit of edits.sort((a, b) => b.start - a.start))
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end)
  code += `${appended}\n<style>\n${css}\n</style>\n`
  return { code, css, compiled, warnings }
}

/** Static motion in a component: directive values, transition props and script calls. */
export async function vueStaticCalls(source: string, filename: string) {
  const calls: StaticCall[] = []
  const parse = await sfcParser()
  const { descriptor } = parse(source, { filename })
  const root = descriptor.template?.ast
  if (root)
    walk(root, (element) => {
      for (const prop of element.props ?? []) {
        let value: Literal | undefined
        if (
          prop.type === DIRECTIVE &&
          (prop.name === 'animate' || prop.name === 'motion')
        ) {
          if (prop.arg && prop.arg.content !== 'enter' && prop.arg.content !== 'inview')
            continue
          value = prop.exp ? parseLiteral(prop.exp.content)?.value : undefined
        } else if (
          prop.type === ATTRIBUTE &&
          (prop.name === 'enter' || prop.name === 'leave')
        )
          value = prop.value?.content
        else if (
          prop.type === DIRECTIVE &&
          prop.name === 'bind' &&
          (prop.arg?.content === 'enter' || prop.arg?.content === 'leave')
        )
          value = prop.exp ? parseLiteral(prop.exp.content)?.value : undefined
        else continue
        try {
          calls.push(entrance(value))
        } catch {}
      }
    })
  return {
    calls,
    scripts: [descriptor.script?.content, descriptor.scriptSetup?.content].filter(
      (content): content is string => !!content,
    ),
  }
}
