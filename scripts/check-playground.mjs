import { parse } from '@babel/parser'
import { readFile, readdir } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const directory = new URL('docs/.vitepress/theme/motion/lab/', root)
const read = async (url) =>
  parse(await readFile(url, 'utf8'), { sourceType: 'module', plugins: ['typescript'] })
const publicFile = await read(new URL('src/web/public.ts', root))
const runtime = publicFile.program.body
  .map((node) => node.declaration ?? node)
  .find((node) => node.type === 'TSInterfaceDeclaration' && node.id.name === 'WebRuntime')
const picked = runtime.extends[0].typeParameters.params[1]
// Core functions such as sequence() take the runtime first, like feature entries.
const core = publicFile.program.body
  .filter(
    (node) =>
      node.type === 'ExportNamedDeclaration' &&
      node.exportKind !== 'type' &&
      node.source?.value === './sequence.js',
  )
  .flatMap((node) => node.specifiers.map((specifier) => specifier.exported.name))
const entries = new URL('src/web/entries/', root)
const features = []
const collect = async (url) => {
  for (const node of (await read(url)).program.body)
    if (node.type === 'ExportAllDeclaration')
      await collect(new URL(node.source.value.replace(/\.js$/, '.ts'), url))
    else if (
      node.type === 'ExportNamedDeclaration' &&
      node.source &&
      node.exportKind !== 'type'
    ) {
      for (const specifier of node.specifiers)
        if (specifier.exportKind !== 'type') features.push(specifier.exported.name)
    } else if (
      node.type === 'ExportNamedDeclaration' &&
      ['TSDeclareFunction', 'FunctionDeclaration'].includes(node.declaration?.type)
    )
      features.push(node.declaration.id.name)
}
for (const name of await readdir(entries)) await collect(new URL(name, entries))
const methods = new Set([
  ...picked.types.map((type) => type.literal.value),
  ...core,
  ...features,
])
const covered = new Set(),
  invoked = new Set(),
  aliases = new Map()
for (const name of await readdir(directory)) {
  if (!name.endsWith('.ts')) continue
  const source = await read(new URL(name, directory))
  const visit = (node) => {
    if (
      node.type === 'ObjectProperty' &&
      node.key.name === 'apis' &&
      node.value.type === 'ArrayExpression'
    )
      for (const value of node.value.elements) {
        if (value.type !== 'StringLiteral')
          throw new Error('API coverage must use literal method names')
        covered.add(value.value)
      }
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression')
      invoked.add(node.callee.property.name)
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier')
      invoked.add(node.callee.name)
    if (node.type === 'ImportSpecifier' && node.imported.name !== node.local.name)
      aliases.set(node.local.name, node.imported.name)
    if (node.type === 'VariableDeclarator' && node.id.name === 'hostAPIs') {
      const object = node.init.expression
      for (const property of object.properties) covered.add(property.key.name)
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) visit(child)
      } else if (value?.type) visit(value)
    }
  }
  visit(source)
}
const missing = [...methods].filter((name) => !covered.has(name))
const invalid = [...covered].filter((name) => !methods.has(name))
for (const [local, imported] of aliases) if (invoked.has(local)) invoked.add(imported)
const uncalled = [...covered].filter(
  (name) => !invoked.has(name) && !['configure', 'release', 'dispose'].includes(name),
)
if (missing.length || invalid.length || uncalled.length)
  throw new Error(JSON.stringify({ missing, invalid, uncalled }))
console.log(
  `Playground coverage: all ${methods.size} public Web runtime methods and feature functions accounted for.`,
)
