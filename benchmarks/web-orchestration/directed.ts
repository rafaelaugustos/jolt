import type { MotionDocument } from '../../src/core/description.js'
import { createScene } from '../../src/core/sampled-scene.js'
import {
  stageScene,
  type SceneStaging,
  type StageBox,
  type StageCamera,
  type StagedFrame,
} from '../../src/core/scene-stage.js'
import { createWebRuntime } from '../../src/web/public.js'
import {
  recordElements,
  type ElementRecording,
  type RecordedDocument,
} from '../../src/web/record.js'

const linear = (duration: number) => ({ duration, ease: 'linear' }) as const
const eased = (duration: number) => ({ duration, ease: 'easeInOut' }) as const

export const directedDocument: MotionDocument = {
  version: 1,
  sequences: {
    main: {
      steps: [
        { target: 'lead', motion: { keyframes: { x: [0, 0] }, transition: linear(350) } },
        {
          target: 'lead',
          motion: { keyframes: { x: [0, 420], y: [0, -70] }, transition: eased(900) },
        },
        {
          target: 'lead',
          motion: { keyframes: { x: [420, 120], y: [-70, 70] }, transition: eased(1100) },
        },
      ],
    },
  },
}
const box = (x: number, y: number, width: number, height: number, z = 0): StageBox => ({
  x,
  y,
  width,
  height,
  z,
})
export const directedStaging = (
  width: number,
  camera?: 'follow' | 'frame',
): SceneStaging => {
  const lens: Record<string, StageCamera> = {
    follow: {
      follow: { node: 'lead', stiffness: 36, damping: 10 },
      perspective: 800,
      focus: { node: 'lead', aperture: 1.2, max: 10 },
    },
    frame: {
      frame: { nodes: ['lead', 'mark'], padding: 70, max: 1.5 },
      perspective: 800,
    },
  }
  return {
    viewport: { width, height: 300 },
    nodes: {
      sun: box(560, 20, 60, 60, 900),
      hill: box(140, 40, 420, 150, 320),
      wall: box(330, 60, 56, 130),
      mark: box(520, 150, 30, 30),
      ring: box(width - 90, 24, 56, 56),
      'tail-2': box(72, 142, 24, 24),
      'tail-1': box(72, 142, 24, 24),
      'tail-0': box(72, 142, 24, 24),
      lead: box(60, 130, 48, 48),
      tag: box(58, 186, 52, 20),
      label: box(130, 138, 150, 32),
      arrow: box(20, 250, 40, 14),
    },
    audio: {
      marks: Array.from({ length: 8 }, (_, index) => ({
        time: index * 400,
        type: 'beat',
      })),
      drive: [
        { node: 'ring', property: 'scale', source: 'beat', shape: 'pulse', amount: 0.4 },
      ],
    },
    secondary: [
      { type: 'follow', node: 'tail-0', target: 'lead', stiffness: 140, damping: 14 },
      { type: 'follow', node: 'tail-1', target: 'tail-0', stiffness: 140, damping: 14 },
      { type: 'follow', node: 'tail-2', target: 'tail-1', stiffness: 140, damping: 14 },
      { type: 'follow', node: 'tag', target: 'lead' },
      { type: 'sway', node: 'tag', target: 'lead', amount: 0.07, limit: 32 },
    ],
    constraints: [
      { type: 'distance', node: 'label', target: 'lead', min: 90, max: 130 },
      { type: 'avoid', node: 'label', others: ['wall', 'lead'], gap: 8 },
      { type: 'inside', node: 'label', padding: 8 },
      { type: 'lookAt', node: 'arrow', target: 'lead' },
    ],
    ...(camera ? { camera: lens[camera] } : {}),
  }
}

const colors: Record<string, string> = {
  lead: '#dbff7a',
  'tail-0': '#59c9ff',
  'tail-1': '#ffa24c',
  'tail-2': '#ff7ab8',
  tag: '#ffffff',
  label: '#ffffff',
  wall: '#3b526f',
  arrow: '#ffa24c',
  ring: 'transparent',
  mark: '#a5b4fc',
  hill: '#3f9d63',
  sun: '#ffd54a',
}

function paint(
  element: HTMLElement,
  values: Record<string, number | string> | undefined,
) {
  const read = (property: string, fallback: number) =>
    typeof values?.[property] === 'number' ? (values[property] as number) : fallback
  element.style.transform = `translate(${read('x', 0)}px, ${read('y', 0)}px) rotate(${read('rotate', 0)}deg) scale(${read('scaleX', 1)}, ${read('scaleY', 1)})`
  element.style.opacity = String(read('opacity', 1))
  element.style.filter = read('blur', 0) > 0.05 ? `blur(${read('blur', 0)}px)` : ''
  element.style.zIndex = String(Math.round(read('zIndex', 0)))
}

export function directedDemo(mode: string) {
  const stage = document.querySelector<HTMLElement>('#stage')!
  const controls = document.querySelector('#controls')!
  const status = document.querySelector('#status')!
  document.querySelector<HTMLElement>('.progress')!.style.display = 'none'
  document.querySelector<HTMLElement>('#percentage')!.style.display = 'none'
  const button = (id: string, label: string, action: () => void) => {
    const element = document.createElement('button')
    element.id = id
    element.textContent = label
    element.onclick = action
    controls.append(element)
    return element
  }
  const playhead = (duration: () => number, draw: (time: number) => void) => {
    const slider = document.createElement('input')
    slider.type = 'range'
    slider.id = 'time'
    slider.min = '0'
    slider.step = '1'
    slider.style.cssText = 'width:100%;margin-top:18px;accent-color:#dbff7a'
    stage.after(slider)
    let frame = 0
    const show = (time: number) => {
      slider.max = String(Math.round(duration()))
      slider.value = String(Math.round(time))
      draw(time)
    }
    const run = (direction: number) => {
      cancelAnimationFrame(frame)
      const start = performance.now()
      const step = (now: number) => {
        const moved = direction > 0 ? now - start : duration() - (now - start)
        const time = Math.min(duration(), Math.max(0, moved))
        show(time)
        if (time !== (direction > 0 ? duration() : 0)) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }
    slider.oninput = () => {
      cancelAnimationFrame(frame)
      show(Number(slider.value))
    }
    button('play', 'Play', () => run(1))
    button('reverse', 'Reverse', () => run(-1))
    return show
  }

  if (mode === 'record') {
    document.querySelector('#title')!.textContent = 'Perform once, keep it.'
    document.querySelector('#description')!.textContent =
      'recordElements() reads the real transform and opacity of every frame and writes an editable motion document.'
    const motion = createWebRuntime(document, { reducedMotion: 'never' })
    const card = document.createElement('div')
    card.className = 'card'
    card.id = 'card'
    card.textContent = 'DRAG'
    card.style.cssText = 'left:120px;top:120px;touch-action:none;cursor:grab'
    const ghost = document.createElement('div')
    ghost.className = 'card'
    ghost.id = 'ghost'
    ghost.textContent = 'REPLAY'
    ghost.style.cssText = 'left:520px;top:120px;background:#59c9ff;opacity:0.35'
    stage.append(card, ghost)
    let recording: ElementRecording | undefined
    let scene: ReturnType<typeof createScene> | undefined
    let origin: { x: number; y: number } | undefined
    let show = (_time: number) => {}
    let playing: { stop(): void } | undefined
    let recorded: RecordedDocument | undefined
    card.onpointerdown = (event) => {
      card.setPointerCapture(event.pointerId)
      origin = { x: event.clientX, y: event.clientY }
      motion.set(card, { scale: 1.15 })
    }
    card.onpointermove = (event) => {
      if (!origin) return
      const x = event.clientX - origin.x
      motion.set(card, { x, y: event.clientY - origin.y, rotate: x / 5 })
    }
    card.onpointerup = () => {
      origin = undefined
      recording?.cue('release')
      motion.animate(card, { x: 0, y: 0, rotate: 0, scale: 1 }, 'bouncy')
    }
    const json = document.createElement('pre')
    json.id = 'json'
    json.style.cssText =
      'font:11px ui-monospace,monospace;color:#8fa3bd;max-height:120px;overflow:hidden;margin:12px 0 0'
    button('record', 'Record', () => {
      scene = undefined
      recording?.cancel()
      recording = recordElements({ card })
      card.style.background = '#ff5d5d'
      status.textContent = 'Recording…'
    })
    button('stop', 'Stop', () => {
      if (!recording) return
      const result = recording.stop()
      recording = undefined
      card.style.background = ''
      recorded = result
      scene = createScene(result)
      const keyframes = Object.values(result.motions.card!.keyframes)[0]!
      const reach = Math.max(
        ...Array.from(
          { length: 200 },
          (_, index) =>
            (
              scene!.sampleAt((scene!.duration * index) / 199).nodes.card as {
                x?: number
              }
            ).x ?? 0,
        ),
      )
      status.textContent = `${keyframes.length} keyframes · ${Math.round(scene.duration)} ms · reach ${Math.round(reach)} · cues ${scene.cues.map((cue) => cue.name).join(', ')}`
      show(0)
      json.textContent = JSON.stringify(result, null, 1).slice(0, 700)
      Object.assign(window, { recorded: result })
    })
    show = playhead(
      () => scene?.duration ?? 1,
      (time) => {
        playing?.stop()
        playing = undefined
        if (scene) paint(ghost, { ...scene.sampleAt(time).nodes.card, opacity: 0.9 })
      },
    )
    button('animate', 'animate()', () => {
      const take = recorded?.motions.card
      if (!take) return
      show(0)
      ghost.style.transform = ''
      playing = motion.animate(ghost, take.keyframes, take.transition)
    })
    status.after(json)
    status.textContent = 'Nothing recorded'
    return
  }

  document.querySelector('#title')!.textContent = 'One scene, directed.'
  document.querySelector('#description')!.textContent =
    'Followers, rules, a beat and a camera over the same sampled scene. Every instant is a function of time.'
  stage.style.padding = '0'
  const frameElement = document.createElement('div')
  frameElement.id = 'viewport'
  frameElement.style.cssText =
    'position:absolute;left:0;top:0;height:300px;overflow:hidden;outline:1px dashed #3b526f'
  stage.append(frameElement)
  let width = 760
  let camera: 'follow' | 'frame' | undefined
  let staging = directedStaging(width, camera)
  let staged = stageScene(createScene(directedDocument), staging)
  const elements = new Map<string, HTMLElement>()
  const build = () => {
    staging = directedStaging(width, camera)
    staged = stageScene(createScene(directedDocument), staging)
    frameElement.style.width = `${width}px`
    frameElement.replaceChildren()
    elements.clear()
    for (const [id, rest] of Object.entries(staging.nodes!)) {
      const element = document.createElement('div')
      element.id = id
      element.style.cssText = `position:absolute;left:${rest.x}px;top:${rest.y}px;width:${rest.width}px;height:${rest.height}px;background:${colors[id]};border-radius:${id === 'wall' || id === 'label' || id === 'tag' ? 10 : id === 'arrow' ? 2 : 999}px;display:grid;place-items:center;font:700 12px system-ui;color:#12302b`
      if (id === 'ring') element.style.border = '5px solid #dbff7a'
      if (id === 'arrow') element.style.clipPath = 'polygon(0 0, 100% 50%, 0 100%)'
      if (id === 'label') element.textContent = 'stays visible'
      if (id === 'tag') element.textContent = 'sway'
      frameElement.append(element)
      elements.set(id, element)
    }
  }
  let current = 0
  let frame: StagedFrame | undefined
  const draw = (time: number) => {
    current = time
    frame = staged.sampleAt(time)
    for (const [id, element] of elements) paint(element, frame.nodes[id])
    const label = frame.nodes.label as Record<string, number>
    status.textContent = `${Math.round(time)} of ${Math.round(staged.duration)} ms · label ${Math.round(staging.nodes!.label!.x + label.x!)} · zoom ${(frame.camera?.zoom ?? 1).toFixed(2)}`
  }
  build()
  const show = playhead(() => staged.duration, draw)
  const rebuild = () => {
    build()
    show(Math.min(current, staged.duration))
  }
  for (const [id, label, value] of [
    ['camera-off', 'No camera', undefined],
    ['camera-follow', 'Follow', 'follow'],
    ['camera-frame', 'Frame both', 'frame'],
  ] as const)
    button(id, label, () => {
      camera = value
      rebuild()
    })
  button('narrow', 'Narrow', () => {
    width = width === 760 ? 460 : 760
    rebuild()
  })
  show(0)
  Object.assign(window, {
    directed: {
      sample: (time: number) => staged.sampleAt(time),
      shown: () => frame,
      staging: () => staging,
    },
  })
}
