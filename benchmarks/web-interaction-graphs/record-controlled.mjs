import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = fileURLToPath(new URL('../../', import.meta.url)),
  capture = root + 'benchmarks/web-interaction-graphs/captures-controlled',
  port = process.env.JOLT_INTERACTION_GRAPHS_PORT ?? 4343
mkdirSync(capture, { recursive: true })
mkdirSync(`${root}.local/media`, { recursive: true })
const server = spawn(process.execPath, ['benchmarks/web-interaction-graphs/server.mjs'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
})
await new Promise((resolve, reject) => {
  server.stdout.once('data', resolve)
  server.once('exit', (code) => reject(new Error(`Fixture exited ${code}`)))
})
const browser = await chromium.launch()
try {
  const size = { width: 460, height: 900 }
  const context = await browser.newContext({
    viewport: size,
    hasTouch: true,
    recordVideo: { dir: capture, size },
  })
  const page = await context.newPage(),
    errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(`http://127.0.0.1:${port}`)
  await page.waitForFunction(() => !!window.demo)
  await page.evaluate(() =>
    document
      .querySelector('#pager')
      .closest('main')
      .querySelectorAll('h2')[4]
      .scrollIntoView(),
  )
  await page.waitForTimeout(900)
  const box = async (selector) => page.locator(selector).boundingBox()
  const drag = async (selector, dx, dy, at = 0.5, fy = 0.5, steps = 24, hold = 250) => {
    const area = await box(selector),
      x = area.x + area.width * at,
      y = area.y + area.height * fy
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.waitForTimeout(120)
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps)
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(hold)
    await page.mouse.up()
  }
  const width = await page.evaluate(() => window.demo.pagerWidth)
  await page.click('#next')
  await page.waitForTimeout(1000)
  await page.click('#next')
  await page.waitForTimeout(1300)
  await drag('#pager', -width * 0.6, 0, 0.85, 0.3)
  await page.waitForTimeout(1300)
  await page.click('#previous')
  await page.waitForTimeout(1300)
  await page.check('#lock')
  await page.waitForTimeout(500)
  await drag('#pager', -width * 0.6, 0, 0.85, 0.3)
  await page.waitForTimeout(1500)
  await page.uncheck('#lock')
  await page.waitForTimeout(500)
  await drag('button[data-month="July"]', -width * 0.55, 0)
  await page.waitForTimeout(1300)
  await page.click('button[data-month="August"]')
  await page.waitForTimeout(700)
  await drag('#chip', 0, 50, 0.5, 0.5, 16, 150)
  await page.waitForTimeout(1000)
  const session = await context.newCDPSession(page)
  const frame = await box('#frame')
  const center = { x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 }
  const twoFingers = async (radius, scale, degrees) => {
    const point = (id, angle, r, sign) => ({
      id,
      x: center.x + sign * Math.cos(angle) * r,
      y: center.y + sign * Math.sin(angle) * r,
      radiusX: 4,
      radiusY: 4,
      force: 1,
    })
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [point(1, 0, radius, -1), point(2, 0, radius, 1)],
    })
    for (let i = 1; i <= 40; i++) {
      const t = i / 40,
        angle = (t * degrees * Math.PI) / 180,
        r = radius * (1 + (scale - 1) * t)
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [point(1, angle, r, -1), point(2, angle, r, 1)],
      })
      await page.waitForTimeout(30)
    }
    await page.waitForTimeout(300)
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await twoFingers(40, 2, 80)
  await page.waitForTimeout(1600)
  await drag('#frame', 70, 30, 0.3, 0.4, 24, 300)
  await page.waitForTimeout(1200)
  await twoFingers(80, 0.5, -80)
  await page.waitForTimeout(1600)
  const compare = await box('#compare')
  await page.mouse.click(compare.x + compare.width * 0.25, compare.y + compare.height / 2)
  await page.waitForTimeout(1000)
  await drag('#compare', width * 0.45, 0, 0.3, 0.5, 24, 300)
  await page.waitForTimeout(1500)
  const state = await page.evaluate(() => ({
    log: window.demo.log,
    clicks: window.demo.clicks,
    totals: window.demo.totals(),
  }))
  const raw = await page.video().path()
  await context.close()
  assert.deepEqual(errors, [])
  const output = `${root}.local/media/controlled-graphs-chromium.mp4`
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    raw,
    '-vf',
    'fps=30,scale=460:-2',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '25',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-an',
    output,
  ])
  execFileSync('ffmpeg', ['-v', 'error', '-i', output, '-f', 'null', '-'])
  writeFileSync(
    `${capture}/report.json`,
    JSON.stringify({ browser: browser.version(), state }, null, 2),
  )
  console.log(JSON.stringify(state))
} finally {
  await browser.close()
  server.kill('SIGTERM')
}
