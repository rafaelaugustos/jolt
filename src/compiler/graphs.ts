import { createRequire } from 'node:module'
import type * as t from '@babel/types'
import type { MotionDocument } from '../core/description.js'
import { compileInteraction } from '../core/interaction-graph.js'

export type GraphPlatform = 'web' | 'nativescript'
export interface GraphResult {
  code: string
  compiled: number
  warnings: string[]
}

const entryFor = {
  web: '@rafaelaugusto/jolt/web/interaction',
  nativescript: '@rafaelaugusto/jolt/interaction',
}

const knownMembers = new Set([
  'dispose',
  'pause',
  'play',
  'suspend',
  'resume',
  'cancel',
  'value',
  'velocity',
  'events',
  'frames',
  'to',
  'input',
  'paused',
  'suspended',
  'disposed',
])

/** Pack only closed calls. Any alias, export, mutation, or potentially updatable
 * handle retains the original validator and builder. Never evaluate user JS. */
export function compileGraphs(
  source: string,
  filename: string,
  platform: GraphPlatform = 'web',
): GraphResult | undefined {
  const entry = entryFor[platform]
  if (!source.includes(entry)) return
  const fallback = (reason: string) => ({
    code: source,
    compiled: 0,
    warnings: [filename + ' ' + reason],
  })
  let ast: t.Program
  try {
    // The parser is optional and loaded only by builds importing this feature.
    const { parse } = createRequire(import.meta.url)(
      '@babel/parser',
    ) as typeof import('@babel/parser')
    ast = parse(source, {
      sourceType: 'module',
      plugins: [
        'typescript',
        'decorators-legacy',
        ...(/\.[jt]sx$/.test(filename) ? ['jsx' as const] : []),
      ],
    }).program
  } catch {
    return fallback(
      'Graph packing requires @babel/parser and a supported module. Keeping interaction() at runtime.',
    )
  }
  const statement = ast.body.find(
    (node): node is t.ImportDeclaration =>
      node.type === 'ImportDeclaration' &&
      node.source.value === entry &&
      node.importKind !== 'type',
  )
  const spec = statement?.specifiers.find(
    (node): node is t.ImportSpecifier =>
      node.type === 'ImportSpecifier' &&
      node.importKind !== 'type' &&
      node.imported.type === 'Identifier' &&
      node.imported.name === 'interaction',
  )
  if (!spec || !statement) return
  const name = spec.local.name
  const offset = platform === 'web' ? 1 : 0
  const parents = new Map<t.Node, t.Node>()
  const uses = new Map<string, t.Identifier[]>()
  function visit(node: t.Node) {
    if (node.type === 'Identifier') {
      const refs = uses.get(node.name) ?? []
      refs.push(node)
      uses.set(node.name, refs)
    }
    function child(item: unknown) {
      if (
        !item ||
        typeof item !== 'object' ||
        !('type' in item) ||
        typeof item.type !== 'string'
      )
        return
      const next = item as t.Node
      parents.set(next, node)
      visit(next)
    }
    for (const item of Object.values(node))
      if (Array.isArray(item)) item.forEach(child)
      else child(item)
  }
  visit(ast)
  const refs = (key: string) => uses.get(key) ?? []
  if (refs('eval').some((ref) => parents.get(ref)?.type === 'CallExpression')) return
  const calls: t.CallExpression[] = []
  for (const ref of refs(name)) {
    const parent = parents.get(ref)
    if (
      parent === spec ||
      (parent?.type === 'ImportSpecifier' &&
        parent.imported === ref &&
        parent.local.name !== name)
    )
      continue
    // A second binding could shadow the import. Leave the whole module alone.
    if (parent?.type !== 'CallExpression' || parent.callee !== ref) return
    calls.push(parent)
  }
  if (!calls.length) return
  const text = (node: t.Node) => {
    const raw = source.slice(node.start!, node.end!)
    return node.type === 'SequenceExpression' ? '(' + raw + ')' : raw
  }
  // Decode only literal AST nodes. Never read identifiers (including a shadowed
  // undefined), accessors or prototype setters from a document.
  function literal(node: t.Node): unknown {
    switch (node.type) {
      case 'StringLiteral':
      case 'BooleanLiteral':
      case 'NumericLiteral':
        return node.value
      case 'NullLiteral':
        return null
      case 'TSAsExpression':
      case 'TSSatisfiesExpression':
        return literal(node.expression)
      case 'UnaryExpression': {
        const value = literal(node.argument)
        if (typeof value === 'number' && (node.operator === '-' || node.operator === '+'))
          return node.operator === '-' ? -value : value
        break
      }
      case 'ArrayExpression':
        return node.elements.map((item) => {
          if (!item) throw new TypeError('Sparse array.')
          return literal(item)
        })
      case 'ObjectExpression':
        return Object.fromEntries(
          node.properties.map((prop) => {
            if (prop.type !== 'ObjectProperty' || prop.computed)
              throw new TypeError('Dynamic property.')
            const key = prop.key.type === 'Identifier' ? prop.key.name : literal(prop.key)
            if (
              (typeof key !== 'string' && typeof key !== 'number') ||
              key === '__proto__'
            )
              throw new TypeError('Unsupported property.')
            return [key, literal(prop.value)]
          }),
        )
    }
    throw new TypeError('Expected a literal.')
  }
  const fixedMember = (node: t.Node) => {
    const member = parents.get(node)
    return (
      (member?.type === 'MemberExpression' ||
        member?.type === 'OptionalMemberExpression') &&
      member.object === node &&
      !member.computed &&
      member.property.type === 'Identifier' &&
      knownMembers.has(member.property.name)
    )
  }
  function fixedHandle(call: t.CallExpression) {
    const parent = parents.get(call)!
    if (parent.type === 'ExpressionStatement' || fixedMember(call)) return true
    if (
      parent.type !== 'VariableDeclarator' ||
      parent.id.type !== 'Identifier' ||
      parent.init !== call
    )
      return false
    const declaration = parents.get(parent)!
    return (
      declaration.type === 'VariableDeclaration' &&
      declaration.kind === 'const' &&
      parents.get(declaration)?.type !== 'ExportNamedDeclaration' &&
      refs(parent.id.name).every((ref) => ref === parent.id || fixedMember(ref))
    )
  }
  function documentOf(arg: t.Node) {
    if (arg.type !== 'Identifier') return literal(arg)
    for (const node of ast.body) {
      if (
        node.type !== 'VariableDeclaration' ||
        node.kind !== 'const' ||
        node.end! > arg.start!
      )
        continue
      for (const binding of node.declarations) {
        if (
          binding.id.type !== 'Identifier' ||
          binding.id.name !== arg.name ||
          !binding.init
        )
          continue
        if (
          refs(arg.name).some(
            (ref) =>
              ref !== binding.id && !calls.some((call) => call.arguments[offset] === ref),
          )
        )
          throw new TypeError(`The module reads or changes "${arg.name}" at runtime.`)
        return literal(binding.init)
      }
    }
    throw new TypeError(`"${arg.name}" is not a document defined in this module.`)
  }
  function pack(call: t.CallExpression) {
    const args = call.arguments
    if (
      args.length < offset + 3 ||
      args.length > offset + 4 ||
      args.some((arg) => arg.type === 'SpreadElement')
    )
      throw new TypeError('Expected fixed arguments.')
    const doc = documentOf(args[offset]!) as unknown as MotionDocument
    const key = literal(args[offset + 1]!)
    if (typeof key !== 'string') throw new TypeError('The name is only known at runtime.')
    if (!fixedHandle(call)) throw new TypeError('The handle may reach update().')
    let parameters: Record<string, number> = {}
    const options = args[offset + 3]
    if (options) {
      if (options.type !== 'ObjectExpression')
        throw new TypeError('The options are only known at runtime.')
      for (const prop of options.properties) {
        if (prop.type !== 'ObjectProperty' || prop.computed)
          throw new TypeError('Dynamic options.')
        const key = prop.key.type === 'Identifier' ? prop.key.name : literal(prop.key)
        if (key === 'accessibility')
          throw new TypeError('Accessible graphs add events at runtime.')
        if (key === 'parameters') {
          const value = literal(prop.value)
          if (
            !value ||
            typeof value !== 'object' ||
            Array.isArray(value) ||
            Object.values(value).some(
              (item) => typeof item !== 'number' || !Number.isFinite(item),
            )
          )
            throw new TypeError('Dynamic parameters.')
          parameters = value as Record<string, number>
        } else if (key !== 'on' && key !== 'panFromPress')
          throw new TypeError('Unknown option.')
      }
    }
    const springs = platform === 'web' ? undefined : ([] as number[])
    const compiled = compileInteraction(
      doc,
      key,
      { parameters, platform: platform === 'web' ? 'web' : 'ios' },
      springs,
    )
    if (platform === 'nativescript')
      compileInteraction(doc, key, { parameters, platform: 'android' })
    return JSON.stringify({ compiled, springs })
  }
  const warnings: string[] = []
  const edits: { start: number; end: number; text: string }[] = []
  const programs = new Map<string, string>()
  let prefix = '__jolt'
  while (source.includes(prefix)) prefix += '_'
  for (const call of calls) {
    try {
      const packed = pack(call)
      const id = programs.get(packed) ?? prefix + 'Graph' + programs.size
      programs.set(packed, id)
      const args = call.arguments
      edits.push({
        start: call.start!,
        end: call.end!,
        text: `${prefix}Packed(${[...args.slice(0, offset).map(text), id, ...args.slice(offset + 2).map(text)].join(', ')})`,
      })
    } catch (error) {
      warnings.push(
        `${filename}:${call.loc!.start.line} interaction() is checked when it runs: ${(error as Error).message}`,
      )
    }
  }
  if (!edits.length) return { code: source, compiled: 0, warnings }
  const keep = statement.specifiers.filter(
    (node) => node !== spec || edits.length !== calls.length,
  )
  const imports = keep.map(text)
  if (keep.some((node) => node.type !== 'ImportSpecifier'))
    return fallback('Keep the interaction import separate from default imports.')
  imports.push(`packedInteraction as ${prefix}Packed`)
  const declarations = [
    `import { ${imports.join(', ')} } from '${entry}'`,
    ...Array.from(programs, ([program, id]) => `const ${id} = ${program}`),
    '',
  ]
  let code = source
  let end = source.length
  for (const edit of [
    ...edits,
    { start: statement.start!, end: statement.end!, text: declarations.join('\n') },
  ].sort((a, b) => b.start - a.start)) {
    if (edit.end > end || edits.some((edit) => edit.start < statement.end!))
      return fallback('Nested or early graph calls stay at runtime.')
    code = code.slice(0, edit.start) + edit.text + code.slice(edit.end)
    end = edit.start
  }
  return { code, compiled: edits.length, warnings }
}
