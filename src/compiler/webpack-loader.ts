import { fileURLToPath } from 'node:url'
import { compileGraphCalls } from './graphs.js'
import { emptyReport, type JoltBuildReport } from './report.js'
import { compileModule, type ModuleResult } from './module.js'
import { curveTableModule } from './native.js'
import { curveTablesFor, sourceFiles } from './sources.js'
import { hash } from './web.js'
import type { JoltWebpackOptions } from './webpack.js'

interface LoaderContext {
  _module: { buildInfo: { jolt?: { file: string; report: JoltBuildReport } } }
  resourcePath: string
  resourceQuery: string
  async(): (error: Error | null, code?: string) => void
  getOptions(): JoltWebpackOptions & {
    kind?: 'component' | 'script' | 'graphs'
    tables?: string[]
    css?: string
    collect?: boolean
  }
  addDependency(file: string): void
  addContextDependency(folder: string): void
  emitWarning(warning: Error): void
}

const scripts = /\.(?:[cm]?[jt]sx?|vue)$/
interface Compilation {
  result?: ModuleResult
  report?: JoltBuildReport
}
const compiled = new Map<string, Promise<Compilation>>()
const styles = new Map<string, string>()
const here = fileURLToPath(import.meta.url)

function remember(key: string, result: Promise<Compilation>) {
  compiled.set(key, result)
  if (compiled.size > 200) compiled.delete(compiled.keys().next().value!)
  return result
}

export default function joltLoader(this: LoaderContext, source: string) {
  const callback = this.async()
  const { kind, tables, css: style, collect, ...options } = this.getOptions()
  const warn = (warning: string) => this.emitWarning(new Error(warning))
  const file = this.resourcePath
  const save = (report: JoltBuildReport) => {
    this._module.buildInfo.jolt = { file, report }
  }
  // Compiled CSS becomes a module of its own that the app's CSS rules load.
  const cssImport = (css: string) => {
    const name = hash(css)
    styles.set(name, css)
    const request = `${file}.jolt-${name}.css!=!${here}?${JSON.stringify({ css: name })}!${file}`
    return `import ${JSON.stringify(request)}`
  }
  const compile = () => {
    // vue-loader reads the component again for each of its blocks.
    const key = `${file}\0${JSON.stringify({ ...options, collect })}\0${source}`
    const cached = compiled.get(key)
    if (cached) return cached
    const entry: Compilation = {}
    return remember(
      key,
      compileModule(source, file, {
        ...options,
        cssImport,
        report: collect
          ? (report) => {
              entry.report = report
            }
          : undefined,
      }).then((result) => ({ result, report: entry.report })),
    )
  }
  const run = async () => {
    if (tables) {
      for (const folder of tables)
        if (!scripts.test(folder)) this.addContextDependency(folder)
      const files = sourceFiles(tables)
      for (const file of files) this.addDependency(file)
      const curves = await curveTablesFor(files)
      if (collect) save({ ...emptyReport(), nativeTables: curves.length })
      return curveTableModule(curves)
    }
    if (style !== undefined) {
      if (!styles.has(style)) await compile()
      const css = styles.get(style)
      if (css === undefined) throw new Error(`${file} no longer compiles to this CSS.`)
      return css
    }
    if (kind === 'graphs') {
      const report = collect ? emptyReport() : undefined
      const result = compileGraphCalls(source, file, 'nativescript', report)
      if (report) save(report)
      result?.warnings.forEach(warn)
      return result?.code ?? source
    }
    const block = kind === 'component' && /[?&]type=/.test(this.resourceQuery)
    const { result, report } = await compile()
    if (!block) {
      if (report) save(report)
      result?.warnings.forEach(warn)
    }
    return result?.code ?? source
  }
  run().then((code) => callback(null, code), callback)
}
