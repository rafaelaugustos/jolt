import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const root = fileURLToPath(new URL('../../', import.meta.url))
const references = fileURLToPath(
  new URL('../size/references/node_modules', import.meta.url),
)
if (!existsSync(references))
  throw new Error('Run npm ci --prefix benchmarks/size/references first.')
const result = await build({
  absWorkingDir: root,
  entryPoints: ['benchmarks/native-scrolling/page.ts'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  nodePaths: [references],
  write: false,
})
const page = readFileSync(new URL('./index.html', import.meta.url))
const port = Number(process.env.JOLT_NATIVE_SCROLLING_PORT ?? 4332)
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
  if (pathname !== '/' && pathname !== '/page.js') {
    response.writeHead(404).end()
    return
  }
  response.setHeader(
    'Content-Type',
    pathname === '/' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8',
  )
  response.end(pathname === '/' ? page : result.outputFiles[0].contents)
})
server.listen(port, '127.0.0.1', () =>
  console.log(`Native scrolling benchmark: http://127.0.0.1:${port}`),
)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => server.close(() => process.exit(0)))
