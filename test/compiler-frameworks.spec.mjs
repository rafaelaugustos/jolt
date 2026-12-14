import { describe, expect, it } from 'vitest'
import { scanJsx, maskJsx } from '../src/compiler/jsx.js'
import { compileReactMotion, compileSolidMotion } from '../src/compiler/frameworks.js'
import { compileSvelteMotion } from '../src/compiler/svelte.js'
import { compileAngularMotion, scanTemplate } from '../src/compiler/angular.js'
import { compileModule } from '../src/compiler/module.js'
import { jolt } from '../src/compiler/vite.js'

const cssImport = (css) => `import "virtual:test/${css.length}.css"`

describe('JSX scanning', () => {
  it('finds opening tags and keeps generics and comparisons as code', () => {
    const source = `const f = <T,>(x: T) => x
const ref = useRef<HTMLDivElement>(null)
if (a < b) go()
const view = (
  <main className="page">
    <h1 ref={ref} data-x='y'>Don't stop {n > 2 ? <b>many</b> : null}</h1>
    {items.map((item, i) => <li key={item} style={{ '--i': i }} {...rest}>{item}</li>)}
    <>text <br /></>
  </main>
)`
    const scan = scanJsx(source)
    expect(scan.tags.map((tag) => tag.name)).toEqual(['main', 'h1', 'b', 'li', 'br'])
    const li = scan.tags[3]
    expect(li.attributes.map((attribute) => attribute.name)).toEqual([
      'key',
      'style',
      '...',
    ])
    const masked = maskJsx(source, scan)
    expect(masked).not.toContain("Don't")
    expect(masked).toContain('useRef<HTMLDivElement>(null)')
    expect(masked.length).toBe(source.length)
  })
})

describe('React', () => {
  const source = `'use client'
import { useRef } from 'react'
import { useAnimate, usePress, useHover, useInView } from '@rafaelaugusto/jolt/web/react'

export function Hero() {
  const title = useRef(null)
  const cta = useRef(null)
  const live = useRef(null)
  useAnimate(title, 'fadeInUp')
  usePress(cta, { scale: 0.94 })
  useHover(cta, [{ scale: 1.05, y: -2 }, 'snappy'])
  const replay = useAnimate(live, 'popIn')
  return (
    <header className="hero">
      <h1 ref={title}>Don't wait</h1>
      <button ref={cta} className={styles.cta} onClick={() => replay('popIn')}>Go</button>
      <p ref={live}>Live</p>
    </header>
  )
}

export function Plans({ x }) {
  const card = useRef(null)
  const moved = useRef(null)
  useInView(card, ['zoomIn', { delay: 40 }])
  useAnimate(moved, { x })
  return <section><article ref={card}>Plan</article><div ref={moved} /></section>
}
`

  it('compiles static hooks to classes and keeps the rest', () => {
    const result = compileReactMotion(source, 'Hero.jsx', { cssImport })
    expect(result.compiled).toBe(4)
    expect(result.warnings).toEqual([])
    expect(result.code).toMatch(/^'use client'\nimport "virtual:test\/\d+\.css"\n/)
    expect(result.code).toMatch(/<h1 className="j[0-9a-z]+" ref=\{title\}>/)
    expect(result.code).toMatch(
      /className=\{\[\(styles\.cta\), "ji[0-9a-z]+"\]\.filter\(Boolean\)\.join\(" "\)\}/,
    )
    expect(result.code).toMatch(/<article className="jv[0-9a-z]+" ref=\{card\}>/)
    expect(result.code).toContain(`const replay = useAnimate(live, 'popIn')`)
    expect(result.code).toContain('useAnimate(moved, { x })')
    expect(result.code).not.toMatch(/use(Press|Hover|InView)\(/)
    expect(result.code).toContain(
      `import { useAnimate } from '@rafaelaugusto/jolt/web/react'`,
    )
    expect(result.code).toContain('inViewFallback')
    expect(result.css).toContain('@keyframes')
  })

  it('explains static hooks it cannot place', () => {
    const result = compileReactMotion(
      `import { useAnimate } from '@rafaelaugusto/jolt/web/react'
function A() {
  const ref = useRef(null)
  useAnimate(ref, 'fadeIn')
  return <Card ref={ref} />
}
function B() {
  const ref = useRef(null)
  useAnimate(ref, 'fadeIn')
  return <div ref={ref} {...props} />
}
function C() {
  const ref = useRef(null)
  useAnimate(ref, { opacity: 0.5 })
  return <div ref={ref} />
}`,
      'A.jsx',
    )
    expect(result.compiled).toBe(0)
    expect(result.warnings).toEqual([
      'A.jsx:4 useAnimate stays at runtime: <Card> is a component; put the ref on an HTML element.',
      'A.jsx:9 useAnimate stays at runtime: Spread props on the element could replace its class.',
      'A.jsx:14 useAnimate stays at runtime: "opacity" starts from the element\'s current value, which is only known at runtime.',
    ])
  })
})

describe('Solid', () => {
  it('compiles static directives and keeps dynamic ones', () => {
    const result = compileSolidMotion(
      `import { animate, press, hover, inView } from '@rafaelaugusto/jolt/web/solid'
export function App() {
  const [x] = createSignal(0)
  return (
    <main>
      <h1 class="title" use:animate={'fadeInUp'}>Hi</h1>
      <button use:press={{ scale: 0.94 }} use:hover={{ y: -2 }}>Go</button>
      <section use:inView={'zoomIn'}>Plans</section>
      <div use:animate={{ x: x() }}>Live</div>
    </main>
  )
}`,
      'App.tsx',
      { cssImport },
    )
    expect(result.compiled).toBe(4)
    expect(result.code).toMatch(/<h1 class="title j[0-9a-z]+">/)
    expect(result.code).toMatch(/<button class="ji[0-9a-z]+">/)
    expect(result.code).toMatch(/<section class="jv[0-9a-z]+">/)
    expect(result.code).toContain('<div use:animate={{ x: x() }}>')
    expect(result.code).toContain(
      `import { animate } from '@rafaelaugusto/jolt/web/solid'`,
    )
  })
})

describe('Svelte', () => {
  it('turns static actions into class directives', async () => {
    const result = await compileSvelteMotion(
      `<script>
  import { animate, press, hover } from '@rafaelaugusto/jolt/web/svelte'
  let x = $state(0)
</script>
<h1 class="title {x}" use:animate={'fadeInUp'}>Hi</h1>
<button use:press use:hover={[{ scale: 1.05 }, 'snappy']}>Go</button>
<div use:animate={{ x }}>Live</div>
<style>h1 { color: red }</style>
`,
      'App.svelte',
      { cssImport },
    )
    expect(result.compiled).toBe(3)
    expect(result.code).toMatch(/<h1 class:j[0-9a-z]+=\{true\} class="title \{x\}">/)
    expect(result.code).toMatch(/<button class:ji[0-9a-z]+=\{true\}>Go/)
    expect(result.code).toContain('<div use:animate={{ x }}>')
    expect(result.code).toMatch(/<script>\nimport "virtual:test\/\d+\.css"\n/)
    expect(result.code).toContain(
      `import { animate } from '@rafaelaugusto/jolt/web/svelte'`,
    )
  })
})

describe('Angular', () => {
  it('reads start tags of a template', () => {
    const elements = scanTemplate(
      `<!-- <x> --><div class="a" [joltAnimate]="'fadeIn'">{{ a < b }}<input disabled/></div>`,
    )
    expect(elements.map((element) => element.name)).toEqual(['div', 'input'])
    expect(elements[0].attributes.map((attribute) => attribute.name)).toEqual([
      'class',
      '[joltAnimate]',
    ])
  })

  it('compiles static inputs in inline templates and drops unused directives', () => {
    const result = compileAngularMotion(
      `import { Component, signal } from '@angular/core'
import { JoltAnimateDirective, JoltPressDirective, JoltHoverDirective } from '@rafaelaugusto/jolt/web/angular'

@Component({
  selector: 'app-root',
  imports: [JoltAnimateDirective, JoltPressDirective, JoltHoverDirective],
  template: \`
    <h1 class="title" [joltAnimate]="'fadeInUp'">Hi</h1>
    <button [joltPress]="{ scale: 0.94 }" [joltHover]="[{ y: -2 }, 'snappy']">Go</button>
    <div [joltAnimate]="{ x: x() }">Live</div>
  \`,
})
export class App {
  x = signal(0)
}`,
      'app.ts',
      { cssImport },
    )
    expect(result.warnings).toEqual([])
    expect(result.compiled).toBe(3)
    expect(result.code).toMatch(/<h1 class="title j[0-9a-z]+">Hi/)
    expect(result.code).toMatch(/<button class="ji[0-9a-z]+">Go/)
    expect(result.code).toContain('imports: [JoltAnimateDirective],')
    expect(result.code).toContain(
      `import { JoltAnimateDirective } from '@rafaelaugusto/jolt/web/angular'`,
    )
    expect(result.code).toContain('<div [joltAnimate]="{ x: x() }">Live</div>')
  })
})

describe('build plugins', () => {
  it('compile every framework in one pass and serve the CSS as a module', async () => {
    const plugin = jolt()
    const warnings = []
    const result = await plugin.transform.call(
      { warn: (warning) => warnings.push(warning) },
      `import { useRef } from 'react'
import { useAnimate } from '@rafaelaugusto/jolt/web/react'
export function Title() {
  const ref = useRef(null)
  useAnimate(ref, 'fadeIn')
  return <h1 ref={ref}>Hi</h1>
}`,
      '/app/src/Title.jsx',
    )
    const id = /import "(virtual:jolt\/[0-9a-z]+\.css)"/.exec(result.code)[1]
    const resolved = plugin.resolveId(id)
    expect(resolved).toMatch(/^\/__jolt\/[0-9a-z]+\.css$/)
    expect(plugin.load(resolved)).toContain('@keyframes')
    expect(warnings).toEqual([])
  })

  it('leaves modules without Jolt bindings alone', async () => {
    expect(await compileModule('export const a = 1', 'a.ts')).toBeUndefined()
  })
})
