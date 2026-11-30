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
  const size = { width: 800, height: 630 }
  const page = await browser.newPage({
    viewport: size,
    recordVideo: { dir: directory, size },
  })
  await page.setContent(html)
  await page.addScriptTag({ content: outputFiles[0].text })
  await page.evaluate(async () => {
    await window.demo.setup('regression')
    window.board = window.demo.layoutHandoff()
    document.querySelector('main').style.cssText = 'width:100%;margin:0'

    // Keep the lifted source visible as it crosses the destination column.
    document.querySelector('#backlog').style.zIndex = '1'
    const stage = document.querySelector('#stage')
    stage.style.width = '720px'
    document.querySelector('#intro').textContent =
      'Hold the release candidate while the board changes width.'
    const resize = document.createElement('button')
    resize.textContent = 'Resize board (R)'
    document.querySelector('#arrange').replaceWith(resize)
    const indicator = document.createElement('span')
    indicator.style.cssText = 'margin-left:18px;color:#dbe7fa'
    indicator.textContent = 'Board width · 720 px'
    resize.after(indicator)
    let lastWidth = 720
    resize.onclick = () => {
      stage.style.width = stage.offsetWidth === 720 ? '640px' : '720px'
    }
    document.addEventListener('keydown', (event) => {
      if (event.key.toLowerCase() === 'r') resize.click()
    })
    new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width
      if (width === lastWidth) return
      lastWidth = width
      indicator.textContent = `Board width · ${width} px`
      const card = document.querySelector('#build')
      const before = card.getBoundingClientRect()
      window.board.arrange()
      if (window.board.zones.dragging) {
        const after = card.getBoundingClientRect()
        window.resizeDrift = Math.hypot(after.x - before.x, after.y - before.y)
      }
      document.querySelector('#status').textContent = window.board.zones.dragging
        ? 'Pointer held · columns returning'
        : 'Columns moving'
    }).observe(stage)
    window.pointerMoves = 0
    // Indicate the real pointer delivered by Playwright in the recording.
    const cursor = document.createElement('i')
    cursor.style.cssText =
      'position:fixed;width:18px;height:18px;left:-50px;top:-50px;border:2px solid white;border-radius:50%;margin:-9px;z-index:10;pointer-events:none'
    document.body.append(cursor)
    for (const type of ['pointerdown', 'pointerup', 'pointermove'])
      document.addEventListener(
        type,
        (event) => {
          if (event.type === 'pointermove') window.pointerMoves++
          cursor.style.left = event.clientX + 'px'
          cursor.style.top = event.clientY + 'px'
          cursor.style.background = event.buttons ? '#f7aa62' : '#4a647885'
        },
        true,
      )
  })
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'Resize board (R)' }).click()
  await page.waitForFunction(() => {
    const offset = new DOMMatrix(
      getComputedStyle(document.querySelector('#backlog')).transform,
    ).m42
    return offset < -35 && offset > -70
  })
  const card = page.locator('#build')
  const ready = page.locator('#ready')
  const initial = await card.boundingBox()
  assert(initial)
  const start = { x: initial.x + initial.width / 2, y: initial.y + initial.height / 2 }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.waitForFunction(() => window.board.zones.dragging)
  const hold = start
  await page.waitForTimeout(180)
  // Sample the rendered card and target throughout a real resize without moving the pointer.
  await page.evaluate(() => {
    const card = document.querySelector('#build')
    const target = document.querySelector('#ready')
    const initial = card.getBoundingClientRect()
    const y = target.getBoundingClientRect().y
    const moves = window.pointerMoves
    let heldThroughout = window.board.zones.dragging
    window.heldTrace = new Promise((resolve) => {
      let maxDrift = 0
      let siblingTravel = 0
      const start = performance.now()
      function sample(now) {
        heldThroughout &&= window.board.zones.dragging
        const rect = card.getBoundingClientRect()
        maxDrift = Math.max(maxDrift, Math.hypot(rect.x - initial.x, rect.y - initial.y))
        siblingTravel = Math.max(
          siblingTravel,
          Math.abs(target.getBoundingClientRect().y - y),
        )
        if (now - start < 1250) requestAnimationFrame(sample)
        else
          resolve({
            maxDrift,
            siblingTravel,
            pointerMoves: window.pointerMoves - moves,
            heldThroughout,
            resizeDrift: window.resizeDrift,
          })
      }
      requestAnimationFrame(sample)
    })
  })
  await page.keyboard.press('r')
  const trace = await page.evaluate(() => window.heldTrace)
  console.log('Stationary pointer on second resize', trace)
  assert.equal(trace.pointerMoves, 0)
  assert.equal(trace.heldThroughout, true)
  assert(
    trace.resizeDrift < 1,
    `The resize moved the held card ${trace.resizeDrift} CSS px`,
  )
  assert(trace.maxDrift < 1, `The held card moved ${trace.maxDrift} CSS px`)
  assert(trace.siblingTravel > 20, `Ready travelled only ${trace.siblingTravel} CSS px`)
  const held = await card.boundingBox()
  const destination = await ready.boundingBox()
  assert(held && destination)
  const to = {
    x: hold.x + destination.x + destination.width / 2 - held.x - held.width / 2,
    y: hold.y + destination.y + destination.height / 2 - held.y - held.height / 2,
  }
  for (let step = 1; step <= 18; step++) {
    await page.mouse.move(
      hold.x + ((to.x - hold.x) * step) / 18,
      hold.y + ((to.y - hold.y) * step) / 18,
    )
    await page.waitForTimeout(25)
  }
  await page.mouse.up()
  await page.waitForFunction(
    () => window.board.commits === 1 && document.querySelector('#ready #build'),
  )
  await page.waitForTimeout(800)
  const accepted = await card.boundingBox()
  const target = await ready.boundingBox()
  assert(accepted && target)
  assert(accepted.x >= target.x && accepted.x + accepted.width <= target.x + target.width)
  assert(
    accepted.y >= target.y && accepted.y + accepted.height <= target.y + target.height,
  )
  assert.equal(await page.evaluate(() => window.board.commits), 1)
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
    resolve(root, '.local/media/layout-drag-retarget-web.mp4'),
  ])
} finally {
  await browser.close()
}
