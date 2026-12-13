import { animate as motionAnimate } from 'motion'
import { gsap } from 'gsap'
import { Draggable } from 'gsap/Draggable'
import { InertiaPlugin } from 'gsap/InertiaPlugin'
import { createWebRuntime, type WebRuntime } from '../../src/web/public.js'
import { bottomSheet } from '../../src/web/entries/bottom-sheet.js'
import { drag } from '../../src/web/entries/gestures.js'
import { carousel } from '../../src/web/entries/scroll-snap.js'

gsap.registerPlugin(Draggable, InertiaPlugin)

export type Scene = 'sheet' | 'carousel'
export type Variant = 'jolt-gestures' | 'jolt-scroll' | 'motion' | 'gsap'

const stage = document.getElementById('stage')!
const height = 640,
  low = 160,
  high = 560,
  slides = 5,
  step = 300
const spring = { duration: 420, bounce: 0 }
let runtime: WebRuntime | undefined
let go: () => void = () => {}
let cleanup: (() => void)[] = []

/** Pointer drag for the hand-built Motion variants: follows input, then springs. */
function pointerDrag(
  surface: HTMLElement,
  axis: 'x' | 'y',
  read: () => number,
  write: (value: number) => void,
  release: (value: number, velocity: number) => void,
) {
  let start: { id: number; origin: number; value: number } | undefined
  const samples: { t: number; v: number }[] = []
  const along = (event: PointerEvent) => (axis === 'x' ? event.clientX : event.clientY)
  const down = (event: PointerEvent) => {
    start = { id: event.pointerId, origin: along(event), value: read() }
    samples.length = 0
    surface.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent) => {
    if (!start || event.pointerId !== start.id) return
    const value = start.value + along(event) - start.origin
    write(value)
    samples.push({ t: event.timeStamp, v: value })
    if (samples.length > 6) samples.shift()
  }
  const up = (event: PointerEvent) => {
    if (!start || event.pointerId !== start.id) return
    start = undefined
    const first = samples[0],
      last = samples.at(-1)
    const velocity =
      first && last && last.t > first.t
        ? ((last.v - first.v) / (last.t - first.t)) * 1000
        : 0
    release(read(), velocity)
  }
  surface.addEventListener('pointerdown', down)
  surface.addEventListener('pointermove', move)
  surface.addEventListener('pointerup', up)
  surface.addEventListener('pointercancel', up)
  return () => {
    surface.removeEventListener('pointerdown', down)
    surface.removeEventListener('pointermove', move)
    surface.removeEventListener('pointerup', up)
    surface.removeEventListener('pointercancel', up)
  }
}

const nearest = (stops: readonly number[], value: number) =>
  stops.reduce((best, stop) =>
    Math.abs(stop - value) < Math.abs(best - value) ? stop : best,
  )

function sheet(variant: Variant) {
  stage.innerHTML =
    '<div id="backdrop"></div><div id="panel"><div id="handle"></div></div>'
  const panel = document.getElementById('panel')!,
    handle = document.getElementById('handle')!
  if (variant === 'jolt-gestures' || variant === 'jolt-scroll') {
    runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const controller = bottomSheet(runtime, panel, {
      host: stage,
      handle,
      backdrop: document.getElementById('backdrop')!,
      snap: [low, high],
      dismissible: false,
      keyboard: 'none',
      spring,
      execution: variant === 'jolt-scroll' ? 'scroll' : 'gestures',
    })
    stage.dataset.execution = controller.execution
    controller.open(low)
    go = () => controller.expand()
    return
  }
  const stops = [height - high, height - low]
  panel.style.top = '0px'
  let y = height - low
  const place = (value: number) => {
    y = value
    panel.style.transform = `translateY(${value}px)`
  }
  place(y)
  if (variant === 'motion') {
    const settle = (target: number) => {
      const from = y
      y = target
      motionAnimate(
        panel,
        { transform: [`translateY(${from}px)`, `translateY(${target}px)`] },
        { type: 'spring', duration: spring.duration / 1000, bounce: 0 },
      )
    }
    cleanup.push(
      pointerDrag(
        handle,
        'y',
        () => y,
        place,
        (value, velocity) => settle(nearest(stops, value + velocity * 0.2)),
      ),
    )
    go = () => settle(stops[0]!)
    return
  }
  gsap.set(panel, { y })
  const [draggable] = Draggable.create(panel, {
    type: 'y',
    trigger: handle,
    inertia: true,
    bounds: { minY: stops[0]!, maxY: stops[1]! },
    snap: { y: stops },
  })
  cleanup.push(() => draggable!.kill())
  go = () => {
    gsap.to(panel, { y: stops[0]!, duration: spring.duration / 1000, ease: 'power3.out' })
  }
}

function track(variant: Variant) {
  stage.innerHTML =
    '<div id="track">' +
    Array.from(
      { length: slides },
      (_, i) => `<div class="slide${i === 1 ? ' mark' : ''}"></div>`,
    ).join('') +
    '</div>'
  const element = document.getElementById('track')!
  const stops = Array.from({ length: slides }, (_, i) => -i * step)
  if (variant === 'jolt-scroll') {
    runtime = createWebRuntime(document, { reducedMotion: 'never' })
    element.dataset.native = ''
    const controller = carousel(runtime, element, { align: 'center', keyboard: false })
    go = () => controller.next()
    return
  }
  if (variant === 'jolt-gestures') {
    runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const controller = drag(runtime, element, {
      axis: 'x',
      release: 'decay',
      bounds: { left: stops.at(-1)!, right: 0 },
      snap: stops,
    })
    cleanup.push(() => controller.dispose())
    go = () => {
      controller.dispose()
      runtime!.animate(element, { x: [0, -step] }, { type: 'spring', ...spring })
    }
    return
  }
  let x = 0
  const place = (value: number) => {
    x = value
    element.style.transform = `translateX(${value}px)`
  }
  if (variant === 'motion') {
    const settle = (target: number) => {
      const from = x
      x = target
      motionAnimate(
        element,
        { transform: [`translateX(${from}px)`, `translateX(${target}px)`] },
        { type: 'spring', duration: spring.duration / 1000, bounce: 0 },
      )
    }
    cleanup.push(
      pointerDrag(
        element,
        'x',
        () => x,
        place,
        (value, velocity) => settle(nearest(stops, value + velocity * 0.2)),
      ),
    )
    go = () => settle(-step)
    return
  }
  const [draggable] = Draggable.create(element, {
    type: 'x',
    inertia: true,
    bounds: { minX: stops.at(-1)!, maxX: 0 },
    snap: { x: stops },
  })
  cleanup.push(() => draggable!.kill())
  go = () => {
    gsap.to(element, { x: -step, duration: spring.duration / 1000, ease: 'power3.out' })
  }
}

/** Busy main thread, as one long task would hold it. */
function block(ms: number) {
  const end = performance.now() + ms
  while (performance.now() < end) {}
}
const now = () => performance.timeOrigin + performance.now()
const frame = () => new Promise(requestAnimationFrame)

const bench = {
  setup(scene: Scene, variant: Variant) {
    for (const dispose of cleanup.splice(0)) dispose()
    runtime?.dispose()
    runtime = undefined
    delete stage.dataset.execution
    if (scene === 'sheet') sheet(variant)
    else track(variant)
  },
  /** Start the move, give it two frames, then hold the main thread. */
  async goAndBlock(ms: number) {
    const started = now()
    go()
    await frame()
    await frame()
    const from = now()
    block(ms)
    return { started, from, to: now() }
  },
  /** Hold the main thread once input is under way. */
  blockAfter(delay: number, ms: number) {
    return new Promise<{ from: number; to: number }>((resolve) =>
      setTimeout(() => {
        const from = now()
        block(ms)
        resolve({ from, to: now() })
      }, delay),
    )
  },
  async idle() {
    await frame()
    await frame()
  },
}
declare global {
  interface Window {
    bench: typeof bench
  }
}
window.bench = bench
