import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { cpus, loadavg, totalmem } from 'node:os'
import { chromium, firefox, webkit } from '@playwright/test'

const port = Number(process.env.JOLT_NATIVE_SCROLLING_PORT ?? 4332)
const url = `http://127.0.0.1:${port}/`
const runs = Number(process.env.RUNS ?? 3)
const out = process.argv[2]
const only = process.env.BROWSERS?.split(',')
const variants = process.env.VARIANTS?.split(',') ?? [
  'jolt-gestures',
  'jolt-scroll',
  'motion',
  'gsap',
]
const scenes = process.env.SCENES?.split(',') ?? ['sheet', 'carousel', 'header']
const kindsOnly = process.env.SCENARIOS?.split(',')
const blockMs = 2000
const viewport = { width: 440, height: 680 }

const server = spawn(process.execPath, ['benchmarks/native-scrolling/server.mjs'], {
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, JOLT_NATIVE_SCROLLING_PORT: String(port) },
})
await new Promise((resolve, reject) => {
  server.stdout.on('data', (chunk) => String(chunk).includes('http://') && resolve())
  server.on('exit', (code) => reject(new Error(`Server exited with ${code}`)))
})

/**
 * Panel top from the red sheet, track offset from the green slide, or the blue header's
 * bottom edge, per frame. WebKit frames are color managed, so the test is on channel
 * differences.
 */
function position(scene, jpeg) {
  const raw = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-f',
      'image2pipe',
      '-i',
      '-',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-',
    ],
    { input: jpeg, maxBuffer: 1 << 26 },
  )
  const width = viewport.width
  const at = (x, y) => (y * width + x) * 3
  if (scene === 'header') {
    let bottom = 0
    for (let y = 20; y < 660; y++) {
      const i = at(300, y)
      if (raw[i + 2] > 170 && raw[i + 2] - raw[i] > 80 && raw[i + 2] - raw[i + 1] > 80)
        bottom = y - 20 + 1
      else if (bottom) break
    }
    return bottom
  }
  if (scene === 'sheet') {
    for (let y = 20; y < 660; y++) {
      const i = at(220, y)
      if (raw[i] > 170 && raw[i] - raw[i + 1] > 80 && raw[i] - raw[i + 2] > 80)
        return 640 - (y - 20)
    }
    return 0
  }
  let first = -1,
    last = -1
  for (let x = 20; x < 420; x++) {
    const i = at(x, 340)
    if (raw[i + 1] > 170 && raw[i + 1] - raw[i] > 80 && raw[i + 1] - raw[i + 2] > 80) {
      if (first < 0) first = x
      last = x
    }
  }
  if (first < 0) return null
  const left = first > 20 ? first - 20 : last - 20 - 279
  return 360 - left
}

function analyse(scene, frames, window) {
  const series = frames
    .map((frame) => ({ t: frame.t, v: position(scene, frame.data) }))
    .filter((frame) => frame.v !== null)
  const initial = series[0].v,
    final = series.at(-1).v
  const before = (t) => series.filter((frame) => frame.t <= t).at(-1) ?? series[0]
  const from = before(window.from),
    to = before(window.to)
  const inside = series.filter((frame) => frame.t > window.from && frame.t <= window.to)
  let moving = 0,
    previous = from.v,
    gap = 0,
    last = window.from
  const arrived = series.find(
    (frame) => frame.t >= window.from && Math.abs(frame.v - final) <= 2,
  )
  for (const frame of inside) {
    if (Math.abs(frame.v - previous) >= 1) {
      moving++
      if (!arrived || frame.t <= arrived.t) gap = Math.max(gap, frame.t - last)
      last = frame.t
    }
    previous = frame.v
  }
  if (!arrived || arrived.t > window.to) gap = Math.max(gap, window.to - last)
  const total = Math.abs(final - initial)
  if (process.env.DEBUG)
    console.log(
      JSON.stringify({
        window: [0, window.to - window.from],
        series: series.map((frame) => [Math.round(frame.t - window.from), frame.v]),
      }),
    )
  return {
    initial,
    final,
    total,
    atBlockStart: from.v,
    atBlockEnd: to.v,
    shareDuringBlock: total ? Math.abs(to.v - from.v) / total : 0,
    movingFramesDuringBlock: moving,
    framesDuringBlock: inside.length,
    restedBeforeBlockEnded: Math.abs(to.v - final) <= 2,
    longestStillDuringMotion: Math.round(gap),
  }
}

async function record(page, scene, act) {
  const frames = []
  await page.screencast.start({
    onFrame: ({ data, timestamp }) => frames.push({ t: timestamp, data }),
    size: viewport,
    quality: 90,
  })
  await page.waitForTimeout(300)
  const window = await act()
  await page.waitForTimeout(1500)
  await page.screencast.stop()
  return { frames: frames.length, ...analyse(scene, frames, window) }
}

const scenarios = {
  async program(page, scene) {
    return record(page, scene, () =>
      page.evaluate((ms) => window.bench.goAndBlock(ms), blockMs),
    )
  },
  async touch(page, scene, context) {
    const cdp = await context.newCDPSession(page)
    return record(page, scene, async () => {
      const blocked = page.evaluate((ms) => window.bench.blockAfter(120, ms), blockMs)
      await cdp.send('Input.synthesizeScrollGesture', {
        x: scene === 'carousel' ? 340 : 220,
        y: scene === 'sheet' ? 545 : scene === 'header' ? 500 : 340,
        xDistance: scene === 'carousel' ? -260 : 0,
        yDistance: scene === 'carousel' ? 0 : -300,
        speed: 1500,
        gestureSourceType: 'touch',
        preventFling: false,
      })
      return blocked
    })
  },
  async wheel(page, scene) {
    return record(page, scene, async () => {
      await page.mouse.move(220, scene === 'sheet' ? 545 : scene === 'header' ? 500 : 340)
      const blocked = page.evaluate((ms) => window.bench.blockAfter(40, ms), blockMs)
      await page.mouse.wheel(
        scene === 'carousel' ? 160 : 0,
        scene === 'carousel' ? 0 : 300,
      )
      return blocked
    })
  },
}

const plan = [
  ['chromium', chromium, ['program', 'touch', 'wheel']],
  ['webkit', webkit, ['program', 'wheel']],
  ['firefox', firefox, ['program']],
].filter(([name]) => !only || only.includes(name))

const results = []
const versions = {}
const load = { start: loadavg() }
try {
  for (const [name, type, kinds] of plan) {
    const browser = await type.launch()
    versions[name] = browser.version()
    for (const kind of kinds.filter((kind) => !kindsOnly || kindsOnly.includes(kind)))
      for (const scene of scenes)
        for (const variant of variants) {
          if (kind === 'wheel' && variant !== 'jolt-scroll' && scene !== 'header')
            continue
          for (let run = 0; run < runs; run++) {
            const context = await browser.newContext({
              viewport,
              deviceScaleFactor: 1,
              hasTouch: kind === 'touch',
            })
            const page = await context.newPage()
            await page.goto(url)
            await page.evaluate(
              ([scene, variant]) => window.bench.setup(scene, variant),
              [scene, variant],
            )
            await page.waitForTimeout(900)
            await page.evaluate(() => window.bench.idle())
            const result = await scenarios[kind](page, scene, context)
            results.push({
              browser: name,
              scenario: kind,
              scene,
              variant,
              run,
              ...result,
            })
            console.log(
              [name, kind, scene, variant, run]
                .concat(
                  [
                    'shareDuringBlock',
                    'movingFramesDuringBlock',
                    'restedBeforeBlockEnded',
                    'longestStillDuringMotion',
                    'total',
                  ].map((key) =>
                    key === 'shareDuringBlock' ? result[key].toFixed(2) : result[key],
                  ),
                )
                .join('\t'),
            )
            await context.close()
          }
        }
    await browser.close()
  }
} finally {
  server.kill()
}
load.end = loadavg()
const machine = {
  cpu: cpus()[0]?.model,
  cores: cpus().length,
  memory: `${Math.round(totalmem() / 2 ** 30)} GB`,
  os: execFileSync('sw_vers', ['-productVersion']).toString().trim(),
  node: process.version,
  playwright: (await import('@playwright/test/package.json', { with: { type: 'json' } }))
    .default.version,
}
if (out) {
  mkdirSync(out, { recursive: true })
  writeFileSync(
    `${out}/results.json`,
    JSON.stringify(
      { date: new Date().toISOString(), machine, versions, load, blockMs, results },
      null,
      2,
    ) + '\n',
  )
}
console.log(JSON.stringify({ machine, versions, load }))
