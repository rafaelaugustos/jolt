import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = fileURLToPath(new URL('../../', import.meta.url)),
  capture = root + 'benchmarks/web-interaction-graphs/captures'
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
    recordVideo: { dir: capture, size },
  })
  const page = await context.newPage(),
    errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(`http://127.0.0.1:${process.env.JOLT_INTERACTION_GRAPHS_PORT ?? 4343}`)
  await page.waitForFunction(() => !!window.demo)
  await page.waitForTimeout(900)
  const drag = async (selector, dx, dy, steps, hold = 0, at = 0.5) => {
    const box = await page.locator(selector).boundingBox(),
      x = box.x + box.width * at,
      y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps)
      await page.waitForTimeout(16)
    }
    if (hold) await page.waitForTimeout(hold)
    await page.mouse.up()
  }
  const width = await page.evaluate(
    () => document.querySelector('.track').clientWidth - 76,
  )
  await drag('#card', width * 0.45, 0, 30, 250)
  await page.waitForTimeout(1000)
  await drag('#card', 70, 0, 4)
  await page.waitForTimeout(1200)
  await drag('#card', -width, 0, 30, 250)
  await page.waitForTimeout(1000)
  const button = await page.locator('#button').boundingBox()
  await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(1200)
  await page.mouse.up()
  await page.waitForTimeout(800)
  await drag('#row', 70, 0, 20, 250, 0.3)
  await page.waitForTimeout(1000)
  await drag('#row', 160, 0, 4, 0, 0.3)
  await page.waitForTimeout(2200)
  await drag('#handle', 0, -150, 30, 250)
  await page.waitForTimeout(1200)
  await drag('#handle', 0, 260, 5)
  await page.waitForTimeout(1600)
  const state = await page.evaluate(() => ({
    log: window.demo.log,
    totals: window.demo.totals(),
  }))
  const raw = await page.video().path()
  await context.close()
  assert.deepEqual(errors, [])
  const output = `${root}.local/media/interaction-graphs-chromium.mp4`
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
