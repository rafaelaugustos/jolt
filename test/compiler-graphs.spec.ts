import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { compileGraphs } from '../src/compiler/graphs.js'
import type { MotionDocument } from '../src/core/description.js'
import { compileInteraction } from '../src/core/interaction-graph.js'
import { scaledProgram, type PackedGraph } from '../src/core/interaction-program.js'
import dragSnap from './fixtures/descriptions/drag-snap.json'
import press from './fixtures/descriptions/press.json'

const web = `import { interaction } from '@rafaelaugusto/jolt/web/interaction'
const cardMotion = ${JSON.stringify(dragSnap)}
const pressMotion = ${JSON.stringify(press)}
`
const run =
  'interaction(motion, cardMotion, "card", { card }, { parameters: { width: 240 }, on: { settle: log } })'
const programs = (code: string) =>
  [...code.matchAll(/const __joltGraph\d+ = (.+)/g)].map(
    (match) => JSON.parse(match[1]!) as PackedGraph,
  )

describe('build-time interaction programs', () => {
  it('packs once per program, removes the builder and preserves argument evaluation', async () => {
    const result = compileGraphs(web + run + '\n' + run, 'card.ts')
    expect(result?.compiled).toBe(2)
    expect(result?.warnings).toEqual([])
    expect(result?.code).not.toContain('import { interaction')
    expect(result?.code).toContain(
      '__joltPacked(motion, __joltGraph0, { card }, { on: { settle: log } })',
    )
    expect(result?.code).not.toContain('const cardMotion')
    expect(result?.code).toContain('const pressMotion')
    expect(programs(result!.code)).toEqual([
      {
        compiled: compileInteraction(dragSnap as unknown as MotionDocument, 'card', {
          parameters: { width: 240 },
        }),
      },
    ])
  })
  it('preserves documents used by a dynamic sibling and evaluates surviving options in order', () => {
    const sideEffects = run.replace(
      'on: { settle: log }',
      'on: handlers(), panFromPress: enabled()',
    )
    const result = compileGraphs(
      web + sideEffects + '\n' + run.replace('240', 'width'),
      'card.ts',
    )
    expect(result?.compiled).toBe(1)
    expect(result?.code).toContain('const cardMotion')
    expect(result?.code).toContain('{ on: handlers(), panFromPress: enabled() }')
    expect(result?.code).toContain('parameters: { width: width }')
  })
  it('retains full runtime semantics for escaping, mutable or dynamic calls', () => {
    const cases = [
      'export const graph = ' + run,
      'const g=' + run + '; register(g)',
      'const g=' + run + '; g.update({width:100})',
      'const g=' + run + '; g["update"]({width:100})',
      'const g=' + run + '; g?.update({width:100})',
      'const g=' + run + '; export {g}',
      'function mount(){return ' + run + '}',
      'const changed=cardMotion; mutate(changed);' + run,
      'cardMotion.interactions.card.values.x.initial=2;' + run,
      run.replace('240', 'card.offsetWidth'),
      run.replace('240', 'undefined'),
      run.replace('width: 240', 'width:240, __proto__: {}'),
      run.replace('width: 240', 'get width(){return 240}'),
      run.replace('on:', 'accessibility:{}, on:'),
      run.replace('on:', '...extra, on:'),
      run.replace('cardMotion', 'imported'),
      run.replace('"card"', 'key'),
      run.replace('cardMotion', '{version:1}'),
      run.replace('cardMotion', 'getDoc()'),
      run.replace('cardMotion', 'cardMotion || dynamic'),
    ]
    for (const code of cases) {
      const result = compileGraphs(web + code, 'card.ts')
      expect(result?.code, code).toBe(web + code)
      expect(result?.compiled).toBe(0)
      expect(result?.warnings[0]).toMatch(/^card\.ts:\d+ /)
    }
  })
  it('leaves shadowed imports alone and ignores comments, strings and unrelated members', () => {
    expect(
      compileGraphs(web + 'function mount(interaction){' + run + '}', 'test.ts'),
    ).toBeUndefined()
    const code =
      web +
      '// ' +
      run +
      '\nconst __joltPacked = 1; const example = ' +
      JSON.stringify(run) +
      ';\n' +
      run
    const result = compileGraphs(code, 'test.ts')
    expect(result?.compiled).toBe(1)
    expect(result?.code).toContain('as __jolt_Packed')
  })
  it('keeps a runtime import for remaining calls and supports cleanup', () => {
    const result = compileGraphs(
      web +
        'const g=' +
        run +
        '; onUnmounted(()=>g.dispose())\n' +
        run.replace('cardMotion', 'imported'),
      'test.ts',
    )
    expect(result?.compiled).toBe(1)
    expect(result?.code).toContain(
      'import { interaction, packedInteraction as __joltPacked }',
    )
  })
  it('scales only spring parameters on native, without changing shared metadata', () => {
    for (const [document, name, parameters] of [
      [dragSnap, 'card', { width: 300 }],
      [press, 'button', { pressScale: 0.9 }],
    ] as const) {
      const source = `import { interaction as start } from '@rafaelaugusto/jolt/interaction'
      const doc: MotionDocument = ${JSON.stringify(document)}
      start(doc,'${name}',slots,{parameters:${JSON.stringify(parameters)}})`
      const result = compileGraphs(source, 'native.ts', 'nativescript')!
      expect(result.warnings).toEqual([])
      const [program] = programs(result.code)
      expect(program!.springs).toHaveLength(1)
      for (const timeScale of [1, 0.5, 2, 10, 1])
        expect(scaledProgram(program!, timeScale)).toEqual(
          compileInteraction(document as MotionDocument, name, { parameters, timeScale }),
        )
    }
  })
  it('actually transforms the native demo under test', () => {
    const source = readFileSync('benchmarks/graph-programs.ts', 'utf8')
    const result = compileGraphs(source, 'graph-programs.ts', 'nativescript')
    expect(result?.compiled).toBe(1)
    expect(result?.warnings).toEqual([])
    expect(result?.code).toContain('packedInteraction as __joltPacked')
  })
})
