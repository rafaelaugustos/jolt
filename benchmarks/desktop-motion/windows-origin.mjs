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
panel.Children.Append(card)
panel.Children.Append(status)
window.content = panel
window.place({ width: 560, height: 300 })
window.show()
const pump = setInterval(() => native.pumpMessages(), 8)
const motion = windowsMotion(card, Windows, { reducedMotion: 'always' })
window.on('closed', () => motion.dispose())
const composite = () => card.RenderTransform
const pivot = () => [Number(composite().CenterX), Number(composite().CenterY)]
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
let presented = true
try {
  await wait(850)
  try {
    centre()
  } catch (error) {
    presented = false
    console.log(
      'TransformToVisual is not projected; checking CenterX/CenterY only:',
      error,
    )
  }
  let resting = presented ? centre() : undefined
  const settle = async (animation, name) => {
    assert.equal(await animation.finished, true)
    await wait(120)
    console.log(name, 'pivot', pivot(), presented ? 'centre ' + centre() : '')
    if (resting) near(centre(), resting, 0.01, name + ' keeps the centre')
  }

  status.Text = "animate('scaleX', 0.5)"
  await settle(motion.animate('scaleX', 0.5), 'scaleX 0.5')
  near(pivot(), [100, 40], 0.001, 'centre pivot')
  status.Text = "animate('rotate', 90)"
  await settle(motion.animate('rotate', 90), 'rotate 90')
  await settle(motion.animate({ scale: 0.5 }), 'scale 0.5')

  status.Text = 'Resized to 300 × 120 while scaled'
  card.Width = 300
  card.Height = 120
  await wait(400)
  near(pivot(), [150, 60], 0.001, 'pivot after the resize')
  if (presented) {
    resting = centre()
    console.log('centre after the resize', resting)
    await settle(motion.animate({ scale: 1, rotate: 0 }), 'scale 1 after the resize')
  }

  motion.configure({ origin: { x: 0, y: 0 } })
  near(pivot(), [0, 0], 0.001, 'top-left origin')
  motion.configure({ origin: { x: 1, y: 0.5 } })
  near(pivot(), [300, 60], 0.001, 'right-centre origin')
  status.Text = 'Finished'
  await wait(300)
  motion.dispose()
  card.Width = 200
  await wait(300)
  near(pivot(), [300, 60], 0.001, 'a disposed owner stops following the size')
} finally {
  motion.dispose()
  clearInterval(pump)
  window.close()
}
