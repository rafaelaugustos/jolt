import {
  Application,
  Color,
  GridLayout,
  Label,
  Page,
  StackLayout,
  View,
} from '@nativescript/core'
import { configure, loader } from '../dist/index.js'
import { currentAndroidLoop } from '../dist/driver/android-loading.js'
import { busyWork } from '../demo/src/busy-work'

const delay = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
const tile = (view: View) =>
  currentAndroidLoop(view) as org.rafaelaugusto.jolt.LoaderLayer
// Production builds can drop console.log calls, including argument evaluation.
function report(key: string, value: object) {
  android.util.Log.i('JoltLoaders', key + ' ' + JSON.stringify(value))
}
const styles = ['dots', 'bars', 'ring'] as const

function create() {
  const page = new Page()
  page.actionBarHidden = true
  page.backgroundColor = new Color('#0c1528')
  const stack = new StackLayout()
  stack.verticalAlignment = 'middle'
  stack.padding = 20
  page.content = stack
  function text(title: string, size: number, color = '#f8fafc') {
    const label = new Label()
    label.text = title
    label.fontSize = size
    label.color = new Color(color)
    label.marginTop = 15
    label.marginBottom = 6
    stack.addChild(label)
    return label
  }
  function row(title: string, color: string) {
    text(title, 16, color)
    const grid = new GridLayout()
    grid.columns = '*,*,*'
    grid.height = 104
    grid.backgroundColor = new Color('#17253b')
    grid.borderRadius = 16
    stack.addChild(grid)
    return styles.map((_, index) => {
      const slot = new GridLayout()
      GridLayout.setColumn(slot, index)
      grid.addChild(slot)
      return slot
    })
  }
  text('Jolt   /   Android', 24)
  text('300 ms of busy JavaScript', 17, '#bacbe2')
  const blue = '#5eead4',
    amber = '#fbbf24'
  const fast = row('RenderThread   ·   1,200 ms', blue)
  const slow = row('UI thread   ·   1,201 ms', amber)
  const status = text('Preparing', 15)
  const marker = new GridLayout()
  marker.height = 8
  marker.horizontalAlignment = 'left'
  marker.width = 24
  marker.backgroundColor = new Color(amber)
  stack.addChild(marker)
  const run = async () => {
    const slots = fast.concat(slow)
    const handles = slots.map((slot, i) =>
      loader(slot, {
        style: styles[i % 3],
        size: 72,
        color: i < 3 ? blue : amber,
        duration: i < 3 ? 1200 : 1201,
      }),
    )
    await delay(600)
    const vectors = slots.map((slot) => tile(slot).isVector())
    const rects = slots.concat(marker).map((view) => {
      const where = view.getLocationOnScreen()!
      const density = view.android.getResources().getDisplayMetrics().density
      return [
        Math.round(where.x * density),
        Math.round(where.y * density),
        view.android.getWidth(),
        view.android.getHeight(),
      ]
    })
    report('START', { vectors, rects })
    if (vectors.join() !== 'true,true,true,false,false,false') {
      status.text = 'Vector recipes unavailable'
      return
    }
    for (let i = 0; i < 6; i++) {
      status.text = 'JavaScript free'
      marker.backgroundColor = new Color(blue)
      await delay(1050 + i * 67)
      status.text = 'JavaScript busy   ·   300 ms'
      marker.backgroundColor = new Color(amber)
      await delay(80)
      const trial = busyWork()
      report('BUSY', trial)
      if (trial.elapsedMs < 300) throw new Error('Interrupted CPU loop')
    }
    status.text = 'Pause and resume'
    marker.backgroundColor = new Color(blue)
    handles.forEach((h) => h.pause())
    const phases = fast.map((v) => tile(v).getPhase())
    await delay(400)
    const held = fast.every(
      (v, i) => tile(v).isHeld() && tile(v).getPhase() === phases[i],
    )
    handles.forEach((h) => {
      h.suspend()
      h.play()
    })
    const suspended = fast.every((v) => tile(v).isHeld())
    handles.forEach((h) => h.resume())
    await delay(1500)
    const resumed = fast.every((v) => tile(v).isVector())
    status.text = 'Reduce Motion'
    configure({ reducedMotion: 'always' })
    await delay(400)
    const still = fast.every((v) => !tile(v).isAnimated() && !tile(v).isVector())
    configure({ reducedMotion: 'user' })
    await delay(500)
    const restored = fast.every((v) => tile(v).isVector())
    fast.forEach((v) => (v.visibility = 'hidden'))
    await delay(400)
    const hidden = fast.every((v) => !tile(v).isVector())
    fast.forEach((v) => (v.visibility = 'visible'))
    await delay(1600)
    const shown = fast.every((v) => tile(v).isVector())
    const beforeDetach = fast.map(tile)
    const parent = fast[0]!.parent as GridLayout
    fast.forEach((slot) => parent.removeChild(slot))
    await delay(200)
    const detached = beforeDetach.every((l) => l.isDisposed() && !l.isVector())
    fast.forEach((slot) => parent.addChild(slot))
    await delay(600)
    const attached = fast.every((slot) => tile(slot).isVector())
    const layers = slots.map(tile)
    handles.forEach((h) => {
      h()
      h()
    })
    const disposed = layers.every((l) => l.isDisposed() && !l.isVector())
    const checks = {
      held,
      suspended,
      resumed,
      still,
      restored,
      hidden,
      shown,
      detached,
      attached,
      disposed,
    }
    report('LIFECYCLE', checks)
    status.text = Object.values(checks).every(Boolean)
      ? 'All checks passed'
      : 'Check lifecycle'
  }
  page.once('loaded', () =>
    setTimeout(
      () => run().catch((error) => report('ERROR', { error: String(error) })),
      700,
    ),
  )
  return page
}
Application.run({ create })
