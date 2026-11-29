import { readdirSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
const results = resolve(import.meta.dirname, 'results'),
  output = resolve(import.meta.dirname, '../../.local/media')
mkdirSync(output, { recursive: true })
for (const [scene, name] of [
  ['layout', 'layout-anchors-web'],
  ['blocked-drags', 'drag-preemption-web'],
  ['pressable-carousel', 'pressable-drag-web'],
  ['sensor-controls', 'sensor-replay-web'],
]) {
  const directory = readdirSync(results).find(
    (name) => name.includes(`portable-recording-${scene}`) && name.endsWith('-chromium'),
  )
  if (!directory) throw Error('Missing successful Chromium scene: ' + scene)
  const destination = resolve(output, name + '.mp4')
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-i',
      resolve(results, directory, 'video.webm'),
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
      '-an',
      destination,
    ],
    { stdio: 'inherit' },
  )
  execFileSync('ffmpeg', ['-v', 'error', '-i', destination, '-f', 'null', '-'], {
    stdio: 'inherit',
  })
  console.log(destination)
}
