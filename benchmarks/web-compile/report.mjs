// Run with a built package or an unpacked npm tarball. The optional second directory
// lets two compiler versions process the same application and runtime.
import { deepStrictEqual, strictEqual } from 'node:assert'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = fileURLToPath(new URL('../../', import.meta.url))
const reference = process.argv.includes('--reference')
const sheets = process.argv.includes('--sheets')
const [pkg = root, runtime = pkg] = process.argv
  .slice(2)
  .filter((arg) => !['--reference', '--sheets'].includes(arg))
  .map((path) => resolve(path))
const require = createRequire(import.meta.url)
const docs = createRequire(join(root, 'node_modules/vitepress/package.json'))
const { jolt, JoltWebpackPlugin } = await import(
  pathToFileURL(join(pkg, 'dist/compiler/index.js')).href
)
const manifest = JSON.parse(readFileSync(join(runtime, 'package.json'), 'utf8'))
const entries = [
  'web',
  'web/interaction',
  'web/compiled',
  'web/scroll',
  'web/haptics',
  'web/gestures',
  'web/values',
  'web/gesture-sheet',
  'web/scroll-sheet',
  'web/bottom-sheet',
].map((name) => [
  '@rafaelaugusto/jolt/' + name,
  join(runtime, manifest.exports['./' + name].default),
])
const webpack = require('webpack')
const webpackBuild = async (entry, report) => {
  const path = mkdtempSync(join(tmpdir(), 'jolt-report-'))
  const compiler = webpack({
    context: root,
    mode: 'production',
    devtool: false,
    entry,
    output: { path },
    resolve: {
      alias: Object.fromEntries(entries.map(([name, file]) => [name + '$', file])),
    },
    plugins: [new JoltWebpackPlugin({ report })],
  })
  try {
    const initial = await new Promise((resolve, reject) =>
      compiler.run((error, stats) => {
        if (error || stats.hasErrors())
          reject(error ?? new Error(stats.toString('errors-only')))
        else resolve(stats.compilation.entrypoints.get('main').getFiles())
      }),
    )
    return readdirSync(path)
      .filter((name) => name.endsWith('.js'))
      .sort()
      .map((name) => ({
        initial: initial.includes(name),
        content: readFileSync(join(path, name)),
      }))
  } finally {
    await new Promise((resolve) => compiler.close(resolve))
    rmSync(path, { recursive: true, force: true })
  }
}

function viteBuild(from) {
  return async (entry, report) => {
    const { build } = await import(pathToFileURL(from.resolve('vite')).href)
    const { output } = await build({
      configFile: false,
      root,
      logLevel: 'silent',
      plugins: [jolt({ report })],
      resolve: {
        alias: entries.map(([name, replacement]) => ({
          find: new RegExp('^' + name + '$'),
          replacement,
        })),
      },
      build: {
        target: 'es2022',
        write: false,
        minify: true,
        rollupOptions: { input: entry },
      },
    })
    const chunks = output.filter((chunk) => chunk.type === 'chunk')
    const initial = new Set(
      chunks.filter((chunk) => chunk.isEntry).map((chunk) => chunk.fileName),
    )
    for (const name of initial) {
      const chunk = chunks.find((chunk) => chunk.fileName === name)
      for (const dependency of chunk?.imports ?? []) initial.add(dependency)
    }
    return chunks.map((chunk) => ({
      initial: initial.has(chunk.fileName),
      content: Buffer.from(chunk.code),
    }))
  }
}

const fixtures = join(root, 'benchmarks/size/fixtures')
const cases = sheets
  ? Object.fromEntries(
      ['sheet', 'sheet-gestures', 'sheet-scroll', 'sheet-crop', 'composed-gestures'].map(
        (name) => [name, join(fixtures, 'web-' + name + '.js')],
      ),
    )
  : {
      repeated: join(root, 'benchmarks/web-compile/repeated.js'),
      mixed: join(fixtures, 'web-compiled-mixed.js'),
      haptic: join(fixtures, 'web-haptic.js'),
      graph: join(fixtures, 'web-interaction-graph.js'),
      scroll: join(fixtures, 'web-compiled-scroll-linked.js'),
    }
for (const [tool, build] of [
  ['Vite ' + docs('vite/package.json').version, viteBuild(docs)],
  ['Vite ' + require('vite/package.json').version, viteBuild(require)],
  ['webpack ' + webpack.version, webpackBuild],
]) {
  for (const [fixture, entry] of Object.entries(cases)) {
    const reports = []
    const chunks = await build(entry, (data) => reports.push(data))
    deepStrictEqual(
      chunks,
      await build(entry),
      tool + ' reporting changed generated JavaScript',
    )
    if (sheets)
      strictEqual(
        chunks.every((chunk) => chunk.initial),
        true,
      )
    else if (!reference) strictEqual(reports.length, 1)
    const report = reports[0]
    if (report) for (const site of report.dynamic) site.file = site.file.replace(root, '')
    if (!reference && !sheets) {
      strictEqual(
        chunks.some((chunk) => !chunk.initial),
        fixture === 'scroll',
        tool + ' unexpected deferred output in ' + fixture,
      )
      if (fixture === 'mixed') {
        strictEqual(report.waapi, 1)
        strictEqual(report.dynamic.length, 1)
        strictEqual(report.dynamic[0].line, 9)
      } else if (fixture === 'haptic') {
        strictEqual(report.waapi, 1)
        strictEqual(report.haptics, 1)
        strictEqual(report.dynamic.length, 0)
      } else if (fixture === 'graph') strictEqual(report.graphs, 1)
      else if (fixture === 'scroll') strictEqual(report.timelines, 2)
      else {
        strictEqual(report.waapi, 6)
        strictEqual(report.sequences, 1)
        strictEqual(report.presets, 1)
        strictEqual(report.reusedPlans, 5)
      }
    }
    const sizes = chunks.map(({ initial, content }) => ({
      initial,
      bytes: content.length,
      gzip: gzipSync(content, { level: 9 }).length,
    }))
    console.log(JSON.stringify({ tool, fixture, sizes, report }))
  }
}
