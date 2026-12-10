import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const sources = join(import.meta.dirname, '../platforms/ios/src')
const declarations = readFileSync(
  join(import.meta.dirname, '../src/ios-plugin.d.ts'),
  'utf8',
)
const mapped = new Set(
  [
    ...readFileSync(join(sources, 'module.modulemap'), 'utf8').matchAll(
      /header "([^"]+)"/g,
    ),
  ].map((match) => match[1]),
)

describe('iOS module map', () => {
  it('exposes every header whose classes the TypeScript drivers declare', () => {
    const missing = readdirSync(sources)
      .filter((file) => file.endsWith('.h'))
      .filter((file) =>
        [
          ...readFileSync(join(sources, file), 'utf8').matchAll(/@interface (\w+)\s*:/g),
        ].some((match) => new RegExp(`declare class ${match[1]}\\b`).test(declarations)),
      )
      .filter((file) => !mapped.has(file))
    expect(missing).toEqual([])
  })
})
