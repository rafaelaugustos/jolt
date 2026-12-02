import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = fileURLToPath(new URL('../../', import.meta.url))
const captures = fileURLToPath(new URL('./captures/', import.meta.url))
mkdirSync(captures, { recursive: true })
mkdirSync(`${root}.local/media`, { recursive: true })
const server = spawn(process.execPath, ['benchmarks/web-runtime/server.mjs'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (data) => {
      if (String(data).includes('http://127.0.0.1:4282')) resolve()
    })
    server.once('error', reject)
    server.once('exit', (code) => reject(new Error(`Fixture server exited: ${code}`)))
  })
  browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: 920, height: 640 },
    recordVideo: { dir: captures, size: { width: 920, height: 640 } },
  })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto('http://127.0.0.1:4282/loops')
  await page.locator('#badge').waitFor()
  const pose = () =>
    page.evaluate(() =>
      ['#badge', '#float', '#marquee'].map((selector) => {
        const style = getComputedStyle(document.querySelector(selector))
        const m = new DOMMatrix(style.transform)
        return [m.a, m.e, m.f, Number(style.opacity)].map((n) => Number(n.toFixed(3)))
      }),
    )
  await page.waitForTimeout(700)
  await page.click('#startLoops')
  await page.waitForTimeout(6200)
  const running = [await pose()]
  await page.waitForTimeout(300)
  running.push(await pose())
  assert.notDeepEqual(running[0], running[1])
  await page.click('#pauseLoops')
  const held = await pose()
  await page.waitForTimeout(1500)
  assert.deepEqual(await pose(), held)
  await page.click('#playLoops')
  await page.waitForTimeout(4200)
  assert.notDeepEqual(await pose(), held)
  await page.click('#stopLoops')
  await page.waitForTimeout(1100)
  assert.deepEqual(await pose(), [
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
  ])
  assert.deepEqual(errors, [])
  const video = page.video()
  await context.close()
  const raw = `${captures}/web-endless-repeat-chromium.webm`
  await video.saveAs(raw)
  const output = `${root}.local/media/web-endless-repeat-chromium.mp4`
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      raw,
      '-an',
      '-vf',
      'fps=30',
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '24',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      output,
    ],
    { stdio: 'pipe' },
  )
  execFileSync('ffmpeg', ['-v', 'error', '-i', output, '-f', 'null', '-'], {
    stdio: 'pipe',
  })
  console.log(JSON.stringify({ output, browser: browser.version() }))
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
