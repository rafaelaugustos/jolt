import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../', import.meta.url))
const fixture = join(root, 'test/fixtures/compile')
const require = createRequire(join(root, 'node_modules/vue-loader/package.json'))
const webpack = require('webpack')
const { VueLoaderPlugin } = require('vue-loader')
let out, plugin

beforeAll(async () => {
  mkdirSync(join(root, 'node_modules/.cache'), { recursive: true })
  out = mkdtempSync(join(root, 'node_modules/.cache/jolt-webpack-'))
  await build({
    absWorkingDir: root,
    entryPoints: {
      webpack: 'src/compiler/webpack.ts',
      'webpack-loader': 'src/compiler/webpack-loader.ts',
      'curve-table-entry': 'src/compiler/curve-table-entry.ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outdir: join(out, 'compiler'),
    outExtension: { '.js': '.js' },
    external: ['vue', 'vue/*', '@vue/*'],
    logLevel: 'silent',
  })
  plugin = (await import(pathToFileURL(join(out, 'compiler/webpack.js')).href))
    .JoltWebpackPlugin
}, 60000)
afterAll(() => rmSync(out, { recursive: true, force: true }))

function compile(options, target = 'web', entry = './main.js') {
  return new Promise((resolve, reject) => {
    const compiler = webpack({
      context: fixture,
      mode: 'none',
      target,
      entry: { main: entry },
      output: {
        path: join(out, 'bundle'),
        filename: 'main.cjs',
        library: { type: 'commonjs2' },
      },
      externals: {
        '@rafaelaugusto/jolt/interaction': 'commonjs @rafaelaugusto/jolt/interaction',
        '@rafaelaugusto/jolt/web/interaction':
          'commonjs @rafaelaugusto/jolt/web/interaction',
        '@rafaelaugusto/jolt/web': 'commonjs @rafaelaugusto/jolt/web',
        '@rafaelaugusto/jolt/web/compiled': 'commonjs @rafaelaugusto/jolt/web/compiled',
        vue: 'commonjs vue',
        react: 'commonjs react',
        'react/jsx-runtime': 'commonjs react/jsx-runtime',
        '@rafaelaugusto/jolt/web/react': 'commonjs @rafaelaugusto/jolt/web/react',
      },
      // The fixture lives in this package, which marks its modules free of side effects.
      optimization: { sideEffects: false },
      resolve: {
        alias: {
          '@rafaelaugusto/jolt/compiled': join(fixture, 'registry.js'),
          '@rafaelaugusto/jolt$': join(fixture, 'registry.js'),
        },
      },
      module: {
        rules: [
          { test: /\.vue$/, loader: require.resolve('vue-loader') },
          { test: /\.jsx$/, use: [join(fixture, 'jsx-loader.cjs')] },
          { test: /\.css$/, use: [join(fixture, 'css-loader.cjs')] },
        ],
      },
      plugins: [new VueLoaderPlugin(), new plugin(options)],
    })
    compiler.run((error, stats) => {
      if (error || stats?.hasErrors()) {
        reject(error ?? new Error(stats.toString('errors-only')))
        return
      }
      const code = readFileSync(join(out, 'bundle/main.cjs'), 'utf8')
      const warnings = stats.compilation.warnings.map((warning) => warning.message)
      compiler.close(() => resolve({ code, warnings }))
    })
  })
}

describe('webpack plugin', () => {
  it('accepts a minimal RC.30 compiler host without compilation hooks', () => {
    const reports = []
    for (const hooks of [undefined, {}]) {
      const compiler = { context: fixture, options: { entry: {}, module: { rules: [] } } }
      if (hooks) compiler.hooks = hooks
      new plugin({ report: (data) => reports.push(data) }).apply(compiler)
      expect(compiler.options.module.rules).toHaveLength(2)
      for (const rule of compiler.options.module.rules)
        expect(rule.use[0].options).not.toHaveProperty('collect')
    }
    expect(reports).toEqual([])
  })

  it('emits no deferred scroll fallback for a static sequence or an immediate cue', async () => {
    // Transpile each module separately so webpack performs all tree shaking.
    const loader = join(out, 'ts-loader.cjs')
    writeFileSync(
      loader,
      `module.exports = source => require('esbuild').transformSync(source, { loader: 'ts', format: 'esm' }).code`,
    )
    const reports = []
    const compiler = webpack({
      context: root,
      mode: 'production',
      devtool: false,
      entry: {
        sequence: './benchmarks/web-compile/repeated.js',
        cue: './benchmarks/size/fixtures/web-haptic.js',
      },
      output: { path: join(out, 'production') },
      resolve: {
        alias: { '@rafaelaugusto/jolt/web/compiled$': join(root, 'src/web/compiled.ts') },
        extensionAlias: { '.js': ['.js', '.ts'] },
      },
      module: { rules: [{ test: /\.ts$/, loader }] },
      plugins: [new plugin({ report: (data) => reports.push(data) })],
    })
    try {
      const stats = await new Promise((resolve, reject) =>
        compiler.run((error, stats) => {
          if (error || stats.hasErrors())
            reject(error ?? new Error(stats.toString('errors-only')))
          else resolve(stats)
        }),
      )
      expect([...stats.compilation.chunks].map((chunk) => chunk.name).sort()).toEqual([
        'cue',
        'sequence',
      ])
      expect(reports).toMatchObject([
        { waapi: 7, haptics: 1, sequences: 1, reusedPlans: 5, dynamic: [] },
      ])
    } finally {
      await new Promise((resolve) => compiler.close(resolve))
    }
  }, 60000)

  it.each(['web', 'nativescript'])(
    'packs fixed graphs only when call site transforms are enabled on %s',
    async (platform) => {
      const entry = join(
        root,
        'benchmarks/size/fixtures',
        (platform === 'web' ? 'web' : 'native') + '-interaction-graph.js',
      )
      for (const callSites of [true, false]) {
        const reports = []
        const { code, warnings } = await compile(
          { platform, callSites, report: (data) => reports.push(data) },
          'node',
          entry,
        )
        expect(warnings).toEqual([])
        expect(code.includes('packedInteraction')).toBe(callSites)
        expect(reports).toMatchObject([{ graphs: callSites ? 1 : 0, dynamic: [] }])
      }
    },
    60000,
  )
  it('registers the curves of static calls first on NativeScript', async () => {
    const reports = []
    const { code } = await compile(
      { platform: 'nativescript', include: ['.'], report: (data) => reports.push(data) },
      'node',
    )
    const context = {
      Buffer,
      require,
      module: { exports: {} },
      exports: {},
    }
    context.globalThis = context
    runInNewContext(code, context)
    const { registered } = context
    expect(reports).toMatchObject([{ nativeTables: registered.length, dynamic: [] }])
    expect(registered.map(([key]) => key.split('|')[0]).sort()).toEqual(
      ['opacity', 'opacity', 'scaleX', 'scaleY', 'y', 'y'].sort(),
    )
    expect(code.indexOf('registerCurveTables([')).toBeLessThan(code.indexOf('App.vue'))
  }, 60000)

  it('turns v-motion into CSS in Vue components on the Web', async () => {
    const reports = []
    const { code, warnings } = await compile({
      callSites: false,
      report: (data) => reports.push(data),
    })
    expect(reports).toMatchObject([{ css: 2, dynamic: [] }])
    expect(warnings).toEqual([])
    expect(code).toMatch(/class: "hero j[0-9a-z]+"/)
    expect(code).toContain('@keyframes')
    expect(code).toMatch(/\.ji[0-9a-z]+\.ji[0-9a-z]+:active/)
    expect(code).not.toContain('v-motion')
  }, 60000)

  it('reports the same mixed runtime choices on cached transforms without changing the bundle', async () => {
    const entry = join(root, 'benchmarks/size/fixtures/web-compiled-mixed.js')
    const plain = await compile({}, 'node', entry)
    const reports = []
    for (let i = 0; i < 2; i++) {
      const compiled = await compile(
        { report: (data) => reports.push(data) },
        'node',
        entry,
      )
      expect(compiled).toEqual(plain)
    }
    expect(reports).toHaveLength(2)
    expect(reports[0]).toEqual(reports[1])
    expect(reports[0]).toMatchObject({
      waapi: 1,
      dynamic: [
        {
          file: entry,
          line: 9,
          operation: 'motion.animate()',
          reason: 'The animation is only known at runtime.',
        },
      ],
    })
  }, 60000)

  it('compiles React hooks and loads their CSS through the app CSS rules', async () => {
    const { code, warnings } = await compile(
      { callSites: false },
      'web',
      './frameworks.js',
    )
    expect(warnings).toEqual([])
    expect(code).toMatch(/className: "j[0-9a-z]+"/)
    expect(code).toMatch(/className: "ji[0-9a-z]+"/)
    expect(code).toContain('@keyframes')
    expect(code).toMatch(/\.ji[0-9a-z]+\.ji[0-9a-z]+:active/)
    expect(code).not.toContain('useAnimate')
    expect(code).not.toContain('usePress')
    expect(code).not.toContain('@rafaelaugusto/jolt/web/react')
  }, 60000)
})
