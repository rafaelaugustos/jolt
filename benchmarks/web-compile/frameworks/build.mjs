import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build as esbuild } from 'esbuild'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import solid from 'vite-plugin-solid'
import { svelte } from '@sveltejs/vite-plugin-svelte'

const here = fileURLToPath(new URL('./', import.meta.url))
const root = fileURLToPath(new URL('../../../', import.meta.url))

export const frameworks = ['react', 'solid', 'svelte', 'angular']

const entries = {
  react: 'server.jsx',
  solid: 'server.jsx',
  svelte: 'server.js',
  angular: 'server.js',
}

const plugins = {
  react: () => [react()],
  solid: () => [solid({ ssr: true })],
  svelte: () => [svelte()],
  angular: () => [],
}

/** The Angular adapter with its decorators applied, as a JIT app loads it. */
async function angularAdapter(out) {
  const file = join(out, 'angular-adapter.js')
  await esbuild({
    absWorkingDir: root,
    entryPoints: ['src/web/angular/index.ts'],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    external: ['@angular/*', 'rxjs', 'rxjs/*'],
    tsconfigRaw: { compilerOptions: { experimentalDecorators: true } },
    outfile: file,
    logLevel: 'silent',
  })
  return file
}

function aliases(adapter) {
  return [
    {
      find: '@rafaelaugusto/jolt/web/compiled',
      replacement: join(root, 'src/web/compiled.ts'),
    },
    {
      find: /^@rafaelaugusto\/jolt\/web\/(react|solid|svelte)$/,
      replacement: join(root, 'src/web/$1/index.ts'),
    },
    { find: '@rafaelaugusto/jolt/web/angular', replacement: adapter },
    { find: /^@rafaelaugusto\/jolt\/web$/, replacement: join(root, 'src/web/public.ts') },
  ]
}

const shared = [
  'react',
  'react-dom',
  'solid-js',
  'svelte',
  '@angular/core',
  '@angular/common',
]

/**
 * Builds one framework's landing page for the browser and the server, with the Jolt
 * plugin (`compiled`) or without it (`runtime`), then renders its HTML on the server as a
 * static host would serve it. Returns the client bundle's modules.
 */
export async function buildFramework(compiler, name, variant, out, pluginOptions = {}) {
  const dir = join(out, `${name}-${variant}`)
  const server = join(here, '.server', `${name}-${variant}`)
  rmSync(dir, { recursive: true, force: true })
  rmSync(server, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const warnings = []
  const jolt = compiler.jolt(pluginOptions)
  const wrapped = {
    ...jolt,
    transform(code, id) {
      return jolt.transform.call({ warn: (w) => warnings.push(w) }, code, id)
    },
  }
  const config = (ssr) => ({
    root: join(here, name),
    base: `/${name}-${variant}/`,
    configFile: false,
    logLevel: 'silent',
    define: { __VARIANT__: JSON.stringify(variant) },
    resolve: { alias: aliases(join(out, 'angular-adapter.js')), dedupe: shared },
    plugins: [...(variant === 'compiled' ? [wrapped] : []), ...plugins[name]()],
    build: ssr
      ? {
          outDir: server,
          ssr: join(here, name, entries[name]),
          emptyOutDir: true,
          minify: false,
        }
      : { outDir: join(dir, 'client'), emptyOutDir: true, minify: true },
  })
  const client = await build(config(false))
  await build(config(true))
  const { render } = await import(
    pathToFileURL(join(server, entries[name].replace(/\.jsx$/, '.js'))).href
  )
  const page = join(dir, 'client/index.html')
  const template = readFileSync(page, 'utf8')
  let html
  if (name === 'angular') {
    const document = template.replace('<!--body-->', '<app-root></app-root>')
    html = (await render(document)).document
  } else {
    const rendered = await render()
    html = template
      .replace('<!--head-->', rendered.head ?? '')
      .replace('<!--body-->', `<div id="app">${rendered.html}</div>`)
  }
  writeFileSync(page, html)
  const outputs = (Array.isArray(client) ? client : [client]).flatMap(
    (result) => result.output,
  )
  return {
    warnings,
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

/** Every framework landing, compiled and on the runtime. */
export async function buildFrameworks(compiler, out) {
  mkdirSync(out, { recursive: true })
  await angularAdapter(out)
  const builds = {}
  for (const name of frameworks)
    for (const variant of ['compiled', 'runtime'])
      builds[`${name}-${variant}`] = await buildFramework(compiler, name, variant, out)
  return builds
}
