import { effectHandle, holdLayer, releaseLayer } from '../effect-handle.js'
import {
  loaderItems,
  loaderDefinition,
  shimmerDefinition,
  revealRadius,
  revealDefinition,
  type LoaderStyle,
} from '../core/loading.js'
import {
  particleSettings,
  particleNumber,
  type ParticleOptions,
  type ConfettiOptions,
} from '../core/particle-settings.js'
import { onReducedMotion, reducedMotion, watchWindow } from './appkit-clock.js'
import { parameter } from './appkit-layout.js'
import { appKitARGB } from './appkit-text.js'
import { nativeColor } from './appkit-layer.js'
const api = globalThis as any
const frame = (x: number, y: number, width: number, height: number) => ({
  origin: { x, y },
  size: { width, height },
})
const owners = new WeakMap<object, Map<string, () => void>>()
function claim(view: object, key: string) {
  let slots = owners.get(view)
  if (!slots) owners.set(view, (slots = new Map()))
  slots.get(key)?.()
  return slots
}
function ownedLayer(
  view: any,
  key: string,
  layer: any,
  install: (reduced: boolean) => void,
  cleanup: () => void,
  expiry?: number,
) {
  const slots = claim(view, key)
  let ended = false,
    held = false,
    visible = true
  const apply = () => {
    if (!ended) (held || !visible ? holdLayer : releaseLayer)(layer)
  }
  install(reducedMotion())
  const off = watchWindow(view, (value) => {
    visible = value
    apply()
  })
  const preference = onReducedMotion((reduced) => {
    install(reduced)
    apply()
  })
  const tail =
    expiry !== undefined
      ? parameter(view, 0, 1, () => {}, { duration: expiry, ease: 'linear' })
      : undefined
  function stop() {
    if (ended) return
    ended = true
    off()
    preference()
    tail?.stop()
    layer.removeAllAnimations()
    cleanup()
    if (slots.get(key) === stop) slots.delete(key)
  }
  slots.set(key, stop)
  if (tail)
    void tail.finished.then((done) => {
      if (done) stop()
    })
  return effectHandle({
    get ended() {
      return ended
    },
    stop,
    hold(value) {
      held = value
      apply()
      if (held) tail?.pause()
      else tail?.play()
    },
  })
}
function repeat(
  layer: any,
  key: string,
  values: readonly unknown[],
  times: readonly number[],
  duration: number,
) {
  const a = api.CAKeyframeAnimation.animationWithKeyPath(key)
  a.values = api.NSArray.arrayWithArray(values)
  a.keyTimes = api.NSArray.arrayWithArray(times)
  a.duration = duration / 1000
  a.repeatCount = Infinity
  layer.addAnimationForKey(a, 'jolt.' + key)
}
export function shimmer(
  view: any,
  { duration = shimmerDefinition.duration }: { duration?: number } = {},
) {
  if (!Number.isFinite(duration) || duration <= 0)
    throw new RangeError('Shimmer needs a positive duration.')
  const slots = claim(view, 'shimmer')
  view.wantsLayer = true
  const host = view.layer,
    old = host.mask,
    gradient = api.CAGradientLayer.layer()
  const { width, height } = host.bounds.size
  gradient.frame = frame(-width, 0, width * 3, height)
  gradient.startPoint = { x: 0, y: 0.5 }
  gradient.endPoint = { x: 1, y: 0.5 }
  const dim = api.NSColor.whiteColor.colorWithAlphaComponent(
    shimmerDefinition.mask.opacity,
  ).CGColor
  gradient.colors = [dim, api.NSColor.whiteColor.CGColor, dim]
  if (old) gradient.mask = old
  slots.delete('shimmer')
  host.mask = gradient
  return ownedLayer(
    view,
    'shimmer',
    gradient,
    (reduced) => {
      gradient.removeAllAnimations()
      gradient.locations = [0, 0.5, 1]
      if (!reduced)
        repeat(
          gradient,
          'locations',
          [
            api.NSArray.arrayWithArray(shimmerDefinition.mask.from),
            api.NSArray.arrayWithArray(shimmerDefinition.mask.to),
          ],
          [0, 1],
          duration,
        )
    },
    () => {
      if (host.mask === gradient) {
        gradient.mask = null
        host.mask = old
      }
    },
  )
}

export function loader(
  view: any,
  options: {
    style?: LoaderStyle
    size?: number
    duration?: number
    color?: number | string
  } = {},
) {
  const {
    style = 'dots',
    size = loaderDefinition.size,
    duration = loaderDefinition.duration,
    color = loaderDefinition.color,
  } = options
  if (
    !Object.hasOwn(loaderDefinition.kinds, style) ||
    ![size, duration].every((v) => Number.isFinite(v) && v > 0)
  )
    throw new RangeError('Invalid loader style, size or duration.')
  const cg = nativeColor(appKitARGB(color)).CGColor
  view.wantsLayer = true
  const root = api.CAReplicatorLayer.layer(),
    host = view.layer,
    box = host.bounds.size,
    side = Math.min(size, box.width, box.height)
  root.frame = frame((box.width - side) / 2, (box.height - side) / 2, side, side)
  const kind = loaderDefinition.kinds[style],
    item = api.CALayer.layer(),
    first = loaderItems(style, side)[0]!
  item.bounds = frame(0, 0, first.width, first.height)
  item.position = { x: first.x, y: side - first.y }
  item.cornerRadius = Math.min(first.width, first.height) / 2
  item.backgroundColor = cg
  item.opacity = kind.rest
  root.instanceCount = kind.count
  root.instanceDelay = duration / (1000 * kind.stagger)
  root.instanceTransform =
    style === 'ring'
      ? api.CATransform3DMakeRotation((-Math.PI * 2) / kind.count, 0, 0, 1)
      : api.CATransform3DMakeTranslation((side - first.width) / (kind.count - 1), 0, 0)
  root.addSublayer(item)
  host.addSublayer(root)
  return ownedLayer(
    view,
    'loader',
    root,
    (reduced) => {
      item.removeAllAnimations()
      if (!reduced)
        repeat(
          item,
          kind.property === 'opacity'
            ? 'opacity'
            : kind.property === 'scale'
              ? 'transform.scale'
              : 'transform.scale.y',
          kind.values,
          kind.times,
          duration,
        )
    },
    () => root.removeFromSuperlayer(),
  )
}

type Point = { x: number; y: number }
const circles = new WeakMap<object, { get(): number; stop(): void }>()
function circle(view: any, opening: boolean, point: Point | undefined, duration: number) {
  if (
    !Number.isFinite(duration) ||
    duration < 0 ||
    (point && ![point.x, point.y].every(Number.isFinite))
  )
    throw new RangeError('Invalid circular reveal.')
  view.wantsLayer = true
  const host = view.layer,
    { width, height } = host.bounds.size
  const p = point ?? { x: width / 2, y: height / 2 },
    max = revealRadius(width, height, p.x, p.y)
  const prev = circles.get(view),
    start = prev?.get() ?? (opening ? 0 : max)
  prev?.stop()
  const mask = api.CAShapeLayer.layer(),
    old = host.mask,
    hidden = view.hidden
  view.hidden = false
  mask.frame = host.bounds
  if (old) mask.mask = old
  host.mask = mask
  let radius = start
  const handle = parameter(
    view,
    start,
    opening ? max : 0,
    (r) => {
      radius = r
      api.CATransaction.begin()
      api.CATransaction.setDisableActions(true)
      mask.path = api.CGPathCreateWithEllipseInRect(
        frame(p.x - r, p.y - r, 2 * r, 2 * r),
        null,
      )
      api.CATransaction.commit()
    },
    { duration, ease: revealDefinition.ease },
  )
  function restore(done: boolean) {
    if (circles.get(view) !== resource) return
    circles.delete(view)
    if (host.mask === mask) {
      mask.mask = null
      host.mask = old
    }
    view.hidden = done ? !opening : hidden
  }
  function stop() {
    handle.stop()
    restore(false)
  }
  const resource = { ...handle, get: () => radius, stop, dispose: stop }
  circles.set(view, resource)
  void handle.finished.then(restore)
  return resource
}
export const reveal = (
  view: object,
  {
    from,
    duration = revealDefinition.duration,
  }: { from?: Point; duration?: number } = {},
) => circle(view, true, from, duration)
export const conceal = (
  view: object,
  { to, duration = revealDefinition.duration }: { to?: Point; duration?: number } = {},
) => circle(view, false, to, duration)
function emitter(view: any, options: ParticleOptions, burst: boolean) {
  const s = particleSettings(
    options,
    (color) => {
      try {
        appKitARGB(color)
        return true
      } catch {
        return false
      }
    },
    burst,
  )
  view.wantsLayer = true
  const parent = burst ? (view.window?.contentView ?? view) : view
  parent.wantsLayer = true
  const host = parent.layer,
    layer = api.CAEmitterLayer.layer()
  layer.frame = host.bounds
  layer.emitterShape = s.source === 'center' ? 'point' : 'line'
  const { width, height } = view.bounds.size
  layer.emitterPosition = parent.convertPointFromView(
    {
      x: width / 2,
      y:
        s.source === 'center'
          ? height / 2
          : (s.source === 'top') !== !!view.flipped
            ? height
            : 0,
    },
    view,
  )
  layer.emitterSize = { width, height: 0 }
  const image = api.NSImage.alloc().initWithSize({ width: 32, height: 32 })
  image.lockFocus()
  try {
    api.NSColor.whiteColor.set()
    const box = frame(2, 2, 28, s.shape === 'rectangle' ? 16 : 28)
    const path =
      s.shape === 'rectangle'
        ? api.NSBezierPath.bezierPathWithRect(box)
        : api.NSBezierPath.bezierPathWithOvalInRect(box)
    if (s.shape === 'ring') {
      path.lineWidth = 3
      path.stroke()
    } else path.fill()
  } finally {
    image.unlockFocus()
  }
  const raster = image.CGImageForProposedRectContextHints(null, null, null)
  const rad = (n: number) => (n * Math.PI) / 180
  const cells = s.colors.map((color) => {
    const cell = api.CAEmitterCell.emitterCell()
    cell.contents = raster
    cell.color = nativeColor(appKitARGB(color)).CGColor
    cell.birthRate = s.rate / s.colors.length
    cell.lifetime = s.lifetime / 1000
    cell.scale = s.size / 32
    cell.velocity = s.velocity
    cell.velocityRange = s.velocityRange
    cell.emissionLongitude = rad(-s.angle)
    cell.emissionRange = rad(s.spread)
    cell.yAcceleration = -s.gravity
    cell.spin = rad(s.spin)
    cell.spinRange = rad(s.spinRange)
    cell.alphaSpeed = s.fadeOut ? -1 / cell.lifetime : 0
    return cell
  })
  layer.emitterCells = cells
  host.addSublayer(layer)
  layer.beginTime = host.convertTimeFromLayer(api.CACurrentMediaTime(), null)
  return ownedLayer(
    view,
    burst ? 'confetti' : 'particles',
    layer,
    (reduced) => {
      layer.removeAllAnimations()
      layer.birthRate = reduced || s.duration !== undefined ? 0 : 1
      if (!reduced && s.duration !== undefined) {
        const a = api.CABasicAnimation.animationWithKeyPath('birthRate')
        a.fromValue = 1
        a.toValue = 1
        a.duration = s.duration / 1000
        layer.addAnimationForKey(a, 'jolt.birth')
      }
    },
    () => {
      layer.emitterCells = []
      layer.removeFromSuperlayer()
    },
    s.duration === undefined ? undefined : s.duration + s.lifetime,
  )
}
export function particles(view: object, options: ParticleOptions = {}) {
  return emitter(view, options, false)
}
export function confetti(view: object, options: ConfettiOptions = {}) {
  const count = particleNumber('count', options.count ?? 80, 0, 10000)
  if (!Number.isInteger(count)) throw new RangeError('Particle count must be an integer.')
  return emitter(
    view,
    {
      colors: options.colors ?? ['#facc15', '#ef4444', '#3b82f6', '#22c55e', '#a855f7'],
      shape: 'rectangle',
      rate: count * 5,
      duration: 200,
      lifetime: 2200,
      size: 8,
      velocity: 260,
      velocityRange: 100,
      angle: -90,
      spread: 100,
      gravity: 420,
      spinRange: 360,
    },
    true,
  )
}
