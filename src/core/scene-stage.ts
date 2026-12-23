import type { AudioEnvelope, AudioMark } from './scene-audio.js'
import type { SampledScene, SceneFrame, SceneValue } from './sampled-scene.js'

export { amplitudeEnvelope, detectBeats, pausesBetween } from './scene-audio.js'
export type { AudioEnvelope, AudioMark } from './scene-audio.js'

export interface StageRect {
  x: number
  y: number
  width: number
  height: number
}

/** Where a node rests on the stage. `z` is its depth behind the picture plane. */
export interface StageBox extends StageRect {
  z?: number
}

export interface AudioDrive {
  node: string
  property: string
  /** `envelope` for loudness, or the type of the marks to read. */
  source: string
  /** How marks become a value. Defaults to `table` with `values`, otherwise `gate`. */
  shape?: 'pulse' | 'gate' | 'table'
  /** Scales the driver, which runs from 0 to 1. Defaults to 1. */
  amount?: number
  /** Defaults to `multiply` for scale and opacity, `add` for the rest. */
  mode?: 'add' | 'multiply' | 'set'
  /** Envelope: milliseconds of loudness averaged before each instant. */
  smooth?: number
  /** Pulse: milliseconds for a beat to fall to about a third. */
  decay?: number
  attack?: number
  release?: number
  /** Table: the driver for each mark value, such as one mouth opening per phoneme. */
  values?: Readonly<Record<string, number>>
  /** Table: milliseconds to move from one mark's value to the next. */
  blend?: number
  /** Table: the driver between marks and for values it does not list. */
  rest?: number
}

export interface StageAudio {
  envelope?: AudioEnvelope
  marks?: readonly AudioMark[]
  drive: readonly AudioDrive[]
}

export type SecondaryMotion =
  | {
      type: 'follow'
      node: string
      target: string
      /** Defaults to x and y. */
      properties?: readonly string[]
      amount?: number
      /** Milliseconds behind the target. */
      delay?: number
      /** Adds a spring, which overshoots unless `damping` is raised. */
      stiffness?: number
      damping?: number
      /** Moves against the target's coming motion first, by this share of it. */
      anticipate?: number
      /** Milliseconds of the target's future that `anticipate` reads. */
      lead?: number
    }
  | {
      type: 'sway'
      node: string
      target: string
      axis?: 'x' | 'y'
      /** Defaults to rotate. */
      property?: string
      /** Lean per unit of the target's speed, in units per second. */
      amount: number
      limit?: number
      stiffness?: number
      damping?: number
    }
  | {
      type: 'breathe'
      node: string
      property: string
      amount: number
      /** Milliseconds for one cycle. */
      period: number
      /** Where the cycle starts, from 0 to 1. */
      phase?: number
    }

export type StageConstraint =
  | { type: 'inside'; node: string; bounds?: StageRect; padding?: number }
  | { type: 'avoid'; node: string; others: readonly string[]; gap?: number }
  | { type: 'distance'; node: string; target: string; min?: number; max?: number }
  | { type: 'lookAt'; node: string; target: string; offset?: number }
  | {
      type: 'flow'
      nodes: readonly string[]
      bounds?: StageRect
      gap?: number
      align?: 'start' | 'center'
    }

export interface StageCamera {
  /** A scene node that animates the camera: x and y pan, scale zooms, rotate rolls, rotateY orbits. */
  node?: string
  x?: number
  y?: number
  zoom?: number
  roll?: number
  orbit?: number
  /** Distance travelled into the stage, or the node property that animates it. */
  dolly?: number | { node: string; property: string }
  /** Keeps a node at the center; a stiffness lets the camera trail and catch up. */
  follow?: { node: string; stiffness?: number; damping?: number }
  /** Centers these nodes and zooms until they fit the viewport. */
  frame?: { nodes: readonly string[]; padding?: number; min?: number; max?: number }
  /** Distance from the eye to the picture plane. Without it depth changes nothing but order. */
  perspective?: number
  /** Depth the orbit turns around. */
  pivot?: number
  /** Blurs nodes by their distance from a node or a depth. `aperture` is blur per 100 units. */
  focus?: { node?: string; depth?: number; aperture: number; max?: number }
}

export interface SceneStaging {
  viewport?: { width: number; height: number }
  nodes?: Readonly<Record<string, StageBox>>
  audio?: StageAudio
  secondary?: readonly SecondaryMotion[]
  constraints?: readonly StageConstraint[]
  camera?: StageCamera
}

export interface CameraPose {
  readonly x: number
  readonly y: number
  readonly zoom: number
  readonly rotate: number
  readonly orbit: number
  readonly dolly: number
}

export interface StagedFrame extends SceneFrame {
  readonly camera?: CameraPose
}

export interface StagedScene extends SampledScene {
  sampleAt(time: number): StagedFrame
  frames(fps: number): Generator<StagedFrame, void, undefined>
  /** Applies the constraints and the camera to values you supply, such as a drag in progress. */
  resolve(frame: SceneFrame): StagedFrame
}

type Values = Record<string, SceneValue>
type Nodes = Record<string, Values>

const RATE = 120
const STEP = 1000 / RATE
const SUBSTEPS = 4
const LIMIT = RATE * 600
const RADIANS = Math.PI / 180

const multiplies = (property: string) =>
  property === 'opacity' || property.startsWith('scale')
const neutral = (property: string) => (multiplies(property) ? 1 : 0)
const expand = (property: string) =>
  property === 'scale' ? ['scaleX', 'scaleY'] : [property]
const lerp = (from: number, to: number, progress: number) => from + (to - from) * progress
const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))
const copy = (nodes: Readonly<Record<string, Readonly<Values>>>): Nodes =>
  Object.fromEntries(Object.entries(nodes).map(([node, values]) => [node, { ...values }]))
const read = (nodes: Nodes, node: string, property: string) => {
  const value = nodes[node]?.[property]
  return typeof value === 'number' ? value : neutral(property)
}
const write = (nodes: Nodes, node: string, property: string, value: number) => {
  ;(nodes[node] ??= {})[property] = value
}
const add = (nodes: Nodes, node: string, property: string, amount: number) => {
  const current = read(nodes, node, property)
  write(
    nodes,
    node,
    property,
    multiplies(property) ? current * (1 + amount) : current + amount,
  )
}
const settle = (damping: number) =>
  damping > 0 ? Math.min(5000, 13815.5 / damping) : 5000

function need(valid: boolean, message: string): asserts valid {
  if (!valid) throw new TypeError(message)
}
const amount = (value: number | undefined, name: string, low = -Infinity) =>
  need(
    value === undefined || (Number.isFinite(value) && value >= low),
    `${name} must be a finite number${low === 0 ? ', zero or more' : ''}.`,
  )
const numeric = (property: string) =>
  need(!/color$/i.test(property), `Staging moves numbers, not "${property}".`)

function driver(audio: StageAudio, drive: AudioDrive): (time: number) => number {
  if (drive.source === 'envelope') {
    need(!!audio.envelope, 'An envelope drive needs audio.envelope.')
    const { interval, values } = audio.envelope
    need(interval > 0, 'An envelope needs a positive interval.')
    const level = (time: number) => {
      if (time < 0) return 0
      const position = time / interval
      const index = Math.floor(position)
      return lerp(values[index] ?? 0, values[index + 1] ?? 0, position - index)
    }
    const smooth = drive.smooth ?? 0
    if (!smooth) return level
    return (time) => {
      let sum = 0
      for (let index = 0; index < 8; index++) sum += level(time - (smooth * index) / 7)
      return sum / 8
    }
  }
  const marks = (audio.marks ?? [])
    .filter((mark) => mark.type === drive.source)
    .sort((a, b) => a.time - b.time)
  const shape = drive.shape ?? (drive.values ? 'table' : 'gate')
  if (shape === 'table') {
    const rest = drive.rest ?? 0
    const blend = drive.blend ?? 60
    const stops: [number, number][] = []
    marks.forEach((mark, index) => {
      stops.push([mark.time, drive.values?.[String(mark.value)] ?? rest])
      if (mark.duration === undefined) return
      const end = mark.time + mark.duration
      if (!marks[index + 1] || marks[index + 1]!.time > end) stops.push([end, rest])
    })
    return (time) => {
      const index = before(stops, time, (stop) => stop[0])
      if (index < 0) return rest
      const from = index ? stops[index - 1]![1] : rest
      const progress = blend > 0 ? clamp((time - stops[index]![0]) / blend, 0, 1) : 1
      return lerp(from, stops[index]![1], progress)
    }
  }
  const last = (time: number) => before(marks, time, (mark) => mark.time)
  if (shape === 'pulse') {
    const decay = Math.max(drive.decay ?? 180, 0.001)
    return (time) => {
      let level = 0
      const latest = last(time)
      for (let index = latest; index >= 0 && index > latest - 4; index--) {
        const mark = marks[index]!
        const strength = typeof mark.value === 'number' ? mark.value : 1
        level = Math.max(level, strength * Math.exp(-(time - mark.time) / decay))
      }
      return level
    }
  }
  const attack = Math.max(drive.attack ?? 40, 0.001)
  const release = Math.max(drive.release ?? 80, 0.001)
  return (time) => {
    let level = 0
    const latest = last(time)
    for (let index = latest; index >= 0 && index > latest - 2; index--) {
      const mark = marks[index]!
      const end = mark.time + (mark.duration ?? 0)
      level = Math.max(
        level,
        clamp(
          Math.min((time - mark.time) / attack, (end + release - time) / release),
          0,
          1,
        ),
      )
    }
    return level
  }
}

function before<T>(items: readonly T[], time: number, at: (item: T) => number) {
  let low = 0,
    high = items.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (at(items[middle]!) <= time) low = middle + 1
    else high = middle
  }
  return low - 1
}

interface Mover {
  sway: boolean
  node: string
  property: string
  target: string
  source: string
  amount: number
  delay: number
  lead: number
  anticipate: number
  limit: number
  stiffness: number
  damping: number
  seen: number[]
  out: number[]
  x: number
  v: number
}
interface Breath {
  node: string
  properties: string[]
  amount: number
  period: number
  phase: number
}
interface Body {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Directs a sampled scene: audio drives values, parts follow other parts, constraints
 * keep nodes in place and a camera frames the result. Every instant stays a pure
 * function of time, so frames can be read in any order. Pass `null` instead of a scene
 * to direct an interface that has no animation of its own.
 */
export function stageScene(
  source: SampledScene | null,
  staging: SceneStaging,
): StagedScene {
  const scene: Pick<SampledScene, 'duration' | 'cues' | 'sampleAt'> = source ?? {
    duration: 0,
    cues: [],
    sampleAt: (time) => ({ time, nodes: {} }),
  }
  const boxes = staging.nodes ?? {}
  const { viewport, camera: lens, audio } = staging
  const rules = staging.constraints ?? []
  need(
    !viewport || (viewport.width > 0 && viewport.height > 0),
    'A viewport needs a positive width and height.',
  )
  for (const [node, box] of Object.entries(boxes))
    need(
      [box.x, box.y, box.z ?? 0].every(Number.isFinite) &&
        box.width >= 0 &&
        box.height >= 0,
      `"${node}" needs a finite box with a width and height of zero or more.`,
    )
  const boxOf = (node: string) => {
    need(Object.hasOwn(boxes, node), `"${node}" needs a box in staging.nodes.`)
    return boxes[node]!
  }
  const areaOf = (bounds?: StageRect): StageRect => {
    if (bounds) return bounds
    need(!!viewport, 'This staging needs a viewport.')
    return { x: 0, y: 0, ...viewport }
  }

  const drives = (audio?.drive ?? []).map((drive) => {
    numeric(drive.property)
    amount(drive.amount, 'A drive amount')
    return { ...drive, level: driver(audio!, drive) }
  })
  let audioEnd = (audio?.envelope?.values.length ?? 0) * (audio?.envelope?.interval ?? 0)
  for (const mark of audio?.marks ?? []) {
    need(Number.isFinite(mark.time), 'An audio mark needs a finite time.')
    audioEnd = Math.max(audioEnd, mark.time + (mark.duration ?? 0))
  }

  const driven = (time: number): Nodes => {
    const nodes = copy(scene.sampleAt(time).nodes)
    for (const drive of drives) {
      const level = (drive.amount ?? 1) * drive.level(time)
      for (const property of expand(drive.property)) {
        const mode = drive.mode ?? (multiplies(property) ? 'multiply' : 'add')
        const current = read(nodes, drive.node, property)
        write(
          nodes,
          drive.node,
          property,
          mode === 'set'
            ? level
            : mode === 'multiply'
              ? current * (1 + level)
              : current + level,
        )
      }
    }
    return nodes
  }

  const movers: (Mover | Breath)[] = []
  let tail = 0
  const spring = (stiffness: number | undefined, damping: number | undefined) => {
    need(
      stiffness === undefined || (stiffness > 0 && stiffness <= 20000),
      'A stiffness runs from just above 0 to 20000.',
    )
    amount(damping, 'A damping', 0)
  }
  for (const motion of staging.secondary ?? []) {
    if (motion.type === 'breathe') {
      numeric(motion.property)
      amount(motion.amount, 'A breathing amount')
      need(motion.period > 0, 'A breathing period must be positive.')
      movers.push({
        node: motion.node,
        properties: expand(motion.property),
        amount: motion.amount,
        period: motion.period,
        phase: motion.phase ?? 0,
      })
      continue
    }
    need(
      motion.type === 'follow' || motion.type === 'sway',
      `Unknown secondary motion "${(motion as { type: string }).type}".`,
    )
    spring(motion.stiffness, motion.damping)
    amount(motion.amount, 'A secondary amount')
    const sway = motion.type === 'sway'
    const stiffness = motion.stiffness ?? (sway ? 120 : 0)
    const damping = motion.damping ?? (sway ? 14 : Math.sqrt(stiffness))
    const delay = sway ? 0 : (motion.delay ?? 0)
    const lead = sway ? 0 : (motion.lead ?? 120)
    amount(delay, 'A delay', 0)
    amount(lead, 'A lead', 0)
    tail = Math.max(tail, delay + (stiffness ? settle(damping) : 0))
    const pairs = sway
      ? [[motion.property ?? 'rotate', motion.axis ?? 'x']]
      : (motion.properties ?? ['x', 'y'])
          .flatMap(expand)
          .map((property) => [property, property])
    for (const [property, source] of pairs as [string, string][]) {
      numeric(property)
      movers.push({
        sway,
        node: motion.node,
        property,
        target: motion.target,
        source,
        amount: motion.amount ?? 1,
        delay: delay / STEP,
        lead: Math.round(lead / STEP),
        anticipate: sway ? 0 : (motion.anticipate ?? 0),
        limit: sway ? (motion.limit ?? 30) : 0,
        stiffness,
        damping,
        seen: [],
        out: [],
        x: 0,
        v: 0,
      })
    }
  }

  const shift = new Map<string, [number, number]>()
  const moved: string[] = []
  const moves = (node: string) => {
    boxOf(node)
    if (!moved.includes(node)) moved.push(node)
  }
  for (const rule of rules) {
    if (rule.type === 'inside') {
      moves(rule.node)
      areaOf(rule.bounds)
    } else if (rule.type === 'avoid') {
      moves(rule.node)
      rule.others.forEach(boxOf)
    } else if (rule.type === 'distance') {
      moves(rule.node)
      boxOf(rule.target)
      amount(rule.min, 'A distance', 0)
      amount(rule.max, 'A distance', 0)
    } else if (rule.type === 'lookAt') {
      boxOf(rule.node)
      boxOf(rule.target)
    } else {
      need(
        rule.type === 'flow',
        `Unknown constraint "${(rule as { type: string }).type}".`,
      )
      const area = areaOf(rule.bounds)
      const gap = rule.gap ?? 0
      const rows: { nodes: string[]; width: number; height: number }[] = []
      for (const node of rule.nodes) {
        moves(node)
        const { width, height } = boxOf(node)
        let row = rows.at(-1)
        if (!row || row.width + gap + width > area.width)
          rows.push((row = { nodes: [], width: -gap, height: 0 }))
        row.nodes.push(node)
        row.width += gap + width
        row.height = Math.max(row.height, height)
      }
      let top = area.y
      for (const row of rows) {
        let left = area.x + (rule.align === 'center' ? (area.width - row.width) / 2 : 0)
        for (const node of row.nodes) {
          const box = boxes[node]!
          shift.set(node, [left - box.x, top - box.y])
          left += box.width + gap
        }
        top += row.height + gap
      }
    }
  }

  const bodyOf = (nodes: Nodes, node: string, placed: boolean): Body => {
    const box = boxOf(node)
    const [dx, dy] = (placed ? undefined : shift.get(node)) ?? [0, 0]
    const turn = read(nodes, node, 'rotate') * RADIANS
    const cos = Math.abs(Math.cos(turn))
    const sin = Math.abs(Math.sin(turn))
    const w = box.width * Math.abs(read(nodes, node, 'scaleX'))
    const h = box.height * Math.abs(read(nodes, node, 'scaleY'))
    return {
      x: box.x + box.width / 2 + dx + read(nodes, node, 'x'),
      y: box.y + box.height / 2 + dy + read(nodes, node, 'y'),
      w: w * cos + h * sin,
      h: w * sin + h * cos,
    }
  }
  const fit = (center: number, size: number, low: number, high: number) =>
    high - low < size ? (low + high) / 2 : clamp(center, low + size / 2, high - size / 2)

  function solve(nodes: Nodes) {
    if (!rules.length) return
    const bodies = new Map<string, Body>()
    const body = (node: string) => {
      let found = bodies.get(node)
      if (!found) bodies.set(node, (found = bodyOf(nodes, node, false)))
      return found
    }
    for (let pass = 0; pass < 4; pass++)
      for (const rule of rules) {
        if (rule.type === 'inside') {
          const own = body(rule.node)
          const area = areaOf(rule.bounds)
          const padding = rule.padding ?? 0
          own.x = fit(own.x, own.w, area.x + padding, area.x + area.width - padding)
          own.y = fit(own.y, own.h, area.y + padding, area.y + area.height - padding)
        } else if (rule.type === 'avoid') {
          const own = body(rule.node)
          for (const name of rule.others) {
            const other = body(name)
            const dx = (own.w + other.w) / 2 + (rule.gap ?? 0) - Math.abs(own.x - other.x)
            const dy = (own.h + other.h) / 2 + (rule.gap ?? 0) - Math.abs(own.y - other.y)
            if (dx <= 0 || dy <= 0) continue
            if (dx < dy) own.x += own.x < other.x ? -dx : dx
            else own.y += own.y < other.y ? -dy : dy
          }
        } else if (rule.type === 'distance') {
          const own = body(rule.node)
          const target = body(rule.target)
          let dx = own.x - target.x
          let dy = own.y - target.y
          const length = Math.sqrt(dx * dx + dy * dy)
          const wanted = clamp(length, rule.min ?? 0, rule.max ?? Infinity)
          if (wanted === length) continue
          if (length > 0) {
            dx /= length
            dy /= length
          } else dx = 1
          own.x = target.x + dx * wanted
          own.y = target.y + dy * wanted
        }
      }
    for (const node of moved) {
      const own = body(node)
      const box = boxes[node]!
      write(nodes, node, 'x', own.x - box.x - box.width / 2)
      write(nodes, node, 'y', own.y - box.y - box.height / 2)
    }
    for (const rule of rules)
      if (rule.type === 'lookAt') {
        const from = body(rule.node)
        const to = body(rule.target)
        write(
          nodes,
          rule.node,
          'rotate',
          Math.atan2(to.y - from.y, to.x - from.x) / RADIANS + (rule.offset ?? 0),
        )
      }
  }

  if (lens) {
    areaOf()
    need(!(lens.frame && lens.follow), 'A camera frames nodes or follows one, not both.')
    lens.frame?.nodes.forEach(boxOf)
    if (lens.follow) boxOf(lens.follow.node)
    if (lens.focus?.node) boxOf(lens.focus.node)
    need(!lens.focus || lens.focus.aperture >= 0, 'An aperture must be zero or more.')
    spring(lens.follow?.stiffness, lens.follow?.damping)
    for (const [name, value] of Object.entries({
      x: lens.x,
      y: lens.y,
      zoom: lens.zoom,
      roll: lens.roll,
      orbit: lens.orbit,
      perspective: lens.perspective,
      pivot: lens.pivot,
    }))
      amount(
        value,
        `The camera's ${name}`,
        name === 'zoom' || name === 'perspective' ? 0 : -Infinity,
      )
  }
  const chase = lens?.follow?.stiffness
    ? {
        node: lens.follow.node,
        stiffness: lens.follow.stiffness,
        damping: lens.follow.damping ?? 2 * Math.sqrt(lens.follow.stiffness),
        xs: [] as number[],
        ys: [] as number[],
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
      }
    : undefined
  if (chase) tail = Math.max(tail, settle(chase.damping))
  const deep =
    !!lens && ((lens.perspective ?? 0) > 0 || Object.values(boxes).some((box) => box.z))

  const simulated = !!chase || movers.some((mover) => 'seen' in mover)
  const peeks = movers.some((mover) => 'seen' in mover && mover.anticipate)
  const ahead = new Map<number, Nodes>()
  const future = (step: number) => {
    let nodes = ahead.get(step)
    if (!nodes) {
      if (ahead.size > 512)
        for (const key of ahead.keys()) if (key < computed) ahead.delete(key)
      ahead.set(step, (nodes = driven(step * STEP)))
    }
    return nodes
  }
  const H = 1 / (RATE * SUBSTEPS)
  const locate = (time: number): [number, number] => {
    const position = Math.min(time / STEP, LIMIT)
    const low = Math.min(Math.floor(position), LIMIT - 1)
    return [low, position - low]
  }
  let computed = 0

  function secondary(nodes: Nodes, time: number, step?: number) {
    let low = 0
    let mix = 0
    if (step === undefined && simulated) {
      ;[low, mix] = locate(time)
      advance(low + 1)
    }
    for (const mover of movers) {
      if (!('seen' in mover)) {
        const wave =
          mover.amount * Math.sin(2 * Math.PI * (time / mover.period + mover.phase))
        for (const property of mover.properties) add(nodes, mover.node, property, wave)
        continue
      }
      if (step === undefined) {
        add(
          nodes,
          mover.node,
          mover.property,
          lerp(mover.out[low]!, mover.out[low + 1]!, mix),
        )
        continue
      }
      const { seen } = mover
      const leader = read(nodes, mover.target, mover.source) - neutral(mover.source)
      seen[step] = leader
      let goal: number
      if (mover.sway) {
        const speed = step ? (leader - seen[step - 1]!) * RATE : 0
        goal = clamp(-mover.amount * speed, -mover.limit, mover.limit)
      } else {
        const at = Math.max(0, step - mover.delay)
        const index = Math.floor(at)
        goal =
          mover.amount * lerp(seen[index]!, seen[Math.min(step, index + 1)]!, at - index)
        if (mover.anticipate) {
          const origin = neutral(mover.source)
          const now = read(future(step), mover.target, mover.source) - origin
          const next =
            read(future(step + mover.lead), mover.target, mover.source) - origin
          goal -= mover.anticipate * (next - now)
        }
      }
      if (!mover.stiffness || !step) {
        mover.x = goal
        mover.v = 0
      } else
        for (let part = 0; part < SUBSTEPS; part++) {
          mover.v += (mover.stiffness * (goal - mover.x) - mover.damping * mover.v) * H
          mover.x += mover.v * H
        }
      mover.out[step] = mover.x
      add(nodes, mover.node, mover.property, mover.x)
    }
  }

  function advance(to: number) {
    for (; computed <= to; computed++) {
      const nodes = peeks ? copy(future(computed)) : driven(computed * STEP)
      secondary(nodes, computed * STEP, computed)
      if (!chase) continue
      solve(nodes)
      const goal = bodyOf(nodes, chase.node, true)
      if (!computed) {
        chase.x = goal.x
        chase.y = goal.y
      } else
        for (let part = 0; part < SUBSTEPS; part++) {
          chase.vx +=
            (chase.stiffness * (goal.x - chase.x) - chase.damping * chase.vx) * H
          chase.vy +=
            (chase.stiffness * (goal.y - chase.y) - chase.damping * chase.vy) * H
          chase.x += chase.vx * H
          chase.y += chase.vy * H
        }
      chase.xs[computed] = chase.x
      chase.ys[computed] = chase.y
    }
  }

  function project(nodes: Nodes, time?: number): CameraPose | undefined {
    if (!lens) return
    const view = areaOf()
    let x = view.width / 2
    let y = view.height / 2
    let zoom = lens.zoom ?? 1
    if (lens.frame) {
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity
      for (const node of lens.frame.nodes) {
        const body = bodyOf(nodes, node, true)
        left = Math.min(left, body.x - body.w / 2)
        right = Math.max(right, body.x + body.w / 2)
        top = Math.min(top, body.y - body.h / 2)
        bottom = Math.max(bottom, body.y + body.h / 2)
      }
      const padding = lens.frame.padding ?? 0
      const fits = Math.min(
        right > left ? (view.width - 2 * padding) / (right - left) : Infinity,
        bottom > top ? (view.height - 2 * padding) / (bottom - top) : Infinity,
      )
      zoom *= clamp(
        Number.isFinite(fits) ? fits : 1,
        lens.frame.min ?? 0.1,
        lens.frame.max ?? 4,
      )
      x = (left + right) / 2
      y = (top + bottom) / 2
    } else if (chase && time !== undefined) {
      const [low, mix] = locate(time)
      x = lerp(chase.xs[low]!, chase.xs[low + 1]!, mix)
      y = lerp(chase.ys[low]!, chase.ys[low + 1]!, mix)
    } else if (lens.follow) ({ x, y } = bodyOf(nodes, lens.follow.node, true))
    const rig = lens.node
    x += (lens.x ?? 0) + (rig ? read(nodes, rig, 'x') : 0)
    y += (lens.y ?? 0) + (rig ? read(nodes, rig, 'y') : 0)
    if (rig) zoom *= read(nodes, rig, 'scaleX')
    const roll = (lens.roll ?? 0) + (rig ? read(nodes, rig, 'rotate') : 0)
    const orbit = (lens.orbit ?? 0) + (rig ? read(nodes, rig, 'rotateY') : 0)
    const dolly =
      typeof lens.dolly === 'object'
        ? read(nodes, lens.dolly.node, lens.dolly.property)
        : (lens.dolly ?? 0)
    const eye = lens.perspective ?? 0
    const pivot = lens.pivot ?? 0
    const [yawCos, yawSin] = [Math.cos(orbit * RADIANS), Math.sin(orbit * RADIANS)]
    const [rollCos, rollSin] = [Math.cos(-roll * RADIANS), Math.sin(-roll * RADIANS)]
    const depthOf = (node: string) => {
      const box = boxes[node]!
      const across = box.x + box.width / 2 + read(nodes, node, 'x') - x
      const away = (box.z ?? 0) - pivot
      return [
        across * yawCos - away * yawSin,
        across * yawSin + away * yawCos + pivot - dolly,
      ]
    }
    const sharp = lens.focus
      ? lens.focus.node
        ? depthOf(lens.focus.node)[1]!
        : (lens.focus.depth ?? 0) - dolly
      : 0
    for (const [node, box] of Object.entries(boxes)) {
      if (node === rig) continue
      const [across, depth] = depthOf(node) as [number, number]
      if (eye > 0 && eye + depth <= 1) {
        write(nodes, node, 'opacity', 0)
        continue
      }
      const size = (eye > 0 ? eye / (eye + depth) : 1) * zoom
      const px = across * size
      const py = (box.y + box.height / 2 + read(nodes, node, 'y') - y) * size
      write(
        nodes,
        node,
        'x',
        view.width / 2 + px * rollCos - py * rollSin - box.x - box.width / 2,
      )
      write(
        nodes,
        node,
        'y',
        view.height / 2 + px * rollSin + py * rollCos - box.y - box.height / 2,
      )
      write(nodes, node, 'scaleX', read(nodes, node, 'scaleX') * size)
      write(nodes, node, 'scaleY', read(nodes, node, 'scaleY') * size)
      write(nodes, node, 'rotate', read(nodes, node, 'rotate') - roll)
      if (lens.focus)
        write(
          nodes,
          node,
          'blur',
          Math.min(
            lens.focus.max ?? 24,
            (lens.focus.aperture * Math.abs(depth - sharp)) / 100,
          ),
        )
      if (deep) write(nodes, node, 'zIndex', -depth)
    }
    return { x, y, zoom, rotate: roll, orbit, dolly }
  }

  const duration = Math.max(scene.duration + Math.ceil(tail), audioEnd)

  const sampleAt = (requested: number): StagedFrame => {
    const time = Math.min(duration, Math.max(0, requested))
    if (!Number.isFinite(time)) throw new RangeError(`Invalid scene time: ${requested}.`)
    const nodes = driven(time)
    secondary(nodes, time)
    solve(nodes)
    const camera = project(nodes, time)
    return camera ? { time, nodes, camera } : { time, nodes }
  }

  return {
    duration,
    cues: scene.cues,
    sampleAt,
    resolve(frame) {
      const nodes = copy(frame.nodes)
      solve(nodes)
      const camera = project(nodes)
      return camera ? { time: frame.time, nodes, camera } : { time: frame.time, nodes }
    },
    *frames(fps) {
      if (!Number.isFinite(fps) || fps <= 0) throw new RangeError(`Invalid rate: ${fps}.`)
      if (!Number.isFinite(duration))
        throw new RangeError('This scene repeats forever. Call sampleAt() for a range.')
      const count = Math.ceil(+((duration * fps) / 1000).toFixed(6))
      for (let index = 0; index <= count; index++) yield sampleAt((index * 1000) / fps)
    },
  }
}
