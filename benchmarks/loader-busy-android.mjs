// Decode the emulator console capture at 540x1200 (Pixel 7, default font scale).
import { execFileSync, spawn } from 'node:child_process'
const file = process.argv[2]
if (!file) throw new Error('Pass a loaderBusy screen recording')
const stamps = execFileSync(
  'ffprobe',
  [
    '-v',
    'error',
    '-select_streams',
    'v',
    '-show_entries',
    'frame=best_effort_timestamp_time',
    '-of',
    'csv=p=0',
    file,
  ],
  { encoding: 'utf8' },
)
  .trim()
  .split('\n')
  .map(Number)
const ff = spawn(
  'ffmpeg',
  [
    '-loglevel',
    'error',
    '-i',
    file,
    '-vf',
    'crop=540:400:0:500,setpts=N/60/TB',
    '-fps_mode',
    'passthrough',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    '-',
  ],
  { stdio: ['ignore', 'pipe', 'inherit'] },
)
const bytes = 540 * 400 * 3
let data = Buffer.alloc(0),
  previous,
  frame = 0,
  armed = false,
  window
const trials = []
for await (const chunk of ff.stdout) {
  data = Buffer.concat([data, chunk])
  while (data.length >= bytes) {
    const pixels = data.subarray(0, bytes)
    data = data.subarray(bytes)
    const time = stamps[frame++] * 1000
    const marker = (390 * 540 + 40) * 3
    const busy = pixels[marker] > 190 && pixels[marker + 2] < 100
    // The blue startup screen must not arm the amber preparation marker.
    if (pixels[marker + 1] > 200 && pixels[marker + 2] > 150 && pixels[marker] < 140) {
      armed = true
      window = undefined
    }
    if (busy && armed && !window) {
      window = { start: time, frames: 0, changes: [0, 0, 0, 0, 0, 0] }
      trials.push(window)
      armed = false
    }
    // Marker is painted before the scheduled block. Exclude both edges.
    if (
      previous &&
      busy &&
      window &&
      time - window.start >= 120 &&
      time - window.start < 325
    ) {
      window.frames++
      for (let i = 0; i < 6; i++) {
        const cx = 108 + 162 * (i % 3),
          cy = i < 3 ? 78 : 266
        let changes = 0
        for (let y = cy - 58; y < cy + 58; y++)
          for (let x = cx - 58; x < cx + 58; x++) {
            const at = (y * 540 + x) * 3 + 1
            if (Math.abs(pixels[at] - previous[at]) > 24) changes++
          }
        if (changes >= 30) window.changes[i]++
      }
    }
    previous = pixels
  }
}
console.log(JSON.stringify({ frames: frame, trials }))
if (
  data.length ||
  frame !== stamps.length ||
  trials.length !== 6 ||
  trials.some((t) => t.frames < 2)
)
  throw new Error('Insufficient capture, check the marker and recording geometry.')

if (
  trials.some(
    ({ changes }) => changes.slice(0, 3).includes(0) || changes.slice(3).some(Boolean),
  )
)
  throw new Error('Check blocked samples and the UI thread control.')
