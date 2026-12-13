import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { CallSiteOptions } from './calls.js'
import type { VueMotionOptions } from './vue.js'

export interface JoltWebpackOptions extends VueMotionOptions, CallSiteOptions {
  /**
   * `web` compiles `v-motion` to CSS and rewrites static `animate()` calls. `nativescript`
   * samples the curves of static presets and calls during the build and registers them
   * at startup. Default `web`.
   */
  platform?: 'web' | 'nativescript'
  /**
   * Folders or files scanned for static motion on NativeScript, relative to the webpack
   * context. Default `src` and `app`.
   */
  include?: string[]
  /** Compile `v-motion` in single-file components to CSS (Web). Default true. */
  templates?: boolean
  /** Rewrite `animate()` calls with static arguments (Web). Default true. */
  callSites?: boolean
}

interface EntryDescription {
  import?: string[]
}
interface Compiler {
  context: string
  options: {
    entry: unknown
    module: { rules: unknown[] }
  }
}

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url))

/**
 * Resolves static motion during a webpack build. On the Web, `v-motion` becomes CSS and
 * static `animate()` calls skip the core. With `platform: 'nativescript'`, presets and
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
    const { platform = 'web', ...options } = this.options
    if (platform === 'nativescript') {
      const folders = (options.include ?? ['src', 'app'])
        .map((folder) => resolve(compiler.context, folder))
        .filter((folder) => existsSync(folder))
      const request = `!!${loader}?${JSON.stringify({ tables: folders })}!${here('./curve-table-entry.js')}`
      const entry = compiler.options.entry
      if (typeof entry === 'function')
        throw new TypeError('The Jolt plugin needs a static webpack entry.')
      for (const description of Object.values(entry as Record<string, EntryDescription>))
        description.import = [request, ...(description.import ?? [])]
      return
    }
    if (options.templates !== false)
      compiler.options.module.rules.push({
        test: /\.vue$/,
        enforce: 'pre',
        use: [{ loader, options: { ...options, kind: 'vue' } }],
      })
    if (options.callSites !== false)
      compiler.options.module.rules.push({
        test: /\.(?:[cm]?[jt]sx?)$/,
        exclude: /node_modules/,
        enforce: 'pre',
        use: [{ loader, options: { ...options, kind: 'script' } }],
      })
  }
}
