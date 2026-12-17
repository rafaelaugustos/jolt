import { build } from 'esbuild'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../', import.meta.url))
const entries = readdirSync(new URL('../src/web/entries/', import.meta.url))
  .filter((file) => file.endsWith('.ts'))
  .map((file) => file.slice(0, -3))
  .sort()

async function bundled(contents, imported = false) {
  const result = await build({
    stdin: { contents, resolveDir: root, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'neutral',
    metafile: true,
    logLevel: 'silent',
  })
  if (imported) return Object.keys(result.metafile.inputs)
  const inputs = Object.values(result.metafile.outputs)[0].inputs
  return Object.keys(inputs).filter((name) => inputs[name].bytesInOutput > 0)
}

describe('Web feature entries', () => {
  it('keeps every feature out of the core', async () => {
    const modules = await bundled(
      "import { createWebRuntime } from './src/web/public.ts'\ncreateWebRuntime(document).animate(document.body, { x: 1 }, 'gentle')",
    )
    expect(modules.filter((name) => /src\/web\/(features|entries)\//.test(name))).toEqual(
      [],
    )
  })

  it('keeps the full engine out of the core', async () => {
    const modules = await bundled(
      "import { createWebRuntime, sequence } from './src/web/public.ts'\nconst motion = createWebRuntime(document)\nmotion.scope().animate(document.body, { x: 1 }, 'smooth')\nsequence(motion, [])",
    )
    expect(modules).not.toContain('src/web/runtime.ts')
    expect(modules).not.toContain('src/web/engine.ts')
    expect(
      modules.filter((name) => name.startsWith('src/web/interpreter/')),
    ).toHaveLength(3)
  })

  const engine = /^src\/web\/(runtime|engine|value-system|features\/values)\.ts$/
  it('keeps the shared framework bindings on the core, including hover and press', async () => {
    const modules = await bundled("export * from './src/web/frameworks/binding.ts'", true)
    expect(modules.filter((name) => engine.test(name))).toEqual([])
  })

  it.each([
    ['haptics', 'haptics', "haptic(motion,'light')"],
    [
      'gestures',
      'gestures',
      'gestures(motion,document.body,{pan:true,pinch:true,wheel:true})',
    ],
    ['press', 'press', 'press(motion, document.body)'],
    [
      'values',
      'values',
      'const x = motionValue(motion, 0)\nbind(motion, document.body, { x: springValue(motion, x) })\nmotion.animate(x, 1)',
    ],
    [
      'scroll',
      'scroll',
      'scrollValue(motion)\nscrollLinked(motion, document, document.body, { x: [0, 1] }, { range: [0, 1] })',
    ],
  ])('runs %s on the core, without the full engine', async (_, entry, code) => {
    const names = code.match(
      /\b(haptic|gestures|press|bind|motionValue|springValue|scrollValue|scrollLinked)\b/g,
    )
    const modules = await bundled(
      `import { createWebRuntime } from './src/web/public.ts'\nimport { ${[...new Set(names)]} } from './src/web/entries/${entry}.ts'\nconst motion = createWebRuntime(document)\n${code}`,
    )
    expect(modules.filter((name) => engine.test(name))).toEqual([])
  })

  it('keeps the standalone impact dependency graph on the core', async () => {
    const imports = await bundled("export * from './src/web/entries/haptics.ts'", true)
    expect(imports.filter((name) => engine.test(name))).toEqual([])
  })

  it.each(['gestures', 'values', 'spring-value', 'scroll-value', 'scroll-linked'])(
    'keeps the engine out of every module the core %s function imports',
    async (name) => {
      const modules = await bundled(
        `export * from './src/web/functions/${name}.ts'`,
        true,
      )
      expect(modules.filter((module) => engine.test(module))).toEqual([])
    },
  )

  it('keeps one-axis value drag and spring release on the core', async () => {
    const modules = await bundled(`import { createWebRuntime } from './src/web/public.ts'
      import { motionValue } from './src/web/entries/values.ts'
      import { dragValue } from './src/web/entries/value-drag.ts'
      const motion = createWebRuntime(document)
      dragValue(motion, document.body, { value: motionValue(motion, 0), axis: 'x' })`)
    expect(modules.filter((name) => engine.test(name))).toEqual([])
    expect(modules).toContain('src/web/drag.ts')
  })

  it('imports only the types of features into the full engine', async () => {
    const modules = await bundled("export * from './src/web/entries/engine.ts'", true)
    expect(
      modules.filter((name) =>
        /src\/web\/(features\/|functions\/|(drag|press|value|scroll|layout|size|stroke|diagnostics)\.ts$)/.test(
          name,
        ),
      ),
    ).toEqual([])
  })

  it.each(entries)('%s pulls in no other entry', async (entry) => {
    const modules = await bundled(`export * from './src/web/entries/${entry}.ts'`)
    expect(
      modules.filter(
        (name) =>
          name.startsWith('src/web/entries/') && name !== `src/web/entries/${entry}.ts`,
      ),
    ).toEqual([])
  })

  it('keeps drag out of a scroll-linked import', async () => {
    const modules = await bundled(
      "import { scrollLinked } from './src/web/entries/scroll.ts'\nscrollLinked(document, document.body, { opacity: [0, 1] })",
    )
    expect(modules).toContain('src/web/scroll-links.ts')
    expect(
      modules.filter((name) => /^src\/web\/(features\/|functions\/)?drag/.test(name)),
    ).toEqual([])
  })

  it('keeps the engine and gestures out of a sheet on native scrolling', async () => {
    const modules = await bundled(
      "import { createWebRuntime } from './src/web/public.ts'\nimport { bottomSheet } from './src/web/entries/scroll-sheet.ts'\nbottomSheet(createWebRuntime(document), document.body, { host: document.body, handle: document.body, snap: [160] })",
    )
    expect(modules).toContain('src/web/scroll-sheet.ts')
    expect(
      modules.filter((name) =>
        /^src\/web\/(runtime|engine|gestures|bottom-sheet|value|features\/gestures)\.ts$/.test(
          name,
        ),
      ),
    ).toEqual([])
  })

  it('keeps native scrolling and the engine out of a sheet on gestures', async () => {
    const modules = await bundled(
      "import { createWebRuntime } from './src/web/public.ts'\nimport { bottomSheet } from './src/web/entries/gesture-sheet.ts'\nbottomSheet(createWebRuntime(document), document.body, { host: document.body, handle: document.body, snap: [160] })",
    )
    expect(modules).toContain('src/web/bottom-sheet.ts')
    expect(
      modules.filter((name) =>
        /^src\/(web\/(scroll-sheet|scroll-snap|engine|runtime)|core\/scroll-interaction)\.ts$/.test(
          name,
        ),
      ),
    ).toEqual([])
  })

  it('keeps both sheet implementations on the core in auto mode', async () => {
    const modules = await bundled("export * from './src/web/entries/bottom-sheet.ts'")
    expect(modules).toContain('src/web/bottom-sheet.ts')
    expect(modules).toContain('src/web/scroll-sheet.ts')
    expect(modules.filter((name) => engine.test(name))).toEqual([])
  })

  it('exports every entry from the package', () => {
    const manifest = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    )
    for (const entry of entries)
      expect(manifest.exports[`./web/${entry}`]).toEqual({
        types: `./dist/web/entries/${entry}.d.ts`,
        default: `./dist/web/entries/${entry}.js`,
      })
  })
})

it('keeps inspection pull-only and outside production gesture bundles', async () => {
  const production = await bundled(
    "import {gestures} from './src/web/entries/gestures.ts'; gestures(window.runtime,document.body)",
  )
  expect(production).not.toContain('src/web/inspect.ts')
  expect(production).not.toContain('src/web/scroll-binding.ts')
  const dev = await bundled(
    "import {inspect} from './src/web/entries/diagnostics.ts'; console.log(inspect(window.runtime))",
  )
  expect(dev).toContain('src/web/inspect.ts')
  expect(dev).not.toContain('src/web/engine.ts')
  expect(dev).not.toContain('src/web/runtime.ts')
  expect(dev).not.toContain('src/web/gestures.ts')
})
