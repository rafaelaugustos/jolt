import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { CurveTable } from '../core/curve-tables.js'
import { missingCurveTables } from './native.js'
import { scriptPresets, scriptStaticCalls } from './scan.js'
import { vueStaticCalls } from './vue.js'

const scripts = new Set(['.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.jsx', '.tsx'])

export async function staticCallsIn(file: string, source: string) {
  if (extname(file) === '.vue') {
    const { calls, scripts } = await vueStaticCalls(source, file)
    return [...calls, ...scripts.flatMap(scriptStaticCalls)]
  }
  return scriptStaticCalls(source)
}

async function presetsIn(file: string, source: string) {
  if (extname(file) !== '.vue') return scriptPresets(source)
  const { scripts } = await vueStaticCalls(source, file)
  return new Map(scripts.flatMap((script) => [...scriptPresets(script)]))
}

/** Source files under the folders, or the files themselves, skipping dependencies. */
export function sourceFiles(folders: readonly string[]) {
  const found: string[] = []
  const visit = (folder: string) => {
    let names: string[]
    try {
      names = readdirSync(folder)
    } catch {
      return
    }
    for (const name of names) {
      if (name === 'node_modules' || name.startsWith('.')) continue
      const path = join(folder, name)
      const stats = statSync(path)
      if (stats.isDirectory()) visit(path)
      else if (scripts.has(extname(name)) || extname(name) === '.vue') found.push(path)
    }
  }
  for (const path of folders)
    if (existsSync(path) && statSync(path).isFile()) found.push(path)
    else visit(path)
  return found.sort()
}

/** Every curve table the static motion in these files needs. */
export async function curveTablesFor(files: readonly string[]) {
  const tables = new Map<string, CurveTable>()
  const sources = files
    .map((file) => ({ file, source: readFileSync(file, 'utf8') }))
    .filter(
      ({ source }) =>
        source.includes('animate') ||
        source.includes('definePreset') ||
        source.includes('motion') ||
        source.includes('sequence') ||
        source.includes('timeline') ||
        /\b(enter|leave)=/.test(source),
    )
  const custom = new Map<string, unknown>()
  const ambiguous = new Set<string>()
  for (const { file, source } of sources) {
    if (!source.includes('definePreset')) continue
    for (const [name, preset] of await presetsIn(file, source)) {
      const known = custom.get(name)
      if (known !== undefined && JSON.stringify(known) !== JSON.stringify(preset))
        ambiguous.add(name)
      custom.set(name, preset)
    }
  }
  for (const name of ambiguous) custom.delete(name)
  for (const { file, source } of sources)
    for (const call of await staticCallsIn(file, source))
      try {
        for (const table of missingCurveTables(call, custom, tables))
          tables.set(table[0], table)
      } catch {}
  return [...tables.values()]
}
