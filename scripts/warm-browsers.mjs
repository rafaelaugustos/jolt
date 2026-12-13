import { chromium, firefox, webkit } from '@playwright/test'

const duration = 12000
const results = await Promise.all(
  Object.entries({ chromium, firefox, webkit }).map(async ([name, engine]) => {
    const browser = await engine.launch()
    const page = await browser.newPage()
    await page.setContent(
      '<div id="box" style="width:160px;height:160px;background:#36c;transition:transform 300ms linear"></div>',
    )
    const frames = await page.evaluate(
      (duration) =>
        new Promise((resolve) => {
          const box = document.getElementById('box')
          box.animate([{ opacity: 1 }, { opacity: 0.2 }], {
            duration: 600,
            iterations: Infinity,
            direction: 'alternate',
          })
          const start = performance.now()
          const gaps = []
          let last = start
          let toggle = 0
          const tick = (now) => {
            gaps.push(now - last)
            last = now
            if (now - toggle > 300) {
              toggle = now
              box.style.transform =
                box.style.transform === 'translateX(240px)' ? '' : 'translateX(240px)'
            }
            if (now - start < duration) requestAnimationFrame(tick)
            else resolve(gaps)
          }
          requestAnimationFrame(tick)
        }),
      duration,
    )
    await browser.close()
    const sorted = [...frames].sort((a, b) => a - b)
    return `${name}: ${frames.length} frames, median ${sorted[sorted.length >> 1].toFixed(1)} ms, max ${sorted.at(-1).toFixed(1)} ms`
  }),
)
console.log(results.join('\n'))
