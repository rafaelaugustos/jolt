import { chromium } from '@playwright/test'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
// node record.mjs [output folder] [page] [clip name] [JavaScript delay in ms]
const out = process.argv[2] ?? join(root, '.local/media')
const path = process.argv[3] ?? '/landing/'
const name = process.argv[4] ?? 'compile-web'
const delay = process.argv[5] ?? '2500'
const raw = join(root, 'benchmarks/web-compile/results/recording')
rmSync(raw, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const server = spawn(process.execPath, ['benchmarks/web-compile/server.mjs'], {
  cwd: root,
})
await new Promise((resolve, reject) => {
  server.stdout.on('data', (data) => String(data).includes('http://') && resolve())
  server.on('exit', reject)
})

const browser = await chromium.launch()
try {
  const context = await browser.newContext({
    viewport: { width: 960, height: 640 },
    recordVideo: { dir: raw, size: { width: 960, height: 640 } },
  })
  // JavaScript arrives late, so the page runs on its server HTML and CSS first.
  await context.addCookies([
    { name: 'delay', value: delay, url: 'http://127.0.0.1:4319' },
  ])
  const page = await context.newPage()
  await page.goto(`http://127.0.0.1:4319${path}`)
  await page.waitForFunction(
    () => window.hydrated !== undefined || window.ready,
    undefined,
    {
      timeout: 20000,
    },
  )
  await page.waitForTimeout(800)
  if (path === '/sequence/') await page.waitForTimeout(9000)
  else if (path === '/scroll/') {
    await page.mouse.move(20, 400)
    for (let step = 0; step < 64; step++) {
      await page.mouse.wheel(0, 16)
      await page.waitForTimeout(60)
    }
    const scroller = await page.locator('.runtime.scroller').boundingBox()
    await page.mouse.move(scroller.x + 40, scroller.y + 60, { steps: 8 })
    for (let step = 0; step < 30; step++) {
      await page.mouse.wheel(0, 12)
      await page.waitForTimeout(50)
    }
    await page.mouse.move(20, 400, { steps: 8 })
    for (let step = 0; step < 48; step++) {
      await page.mouse.wheel(0, -16)
      await page.waitForTimeout(60)
    }
  } else {
    const button = page.locator('button.primary')
    const box = await button.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 })
    await page.waitForTimeout(700)
    await page.mouse.down()
    await page.waitForTimeout(600)
    await page.mouse.up()
    await page.waitForTimeout(500)
    await page.mouse.move(box.x - 200, box.y + 160, { steps: 12 })
    await page.waitForTimeout(600)
    for (let step = 0; step < 40; step++) {
      await page.mouse.wheel(0, 45)
      await page.waitForTimeout(40)
    }
  }
  await page.waitForTimeout(1200)
  await context.close()
} finally {
  await browser.close()
  server.kill('SIGTERM')
}
const video = readdirSync(raw).find((file) => file.endsWith('.webm'))
execFileSync('ffmpeg', [
  '-y',
  '-v',
  'error',
  '-i',
  join(raw, video),
  '-vf',
  'fps=30,format=yuv420p',
  '-c:v',
  'libx264',
  '-crf',
  '24',
  '-preset',
  'slow',
  '-movflags',
  '+faststart',
  '-an',
  join(out, `${name}.mp4`),
])
console.log(join(out, `${name}.mp4`))
