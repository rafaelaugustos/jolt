import { constrain } from '../core/gesture-math.js'
import { dragDestination } from '../core/drag-physics.js'
import type { DesktopAnimation, DesktopMotion } from './finite.js'

const api = globalThis as any
let actionClass: any
function recognizer(view: any, type: any, update: (gesture: any) => void) {
  if (!actionClass) {
    class JoltGestureAction extends api.NSObject {
      static ObjCExposedMethods = {
        change: { returns: api.interop.types.void, params: [api.interop.types.id] },
      }
      static {
        api.NativeClass(this)
      }
      declare callback: (sender: any) => void
      change(sender: any) {
        this.callback(sender)
      }
    }
    actionClass = JoltGestureAction
  }
  const target = actionClass.new()
  target.callback = update
  const gesture = type.alloc().initWithTargetAction(target, 'change')
  gesture.delaysPrimaryMouseButtonEvents = false
  view.addGestureRecognizer(gesture)
  return () => {
    view.removeGestureRecognizer(gesture)
    target.callback = () => {}
  }
}
export interface PanSample {
  phase: 'begin' | 'change' | 'end' | 'cancel'
  x: number
  y: number
  vx: number
  vy: number
}
function phase(state: number): PanSample['phase'] | undefined {
  return (['', 'begin', 'change', 'end', 'cancel', 'cancel'] as const)[state] || undefined
}
export function pan(view: object, onPan: (sample: PanSample) => void) {
  return recognizer(view, api.NSPanGestureRecognizer, (g) => {
    const stage = phase(g.state)
    if (!stage) return
    const parent = (view as any).superview,
      point = g.translationInView(parent),
      velocity = g.velocityInView(parent)
    onPan({ phase: stage, x: point.x, y: point.y, vx: velocity.x, vy: velocity.y })
  })
}
type Axis = 'x' | 'y'
type Limits = readonly [number, number]
export function drag(
  owner: DesktopMotion,
  options: {
    bounds?: Partial<Record<Axis, Limits>>
    snap?: Partial<Record<Axis, readonly number[]>>
    axis?: Axis | 'both'
    onPan?: (sample: PanSample) => void
  } = {},
) {
  const axes: Axis[] =
    options.axis && options.axis !== 'both' ? [options.axis] : ['x', 'y']
  const bounds = {
    x: options.bounds?.x ?? [-Infinity, Infinity],
    y: options.bounds?.y ?? [-Infinity, Infinity],
  } as Record<Axis, Limits>
  for (const axis of axes) {
    const [min, max] = bounds[axis],
      snap = options.snap?.[axis]
    if (
      !(min <= max) ||
      (snap &&
        (!snap.length || snap.some((n) => !Number.isFinite(n) || n < min || n > max)))
    )
      throw new RangeError('Drag needs ordered bounds and snap points inside them.')
  }
  let start = { x: 0, y: 0 },
    settling: DesktopAnimation[] = []
  const detach = pan(owner.target, (sample) => {
    if (sample.phase === 'begin') {
      for (const h of settling) h.stop()
      settling = []
      start = { x: owner.read('x'), y: owner.read('y') }
    }
    if (sample.phase === 'change' || sample.phase === 'begin') {
      owner.animate(
        Object.fromEntries(
          axes.map((axis) => [
            axis,
            constrain(start[axis] + sample[axis], ...bounds[axis]),
          ]),
        ),
        { reducedMotion: true },
      )
    } else {
      for (const axis of axes) {
        const velocity =
          sample.phase === 'cancel' ? 0 : sample[axis === 'x' ? 'vx' : 'vy']
        const to =
          sample.phase === 'cancel'
            ? start[axis]
            : dragDestination(owner.read(axis), {
                type: 'drag',
                velocity,
                friction: 0.998,
                bounds: bounds[axis],
                snap: options.snap?.[axis],
                rubberband: false,
              })
        settling.push(
          owner.animate(axis, to, { type: 'spring', duration: 420, bounce: 0, velocity }),
        )
      }
    }
    options.onPan?.(sample)
  })
  return () => {
    detach()
    for (const h of settling) h.stop()
  }
}
function transformGesture(
  owner: DesktopMotion,
  mode: 'pinch' | 'rotate',
  limits: Limits,
) {
  const view = owner.target as any
  let anchor = { x: 0, y: 0 },
    initial = { x: 0, y: 0, scale: 1, angle: 0 }
  return recognizer(
    view,
    mode === 'pinch'
      ? api.NSMagnificationGestureRecognizer
      : api.NSRotationGestureRecognizer,
    (g) => {
      const stage = phase(g.state)
      if (!stage) return
      if (stage === 'begin') {
        owner.stop(['x', 'y', 'rotate', 'scale'])
        const point = g.locationInView(view),
          box = view.bounds,
          pivot = view.layer.anchorPoint
        anchor = {
          x: point.x - box.origin.x - box.size.width * pivot.x,
          y: point.y - box.origin.y - box.size.height * pivot.y,
        }
        initial = {
          x: owner.read('x'),
          y: owner.read('y'),
          scale: owner.read('scaleX'),
          angle: owner.read('rotate'),
        }
      }
      const scale =
        stage === 'cancel' || mode !== 'pinch'
          ? initial.scale
          : constrain(initial.scale * (1 + g.magnification), ...limits)
      const angle =
        stage === 'cancel' || mode !== 'rotate'
          ? initial.angle
          : initial.angle + g.rotationInDegrees
      const at = (s: number, degrees: number) => {
        const rad = (degrees * Math.PI) / 180
        return {
          x: s * (Math.cos(rad) * anchor.x - Math.sin(rad) * anchor.y),
          y: s * (Math.sin(rad) * anchor.x + Math.cos(rad) * anchor.y),
        }
      }
      const before = at(initial.scale, initial.angle),
        after = at(scale, angle)
      owner.animate(
        {
          [mode === 'pinch' ? 'scale' : 'rotate']: mode === 'pinch' ? scale : angle,
          x: initial.x + before.x - after.x,
          y: initial.y + before.y - after.y,
        },
        { reducedMotion: true },
      )
    },
  )
}
export function pinch(owner: DesktopMotion, bounds: Limits = [0.5, 3]) {
  if (!bounds.every(Number.isFinite) || bounds[0] <= 0 || bounds[0] > bounds[1])
    throw new RangeError('Pinch scale bounds must be positive and ordered.')
  return transformGesture(owner, 'pinch', bounds)
}
export const rotate = (owner: DesktopMotion) =>
  transformGesture(owner, 'rotate', [0, Infinity])
