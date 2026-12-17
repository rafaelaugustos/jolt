// Real browser input at original speed: touch through the DevTools protocol in Chromium,
// wheel, keys and mouse drags in WebKit. The busy clips hold the main thread for 2 s.
// A synthesized touch that begins during a block waits for it in Chromium, even on a
// plain scroller, so each busy fling blocks the main thread shortly after it begins.
import { chromium, webkit } from '@playwright/test'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const output = resolve(process.argv[2] ?? 'benchmarks/web-native-scroll/captures')
const only = process.argv.slice(3)
mkdirSync(output, { recursive: true })
const port = Number(process.env.JOLT_NATIVE_SCROLL_PORT ?? 4331)
const server = spawn(process.execPath, ['benchmarks/web-native-scroll/server.mjs'], {
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, JOLT_NATIVE_SCROLL_PORT: String(port) },
})
const size = { width: 920, height: 680 }
const records = []

async function capture(name, type, touch, first, script) {
  const browser = await type.launch()
  const context = await browser.newContext({
    viewport: size,
    hasTouch: touch,
    recordVideo: { dir: output, size },
  })
  const opened = Date.now()
  const page = await context.newPage(),
    errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  await page.goto(`http://127.0.0.1:${port}/${touch ? '?touches' : ''}`)
  await page.evaluate(() => window.ready)
  const cdp = touch ? await context.newCDPSession(page) : undefined
  const center = async (selector) => {
    const box = await page.locator(selector).boundingBox()
    return { x: box.x + box.width / 2, y: box.y + Math.min(box.height / 2, 24) }
  }
  const swipe = async (selector, dx, dy, speed = 700, fling = false, offset = {}) => {
    const at = await center(selector)
    await cdp.send('Input.synthesizeScrollGesture', {
      x: Math.round(at.x + (offset.x ?? 0)),
      y: Math.round(at.y + (offset.y ?? 0)),
      xDistance: dx,
      yDistance: dy,
      speed,
      gestureSourceType: 'touch',
      preventFling: !fling,
    })
  }
  const tap = async (selector) => {
    const at = await center(selector)
    await page.touchscreen.tap(at.x, at.y)
  }
  const drag = async (selector, dx, dy, from = {}) => {
    const at = await center(selector)
    const x = at.x + (from.x ?? 0),
      y = at.y + (from.y ?? 0)
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let step = 1; step <= 24; step++) {
      await page.mouse.move(x + (dx * step) / 24, y + (dy * step) / 24)
      await page.waitForTimeout(12)
    }
    await page.mouse.up()
  }
  const wheel = async (selector, dx, dy, from = {}) => {
    const at = await center(selector)
    await page.mouse.move(at.x + (from.x ?? 0), at.y + (from.y ?? 0))
    await page.mouse.wheel(dx, dy)
  }
  const boot = (mode, settings = {}) =>
    page.evaluate(
      ([mode, settings]) => window.fixture.boot(mode, settings),
      [mode, settings],
    )
  await boot(...[first].flat())
  await page.waitForTimeout(500)
  const trim = (Date.now() - opened) / 1000 - 0.3
  await script({ page, swipe, tap, drag, wheel, boot })
  await page.waitForTimeout(900)
  const video = page.video()
  await context.close()
  const version = browser.version()
  await browser.close()
  if (errors.length) throw new Error(errors.join('\n'))
  const file = `${output}/${name}.mp4`
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-ss',
    trim.toFixed(2),
    '-i',
    await video.path(),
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
    file,
  ])
  records.push({ name, browser: `${type.name()} ${version}`, file })
}

const scenes = {
  'sheet-lowest-web': [
    chromium,
    true,
    'sheet',
    async ({ page, boot, swipe }) => {
      for (const execution of ['scroll', 'gestures']) {
        await boot('sheet', {
          sheet: { execution, snap: ['75%', 160], dragDismiss: 'lowest' },
        })
        await page.evaluate((execution) => {
          document.getElementById('title').textContent =
            execution === 'scroll'
              ? 'Sheet on native scrolling'
              : 'Sheet on pointer gestures'
          document.getElementById('description').textContent =
            'Pull down to collapse. Pull again from the lowest stop to close.'
          window.fixture.sheet.open('75%')
        }, execution)
        await page.waitForTimeout(1500)
        await swipe('#list', 0, 223, 690, true)
        await page.waitForTimeout(1450)
        if ((await page.evaluate(() => window.fixture.sheet.snapPoint)) !== 160)
          throw new Error(execution + ' missed the lower stop')
        await swipe('#handle', 0, 145, 550, true)
        await page.waitForTimeout(1400)
        if (await page.evaluate(() => window.fixture.sheet.isOpen))
          throw new Error(execution + ' stayed open')
      }
    },
  ],
  'web-native-scrolling-chromium': [
    chromium,
    true,
    'sheet',
    async ({ page, swipe, tap, boot }) => {
      await tap('#action')
      await page.waitForTimeout(1100)
      await swipe('#handle', 0, -170)
      await page.waitForTimeout(1000)
      await swipe('#list', 0, -260, 600, true)
      await page.waitForTimeout(1400)
      await swipe('#list', 0, 400, 900, true)
      await page.waitForTimeout(1200)
      await swipe('#handle', 0, 150)
      await page.waitForTimeout(1000)
      await swipe('#handle', 0, 260, 1800, true)
      await page.waitForTimeout(1300)
      await boot('carousel')
      await page.waitForTimeout(900)
      await swipe('#track', -180, 0)
      await page.waitForTimeout(1100)
      await swipe('#track', -420, 0, 1800, true)
      await page.waitForTimeout(1400)
      await swipe('#track', 300, 0, 1400, true)
      await page.waitForTimeout(1300)
      await boot('swipe')
      await page.waitForTimeout(900)
      await swipe('#row1', -260, 0, 900, true)
      await page.waitForTimeout(1200)
      await swipe('#row3', 120, 0)
      await page.waitForTimeout(1000)
      await swipe('#row3', 420, 0, 1600, true)
      await page.waitForTimeout(1200)
      await tap('#action')
      await page.waitForTimeout(1200)
    },
  ],
  'web-native-scrolling-busy-chromium': [
    chromium,
    true,
    'busy',
    async ({ page, swipe }) => {
      await page.waitForTimeout(900)
      await page.evaluate(() => window.fixture.busy())
      await page.waitForTimeout(1500)
      await page.evaluate(() => window.fixture.blockOnTouch())
      await swipe('#scroll .grip', 0, 220, 1400, true)
      await page.evaluate(() => window.fixture.touchBlock)
      await page.waitForTimeout(1200)
      await page.evaluate(() => window.fixture.blockOnTouch())
      await swipe('#gestures .grip', 0, 220, 1400, true)
      await page.evaluate(() => window.fixture.touchBlock)
      await page.waitForTimeout(1800)
    },
  ],
  'web-native-scrolling-webkit': [
    webkit,
    false,
    'sheet',
    async ({ page, drag, wheel, boot }) => {
      await page.locator('#action').click()
      await page.waitForTimeout(1100)
      await wheel('#handle', 0, 260)
      await page.waitForTimeout(1200)
      await wheel('#list', 0, 300, { y: 60 })
      await page.waitForTimeout(1000)
      await page.locator('#handle').focus()
      await page.keyboard.press('ArrowDown')
      await page.waitForTimeout(1100)
      await wheel('#handle', 0, -60)
      await page.waitForTimeout(1400)
      await drag('#handle', 0, 150)
      await page.waitForTimeout(1300)
      await boot('carousel')
      await page.waitForTimeout(900)
      await drag('#track', -200, 0, { x: 120 })
      await page.waitForTimeout(1100)
      await wheel('#track', 300, 0)
      await page.waitForTimeout(1200)
      await page.locator('#track').focus()
      await page.keyboard.press('Home')
      await page.waitForTimeout(1500)
      await boot('swipe')
      await page.waitForTimeout(900)
      await drag('#row1', -560, 0, { x: 200 })
      await page.waitForTimeout(1100)
      await wheel('#row3', -500, 0)
      await page.waitForTimeout(1300)
      await page.locator('#action').click()
      await page.waitForTimeout(1300)
      await boot('busy')
      await page.waitForTimeout(1400)
      await page.evaluate(() => window.fixture.busy())
      await page.waitForTimeout(1500)
      await page.evaluate(() => window.fixture.busy())
      await page.waitForTimeout(1200)
    },
  ],
  'web-native-scrolling-header-chromium': [
    chromium,
    true,
    ['header', { refresh: true }],
    async ({ page, swipe, tap, boot }) => {
      await swipe('.feed', 0, -150, 500)
      await page.waitForTimeout(900)
      await swipe('.feed', 0, -600, 1600, true)
      await page.waitForTimeout(1500)
      await swipe('.feed', 0, 900, 2400, true)
      await page.waitForTimeout(1500)
      await swipe('.feed', 0, 140, 500, false, { y: 160 })
      await page.waitForTimeout(1300)
      await page.evaluate(() => window.fixture.refreshed())
      await page.waitForTimeout(1100)
      await tap('#reverse')
      await page.waitForTimeout(1500)
      await tap('#action')
      await page.waitForTimeout(1300)
      await boot('headers')
      await page.waitForTimeout(1000)
      await tap('#action')
      await page.waitForTimeout(3400)
      await tap('#action')
      await page.waitForTimeout(3400)
    },
  ],
  'web-native-scrolling-header-webkit': [
    webkit,
    false,
    ['header', { refresh: true }],
    async ({ page, drag, wheel, boot }) => {
      await wheel('.feed', 0, 120, { y: 200 })
      await page.waitForTimeout(1000)
      await wheel('.feed', 0, 500, { y: 200 })
      await page.waitForTimeout(1200)
      await page.locator('.entry >> nth=3').click()
      await page.keyboard.press('Home')
      await page.waitForTimeout(1400)
      await drag('.feed', 0, 140, { y: 200 })
      await page.waitForTimeout(1300)
      await page.evaluate(() => window.fixture.refreshed())
      await page.waitForTimeout(1100)
      await page.locator('#reverse').click()
      await page.waitForTimeout(1500)
      await page.locator('#action').click()
      await page.waitForTimeout(1300)
      await boot('headers')
      await page.waitForTimeout(1000)
      await page.locator('#action').click()
      await page.waitForTimeout(3400)
      await page.locator('#action').click()
      await page.waitForTimeout(3400)
    },
  ],
}

try {
  await new Promise((yes, no) => {
    server.stdout.once('data', yes)
    server.once('exit', (code) => no(new Error(`Fixture exited ${code}`)))
  })
  for (const [name, [type, touch, first, script]] of Object.entries(scenes))
    if (!only.length || only.includes(name))
      await capture(name, type, touch, first, script)
  writeFileSync(`${output}/recordings.json`, JSON.stringify(records, null, 2) + '\n')
} finally {
  server.kill()
}
