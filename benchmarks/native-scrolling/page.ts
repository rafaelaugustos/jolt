import { animate as motionAnimate, scroll as motionScroll } from 'motion'
import { gsap } from 'gsap'
import { Draggable } from 'gsap/Draggable'
import { InertiaPlugin } from 'gsap/InertiaPlugin'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { createWebRuntime, type WebRuntime } from '../../src/web/public.js'
import { bottomSheet } from '../../src/web/entries/bottom-sheet.js'
import { drag } from '../../src/web/entries/gestures.js'
import { carousel } from '../../src/web/entries/scroll-snap.js'
import { scrollHeader } from '../../src/web/entries/scroll.js'

gsap.registerPlugin(Draggable, InertiaPlugin, ScrollTrigger)

export type Scene = 'sheet' | 'carousel' | 'header'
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

/**
 * A 200 px blue header over a list collapses to 64 px over the first 136 px of
 * scrolling. Every variant scrolls natively; only the header's motion differs.
 */
function header(variant: Variant) {
  const expanded = 200,
    minimum = 64,
    range = expanded - minimum
  stage.innerHTML =
    '<div id="feed"><div id="rows">' +
    Array.from({ length: 40 }, (_, i) => `<div class="row">Row ${i + 1}</div>`).join('') +
    '</div></div><div id="cover"><div id="cover-title">Library</div></div><div id="cover-small">Library</div>'
  const feed = document.getElementById('feed')!,
    cover = document.getElementById('cover')!,
    title = document.getElementById('cover-title')!,
    small = document.getElementById('cover-small')!
  go = () => feed.scrollTo({ top: 300, behavior: 'smooth' })
  if (variant === 'jolt-gestures' || variant === 'jolt-scroll') {
    runtime = createWebRuntime(document, { reducedMotion: 'never' })
    const controller = scrollHeader(runtime, feed, {
      header: cover,
      title,
      toolbarTitle: small,
      minimum,
      execution: variant === 'jolt-scroll' ? 'auto' : 'scheduler',
    })
    stage.dataset.execution = controller.execution
    return
  }
  document.getElementById('rows')!.style.paddingTop = `${expanded}px`
  small.style.opacity = '0'
  if (variant === 'motion') {
    const max = feed.scrollHeight - feed.clientHeight,
      at = range / max
    const stops = [
      motionScroll(
        motionAnimate(
          cover,
          {
            transform: [
              'translateY(0px)',
              `translateY(${-range}px)`,
              `translateY(${-range}px)`,
            ],
          },
          { ease: 'linear', times: [0, at, 1] },
        ),
        { container: feed },
      ),
      motionScroll(
        motionAnimate(
          title,
          { opacity: [1, 0, 0] },
          { ease: 'linear', times: [0, at * 0.7, 1] },
        ),
        { container: feed },
      ),
      motionScroll(
        motionAnimate(
          small,
          { opacity: [0, 0, 1, 1] },
          { ease: 'linear', times: [0, at * 0.55, at * 0.95, 1] },
        ),
        { container: feed },
      ),
    ]
    cleanup.push(() => stops.forEach((stop) => stop()))
    return
  }
  const timeline = gsap.timeline({
    scrollTrigger: { scroller: feed, start: 0, end: range, scrub: true },
  })
  timeline
    .to(cover, { y: -range, ease: 'none', duration: 1 }, 0)
    .to(title, { opacity: 0, ease: 'none', duration: 0.7 }, 0)
    .fromTo(small, { opacity: 0 }, { opacity: 1, ease: 'none', duration: 0.4 }, 0.55)
  cleanup.push(() => {
    timeline.scrollTrigger?.kill()
    timeline.kill()
  })
}

const blockMs = 2000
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
    else if (scene === 'header') header(variant)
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

/**
 * Devices: the first touch calibrates, then either the next touch or a tap on Go starts
 * the block. The marker turns white in the frame before the block and black after it,
 * so a screen recording shows the block window.
 */
const params = new URL(location.href).searchParams
if (params.has('device')) {
  document.body.classList.add('device')
  const post = (body: object) =>
    void fetch('/report', {
      method: 'POST',
      body: JSON.stringify({ ...body, id: params.get('run') }),
    }).catch(() => {})
  const marker = document.getElementById('marker')!,
    start = document.getElementById('go')!
  const ms = Number(params.get('ms') ?? blockMs),
    delay = Number(params.get('delay') ?? 120)
  const marked = () =>
    new Promise<void>((done) => {
      marker.style.background = '#fff'
      requestAnimationFrame(() =>
        setTimeout(() => {
          const from = now()
          block(ms)
          const to = now()
          marker.style.background = '#000'
          post({ block: [from, to] })
          done()
        }),
      )
    })
  bench.setup(params.get('scene') as Scene, params.get('variant') as Variant)
  post({ ready: true })
  let touches = 0
  document.addEventListener(
    'touchstart',
    (event) => {
      const touch = event.changedTouches[0]!
      post({
        touch: [touch.clientX, touch.clientY],
        dpr: devicePixelRatio,
        execution: stage.dataset.execution,
      })
      if (++touches === 2 && params.get('input') === 'touch')
        setTimeout(() => void marked(), delay)
    },
    { passive: true, capture: true },
  )
  start.addEventListener('click', () => {
    go()
    requestAnimationFrame(() => requestAnimationFrame(() => void marked()))
  })
}
