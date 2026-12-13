import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { build } from 'esbuild'

// Captures trusted mouse input and the live sheet's measured height at real speed.
const root = resolve(import.meta.dirname, '../..')
const work = resolve(root, '.local/interaction-media/web')
mkdirSync(resolve(root, '.local/media'), { recursive: true })
mkdirSync(work, { recursive: true })
const photo = readFileSync(resolve(root, 'demo/src/assets/image-target.png')).toString(
  'base64',
)
const bundle = await build({
  stdin: {
    contents: [
      "export * from './src/web/public.ts'",
      "export { bottomSheet } from './src/web/entries/bottom-sheet.ts'",
      "export { zoomable } from './src/web/entries/zoom.ts'",
    ].join('\n'),
    resolveDir: root,
    loader: 'ts',
  },
  globalName: 'Jolt',
  format: 'iife',
  bundle: true,
  write: false,
})
const browser = await chromium.launch()
try {
  const size = { width: 720, height: 640 }
  const page = await browser.newPage({ viewport: size, recordVideo: { dir: work, size } })
  await page.setContent(`<style>
    *{box-sizing:border-box}body{margin:0;padding:28px;background:#101622;color:#edf2ff;font:17px system-ui}
    h1{font-size:26px;margin:0 0 16px}#host{height:450px;position:relative;background:#192a3b;overflow:hidden;border-radius:16px}
    #line{position:absolute;top:150px;border-top:2px dashed #90d6c5;width:100%}
    #line span{position:absolute;bottom:9px;left:18px;font-size:15px;color:#a4ecdb}
    #panel{background:#38556a;border-radius:16px 16px 0 0}#content{height:300px;padding:15px 22px}
    #grip{height:20px;width:100%;cursor:grab}#grip:before{content:'';display:block;width:48px;height:5px;border-radius:5px;background:#adc2d6;margin:auto}
    h2{margin:9px 0}#viewport{width:100%;height:175px;overflow:hidden;background:#2f4759}
    #photo{object-fit:contain;width:100%;height:100%;display:block}output{display:block;margin-top:14px;font:18px system-ui;font-variant-numeric:tabular-nums}
    #cursor{position:fixed;left:-50px;top:-50px;width:19px;height:19px;margin:-9px;border-radius:50%;border:2px solid white;background:#10253880;pointer-events:none;z-index:9}
    #cursor.down{background:#ffb95bdb;box-shadow:0 0 0 7px #ffbc6933}
  </style><h1>Catch a settling sheet</h1><div id="host"><div id="line"><span>Snap · 300 px</span></div><div id="panel"><div id="content"><div id="grip"></div><h2>Photo details</h2><div id="viewport"><img id="photo" src="data:image/png;base64,${photo}" alt="Jolt artwork"></div></div></div></div><output></output><div id="cursor"></div>`)
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  await page.evaluate(async () => {
    await document.querySelector('img').decode()
    const get = (id) => document.getElementById(id)
    const runtime = Jolt.createWebRuntime(document, { reducedMotion: 'never' })
    const sheet = Jolt.bottomSheet(runtime, get('panel'), {
      host: get('host'),
      content: get('content'),
      handle: get('grip'),
      snap: ['content'],
      dismissible: false,
      spring: { duration: 850, bounce: 0 },
      execution: 'gestures',
    })
    const zoom = Jolt.zoomable(runtime, get('photo'), {
      viewport: get('viewport'),
      dismiss: false,
    })
    Jolt.gestureRelations([
      { gesture: sheet, other: zoom, otherKind: 'tap', relation: 'waitFor' },
    ])
    const pointer = get('cursor')
    for (const name of ['pointermove', 'pointerdown', 'pointerup'])
      document.addEventListener(
        name,
        (e) => {
          pointer.style.left = e.clientX + 'px'
          pointer.style.top = e.clientY + 'px'
          pointer.classList.toggle('down', e.buttons !== 0)
        },
        true,
      )
    function paint() {
      document.querySelector('output').textContent =
        'Sheet height  ' +
        sheet.visibleHeight.toFixed(0) +
        ' px    ·    Zoom  ' +
        zoom.state.scale.toFixed(1) +
        '×'
      requestAnimationFrame(paint)
    }
    window.state = { sheet, zoom }
    sheet.open()
    paint()
  })
  await page.waitForFunction(() => window.state.sheet.visibleHeight === 300)
  const grip = await page.locator('#grip').boundingBox()
  const x = grip.x + 128,
    y = grip.y + 8
  for (const overPhoto of [false, true]) {
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y + 110, { steps: 18 })
    await page.waitForTimeout(140)
    await page.mouse.up()
    await page.waitForFunction(
      () =>
        window.state.sheet.visibleHeight > 196 && window.state.sheet.visibleHeight < 255,
    )
    await page.mouse.move(overPhoto ? x + 80 : x, overPhoto ? y + 236 : y + 128)
    await page.mouse.down()
    const held = await page.evaluate(() => window.state.sheet.visibleHeight)
    assert(held > 190 && held < 295, 'Contact must catch a moving panel')
    if (!overPhoto) {
      await page.waitForTimeout(560)
      assert.equal(await page.evaluate(() => window.state.sheet.visibleHeight), held)
    }
    await page.mouse.up()
    if (overPhoto) {
      await page.mouse.down()
      await page.mouse.up()
    }
    await page.waitForFunction(() => window.state.sheet.visibleHeight === 300)
    if (overPhoto) await page.waitForFunction(() => window.state.zoom.state.scale === 2.5)
    await page.waitForTimeout(600)
  }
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
    resolve(root, '.local/media/sheet-settlement-web.mp4'),
  ])
} finally {
  await browser.close()
}
