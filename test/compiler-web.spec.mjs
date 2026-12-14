import { describe, expect, it } from 'vitest'
import { findCalls, parseLiteral } from '../src/compiler/scan.js'
import {
  entranceCss,
  inViewCss,
  interactionCss,
  planWebMotion,
} from '../src/compiler/web.js'
import { compileVueMotion } from '../src/compiler/vue.js'
import { jolt } from '../src/compiler/vite.js'
import { compileCallSites } from '../src/compiler/calls.js'

describe('literal arguments', () => {
  it('reads plain data and rejects anything computed', () => {
    expect(
      parseLiteral(`{ x: [0, -12.5], 'ease': "easeOut", n: null, ok: true }`),
    ).toEqual({
      value: { x: [0, -12.5], ease: 'easeOut', n: null, ok: true },
    })
    expect(parseLiteral(`['fadeInUp', { stagger: 40, }] as const`)).toEqual({
      value: ['fadeInUp', { stagger: 40 }],
    })
    expect(parseLiteral('Infinity')).toEqual({ value: Infinity })
    for (const source of [
      'x',
      '{ x: y }',
      '`a${b}`',
      '{ ...rest }',
      '[1, 2].map(f)',
      '1 + 2',
    ])
      expect(parseLiteral(source), source).toBeUndefined()
  })

  it('finds calls outside strings, templates, comments and patterns', () => {
    const source = [
      `const a = "animate(x, 'no')"`,
      'const b = `animate(${animate(t, "yes")})`',
      `// animate(x, 'no')`,
      `/* animate(x, 'no') */`,
      `const c = /animate\\(/g`,
      `motion.animate(el, { x: [0, 1] }, { duration: 200 })`,
    ].join('\n')
    const calls = findCalls(source, new Set(['animate']))
    expect(calls.map((call) => call.args.map((arg) => arg.text.trim()))).toEqual([
      ['t', '"yes"'],
      ['el', '{ x: [0, 1] }', '{ duration: 200 }'],
    ])
    expect(calls[1].callee).toMatchObject({ object: 'motion', name: 'animate' })
  })
})

describe('compiled CSS', () => {
  it('turns an entrance into keyframes with spring easings and a stagger index', () => {
    const plan = planWebMotion('fadeInUp', { stagger: 40 })
    expect(plan.effects.map((effect) => effect.group).sort()).toEqual([
      'opacity',
      'transform',
    ])
    const { className, css } = entranceCss(plan)
    expect(className).toMatch(/^j[0-9a-z]+$/)
    expect(css).toContain(`@keyframes ${className}-0`)
    expect(css).toMatch(/linear\(0 0%,[^)]+,1 100%\)/)
    expect(css).toContain('var(--i, 0) * 40ms')
    expect(css).toContain('animation-composition:replace,add')
    expect(css).toContain('@media (prefers-reduced-motion:reduce)')
    expect(entranceCss(planWebMotion('fadeInUp', { stagger: 40 })).className).toBe(
      className,
    )
  })

  it('follows a view timeline only where the browser has one', () => {
    const { className, css } = inViewCss(planWebMotion('zoomIn'), 'entry 10% cover 40%')
    expect(className).toMatch(/^jv/)
    expect(css).toContain('@supports (animation-timeline:view())')
    expect(css).toContain('animation-range:entry 10% cover 40%')
    expect(() => inViewCss(planWebMotion({ x: [0, 10] }, { repeat: 2 }))).toThrow(
      TypeError,
    )
  })

  it('writes hover and press as transitions on individual properties', () => {
    const { className, css } = interactionCss(
      { values: { scale: 1.05, y: -2 } },
      { values: { scale: 0.94 } },
    )
    expect(css).toContain('@media (hover:hover)')
    expect(css).toContain(`.${className}.${className}:active`)
    expect(css).toMatch(/translate:0px -2px/)
    expect(css).toMatch(/scale:0\.94/)
  })

  it('refuses motion the browser can only resolve at runtime', () => {
    expect(() => planWebMotion({ opacity: 0.5 })).toThrow()
    expect(() => planWebMotion({ backgroundColor: 'red' })).toThrow()
  })
})

describe('Vue templates', () => {
  const source = `<script setup lang="ts">
const items = [1, 2]
</script>
<template>
  <ul>
    <li v-for="(item, i) in items" :key="item" class="row" :style="{ '--i': i }" v-motion="['fadeInUp', { stagger: 40 }]">{{ item }}</li>
    <button v-motion:hover="{ scale: 1.05 }" v-motion:press>Go</button>
    <section v-motion:inview="'fadeInUp'">Plans</section>
    <div v-motion="dynamic">Live</div>
  </ul>
</template>
`

  it('replaces static directives with classes and keeps dynamic ones', async () => {
    const result = await compileVueMotion(source, 'App.vue')
    expect(result.compiled).toBe(4)
    expect(result.code).toMatch(
      /<li v-for="\(item, i\) in items" :key="item" class="row j[0-9a-z]+"/,
    )
    expect(result.code).toMatch(/<button class="ji[0-9a-z]+">Go<\/button>/)
    expect(result.code).toContain('<div v-motion="dynamic">Live</div>')
    expect(result.warnings).toEqual([
      expect.stringMatching(/^App\.vue:9 v-motion stays at runtime/),
    ])
    expect(result.code).toMatch(/<style>\n@keyframes /)
    expect(result.code).toContain(
      `!CSS.supports('animation-timeline: view()')) import("@rafaelaugusto/jolt/web/compiled")`,
    )
  })

  it('leaves the fallback out when asked to', async () => {
    const result = await compileVueMotion(source, 'App.vue', { runtimeFallback: false })
    expect(result.code).not.toContain('import(')
  })

  it('runs as a Vite plugin before the Vue plugin', async () => {
    const plugin = jolt()
    expect(plugin).toMatchObject({ name: 'jolt:compile', enforce: 'pre' })
    const warnings = []
    const result = await plugin.transform.call(
      { warn: (warning) => warnings.push(warning) },
      source,
      '/app/src/App.vue',
    )
    expect(result?.code).toContain('@keyframes')
    expect(warnings).toHaveLength(1)
    expect(
      await plugin.transform.call({ warn() {} }, source, '/app/node_modules/x/App.vue'),
    ).toBeNull()
    expect(
      await plugin.transform.call(
        { warn() {} },
        source,
        '/app/src/App.vue?vue&type=style',
      ),
    ).toBeNull()
  })
})

describe('call sites', () => {
  it('compiles a runtime used only by static calls and drops the core import', () => {
    const result = compileCallSites(
      `import { createWebRuntime, presets } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document, { reducedMotion: 'user' })
export const enter = (rows) => motion.animate(rows, 'fadeInUp', { stagger: 30 })
export const pop = (card) => motion.animate(card, { scale: [0.9, 1], opacity: [0, 1] }, 'snappy')
`,
      'enter.js',
    )
    expect(result.compiled).toBe(2)
    expect(result.warnings).toEqual([])
    expect(result.code).toContain(
      `import { play as __joltPlay, compiledRuntime as __joltRuntime } from "@rafaelaugusto/jolt/web/compiled"`,
    )
    expect(result.code).toContain(`import { presets } from '@rafaelaugusto/jolt/web'`)
    expect(result.code).toContain(
      `const motion = __joltRuntime(document, { reducedMotion: 'user' })`,
    )
    expect(result.code).toContain('(rows) => __joltPlay(motion, rows, __joltMotion0)')
    expect(result.code).not.toContain('createWebRuntime')
  })

  it('keeps the core for runtimes with any dynamic use', () => {
    const mixed = `import { createWebRuntime } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
motion.animate(card, 'fadeIn')
motion.animate(card, { x: offset }, 'snappy')
`
    expect(compileCallSites(mixed, 'mixed.js')).toBeUndefined()
    const shared = `import { createWebRuntime } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
motion.animate(card, 'fadeIn')
export { motion }
`
    expect(compileCallSites(shared, 'shared.js')).toBeUndefined()
  })

  it('explains static calls that start where the element is', () => {
    const result = compileCallSites(
      `import { createWebRuntime } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
motion.animate(card, { x: 100 })
`,
      'move.js',
    )
    expect(result.compiled).toBe(0)
    expect(result.warnings).toEqual([
      'move.js:3 motion.animate() keeps the core: "x" starts from the element\'s current value.',
    ])
  })

  it('compiles sequences of static steps with their positions and arrivals', () => {
    const result = compileCallSites(
      `import { createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
export const intro = (logo, rows, badge) =>
  sequence(motion, [
    [logo, 'popIn'],
    [rows, 'fadeInUp', { stagger: 40, at: '-100' }],
    [badge, { opacity: [0, 1] }, { duration: 200, at: '<' }],
    [logo, { scale: [1, 1.1, 1] }, { duration: 300, at: 900 },],
  ])
`,
      'intro.js',
    )
    expect(result.warnings).toEqual([])
    expect(result.compiled).toBe(4)
    expect(result.code).toContain(
      'import { play as __joltPlay, compiledRuntime as __joltRuntime, sequence as __joltSequence } from "@rafaelaugusto/jolt/web/compiled"',
    )
    expect(result.code).not.toContain("from '@rafaelaugusto/jolt/web'")
    expect(result.code).toContain(
      '__joltSequence(motion, [[logo, __joltMotion0], [rows, __joltMotion1, {"offset":-100}], [badge, __joltMotion2, "<"], [logo, __joltMotion3, 900]])',
    )
    const motions = [...result.code.matchAll(/const __joltMotion\d+ = (.*)/g)].map(
      (match) => JSON.parse(match[1]),
    )
    for (const motion of motions) {
      expect(motion.arrival).toHaveLength(2)
      expect(motion.arrival[0]).toBeGreaterThan(0)
    }
    expect(motions[1].stagger).toEqual({ each: 40, from: 'first' })
    expect(motions[2].arrival).toEqual([200, 200])
  })

  it('keeps the core for sequences with callbacks or computed steps', () => {
    for (const step of [
      '() => motion.animate(card, "fadeIn")',
      '[card, preset]',
      'steps',
    ])
      expect(
        compileCallSites(
          `import { createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
sequence(motion, [[logo, 'popIn'], ${step}])
`,
          'steps.js',
        ),
        step,
      ).toBeUndefined()
    const invalid = compileCallSites(
      `import { createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
sequence(motion, [[logo, 'popIn', { at: 'soon' }]])
`,
      'at.js',
    )
    expect(invalid.compiled).toBe(0)
    expect(invalid.warnings[0]).toMatch(/^at\.js:3 sequence\(motion\) keeps the core: /)
  })

  it('resolves presets the module defines on the runtime', () => {
    const result = compileCallSites(
      `import { createPreset, createWebRuntime } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
motion.definePreset('rise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
motion.definePreset('glow', { keyframes: { opacity: [0.4, 1] }, transition: { duration: 250 } })
export const rise = (card) => motion.animate(card, 'rise')
export const glow = (card) => motion.animate(card, 'glow', { delay: 50 })
`,
      'presets.js',
    )
    expect(result.warnings).toEqual([])
    expect(result.compiled).toBe(2)
    expect(result.code).not.toContain("@rafaelaugusto/jolt/web'")
    expect(result.code).not.toContain('createPreset')
    expect(result.code.match(/void 0/g)).toHaveLength(2)
    const [rise, glow] = [...result.code.matchAll(/const __joltMotion\d+ = (.*)/g)].map(
      (match) => JSON.parse(match[1]),
    )
    const transform = rise.effects.find((effect) => effect.group === 'transform')
    expect(transform.duration).toBe(350)
    expect(transform.keyframes[0].value).toContain('48px')
    expect(glow.effects).toEqual([
      expect.objectContaining({ group: 'opacity', delay: 50, duration: 250 }),
    ])
  })

  it('keeps the core when a preset is only known at runtime', () => {
    const result = compileCallSites(
      `import { createWebRuntime } from '@rafaelaugusto/jolt/web'
const motion = createWebRuntime(document)
motion.definePreset('rise', recipe)
motion.animate(card, 'rise')
`,
      'recipe.js',
    )
    expect(result.compiled).toBe(0)
    expect(result.warnings).toEqual([
      'recipe.js:3 motion.definePreset() keeps the core: The preset is only known at runtime.',
    ])
  })
  it('compiles static scroll-linked motion to scroll and view timelines', () => {
    const result = compileCallSites(
      `import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { scrollLinked, scrollValue } from '@rafaelaugusto/jolt/web/scroll'
const motion = createWebRuntime(document)
export const header = (card) =>
  scrollLinked(motion, document, card, { y: [0, -60], opacity: [1, 0.4] }, { range: [0, 400] })
export const ribbon = (section, ribbon) =>
  scrollLinked(motion, document, ribbon, { x: [0, -220] }, { range: { element: section, start: 'center end' } })
export { scrollValue }
`,
      'scroll.js',
    )
    expect(result.warnings).toEqual([])
    expect(result.compiled).toBe(2)
    expect(result.code).toContain(
      "import { scrollValue } from '@rafaelaugusto/jolt/web/scroll'",
    )
    expect(result.code).toContain('scrollLinked as __joltScroll')
    expect(result.code).toContain(
      '__joltScroll(motion, document, ribbon, __joltMotion1, { x: [0, -220] }, { range: { element: section',
    )
    const [header, ribbon] = [
      ...result.code.matchAll(/const __joltMotion\d+ = (.*)/g),
    ].map((match) => JSON.parse(match[1]))
    expect(header.range).toEqual(['0px', '400px'])
    expect(header.frames.at(-1)).toEqual({
      offset: 1,
      transform: 'translate(0px, -60px) rotate(0deg) scale(1, 1)',
      opacity: 0.4,
    })
    expect(header.reduced.map((frame) => frame.transform)).toEqual([
      'translate(0px, -60px) rotate(0deg) scale(1, 1)',
      'translate(0px, -60px) rotate(0deg) scale(1, 1)',
    ])
    expect(ribbon).toMatchObject({
      view: true,
      range: ['entry-crossing 50%', 'exit-crossing 100%'],
    })
  })

  it('keeps the runtime for scroll motion the timelines cannot play the same way', () => {
    for (const [args, reason] of [
      [
        "{ x: [0, 40] }, { range: { element: section, end: 'center center' } }",
        'Alignments to the middle of the viewport keep the runtime.',
      ],
      [
        "{ x: [0, 40] }, { range: [0, 200], execution: 'scheduler' }",
        'execution: "scheduler" asks for the scheduler.',
      ],
      [
        '{ scaleX: [0, 1] }, { range: [0, 200] }',
        'Scales that reach zero stay on the scheduler, as in the runtime.',
      ],
      [
        '{ x: [0, 40] }, { range: [0, height] }',
        'The scroll options are only known at runtime.',
      ],
    ]) {
      const result = compileCallSites(
        `import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'
const motion = createWebRuntime(document)
scrollLinked(motion, document, card, ${args})
`,
        'scroll.js',
      )
      expect(result.compiled, args).toBe(0)
      expect(result.warnings).toEqual([
        `scroll.js:4 scrollLinked(motion) keeps the core: ${reason}`,
      ])
    }
  })
})
