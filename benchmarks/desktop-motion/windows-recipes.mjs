import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { setTimeout as wait } from 'node:timers/promises'
import { windowsMotion } from '../../dist/desktop/windows.js'
const { Windows, XamlWindow, native } = createRequire(import.meta.url)(
  '@nativescript/windows-napi',
)
const Xaml = Windows.UI.Xaml
const window = new XamlWindow({ title: 'Jolt Desktop Springs', theme: 'light' })
const panel = new Xaml.Controls.StackPanel()
const heading = new Xaml.Controls.TextBlock()
heading.Text = 'Springs and groups'
heading.FontSize = 26
const status = new Xaml.Controls.TextBlock()
status.Text = 'Ready'
const card = new Xaml.Controls.Button()
card.Content = 'Jolt card'
panel.Children.Append(heading)
panel.Children.Append(card)
panel.Children.Append(status)
window.content = panel
window.place({ width: 560, height: 300 })
window.show()
const pump = setInterval(() => native.pumpMessages(), 8)
card.RenderTransform = new Xaml.Media.TranslateTransform()
const motion = windowsMotion(card, Windows, { reducedMotion: 'never' })
window.on('closed', () => motion.dispose())
const part = (index) => {
  const root = card.RenderTransform
  return root.Children ? root.Children.GetAt(index) : root
}
const shown = (key) => Number(part(0)[key])
const x = () => Number(part(1).X)
const y = () => Number(part(1).Y)
const done = (animation, limit = 5000) =>
  Promise.race([animation.finished, wait(limit).then(() => 'timeout')])
const near = (actual, expected, tolerance, name) =>
  assert(Math.abs(actual - expected) <= tolerance, `${name}: ${actual} ≠ ${expected}`)
let recorder, recorded
try {
  await wait(850)
  if (process.argv[2]) {
    const r = JSON.parse(
      execFileSync(
        'pwsh',
        [
          '-NoProfile',
          '-File',
          'benchmarks/desktop-motion/window-bounds.ps1',
          '-WindowHandle',
          String(window.hwnd),
        ],
        { encoding: 'utf8' },
      ),
    )
    recorder = spawn(
      'ffmpeg',
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'gdigrab',
        '-framerate',
        '24',
        '-offset_x',
        String(r.x),
        '-offset_y',
        String(r.y),
        '-video_size',
        r.width + 'x' + r.height,
        '-i',
        'desktop',
        '-vf',
        'pad=ceil(iw/2)*2:ceil(ih/2)*2',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        process.argv[2],
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    )
    recorded = once(recorder, 'exit')
    await wait(800)
  }

  status.Text = 'Placed without playback: opacity 0.1, y 36'
  assert.equal(
    await done(motion.animate({ opacity: 0.1, y: 36 }, { reducedMotion: true })),
    true,
  )
  near(card.Opacity, 0.1, 0.001, 'placed opacity')
  near(y(), 36, 0.001, 'placed y')
  await wait(700)

  status.Text = 'Reveal: opacity and y under one handle, 500 ms delay'
  const reveal = motion.animate(
    { opacity: 1, y: 0 },
    { duration: 900, delay: 500, ease: [0.2, 0, 0, 1] },
  )
  await wait(120)
  near(card.Opacity, 0.1, 0.02, 'opacity waits for the delay')
  near(y(), 36, 0.5, 'y waits for the delay')
  assert.equal(await done(reveal), true)
  near(card.Opacity, 1, 0.001, 'revealed opacity')
  near(y(), 0, 0.001, 'revealed y')
  await wait(500)

  status.Text = "Spring by name: x 240, 'bouncy'"
  const bounce = motion.animate({ x: 240 }, 'bouncy')
  let farthest = 0
  const until = performance.now() + 1100
  while (performance.now() < until) {
    farthest = Math.max(farthest, x())
    await wait(8)
  }
  console.log('Farthest presented x during the bouncy spring', farthest)
  assert(farthest > 242, 'The bouncy spring overshoots its target: ' + farthest)
  assert.equal(await done(bounce), true)
  near(x(), 240, 0.01, 'spring target')
  await wait(350)

  status.Text = 'Moving left at 550 DIP/s…'
  const sweep = motion.animate({ x: -200 }, { duration: 800, ease: 'linear' })
  await wait(250)
  const caught = x()
  assert(caught < 235 && caught > -190, 'Caught in flight: ' + caught)
  status.Text = 'Spring from the presented position and velocity'
  const settle = motion.animate({ x: caught + 20 }, { duration: 900, bounce: 0 })
  assert.equal(await sweep.finished, false)
  let carried = caught
  const follow = performance.now() + 320
  while (performance.now() < follow) {
    carried = Math.min(carried, x())
    await wait(8)
  }
  console.log('Presented x at the catch and its lowest value afterwards', caught, carried)
  assert(
    carried < caught - 5,
    `The spring keeps the leftward velocity: ${carried} from ${caught}`,
  )
  assert.equal(await done(settle), true)
  near(x(), caught + 20, 0.01, 'spring rest')
  await wait(350)

  status.Text = "scale sets both axes: { scale: 1.3, rotate: 8 }, 'snappy'"
  assert.equal(
    await done(motion.animate({ scale: 1.3, rotate: 8, x: 150 }, 'snappy')),
    true,
  )
  near(shown('ScaleX'), 1.3, 0.001, 'scale x')
  near(shown('ScaleY'), 1.3, 0.001, 'scale y')
  near(shown('Rotation'), 8, 0.01, 'rotation')
  await wait(450)

  status.Text = 'Fading and moving…'
  const fade = motion.animate(
    { opacity: 0.15, x: 20 },
    { duration: 1600, ease: 'linear' },
  )
  await wait(500)
  motion.suspend()
  status.Text = 'owner.suspend(): held at the presented values'
  const held = { x: x(), opacity: card.Opacity }
  assert(held.opacity > 0.16 && held.opacity < 0.99, 'Held opacity: ' + held.opacity)
  assert(held.x > 21 && held.x < 149, 'Held x: ' + held.x)
  const waiting = motion.animate({ rotate: 0 }, { duration: 300, ease: 'linear' })
  await wait(900)
  near(x(), held.x, 0.5, 'x stays held')
  near(card.Opacity, held.opacity, 0.01, 'opacity stays held')
  near(shown('Rotation'), 8, 0.01, 'a track created while suspended waits')
  assert.equal(
    await Promise.race([fade.finished, wait(20).then(() => 'pending')]),
    'pending',
  )
  status.Text = 'owner.resume(): the remaining time plays'
  const resumed = performance.now()
  motion.resume()
  assert.equal(await done(fade), true)
  const remaining = performance.now() - resumed
  console.log('Remaining duration after resume', remaining)
  assert(remaining > 500 && remaining < 1900, 'Remaining duration: ' + remaining)
  assert.equal(await done(waiting), true)
  near(x(), 20, 0.01, 'resumed x')
  near(card.Opacity, 0.15, 0.001, 'resumed opacity')
  near(shown('Rotation'), 0, 0.01, 'resumed rotation')
  await wait(400)

  status.Text = 'Moving and fading in…'
  const reduced = motion.animate(
    { x: 230, opacity: 1 },
    { duration: 1800, ease: 'linear' },
  )
  await wait(400)
  motion.configure({ reducedMotion: 'always' })
  status.Text = 'Reduced motion: position jumps, opacity keeps its fade'
  near(x(), 230, 0.01, 'x jumps to its end')
  assert(card.Opacity < 0.95, 'Opacity is still fading: ' + card.Opacity)
  assert.equal(await done(reduced), true)
  near(card.Opacity, 1, 0.001, 'opacity end')
  assert.equal(await done(motion.animate({ scale: 1, x: 60 }, 'bouncy'), 50), true)
  near(shown('ScaleX'), 1, 0.001, 'reduced scale')
  near(x(), 60, 0.01, 'reduced x')
  motion.configure({ reducedMotion: 'never' })
  await wait(600)

  status.Text = 'timeScale 0.5: 400 ms plays in 800 ms'
  motion.configure({ timeScale: 0.5 })
  const slowStart = performance.now()
  assert.equal(
    await done(motion.animate({ x: 220 }, { duration: 400, ease: 'easeInOut' })),
    true,
  )
  const slow = performance.now() - slowStart
  console.log('Scaled duration', slow)
  assert(slow > 700 && slow < 1500, 'Scaled duration: ' + slow)
  motion.configure({ timeScale: 1 })
  await wait(300)

  status.Text = 'Instant pose, then motion in the same turn'
  const pose = motion.animate({ x: 40 }, { reducedMotion: true })
  const enter = motion.animate({ x: 0 }, { duration: 400, ease: 'linear' })
  near(x(), 40, 0.01, 'posed x')
  assert.equal(await pose.finished, true)
  await wait(150)
  const entering = x()
  console.log('Same-turn entry', entering)
  assert(entering > 0 && entering < 40, 'Enters from the posed x: ' + entering)
  assert.equal(await done(enter), true)
  near(x(), 0, 0.01, 'entered x')
  status.Text = 'Finished'
  await wait(650)
  if (recorder) {
    recorder.stdin.end('q')
    assert.equal((await recorded)[0], 0)
    recorder = undefined
  }
  const final = motion.animate({ y: 40 }, { duration: 800 })
  window.close()
  await wait(200)
  assert.equal(await final.finished, false)
} finally {
  if (recorder && recorder.exitCode === null) recorder.stdin.end('q')
  motion.dispose()
  clearInterval(pump)
}
