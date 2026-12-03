import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { setTimeout as wait } from 'node:timers/promises'
import {
  windowsMotion,
  stagger,
  sequence,
  viewportEnter,
  scrollLinked,
  scrollSource,
  animateLayout,
  layoutFrame,
  pointerFollow,
  pointerSource,
} from '../../dist/desktop/windows.js'

const { Windows, XamlWindow, native } = createRequire(import.meta.url)(
  '@nativescript/windows-napi',
)
const Xaml = Windows.UI.Xaml
const window = new XamlWindow({
  title: 'Jolt Desktop Regions',
  theme: 'light',
  topmost: true,
})
const scroll = new Xaml.Controls.ScrollViewer()
const rows = new Xaml.Controls.StackPanel()
const views = Array.from({ length: 12 }, (_, index) => {
  const item = new Xaml.Controls.Button()
  item.Content = 'Shelf ' + (index + 1)
  item.Height = 58
  rows.Children.Append(item)
  return item
})
scroll.Content = rows
window.content = scroll
window.place({ width: 560, height: 300 })
window.show()
const pump = setInterval(() => native.pumpMessages(), 5)
const owners = views.map((view) =>
  windowsMotion(view, Windows, { reducedMotion: 'never' }),
)
const cleanup = []
const done = async (handle) =>
  assert.equal(
    await Promise.race([handle.finished, wait(5000).then(() => 'timeout')]),
    true,
  )
let recorder, recorded
try {
  await wait(450)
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
  const arrival = stagger(
    owners.slice(0, 3),
    { opacity: [0.1, 1], x: [32, 0] },
    { duration: 500, stagger: 250 },
  )
  await wait(180)
  assert(owners[0].read('opacity') > owners[2].read('opacity'))
  arrival.suspend()
  const held = owners[0].read('x')
  await wait(120)
  assert(Math.abs(owners[0].read('x') - held) < 1)
  arrival.resume()
  await done(arrival)
  await done(
    sequence(
      owners.slice(0, 3).map((owner, i) => ({
        owner,
        at: i * 120,
        values: { scale: [1, 1.06, 1] },
        transition: { duration: 300 },
      })),
    ),
  )
  const measure = (view) => layoutFrame(view, Windows)
  const play = animateLayout(owners, measure)
  rows.Children.RemoveAt(0)
  rows.Children.InsertAt(1, views[0])
  rows.UpdateLayout()
  let removed = false
  const retained = owners.filter((_, i) => i !== 2)
  await done(
    play(retained, {
      exit: 'fadeOut',
      transition: { duration: 500 },
      onExit() {
        rows.Children.RemoveAt(2)
        removed = true
      },
    }),
  )
  assert(removed)
  const source = scrollSource(scroll)
  const last = owners[8]
  last.animate({ opacity: 0 }, { reducedMotion: true })
  const entry = viewportEnter(
    source,
    [last],
    { opacity: [0, 1] },
    { amount: 0.5, transition: { duration: 400 } },
  )
  cleanup.push(entry.dispose)
  cleanup.push(scrollLinked(source, owners[9], { x: [0, 75] }, { range: [0, 240] }))
  scroll.ChangeView(null, 300, null, true)
  await wait(900)
  assert(last.read('opacity') > 0.99)
  assert(Math.abs(owners[9].read('x') - 75) < 1)
  scroll.ChangeView(null, 0, null, true)
  await wait(100)
  assert(owners[9].read('x') < 1)
  const loop = owners[0].animate(
    { y: [0, 20] },
    { duration: 500, repeat: Infinity, repeatType: 'reverse', repeatDelay: 120 },
  )
  await wait(310)
  owners[0].suspend()
  const height = owners[0].read('y')
  assert(
    height > 1,
    'Loop position before hold: ' +
      height +
      ', root visible: ' +
      views[0].XamlRoot?.IsHostVisible,
  )
  await wait(160)
  assert(Math.abs(owners[0].read('y') - height) < 1)
  owners[0].resume()
  await wait(980)
  loop.stop()
  assert.equal(await loop.finished, false)
  views[0].Content = 'Detach and resume the spring'
  const detached = owners[0].animate(
    { x: [0, 65] },
    { type: 'spring', stiffness: 130, damping: 17, repeat: Infinity, repeatDelay: 160 },
  )
  await wait(180)
  // The earlier layout mutation moved Shelf 1 to index 1.
  assert.equal(rows.Children.GetAt(1).Content, views[0].Content)
  rows.Children.RemoveAt(1)
  rows.UpdateLayout()
  await wait(100)
  const position = owners[0].read('x')
  await wait(420)
  assert(
    Math.abs(owners[0].read('x') - position) < 1,
    'Detached position ' +
      position +
      ' then ' +
      owners[0].read('x') +
      ', is loaded ' +
      views[0].IsLoaded,
  )
  rows.Children.InsertAt(1, views[0])
  await wait(480)
  detached.pause()
  detached.cancel()
  assert.equal(await detached.finished, false)
  owners[0].animate({ x: 0 }, { reducedMotion: true })
  // Send native mouse input over the first two rows through the hosted HWND.
  const region = Xaml.Markup.XamlReader.Load(
    '<Border xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation" Height="58" Width="300" HorizontalAlignment="Left" Background="LightBlue" />',
  )
  rows.Children.InsertAt(0, region)
  rows.UpdateLayout()
  const diagnostics = []
  for (const ev of ['PointerEntered', 'PointerMoved', 'PointerExited'])
    region[ev] = (sender, args) => {
      try {
        diagnostics.push([
          ev,
          typeof args?.GetCurrentPoint,
          args?.GetCurrentPoint(region)?.Position?.X,
        ])
      } catch (error) {
        diagnostics.push([ev, String(error)])
      }
    }
  const input = pointerSource(region)
  const observations = []
  cleanup.push(
    input.subscribe((p) => {
      observations.push(p)
    }),
  )
  cleanup.push(pointerFollow(input, owners[0], { x: 60, y: 0 }))
  const rect = region
    .TransformToVisual(scroll)
    .TransformPoint({ X: region.ActualWidth * 0.85, Y: region.ActualHeight / 2 })
  const { execFile } = await import('node:child_process')
  const { promisify } = await import('node:util')
  const moveMouse = (x, y) =>
    promisify(execFile)(
      'pwsh',
      [
        '-NoProfile',
        '-File',
        'benchmarks/desktop-motion/window-pointer.ps1',
        String(window.hwnd),
        String(x),
        String(y),
      ],
      { windowsHide: true },
    )
  XamlWindow.activateWindow(window.hwnd)
  let excursion = 0
  const sample = setInterval(() => {
    excursion = Math.max(excursion, owners[0].read('x'))
  }, 12)
  try {
    await moveMouse(Math.round(rect.X), Math.round(rect.Y))
    await wait(650)
  } finally {
    clearInterval(sample)
  }
  assert(
    excursion > 10,
    'Expected native pointer movement, events: ' +
      JSON.stringify([diagnostics, observations]),
  )
  assert(Math.abs(owners[0].read('x')) < 2, 'Return on pointer exit')
  owners[0].configure({ reducedMotion: 'always' })
  await done(owners[0].animate({ x: [0, 30] }, { repeat: Infinity }))
  assert.equal(owners[0].read('x'), 0)
  console.log('Windows region, layout, scroll, loop, pointer and reduction passed.')
} finally {
  if (recorder) {
    recorder.stdin.end('q')
    assert.equal((await recorded)[0], 0)
  }
  for (const dispose of cleanup) dispose()
  for (const owner of owners) owner.dispose()
  clearInterval(pump)
  window.close()
}
