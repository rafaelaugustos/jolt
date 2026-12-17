import { build } from 'esbuild'
import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  appendFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const budgetsFile = join(root, 'benchmarks/budgets/size.json')
const fixtures = join(root, 'benchmarks/size/fixtures')
const references = join(root, 'benchmarks/size/references')
const split = join(root, 'benchmarks/size/split')
const groups = ['entries', 'fixtures', 'chunks']
const mode = process.argv.includes('--update')
  ? 'update'
  : process.argv.includes('--references')
    ? 'references'
    : 'check'

const external = [
  '@nativescript/core',
  '@nativescript/core/*',
  '@angular/*',
  'nativescript-vue',
  'react',
  'react/*',
  'react-dom',
  'rxjs',
  'solid-js',
  'solid-js/*',
  'svelte',
  'svelte/*',
  'vue',
]

const self = {
  name: 'jolt-exports',
  setup(build) {
    // A chunk loaded later, such as a fallback, is not part of the initial size.
    build.onResolve({ filter: /^\./ }, ({ path, kind, importer }) =>
      kind === 'dynamic-import' && importer.startsWith(join(root, 'dist'))
        ? { path, external: true }
        : undefined,
    )
    build.onResolve({ filter: /^@rafaelaugusto\/jolt(\/.*)?$/ }, ({ path, kind }) => {
      if (kind === 'dynamic-import') return { path, external: true }
      const key = '.' + path.slice('@rafaelaugusto/jolt'.length)
      const target = manifest.exports[key]?.default
      if (!target) return { errors: [{ text: `${path} is not a package export` }] }
      return { path: join(root, target) }
    })
  },
}

async function measure(
  contents,
  resolveDir,
  plugins = [self],
  platform = {},
  loader = 'js',
) {
  const result = await build({
    stdin: { contents, resolveDir, loader },
    jsx: 'automatic',
    bundle: true,
    write: false,
    minify: true,
    format: 'esm',
    target: 'es2022',
    platform: 'browser',
    external,
    plugins,
    define: { 'process.env.NODE_ENV': '"production"', ...platform },
    logLevel: 'silent',
  })
  return compressed(result.outputFiles[0].contents)
}

const compressed = (code) => ({
  minified: code.length,
  gzip: gzipSync(code, { level: 9 }).length,
  brotli: brotliCompressSync(code, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).length,
})

const draggable = /^dist\/web\/(features\/|functions\/)?drag\.js$/

async function chunks() {
  const result = await build({
    entryPoints: [join(split, 'main.js')],
    absWorkingDir: root,
    outdir: join(root, 'dist-split'),
    bundle: true,
    splitting: true,
    write: false,
    minify: true,
    format: 'esm',
    target: 'es2022',
    platform: 'browser',
    external,
    plugins: [self],
    define: { 'process.env.NODE_ENV': '"production"' },
    metafile: true,
    logLevel: 'silent',
  })
  const outputs = result.metafile.outputs
  const files = new Map(
    result.outputFiles.map((file) => [relative(root, file.path), file.contents]),
  )
  const closure = (entry) => {
    const start = Object.keys(outputs).find((path) =>
      outputs[path].entryPoint?.endsWith(`benchmarks/size/split/${entry}.js`),
    )
    if (!start) throw new Error(`The split fixture has no ${entry} chunk.`)
    const seen = new Set()
    const visit = (path) => {
      if (seen.has(path)) return
      seen.add(path)
      for (const record of outputs[path].imports)
        if (record.kind === 'import-statement' && !record.external) visit(record.path)
    }
    visit(start)
    const paths = [...seen]
    const modules = paths.flatMap((path) =>
      Object.entries(outputs[path].inputs)
        .filter(([, input]) => input.bytesInOutput > 0)
        .map(([name]) => name),
    )
    const code = Buffer.concat(paths.map((path) => files.get(path)))
    return { modules, size: compressed(code) }
  }
  const scroll = closure('scroll-linked')
  const drag = closure('drag')
  if (!drag.modules.some((name) => draggable.test(name)))
    throw new Error('The drag split fixture no longer loads drag.')
  return {
    sizes: { main: closure('main').size, 'scroll-linked': scroll.size, drag: drag.size },
    leaks: scroll.modules.filter((name) => draggable.test(name)),
  }
}

// Build plugins run in Node during a build and never reach the browser.
const buildTime = new Set(['./vite', './webpack', './compiler'])

function entries() {
  return Object.entries(manifest.exports)
    .filter(
      ([key, value]) => typeof value === 'object' && value.default && !buildTime.has(key),
    )
    .map(([key, value]) => ({ name: key, path: join(root, value.default) }))
}

function scenarios(directory) {
  return readdirSync(directory)
    .filter((file) => /\.jsx?$/.test(file))
    .sort()
    .map((file) => ({
      name: file.replace(/\.jsx?$/, ''),
      path: join(directory, file),
      loader: file.endsWith('.jsx') ? 'jsx' : 'js',
    }))
}

async function collect() {
  if (!existsSync(join(root, 'dist/index.js')))
    throw new Error('dist/ is missing. Run npm run build first.')
  const results = { entries: {}, fixtures: {}, chunks: {} }
  for (const entry of entries())
    results.entries[entry.name] = await measure(
      `export * from ${JSON.stringify(entry.path)}`,
      root,
    )
  const { compileModule } = await import(join(root, 'dist/compiler/module.js'))
  const { compileGraphs } = await import(join(root, 'dist/compiler/graphs.js'))
  const samples = scenarios(fixtures)
  for (const fixture of samples.filter(({ name }) =>
    [
      'native-interaction-graph',
      'web-interaction-graph',
      'native-sequence',
      'web-haptic',
    ].includes(name),
  )) {
    samples.push({ ...fixture, name: fixture.name.replace('-', '-compiled-') })
  }
  for (const fixture of samples.sort((a, b) =>
    a.name + '.' + a.loader < b.name + '.' + b.loader ? -1 : 1,
  ))
    results.fixtures[fixture.name] = await measure(
      await compiled(fixture, compileModule, compileGraphs),
      fixtures,
      [self],
      platformOf(fixture.name),
      fixture.loader,
    )
  const { sizes, leaks } = await chunks()
  results.chunks = sizes
  results.leaks = leaks
  return results
}

// A web-compiled fixture is measured as the Jolt build plugins leave it, with the CSS
// they generate counted as part of its size. A native-compiled fixture is measured as the
// NativeScript webpack plugin leaves it.
async function compiled(fixture, compileModule, compileGraphs) {
  const source = readFileSync(fixture.path, 'utf8')
  if (fixture.name === 'native-compiled-sequence') {
    const { curveTablesFor, curveTableModule } = await import(
      join(root, 'dist/compiler/index.js')
    )
    const tables = await curveTablesFor([fixture.path])
    if (!tables.length) throw new Error('No sequence curves registered.')
    return curveTableModule(tables) + source
  }
  if (fixture.name.startsWith('native-compiled-')) {
    const result = compileGraphs(source, fixture.path, 'nativescript')
    if (!result?.compiled) throw new Error(`${fixture.name} has no compiled motion.`)
    if (result.warnings.length) throw new Error(result.warnings.join('\n'))
    return result.code
  }
  if (!fixture.name.startsWith('web-compiled-')) return source
  const result = await compileModule(source, fixture.path, { cssImport: () => '' })
  if (!result?.compiled) throw new Error(`${fixture.name} has no compiled motion.`)
  if (result.warnings.length) throw new Error(result.warnings.join('\n'))
  return result.css
    ? `${result.code}\nexport const css = ${JSON.stringify(result.css)}\n`
    : result.code
}

// NativeScript bundlers define __ANDROID__; a fixture named for a platform is measured as its build.
function platformOf(name) {
  if (name.endsWith('-ios')) return { __ANDROID__: 'false' }
  if (name.endsWith('-android')) return { __ANDROID__: 'true' }
  return {}
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`

function table(title, rows, budgets) {
  const lines = [
    `### ${title}`,
    '',
    budgets
      ? '| Name | Minified | gzip | Brotli | gzip budget |'
      : '| Name | Minified | gzip | Brotli |',
    budgets ? '| --- | ---: | ---: | ---: | ---: |' : '| --- | ---: | ---: | ---: |',
  ]
  for (const [name, size] of Object.entries(rows)) {
    const cells = [name, kb(size.minified), kb(size.gzip), kb(size.brotli)]
    if (budgets) cells.push(budgets[name] === undefined ? 'none' : kb(budgets[name]))
    lines.push(`| ${cells.join(' | ')} |`)
  }
  return lines.join('\n') + '\n'
}

function report(markdown) {
  console.log(markdown)
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + '\n')
}

const ceiling = (bytes) => Math.ceil(bytes / 100) * 100

if (mode === 'references') {
  if (!existsSync(join(references, 'node_modules')))
    throw new Error('Run npm ci --prefix benchmarks/size/references first.')
  const rows = {}
  for (const fixture of scenarios(join(references, 'fixtures')))
    rows[fixture.name] = await measure(
      readFileSync(fixture.path, 'utf8'),
      join(references, 'fixtures'),
      [],
    )
  report(table('Reference libraries', rows))
} else {
  const results = await collect()
  if (process.env.JOLT_SIZE_REPORT)
    writeFileSync(process.env.JOLT_SIZE_REPORT, JSON.stringify(results, null, 2) + '\n')
  if (mode === 'update') {
    const budgets = { entries: {}, fixtures: {}, chunks: {} }
    for (const group of groups)
      for (const [name, size] of Object.entries(results[group]))
        budgets[group][name] = ceiling(size.gzip)
    writeFileSync(budgetsFile, JSON.stringify(budgets, null, 2) + '\n')
    report(table('Package entries', results.entries, budgets.entries))
    report(table('Usage fixtures', results.fixtures, budgets.fixtures))
    report(table('Code-split chunks', results.chunks, budgets.chunks))
    console.log(`Updated ${budgetsFile}`)
  } else {
    const budgets = JSON.parse(readFileSync(budgetsFile, 'utf8'))
    report(table('Package entries', results.entries, budgets.entries))
    report(table('Usage fixtures', results.fixtures, budgets.fixtures))
    report(table('Code-split chunks', results.chunks, budgets.chunks))
    const failures = results.leaks.map(
      (name) =>
        `The scroll-linked chunk statically loads ${name}, which only drag needs.`,
    )
    const loose = []
    for (const group of groups) {
      for (const [name, size] of Object.entries(results[group])) {
        const budget = budgets[group]?.[name]
        if (budget === undefined) failures.push(`${name} has no budget.`)
        else if (size.gzip > budget)
          failures.push(
            `${name} is ${size.gzip - budget} bytes over its ${budget}-byte gzip budget.`,
          )
        else if (budget - size.gzip >= 1024) loose.push(name)
      }
      for (const name of Object.keys(budgets[group] ?? {}))
        if (!(name in results[group]))
          failures.push(`${name} has a budget but no longer exists.`)
    }
    if (loose.length)
      console.log(
        `Over 1 KB under budget, tighten with npm run size:update: ${loose.join(', ')}`,
      )
    if (failures.length) {
      console.error(failures.join('\n'))
      console.error(
        'If the growth is intended, run npm run size:update and commit the new budgets.',
      )
      process.exit(1)
    }
  }
}
