import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, firefox, webkit } from '@playwright/test'
import { bundle, identity, rotate, rounds, source, start, trial } from './probe.mjs'
import { assess } from './stats.mjs'

const viewport = { width: 440, height: 680 }
const delays = [50, 100, 300, 500, 1000]
const variants = ['jolt-scroll', 'jolt-gestures']
const scenes = ['sheet', 'carousel', 'header']
const browsers = (process.env.BROWSERS ?? 'chromium,webkit,firefox').split(',')
// Bundle the fixture as the entry so package sideEffects cannot prune it.
const code = await bundle(undefined, 'benchmarks/native-scrolling/page.ts')
const html = readFileSync(
  join(source, 'benchmarks/native-scrolling/index.html'),
  'utf8',
).replace('<script type="module" src="/page.js"></script>', '')
const fixture = identity(html + code)
if (process.argv[2] === '--fingerprint') {
  console.log(JSON.stringify(fixture))
  process.exit(0)
}
const log = start('scroll', {
  viewport,
  delays,
  variants,
  scenes,
  browsers,
  fixture,
  ffmpeg: execFileSync('ffmpeg', ['-version'], { encoding: 'utf8' }).split('\n')[0],
})

// Decode only two strips from each frame. The first crosses the marker, the
// second crosses the scene. Keep a separate high contrast row for each signal.
function decode(frames, scene) {
  const horizontal = scene === 'carousel'
  const crop = horizontal
    ? 'crop=440:2:0:340'
    : 'crop=2:680:' + (scene === 'header' ? 300 : 220) + ':0,transpose=2'
  const raw = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-f',
      'image2pipe',
      '-i',
      '-',
      '-filter_complex',
      '[0:v]split=2[a][b];[a]crop=440:2:0:6,pad=680:2[marker];[b]' +
        crop +
        ',pad=680:2[scene];[marker][scene]vstack',
      '-fps_mode',
      'passthrough',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgb24',
      '-',
    ],
    { input: Buffer.concat(frames.map((f) => f.data)), maxBuffer: 1 << 24 },
  )
  const stride = 680 * 3
  if (raw.length !== frames.length * 4 * stride) throw new Error('Unexpected frame size')
  return frames.map(({ timestamp }, index) => {
    const offset = index * 4 * stride
    let marker = -1
    for (let x = 0; x < 440; x++) {
      if (raw[offset + 3 * x] > 180) {
        marker = x
        break
      }
    }
    const row = offset + 2 * stride
    let first = -1,
      last = -1
    const channel = { sheet: 0, carousel: 1, header: 2 }[scene]
    // Same thresholds and positions as the native-scrolling fixture. JPEG
    // compression and color management can shift the channel values.
    for (let i = 20; i < (horizontal ? 420 : 660); i++) {
      const base = row + 3 * i
      const c = raw[base + channel]
      if (
        c > 170 &&
        c - raw[base + ((channel + 1) % 3)] > 80 &&
        c - raw[base + ((channel + 2) % 3)] > 80
      ) {
        if (first < 0) first = i
        last = i
      }
    }
    // Capture can begin on a blank surface. Count undecodable frames instead
    // of treating a missing stripe as a real position at the origin.
    if (first < 0) return { timestamp, position: null, marker }
    const position = horizontal
      ? 360 - (first > 20 ? first - 20 : last - 20 - 279)
      : scene === 'sheet'
        ? 660 - first
        : last - 19
    return { timestamp, position, marker }
  })
}

async function measure(page, scene, variant, delay) {
  await page.setContent(html)
  await page.addScriptTag({ content: code })
  const execution = await page.evaluate(
    ([scene, variant]) => {
      window.bench.setup(scene, variant)
      return document.getElementById('stage').dataset.execution ?? variant
    },
    [scene, variant],
  )
  await page.waitForTimeout(700)
  await page.evaluate(() => window.bench.idle())
  const frames = []
  await page.screencast.start({
    onFrame: ({ timestamp, data }) => frames.push({ timestamp, data }),
    size: viewport,
    quality: 90,
  })
  const interval = await page.evaluate(async (ms) => {
    // A separate compositor marker distinguishes a stationary target from a
    // capture that produced no fresh images during the long task.
    const probe = document.createElement('div')
    probe.style.cssText =
      'position:absolute;top:0;left:0;width:12px;height:12px;background:#fff'
    document.body.append(probe)
    const marker = probe.animate(
      { transform: ['translateX(0px)', 'translateX(420px)'] },
      { duration: 2000, fill: 'forwards' },
    )
    await marker.ready
    await new Promise((resolve) => setTimeout(resolve, 150))
    return window.bench.goAndBlock(ms)
  }, delay)
  await page.waitForTimeout(1000)
  await page.screencast.stop()
  return { execution, ...assess(scene, decode(frames, scene), interval) }
}

for (const name of browsers) {
  const browser = await { chromium, webkit, firefox }[name].launch()
  try {
    log.append({ browser: name, version: browser.version() })
    for (let round = 0; round < rounds; round++)
      for (const scene of rotate(scenes, round))
        for (const delay of rotate(delays, round))
          for (const variant of rotate(variants, round + delays.indexOf(delay))) {
            const row = await trial(browser, viewport, (page) =>
              measure(page, scene, variant, delay),
            )
            log.append({ browser: name, round, scene, variant, delay, ...row })
            console.log(
              name,
              round,
              scene,
              variant,
              delay,
              row.execution,
              row.coverage,
              row.span,
              row.travel,
            )
          }
  } finally {
    await browser.close()
  }
}
log.finish()
