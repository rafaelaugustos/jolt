// Compare two locally packed Jolt archives without running their code or install scripts.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { performance } from 'node:perf_hooks'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { build } from 'esbuild'
import ts from '../angular-tools/node_modules/typescript/lib/typescript.js'

const root = resolve(import.meta.dirname, '../..')
const [baseline, candidate] = process.argv.slice(2)
if (!baseline || !candidate)
  throw Error(
    'Usage: node benchmarks/stability/compatibility.mjs BASELINE.tgz CANDIDATE.tgz',
  )
const name = '@rafaelaugusto/jolt'
const workspace = mkdtempSync(join(tmpdir(), 'jolt-compatibility-'))
const read = (file) => readFileSync(file, 'utf8')
const errors = []
const additions = []
const imports = []
const typedEntries = (pkg) =>
  Object.keys(pkg.entries).filter((key) => key !== './package.json')
const target = (pkg, key, kind) => resolve(pkg.path, pkg.entries[key][kind])
const difference = (a, b) => [...a].filter((key) => !b.has(key))

async function unpack(file, label) {
  const dir = join(workspace, label)
  const path = join(dir, 'node_modules', name)
  mkdirSync(path, { recursive: true })
  execFileSync('tar', ['-xzf', resolve(file), '--strip-components', '1', '-C', path])
  const manifest = JSON.parse(read(join(path, 'package.json')))
  if (manifest.name !== name) throw Error('Expected ' + name)
  const pkg = { dir, path, entries: manifest.exports }
  if (
    manifest.type !== 'module' ||
    manifest.main !== pkg.entries['.'].default ||
    manifest.types !== pkg.entries['.'].types
  )
    throw Error(label + ' root entry mismatch')
  for (const [key, entry] of Object.entries(pkg.entries)) {
    for (const part of key === './package.json'
      ? [entry]
      : [entry.types, entry.default]) {
      if (!part || !part.startsWith('./') || !existsSync(join(path, part)))
        throw Error(label + ' missing ' + key + ' target ' + part)
    }
  }
  const declarations = readdirSync(path, { recursive: true })
    .filter((f) => f.endsWith('.d.ts'))
    .map((file) => ({ file, bytes: statSync(join(path, file)).size }))
    .sort((a, b) => b.bytes - a.bytes)
  const bundle = await build({
    absWorkingDir: path,
    entryPoints: typedEntries(pkg).map((key) => target(pkg, key, 'default')),
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    packages: 'external',
    write: false,
    metafile: true,
    outdir: join(dir, 'out'),
    logLevel: 'silent',
  })
  pkg.js = new Map(
    Object.values(bundle.metafile.outputs)
      .filter((out) => out.entryPoint)
      .map((out) => [resolve(path, out.entryPoint), new Set(out.exports)]),
  )
  pkg.summary = {
    version: manifest.version,
    sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
    entries: Object.keys(pkg.entries).length,
    archiveBytes: statSync(file).size,
    declarations: declarations.length,
    declarationBytes: declarations.reduce((n, d) => n + d.bytes, 0),
    largest: declarations.slice(0, 5),
  }
  return pkg
}

// Two package copies give even identical private fields and symbol brands distinct identities.
// Compare public shapes in memory. The consumer timing below reads the unmodified archives.
function structural(file, text, path) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const edits = []
  function visit(node) {
    if (ts.isClassElement(node)) {
      const flags = ts.getCombinedModifierFlags(node)
      if (
        flags & ts.ModifierFlags.Private ||
        (node.name && ts.isPrivateIdentifier(node.name))
      ) {
        edits.push([node.getStart(), node.end, ''])
        return
      }
      for (const token of node.modifiers ?? [])
        if (token.kind === ts.SyntaxKind.ProtectedKeyword)
          edits.push([token.getStart(), token.end, ''])
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.type &&
      ts.isTypeOperatorNode(node.type) &&
      node.type.operator === ts.SyntaxKind.UniqueKeyword
    )
      edits.push([
        node.type.getStart(),
        node.type.end,
        JSON.stringify(relative(path, file) + '#' + node.name.getText()),
      ])
    ts.forEachChild(node, visit)
  }
  visit(source)
  // Quantify each generic once for both parameter and result. This compares T
  // with the same caller-supplied T instead of a second declaration's free T.
  for (const d of source.statements) {
    if (
      !d.typeParameters?.length ||
      !(
        ts.isTypeAliasDeclaration(d) ||
        ts.isInterfaceDeclaration(d) ||
        ts.isClassDeclaration(d)
      )
    )
      continue
    const params = d.typeParameters.map((p) => p.getText()).join(',')
    const ref =
      d.name.text + '<' + d.typeParameters.map((p) => p.name.text).join(',') + '>'
    text += `\ntype __Compare_${d.name.text} = <${params}>(input: ${ref}) => ${ref};`
  }
  for (const [start, end, value] of edits.reverse())
    text = text.slice(0, start) + value + text.slice(end)
  return text
}

function audit(before, after) {
  const packages = [before, after]
  const options = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  }
  const host = ts.createCompilerHost(options)
  const original = host.readFile
  host.readFile = (file) => {
    const text = original(file)
    const pkg = packages.find((p) => file.startsWith(p.path + '/'))
    return pkg && text && file.endsWith('.d.ts') ? structural(file, text, pkg.path) : text
  }
  const files = packages.flatMap((pkg) =>
    typedEntries(pkg).map((k) => target(pkg, k, 'types')),
  )
  const program = ts.createProgram(files, options, host)
  const checker = program.getTypeChecker()
  for (const diag of program.getSyntacticDiagnostics())
    errors.push(ts.flattenDiagnosticMessageText(diag.messageText, ' '))
  for (const source of program.getSourceFiles()) {
    if (!packages.some((pkg) => source.fileName.startsWith(pkg.path + '/'))) continue
    for (const ref of ts.preProcessFile(source.text).importedFiles) {
      const resolved = ts.resolveModuleName(
        ref.fileName,
        source.fileName,
        options,
        host,
      ).resolvedModule
      if (
        !resolved ||
        (ref.fileName.startsWith('.') && !resolved.resolvedFileName.endsWith('.d.ts'))
      )
        errors.push(
          `Missing declaration for ${ref.fileName} in ${relative(workspace, source.fileName)}`,
        )
    }
  }
  function exported(pkg, key) {
    const source = program.getSourceFile(target(pkg, key, 'types'))
    const module = checker.getSymbolAtLocation(source)
    return new Map(
      checker
        .getExportsOfModule(module)
        .filter((s) => !s.name.startsWith('__Compare_'))
        .map((s) => [
          s.name,
          s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s,
        ]),
    )
  }
  function compareType(s) {
    const declaration = s.declarations?.find((d) => d.typeParameters?.length)
    if (!declaration) return checker.getDeclaredTypeOfSymbol(s)
    const wrapper = declaration
      .getSourceFile()
      .statements.find(
        (d) =>
          ts.isTypeAliasDeclaration(d) &&
          d.name.text === '__Compare_' + declaration.name.text,
      )
    if (!wrapper) throw Error('Missing generic comparison for ' + s.name)
    return checker.getTypeFromTypeNode(wrapper.type)
  }
  const stats = { js: 0, names: 0, types: 0, values: 0, signatures: 0 }
  for (const key of difference(
    Object.keys(before.entries),
    new Set(Object.keys(after.entries)),
  ))
    errors.push('Missing entry ' + key)
  for (const key of difference(
    Object.keys(after.entries),
    new Set(Object.keys(before.entries)),
  ))
    additions.push('entry ' + key)
  for (const key of typedEntries(before)) {
    if (!after.entries[key]) continue
    const [oldJS, newJS] = packages.map((p) => p.js.get(target(p, key, 'default')))
    stats.js += oldJS.size
    for (const n of difference(oldJS, newJS)) errors.push(key + ' missing JS export ' + n)
    const [oldTS, newTS] = packages.map((p) => exported(p, key))
    const names = Array.from(oldTS.keys(), (n, i) => {
      const prefix = oldJS.has(n) ? '' : 'type '
      return `${prefix}${n} as Entry${imports.length}_${i}`
    })
    imports.push(`import { ${names.join(', ')} } from '${name + key.slice(1)}'`)
    stats.names += oldTS.size
    for (const n of newJS)
      if (!newTS.has(n)) errors.push(key + ' missing JS declaration ' + n)
    for (const [n, s] of newTS)
      if (s.flags & ts.SymbolFlags.Value && !newJS.has(n))
        errors.push(key + ' declaration missing in JS ' + n)
    for (const n of difference(newTS.keys(), oldTS)) additions.push(key + ' ' + n)
    for (const [n, a] of oldTS) {
      const b = newTS.get(n)
      const label = key + ' ' + n
      if (!b) {
        errors.push('Missing declaration ' + label)
        continue
      }
      for (const [kind, flag] of [
        ['types', ts.SymbolFlags.Type],
        ['values', ts.SymbolFlags.Value],
      ]) {
        if (!(a.flags & flag)) continue
        stats[kind]++
        if (!(b.flags & flag)) {
          errors.push(label + ' missing ' + kind)
          continue
        }
        const readType = (s) =>
          kind === 'types'
            ? compareType(s)
            : checker.getTypeOfSymbolAtLocation(
                s,
                s.valueDeclaration ?? s.declarations[0],
              )
        const x = readType(a),
          y = readType(b)
        if (y.flags & ts.TypeFlags.Any && !(x.flags & ts.TypeFlags.Any))
          errors.push(label + ' became any')
        if (!checker.isTypeAssignableTo(y, x))
          errors.push(label + ' ' + kind + ' candidate not assignable to baseline')
        if (kind === 'types' && !checker.isTypeAssignableTo(x, y))
          errors.push(label + ' ' + kind + ' baseline not assignable to candidate')
        const declared = kind === 'types' ? checker.getDeclaredTypeOfSymbol(a) : x
        stats.signatures +=
          declared.getCallSignatures().length + declared.getConstructSignatures().length
        const nextDeclared = kind === 'types' ? checker.getDeclaredTypeOfSymbol(b) : y
        for (const prop of checker.getPropertiesOfType(declared)) {
          if (
            !prop.declarations?.some((d) =>
              d.getSourceFile().fileName.startsWith(before.path + '/'),
            )
          )
            continue
          const member = label + '.' + prop.name
          if (!checker.getPropertyOfType(nextDeclared, prop.name))
            errors.push(member + ' removed')
          if (!(prop.flags & ts.SymbolFlags.Method)) continue
          const methods = (owner) =>
            checker
              .getTypeOfPropertyOfType(owner, prop.name)
              ?.getNonNullableType()
              .getCallSignatures() ?? []
          const prior = methods(declared),
            next = methods(nextDeclared)
          stats.signatures += prior.length
          // A method's arguments are bivariant in TypeScript. Guard ordinary methods
          // against narrower inputs. Generic and overloaded APIs use the check above.
          if (
            x !== declared ||
            prior.length !== 1 ||
            next.length !== 1 ||
            prior[0].typeParameters ||
            next[0].typeParameters
          )
            continue
          const typeOf = (s) => checker.getTypeOfSymbol(s)
          prior[0].parameters.forEach((param, index) => {
            const other = next[0].parameters[index]
            if (other && !checker.isTypeAssignableTo(typeOf(param), typeOf(other)))
              errors.push(member + ' narrows argument ' + index)
          })
        }
      }
    }
  }
  return stats
}

try {
  symlinkSync(join(root, 'node_modules'), join(workspace, 'node_modules'), 'dir')
  const a = await unpack(baseline, 'baseline')
  const b = await unpack(candidate, 'candidate')
  const counts = audit(a, b)
  if (!errors.length) measure([a, b])
  console.log(
    JSON.stringify(
      {
        checker: ts.version,
        consumer: createRequire(import.meta.url)('typescript').version,
        counts,
        additions,
        errors,
        baseline: a.summary,
        candidate: b.summary,
      },
      null,
      2,
    ),
  )
  if (errors.length) process.exitCode = 1
} finally {
  rmSync(workspace, { recursive: true, force: true })
}

function measure(packages) {
  const web = `
import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { gestures } from '@rafaelaugusto/jolt/web/gestures'
import { bottomSheet } from '@rafaelaugusto/jolt/web/bottom-sheet'
const runtime = createWebRuntime(document)
const panel = document.createElement('div')
const handle = document.createElement('button')
runtime.animate(panel, {opacity: [0, 1], y: [24, 0]}, {duration: 300})
const drag = gestures(runtime, handle, {pan:true})
const sheet = bottomSheet(runtime, panel, {host: document.body, handle, snap: [0,350]})
drag.dispose()
sheet.dispose()
runtime.dispose()
`
  const all =
    web +
    '\n' +
    imports.join('\n') +
    `
import metadata from '@rafaelaugusto/jolt/package.json'
import { JoltWebpackPlugin } from '@rafaelaugusto/jolt/webpack'
new JoltWebpackPlugin().apply({ context: '.', options: { entry: metadata.name, module: { rules: [] } } })
`
  const config = {
    compilerOptions: {
      noEmit: true,
      strict: true,
      skipLibCheck: true,
      verbatimModuleSyntax: true,
      types: [],
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'bundler',
      resolveJsonModule: true,
    },
    files: ['consumer.ts'],
  }
  for (const [kind, source] of Object.entries({ web, all })) {
    const times = new Map()
    for (const pkg of packages) {
      writeFileSync(join(pkg.dir, 'consumer.ts'), source)
      writeFileSync(join(pkg.dir, 'tsconfig.json'), JSON.stringify(config))
      times.set(pkg, [])
    }
    for (let i = 0; i <= 7; i++) {
      for (const pkg of i % 2 ? packages : packages.slice().reverse()) {
        const sample = typecheck(pkg.dir)
        if (i) times.get(pkg).push(sample)
      }
    }
    for (const [pkg, samples] of times) {
      pkg.summary[kind] = {}
      for (const key of Object.keys(samples[0])) {
        const median = samples.map((sample) => sample[key]).sort((x, y) => x - y)[3]
        pkg.summary[kind][key] = Number(median.toFixed(1))
      }
    }
  }
}

function typecheck(cwd) {
  const tsc = join(root, 'node_modules/typescript/bin/tsc')
  const args = [
    tsc,
    '--extendedDiagnostics',
    '--pretty',
    'false',
    '--project',
    'tsconfig.json',
  ]
  const start = performance.now()
  let output
  try {
    output = execFileSync(process.execPath, args, { cwd, encoding: 'utf8' })
  } catch (error) {
    throw Error(error.stdout || error.message)
  }
  const field = (label) => {
    const match = output.match(new RegExp('^' + label + ':\\s+([0-9.]+)', 'm'))
    if (!match) throw Error('Missing ' + label + ' in ' + output)
    return Number(match[1])
  }
  return {
    wallMs: performance.now() - start,
    checkMs: field('Check time') * 1000,
    totalMs: field('Total time') * 1000,
    memoryK: field('Memory used'),
    files: field('Files'),
    types: field('Types'),
    instantiations: field('Instantiations'),
  }
}
