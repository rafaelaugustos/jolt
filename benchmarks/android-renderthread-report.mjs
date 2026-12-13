import { execFileSync, spawn } from 'node:child_process'

const PIXEL_DELTA = 24
const INSET = 6

function probe(video) {
  const stream = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height',
        '-of',
        'json',
        video,
      ],
      { encoding: 'utf8' },
    ),
  ).streams[0]
  const times = execFileSync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'frame=pts_time,best_effort_timestamp_time',
      '-of',
      'csv=p=0',
      video,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  )
    .trim()
    .split('\n')
    .map((line) =>
      Number(line.split(',').find((value) => value !== 'N/A' && value !== '')),
    )
  return { width: stream.width, height: stream.height, times }
}

/** Changed pixels per region between consecutive decoded frames of a screen recording. */
export async function measureVideo(video, regions, screen) {
  const { width, height, times } = probe(video)
  const scaleX = width / screen.width
  const scaleY = height / screen.height
  const boxes = Object.fromEntries(
    Object.entries(regions).map(([name, r]) => {
      const left = Math.round(r.x * scaleX) + INSET
      const top = Math.round(r.y * scaleY) + INSET
      const right = Math.round((r.x + r.width) * scaleX) - INSET
      const bottom = Math.round((r.y + r.height) * scaleY) - INSET
      return [name, { left, top, right, bottom, area: (right - left) * (bottom - top) }]
    }),
  )
  const size = width * height
  const changes = Object.fromEntries(Object.keys(boxes).map((name) => [name, []]))
  let previous
  let index = 0
  await new Promise((resolve, reject) => {
    const decoder = spawn('ffmpeg', [
      '-v',
      'error',
      '-i',
      video,
      '-fps_mode',
      'passthrough',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'gray',
      '-',
    ])
    let pending = Buffer.alloc(0)
    decoder.stdout.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk])
      while (pending.length >= size) {
        const frame = pending.subarray(0, size)
        pending = pending.subarray(size)
        if (previous)
          for (const [name, box] of Object.entries(boxes)) {
            let changed = 0
            for (let y = box.top; y < box.bottom; y++) {
              const row = y * width
              for (let x = box.left; x < box.right; x++)
                if (Math.abs(frame[row + x] - previous[row + x]) > PIXEL_DELTA) changed++
            }
            changes[name].push(changed)
          }
        previous = Buffer.from(frame)
        index++
      }
    })
    decoder.on('error', reject)
    decoder.on('close', (code) =>
      code === 0 ? resolve() : reject(Error(`ffmpeg exited ${code}`)),
    )
  })
  return {
    video: { width, height, frames: index, scaleX, scaleY },
    times: times.slice(0, index),
    boxes,
    changes,
  }
}

const moved = (count, box) => count > Math.max(30, box.area * 0.002)

/** Longest span, in ms, inside [from, to] during which a region showed no change. */
function stillSpans(times, flags, from, to) {
  let longest = 0
  let lastChange = from
  let intervals = 0
  let changed = 0
  for (let i = 1; i < times.length; i++) {
    const at = times[i] * 1000
    if (at <= from) continue
    if (at > to) break
    intervals++
    if (flags[i - 1]) {
      changed++
      longest = Math.max(longest, at - lastChange)
      lastChange = at
    }
  }
  longest = Math.max(longest, to - lastChange)
  return {
    intervals,
    changed,
    longestStillMs: Math.round(longest * 10) / 10,
    updating: changed > 0 && longest <= (to - from) / 2,
  }
}

/**
 * The reference (Jolt's ObjectAnimator spin) marks the trial. Its first visible change is the
 * start; in main trials its longest pause after that is the blocked window.
 */
export function summarizeTrial(
  measurement,
  mode,
  { reference = 'jolt', delayMs = 400, workMs = 300 } = {},
) {
  const { times, boxes, changes } = measurement
  const flags = Object.fromEntries(
    Object.entries(changes).map(([name, counts]) => [
      name,
      counts.map((count) => moved(count, boxes[name])),
    ]),
  )
  const ref = flags[reference]
  const first = ref.findIndex(
    (moving, k) => moving && ref.slice(k, k + 4).filter(Boolean).length >= 3,
  )
  if (first < 0) return { error: 'The reference never moved.' }
  const startMs = times[first + 1] * 1000
  let window
  if (mode === 'main') {
    let best = { from: startMs, to: startMs }
    let last = startMs
    for (let k = first + 1; k < ref.length; k++) {
      if (!ref[k]) continue
      const at = times[k + 1] * 1000
      if (at - last > best.to - best.from) best = { from: last, to: at }
      last = at
    }
    window = best
  } else window = { from: startMs + delayMs, to: startMs + delayMs + workMs }
  const regions = Object.fromEntries(
    Object.keys(flags).map((name) => [
      name,
      stillSpans(times, flags[name], window.from, window.to),
    ]),
  )
  const active = Object.fromEntries(
    Object.keys(flags).map((name) => [
      name,
      stillSpans(times, flags[name], startMs, startMs + delayMs),
    ]),
  )
  return {
    mode,
    startMs: Math.round(startMs * 10) / 10,
    window: {
      fromMs: Math.round(window.from * 10) / 10,
      toMs: Math.round(window.to * 10) / 10,
      durationMs: Math.round((window.to - window.from) * 10) / 10,
    },
    beforeWork: active,
    duringWork: regions,
  }
}
