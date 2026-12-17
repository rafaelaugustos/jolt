import { fileURLToPath } from 'node:url'
import { compileGraphs } from './graphs.js'
import { compileModule, type ModuleResult } from './module.js'
import { curveTableModule } from './native.js'
import { curveTablesFor, sourceFiles } from './sources.js'
import { hash } from './web.js'
import type { JoltWebpackOptions } from './webpack.js'

interface LoaderContext {
  resourcePath: string
  resourceQuery: string
  async(): (error: Error | null, code?: string) => void
  getOptions(): JoltWebpackOptions & {
    kind?: 'component' | 'script' | 'graphs'
    tables?: string[]
    css?: string
  }
  addDependency(file: string): void
  addContextDependency(folder: string): void
  emitWarning(warning: Error): void
}

const scripts = /\.(?:[cm]?[jt]sx?|vue)$/
const compiled = new Map<string, Promise<ModuleResult | undefined>>()
const styles = new Map<string, string>()
const here = fileURLToPath(import.meta.url)

function remember(key: string, result: Promise<ModuleResult | undefined>) {
  compiled.set(key, result)
  if (compiled.size > 200) compiled.delete(compiled.keys().next().value!)
  return result
}

export default function joltLoader(this: LoaderContext, source: string) {
  const callback = this.async()
  const { kind, tables, css: style, ...options } = this.getOptions()
  const warn = (warning: string) => this.emitWarning(new Error(warning))
  const file = this.resourcePath
  // Compiled CSS becomes a module of its own that the app's CSS rules load.
  const cssImport = (css: string) => {
    const name = hash(css)
    styles.set(name, css)
    const request = `${file}.jolt-${name}.css!=!${here}?${JSON.stringify({ css: name })}!${file}`
    return `import ${JSON.stringify(request)}`
  }
  const compile = () => {
    // vue-loader reads the component again for each of its blocks.
    const key = `${file}\0${JSON.stringify(options)}\0${source}`
    return (
      compiled.get(key) ??
      remember(key, compileModule(source, file, { ...options, cssImport }))
    )
  }
  const run = async () => {
    if (tables) {
      for (const folder of tables)
        if (!scripts.test(folder)) this.addContextDependency(folder)
      const files = sourceFiles(tables)
      for (const file of files) this.addDependency(file)
      return curveTableModule(await curveTablesFor(files))
    }
    if (style !== undefined) {
      if (!styles.has(style)) await compile()
      const css = styles.get(style)
      if (css === undefined) throw new Error(`${file} no longer compiles to this CSS.`)
      return css
    }
    if (kind === 'graphs') {
      const result = compileGraphs(source, file, 'nativescript')
      result?.warnings.forEach(warn)
      return result?.code ?? source
    }
    const block = kind === 'component' && /[?&]type=/.test(this.resourceQuery)
    const result = await compile()
    if (!block) result?.warnings.forEach(warn)
    return result?.code ?? source
  }
  run().then((code) => callback(null, code), callback)
}
