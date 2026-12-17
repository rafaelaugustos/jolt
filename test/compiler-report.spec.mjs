import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import * as tracks from '../src/core/track.js'
import { compileModule } from '../src/compiler/module.js'
import { curveTablesFor } from '../src/compiler/sources.js'
import { nativeCurveTables } from '../src/compiler/native.js'
import { jolt } from '../src/compiler/vite.js'

const header = `import { createWebRuntime, sequence, createPreset } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
`

async function inspect(source, file = 'app.ts', options = {}) {
  const reports = []
  const result = await compileModule(source, file, {
    ...options,
    report: (report) => reports.push(report),
  })
  expect(reports).toHaveLength(1)
  // Diagnostics must not affect the transforms or introduce warnings.
  expect(result).toEqual(await compileModule(source, file, options))
  return { result, report: reports[0] }
}

describe('compiler reports', () => {
  it('shares equivalent plans across runtimes and preserves call and step counts', async () => {
    const source = `'use client'
${header}const __joltMotion0 = 'taken'
motion.definePreset('first', createPreset('fadeInUp', ({ distance: 48 })))
sequence(motion, ([
  [a, 'first', { stagger: 30 }] as const,
  [b, 'first', { at: '<', stagger: 30 }] as const,
] as const))
motion.animate(c, 'first')
const other = createWebRuntime(document)
other.definePreset('second', createPreset('fadeInUp', { distance: 48 }))
other.animate(d, 'second')`
    const { result, report } = await inspect(source)
    expect(result.compiled).toBe(4)
    expect(report).toMatchObject({
      waapi: 4,
      reusedPlans: 2,
      sequences: 1,
      presets: 2,
      dynamic: [],
    })
    expect(result.code).toMatch(/^'use client'\nimport /)
    expect(result.code.match(/const __jolt_Motion\d+ = /g)).toHaveLength(2)
    expect(result.code).toContain('[[a, __jolt_Motion0], [b, __jolt_Motion0, "<"]]')
    expect(result.code).toContain('__jolt_Play(motion, c, __jolt_Motion1)')
    expect(result.code).toContain('__jolt_Play(other, d, __jolt_Motion1)')
    expect(result.code).not.toContain('createPreset')
  })

  it('counts only committed calls and reports why siblings kept the same runtime', async () => {
    const { result, report } = await inspect(
      header +
        `
sequence(motion, [[card, 'popIn']])
motion.animate(card, { x: 10 })
const other = createWebRuntime(document)
other.animate(item, 'fadeIn')
`,
    )
    expect(result.compiled).toBe(1)
    expect(result.code).not.toContain('__joltSequence')
    expect(result.code).toContain("sequence(motion, [[card, 'popIn']])")
    expect(report).toMatchObject({ waapi: 1, sequences: 0, reusedPlans: 0 })
    expect(report.dynamic).toEqual([
      {
        file: 'app.ts',
        line: 4,
        operation: 'sequence(motion)',
        reason: expect.stringMatching(/Shares .*animate.*current value/),
      },
      {
        file: 'app.ts',
        line: 5,
        operation: 'motion.animate()',
        reason: expect.stringContaining('"x" starts from'),
      },
    ])
  })

  it.each([
    ['motion.animate(target, value)', 'animation is only known'],
    ["motion.animate(target, 'fadeIn', options)", 'options are only known'],
    ['sequence(motion, [[a, "popIn"], [b, style]])', 'step 2'],
    ['sequence(motion, [[a, "popIn"], () => change()])', 'step 2'],
    ['sequence(motion, [[a, "popIn"], [b, (watch(), "popIn")]])', 'step 2'],
    ['motion.animate(target, {__proto__: { x: [0, 2] }})', 'animation is only known'],
    ['motion.animate(target, "popIn")\nexport { motion }', 'outside recognized'],
  ])('preserves silent dynamic paths for %s', async (call, reason) => {
    const { result, report } = await inspect(header + call)
    expect(result).toBeUndefined()
    expect(report.waapi).toBe(0)
    expect(report.dynamic[0].reason).toContain(reason)
  })

  it('keeps exported runtimes available to other modules', async () => {
    const { result, report } = await inspect(
      header.replace('const motion', 'export const motion') +
        "motion.animate(el, 'fadeIn')",
    )
    expect(result).toBeUndefined()
    expect(report.dynamic[0].reason).toContain('exported')
  })

  it.each([
    ['{ timeScale: 2 }', 'timeScale'],
    ['{ maxKeyframes: 2 }', 'maxKeyframes'],
    ['settings', 'runtime settings'],
  ])(
    'keeps settings that the compiled player cannot honor %s',
    async (settings, reason) => {
      const code =
        header.replace('(document)', '(document, ' + settings + ')') +
        "motion.animate(el, 'fadeIn')"
      const { result, report } = await inspect(code)
      expect(result).toBeUndefined()
      expect(report.dynamic[0].reason).toContain(reason)
    },
  )

  it('reports each dynamic argument on a shared runtime', async () => {
    const { report } = await inspect(
      header + "motion.animate(el, 'fadeIn', options)\nmotion.animate(el, preset)",
    )
    expect(report.dynamic).toMatchObject([
      { line: 3, reason: expect.stringMatching(/options/) },
      { line: 4, reason: expect.stringMatching(/animation/) },
    ])
  })

  it('distinguishes timelines from Web Animations and disabled transforms', async () => {
    const code = readFileSync(
      'benchmarks/size/fixtures/web-compiled-scroll-linked.js',
      'utf8',
    )
    expect((await inspect(code)).report).toMatchObject({
      waapi: 0,
      timelines: 2,
      dynamic: [],
    })
    expect((await inspect(code, 'app.js', { callSites: false })).report).toMatchObject({
      timelines: 0,
      dynamic: [],
    })
  })

  it('keeps immediate haptics synchronous in the original production fixture', async () => {
    const code = readFileSync('benchmarks/size/fixtures/web-haptic.js', 'utf8')
    const { result, report } = await inspect(code)
    expect(result.compiled).toBe(2)
    expect(result.code).toContain('compiledHaptic as __joltHaptic')
    expect(result.code).toContain("__joltHaptic(motion, 'light')")
    expect(result.code).not.toContain('/web/haptics')
    expect(result.code).not.toContain('createWebRuntime')
    expect(report).toMatchObject({ waapi: 1, haptics: 1, dynamic: [] })
  })

  it('keeps the statement boundary when partially pruning same-line imports', async () => {
    const { result } = await inspect(
      "import {createWebRuntime,presets} from '@rafaelaugusto/jolt/web';const m=createWebRuntime(document);m.animate(el,'fadeIn');export {presets}",
    )
    expect(result.code).toContain("from '@rafaelaugusto/jolt/web';const m=")
  })

  it('leaves a scoped runtime and its lifecycle checks intact', async () => {
    const code = readFileSync('benchmarks/size/fixtures/web-haptic.js', 'utf8').replace(
      'createWebRuntime(document)',
      'createWebRuntime(document).scope()',
    )
    const { result, report } = await inspect(code)
    expect(result).toBeUndefined()
    expect(report).toMatchObject({ waapi: 0, haptics: 0 })
    expect(report.dynamic[0].reason).toContain('larger expression')
  })

  it('preserves aliased haptic calls, return values and style literals', async () => {
    const { result, report } = await inspect(
      header +
        `import { haptic as pulse } from '@rafaelaugusto/jolt/web/haptics'
motion.animate(el, 'fadeIn')
export const press = () => [pulse(motion, 'medium'), pulse(motion, 'heavy')]`,
    )
    expect(result.code).toContain(
      "[__joltHaptic(motion, 'medium'), __joltHaptic(motion, 'heavy')]",
    )
    expect(report).toMatchObject({ waapi: 1, haptics: 2, dynamic: [] })
  })

  it.each([
    'haptic(motion, style)',
    "haptic(motion, 'invalid')",
    "haptic(motion, { style: 'light', times: [0.3] })",
    "haptic(motion, 'light', extra)",
    "haptic(motion, 'light')\nexport { motion }",
    "haptic(motion, 'light')\nconst copy = { ...motion }",
    "haptic(motion, 'light')\nconst active = ready ? motion : other",
    "haptic(motion, 'light')\nmotion.dispose()",
    "haptic(motion, 'light')\nmotion.animate(el, 'fadeIn', { haptic: { style: 'light', times: [0.5] } })",
    "function callback(haptic) { haptic(motion, 'light') }",
  ])('never partially lowers dynamic or timed haptics in %s', async (call) => {
    const source =
      header +
      `import { haptic } from '@rafaelaugusto/jolt/web/haptics'
motion.animate(el, 'fadeIn')
${call}`
    const { result, report } = await inspect(source)
    expect(result?.code ?? source).toBe(source)
    expect(report).toMatchObject({ waapi: 0, haptics: 0 })
    expect(report.dynamic.length).toBeGreaterThan(0)
  })

  it('reports packed and dynamic graphs with the original source location', async () => {
    const graph = readFileSync(
      'benchmarks/size/fixtures/web-interaction-graph.js',
      'utf8',
    )
    const code =
      graph +
      "interaction(motion, dragSnap, 'card', { card }, { parameters: { width: measured } })"
    const { report } = await inspect(code)
    expect(report.graphs).toBe(1)
    expect(report.dynamic).toEqual([
      {
        file: 'app.ts',
        line: graph.split('\n').length,
        operation: 'interaction()',
        reason: expect.stringMatching(/literal|parameters/),
      },
    ])
  })

  it('maps graph fallbacks to the source before the Web player import and plan', async () => {
    const code =
      header +
      `import { interaction } from '@rafaelaugusto/jolt/web/interaction'
motion.animate(el, 'fadeIn')
interaction(other, imported, 'hero', { card })`
    const { report } = await inspect(code)
    expect(report.waapi).toBe(1)
    expect(report.dynamic).toMatchObject([{ operation: 'interaction()', line: 5 }])
  })

  it.each([
    [
      'Vue',
      'app.vue',
      `<template><p v-motion="'fadeIn'"/><p v-motion="props.enter"/></template>`,
      'v-motion',
    ],
    [
      'React',
      'app.jsx',
      `import { useAnimate } from '@rafaelaugusto/jolt/web/react'
function App() { useAnimate(a, ('fadeIn')); const handle = useAnimate(b, 'fadeIn'); return <><p ref={a}/><p ref={b}/></> }`,
      'useAnimate',
    ],
    [
      'Solid',
      'app.jsx',
      `import { animate } from '@rafaelaugusto/jolt/web/solid'
const app = <><p use:animate={'fadeIn'} /><p use:animate={dynamic} /></>`,
      'use:animate',
    ],
    [
      'Svelte',
      'app.svelte',
      `<script>import { animate } from '@rafaelaugusto/jolt/web/svelte'</script>
<p use:animate={'fadeIn'}></p><p use:animate={dynamic}></p>`,
      'use:animate',
    ],
    [
      'Angular',
      'app.ts',
      `import { Component } from '@angular/core'
import { JoltAnimateDirective } from '@rafaelaugusto/jolt/web/angular'
@Component({ imports: [JoltAnimateDirective], template: '<p joltAnimate="fadeIn"></p><p [joltAnimate]="dynamic"></p>' }) class App { dynamic = 'fadeIn' }`,
      '[joltAnimate]',
    ],
  ])('reports CSS and retained %s bindings', async (_, file, source, operation) => {
    const { report } = await inspect(source, file)
    expect(report.css).toBe(1)
    expect(report.dynamic).toEqual([
      {
        file,
        operation,
        line: source.split('\n').length,
        reason: expect.stringMatching(/standalone|runtime/),
      },
    ])
  })

  it('replaces Vite module reports on retransformation and retains only active cached modules', async () => {
    const reports = []
    const plugin = jolt({ report: (data) => reports.push(data) })
    const transform = (source, file) => plugin.transform.call({ warn() {} }, source, file)
    await transform(header + 'motion.animate(card, unknown)', '/b.ts')
    await transform(header + "motion.animate(card, 'fadeIn')", '/b.ts')
    await transform(header + 'motion.animate(card, unknown)', '/a.ts')
    await transform(header + 'motion.animate(card, unknown)', '/a.ts?vue&type=script')
    await transform(header + 'motion.animate(card, unknown)', '/node_modules/a.ts')
    plugin.buildEnd.call({ getModuleIds: () => ['/a.ts', '/b.ts'] })
    plugin.buildEnd.call({ getModuleIds: () => ['/b.ts'] })
    expect(reports).toHaveLength(2)
    expect(reports[0]).toMatchObject({ waapi: 1, dynamic: [{ file: '/a.ts' }] })
    expect(reports[1]).toMatchObject({ waapi: 1, dynamic: [] })
  })

  it('resolves NativeScript presets from otherwise unreferenced definition files', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'jolt-tables-'))
    const sample = vi.spyOn(tracks, 'sampleCurveTable')
    try {
      const preset = join(directory, 'preset.ts'),
        app = join(directory, 'screen.ts')
      writeFileSync(preset, "definePreset('custom', { keyframes: { y: [48, 0] } })")
      writeFileSync(
        app,
        "sequence([[first, 'custom'] as const, [second, 'custom']] as const)",
      )
      const expected = nativeCurveTables({ animation: { y: [48, 0] } })
      expect(expected).toHaveLength(1)
      sample.mockClear()
      expect(await curveTablesFor([app, preset])).toEqual(expected)
      expect(sample).toHaveBeenCalledTimes(1)
      const other = join(directory, 'other.ts')
      writeFileSync(other, "definePreset('custom', { keyframes: { y: [0, 100] } })")
      expect(await curveTablesFor([other, app, preset])).toEqual([])
    } finally {
      sample.mockRestore()
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
