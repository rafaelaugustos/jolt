import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { cpus, loadavg, release, totalmem } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { build, version } from 'esbuild'
import playwright from '@playwright/test/package.json' with { type: 'json' }

const root = fileURLToPath(new URL('../../', import.meta.url))
export const source = realpathSync(process.env.JOLT_SOURCE ?? root)
const modules = realpathSync(
  process.env.REFERENCES ?? join(root, 'benchmarks/size/references/node_modules'),
)
export const rounds = Number(process.env.RUNS ?? 3)

export async function bundle(contents, entry) {
  const result = await build({
    absWorkingDir: source,
    ...(entry ? { entryPoints: [entry] } : { stdin: { contents, resolveDir: source } }),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2022',
    tsconfigRaw: {},
    nodePaths: [modules],
    metafile: true,
    write: false,
    minify: true,
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
  })
  // esbuild searches ancestor node_modules before nodePaths. Do not attribute
  // a globally hoisted library to the version recorded from the scratch tree.
  for (const file of Object.keys(result.metafile.inputs)) {
    const path = resolve(source, file)
    if (path.includes(sep + 'node_modules' + sep) && !path.startsWith(modules + sep))
      throw new Error('Unexpected dependency outside REFERENCES: ' + file)
  }
  return result.outputFiles[0].text
}

export function identity(code) {
  return {
    sha256: createHash('sha256').update(code).digest('hex'),
    bytes: Buffer.byteLength(code),
    gzip: gzipSync(code, { level: 9 }).length,
    brotli: brotliCompressSync(code).length,
  }
}

// Every trial uses a fresh context. Fail the run on uncaught errors and close the
// context even when an assertion fails.
export async function trial(browser, viewport, measure) {
  const page = await browser.newPage({
    viewport,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error))
  let timer
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(errors[0] ?? new Error('Trial timed out')), 20000)
    })
    const record = await Promise.race([measure(page), deadline])
    if (errors.length) throw new AggregateError(errors)
    return record
  } finally {
    clearTimeout(timer)
    await page.close()
  }
}

export function rotate(values, index) {
  const shift = index % values.length
  return [...values.slice(shift), ...values.slice(0, shift)]
}

export function start(kind, settings) {
  if (!Number.isInteger(rounds) || rounds < 1)
    throw new Error('RUNS must be a positive integer.')
  const file = process.argv[2]
  if (!file) throw new Error('Specify a new output .ndjson file.')
  const peer = (name) =>
    JSON.parse(readFileSync(join(modules, name, 'package.json'), 'utf8')).version
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const commit = process.env.JOLT_SOURCE
    ? (process.env.JOLT_REVISION ?? 'custom')
    : git('rev-parse', 'HEAD') +
      (git('status', '--porcelain', '--', 'src', 'benchmarks/native-scrolling')
        ? '+local'
        : '')
  const machine = {
    os: [process.platform, release(), process.arch].join(' '),
    cpu: cpus()[0]?.model,
    cores: cpus().length,
    ramGiB: Math.round(totalmem() / 2 ** 30),
    node: process.version,
    playwright: playwright.version,
    esbuild: version,
    motion: peer('motion'),
    gsap: peer('gsap'),
    anime: kind === 'animate' ? peer('animejs') : undefined,
  }
  const stamp = () => ({ at: new Date().toISOString(), load: loadavg() })
  const append = (row) => appendFileSync(file, JSON.stringify(row) + '\n')
  writeFileSync(file, '', { flag: 'wx' })
  append({ kind, commit, machine, rounds, ...settings, ...stamp() })
  return { append, finish: () => append({ end: true, ...stamp() }) }
}
