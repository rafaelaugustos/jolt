import { chromium } from '@playwright/test'
import { bundle, identity, rotate, rounds, start, trial } from './probe.mjs'

// One standalone browser entry per library. Each uses its normal DOM API. The
// direct CSS fixture ships its keyframes in JS to make the byte boundary explicit.
const entries = {
  css: `
    const style=document.createElement('style')
    style.textContent='@keyframes move{from{transform:translateX(0)}to{transform:translateX(120px)}}'
    document.head.append(style)
    window.play=nodes=>{for(const node of nodes) node.style.animation='move 600ms linear forwards'}
  `,
  waapi: `
    window.play=nodes=>{for(const node of nodes)
      node.animate({transform:['translateX(0px)','translateX(120px)']},{duration:600,easing:'linear',fill:'forwards'})}
  `,
  jolt: `
    import {createWebRuntime} from './src/web/public.ts'
    const motion=createWebRuntime(document)
    window.play=nodes=>motion.animate(nodes,{x:[0,120]},{duration:600,ease:'linear'})
  `,
  motion: `
    import {animate} from 'motion'
    window.play=nodes=>animate(nodes,{transform:['translateX(0px)','translateX(120px)']},{duration:0.6,ease:'linear'})
  `,
  gsap: `
    import {gsap} from 'gsap'
    window.play=nodes=>gsap.to(nodes,{x:120,duration:0.6,ease:'none'})
  `,
  anime: `
    import {animate} from 'animejs'
    window.play=nodes=>animate(nodes,{x:120,duration:600,ease:'linear'})
  `,
}
const viewport = { width: 900, height: 650 }
const sizes = [1, 10, 100, 500, 1000, 'filter']
const duration = 600
const codes = {},
  fixtures = {}
for (const [name, contents] of Object.entries(entries)) {
  codes[name] = await bundle(contents)
  fixtures[name] = identity(codes[name])
}
if (process.argv[2] === '--fingerprint') {
  console.log(JSON.stringify(fixtures))
  process.exit(0)
}

async function setup({ size, duration }) {
  const now = () => performance.now()
  const button = document.createElement('button')
  button.textContent = 'Open'
  button.style.cssText = 'position:absolute;top:0;left:0;width:70px;height:36px'
  const main = document.createElement('main')
  main.style.cssText =
    'display:grid;grid-template-columns:repeat(40,18px);grid-auto-rows:20px;margin-top:60px'
  document.body.append(button, main)
  const filter = size === 'filter'
  const rows = filter
    ? Array.from({ length: 10000 }, (_, id) => ({
        id,
        name: 'Record ' + id,
        status: id % 10 ? 'closed' : 'open',
      }))
    : []
  const list = document.createElement('table')
  const render = (records) => {
    list.innerHTML = records
      .map(
        (record) => '<tr><td>' + record.name + '</td><td>' + record.status + '</td></tr>',
      )
      .join('')
  }
  if (filter) {
    list.style.cssText = 'position:absolute;top:60px;left:10px'
    render(rows.slice(0, 1000))
    document.body.append(list)
  }
  const nodes = Array.from({ length: filter ? 1 : size }, () => {
    const element = document.createElement(filter ? 'dialog' : 'div')
    element.style.cssText = filter
      ? 'width:260px;height:200px;background:teal'
      : 'width:12px;height:12px;background:teal'
    main.append(element)
    return element
  })
  // Probe callbacks bypass the counter. Count actual callback invocations so
  // cancelling a request does not register as work.
  const raf = requestAnimationFrame.bind(window)
  let calls = 0
  window.requestAnimationFrame = (callback) =>
    raf((t) => {
      calls++
      callback.call(window, t)
    })
  const rectX = (node) => {
    const matrix = getComputedStyle(node).transform
    return matrix === 'none' ? 0 : new DOMMatrixReadOnly(matrix).m41
  }
  const idle = []
  let then = await new Promise(raf)
  for (let i = 0; i < 12; i++) {
    const t = await new Promise(raf)
    idle.push(t - then)
    then = t
  }
  idle.sort((a, b) => a - b)
  window.done = new Promise((resolve, reject) => {
    button.onclick = (event) => {
      const start = now()
      const record = { cadence: idle[6], dispatch: start - event.timeStamp, gaps: [] }
      if (filter) nodes[0].showModal()
      const before = now()
      window.play(nodes)
      record.schedule = now() - before
      if (filter)
        setTimeout(() => {
          const t = now()
          const filtered = rows
            .filter((row) => row.status === 'open')
            .sort((a, b) => b.id - a.id)
          render(filtered)
          record.filter = now() - t
          if (filtered.length !== 1000 || list.rows.length !== 1000)
            reject(new Error('Incorrect filter'))
        }, 120)
      let previous
      const sample = () => {
        const t = now()
        if (previous !== undefined) record.gaps.push(t - previous)
        else record.firstCallback = t - start
        previous = t
        if (record.first === undefined && rectX(nodes[0]) >= 0.5)
          record.first = now() - event.timeStamp
        if (t - start < duration) raf(sample)
      }
      raf(sample)
      setTimeout(() => {
        const active = calls
        const idleStart = now()
        setTimeout(() => {
          record.idleCallbacks = calls - active
          record.idleMs = now() - idleStart
          record.callbacks = active
          if (
            record.first === undefined ||
            !record.gaps.length ||
            !nodes.every((node) => Math.abs(rectX(node) - 120) < 0.5)
          )
            reject(new Error('Missing movement or wrong endpoint'))
          else resolve(record)
        }, 250)
      }, duration + 200)
    }
  })
}

const roundMs = (n) => Math.round(n * 100) / 100
async function measure(page, size, code) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const heap = async () => (await cdp.send('Runtime.getHeapUsage')).usedSize
  const collect = () => cdp.send('HeapProfiler.collectGarbage')
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]),
    )
  await page.evaluate(setup, { size, duration })
  await collect()
  const baseline = await heap()
  const startup = await page.evaluate((source) => {
    const t = performance.now()
    ;(0, eval)(source)
    return performance.now() - t
  }, code)
  const before = await metrics()
  await page.mouse.click(24, 16)
  await page.waitForTimeout(250)
  const activeBytes = (await heap()) - baseline
  const row = await page.evaluate(() => window.done)
  const after = await metrics()
  await collect()
  const retainedBytes = (await heap()) - baseline
  const elapsed = (key) => (after[key] - before[key]) * 1000
  const data = {
    ...row,
    startup,
    activeBytes,
    retainedBytes,
    taskMs: elapsed('TaskDuration'),
    threadMs: elapsed('ThreadTime'),
    sampleMs: elapsed('Timestamp'),
  }
  for (const [key, value] of Object.entries(data))
    data[key] = Array.isArray(value) ? value.map(roundMs) : roundMs(value)
  return data
}

const browser = await chromium.launch()
try {
  const log = start('animate', {
    browser: 'chromium',
    version: browser.version(),
    viewport,
    duration,
    sizes,
    fixtures,
  })
  for (let round = 0; round < rounds; round++)
    for (const size of rotate(sizes, round))
      for (const name of rotate(Object.keys(entries), round + sizes.indexOf(size))) {
        const row = await trial(browser, viewport, (page) =>
          measure(page, size, codes[name]),
        )
        log.append({ round, size, name, ...row })
        console.log(
          round,
          size,
          name,
          row.schedule,
          row.first,
          row.taskMs,
          row.threadMs,
          row.idleCallbacks,
        )
      }
  log.finish()
} finally {
  await browser.close()
}
