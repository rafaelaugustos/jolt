import { compileModule, type ModuleOptions } from './module.js'
import { hash } from './web.js'
import { summarize, type JoltBuildReport } from './report.js'
export type { JoltBuildReport, JoltFallback } from './report.js'

export type JoltPluginOptions = Omit<ModuleOptions, 'cssImport'>

interface TransformContext {
  warn(message: string): void
}

const prefix = 'virtual:jolt/'
const resolved = '/__jolt/'
const compiled = /\.(?:vue|svelte|[cm]?[jt]sx?)$/

/**
 * Resolves static motion during a Vite build: `v-motion` in Vue components, the React,
 * Svelte, Solid and Angular bindings with literal values become CSS, and `animate()`
 * calls with static arguments play their embedded curves without the core.
 *
 * ```ts
 * import { jolt } from '@rafaelaugusto/jolt/vite'
 * export default defineConfig({ plugins: [jolt(), vue()] })
 * ```
 */
export function jolt(options: JoltPluginOptions = {}) {
  const styles = new Map<string, string>()
  const reports = options.report && new Map<string, JoltBuildReport>()
  const cssImport = (css: string) => {
    const name = `${hash(css)}.css`
    styles.set(name, css)
    return `import ${JSON.stringify(prefix + name)}`
  }
  return {
    name: 'jolt:compile',
    enforce: 'pre' as const,
    buildEnd(this: { getModuleIds(): Iterable<string> }, error?: unknown) {
      if (!reports || error) return
      // Cached modules may not transform again in watch mode. Drop removed files.
      const files = new Set(this.getModuleIds())
      for (const file of reports.keys()) if (!files.has(file)) reports.delete(file)
      options.report!(summarize(reports.values()))
    },
    resolveId(id: string) {
      if (id.startsWith(prefix)) return resolved + id.slice(prefix.length)
      if (id.startsWith(resolved) && styles.has(id.slice(resolved.length))) return id
      return null
    },
    load(id: string) {
      return id.startsWith(resolved)
        ? (styles.get(id.slice(resolved.length)) ?? null)
        : null
    },
    async transform(this: TransformContext, code: string, id: string) {
      const [file = id, query] = id.split('?', 2)
      if (query !== undefined || file.includes('/node_modules/') || !compiled.test(file))
        return null
      const result = await compileModule(code, file, {
        ...options,
        cssImport,
        report: reports && ((report) => reports.set(file, report)),
      })
      if (!result) return null
      for (const warning of result.warnings) this.warn(warning)
      return result.code === code ? null : { code: result.code, map: null }
    },
  }
}
