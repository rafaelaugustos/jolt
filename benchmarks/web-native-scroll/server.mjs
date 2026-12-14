import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../../', import.meta.url))
const result = await build({
  absWorkingDir: root,
  entryPoints: ['benchmarks/web-native-scroll/fixture.ts'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  metafile: true,
  write: false,
  define: {
    JOLT_SHEET_ENTRIES: JSON.stringify(
      process.env.JOLT_SHEET_ENTRIES === 'split' ? 'split' : 'full',
    ),
  },
})
for (const name of Object.keys(result.metafile.inputs))
  assert(
    /^(src\/core|src\/web|benchmarks\/web-native-scroll)\//.test(name),
    `Unexpected fixture module: ${name}`,
  )
const page = readFileSync(new URL('./index.html', import.meta.url))
/** Device runs post page state here; the driver reads and clears it. */
const reports = []
const server = createServer((request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname
  if (pathname === '/report') {
    if (request.method === 'POST') {
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => {
        reports.push(JSON.parse(body))
        response.writeHead(204).end()
      })
    } else {
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify(reports.splice(0)))
    }
    return
  }
  if (pathname !== '/' && pathname !== '/fixture.js') {
    response.writeHead(404).end()
    return
  }
  response.setHeader(
    'Content-Type',
    pathname === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
  )
  response.end(pathname === '/' ? page : result.outputFiles[0].contents)
})
const port = Number(process.env.JOLT_NATIVE_SCROLL_PORT ?? 4331)
server.listen(port, '127.0.0.1', () =>
  console.log(`Native scrolling fixture: http://127.0.0.1:${port}`),
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => server.close(() => process.exit(0)))
