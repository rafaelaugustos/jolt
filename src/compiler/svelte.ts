import { applyEdits, type Declaration, type MotionKind } from './element.js'
import {
  ModuleMotion,
  type FrameworkMotionOptions,
  type FrameworkMotionResult,
} from './frameworks.js'
import { localNames, pruneImports } from './modules.js'
import { parseLiteral } from './scan.js'

interface Node {
  type: string
  name?: string
  start: number
  end: number
  attributes?: Node[]
  expression?: { start: number; end: number } | null
  [key: string]: unknown
}
interface Root {
  fragment?: Node
  html?: Node
  instance?: { start: number; end: number } | null
}
type Parse = (source: string, options: { filename: string; modern?: boolean }) => Root

let parser: Promise<Parse> | undefined
function svelteParser(): Promise<Parse> {
  parser ??= import('svelte/compiler' as string).then(
    (module: { parse: Parse }) => module.parse,
  )
  return parser
}

const directives: Record<string, MotionKind> = {
  animate: 'enter',
  press: 'press',
  hover: 'hover',
  inView: 'inview',
}

function walk(node: unknown, visit: (node: Node) => void) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit)
    return
  }
  const element = node as Node
  if (element.type === 'RegularElement' || element.type === 'Element') visit(element)
  for (const [key, value] of Object.entries(element))
    if (key !== 'parent' && key !== 'attributes' && value && typeof value === 'object')
      walk(value, visit)
}

/**
 * Compiles Svelte actions whose values are literals: `use:animate`, `use:press`,
 * `use:hover` and `use:inView` from `@rafaelaugusto/jolt/web/svelte`. Each action becomes
 * a `class:` directive and the component's script imports the CSS.
 */
export async function compileSvelteMotion(
  source: string,
  filename: string,
  options: FrameworkMotionOptions = {},
): Promise<FrameworkMotionResult | undefined> {
  const module = '@rafaelaugusto/jolt/web/svelte'
  if (!source.includes(module)) return undefined
  const names = localNames(source, module, Object.keys(directives))
  if (!names.size) return undefined
  const parse = await svelteParser()
  let root: Root
  try {
    root = parse(source, { filename, modern: true })
  } catch {
    return undefined
  }
  const motion = new ModuleMotion(source, filename, options)
  walk(root.fragment ?? root.html, (element) => {
    const declarations: Declaration<Node>[] = []
    for (const attribute of element.attributes ?? []) {
      if (attribute.type !== 'UseDirective' && attribute.type !== 'Action') continue
      const imported = names.get(attribute.name!)
      if (!imported) continue
      const kind = directives[imported]!
      const { expression } = attribute
      if (!expression && kind !== 'press') {
        motion.fallback(attribute.start, 'use:' + attribute.name, 'Missing action value.')
        continue
      }
      const literal = expression
        ? parseLiteral(source.slice(expression.start, expression.end).trim())
        : { value: undefined }
      if (!literal) {
        motion.fallback(
          attribute.start,
          'use:' + attribute.name,
          'The value is only known at runtime.',
        )
        continue
      }
      declarations.push({
        kind,
        value: literal,
        source: attribute,
        ...(kind === 'press' && { options: 'adapter' as const }),
      })
    }
    if (!declarations.length) return
    const plan = motion.element(declarations, (attribute) => ({
      at: attribute.start,
      name: `use:${attribute.name}`,
    }))
    if (!plan.classes.length) return
    for (const attribute of plan.compiled) {
      let start = attribute.start
      while (start > 0 && /[ \t]/.test(source[start - 1]!)) start--
      motion.edits.push({ start, end: attribute.end, text: '' })
    }
    const at = element.start + 1 + element.name!.length
    motion.edits.push({
      start: at,
      end: at,
      text: plan.classes.map((name) => ` class:${name}={true}`).join(''),
    })
  })
  if (!motion.rules.size) return motion.result(source)
  const statements = motion.statements()
  if (statements) {
    const script = root.instance
    if (script) {
      const open = source.indexOf('>', script.start) + 1
      motion.edits.push({ start: open, end: open, text: `\n${statements}` })
    } else
      motion.edits.push({ start: 0, end: 0, text: `<script>\n${statements}</script>\n` })
  }
  const code = pruneImports(
    applyEdits(source, motion.edits),
    module,
    new Set(names.keys()),
  )
  return motion.result(code)
}
