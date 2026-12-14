import type { Span } from './scan.js'

export interface JsxAttribute extends Span {
  /** `className`, `use:animate`, or `...` for a spread. */
  name: string
  /** A string value includes its quotes; an expression value excludes its braces. */
  value?: Span & { kind: 'string' | 'expression' }
}

export interface JsxTag extends Span {
  name: string
  nameEnd: number
  selfClosing: boolean
  attributes: JsxAttribute[]
}

export interface JsxScan {
  /** Opening tags, in source order. */
  tags: JsxTag[]
  /** Text between tags, which is not JavaScript. */
  text: Span[]
  /** JavaScript blocks: function bodies, statements and object literals. */
  blocks: Span[]
}

const identifierStart = /[A-Za-z_$]/
const identifierPart = /[\w$]/
const space = /\s/
const keywordsBeforeValue =
  /^(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await|default)$/

/** After this token, `/` starts a pattern and `<` starts an element. */
function expectsValue(previous: string) {
  return (
    previous === '' ||
    /^[(,=:[!&|?{};+\-*%<>~^]$/.test(previous) ||
    keywordsBeforeValue.test(previous)
  )
}

/**
 * Opening tags of the JSX in a module, with the spans of their attributes, and the text
 * between tags. TypeScript generics that look like tags are left as code.
 */
export function scanJsx(source: string): JsxScan {
  const n = source.length
  const tags: JsxTag[] = []
  const text: Span[] = []
  const blocks: Span[] = []

  const skipString = (i: number) => {
    const quote = source[i]
    i++
    while (i < n && source[i] !== quote) {
      if (source[i] === '\\') i++
      else if (source[i] === '\n') break
      i++
    }
    return i + 1
  }

  const skipTemplate = (i: number) => {
    i++
    while (i < n) {
      const char = source[i]
      if (char === '\\') i += 2
      else if (char === '`') return i + 1
      else if (char === '$' && source[i + 1] === '{') i = code(i + 2, '}')
      else i++
    }
    return n
  }

  const skipPattern = (i: number) => {
    i++
    let inClass = false
    while (i < n && source[i] !== '\n') {
      if (source[i] === '\\') i++
      else if (source[i] === '[') inClass = true
      else if (source[i] === ']') inClass = false
      else if (source[i] === '/' && !inClass) break
      i++
    }
    i++
    while (identifierPart.test(source[i] ?? '')) i++
    return i
  }

  const skipSpace = (i: number) => {
    for (;;) {
      while (i < n && space.test(source[i]!)) i++
      if (source.startsWith('//', i)) {
        const end = source.indexOf('\n', i)
        i = end < 0 ? n : end
      } else if (source.startsWith('/*', i)) {
        const end = source.indexOf('*/', i + 2)
        i = end < 0 ? n : end + 2
      } else return i
    }
  }

  /** JavaScript from `i` to the `close` that ends it; returns the index after it. */
  function code(i: number, close?: string): number {
    let previous = ''
    const open: number[] = []
    const closers: string[] = []
    while (i < n) {
      const char = source[i]!
      if (char === '/' && (source[i + 1] === '/' || source[i + 1] === '*')) {
        i = skipSpace(i)
        continue
      }
      if (space.test(char)) {
        i++
        continue
      }
      if (char === '"' || char === "'") {
        i = skipString(i)
        previous = 'value'
        continue
      }
      if (char === '`') {
        i = skipTemplate(i)
        previous = 'value'
        continue
      }
      if (char === '/' && expectsValue(previous)) {
        i = skipPattern(i)
        previous = 'value'
        continue
      }
      if (
        char === '<' &&
        expectsValue(previous) &&
        (identifierStart.test(source[i + 1] ?? '') || source[i + 1] === '>')
      ) {
        const end = element(i)
        if (end > 0) {
          i = end
          previous = 'value'
          continue
        }
      }
      if (identifierStart.test(char)) {
        const start = i
        while (identifierPart.test(source[i] ?? '')) i++
        previous = source.slice(start, i)
        continue
      }
      if (/\d/.test(char)) {
        while (/[\w.]/.test(source[i] ?? '')) i++
        previous = 'value'
        continue
      }
      if (char === '(' || char === '[' || char === '{') {
        open.push(i)
        closers.push(char === '(' ? ')' : char === '[' ? ']' : '}')
        previous = char
        i++
        continue
      }
      if (char === ')' || char === ']' || char === '}') {
        if (!closers.length) {
          if (char === close) return i + 1
        } else {
          const start = open.pop()!
          closers.pop()
          if (char === '}') blocks.push({ start, end: i + 1 })
        }
        previous = char
        i++
        continue
      }
      previous = char
      i++
    }
    return n
  }

  /** The element at `i`; the index after it, or -1 when this is not JSX. */
  function element(i: number): number {
    const kept = [tags.length, text.length, blocks.length] as const
    const end = tryElement(i)
    if (end < 0) {
      tags.length = kept[0]
      text.length = kept[1]
      blocks.length = kept[2]
    }
    return end
  }

  function tryElement(start: number): number {
    let i = start + 1
    if (source[i] === '>') return children(i + 1, '')
    const nameStart = i
    while (i < n && /[\w$.:-]/.test(source[i]!)) i++
    const name = source.slice(nameStart, i)
    if (!name) return -1
    const tag: JsxTag = {
      name,
      start,
      nameEnd: i,
      end: -1,
      selfClosing: false,
      attributes: [],
    }
    for (;;) {
      i = skipSpace(i)
      if (i >= n) return -1
      const char = source[i]!
      if (char === '/' && source[i + 1] === '>') {
        tag.selfClosing = true
        tag.end = i + 2
        tags.push(tag)
        return i + 2
      }
      if (char === '>') {
        tag.end = i + 1
        tags.push(tag)
        return children(i + 1, name)
      }
      if (char === '{') {
        const end = code(i + 1, '}')
        if (end >= n) return -1
        tag.attributes.push({
          name: '...',
          start: i,
          end,
          value: { kind: 'expression', start: i + 1, end: end - 1 },
        })
        i = end
        continue
      }
      if (!identifierStart.test(char)) return -1
      const attribute: JsxAttribute = { name: '', start: i, end: i }
      while (i < n && /[\w$:-]/.test(source[i]!)) i++
      attribute.name = source.slice(attribute.start, i)
      attribute.end = i
      const equals = skipSpace(i)
      if (source[equals] === '=') {
        const at = skipSpace(equals + 1)
        const quote = source[at]
        if (quote === '"' || quote === "'") {
          const close = source.indexOf(quote, at + 1)
          if (close < 0) return -1
          attribute.value = { kind: 'string', start: at, end: close + 1 }
          i = close + 1
        } else if (quote === '{') {
          const close = code(at + 1, '}')
          if (close >= n) return -1
          attribute.value = { kind: 'expression', start: at + 1, end: close - 1 }
          i = close
        } else if (quote === '<') {
          const close = element(at)
          if (close < 0) return -1
          attribute.value = { kind: 'expression', start: at, end: close }
          i = close
        } else return -1
        attribute.end = i
      }
      tag.attributes.push(attribute)
    }
  }

  function children(i: number, name: string): number {
    for (;;) {
      const start = i
      while (i < n && source[i] !== '<' && source[i] !== '{') i++
      if (i > start) text.push({ start, end: i })
      if (i >= n) return -1
      if (source[i] === '{') {
        i = code(i + 1, '}')
        if (i >= n) return -1
        continue
      }
      if (source[i + 1] === '/') {
        const close = source.indexOf('>', i)
        if (close < 0 || source.slice(i + 2, close).trim() !== name) return -1
        return close + 1
      }
      const end = element(i)
      if (end < 0) return -1
      i = end
    }
  }

  code(0)
  blocks.sort((a, b) => a.start - b.start)
  return { tags, text, blocks }
}

/**
 * The module with JSX text and attribute strings blanked out, offsets unchanged, so that
 * a JavaScript scanner does not read an apostrophe in a sentence as a string.
 */
export function maskJsx(source: string, scan: JsxScan) {
  const chars = source.split('')
  const blank = (start: number, end: number) => {
    for (let i = start; i < end; i++) if (chars[i] !== '\n') chars[i] = ' '
  }
  for (const span of scan.text) blank(span.start, span.end)
  for (const tag of scan.tags)
    for (const attribute of tag.attributes)
      if (attribute.value?.kind === 'string')
        blank(attribute.value.start + 1, attribute.value.end - 1)
  return chars.join('')
}

/** The innermost block around a position. */
export function enclosingBlock(scan: JsxScan, at: number) {
  let found: Span | undefined
  for (const block of scan.blocks)
    if (block.start < at && block.end > at)
      if (!found || block.start >= found.start) found = block
  return found
}
