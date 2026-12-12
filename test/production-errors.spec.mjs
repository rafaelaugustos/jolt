import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  collect,
  errorCode,
  languages,
  page,
  productionMessage,
  transform,
} from '../scripts/production-errors.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))

async function webBundle(mode) {
  const result = await build({
    stdin: {
      contents: "export { createWebRuntime } from './src/web/public.ts'",
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    minify: mode === 'production',
    define: { 'process.env.NODE_ENV': JSON.stringify(mode) },
    logLevel: 'silent',
    plugins: [
      {
        name: 'production-errors',
        setup(builder) {
          builder.onLoad({ filter: /\/src\/.*\.ts$/ }, ({ path }) => ({
            contents: transform(
              readFileSync(path, 'utf8'),
              `./${relative(dirname(path), join(root, 'src/core/error-code.ts'))}`.replace(
                './../',
                '../',
              ),
            ).code,
            loader: 'ts',
          }))
        },
      },
    ],
  })
  const code = result.outputFiles[0].text
  const module = await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  )
  return { code, module }
}

const missingDocument = 'A live document is required to create the Web runtime.'

describe('production error codes', () => {
  it('keeps the full message in development builds', async () => {
    const { code, module } = await webBundle('development')
    expect(code).toContain(missingDocument)
    expect(() => module.createWebRuntime(undefined)).toThrow(
      new TypeError(missingDocument),
    )
  })

  it('throws a short code that links to the docs in production builds', async () => {
    const { code, module } = await webBundle('production')
    const id = errorCode(`'${missingDocument}'`)
    expect(code).not.toContain(missingDocument)
    expect(() => module.createWebRuntime(undefined)).toThrow(
      new TypeError(productionMessage(id)),
    )
    expect(productionMessage(id)).toBe(
      `Jolt ${id}: https://jolt.rafaelaugusto.dev/guide/errors#${id.toLowerCase()}`,
    )
  })

  it('guards literal messages, leaves computed ones and moves source map columns', () => {
    const source = [
      "const a = () => { throw new RangeError('Too far.') }",
      'const b = (m) => { throw new TypeError(m) }',
      'const c = (n) => { throw new Error(`Unknown ${n}.`, { cause: n }) }',
    ].join('\n')
    const { code, count, shifts } = transform(source)
    expect(count).toBe(2)
    expect(code).toContain('new TypeError(m)')
    const run = (mode, name) =>
      new Function('process', `${code}; return ${name}`)({ env: { NODE_ENV: mode } })
    expect(() => run('development', 'a')()).toThrow('Too far.')
    expect(() => run('production', 'a')()).toThrow(
      productionMessage(errorCode("'Too far.'")),
    )
    expect(() => run('development', 'c')('x')).toThrow('Unknown x.')
    expect(() => run('production', 'c')('x')).toThrow(
      productionMessage(errorCode('`Unknown ${n}.`')),
    )
    const literal = source.indexOf("'Too far.'")
    const moved = shifts
      .get(0)
      .reduce((sum, move) => (literal >= move.at ? sum + move.by : sum), 0)
    expect(code.slice(literal + moved, literal + moved + 10)).toBe("'Too far.'")
  })

  it('names each code once and documents every one in every language', () => {
    const codes = collect(root)
    expect(codes.size).toBeGreaterThan(100)
    for (const language of languages)
      expect(
        readFileSync(
          new URL(`../docs/${language}guide/errors.md`, import.meta.url),
          'utf8',
        ),
      ).toBe(page(codes, language))
  })
})
