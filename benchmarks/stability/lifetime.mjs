/** Run against the built package or the working sources. One persistent browser and runtime. */
import { strict as assert } from 'node:assert'
import { setTimeout as sleep } from 'node:timers/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'

const seconds = Number(process.env.JOLT_SOAK_SECONDS ?? 0)
assert(Number.isFinite(seconds) && seconds >= 0)
const base = process.env.JOLT_SOAK_ROOT ?? './src'
const { outputFiles } = await build({
  stdin: {
    contents: `
    import { createWebRuntime } from '${base}/web/public.js'
    import { gestures } from '${base}/web/entries/gestures.js'
    import { bind } from '${base}/web/entries/values.js'
    import { contextOf } from '${base}/web/context.js'
    const original = window.requestAnimationFrame
    let frames = 0
    window.requestAnimationFrame = function (cb) {
      return original.call(window, t => { frames++; cb(t) })
    }
    const runtime = createWebRuntime(document)
    const core = contextOf(runtime).host.core
    let contacts, sample
    const weak = []
    window.mount = async n => {
      const start = performance.now()
      const targets = Array.from({length:n}, () => document.createElement('div'))
      document.body.append(...targets)
      const t0 = performance.now()
      contacts = targets.map(target => gestures(runtime, target, {pan:true, pinch:true}))
      const t1 = performance.now()
      runtime.set(targets,{x:5})
      const t2 = performance.now()
      for (let i = 0; i < n; i++) {
        runtime.observeGeometry(targets[i])
        bind(runtime, targets[i], {y:contacts[i].y})
      }
      const t3 = performance.now()
      const run = runtime.animate(targets, {opacity:[0.5,1]}, {duration:60})
      const t4 = performance.now()
      if (!await run.finished) throw new Error('Animation interrupted')
      sample = targets.map(t=> new WeakRef(t))
      return { createMs: t0-start, gesturesMs: t1-t0, setMs: t2-t1, bindMs:t3-t2, animateMs:t4-t3 }
    }
    window.count = () => frames
    window.drop = async () => {
      const t0 = performance.now()
      document.body.replaceChildren()
      await Promise.resolve()
      const disposed = contacts.filter(c=>c.disposed).length
      contacts = undefined
      weak.push(...sample)
      sample = undefined
      return { disposed, removeMs: performance.now()-t0, surfaces:core.player.surfaces.size, values:core.share.values.size }
    }
    window.collect = () => {
      let live = 0
      for (const ref of weak) if (ref.deref()) weak[live++] = ref
      weak.length = live
      return live
    }
    window.stopTest = () => runtime.dispose()
  `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
})
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setContent('<!doctype html><body></body>')
  await page.addScriptTag({ content: outputFiles[0].text })
  const cdp = await page.context().newCDPSession(page)
  const start = Date.now()
  console.log(
    JSON.stringify({
      browser: browser.version(),
      seconds,
      sha256: createHash('sha256').update(outputFiles[0].contents).digest('hex'),
    }),
  )
  let round = 0
  const problems = []
  do {
    const n = round % 60 === 0 ? 1000 : 50
    const mount = await page.evaluate((n) => window.mount(n), n)
    await sleep(150)
    const before = await page.evaluate(() => window.count())
    await sleep(300)
    const idle = (await page.evaluate(() => window.count())) - before
    const drop = await page.evaluate(() => window.drop())
    await sleep(100)
    await cdp.send('HeapProfiler.collectGarbage')
    await sleep(120)
    await cdp.send('HeapProfiler.collectGarbage')
    const retained = await page.evaluate(() => window.collect())
    const { usedSize } = await cdp.send('Runtime.getHeapUsage')
    const report = {
      round,
      seconds: (Date.now() - start) / 1000,
      n,
      ...mount,
      idle,
      ...drop,
      retained,
      usedSize,
    }
    console.log(JSON.stringify(report))
    if (idle || drop.disposed !== n || drop.values || drop.surfaces) problems.push(report)
    if (Date.now() - start >= seconds * 1000) break
    round++
    await sleep(
      Math.max(0, Math.min(start + round * 10000, start + seconds * 1000) - Date.now()),
    )
  } while (true)
  // Keep weak references across samples. Engines may retain the last paint
  // through a GC cycle. Check again before disposing the persistent runtime.
  await page.evaluate(() => {
    const node = document.createElement('span')
    node.textContent = 'done'
    document.body.append(node)
    node.getBoundingClientRect()
  })
  await sleep(250)
  await cdp.send('HeapProfiler.collectGarbage')
  const remaining = await page.evaluate(() => window.collect())
  console.log(JSON.stringify({ remaining }))
  await page.evaluate(() => window.stopTest())
  assert.equal(remaining, 0)
  assert.deepEqual(errors, [])
  assert.equal(problems.length, 0, JSON.stringify(problems.slice(0, 2)))
} finally {
  await browser.close()
}
