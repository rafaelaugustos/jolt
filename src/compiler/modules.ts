import type { Span } from './scan.js'

export interface Specifier extends Span {
  imported: string
  local: string
  type: boolean
}

export interface NamedImport extends Span {
  specifiers: Specifier[]
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

/** `import { a, b as c } from 'module'` statements, with each specifier's span. */
export function importsFrom(source: string, module: string): NamedImport[] {
  const pattern = new RegExp(
    `import\\s*(type\\s+)?\\{([^}]*)\\}\\s*from\\s*(['"])${escape(module)}\\3[ \\t]*;?`,
    'g',
  )
  return [...source.matchAll(pattern)].map((match) => {
    const start = match.index!
    const open = start + match[0].indexOf('{') + 1
    const specifiers: Specifier[] = []
    let at = open
    for (const part of match[2]!.split(',')) {
      const text = part.trim()
      const offset = at + part.indexOf(text)
      at += part.length + 1
      if (!text) continue
      const type = !!match[1] || /^type\s/.test(text)
      const [imported, local = imported] = text
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)
        .map((name) => name.trim())
      specifiers.push({
        imported: imported!,
        local: local!,
        type,
        start: offset,
        end: offset + text.length,
      })
    }
    return { start, end: start + match[0].length, specifiers }
  })
}

/** The local names of `names` imported from `module`, mapped to what they import. */
export function localNames(source: string, module: string, names: readonly string[]) {
  const found = new Map<string, string>()
  for (const statement of importsFrom(source, module))
    for (const specifier of statement.specifiers)
      if (!specifier.type && names.includes(specifier.imported))
        found.set(specifier.local, specifier.imported)
  return found
}

/** Positions where `name` is used as a value or directive name, outside of `skip`. */
export function identifierUses(source: string, name: string, skip: readonly Span[] = []) {
  const pattern = new RegExp(
    `(?<![\\w$.])${escape(name)}(?![\\w$])(?!\\s*\\??:(?!:))`,
    'g',
  )
  return [...source.matchAll(pattern)]
    .map((match) => match.index!)
    .filter((index) => !skip.some((span) => index >= span.start && index < span.end))
}

/**
 * Drops the specifiers in `candidates` that the module no longer uses from its imports of
 * `module`, and the statement when nothing is left.
 */
export function pruneImports(
  code: string,
  module: string,
  candidates: ReadonlySet<string>,
) {
  const statements = importsFrom(code, module)
  let result = code
  for (const statement of [...statements].reverse()) {
    const kept = statement.specifiers.filter(
      (specifier) =>
        !candidates.has(specifier.local) ||
        identifierUses(code, specifier.local, statements).length > 0,
    )
    if (kept.length === statement.specifiers.length) continue
    const quote = /(['"])/.exec(code.slice(statement.start, statement.end))?.[1] ?? "'"
    const separator = code[statement.end - 1] === ';' ? ';' : ''
    const text = kept.length
      ? `import { ${kept.map((specifier) => code.slice(specifier.start, specifier.end)).join(', ')} } from ${quote}${module}${quote}${separator}`
      : ''
    result = result.slice(0, statement.start) + text + result.slice(statement.end)
  }
  return result
}

/** Where statements can be added: after leading comments and directives such as 'use client'. */
export function prologueEnd(code: string) {
  const prologue = /^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|(['"])use [\w ]+\1\s*;?)*/.exec(
    code,
  )
  let end = prologue?.[0].length ?? 0
  while (end > 0 && /\s/.test(code[end - 1]!)) end--
  return end
}

export const lineOf = (source: string, index: number) =>
  source.slice(0, index).split('\n').length
