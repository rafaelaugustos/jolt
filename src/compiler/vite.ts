import { compileCallSites, type CallSiteOptions } from './calls.js'
import { compileVueMotion, type VueMotionOptions } from './vue.js'

export interface JoltPluginOptions extends VueMotionOptions, CallSiteOptions {
  /** Compile `v-motion` in single-file components to CSS. Default true. */
  templates?: boolean
  /** Rewrite `animate()` calls with static arguments. Default true. */
  callSites?: boolean
}

interface TransformContext {
  warn(message: string): void
}

const script = /\.(?:[cm]?[jt]sx?)$/

/**
 * Resolves static motion during a Vite build: `v-motion` in Vue components becomes CSS,
 * and `animate()` calls with static arguments play their embedded curves without the core.
 *
 * ```ts
 * import { jolt } from '@rafaelaugusto/jolt/vite'
 * export default defineConfig({ plugins: [jolt(), vue()] })
 * ```
 */
export function jolt(options: JoltPluginOptions = {}) {
  return {
    name: 'jolt:compile',
    enforce: 'pre' as const,
    async transform(this: TransformContext, code: string, id: string) {
      const [file = id, query] = id.split('?', 2)
      if (query !== undefined || file.includes('/node_modules/')) return null
      if (file.endsWith('.vue') && options.templates !== false) {
        const result = await compileVueMotion(code, file, options)
        if (!result) return null
        for (const warning of result.warnings) this.warn(warning)
        return result.code === code ? null : { code: result.code, map: null }
      }
      if (script.test(file) && options.callSites !== false) {
        const result = compileCallSites(code, file, options)
        if (!result) return null
        for (const warning of result.warnings) this.warn(warning)
        return { code: result.code, map: null }
      }
      return null
    },
  }
}
