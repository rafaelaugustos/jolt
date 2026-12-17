import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../../', import.meta.url))
const result = await build({
  absWorkingDir: root,
  entryPoints: ['benchmarks/web-core/fixture.ts', 'benchmarks/web-core/cues.ts'],
  outdir: 'out',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  metafile: true,
  write: false,
})
for (const name of Object.keys(result.metafile.inputs))
  assert(
    /^(src\/core|src\/web|benchmarks\/web-core)\//.test(name),
    `Unexpected fixture module: ${name}`,
  )
const pages = new Map([
  ['/', readFileSync(new URL('./index.html', import.meta.url))],
  ['/cues', readFileSync(new URL('./cues.html', import.meta.url))],
])
const scripts = new Map(
  result.outputFiles.map((file) => ['/' + basename(file.path), file.contents]),
)
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname
  const content = pages.get(pathname) ?? scripts.get(pathname)
  if (!content) {
    response.writeHead(404).end()
    return
  }
  response.setHeader(
    'Content-Type',
    pages.has(pathname) ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
  )
  response.end(content)
})
server.listen(4292, '127.0.0.1', () =>
  console.log('Web core fixture: http://127.0.0.1:4292'),
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => server.close(() => process.exit(0)))
