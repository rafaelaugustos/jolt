import { compileCallSites } from './calls.js'
import { curveTableModule } from './native.js'
import { curveTablesFor, sourceFiles } from './sources.js'
import { compileVueMotion } from './vue.js'
import type { JoltWebpackOptions } from './webpack.js'

interface LoaderContext {
  resourcePath: string
  resourceQuery: string
  async(): (error: Error | null, code?: string) => void
  getOptions(): JoltWebpackOptions & { kind?: 'vue' | 'script'; tables?: string[] }
  addDependency(file: string): void
  addContextDependency(folder: string): void
  emitWarning(warning: Error): void
}

const scripts = /\.(?:[cm]?[jt]sx?|vue)$/
const compiled = new Map<string, Awaited<ReturnType<typeof compileVueMotion>>>()

export default function joltLoader(this: LoaderContext, source: string) {
  const callback = this.async()
  const { kind, tables, ...options } = this.getOptions()
  const warn = (warning: string) => this.emitWarning(new Error(warning))
  const run = async () => {
    if (tables) {
      for (const folder of tables)
        if (!scripts.test(folder)) this.addContextDependency(folder)
      const files = sourceFiles(tables)
      for (const file of files) this.addDependency(file)
      return curveTableModule(await curveTablesFor(files))
    }
    if (kind === 'vue') {
      // vue-loader reads the component again for each of its blocks.
      const block = /[?&]type=/.test(this.resourceQuery)
      const key = `${this.resourcePath}\0${source}`
      let result = compiled.get(key)
      if (!result) {
        result = await compileVueMotion(source, this.resourcePath, options)
        compiled.set(key, result)
        if (compiled.size > 200) compiled.delete(compiled.keys().next().value!)
      }
      if (!block) result?.warnings.forEach(warn)
      return result?.code ?? source
    }
    const result = compileCallSites(source, this.resourcePath, options)
    result?.warnings.forEach(warn)
    return result?.code ?? source
  }
  run().then((code) => callback(null, code), callback)
}
