import { readFileSync } from 'node:fs'
import { animationStats, readRun } from './stats.mjs'

const print = (...cells) => console.log('| ' + cells.join(' | ') + ' |')
function table(...names) {
  console.log()
  print(...names)
  print(...names.map(() => '---'))
}

function motion({ meta, rows }) {
  const { motion, gsap, anime } = meta.machine
  console.log('## Chromium ' + meta.version + ' · trials per cell ' + meta.rounds + '\n')
  console.log('Motion ' + motion + ' · GSAP ' + gsap + ' · Anime.js ' + anime + '\n')
  console.log(
    'Times in ms. Medians across trials, except for nearest-rank percentiles and long gaps pooled across intervals. [Column definitions](./README.md#linear-translation)',
  )
  table('Driver', 'Minified B', 'gzip B', 'Brotli B')
  for (const [name, fixture] of Object.entries(meta.fixtures))
    print(name, fixture.bytes, fixture.gzip, fixture.brotli)
  for (const size of meta.sizes) {
    console.log(
      '\n### ' + (size === 'filter' ? 'Dialog and filter' : 'Targets × ' + size),
    )
    table(
      'Driver',
      'Eval',
      'Dispatch',
      'Schedule',
      'First',
      'p95',
      'p99',
      'Long / all',
      'Thread',
      'Tasks',
      'RAF',
      'Idle RAF',
      'Active KiB',
      'Post-GC KiB',
    )
    for (const name of Object.keys(meta.fixtures)) {
      const s = animationStats(rows.filter((r) => r.name === name && r.size === size))
      print(
        name,
        ...[s.startup, s.dispatch, s.schedule, s.first, s.p95, s.p99].map((v) =>
          v.toFixed(1),
        ),
        s.long + ' / ' + s.intervals,
        s.threadMs.toFixed(1),
        s.taskMs.toFixed(1),
        s.callbacks,
        s.idleCallbacks,
        Math.round(s.activeBytes / 1024),
        Math.round(s.retainedBytes / 1024),
      )
    }
  }
}

function scroll({ meta, rows, versions }) {
  console.log(
    'See the [capture protocol](./README.md#busy-main-thread) and the distinction between programmatic calls and live drag input.\n',
  )
  for (const { browser, version } of versions) {
    console.log(
      '## ' + browser + ' ' + version + ' · trials per cell ' + meta.rounds + '\n',
    )
    console.log('Cells count movement / stationary / insufficient evidence.')
    table('Scene', 'Variant', 'Selected path', ...meta.delays.map((t) => t + ' ms'))
    for (const scene of meta.scenes)
      for (const variant of meta.variants) {
        const subset = rows.filter(
          (r) => r.browser === browser && r.scene === scene && r.variant === variant,
        )
        const path = [...new Set(subset.map((r) => r.execution))].join(', ')
        print(
          scene,
          variant,
          path,
          ...meta.delays.map((delay) =>
            ['moved', 'still', 'unknown']
              .map(
                (c) => subset.filter((r) => r.delay === delay && r.coverage === c).length,
              )
              .join(' / '),
          ),
        )
      }
    console.log()
  }
}

if (process.argv.length < 3) throw new Error('Pass one or more .ndjson files.')
for (const file of process.argv.slice(2)) {
  const result = readRun(readFileSync(file, 'utf8'))
  const { meta } = result
  const title =
    meta.kind === 'animate' ? 'Web animation cost' : 'Motion during main-thread blocks'
  console.log('\n# ' + title + ' · ' + meta.at.slice(0, 10) + '\n')
  console.log(meta.commit + ' · ' + meta.machine.cpu + ' · ' + meta.machine.os + '\n')
  if (meta.kind === 'animate') motion(result)
  else scroll(result)
}
