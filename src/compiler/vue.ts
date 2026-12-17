import {
  applyEdits,
  entrance,
  fallbackStatement,
  planElement,
  type Declaration,
  type TemplateOptions,
  type Edit,
  type MotionKind,
} from './element.js'
import { parseLiteral, type Literal, type StaticCall } from './scan.js'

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

export type VueMotionOptions = TemplateOptions

export interface VueMotionResult {
  code: string
  /** The CSS added to the component, one rule set per distinct motion. */
  css: string
  compiled: number
  warnings: string[]
}

const kinds = new Set<string>(['enter', 'hover', 'press', 'inview'])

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
  const edits: Edit[] = []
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
    const fallback = (prop: Prop, reason: string) =>
      options.onFallback?.({
        file: filename,
        line: line(prop),
        operation: prop.arg ? 'v-motion:' + prop.arg.content : 'v-motion',
        reason,
      })
    if (element.tagType === TEMPLATE || element.tagType === SLOT) {
      for (const prop of directives) fallback(prop, 'v-motion needs an element.')
      warnings.push(`${filename}:${line(directives[0]!)} v-motion needs an element.`)
      return
    }
    const declarations: Declaration<Prop>[] = directives.map((prop) => {
      const kind = (prop.arg ? prop.arg.content : 'enter') as MotionKind
      const parsed = prop.exp ? parseLiteral(prop.exp.content) : { value: undefined }
      const value =
        prop.arg && !prop.arg.isStatic
          ? 'The argument is dynamic.'
          : !kinds.has(kind)
            ? `Unknown v-motion:${kind}.`
            : prop.modifiers?.length
              ? 'v-motion takes no modifiers.'
              : (parsed ?? 'The value is only known at runtime.')
      return { kind, value, source: prop }
    })
    const plan = planElement(declarations, options)
    for (const { source: prop, reason } of plan.failures) {
      fallback(prop, reason)
      warnings.push(
        `${filename}:${line(prop)} v-motion${prop.arg ? ':' + prop.arg.content : ''} stays at runtime: ${reason}`,
      )
    }
    for (const [className, css] of plan.rules) rules.set(className, css)
    for (const [className, call] of plan.fallbacks) fallbacks.set(className, call)
    const { classes } = plan
    if (!classes.length) return
    const removed = [...plan.compiled]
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
  const statement = fallbackStatement(fallbacks, options)
  if (statement) {
    const script = descriptor.script
    if (script) {
      const at = script.loc.start.offset
      edits.push({ start: at, end: at, text: '\n' + statement })
    } else {
      const lang = descriptor.scriptSetup?.lang
      appended += `\n<script${lang ? ` lang="${lang}"` : ''}>\n${statement}</script>\n`
    }
  }
  const code = `${applyEdits(source, edits)}${appended}\n<style>\n${css}\n</style>\n`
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
