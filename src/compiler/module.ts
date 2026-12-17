import { compileAngularMotion } from './angular.js'
import { compileRuntimeCalls, type CallSiteOptions } from './calls.js'
import { compileGraphCalls } from './graphs.js'
import { emptyReport, type ReportOptions } from './report.js'
import {
  compileReactMotion,
  compileSolidMotion,
  type FrameworkMotionOptions,
  type FrameworkMotionResult,
} from './frameworks.js'
import { compileSvelteMotion } from './svelte.js'
import { compileVueMotion } from './vue.js'

export interface ModuleOptions
  extends Omit<FrameworkMotionOptions, 'onFallback'>, CallSiteOptions, ReportOptions {
  /** Compile declarative motion in components to CSS. Default true. */
  templates?: boolean
  /** Rewrite static calls, including fixed interaction graphs. Default true. */
  callSites?: boolean
}

export interface ModuleResult {
  code: string
  css: string
  compiled: number
  warnings: string[]
}

const script = /\.(?:[cm]?[jt]sx?)$/

/**
 * Everything the build plugins compile in one module: `v-motion` in Vue components, the
 * React, Svelte, Solid and Angular bindings, static `animate()` calls and interaction graphs
 * defined in the module.
 */
export async function compileModule(
  code: string,
  file: string,
  options: ModuleOptions = {},
): Promise<ModuleResult | undefined> {
  const results: FrameworkMotionResult[] = []
  const report = options.report && emptyReport()
  let current = code
  let mapped = 0
  const run = (result: FrameworkMotionResult | undefined) => {
    if (report && mapped < report.dynamic.length) {
      // An earlier pass may have inserted imports or removed multi-line calls.
      // Report a source line only if it can be identified without guessing.
      if (current !== code) {
        const original = code.split('\n')
        const input = current.split('\n')
        for (const site of report.dynamic.slice(mapped)) {
          if (!site.line) continue
          const text = input[site.line - 1]!
          const index = original.indexOf(text)
          if (index < 0 || index !== original.lastIndexOf(text)) delete site.line
          else site.line = index + 1
        }
      }
      mapped = report.dynamic.length
    }
    if (!result) return
    results.push(result)
    current = result.code
  }
  if (options.templates !== false) {
    const template: FrameworkMotionOptions = report
      ? { ...options, onFallback: (site) => report.dynamic.push(site) }
      : options
    if (file.endsWith('.vue')) run(await compileVueMotion(current, file, template))
    else if (file.endsWith('.svelte'))
      run(await compileSvelteMotion(current, file, template))
    else if (script.test(file))
      for (const compile of [
        compileReactMotion,
        compileSolidMotion,
        compileAngularMotion,
      ])
        run(compile(current, file, template))
    if (report) report.css = results.reduce((sum, result) => sum + result.compiled, 0)
  }
  if (script.test(file) && options.callSites !== false) {
    const result = compileRuntimeCalls(current, file, options, report)
    run(result && { ...result, css: '' })
    const graphs = compileGraphCalls(current, file, 'web', report)
    run(graphs && { ...graphs, css: '' })
  }
  if (report) options.report!(report)
  if (!results.length) return undefined
  return {
    code: current,
    css: results
      .map((result) => result.css)
      .filter(Boolean)
      .join('\n'),
    compiled: results.reduce((sum, result) => sum + result.compiled, 0),
    warnings: results.flatMap((result) => result.warnings),
  }
}
