import {
  applyEdits,
  fallbackStatement,
  planElement,
  type Declaration,
  type Edit,
  type TemplateOptions,
  type MotionKind,
} from './element.js'
import {
  enclosingBlock,
  maskJsx,
  scanJsx,
  type JsxAttribute,
  type JsxTag,
} from './jsx.js'
import { lineOf, localNames, prologueEnd, pruneImports } from './modules.js'
import { findCalls, parseLiteral, type Call, type StaticCall } from './scan.js'

export interface FrameworkMotionOptions extends TemplateOptions {
  /**
   * The statement that brings a module's compiled CSS into the build. The Vite and
   * webpack plugins point it at a stylesheet module; without it the CSS is only returned.
   */
  cssImport?: (css: string) => string
}

export interface FrameworkMotionResult {
  code: string
  /** The CSS the module needs, one rule set per distinct motion. */
  css: string
  compiled: number
  warnings: string[]
}

/** What compiled elements add to a module: its stylesheet and the in-view fallback. */
export class ModuleMotion {
  readonly rules = new Map<string, string>()
  readonly fallbacks = new Map<string, StaticCall>()
  readonly warnings: string[] = []
  readonly edits: Edit[] = []
  compiled = 0

  constructor(
    readonly source: string,
    readonly filename: string,
    readonly options: FrameworkMotionOptions,
  ) {}

  fallback(at: number, operation: string, reason: string) {
    this.options.onFallback?.({
      file: this.filename,
      line: lineOf(this.source, at),
      operation,
      reason,
    })
  }

  /** Plans one element. Returns its classes and the declarations that compiled. */
  element<T>(
    declarations: readonly Declaration<T>[],
    describe: (source: T) => { at: number; name: string },
  ) {
    const plan = planElement(declarations, this.options)
    for (const { source, reason } of plan.failures) {
      const { at, name } = describe(source)
      this.fallback(at, name, reason)
      this.warnings.push(
        `${this.filename}:${lineOf(this.source, at)} ${name} stays at runtime: ${reason}`,
      )
    }
    for (const [className, css] of plan.rules) this.rules.set(className, css)
    for (const [className, call] of plan.fallbacks) this.fallbacks.set(className, call)
    this.compiled += plan.compiled.length
    return plan
  }

  get css() {
    return [...this.rules.values()].join('\n')
  }

  /** Statements to add to the module's script. */
  statements() {
    const css = this.css
    const style = css && this.options.cssImport ? this.options.cssImport(css) : ''
    return `${style ? style + '\n' : ''}${fallbackStatement(this.fallbacks, this.options)}`
  }

  result(code: string): FrameworkMotionResult | undefined {
    if (!this.rules.size)
      return this.warnings.length
        ? { code: this.source, css: '', compiled: 0, warnings: this.warnings }
        : undefined
    return { code, css: this.css, compiled: this.compiled, warnings: this.warnings }
  }
}

/** Adds the statements after any 'use client' or other directive at the top. */
export function prepend(code: string, statements: string) {
  if (!statements) return code
  const at = prologueEnd(code)
  return at
    ? `${code.slice(0, at)}\n${statements}${code.slice(at)}`
    : `${statements}${code}`
}

const intrinsic = /^[a-z][\w-]*$/

function addClass(
  tag: JsxTag,
  source: string,
  classes: readonly string[],
  names: readonly string[],
): Edit {
  const text = classes.join(' ')
  const attribute = tag.attributes.find((entry) => names.includes(entry.name))
  if (!attribute?.value)
    return attribute
      ? {
          start: attribute.start,
          end: attribute.end,
          text: `${attribute.name}="${text}"`,
        }
      : { start: tag.nameEnd, end: tag.nameEnd, text: ` ${names[0]}="${text}"` }
  const { value } = attribute
  if (value.kind === 'string') {
    const inner = source.slice(value.start + 1, value.end - 1)
    return {
      start: value.end - 1,
      end: value.end - 1,
      text: `${inner.trim() ? ' ' : ''}${text}`,
    }
  }
  const expression = source.slice(value.start, value.end)
  return {
    start: value.start,
    end: value.end,
    text: `[(${expression}), ${JSON.stringify(text)}].filter(Boolean).join(" ")`,
  }
}

function literalOf(text: string | undefined): Declaration<never>['value'] {
  if (text === undefined) return { value: undefined }
  return parseLiteral(text.trim()) ?? 'The value is only known at runtime.'
}

const reactHooks: Record<string, MotionKind> = {
  useAnimate: 'enter',
  usePress: 'press',
  useHover: 'hover',
  useInView: 'inview',
}

/** A hook call used as a statement: its result is not kept. */
function standalone(masked: string, call: Call) {
  const before = masked.slice(0, call.start)
  const previous = before.trimEnd()
  const ended =
    /(?:^|[;{}])$/.test(previous) ||
    (/\n[ \t]*$/.test(before) && !/[=([,+\-*/%&|?:.!<>~^]$/.test(previous))
  return ended && /^[ \t]*(?:;|\r?\n|\}|$)/.test(masked.slice(call.end))
}

/**
 * Compiles React hooks whose values are literals: `useAnimate`, `usePress`, `useHover` and
 * `useInView` from `@rafaelaugusto/jolt/web/react`, called as statements with a ref that
 * one element of the same component receives. The hook calls are removed, the element
 * gets classes and the module imports its CSS.
 */
export function compileReactMotion(
  source: string,
  filename: string,
  options: FrameworkMotionOptions = {},
): FrameworkMotionResult | undefined {
  const module = '@rafaelaugusto/jolt/web/react'
  if (!source.includes(module)) return undefined
  const hooks = localNames(source, module, Object.keys(reactHooks))
  if (!hooks.size) return undefined
  const scan = scanJsx(source)
  const masked = maskJsx(source, scan)
  const motion = new ModuleMotion(source, filename, options)
  const elements = new Map<JsxTag, Declaration<Call>[]>()
  const reject = (call: Call, reason: string) => {
    motion.fallback(call.start, call.callee.name, reason)
    motion.warnings.push(
      `${filename}:${lineOf(source, call.start)} ${call.callee.name} stays at runtime: ${reason}`,
    )
  }
  for (const call of findCalls(masked, new Set(hooks.keys()))) {
    if (call.callee.object !== undefined) continue
    const kind = reactHooks[hooks.get(call.callee.name)!]!
    const [ref, value, settings] = call.args
    if (!ref || (!value && kind !== 'press')) {
      motion.fallback(
        call.start,
        call.callee.name,
        'The hook needs a ref and a motion value.',
      )
      continue
    }
    const literal = literalOf(value?.text)
    if (typeof literal === 'string') {
      motion.fallback(call.start, call.callee.name, literal)
      continue
    }
    if (!standalone(masked, call)) {
      motion.fallback(
        call.start,
        call.callee.name,
        'The hook is not a standalone statement.',
      )
      continue
    }
    if (settings) {
      reject(call, 'Binding options need the runtime.')
      continue
    }
    const name = ref.text.trim()
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) {
      reject(call, 'The ref is an expression.')
      continue
    }
    const block = enclosingBlock(scan, call.start)
    const tags = scan.tags.filter(
      (tag) =>
        (!block || (tag.start > block.start && tag.end <= block.end)) &&
        tag.attributes.some(
          (attribute) =>
            attribute.name === 'ref' &&
            attribute.value?.kind === 'expression' &&
            source.slice(attribute.value.start, attribute.value.end).trim() === name,
        ),
    )
    if (tags.length !== 1) {
      reject(
        call,
        tags.length
          ? `ref={${name}} is on ${tags.length} elements.`
          : `No element in the component has ref={${name}}.`,
      )
      continue
    }
    const tag = tags[0]!
    if (!intrinsic.test(tag.name)) {
      reject(call, `<${tag.name}> is a component; put the ref on an HTML element.`)
      continue
    }
    if (tag.attributes.some((attribute) => attribute.name === '...')) {
      reject(call, 'Spread props on the element could replace its class.')
      continue
    }
    const list = elements.get(tag) ?? []
    list.push({
      kind,
      value: literal,
      source: call,
      ...(kind === 'press' && { options: 'adapter' as const }),
    })
    elements.set(tag, list)
  }
  for (const [tag, declarations] of elements) {
    const plan = motion.element(declarations, (call) => ({
      at: call.start,
      name: call.callee.name,
    }))
    if (!plan.classes.length) continue
    for (const call of plan.compiled) {
      let end = call.end
      const semicolon = /^[ \t]*;/.exec(source.slice(end))
      if (semicolon) end += semicolon[0].length
      motion.edits.push({ start: call.start, end, text: '' })
    }
    motion.edits.push(addClass(tag, source, plan.classes, ['className']))
  }
  if (!motion.rules.size) return motion.result(source)
  const compiledNames = new Set(hooks.keys())
  const code = prepend(
    pruneImports(applyEdits(source, motion.edits), module, compiledNames),
    motion.statements(),
  )
  return motion.result(code)
}

const solidDirectives: Record<string, MotionKind> = {
  animate: 'enter',
  press: 'press',
  hover: 'hover',
  inView: 'inview',
}

/**
 * Compiles Solid directives whose values are literals: `use:animate`, `use:press`,
 * `use:hover` and `use:inView` from `@rafaelaugusto/jolt/web/solid`. The directives become
 * classes and the module imports its CSS.
 */
export function compileSolidMotion(
  source: string,
  filename: string,
  options: FrameworkMotionOptions = {},
): FrameworkMotionResult | undefined {
  const module = '@rafaelaugusto/jolt/web/solid'
  if (!source.includes(module)) return undefined
  const directives = localNames(source, module, Object.keys(solidDirectives))
  if (!directives.size) return undefined
  const scan = scanJsx(source)
  const motion = new ModuleMotion(source, filename, options)
  for (const tag of scan.tags) {
    const declarations: Declaration<JsxAttribute>[] = []
    for (const attribute of tag.attributes) {
      const name = /^use:(.+)$/.exec(attribute.name)?.[1]
      const imported = name && directives.get(name)
      if (!imported) continue
      if (attribute.value?.kind !== 'expression') {
        motion.fallback(
          attribute.start,
          attribute.name,
          'Expected a directive expression.',
        )
        continue
      }
      const literal = literalOf(source.slice(attribute.value.start, attribute.value.end))
      if (typeof literal === 'string') {
        motion.fallback(attribute.start, attribute.name, literal)
        continue
      }
      const kind = solidDirectives[imported]!
      declarations.push({
        kind,
        value: literal,
        source: attribute,
        ...(kind === 'press' && { options: 'adapter' as const }),
      })
    }
    if (!declarations.length) continue
    if (!intrinsic.test(tag.name)) {
      for (const { source } of declarations)
        motion.fallback(source.start, source.name, 'The directive needs an HTML element.')
      continue
    }
    if (tag.attributes.some((attribute) => attribute.name === '...')) {
      for (const { source } of declarations)
        motion.fallback(
          source.start,
          source.name,
          'Spread props on the element could replace its class.',
        )
      motion.warnings.push(
        `${filename}:${lineOf(source, tag.start)} <${tag.name}> stays at runtime: Spread props on the element could replace its class.`,
      )
      continue
    }
    const plan = motion.element(declarations, (attribute) => ({
      at: attribute.start,
      name: attribute.name,
    }))
    if (!plan.classes.length) continue
    for (const attribute of plan.compiled) {
      let start = attribute.start
      while (start > 0 && /[ \t]/.test(source[start - 1]!)) start--
      motion.edits.push({ start, end: attribute.end, text: '' })
    }
    motion.edits.push(addClass(tag, source, plan.classes, ['class', 'className']))
  }
  if (!motion.rules.size) return motion.result(source)
  const code = prepend(
    pruneImports(applyEdits(source, motion.edits), module, new Set(directives.keys())),
    motion.statements(),
  )
  return motion.result(code)
}
