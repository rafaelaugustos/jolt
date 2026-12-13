import { build } from 'esbuild'
import {
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  appendFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const budgetsFile = join(root, 'benchmarks/budgets/size.json')
const fixtures = join(root, 'benchmarks/size/fixtures')
const references = join(root, 'benchmarks/size/references')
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
    build.onResolve({ filter: /^@rafaelaugusto\/jolt(\/.*)?$/ }, ({ path }) => {
      const key = '.' + path.slice('@rafaelaugusto/jolt'.length)
      const target = manifest.exports[key]?.default
      if (!target) return { errors: [{ text: `${path} is not a package export` }] }
      return { path: join(root, target) }
    })
  },
}

async function measure(contents, resolveDir, plugins = [self], platform = {}) {
  const result = await build({
    stdin: { contents, resolveDir, loader: 'js' },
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
  const code = result.outputFiles[0].contents
  return {
    minified: code.length,
    gzip: gzipSync(code, { level: 9 }).length,
    brotli: brotliCompressSync(code, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    }).length,
  }
}

function entries() {
  return Object.entries(manifest.exports)
    .filter(([key, value]) => typeof value === 'object' && value.default)
    .map(([key, value]) => ({ name: key, path: join(root, value.default) }))
}

function scenarios(directory) {
  return readdirSync(directory)
    .filter((file) => file.endsWith('.js'))
    .sort()
    .map((file) => ({ name: file.slice(0, -3), path: join(directory, file) }))
}

async function collect() {
  if (!existsSync(join(root, 'dist/index.js')))
    throw new Error('dist/ is missing. Run npm run build first.')
  const results = { entries: {}, fixtures: {} }
  for (const entry of entries())
    results.entries[entry.name] = await measure(
      `export * from ${JSON.stringify(entry.path)}`,
      root,
    )
  for (const fixture of scenarios(fixtures))
    results.fixtures[fixture.name] = await measure(
      readFileSync(fixture.path, 'utf8'),
      fixtures,
      [self],
      platformOf(fixture.name),
    )
  return results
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
  if (mode === 'update') {
    const budgets = { entries: {}, fixtures: {} }
    for (const group of ['entries', 'fixtures'])
      for (const [name, size] of Object.entries(results[group]))
        budgets[group][name] = ceiling(size.gzip)
    writeFileSync(budgetsFile, JSON.stringify(budgets, null, 2) + '\n')
    report(table('Package entries', results.entries, budgets.entries))
    report(table('Usage fixtures', results.fixtures, budgets.fixtures))
    console.log(`Updated ${budgetsFile}`)
  } else {
    const budgets = JSON.parse(readFileSync(budgetsFile, 'utf8'))
    report(table('Package entries', results.entries, budgets.entries))
    report(table('Usage fixtures', results.fixtures, budgets.fixtures))
    const failures = []
    const loose = []
    for (const group of ['entries', 'fixtures']) {
      for (const [name, size] of Object.entries(results[group])) {
        const budget = budgets[group][name]
        if (budget === undefined) failures.push(`${name} has no budget.`)
        else if (size.gzip > budget)
          failures.push(
            `${name} is ${size.gzip - budget} bytes over its ${budget}-byte gzip budget.`,
          )
        else if (budget - size.gzip >= 1024) loose.push(name)
      }
      for (const name of Object.keys(budgets[group]))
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
