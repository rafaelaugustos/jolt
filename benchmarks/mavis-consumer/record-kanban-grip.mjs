import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { webkit } from 'playwright'

// Use a built Mavis adoption catalog from web.mjs with the Jolt candidate installed.
const catalog = new URL('/playground/#/preview/kanban?lang=en', process.argv[2])
const root = resolve(import.meta.dirname, '../..')
const artifacts = resolve(root, '.local/interaction-media/grip-webkit')
const output = resolve(root, '.local/media')
mkdirSync(artifacts, { recursive: true })
mkdirSync(output, { recursive: true })
const size = { width: 1440, height: 780 }
const browser = await webkit.launch()
try {
  const page = await browser.newPage({
    viewport: size,
    recordVideo: { dir: artifacts, size },
  })
  const started = Date.now()
  await page.goto(catalog.href)
  const grip = page.locator('[data-kanban-handle="web"]')
  const destination = page.locator('[data-kanban-column="done"]')
  await grip.waitFor()
  await page.evaluate(() => document.fonts.ready)
  const settle = async (direction) => {
    await page.waitForFunction((dir) => {
      const board = document.querySelector('[data-kanban-column="making"]').parentElement
      return (
        getComputedStyle(board).flexDirection === dir &&
        !board.getAnimations({ subtree: true }).length
      )
    }, direction)
  }
  await settle('row')
  const rect = await grip.boundingBox()
  assert(rect)
  const contact = {
    x: Math.round(rect.x + rect.width / 2),
    y: Math.round(rect.y + rect.height / 2 + 15),
  }
  await page.evaluate(() => {
    const readout = document.createElement('aside')
    readout.style.cssText =
      'position:fixed;bottom:20px;left:24px;z-index:2147483646;background:#181f2e;color:#fff;padding:15px 20px;border-radius:9px;font:21px system-ui;box-shadow:0 3px 18px #0002;pointer-events:none'
    readout.textContent = 'WebKit · Waiting for contact on the moving grip'
    const marker = document.createElement('i')
    marker.style.cssText =
      'display:none;position:fixed;width:16px;height:16px;margin:-8px;border-radius:50%;background:#f78b2c;outline:2px solid white;box-shadow:0 0 0 3px #784211;pointer-events:none;z-index:2147483647'
    document.body.append(readout, marker)
    const grip = document.querySelector('[data-kanban-handle="web"]')
    const column = grip.closest('[data-kanban-column]')
    function pose() {
      const { x, y, width, height } = grip.getBoundingClientRect()
      const matrix = new DOMMatrix(getComputedStyle(column).transform)
      return {
        x: x + width / 2,
        y: y + height / 2,
        columnX: matrix.e,
        columnY: matrix.f,
      }
    }
    // Observe both sides of the same trusted pointerdown; the marker never handles input.
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!e.isTrusted || !e.composedPath().includes(grip)) return
        window.grab = { before: pose(), x: e.clientX, y: e.clientY }
        marker.style.display = 'block'
        marker.style.left = e.clientX + 'px'
        marker.style.top = e.clientY + 'px'
      },
      true,
    )
    document.addEventListener('pointerdown', () => {
      if (!window.grab) return
      const after = pose(),
        before = window.grab.before
      const drift = Math.hypot(after.x - before.x, after.y - before.y)
      const columnDrift = Math.hypot(
        after.columnX - before.columnX,
        after.columnY - before.columnY,
      )
      Object.assign(window.grab, { drift, columnDrift, after })
      readout.textContent = `Column offset at contact · ${Math.abs(before.columnY).toFixed(1)} px     |     Grip shift on contact · ${drift.toFixed(2)} px`
      requestAnimationFrame(() => {
        const next = pose()
        window.grab.nextDrift = Math.hypot(next.x - before.x, next.y - before.y)
      })
    })
    document.addEventListener(
      'pointermove',
      (e) => {
        if (!window.grab || !e.isTrusted) return
        marker.style.left = e.clientX + 'px'
        marker.style.top = e.clientY + 'px'
      },
      true,
    )
    document.addEventListener(
      'pointerup',
      () => {
        marker.style.display = 'none'
      },
      true,
    )
  })
  await page.setViewportSize({ width: 680, height: size.height })
  await settle('column')
  await page.waitForTimeout(200)
  // Trim loading and narrow-layout setup. The wide resize and real grab run at original speed.
  const lead = (Date.now() - started) / 1000
  await page.setViewportSize(size)
  await page.mouse.move(contact.x, contact.y)
  await grip.evaluate(async (node, point) => {
    const col = node.closest('[data-kanban-column]')
    const deadline = performance.now() + 2500
    while (performance.now() < deadline) {
      await new Promise(requestAnimationFrame)
      const r = node.getBoundingClientRect()
      const travel = Math.abs(new DOMMatrix(getComputedStyle(col).transform).f)
      if (
        travel > 10 &&
        travel < 30 &&
        Math.abs(point.y - r.y - r.height / 2) < 5 &&
        node.contains(document.elementFromPoint(point.x, point.y))
      )
        return
    }
    throw new Error('The moving grip never crossed the contact point.')
  }, contact)
  await page.mouse.down()
  await page.waitForTimeout(1050)
  const grab = await page.evaluate(() => window.grab)
  console.log(JSON.stringify(grab))
  assert(
    grab && Math.abs(grab.before.columnY) > 1,
    'Pointer did not hit the moving grip.',
  )
  assert(grab.columnDrift < 0.25, 'Column shifted on admission.')
  assert(grab.drift < 0.25 && grab.nextDrift < 0.25, 'Grip shifted on admission.')
  const target = await destination.boundingBox()
  assert(target)
  const to = { x: target.x + target.width / 2, y: target.y + target.height / 2 }
  for (let i = 1; i <= 22; i++) {
    await page.mouse.move(
      contact.x + ((to.x - contact.x) * i) / 22,
      contact.y + ((to.y - contact.y) * i) / 22,
    )
    await page.waitForTimeout(25)
  }
  await page.mouse.up()
  await page.waitForFunction(
    () =>
      document.querySelector('#kanban-result')?.textContent === 'web:done' &&
      document.querySelector('#kanban-order')?.textContent.includes('web:done') &&
      !document.querySelector('[data-kanban-gap]'),
  )
  const final = await grip.boundingBox()
  const finalTarget = await destination.boundingBox()
  assert(
    final &&
      finalTarget &&
      final.x >= finalTarget.x &&
      final.x + final.width <= finalTarget.x + finalTarget.width,
  )
  await page.waitForTimeout(850)
  await page.close()
  const video = await page.video().path()
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-ss',
    String(Math.max(0, lead - 0.25)),
    '-i',
    video,
    '-an',
    '-vf',
    'fps=30',
    '-c:v',
    'libx264',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    resolve(output, 'mavis-grip-webkit.mp4'),
  ])
} finally {
  await browser.close()
}
