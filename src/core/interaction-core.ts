import { interactionFormat } from './interaction-graph.js'

/**
 * The interaction executor. It reads the packed program from `compileInteraction`, takes input
 * from an adapter (contact, pointer location, recognition, movement and release of pans, pinches
 * and rotations, presses) and targets from the app, steps springs on the adapter's frame clock
 * and queues only declared events. `JoltInteractionCore.h` (iOS) and `InteractionCore.java`
 * (Android) are line-for-line ports; keep the three in step. The program layout is in
 * `benchmarks/interaction-program.md`.
 */
export const restDelta = 0.001
export const restSpeed = 0.01
const substep = 1 / 240

const CHANNEL = 0,
  DRAG = 1,
  SPRING = 2,
  PROGRAM = 3
const PAN = 0,
  PRESS = 1,
  PINCH = 2,
  ROTATE = 3
const SCALE_AXIS = 2,
  ROTATION_AXIS = 3

interface Instruction {
  op: number
  a: number
  b: number
  value: number
  input: number[]
  output: number[]
  clamp: boolean
}

/** Exact constant-target spring step, identical to JoltSpringState.h and SpringState.java. */
export function advanceSpring(
  state: { position: number; velocity: number },
  target: number,
  stiffness: number,
  damping: number,
  mass: number,
  seconds: number,
) {
  if (seconds <= 0) return
  const x = state.position - target
  const w = Math.sqrt(stiffness / mass)
  const z = damping / (2 * Math.sqrt(stiffness * mass))
  let next: number, speed: number
  if (Math.abs(z - 1) < 1e-6) {
    const b = state.velocity + w * x,
      e = Math.exp(-w * seconds)
    next = e * (x + b * seconds)
    speed = e * (b - w * (x + b * seconds))
  } else if (z < 1) {
    const a = z * w,
      d = w * Math.sqrt(1 - z * z)
    const b = (state.velocity + a * x) / d
    const c = Math.cos(d * seconds),
      s = Math.sin(d * seconds),
      e = Math.exp(-a * seconds)
    next = e * (x * c + b * s)
    speed = e * ((-a * x + b * d) * c + (-a * b - x * d) * s)
  } else {
    const q = Math.sqrt(z * z - 1)
    const r1 = -w / (z + q),
      r2 = -w * (z + q)
    const c1 = (state.velocity - r2 * x) / (r1 - r2),
      c2 = x - c1
    const e1 = Math.exp(r1 * seconds),
      e2 = Math.exp(r2 * seconds)
    next = c1 * e1 + c2 * e2
    speed = c1 * r1 * e1 + c2 * r2 * e2
  }
  state.position = target + next
  state.velocity = speed
}

export class InteractionCore {
  readonly inputCount: number
  readonly nodeCount: number
  readonly eventCount: number
  private readonly inputKind: number[] = []
  private readonly inputAxis: number[] = []
  private readonly active: boolean[] = []
  private readonly touching: boolean[] = []
  private readonly translation: [number, number][] = []
  private readonly pointer: [number, number][] = []
  private readonly speed: [number, number][] = []
  private readonly scale: number[] = []
  private readonly rotation: number[] = []

  private readonly kind: number[] = []
  private readonly source: number[] = []
  private readonly channel: number[] = []
  private readonly axis: number[] = []
  private readonly fromPointer: boolean[] = []
  private readonly min: number[] = []
  private readonly max: number[] = []
  private readonly rubberband: number[] = []
  private readonly stiffness: number[] = []
  private readonly damping: number[] = []
  private readonly mass: number[] = []
  private readonly projection: number[] = []
  private readonly snaps: number[][] = []
  private readonly dismiss: (null | {
    event: number
    hasSmaller: boolean
    smaller: number
    hasLarger: boolean
    larger: number
    distance: number
    velocity: number
  })[] = []
  private readonly sources: number[][] = []
  private readonly programs: Instruction[][] = []
  private readonly slotValue: number[][] = []
  private readonly slotVelocity: number[][] = []

  private readonly state: { position: number; velocity: number }[] = []
  private readonly target: number[] = []
  private readonly held: boolean[] = []
  private readonly moving: boolean[] = []
  private readonly start: number[] = []
  private readonly finger: number[] = []
  private readonly length: number[] = []
  private readonly interrupted: boolean[] = []
  private readonly resume: number[] = []
  private readonly jumped: boolean[] = []
  private readonly settling: boolean[] = []
  private readonly releaseEvent: number[] = []
  private readonly settleEvent: number[] = []

  private readonly crossEvent: number[] = []
  private readonly crossNode: number[] = []
  private readonly crossAt: number[] = []
  private readonly crossDirection: number[] = []
  private readonly crossLast: number[] = []

  private readonly queue: number[] = []
  private reducedMotion = false
  private dirty = true
  /** Frames stepped since creation; adapters report it, tests count it. */
  frames = 0

  constructor(packed: readonly number[]) {
    let at = 0
    const next = () => {
      if (at >= packed.length)
        throw new RangeError('The interaction program is truncated.')
      const value = packed[at++]!
      if (!Number.isFinite(value))
        throw new RangeError('The interaction program is not finite.')
      return value
    }
    if (next() !== interactionFormat)
      throw new RangeError('The interaction program has an unknown format.')
    this.inputCount = next()
    this.nodeCount = next()
    const crossings = next()
    this.eventCount = next()
    const motions = next()
    for (let i = 0; i < this.inputCount; i++) {
      const kind = next()
      if (kind !== PAN && kind !== PRESS && kind !== PINCH && kind !== ROTATE)
        throw new RangeError('The interaction program has an unknown input.')
      this.inputKind.push(kind)
      this.inputAxis.push(next())
      this.active.push(false)
      this.touching.push(false)
      this.translation.push([0, 0])
      this.pointer.push([0, 0])
      this.speed.push([0, 0])
      this.scale.push(1)
      this.rotation.push(0)
    }
    const reference = (value: number, limit: number) => {
      if (!Number.isInteger(value) || value < 0 || value >= limit)
        throw new RangeError('The interaction program references a later node.')
      return value
    }
    for (let i = 0; i < this.nodeCount; i++) {
      const kind = next()
      this.kind.push(kind)
      let source = -1,
        channel = -1,
        axis = 0,
        pointer = false,
        min = 0,
        max = 0,
        rubberband = 0,
        k = 0,
        c = 0,
        m = 1,
        projection = 0,
        initial = 0,
        hasInitial = true
      const snaps: number[] = []
      let dismiss: InteractionCore['dismiss'][number] = null
      const sources: number[] = []
      const program: Instruction[] = []
      if (kind === CHANNEL) {
        source = reference(next(), this.inputCount)
        channel = next()
        if (channel === 8) initial = 1
      } else if (kind === DRAG) {
        source = reference(next(), this.inputCount)
        axis = next()
        const input = this.inputKind[source]!
        if (
          input === PRESS ||
          (input === PAN && axis !== 0 && axis !== 1) ||
          (input === PINCH && axis !== SCALE_AXIS) ||
          (input === ROTATE && axis !== ROTATION_AXIS)
        )
          throw new RangeError('A drag value does not match its input.')
        pointer = next() !== 0
        initial = next()
        min = next()
        max = next()
        rubberband = next()
        k = next()
        c = next()
        m = next()
        projection = next()
        const count = next()
        for (let s = 0; s < count; s++) snaps.push(next())
        const event = next()
        if (event >= 0) {
          dismiss = {
            event: reference(event, this.eventCount),
            hasSmaller: next() !== 0,
            smaller: next(),
            hasLarger: next() !== 0,
            larger: next(),
            distance: next(),
            velocity: next(),
          }
        }
      } else if (kind === SPRING) {
        source = reference(next(), i)
        hasInitial = next() !== 0
        initial = next()
        k = next()
        c = next()
        m = next()
      } else if (kind === PROGRAM) {
        const count = next()
        for (let s = 0; s < count; s++) sources.push(reference(next(), i))
        const length = next()
        if (length < 1 || length > 1024)
          throw new RangeError('A scalar program needs 1–1024 nodes.')
        for (let s = 0; s < length; s++) {
          const op = next(),
            a = next(),
            b = next(),
            value = next()
          const instruction: Instruction = {
            op,
            a,
            b,
            value,
            input: [],
            output: [],
            clamp: false,
          }
          if (op === 2) {
            const stops = next()
            instruction.clamp = next() !== 0
            if (stops < 2) throw new RangeError('A scalar map needs two stops.')
            for (let p = 0; p < stops; p++) instruction.input.push(next())
            for (let p = 0; p < stops; p++) instruction.output.push(next())
          }
          if (op !== 1) reference(a, op === 0 ? count : s)
          if (b >= 0) reference(b, s)
          program.push(instruction)
        }
      } else throw new RangeError('The interaction program has an unknown node.')
      this.source.push(source)
      this.channel.push(channel)
      this.axis.push(axis)
      this.fromPointer.push(pointer)
      this.min.push(min)
      this.max.push(max)
      this.rubberband.push(rubberband)
      this.stiffness.push(k)
      this.damping.push(c)
      this.mass.push(m)
      this.projection.push(projection)
      this.snaps.push(snaps)
      this.dismiss.push(dismiss)
      this.sources.push(sources)
      this.programs.push(program)
      this.slotValue.push(program.map(() => 0))
      this.slotVelocity.push(program.map(() => 0))
      const position =
        kind === SPRING && !hasInitial ? this.state[source]!.position : initial
      this.state.push({ position, velocity: 0 })
      this.target.push(position)
      this.held.push(false)
      this.moving.push(false)
      this.start.push(position)
      this.finger.push(position)
      this.length.push(0)
      this.interrupted.push(false)
      this.resume.push(position)
      this.jumped.push(false)
      this.settling.push(false)
      this.releaseEvent.push(-1)
      this.settleEvent.push(-1)
      if (kind === PROGRAM) this.evaluate(i)
    }
    for (let i = 0; i < crossings; i++) {
      this.crossEvent.push(reference(next(), this.eventCount))
      const node = reference(next(), this.nodeCount)
      this.crossNode.push(node)
      this.crossAt.push(next())
      this.crossDirection.push(next())
      this.crossLast.push(this.state[node]!.position)
    }
    for (let i = 0; i < motions; i++) {
      const event = reference(next(), this.eventCount)
      const node = reference(next(), this.nodeCount)
      const when = next()
      if (this.kind[node] !== DRAG || (when !== 0 && when !== 1))
        throw new RangeError('A release or settle event needs a drag value.')
      if (when === 0) this.releaseEvent[node] = event
      else this.settleEvent[node] = event
    }
    if (at !== packed.length)
      throw new RangeError('The interaction program has extra data.')
  }

  value(node: number) {
    return this.state[node]!.position
  }
  velocity(node: number) {
    return this.state[node]!.velocity
  }
  /** Whether the adapter should keep its frame clock running. Input always asks for a frame. */
  get isMoving() {
    return this.dirty || this.moving.some(Boolean) || this.active.some(Boolean)
  }
  setReduced(value: boolean) {
    this.reducedMotion = value
  }

  /** Events since the last drain, as [event, value] pairs. */
  drain(): number[] {
    return this.queue.splice(0)
  }

  private set(node: number, value: number, velocity: number) {
    const state = this.state[node]!
    state.position = value
    state.velocity = velocity
  }

  private channels(input: number) {
    const [vx, vy] = this.speed[input]!
    for (let i = 0; i < this.nodeCount; i++) {
      if (this.kind[i] !== CHANNEL || this.source[i] !== input) continue
      const [tx, ty] = this.translation[input]!
      const [px, py] = this.pointer[input]!
      switch (this.channel[i]) {
        case 0:
          this.set(i, tx, vx)
          break
        case 1:
          this.set(i, ty, vy)
          break
        case 2:
          this.set(i, vx, 0)
          break
        case 3:
          this.set(i, vy, 0)
          break
        case 4:
          this.set(i, this.active[input] ? 1 : 0, 0)
          break
        case 5:
          this.set(i, this.touching[input] ? 1 : 0, 0)
          break
        case 6:
          this.set(i, px, vx)
          break
        case 7:
          this.set(i, py, vy)
          break
        case 8:
          this.set(i, this.scale[input]!, vx)
          break
        case 9:
          this.set(i, vx, 0)
          break
        case 10:
          this.set(i, this.rotation[input]!, vx)
          break
      }
    }
  }

  private extent(node: number) {
    const span = this.max[node]! - this.min[node]!
    return span > 0 && span < 1e8 ? span : 200
  }
  private resist(node: number, finger: number) {
    const min = this.min[node]!,
      max = this.max[node]!
    const edge = Math.max(min, Math.min(max, finger))
    const band = this.rubberband[node]!
    if (band <= 0) return edge
    const distance = finger - edge
    return edge + (distance * band) / (1 + Math.abs(distance) / this.length[node]!)
  }
  private known(input: number) {
    return Number.isInteger(input) && input >= 0 && input < this.inputCount
  }
  private follows(node: number, input: number) {
    return this.kind[node] === DRAG && this.source[node] === input
  }
  private pointed(node: number) {
    return this.pointer[this.source[node]!]![this.axis[node]!]!
  }

  /**
   * Where the pointer is on a pan's view, relative to its top-left corner. Adapters report it
   * before `contact` and before every `move` of a pan.
   */
  locate(input: number, x: number, y: number) {
    if (!this.known(input) || this.inputKind[input] !== PAN) return
    this.pointer[input] = [x, y]
    for (let i = 0; i < this.nodeCount; i++) {
      if (!this.follows(i, input) || !this.jumped[i] || this.held[i]) continue
      this.length[i] = this.extent(i)
      this.finger[i] = this.pointed(i)
      const position = this.resist(i, this.finger[i]!)
      this.set(i, position, 0)
      this.target[i] = position
    }
    this.channels(input)
    this.detect()
  }

  /**
   * Touch down on an input's view: a moving value stops where it is, as on every native
   * surface, and a value that starts at the pointer moves there. Touch up before the input
   * activates lets a stopped value continue; `cancelled` returns a moved one.
   */
  contact(input: number, down: boolean, cancelled = false) {
    if (!this.known(input)) return
    if (this.inputKind[input] === PRESS) return this.press(input, down)
    if (down) {
      if (this.touching[input]) return
      this.touching[input] = true
      for (let i = 0; i < this.nodeCount; i++) {
        if (!this.follows(i, input)) continue
        const state = this.state[i]!
        if (this.fromPointer[i]) {
          this.interrupted[i] = false
          this.jumped[i] = true
          this.settling[i] = false
          this.resume[i] = this.start[i] = state.position
          this.length[i] = this.extent(i)
          this.finger[i] = this.pointed(i)
          state.position = this.resist(i, this.finger[i]!)
        } else {
          this.interrupted[i] = this.moving[i]! && !this.held[i]
          this.resume[i] = this.target[i]!
        }
        state.velocity = 0
        this.target[i] = state.position
        this.moving[i] = false
      }
    } else {
      if (!this.touching[input]) return
      this.touching[input] = false
      if (this.active[input]) return
      for (let i = 0; i < this.nodeCount; i++) {
        if (!this.follows(i, input)) continue
        if (this.jumped[i]) {
          this.jumped[i] = false
          this.moving[i] = true
          this.settling[i] = true
          if (cancelled) this.target[i] = this.resume[i]!
          else {
            this.target[i] = this.release(i, 0)
            if (this.releaseEvent[i]! >= 0)
              this.queue.push(this.releaseEvent[i]!, this.target[i]!)
          }
          continue
        }
        if (!this.interrupted[i]) continue
        this.interrupted[i] = false
        this.target[i] = this.resume[i]!
        this.moving[i] = true
      }
    }
    this.detect()
  }

  /** The input is recognized: a pan past its slop, a pinch or a rotation. */
  begin(input: number) {
    if (!this.known(input) || this.inputKind[input] === PRESS || this.active[input])
      return
    this.active[input] = true
    this.touching[input] = true
    this.translation[input] = [0, 0]
    this.speed[input] = [0, 0]
    this.scale[input] = 1
    this.rotation[input] = 0
    for (let i = 0; i < this.nodeCount; i++) {
      if (!this.follows(i, input)) continue
      const state = this.state[i]!
      const position = state.position
      this.held[i] = true
      this.moving[i] = true
      this.interrupted[i] = false
      this.settling[i] = false
      state.velocity = 0
      this.length[i] = this.extent(i)
      if (this.jumped[i]) {
        this.jumped[i] = false
        this.start[i] = this.resume[i]!
        this.finger[i] = this.pointed(i)
        this.target[i] = position
        continue
      }
      this.start[i] = position
      const edge = Math.max(this.min[i]!, Math.min(this.max[i]!, position))
      const over = position - edge
      const band = this.rubberband[i]!
      if (over === 0 || band <= 0) this.finger[i] = band <= 0 ? edge : position
      else {
        this.length[i] = Math.max(this.length[i]!, (2 * Math.abs(over)) / band)
        const distance = Math.abs(over) / (band - Math.abs(over) / this.length[i]!)
        this.finger[i] = edge + Math.sign(over) * distance
      }
      this.target[i] = position
    }
    this.channels(input)
    this.detect()
  }

  /** Pan movement since the last call, with the pan's velocity. */
  move(input: number, dx: number, dy: number, vx: number, vy: number) {
    if (this.inputKind[input] !== PAN || !this.active[input]) return
    const translation = this.translation[input]!
    translation[0] += dx
    translation[1] += dy
    this.speed[input] = [vx, vy]
    for (let i = 0; i < this.nodeCount; i++) {
      if (!this.follows(i, input) || !this.held[i]) continue
      this.finger[i] = this.fromPointer[i]
        ? this.pointed(i)
        : this.finger[i]! + (this.axis[i] === 0 ? dx : dy)
      const position = this.resist(i, this.finger[i]!)
      this.set(i, position, this.axis[i] === 0 ? vx : vy)
      this.target[i] = position
    }
    this.channels(input)
    this.detect()
  }

  /** Pinch scale change since the last call (a factor) and the pinch velocity in scale/s. */
  pinch(input: number, factor: number, velocity: number) {
    if (this.inputKind[input] !== PINCH || !this.active[input]) return
    if (!(factor > 0) || !Number.isFinite(factor)) return
    const before = this.scale[input]!
    this.scale[input] = before * factor
    this.speed[input] = [velocity, 0]
    for (let i = 0; i < this.nodeCount; i++) {
      if (!this.follows(i, input) || !this.held[i]) continue
      this.finger[i] = this.finger[i]! * factor
      const position = this.resist(i, this.finger[i]!)
      this.set(i, position, (velocity * this.finger[i]!) / this.scale[input]!)
      this.target[i] = position
    }
    this.channels(input)
    this.detect()
  }

  /** Rotation since the last call in degrees, and the rotation velocity in degrees/s. */
  rotate(input: number, degrees: number, velocity: number) {
    if (this.inputKind[input] !== ROTATE || !this.active[input]) return
    this.rotation[input] = this.rotation[input]! + degrees
    this.speed[input] = [velocity, 0]
    for (let i = 0; i < this.nodeCount; i++) {
      if (!this.follows(i, input) || !this.held[i]) continue
      this.finger[i] = this.finger[i]! + degrees
      const position = this.resist(i, this.finger[i]!)
      this.set(i, position, velocity)
      this.target[i] = position
    }
    this.channels(input)
    this.detect()
  }

  /**
   * The input ends. `vx` and `vy` are a pan's release velocity; a pinch or rotation passes its
   * own velocity as `vx`. Held values take their release rule, or return when `cancelled`.
   */
  end(input: number, vx: number, vy: number, cancelled: boolean) {
    if (!this.known(input)) return
    if (this.inputKind[input] === PRESS) return this.press(input, false)
    if (!this.active[input]) return this.contact(input, false, cancelled)
    this.active[input] = false
    this.touching[input] = false
    const kind = this.inputKind[input]!
    for (let i = 0; i < this.nodeCount; i++) {
      if (!this.follows(i, input) || !this.held[i]) continue
      this.held[i] = false
      this.moving[i] = true
      this.settling[i] = true
      const state = this.state[i]!
      const velocity = cancelled
        ? 0
        : kind === PINCH
          ? (vx * this.finger[i]!) / this.scale[input]!
          : this.axis[i] === 1
            ? vy
            : vx
      this.target[i] = cancelled
        ? this.rest(i, this.start[i]!)
        : this.release(i, velocity)
      state.velocity = velocity
      if (!cancelled && this.releaseEvent[i]! >= 0)
        this.queue.push(this.releaseEvent[i]!, this.target[i]!)
      if (this.target[i] === state.position && velocity === 0) this.moving[i] = false
    }
    this.speed[input] = [0, 0]
    this.channels(input)
    this.detect()
  }

  press(input: number, down: boolean) {
    if (this.inputKind[input] !== PRESS || this.touching[input] === down) return
    this.touching[input] = down
    this.channels(input)
    this.detect()
  }

  /**
   * Move a drag value to `target`, clamped to its bounds, with its own spring. A held value
   * leaves the contact that holds it; the rest of that contact keeps going. Without
   * `velocity` the value keeps the one it has, so interrupting a moving spring is continuous.
   * Returns false for a node that is not a drag value.
   */
  to(node: number, target: number, velocity = Number.NaN, animated = true) {
    if (this.kind[node] !== DRAG || !Number.isFinite(target)) return false
    const state = this.state[node]!
    const goal = Math.max(this.min[node]!, Math.min(this.max[node]!, target))
    this.held[node] = false
    this.jumped[node] = false
    this.interrupted[node] = false
    this.settling[node] = true
    this.target[node] = goal
    if (!animated) {
      this.set(node, goal, 0)
      this.moving[node] = false
    } else {
      if (Number.isFinite(velocity)) state.velocity = velocity
      this.moving[node] = state.position !== goal || state.velocity !== 0
    }
    this.detect()
    return true
  }

  /** Cancel every contact: active drags return to their stop without velocity. */
  cancel() {
    for (let input = 0; input < this.inputCount; input++)
      if (this.inputKind[input] === PRESS) this.press(input, false)
      else if (this.active[input]) this.end(input, 0, 0, true)
      else this.contact(input, false, true)
  }

  private rest(node: number, from: number) {
    const snaps = this.snaps[node]!
    if (!snaps.length) return Math.max(this.min[node]!, Math.min(this.max[node]!, from))
    let best = snaps[0]!
    for (const stop of snaps)
      if (Math.abs(stop - from) < Math.abs(best - from)) best = stop
    return best
  }

  private release(node: number, velocity: number) {
    const position = this.state[node]!.position
    const snaps = this.snaps[node]!
    const dismiss = this.dismiss[node]
    if (dismiss) {
      const low = snaps.length ? Math.min(...snaps) : this.start[node]!
      const high = snaps.length ? Math.max(...snaps) : this.start[node]!
      const far = (past: number, speed: number) =>
        (dismiss.distance >= 0 && past >= dismiss.distance) ||
        (dismiss.velocity >= 0 && speed >= dismiss.velocity && past >= 0)
      let to: number | undefined
      if (dismiss.hasLarger && far(position - high, velocity)) to = dismiss.larger
      else if (dismiss.hasSmaller && far(low - position, -velocity)) to = dismiss.smaller
      if (to !== undefined) {
        this.queue.push(dismiss.event, to)
        return to
      }
    }
    const projected = position + velocity * this.projection[node]!
    return this.rest(node, projected)
  }

  private evaluate(node: number) {
    const program = this.programs[node]!
    const sources = this.sources[node]!
    const values = this.slotValue[node]!
    const speeds = this.slotVelocity[node]!
    let moving = false
    for (let i = 0; i < program.length; i++) {
      const { op, a, b } = program[i]!
      const reads = op !== 0 && op !== 1
      const x = reads ? values[a]! : 0,
        xv = reads ? speeds[a]! : 0
      const y = b >= 0 ? values[b]! : 0,
        yv = b >= 0 ? speeds[b]! : 0
      let value = 0,
        velocity = 0
      switch (op) {
        case 0: {
          const from = sources[a]!
          value = this.state[from]!.position
          velocity = this.state[from]!.velocity
          moving ||= this.moving[from]!
          break
        }
        case 1:
          value = program[i]!.value
          break
        case 2: {
          const { input, output, clamp } = program[i]!
          const last = input.length - 1
          if (clamp && x <= input[0]!) value = output[0]!
          else if (clamp && x >= input[last]!) value = output[last]!
          else {
            let k = 0
            while (k < last - 1 && x > input[k + 1]!) k++
            const slope = (output[k + 1]! - output[k]!) / (input[k + 1]! - input[k]!)
            value = output[k]! + (x - input[k]!) * slope
            velocity = xv * slope
          }
          break
        }
        case 3:
          value = x + y
          velocity = xv + yv
          break
        case 4:
          value = x - y
          velocity = xv - yv
          break
        case 5:
          value = x * y
          velocity = xv * y + x * yv
          break
        case 6:
          if (y !== 0) {
            value = x / y
            velocity = (xv * y - x * yv) / (y * y)
          }
          break
        case 7:
          value = Math.min(x, y)
          velocity = x < y ? xv : x > y ? yv : 0
          break
        case 8:
          value = Math.max(x, y)
          velocity = x > y ? xv : x < y ? yv : 0
          break
        case 9: {
          const maximum = program[i]!.value
          value = Math.min(maximum, Math.max(y, x))
          velocity = x <= y || x >= maximum ? 0 : xv
          break
        }
        case 10:
          value = Math.abs(x)
          velocity = (x < 0 ? -1 : x > 0 ? 1 : 0) * xv
          break
        case 11:
          value = Math.sin(x)
          velocity = Math.cos(x) * xv
          break
        case 12:
          value = Math.cos(x)
          velocity = -Math.sin(x) * xv
          break
        case 13:
          value = xv
          break
      }
      speeds[i] = Number.isFinite(value) && Number.isFinite(velocity) ? velocity : 0
      values[i] = Number.isFinite(value) ? value : 0
    }
    this.set(node, values[program.length - 1]!, speeds[program.length - 1]!)
    this.moving[node] = moving
  }

  private advance(node: number, seconds: number) {
    const kind = this.kind[node]!
    if (kind === CHANNEL) return
    if (kind === PROGRAM) return this.evaluate(node)
    if (kind === DRAG && this.held[node]) return
    const state = this.state[node]!
    const target =
      kind === SPRING ? this.state[this.source[node]!]!.position : this.target[node]!
    const following = kind === SPRING && this.moving[this.source[node]!]!
    if (kind === DRAG && !this.moving[node]) return
    if (this.reducedMotion) {
      state.position = target
      state.velocity = 0
    } else
      advanceSpring(
        state,
        target,
        this.stiffness[node]!,
        this.damping[node]!,
        this.mass[node]!,
        seconds,
      )
    const rest =
      Math.abs(state.position - target) <= restDelta &&
      Math.abs(state.velocity) <= restSpeed
    if (rest && !following) {
      state.position = target
      state.velocity = 0
    }
    this.moving[node] = following || !rest
  }

  /** Advance one frame of `seconds`, in the same 1/240 s substeps as live springs. */
  step(seconds: number): boolean {
    this.frames++
    this.dirty = false
    let remaining = Math.max(0, seconds)
    if (remaining <= 1e-9) for (let i = 0; i < this.nodeCount; i++) this.advance(i, 0)
    while (remaining > 1e-9) {
      const dt = Math.min(remaining, substep)
      remaining -= dt
      for (let i = 0; i < this.nodeCount; i++) this.advance(i, dt)
    }
    this.scan()
    for (let i = 0; i < this.nodeCount; i++) {
      if (
        !this.settling[i] ||
        this.moving[i] ||
        this.held[i] ||
        this.touching[this.source[i]!]
      )
        continue
      this.settling[i] = false
      if (this.settleEvent[i]! >= 0)
        this.queue.push(this.settleEvent[i]!, this.state[i]!.position)
    }
    return this.isMoving
  }

  private detect() {
    this.dirty = true
    this.scan()
  }

  private scan() {
    for (let i = 0; i < this.crossEvent.length; i++) {
      const value = this.state[this.crossNode[i]!]!.position
      const last = this.crossLast[i]!
      const at = this.crossAt[i]!
      const direction = this.crossDirection[i]!
      const up = last < at && value >= at
      const down = last > at && value <= at
      if ((direction >= 0 && up) || (direction <= 0 && down))
        this.queue.push(this.crossEvent[i]!, value)
      this.crossLast[i] = value
    }
  }
}
