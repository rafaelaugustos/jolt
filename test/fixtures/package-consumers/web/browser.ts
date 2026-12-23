import { audioCue } from '@rafaelaugusto/jolt/web/audio'
import { recordElements } from '@rafaelaugusto/jolt/web/record'
import { stageScene } from '@rafaelaugusto/jolt/scene/stage'
import { createRecorder } from '@rafaelaugusto/jolt/scene/record'
import { createMotionInspector, springCode } from '@rafaelaugusto/jolt/web/inspector'
import { recordInteraction, replayInteraction } from '@rafaelaugusto/jolt/web/testing'
import {
  createWebRuntime,
  sequence,
  type WebAnimation,
  type WebRuntime,
  type WebElementScrollRange,
} from '@rafaelaugusto/jolt/web'
import { fullEngine } from '@rafaelaugusto/jolt/web/engine'
import { press } from '@rafaelaugusto/jolt/web/press'
import {
  scrollLinked,
  viewportEnter,
  scrollValue,
  scrollHeader,
} from '@rafaelaugusto/jolt/web/scroll'
import {
  particles,
  confetti,
  liquid,
  imageEffect,
  gradient as webGradient,
  shimmer as webShimmer,
  loader as webLoader,
  conceal,
  reveal,
  symbolEffect,
} from '@rafaelaugusto/jolt/web/effects'
import { blur } from '@rafaelaugusto/jolt/web/blur'
import { shape } from '@rafaelaugusto/jolt/web/shapes'
import {
  dropZones,
  pointerFollow,
  drag as webDrag,
  gestures,
} from '@rafaelaugusto/jolt/web/gestures'
import { dragValue } from '@rafaelaugusto/jolt/web/value-drag'
import {
  withTimelineCues,
  seekableTimeline,
  timeline,
} from '@rafaelaugusto/jolt/web/timeline'
import { drawPath } from '@rafaelaugusto/jolt/web/stroke'
import {
  motionValue,
  bind,
  springValue,
  playbackProgress,
} from '@rafaelaugusto/jolt/web/values'
import { motionStates } from '@rafaelaugusto/jolt/web/states'
import { diagnostics as webDiagnostics } from '@rafaelaugusto/jolt/web/diagnostics'
import { sharedLayout } from '@rafaelaugusto/jolt/web/shared-layout'
import { animateItems } from '@rafaelaugusto/jolt/web/lists'
import { animateSize, animateLayout } from '@rafaelaugusto/jolt/web/layout'
import { decay, physicsWorld } from '@rafaelaugusto/jolt/web/physics'
import { zoomable } from '@rafaelaugusto/jolt/web/zoom'
import { reorder as webReorder } from '@rafaelaugusto/jolt/web/reorder'
import { animateText, rollTo } from '@rafaelaugusto/jolt/web/text'
import { onKeyboard, followKeyboard } from '@rafaelaugusto/jolt/web/keyboard'
import { bottomSheet } from '@rafaelaugusto/jolt/web/bottom-sheet'
import { bottomSheet as gestureSheet } from '@rafaelaugusto/jolt/web/gesture-sheet'
import { bottomSheet as scrollSheet } from '@rafaelaugusto/jolt/web/scroll-sheet'
import { interactiveModal } from '@rafaelaugusto/jolt/web/interactive-navigation'
import { sharedNavigation } from '@rafaelaugusto/jolt/web/shared-navigation'
import { glass } from '@rafaelaugusto/jolt/web/glass'
import { haptic } from '@rafaelaugusto/jolt/web/haptics'
import { property } from '@rafaelaugusto/jolt/web/property'
import { rig2d } from '@rafaelaugusto/jolt/web/rig'
import { sensor } from '@rafaelaugusto/jolt/web/sensors'
import { carousel, swipeToDismiss } from '@rafaelaugusto/jolt/web/scroll-snap'
import { interaction, type MotionDocument } from '@rafaelaugusto/jolt/web/interaction'

const surface = document.getElementById('card')!
const motion: WebRuntime = createWebRuntime(document, { reducedMotion: 'never' })
const animation: WebAnimation = motion.animate(
  surface,
  { x: [0, 100], opacity: [0.5, 1] },
  { duration: 150, ease: 'linear' },
)
const result = document.getElementById('result')!
void animation.finished.then((completed) => {
  const matrix = new DOMMatrix(getComputedStyle(surface).transform)
  result.textContent = JSON.stringify({
    completed,
    x: matrix.e,
    opacity: Number(getComputedStyle(surface).opacity),
    methods: Object.keys(motion).sort(),
  })
  motion.set(surface, { scale: 1.1 })
  const feedback = press(motion, surface, { scale: 0.96 })
  feedback.update({ loading: false })
  window.addEventListener('pagehide', () => motion.dispose(), { once: true })
})

// Check the experimental facade without publishing implementation/driver APIs.
function typeBoundary(context: WebRuntime) {
  const effects = context.scope()
  const range: WebElementScrollRange = {
    element: surface,
    start: 'start end',
    end: 'end start',
  }
  const child = document.createElement('div')
  scrollLinked(effects, document, child, { x: [0, -220] }, { range }).refresh()
  // @ts-expect-error Alignments use element and viewport edges.
  range.start = 'top bottom'
  const emitter = particles(effects, surface, {
    shape: 'ring',
    source: 'bottom',
    rate: 20,
  })
  emitter.pause()
  emitter.resume()
  emitter()
  confetti(effects, surface, { count: 60 }).dispose()
  blur(effects, surface, { amount: 0.3 }).animate(0.8, 'smooth').pause()
  glass(effects, surface, { amount: 0.2 }).dispose()
  const glow = { level: 0 }
  property(effects, glow, {
    name: 'consumer/glow',
    units: ['intensity'],
    read: () => glow.level,
    write: (_, value: number) => {
      glow.level = value
    },
    encode: (value) => [value],
    decode: (values) => values[0]!,
  })
  rig2d(
    effects,
    { parts: { body: { rest: { rotate: 0 } } }, poses: { rest: {} } },
    { body: surface },
  )
  sensor(effects, 'rotation').dispose()
  haptic(effects, 'light')
  const vector = shape(effects, surface, { d: 'M0 0 L20 20', viewBox: [0, 0, 40, 40] })
  vector.animate({ d: 'M0 20 L20 0', strokeEnd: 0.5 }).progress = 0.5
  const raster = document.createElement('img')
  liquid(effects, raster).resume()
  imageEffect(effects, raster, 'dissolve', { to: raster, paused: true }).reverse()
  // @ts-expect-error Pixel effects require an image, not an arbitrary container.
  liquid(effects, surface)
  // @ts-expect-error Shape topology is described by an SVG path string.
  shape(effects, surface, { d: 12, viewBox: [0, 0, 40, 40] })
  effects.dispose()
  // @ts-expect-error Diagnostics are internal, not part of the package API.
  context.inspect(surface)
  fullEngine(context)
  context.animate(surface, { rotateX: 20, rotateY: -30, shadowRadius: 12 })
  context.animate(surface, { path: 'M0 0 L20 20', orient: true })
  const drop = dropZones(effects, surface, { targets: [{ id: 'zone', target: child }] })
  drop.request('zone')
  withTimelineCues(effects, context.animate(surface, { x: 30 }), [
    { name: 'cue', at: 0, effect: () => {} },
  ])
  const audio = audioCue(document, '/cue.wav')
  effects.add(audio)
  effects.add(audio.play())
  const inspector = createMotionInspector(document, context, { development: true })
  inspector.watch(surface, 'card')
  inspector.dispose()
  springCode({ to: 10, spring: { duration: 400, bounce: 0.2 } })
  void recordInteraction
  void recordElements
  void stageScene
  void createRecorder
  void replayInteraction
  // @ts-expect-error Native elevation is not CSS shadow or ordering.
  context.animate(surface, { elevation: 20 })
  // @ts-expect-error A target must be an actual HTMLElement.
  context.animate({ nativeView: {} }, { x: 10 })
  // @ts-expect-error Stroke drawing requires SVG geometry, not an HTML surface.
  drawPath(context, surface)
  const readonly = motionValue(context, 0).to([0, 1], [0, 100])
  // @ts-expect-error Derived values are readonly.
  readonly.set(1)
  // @ts-expect-error Derived inputs cannot be animated as mutable motion values.
  context.animate(readonly, 1)
  const states = motionStates(context, { card: surface }, { open: { card: { x: 20 } } })
  states.to('open', { card: { duration: 100, ease: 'linear' } })
  // @ts-expect-error Named state inference excludes undeclared states.
  states.to('closed')
  // @ts-expect-error Only declared surface slots may attach.
  states.attach('badge', surface)
  // @ts-expect-error State endpoints cannot be keyframe arrays.
  motionStates(context, { card: surface }, { open: { card: { x: [0, 100] } } })
  // @ts-expect-error Timeline factories must return playable animation handles.
  timeline(context, [() => sequence(context, [])])
  // @ts-expect-error Scroll requires explicit numeric keyframes.
  scrollLinked(context, document, surface, { x: 20 }, { range: [0, 100] })
}
void typeBoundary

document.getElementById('lifecycle')!.addEventListener('click', async () => {
  const diagnostics = webDiagnostics(motion, { development: true })
  const owner = motion.scope()
  const region = document.createElement('div'),
    probe = document.createElement('div')
  region.style.cssText = 'width:200px;height:80px'
  probe.style.cssText = 'width:40px;height:40px;background:orange'
  region.append(probe)
  document.body.append(region)
  const pointer = pointerFollow(owner, region, { spring: false })
  bind(owner, probe, { x: pointer.x })
  const entrance = viewportEnter(owner, probe, {
    keyframes: { opacity: [1, 1] },
    transition: { duration: 10 },
  })
  entrance.dispose()
  const shared = sharedLayout(owner, region, { transition: { duration: 40 } })
  shared.attach(probe, 'probe')
  const result = await shared.transition(() => {
    probe.style.marginLeft = '80px'
  }).finished
  owner.dispose()
  motion.release(probe)
  region.remove()
  document.getElementById('lifecycle-result')!.textContent =
    `${result.status}:${diagnostics.snapshot().resources.scopes}`
  diagnostics.dispose()
})

const input = motionValue(motion, 0)
const follower = springValue(motion, input.to([0, 100], [0, 100]), {
  stiffness: 200,
  damping: 26,
})
const dynamic = document.getElementById('dynamic-card')!
const binding = bind(motion, dynamic, { x: follower })
const geometry = motion.observeGeometry(dynamic)
motion.refresh(dynamic)
const itemOwner = motion.scope()
const item = document.createElement('button')
document.body.append(item)
const collection = animateItems(itemOwner, [{ key: 'first', target: item }], 'fadeInUp', {
  once: true,
})
collection.update([{ key: 'replacement', target: item }])
collection.forget('replacement')
itemOwner.dispose()
if (!collection.disposed) throw new Error('Packed collection scope leaked')
motion.release(item)
item.remove()
const horizontal = scrollValue(motion, document, { axis: 'x' })
horizontal.refresh()
horizontal.dispose()
const scroll = scrollValue(motion, document)
const progress = scroll.to([0, 500], [0, 1])
scroll.refresh()
if (!Number.isFinite(progress.get())) throw new Error('Invalid packed scroll value')
scroll.dispose()
const scrollProbe = document.createElement('div')
document.body.append(scrollProbe)
const linked = scrollLinked(
  motion,
  document,
  scrollProbe,
  { opacity: [0, 1] },
  { range: [0, 500] },
)
linked.refresh()
linked.dispose()
motion.release(scrollProbe)
scrollProbe.remove()
let drag: ReturnType<typeof webDrag> | undefined
const dynamicResult = document.getElementById('dynamic-result')!
document.getElementById('dynamic')!.addEventListener('click', () => {
  input.set(40)
  const stop = follower.subscribe((value) => {
    if (Math.abs(value - 40) > 0.001 || follower.moving) return
    stop()
    binding.dispose()
    drag = webDrag(motion, dynamic, { axis: 'x', snap: { x: [100] } })
    dynamicResult.textContent = 'ready'
  })
})
document.getElementById('dynamic-dispose')!.addEventListener('click', () => {
  drag?.dispose()
  geometry.dispose()
  motion.release(dynamic)
  input.dispose()
  follower.dispose()
  dynamicResult.textContent = 'disposed'
})

document.getElementById('visual')!.addEventListener('click', async () => {
  const group = document.getElementById('visual-group')!
  const first = group.firstElementChild as HTMLElement
  const value = motionValue(motion, 0)
  const color = value.to([0, 1], ['#ff0000', '#0000ff'])
  const live = bind(motion, first, { backgroundColor: color })
  const scene = seekableTimeline(
    motion,
    [
      { value, keyframes: [0, 1], transition: { duration: 100, ease: 'linear' } },
      {
        target: first,
        keyframes: {
          borderTopLeftRadius: ['0px', '24px 12px'],
          borderRightWidth: [0, 8],
        },
        transition: { duration: 100 },
      },
    ],
    { paused: true },
  )
  scene.progress = 1
  scene.play()
  const completed = await scene.finished
  const sized = await animateSize(
    motion,
    first,
    { width: 180, height: 'auto' },
    { duration: 50 },
  ).finished
  const layout = await animateLayout(motion, group, () => group.append(first), {
    duration: 60,
  }).finished
  document.getElementById('visual-result')!.textContent = JSON.stringify({
    completed,
    sized,
    layout,
    color: getComputedStyle(first).backgroundColor,
    radius: getComputedStyle(first).borderTopLeftRadius,
    width: first.style.width,
    value: value.get(),
  })
  live.dispose()
  color.dispose()
  value.dispose()
  motion.release(first)
})

document.getElementById('orchestration')!.addEventListener('click', async () => {
  const scope = motion.scope(),
    probe = document.createElement('div')
  probe.style.cssText = 'width:60px;height:60px;background:gold'
  document.body.append(probe)
  const value = motionValue(scope, 0)
  bind(scope, probe, { x: value })
  const valueAnimation = scope.animate(value, [0, 40, 80], {
    duration: 100,
    ease: 'linear',
  })
  const progress = playbackProgress(scope, valueAnimation)
  const steps = sequence(scope, [
    () => valueAnimation,
    () => decay(scope, probe, { y: 100 }, { snap: [30] }),
  ])
  const sequenceDone = await steps.finished
  const states = motionStates(
    scope,
    { card: probe },
    { open: { card: { scale: 1.2 } }, closed: { card: { scale: 1 } } },
    { transition: { duration: 40 } },
  )
  const group = timeline(scope, [
    { at: 0, run: () => scope.animate(probe, { opacity: 1 }, { duration: 40 }) },
    [value, 80, { duration: 0 }],
  ])
  group.pause()
  group.play()
  const groupDone = await group.finished
  const stateDone = await states.to('open').finished
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement
  path.setAttribute('d', 'M0 0 L100 50')
  path.setAttribute('stroke', 'red')
  svg.append(path)
  document.body.append(svg)
  const drawing = drawPath(scope, path, { progress: 0 })
  const strokeDone = await drawing.animate(1, { duration: 40 }).finished
  document.getElementById('orchestration-result')!.textContent =
    `${sequenceDone}:${groupDone}:${stateDone}:${value.get()}:${progress.get()}:${strokeDone}`
  scope.dispose()
  svg.remove()
  motion.release(probe)
  probe.remove()
})

const interactionButton = document.createElement('button')
interactionButton.id = 'interactions'
interactionButton.textContent = 'Gestures, zoom, header and reorder'
const interactionResult = document.createElement('output')
interactionResult.id = 'interactions-result'
document.body.append(interactionButton, interactionResult)
interactionButton.onclick = async () => {
  const owner = motion.scope(),
    region = document.createElement('div')
  region.style.cssText = 'position:relative;width:300px;height:200px;overflow:auto'
  document.body.append(region)
  try {
    const value = motionValue(owner, 0)
    const single = dragValue(owner, region, { axis: 'x', value })
    single.pause()
    single.play()
    single.dispose()
    const drag = webDrag(owner, region, {
      axis: 'x',
      value,
      release: 'decay',
      rubberband: true,
    })
    drag.pause()
    drag.play()
    drag.dispose()
    const gesture = gestures(owner, region, { pan: true, pinch: true, rotate: true })
    gesture.jumpTo({ x: 25, scale: 1.2 })
    gesture.pause()
    gesture.play()
    const gesturesWork = gesture.position.x === 25 && gesture.position.scale === 1.2
    gesture.dispose()
    const image = document.createElement('img')
    image.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain'
    image.src =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="blue"/></svg>',
      )
    region.append(image)
    await image.decode()
    const zoom = zoomable(owner, image)
    zoom.zoomTo(2, undefined, false)
    const zoomWorks = zoom.ready && zoom.state.scale === 2
    zoom.dispose()
    image.remove()
    const heading = document.createElement('div')
    heading.style.cssText = 'position:absolute;height:100px;width:200px'
    region.append(heading)
    const header = scrollHeader(owner, region, {
      header: heading,
      expanded: 100,
      minimum: 40,
    })
    const headerWorks = header.geometry.range === 60
    header.dispose()
    heading.remove()
    let keys = ['one', 'two', 'three']
    for (const key of keys) {
      const row = document.createElement('div')
      row.dataset.key = key
      row.style.cssText = 'height:40px'
      row.textContent = key
      region.append(row)
    }
    const reorder = webReorder(owner, region, {
      items: () =>
        keys.map((key) => ({
          key,
          target: region.querySelector<HTMLElement>(`[data-key="${key}"]`)!,
        })),
      onCommit(move) {
        keys.splice(move.fromIndex, 1)
        keys.splice(move.toIndex, 0, move.key)
        for (const key of keys)
          region.append(region.querySelector(`[data-key="${key}"]`)!)
      },
    })
    const moved = reorder.moveDown('one')
    owner.dispose()
    interactionResult.textContent = String(
      gesturesWork &&
        zoomWorks &&
        headerWorks &&
        moved &&
        keys[1] === 'one' &&
        value.disposed,
    )
  } finally {
    owner.dispose()
    region.remove()
  }
}

// Exercise the exported types and actual packed runtime for the visual effects.
document.getElementById('effects')!.onclick = async () => {
  const target = document.getElementById('effect-card')!
  const scope = motion.scope()
  const color = motionValue(scope, 0).to([0, 1], ['red', 'blue'])
  const gradient = webGradient(scope, target, {
    type: 'radial',
    colors: [color, 'white'],
  })
  const paint = await gradient.animate({ radius: 0.8 }, { duration: 50 })
  const shimmer = webShimmer(scope, target)
  const loader = webLoader(scope, target, { style: 'ring' })
  shimmer.pause()
  shimmer.play()
  loader.pause()
  loader.play()
  shimmer()
  loader.dispose()
  const hidden = await conceal(scope, target, { duration: 30 })
  const shown = await reveal(scope, target, { duration: 30 })
  const text = await animateText(scope, target, { duration: 30, stagger: 1 })
  const roll = await rollTo(scope, target, 123, { duration: 30 })
  scope.dispose()
  document.getElementById('effects-result')!.textContent =
    `${paint && hidden && shown && text && roll}:${target.querySelectorAll('[data-jolt-effect]').length}:${target.textContent}`
}

const pressDocument: MotionDocument = {
  version: 1,
  curves: { press: { type: 'spring', duration: 250, bounce: 0.2 } },
  interactions: {
    button: {
      inputs: { touch: { kind: 'press', target: 'button' } },
      values: {
        pressed: { kind: 'spring', follow: 'touch.pressed', spring: 'press', initial: 0 },
      },
      bindings: [
        {
          target: 'button',
          property: 'scale',
          value: 'pressed',
          map: { input: [0, 1], output: [1, 0.96] },
        },
      ],
    },
  },
}

// Declaration-consumer coverage for all platform factories, including scoped handles.
export function platformContracts(
  panel: HTMLElement,
  root: HTMLElement,
  handle: HTMLElement,
  dialog: HTMLDialogElement,
  ball: HTMLElement,
) {
  const scope = motion.scope()
  const keyboard = onKeyboard(scope, (state) => void state.accuracy)
  followKeyboard(scope, panel, { offset: 8 })
  const sheet = bottomSheet(scope, panel, {
    host: root,
    handle,
    snap: [160, '75%'],
    execution: 'gestures',
  })
  const gestureOnly: 'gestures' = gestureSheet(scope, panel, {
    host: root,
    handle,
    snap: [160],
  }).execution
  const scrollOnly: 'scroll' = scrollSheet(scope, panel, {
    host: root,
    handle,
    snap: [160],
    execution: 'scroll',
  }).execution
  const slides = carousel(scope, root, { align: 'start', effect: { scale: [0.9, 1] } })
  const row = swipeToDismiss(scope, handle, { direction: 'left' })
  const pressed = interaction(scope, pressDocument, 'button', { button: handle })
  void [
    sheet.execution,
    gestureOnly,
    scrollOnly,
    slides.index,
    row.dismissed,
    pressed.value('pressed'),
    pressed.events,
  ]
  const modal = interactiveModal(scope, dialog)
  const navigation = sharedNavigation(scope, root)
  const detach = navigation.attach(panel, 'card')
  const world = physicsWorld(scope, root, [
    { id: 'ball', view: ball, radius: 24, x: 60, y: 60, drag: { type: 'spring' } },
  ])
  world.impulse('ball', { x: 20, y: -50 })
  symbolEffect(scope, handle, 'bounce')
  keyboard.pause()
  modal.pause()
  navigation.pause()
  world.pause()
  detach()
  scope.dispose()
}
