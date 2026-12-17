import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ModuleOptions } from './module.js'
import { summarize, type JoltBuildReport } from './report.js'
export type { JoltBuildReport, JoltFallback } from './report.js'

export interface JoltWebpackOptions extends Omit<ModuleOptions, 'cssImport'> {
  /**
   * `web` compiles declarative motion in Vue, React, Svelte, Solid and Angular components
   * to CSS and rewrites static `animate()` calls. `nativescript`
   * samples the curves of static presets and calls during the build and registers them
   * at startup. Default `web`.
   */
  platform?: 'web' | 'nativescript'
  /**
   * Folders or files scanned for static motion on NativeScript, relative to the webpack
   * context. Default `src` and `app`.
   */
  include?: string[]
}

interface EntryDescription {
  import?: string[]
}
interface Hook<T> {
  tap(name: string, handler: (value: T) => void): void
}
interface Compilation {
  hooks: {
    finishModules: Hook<Iterable<{ buildInfo?: object }>>
  }
}
interface Compiler {
  hooks?: { thisCompilation?: Hook<Compilation> }
  context: string
  options: {
    entry: unknown
    module: { rules: unknown[] }
  }
}

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url))

/**
 * Resolves static motion during a webpack build. On the Web, `v-motion` and the React,
 * Svelte, Solid and Angular bindings with literal values become CSS, which the app's own
 * CSS rules load, and static `animate()` calls skip the core. With `platform: 'nativescript'`, presets and
 * calls with static arguments are sampled now and registered when the app starts.
 *
 * ```js
 * const { JoltWebpackPlugin } = require('@rafaelaugusto/jolt/webpack')
 * config.plugin('jolt').use(JoltWebpackPlugin, [{ platform: 'nativescript' }])
 * ```
 */
export class JoltWebpackPlugin {
  constructor(readonly options: JoltWebpackOptions = {}) {}

  apply(compiler: Compiler) {
    const loader = here('./webpack-loader.js')
    const { platform = 'web', report, ...options } = this.options
    // Store plain data in module buildInfo. Cached modules skip their loaders,
    // and callback functions cannot be serialized into a loader request.
    const hook = report && compiler.hooks?.thisCompilation
    const diagnostics = hook ? { collect: true } : {}
    if (hook && report)
      hook.tap('Jolt', (compilation) => {
        compilation.hooks.finishModules.tap('Jolt', (modules) => {
          const reports = new Map<string, JoltBuildReport>()
          for (const { buildInfo } of modules) {
            const data = (
              buildInfo as
                { jolt?: { file: string; report: JoltBuildReport } } | undefined
            )?.jolt
            if (data) reports.set(data.file, data.report)
          }
          report(summarize(reports.values()))
        })
      })
    if (platform === 'nativescript') {
      const folders = (options.include ?? ['src', 'app'])
        .map((folder) => resolve(compiler.context, folder))
        .filter((folder) => existsSync(folder))
      const request = `!!${loader}?${JSON.stringify({ tables: folders, ...diagnostics })}!${here('./curve-table-entry.js')}`
      const entry = compiler.options.entry
      if (typeof entry === 'function')
        throw new TypeError('The Jolt plugin needs a static webpack entry.')
      for (const description of Object.values(entry as Record<string, EntryDescription>))
        description.import = [request, ...(description.import ?? [])]
      if (options.callSites !== false)
        compiler.options.module.rules.push({
          test: /\.(?:[cm]?[jt]sx?)$/,
          exclude: /node_modules/,
          enforce: 'pre',
          use: [{ loader, options: { kind: 'graphs', ...diagnostics } }],
        })
      return
    }
    if (options.templates !== false)
      compiler.options.module.rules.push({
        test: /\.(?:vue|svelte)$/,
        exclude: /node_modules/,
        enforce: 'pre',
        use: [{ loader, options: { ...options, kind: 'component', ...diagnostics } }],
      })
    compiler.options.module.rules.push({
      test: /\.(?:[cm]?[jt]sx?)$/,
      exclude: /node_modules/,
      enforce: 'pre',
      use: [{ loader, options: { ...options, kind: 'script', ...diagnostics } }],
    })
  }
}
