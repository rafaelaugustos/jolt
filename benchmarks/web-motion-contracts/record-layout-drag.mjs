import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { build } from 'esbuild'

const root = resolve(import.meta.dirname, '../..')
const directory = resolve(root, '.local/interaction-media/web-board')
mkdirSync(resolve(root, '.local/media'), { recursive: true })
mkdirSync(directory, { recursive: true })
const { outputFiles } = await build({
  entryPoints: [resolve(import.meta.dirname, 'fixture.ts')],
  bundle: true,
  format: 'iife',
  write: false,
  define: { 'process.env.NODE_ENV': '"production"' },
})
const html = readFileSync(resolve(import.meta.dirname, 'index.html'), 'utf8').replace(
  '<script type="module" src="/fixture.js"></script>',
  '',
)
const browser = await chromium.launch()
try {
  const size = { width: 720, height: 630 }
  const page = await browser.newPage({
    viewport: size,
    recordVideo: { dir: directory, size },
  })
  await page.setContent(html)
  await page.addScriptTag({ content: outputFiles[0].text })
  await page.evaluate(async () => {
    await window.demo.setup('regression')
    window.board = window.demo.layoutHandoff()
    // Indicate the real pointer delivered by Playwright in the recording.
    const cursor = document.createElement('i')
    cursor.style.cssText =
      'position:fixed;width:18px;height:18px;left:-50px;top:-50px;border:2px solid white;border-radius:50%;margin:-9px;z-index:10;pointer-events:none'
    document.body.append(cursor)
    for (const type of ['pointerdown', 'pointerup', 'pointermove'])
      document.addEventListener(
        type,
        (event) => {
          cursor.style.left = event.clientX + 'px'
          cursor.style.top = event.clientY + 'px'
          cursor.style.background = event.buttons ? '#f7aa62' : '#4a647885'
        },
        true,
      )
  })
  await page.waitForTimeout(600)
  await page.locator('#arrange').click()
  await page.waitForFunction(
    () =>
      new DOMMatrix(getComputedStyle(document.querySelector('#backlog')).transform).m42 <
      -25,
  )
  const card = await page.locator('#build').boundingBox()
  const dest = await page.locator('#ready').boundingBox()
  assert(card && dest)
  const start = { x: card.x + card.width / 2, y: card.y + card.height / 2 + 3 }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  for (let step = 1; step <= 26; step++) {
    await page.mouse.move(
      start.x + ((dest.x + dest.width / 2 - start.x) * step) / 26,
      start.y + (72 * step) / 26,
    )
    await page.waitForTimeout(24)
  }
  await page.mouse.up()
  await page.waitForFunction(
    () => window.board.commits === 1 && document.querySelector('#ready #build'),
  )
  await page.waitForTimeout(800)
  await page.close()
  const video = await page.video().path()
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    video,
    '-an',
    '-vf',
    'fps=30',
    '-c:v',
    'libx264',
    '-crf',
    '20',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    resolve(root, '.local/media/layout-drag-web.mp4'),
  ])
} finally {
  await browser.close()
}
