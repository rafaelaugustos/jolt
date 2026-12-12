import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

declare const data: Record<string, string>
export { data }

const entries = resolve(import.meta.dirname, '../../../../src/web/entries')

export default {
  watch: ['../../../../src/web/entries/*.ts'],
  load(): Record<string, string> {
    const owners: Record<string, string> = {}
    for (const file of readdirSync(entries).sort())
      for (const [, name] of readFileSync(resolve(entries, file), 'utf8').matchAll(
        /^export function (\w+)/gm,
      ))
        owners[name!] = file.replace(/\.ts$/, '')
    return owners
  },
}
