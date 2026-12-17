// Usage: node benchmarks/loader-busy-web.mjs /tmp/jolt-loaders
// Decode recorded output, independent of the page's stalled rAF clock.
import { chromium, firefox, webkit } from '@playwright/test'
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
const folder = resolve(process.argv[2] ?? '/tmp/jolt-loaders')
mkdirSync(folder, { recursive: true })
const size = { width: 600, height: 200 }
const bundle = await build({
  stdin: {
    contents: `
import { createWebRuntime } from './src/web/runtime.ts'
import { loader } from './src/web/entries/effects.ts'
import { busyWork } from './demo/src/busy-work.ts'
const runtime=createWebRuntime(document,{reducedMotion:'never'})
for(const style of ['dots','bars','ring']) loader(runtime,document.querySelector('#'+style),{style,size:96,color:'#5eead4'})
const marker=document.querySelector('#marker')
const control=document.querySelector('#control')
const tick = (now)=>{control.style.transform='translateX('+ (now/3%100) +'px)'; requestAnimationFrame(tick)}
requestAnimationFrame(tick)
const wait=(ms)=>new Promise(done=>setTimeout(done,ms))
window.run=async()=>{
 const times=[]
 for(let i=0;i<6;i++){
   await wait(580+53*i)
   marker.style.background='white'
   await wait(100)
   times.push(busyWork().elapsedMs)
   marker.style.background='black'
 }
 await wait(500)
 return times
}
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  write: false,
  target: 'es2022',
})
const report = {}
for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch()
  try {
    const context = await browser.newContext({
      viewport: size,
      recordVideo: { dir: folder, size },
    })
    const page = await context.newPage()
    await page.setContent(`<style>body{margin:0;background:#0c1528;color:#eee;display:flex;font:16px system-ui;text-align:center}section{width:150px;padding-top:20px}div{height:135px}#marker{position:absolute;bottom:0;background:black;width:100%;height:10px}#control{margin:60px 0 0 10px;width:24px;height:24px;background:#fbbf24}</style>
    <section>Dots<div id="dots"></div></section><section>Bars<div id="bars"></div></section><section>Ring<div id="ring"></div></section><section>JS control<div id="control"></div></section><div id="marker"></div>`)
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    const times = await page.evaluate(() => window.run())
    const video = page.video()
    await context.close()
    const path = await video.path()
    const frames = execFileSync(
      'ffmpeg',
      ['-loglevel', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
      { maxBuffer: 90e6 },
    )
    const pixels = size.width * size.height
    const spans = []
    let span
    for (let i = 0; i < frames.length / pixels; i++) {
      if (frames[(i + 1) * pixels - 250] > 200) {
        if (!span) spans.push((span = []))
        span.push(i)
      } else span = undefined
    }
    function changed(i, col) {
      let count = 0
      for (let y = 47; y < 176; y++)
        for (let x = col * 150; x < (col + 1) * 150; x++) {
          const at = i * pixels + y * 600 + x
          if (Math.abs(frames[at] - frames[at - pixels]) > 24) count++
        }
      return count >= 30
    }
    // Ignore four frames after the marker appears and the final two frames
    // to exclude the task edges (25 fps video).
    const marks = spans.filter((span) => span.length >= 7)
    const rows = marks.map((span) =>
      [0, 1, 2, 3].map((col) => span.slice(4, -2).filter((i) => changed(i, col)).length),
    )
    const active = [0, 1, 2, 3].map(
      (col) =>
        Array.from({ length: frames.length / pixels - 1 }, (_, i) => i + 1).filter((i) =>
          changed(i, col),
        ).length,
    )
    const name = engine.name()
    report[name] = {
      version: browser.version(),
      times,
      frames: marks.map((s) => s.length),
      rows,
      active,
    }
    console.log(name, JSON.stringify(report[name]))
    writeFileSync(resolve(folder, 'report.json'), JSON.stringify(report, null, 2))
    if (marks.length !== 6 || times.length !== 6 || active.some((n) => n < 10))
      throw new Error('Missing motion or trial in ' + name)
    if (
      times.some((t) => t < 300) ||
      rows.some((row) => row.slice(0, 3).includes(0) || row[3] !== 0)
    )
      throw new Error('Check blocked samples and the rAF control in ' + name)
  } finally {
    await browser.close()
  }
}
