import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { setTimeout as wait } from 'node:timers/promises'
import { windowsMotion } from '../../dist/desktop/windows.js'
const { Windows, XamlWindow, native } = createRequire(import.meta.url)(
  '@nativescript/windows-napi',
)
const Xaml = Windows.UI.Xaml
const window = new XamlWindow({ title: 'Jolt Desktop Origin', theme: 'light' })
const panel = new Xaml.Controls.StackPanel()
const status = new Xaml.Controls.TextBlock()
status.Text = 'Ready'
const card = new Xaml.Controls.Button()
card.Content = 'Jolt card'
card.Width = 200
card.Height = 80
card.RenderTransformOrigin = { X: 0, Y: 0 }
panel.Children.Append(card)
panel.Children.Append(status)
window.content = panel
window.place({ width: 560, height: 300 })
window.show()
const pump = setInterval(() => native.pumpMessages(), 8)
const motion = windowsMotion(card, Windows, { reducedMotion: 'always' })
window.on('closed', () => motion.dispose())
const origin = () => {
  const point = card.RenderTransformOrigin
  return [Number(point.X), Number(point.Y)]
}
const near = (actual, expected, tolerance, name) =>
  actual.forEach((value, i) =>
    assert(
      Math.abs(value - expected[i]) <= tolerance,
      `${name}: [${actual}] ≠ [${expected}]`,
    ),
  )
const centre = () => {
  const point = card
    .TransformToVisual(panel)
    .TransformPoint({ X: card.ActualWidth / 2, Y: card.ActualHeight / 2 })
  return [Number(point.X), Number(point.Y)]
}
try {
  await wait(850)
  const initial = origin()
  near(initial, [0.5, 0.5], 0, 'centre origin')
  let resting = centre()
  console.log('resting centre', resting)
  const settle = async (animation, name) => {
    assert.equal(await animation.finished, true)
    await wait(120)
    console.log(name, 'centre', centre())
    near(centre(), resting, 0.01, name + ' keeps the centre')
  }

  status.Text = "animate('scaleX', 0.5)"
  await settle(motion.animate('scaleX', 0.5), 'scaleX 0.5')
  status.Text = "animate('rotate', 90)"
  await settle(motion.animate('rotate', 90), 'rotate 90')
  await settle(motion.animate({ scale: 0.5 }), 'scale 0.5')
  const composite = card.RenderTransform
  near(
    [Number(composite.CenterX), Number(composite.CenterY)],
    [0, 0],
    0,
    'composite centre',
  )

  status.Text = 'Resized to 300 × 120 while scaled'
  card.Width = 300
  card.Height = 120
  await wait(400)
  near([card.ActualWidth, card.ActualHeight], [300, 120], 0.5, 'resized')
  resting = centre()
  console.log('centre after the resize', resting)
  await settle(motion.animate({ scale: 1, rotate: 0 }), 'scale 1 after the resize')

  motion.configure({ origin: { x: 0, y: 0 } })
  near(origin(), [0, 0], 0, 'top-left origin')
  const corner = card.TransformToVisual(panel).TransformPoint({ X: 0, Y: 0 })
  assert.equal(await motion.animate({ scale: 0.5 }).finished, true)
  await wait(120)
  const moved = card.TransformToVisual(panel).TransformPoint({ X: 0, Y: 0 })
  near(
    [Number(moved.X), Number(moved.Y)],
    [Number(corner.X), Number(corner.Y)],
    0.01,
    'top-left corner stays',
  )
  status.Text = 'Finished'
  await wait(300)
  motion.dispose()
  near(origin(), [0, 0], 0, 'disposal restores the element origin')
} finally {
  motion.dispose()
  clearInterval(pump)
  window.close()
}
