import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { build } from 'esbuild'
import { buildLanding, loadCompiler, root } from './build.mjs'
import { cases } from './cases.mjs'

const results = join(root, 'benchmarks/web-compile/results')
const compiler = await loadCompiler(results)

const compiled = cases.map((entry) => {
  const plan = compiler.planWebMotion(entry.animation, entry.options)
  const rule = compiler.entranceCss(plan)
  return { ...entry, plan, className: rule.className, css: rule.css }
})
const css = compiled.map((entry) => entry.css).join('\n')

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

const landing = await buildLanding(compiler, join(results, 'landing'), '/landing/')
const still = await buildLanding(
  compiler,
  join(results, 'landing-still'),
  '/landing-still/',
  {
    runtimeFallback: false,
  },
)
const report = JSON.stringify({ landing, still })

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
}
const pages = {
  '/': [readFileSync(new URL('./index.html', import.meta.url)), '.html'],
  '/fixture.js': [fixture.outputFiles[0].contents, '.js'],
  '/compiled.css': [css, '.css'],
  '/cases.json': [JSON.stringify(compiled.map(({ css: _, ...entry }) => entry)), '.json'],
  '/build.json': [report, '.json'],
}

const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost')
  const delay = Number(/(?:^|; )delay=(\d+)/.exec(request.headers.cookie ?? '')?.[1] ?? 0)
  let body, type
  if (pages[url.pathname]) [body, type] = pages[url.pathname]
  else {
    const match = /^\/(landing|landing-still)\/(.*)$/.exec(url.pathname)
    const file =
      match && normalize(join(results, match[1], 'client', match[2] || 'index.html'))
    if (
      file?.startsWith(join(results, match[1], 'client')) &&
      existsSync(file) &&
      statSync(file).isFile()
    ) {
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
