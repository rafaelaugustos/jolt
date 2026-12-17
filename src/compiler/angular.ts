import { applyEdits, type Declaration, type Edit, type MotionKind } from './element.js'
import {
  ModuleMotion,
  prepend,
  type FrameworkMotionOptions,
  type FrameworkMotionResult,
} from './frameworks.js'
import { localNames, pruneImports } from './modules.js'
import { findCalls, parseLiteral, type Span } from './scan.js'

interface HtmlAttribute extends Span {
  name: string
  value?: Span
}
interface HtmlElement extends Span {
  name: string
  nameEnd: number
  attributes: HtmlAttribute[]
}

/** Start tags of an Angular template, skipping comments and interpolations. */
export function scanTemplate(text: string): HtmlElement[] {
  const elements: HtmlElement[] = []
  const n = text.length
  let i = 0
  while (i < n) {
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4)
      i = end < 0 ? n : end + 3
      continue
    }
    if (text.startsWith('{{', i)) {
      const end = text.indexOf('}}', i + 2)
      i = end < 0 ? n : end + 2
      continue
    }
    if (text[i] !== '<' || !/[A-Za-z]/.test(text[i + 1] ?? '')) {
      i++
      continue
    }
    const start = i
    i++
    while (i < n && /[\w:-]/.test(text[i]!)) i++
    const element: HtmlElement = {
      name: text.slice(start + 1, i),
      start,
      nameEnd: i,
      end: n,
      attributes: [],
    }
    for (;;) {
      while (i < n && /\s/.test(text[i]!)) i++
      if (i >= n) break
      if (text[i] === '>' || text.startsWith('/>', i)) {
        i += text[i] === '>' ? 1 : 2
        element.end = i
        break
      }
      const attribute: HtmlAttribute = { name: '', start: i, end: i }
      while (i < n && !/[\s=>]/.test(text[i]!) && !text.startsWith('/>', i)) i++
      attribute.name = text.slice(attribute.start, i)
      if (!attribute.name) {
        i++
        continue
      }
      let j = i
      while (j < n && /\s/.test(text[j]!)) j++
      if (text[j] === '=') {
        j++
        while (j < n && /\s/.test(text[j]!)) j++
        const quote = text[j]
        if (quote === '"' || quote === "'") {
          const close = text.indexOf(quote, j + 1)
          const end = close < 0 ? n : close
          attribute.value = { start: j + 1, end }
          i = end + 1
        } else {
          const begin = j
          while (j < n && !/[\s>]/.test(text[j]!)) j++
          attribute.value = { start: begin, end: j }
          i = j
        }
      }
      attribute.end = i
      element.attributes.push(attribute)
    }
    elements.push(element)
    i = element.end
  }
  return elements
}

const inputs: Record<string, MotionKind> = {
  joltAnimate: 'enter',
  joltPress: 'press',
  joltHover: 'hover',
  joltInView: 'inview',
}
const directiveClasses: Record<string, string> = {
  JoltAnimateDirective: 'joltAnimate',
  JoltPressDirective: 'joltPress',
  JoltHoverDirective: 'joltHover',
  JoltInViewDirective: 'joltInView',
}

/** The span of `key: value` at the top level of an object literal. */
function property(text: string, key: string): Span | undefined {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    if (char === '"' || char === "'" || char === '`') {
      i++
      while (i < text.length && text[i] !== char) i += text[i] === '\\' ? 2 : 1
      continue
    }
    if ('([{'.includes(char)) depth++
    else if (')]}'.includes(char)) depth--
    else if (
      depth === 1 &&
      text.startsWith(key, i) &&
      !/[\w$]/.test(text[i - 1] ?? '') &&
      /^\s*:/.test(text.slice(i + key.length))
    ) {
      const colon = text.indexOf(':', i + key.length)
      let start = colon + 1
      while (/\s/.test(text[start] ?? '')) start++
      let end = start,
        nested = 0
      for (; end < text.length; end++) {
        const next = text[end]!
        if (next === '"' || next === "'" || next === '`') {
          end++
          while (end < text.length && text[end] !== next)
            end += text[end] === '\\' ? 2 : 1
          continue
        }
        if ('([{'.includes(next)) nested++
        else if (')]}'.includes(next)) {
          if (!nested) break
          nested--
        } else if (next === ',' && !nested) break
      }
      while (end > start && /\s/.test(text[end - 1]!)) end--
      return { start, end }
    }
  }
  return undefined
}

const unescape = (text: string) => text.replace(/\\(.)/g, '$1')

/**
 * Compiles Angular directives whose inputs are literals in inline component templates:
 * `[joltAnimate]`, `[joltPress]`, `[joltHover]` and `[joltInView]` from
 * `@rafaelaugusto/jolt/web/angular`. The bindings become classes, the module imports
 * the CSS, and directives the template no longer uses leave the component's imports.
 */
export function compileAngularMotion(
  source: string,
  filename: string,
  options: FrameworkMotionOptions = {},
): FrameworkMotionResult | undefined {
  const module = '@rafaelaugusto/jolt/web/angular'
  if (!source.includes(module) || !/\btemplate\s*:/.test(source)) return undefined
  const classes = localNames(source, module, Object.keys(directiveClasses))
  const motion = new ModuleMotion(source, filename, options)
  const removable = new Set<string>()
  for (const call of findCalls(source, new Set(['Component']))) {
    const argument = call.args[0]
    if (!argument || !argument.text.trim().startsWith('{')) continue
    const object = argument.text
    const template = property(object, 'template')
    if (!template) continue
    const literal = object.slice(template.start, template.end)
    const quote = literal[0]
    if (
      (quote !== '`' && quote !== '"' && quote !== "'") ||
      literal.at(-1) !== quote ||
      (quote === '`' && literal.includes('${'))
    )
      continue
    const offset = argument.start + template.start + 1
    const text = literal.slice(1, -1)
    const edits: Edit[] = []
    let changed = false
    for (const element of scanTemplate(text)) {
      const customRuntime = element.attributes.some((attribute) =>
        /^\[?joltRuntime\]?$/.test(attribute.name),
      )
      const declarations: Declaration<HtmlAttribute>[] = []
      for (const attribute of element.attributes) {
        const bound = /^\[(\w+)\]$/.exec(attribute.name)?.[1]
        const name = bound ?? attribute.name
        const kind = inputs[name]
        if (!kind) continue
        if (customRuntime || !attribute.value) {
          motion.fallback(
            offset + attribute.start,
            attribute.name,
            customRuntime
              ? 'The element specifies joltRuntime.'
              : 'Missing binding value.',
          )
          continue
        }
        let value: Declaration<never>['value']
        if (bound) {
          const parsed = parseLiteral(
            unescape(text.slice(attribute.value.start, attribute.value.end)).trim(),
          )
          if (!parsed) {
            motion.fallback(
              offset + attribute.start,
              attribute.name,
              'The value is only known at runtime.',
            )
            continue
          }
          value = parsed
        } else {
          value = {
            value: unescape(text.slice(attribute.value.start, attribute.value.end)),
          }
        }
        declarations.push({
          kind,
          value,
          source: attribute,
          ...(kind === 'press' && { options: 'adapter' as const }),
        })
      }
      if (!declarations.length) continue
      const plan = motion.element(declarations, (attribute) => ({
        at: offset + attribute.start,
        name: attribute.name,
      }))
      if (!plan.classes.length) continue
      changed = true
      for (const attribute of plan.compiled) {
        let start = attribute.start
        while (start > 0 && /[ \t]/.test(text[start - 1]!)) start--
        edits.push({ start, end: attribute.end, text: '' })
      }
      const names = plan.classes.join(' ')
      const existing = element.attributes.find((attribute) => attribute.name === 'class')
      if (existing?.value)
        edits.push({
          start: existing.value.end,
          end: existing.value.end,
          text: `${existing.value.end > existing.value.start ? ' ' : ''}${names}`,
        })
      else {
        const escaped = quote === '"' ? '\\"' : '"'
        edits.push({
          start: element.nameEnd,
          end: element.nameEnd,
          text: ` class=${escaped}${names}${escaped}`,
        })
      }
    }
    if (!changed) continue
    const rewritten = applyEdits(text, edits)
    for (const edit of edits)
      motion.edits.push({
        start: offset + edit.start,
        end: offset + edit.end,
        text: edit.text,
      })
    const list = property(object, 'imports')
    if (!list) continue
    const array = object.slice(list.start, list.end)
    if (!array.startsWith('[') || !array.endsWith(']')) continue
    const entries = array
      .slice(1, -1)
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
    const kept = entries.filter((entry) => {
      const imported = classes.get(entry)
      if (!imported) return true
      const selector = directiveClasses[imported]!
      const used = new RegExp(`[\\s\\[*]${selector}[\\]\\s=>/]`).test(rewritten)
      if (!used) removable.add(entry)
      return used
    })
    if (kept.length !== entries.length)
      motion.edits.push({
        start: argument.start + list.start,
        end: argument.start + list.end,
        text: `[${kept.join(', ')}]`,
      })
  }
  if (!motion.rules.size) return motion.result(source)
  const code = prepend(
    pruneImports(applyEdits(source, motion.edits), module, removable),
    motion.statements(),
  )
  return motion.result(code)
}
