import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

declare const data: Record<string, string>
export { data }

const entries = resolve(import.meta.dirname, '../../../../src/web/entries')

function exported(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  return [
    ...[...source.matchAll(/^export function (\w+)/gm)].map(([, name]) => name!),
    ...[...source.matchAll(/^export \* from '(\.[^']+)\.js'/gm)].flatMap(([, path]) =>
      exported(resolve(dirname(file), `${path}.ts`)),
    ),
  ]
}

export default {
  watch: ['../../../../src/web/entries/*.ts', '../../../../src/web/functions/*.ts'],
  load(): Record<string, string> {
    const owners: Record<string, string> = {}
    for (const file of readdirSync(entries).sort())
      for (const name of exported(resolve(entries, file)))
        owners[name] = file.replace(/\.ts$/, '')
    return owners
  },
}
