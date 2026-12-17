import { createRequire } from 'node:module'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build as esbuild } from 'esbuild'

export const root = fileURLToPath(new URL('../../', import.meta.url))
const here = fileURLToPath(new URL('./', import.meta.url))
// The documentation toolchain pins a Vite and Vue plugin pair; the fixture uses it as an app would.
const docs = createRequire(join(root, 'node_modules/vitepress/package.json'))
const { build } = await import(pathToFileURL(docs.resolve('vite')).href)
const { default: vue } = await import(
  pathToFileURL(docs.resolve('@vitejs/plugin-vue')).href
)

/** The compiler from source, as the published plugin entries run it. */
export async function loadCompiler(out) {
  const file = join(out, 'compiler.mjs')
  await esbuild({
    absWorkingDir: root,
    entryPoints: ['src/compiler/index.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external: ['vue', 'vue/*', '@vue/*', 'svelte', 'svelte/*'],
    outfile: file,
    logLevel: 'silent',
  })
  return import(pathToFileURL(file).href + `?${Date.now()}`)
}

const alias = [
  {
    find: '@rafaelaugusto/jolt/web/compiled',
    replacement: join(root, 'src/web/compiled.ts'),
  },
  { find: /^@rafaelaugusto\/jolt\/web$/, replacement: join(root, 'src/web/public.ts') },
]

/**
 * Builds the landing page for the browser and the server, then renders its HTML on the
 * server as a static host would serve it. Returns the client bundle's modules.
 */
export async function buildLanding(compiler, out, base, pluginOptions = {}) {
  rmSync(out, { recursive: true, force: true })
  const warnings = []
  const reports = []
  const plugin = compiler.jolt({
    ...pluginOptions,
    report(data) {
      reports.push(data)
      pluginOptions.report?.(data)
    },
  })
  const shared = {
    root: join(here, 'landing'),
    base,
    logLevel: 'silent',
    resolve: { alias },
    plugins: [
      {
        ...plugin,
        transform(code, id) {
          return plugin.transform.call({ warn: (w) => warnings.push(w) }, code, id)
        },
      },
      vue(),
    ],
  }
  const client = await build({
    ...shared,
    build: { outDir: join(out, 'client'), emptyOutDir: true, minify: true },
  })
  await build({
    ...shared,
    build: {
      outDir: join(out, 'server'),
      ssr: join(here, 'landing/server.ts'),
      emptyOutDir: true,
      minify: false,
    },
  })
  const { render } = await import(pathToFileURL(join(out, 'server/server.js')).href)
  const page = join(out, 'client/index.html')
  writeFileSync(page, readFileSync(page, 'utf8').replace('<!--app-->', await render()))
  const outputs = (Array.isArray(client) ? client : [client]).flatMap(
    (result) => result.output,
  )
  return {
    warnings,
    reports,
    chunks: outputs
      .filter((output) => output.type === 'chunk')
      .map((chunk) => ({
        fileName: chunk.fileName,
        isEntry: chunk.isEntry,
        isDynamicEntry: chunk.isDynamicEntry,
        bytes: Buffer.byteLength(chunk.code),
        modules: Object.keys(chunk.modules),
      })),
    css: outputs
      .filter((output) => output.type === 'asset' && output.fileName.endsWith('.css'))
      .map((asset) => ({
        fileName: asset.fileName,
        bytes: Buffer.byteLength(asset.source),
      })),
  }
}
