import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { build } from 'esbuild'
import { buildLanding, loadCompiler, root } from './build.mjs'
import { cases, declarations, scrolls, sequences } from './cases.mjs'
import { buildFrameworks } from './frameworks/build.mjs'

const results = join(root, 'benchmarks/web-compile/results')
const compiler = await loadCompiler(results)

const compiled = cases.map((entry) => {
  const plan = compiler.planWebMotion(entry.animation, entry.options)
  const rule = compiler.entranceCss(plan)
  return { ...entry, plan, className: rule.className, css: rule.css }
})
const elements = declarations.map((entry) => {
  const plan = compiler.planElement(
    [{ kind: entry.kind, value: { value: entry.value }, options: 'adapter', source: 0 }],
    { runtimeFallback: false },
  )
  if (plan.failures.length) throw new Error(`${entry.name}: ${plan.failures[0].reason}`)
  const motion =
    entry.kind === 'inview'
      ? compiler.planWebMotion(
          ...(Array.isArray(entry.value) ? entry.value : [entry.value]),
        )
      : undefined
  const total =
    motion &&
    Math.max(...motion.effects.map((effect) => effect.delay + effect.duration), 1)
  return {
    ...entry,
    total,
    className: plan.classes.join(' '),
    css: plan.rules.map((r) => r[1]),
  }
})
const css = [
  ...compiled.map((entry) => entry.css),
  ...elements.flatMap((entry) => entry.css),
].join('\n')

const fixture = await build({
  absWorkingDir: root,
  entryPoints: ['benchmarks/web-compile/fixture.ts'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  write: false,
  logLevel: 'silent',
})

const sequenceFolder = join(results, 'sequences')
mkdirSync(sequenceFolder, { recursive: true })
const literal = (value) => JSON.stringify(value)
const sequenceModules = sequences.map((entry, index) => {
  const presets = Object.entries(entry.presets ?? {}).map(([name, preset]) =>
    Array.isArray(preset)
      ? `motion.definePreset(${literal(name)}, createPreset(${preset.slice(1).map(literal).join(', ')}))`
      : `motion.definePreset(${literal(name)}, ${literal(preset)})`,
  )
  const steps = entry.steps.map(
    ([target, ...rest]) => `[t[${target}], ${rest.map(literal).join(', ')}]`,
  )
  const source = [
    `import { createPreset, createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'`,
    `const motion = createWebRuntime(document)`,
    ...presets,
    `export const run = (t) => sequence(motion, [${steps.join(', ')}])`,
  ].join('\n')
  const result = compiler.compileCallSites(source, `${entry.name}.js`)
  if (!result?.compiled || result.warnings.length)
    throw new Error(`${entry.name}: ${result?.warnings.join('\n') ?? 'nothing compiled'}`)
  writeFileSync(
    join(sequenceFolder, `${index}-runtime.js`),
    `${source}\nexport { motion }\n`,
  )
  writeFileSync(join(sequenceFolder, `${index}-compiled.js`), result.code)
  return { name: entry.name, compiled: result.code }
})
writeFileSync(
  join(sequenceFolder, 'index.js'),
  [
    ...sequences.flatMap((_, index) => [
      `import { run as runtime${index}, motion as motion${index} } from './${index}-runtime.js'`,
      `import { run as compiled${index} } from './${index}-compiled.js'`,
    ]),
    `window.sequences = [${sequences.map((_, index) => `{ runtime: runtime${index}, compiled: compiled${index}, motion: motion${index} }`).join(', ')}]`,
  ].join('\n'),
)
const sequenceBundle = await build({
  absWorkingDir: root,
  entryPoints: [join(sequenceFolder, 'index.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  write: false,
  logLevel: 'silent',
  plugins: [
    {
      name: 'jolt',
      setup(build) {
        build.onResolve(
          { filter: /^@rafaelaugusto\/jolt\/web(\/compiled)?$/ },
          (args) => ({
            path: join(
              root,
              args.path.endsWith('/compiled')
                ? 'src/web/compiled.ts'
                : 'src/web/public.ts',
            ),
          }),
        )
      },
    },
  ],
})

const scrollFolder = join(results, 'scrolls')
mkdirSync(scrollFolder, { recursive: true })
const scrollModules = scrolls.map((entry, index) => {
  const { range, start, end, ...rest } = entry.options
  const options =
    range === 'anchor'
      ? `{ ${Object.entries(rest)
          .map(([key, value]) => `${key}: ${literal(value)}, `)
          .join(
            '',
          )}range: { element: anchor${start ? `, start: ${literal(start)}` : ''}${end ? `, end: ${literal(end)}` : ''} } }`
      : literal(entry.options)
  const source = [
    `import { createWebRuntime } from '@rafaelaugusto/jolt/web'`,
    `import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'`,
    `const motion = createWebRuntime(document)`,
    `export const link = (source, target, anchor) => scrollLinked(motion, source, target, ${literal(entry.frames)}, ${options})`,
  ].join('\n')
  const result = compiler.compileCallSites(source, `${entry.name}.js`)
  if (!result?.compiled || result.warnings.length)
    throw new Error(`${entry.name}: ${result?.warnings.join('\n') ?? 'nothing compiled'}`)
  writeFileSync(join(scrollFolder, `${index}-runtime.js`), source)
  writeFileSync(join(scrollFolder, `${index}-compiled.js`), result.code)
  return { name: entry.name, compiled: result.code }
})
writeFileSync(
  join(scrollFolder, 'index.js'),
  [
    ...scrolls.flatMap((_, index) => [
      `import { link as runtime${index} } from './${index}-runtime.js'`,
      `import { link as compiled${index} } from './${index}-compiled.js'`,
    ]),
    `window.scrollLinks = [${scrolls.map((_, index) => `{ runtime: runtime${index}, compiled: compiled${index} }`).join(', ')}]`,
  ].join('\n'),
)
const scrollBundle = await build({
  absWorkingDir: root,
  entryPoints: [join(scrollFolder, 'index.js')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  write: false,
  logLevel: 'silent',
  plugins: [
    {
      name: 'jolt',
      setup(build) {
        build.onResolve(
          { filter: /^@rafaelaugusto\/jolt\/web(\/compiled|\/scroll)?$/ },
          (args) => ({
            path: join(
              root,
              args.path.endsWith('/compiled')
                ? 'src/web/compiled.ts'
                : args.path.endsWith('/scroll')
                  ? 'src/web/entries/scroll.ts'
                  : 'src/web/public.ts',
            ),
          }),
        )
      },
    },
  ],
})

const landing = await buildLanding(compiler, join(results, 'landing'), '/landing/')
const still = await buildLanding(
  compiler,
  join(results, 'landing-still'),
  '/landing-still/',
  {
    runtimeFallback: false,
  },
)
const frameworks = await buildFrameworks(compiler, join(results, 'frameworks'))
const report = JSON.stringify({ landing, still, frameworks })

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
}
const pages = {
  '/': [readFileSync(new URL('./index.html', import.meta.url)), '.html'],
  '/sequence/': [readFileSync(new URL('./sequence.html', import.meta.url)), '.html'],
  '/fixture.js': [fixture.outputFiles[0].contents, '.js'],
  '/sequences.js': [sequenceBundle.outputFiles[0].contents, '.js'],
  '/scroll/': [readFileSync(new URL('./scroll.html', import.meta.url)), '.html'],
  '/scrolls.js': [scrollBundle.outputFiles[0].contents, '.js'],
  '/scrolls.json': [
    JSON.stringify(
      scrolls.map((entry, index) => ({ ...entry, ...scrollModules[index] })),
    ),
    '.json',
  ],
  '/sequences.json': [
    JSON.stringify(
      sequences.map((entry, index) => ({ ...entry, ...sequenceModules[index] })),
    ),
    '.json',
  ],
  '/compiled.css': [css, '.css'],
  '/cases.json': [JSON.stringify(compiled.map(({ css: _, ...entry }) => entry)), '.json'],
  '/declarations.json': [
    JSON.stringify(elements.map(({ css: _, ...entry }) => entry)),
    '.json',
  ],
  '/build.json': [report, '.json'],
}

const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost')
  const delay = Number(/(?:^|; )delay=(\d+)/.exec(request.headers.cookie ?? '')?.[1] ?? 0)
  let body, type
  if (pages[url.pathname]) [body, type] = pages[url.pathname]
  else {
    const match = /^\/(landing|landing-still|[a-z]+-(?:compiled|runtime))\/(.*)$/.exec(
      url.pathname,
    )
    const folder =
      match &&
      join(
        results,
        /-(compiled|runtime)$/.test(match[1]) ? 'frameworks' : '',
        match[1],
        'client',
      )
    const file = folder && normalize(join(folder, match[2] || 'index.html'))
    if (file?.startsWith(folder) && existsSync(file) && statSync(file).isFile()) {
      body = readFileSync(file)
      type = extname(file)
    }
  }
  if (body === undefined) {
    response.writeHead(404).end()
    return
  }
  response.setHeader('Content-Type', types[type] ?? 'application/octet-stream')
  response.setHeader('Cache-Control', 'no-store')
  const send = () => response.end(body)
  if (type === '.js' && delay) setTimeout(send, delay)
  else send()
})
server.listen(4319, '127.0.0.1', () =>
  console.log('Compiled motion fixture: http://127.0.0.1:4319'),
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => server.close(() => process.exit(0)))
