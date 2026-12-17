import { compileAngularMotion } from './angular.js'
import { compileCallSites, type CallSiteOptions } from './calls.js'
import { compileGraphs } from './graphs.js'
import {
  compileReactMotion,
  compileSolidMotion,
  type FrameworkMotionOptions,
  type FrameworkMotionResult,
} from './frameworks.js'
import { compileSvelteMotion } from './svelte.js'
import { compileVueMotion } from './vue.js'

export interface ModuleOptions extends FrameworkMotionOptions, CallSiteOptions {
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
  let current = code
  const run = (result: FrameworkMotionResult | undefined) => {
    if (!result) return
    results.push(result)
    current = result.code
  }
  if (options.templates !== false) {
    if (file.endsWith('.vue')) run(await compileVueMotion(current, file, options))
    else if (file.endsWith('.svelte'))
      run(await compileSvelteMotion(current, file, options))
    else if (script.test(file))
      for (const compile of [
        compileReactMotion,
        compileSolidMotion,
        compileAngularMotion,
      ])
        run(compile(current, file, options))
  }
  if (script.test(file) && options.callSites !== false) {
    const result = compileCallSites(current, file, options)
    if (result) run({ ...result, css: '' })
    const graphs = compileGraphs(current, file, 'web')
    if (graphs) run({ ...graphs, css: '' })
  }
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
