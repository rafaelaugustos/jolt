import { colorMixer } from '../core/color.js'
import { shapePath, compatible, type ShapePath } from '../core/shape-path.js'
import type { Transition } from '../core/transition.js'
import { parameter } from './appkit-layout.js'
import { nativeColor } from './appkit-layer.js'
import { appKitARGB } from './appkit-text.js'
import { pointerSource } from './appkit-region.js'
const api = globalThis as any
type Color = string | number
const mix = (a: number, b: number, t: number) => a + (b - a) * t
function surface<T>(view: object, initial: T, draw: (v: T) => void, release: () => void) {
  let current = initial,
    active: ReturnType<typeof parameter> | undefined,
    disposed = false
  function set(v: T) {
    if (disposed) throw new Error('Surface was disposed.')
    current = v
    api.CATransaction.begin()
    try {
      api.CATransaction.setDisableActions(true)
      draw(v)
    } finally {
      api.CATransaction.commit()
    }
  }
  set(initial)
  return {
    get: () => current,
    animate(sample: (t: number) => T, timing?: Transition) {
      active?.stop()
      active = parameter(view, 0, 1, (t) => set(sample(t)), timing)
      return active
    },
    dispose() {
      if (!disposed) {
        disposed = true
        active?.dispose()
        release()
      }
    },
  }
}
function add(view: any, type: any) {
  view.wantsLayer = true
  const layer = type.layer()
  layer.frame = view.bounds
  layer.autoresizingMask = 18
  view.layer.addSublayer(layer)
  return layer
}
type Gradient = { colors: readonly Color[]; angle?: number }
export function gradient(view: any, initial: Gradient) {
  function resolve(input: Gradient) {
    if (
      input.colors.length < 2 ||
      input.colors.length > 16 ||
      !Number.isFinite(input.angle ?? 0)
    )
      throw new RangeError('Expected 2..16 colors and a finite angle.')
    return { colors: input.colors.map(appKitARGB), angle: input.angle ?? 0 }
  }
  const first = resolve(initial),
    layer = add(view, api.CAGradientLayer)
  const state = surface(
    view,
    first,
    (v) => {
      const r = (v.angle * Math.PI) / 180
      layer.colors = v.colors.map((c) => nativeColor(c).CGColor)
      layer.startPoint = { x: (1 - Math.cos(r)) / 2, y: (1 - Math.sin(r)) / 2 }
      layer.endPoint = { x: 1 - layer.startPoint.x, y: 1 - layer.startPoint.y }
    },
    () => layer.removeFromSuperlayer(),
  )
  return {
    animate(next: Gradient, timing?: Transition) {
      const from = state.get(),
        to = resolve(next)
      if (from.colors.length !== to.colors.length)
        throw new RangeError('Animated gradients need matching stop counts.')
      const colors = to.colors.map((c, i) => colorMixer(from.colors[i]!, c))
      return state.animate(
        (t) => ({
          colors: colors.map((fn) => fn(t)),
          angle: mix(from.angle, to.angle, t),
        }),
        timing,
      )
    },
    dispose: state.dispose,
  }
}
export function blur(view: any, radius = 0) {
  if (!Number.isFinite(radius) || radius < 0) throw new RangeError('Invalid blur radius.')
  view.wantsLayer = true
  const host = view.layer,
    old = host.filters
  const filter = api.CIFilter.filterWithName('CIGaussianBlur')
  filter.name = 'joltBlur'
  filter.setDefaults()
  const other = old
    ? Array.from({ length: old.count }, (_, i) => old.objectAtIndex(i))
    : []
  host.filters = [...other, filter]
  const state = surface(
    view,
    radius,
    (v) => host.setValueForKeyPath(v, 'filters.joltBlur.inputRadius'),
    () => {
      const f = host.filters
      host.filters = f
        ? Array.from({ length: f.count }, (_, i) => f.objectAtIndex(i)).filter(
            (v) => v.name !== 'joltBlur',
          )
        : old
    },
  )
  return {
    to(radius: number, timing?: Transition) {
      if (!Number.isFinite(radius) || radius < 0)
        throw new RangeError('Invalid blur radius.')
      const from = state.get()
      return state.animate((t) => mix(from, radius, t), timing)
    },
    dispose: state.dispose,
  }
}
type ShapeOptions = {
  d: string
  viewBox: readonly [number, number, number, number]
  stroke?: Color
  fill?: Color
  strokeWidth?: number
  strokeStart?: number
  strokeEnd?: number
}
function quartz(path: ShapePath) {
  const p = api.CGPathCreateMutable()
  let i = 0
  const next = () => path.points[i++]!
  for (const cmd of path.commands) {
    if (cmd === 'M') api.CGPathMoveToPoint(p, null, next(), next())
    else if (cmd === 'L') api.CGPathAddLineToPoint(p, null, next(), next())
    else if (cmd === 'Q')
      api.CGPathAddQuadCurveToPoint(p, null, next(), next(), next(), next())
    else if (cmd === 'C')
      api.CGPathAddCurveToPoint(p, null, next(), next(), next(), next(), next(), next())
    else api.CGPathCloseSubpath(p)
  }
  return p
}
export function shape(view: any, options: ShapeOptions) {
  const initial = shapePath(options.d),
    [x, y, w, h] = options.viewBox
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0)
    throw new RangeError('Invalid viewBox.')
  const layer = add(view, api.CAShapeLayer)
  layer.strokeColor = nativeColor(appKitARGB(options.stroke ?? 0xff000000)).CGColor
  layer.fillColor =
    options.fill === undefined ? null : nativeColor(appKitARGB(options.fill)).CGColor
  layer.lineWidth = options.strokeWidth ?? 2
  layer.bounds = { origin: { x, y }, size: { width: w, height: h } }
  const scale = Math.min(view.bounds.size.width / w, view.bounds.size.height / h)
  layer.setAffineTransform({
    a: scale,
    b: 0,
    c: 0,
    d: view.flipped ? scale : -scale,
    tx: 0,
    ty: 0,
  })
  const state = surface(
    view,
    { path: initial, start: options.strokeStart ?? 0, end: options.strokeEnd ?? 1 },
    (f) => {
      layer.path = quartz(f.path)
      layer.strokeStart = f.start
      layer.strokeEnd = f.end
    },
    () => layer.removeFromSuperlayer(),
  )
  return {
    animate(
      next: { d?: string; strokeStart?: number; strokeEnd?: number },
      timing?: Transition,
    ) {
      const from = state.get(),
        path = next.d ? shapePath(next.d) : from.path
      compatible(from.path, path)
      const start = next.strokeStart ?? from.start,
        end = next.strokeEnd ?? from.end
      if (
        ![start, end].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) ||
        start > end
      )
        throw new RangeError('Invalid stroke range.')
      return state.animate(
        (t) => ({
          path: {
            ...path,
            points: path.points.map((p, i) => mix(from.path.points[i]!, p, t)),
          },
          start: mix(from.start, start, t),
          end: mix(from.end, end, t),
        }),
        timing,
      )
    },
    dispose: state.dispose,
  }
}
export function drawBatch(view: object, items: readonly ShapeOptions[]) {
  const shapes: ReturnType<typeof shape>[] = []
  try {
    for (const item of items) shapes.push(shape(view, item))
  } catch (error) {
    shapes.forEach((s) => s.dispose())
    throw error
  }
  return {
    shapes,
    dispose() {
      shapes.forEach((s) => s.dispose())
    },
  }
}
type ImageName = 'ripple' | 'distortion' | 'dissolve' | 'liquid'
export function imageEffect(
  view: any,
  name: ImageName,
  options: { to?: object; radius?: number; amplitude?: number; duration?: number } = {},
) {
  if (!['ripple', 'distortion', 'dissolve', 'liquid'].includes(name))
    throw new Error('Unknown image effect.')
  const original = view.image,
    to = options.to as any
  if (!original?.TIFFRepresentation || (name === 'dissolve' && !to?.TIFFRepresentation))
    throw new TypeError('The image effect requires loaded NSImage inputs.')
  const a = api.CIImage.imageWithData(original.TIFFRepresentation),
    b = to ? api.CIImage.imageWithData(to.TIFFRepresentation) : undefined
  const box = a.extent,
    w = box.size.width,
    h = box.size.height
  const filter = api.CIFilter.filterWithName(
    name === 'dissolve'
      ? 'CIDissolveTransition'
      : name === 'ripple'
        ? 'CIRippleTransition'
        : 'CIBumpDistortion',
  )
  if (!filter) throw new Error('Required Core Image filter unavailable.')
  filter.setDefaults()
  filter.setValueForKey(a, 'inputImage')
  if (b) {
    const dest = b.extent.size,
      scale = Math.max(w / dest.width, h / dest.height)
    const fitted = b.imageByApplyingTransform({
      a: scale,
      b: 0,
      c: 0,
      d: scale,
      tx: (w - dest.width * scale) / 2,
      ty: (h - dest.height * scale) / 2,
    })
    filter.setValueForKey(fitted.imageByCroppingToRect(box), 'inputTargetImage')
  }
  const radius = options.radius ?? Math.min(w, h) * 0.55,
    amp = options.amplitude ?? 0.6
  if (![radius, amp, options.duration ?? 650].every((v) => Number.isFinite(v) && v >= 0))
    throw new RangeError('Invalid filter geometry or duration.')
  if (name === 'ripple') {
    const shade = api.CIFilter.filterWithName('CILinearGradient')
    shade.setDefaults()
    filter.setValueForKey(a, 'inputTargetImage')
    filter.setValueForKey(
      shade.outputImage.imageByCroppingToRect(box),
      'inputShadingImage',
    )
    filter.setValueForKey(api.CIVector.vectorWithCGRect(box), 'inputExtent')
    filter.setValueForKey(Math.max(1, radius * 0.3), 'inputWidth')
    filter.setValueForKey(amp * 45, 'inputScale')
    filter.setValueForKey(
      api.CIVector.vectorWithCGPoint({ x: w / 2, y: h / 2 }),
      'inputCenter',
    )
  }
  let x = 0.5,
    y = 0.5
  const render = (p: number) => {
    if (name === 'dissolve' || name === 'ripple') filter.setValueForKey(p, 'inputTime')
    else {
      const t = p * 2 * Math.PI
      filter.setValueForKey(
        api.CIVector.vectorWithCGPoint({
          x: (name === 'liquid' ? 0.5 + 0.15 * Math.sin(t) : x) * w,
          y: (name === 'liquid' ? 0.5 + 0.12 * Math.cos(t) : y) * h,
        }),
        'inputCenter',
      )
      filter.setValueForKey(radius, 'inputRadius')
      filter.setValueForKey(Math.sin(Math.PI * p) * amp, 'inputScale')
    }
    if (p === 0 || (p === 1 && name !== 'dissolve')) {
      view.image = original
      return
    }
    const output = filter.outputImage.imageByCroppingToRect(box)
    const rep = api.NSCIImageRep.imageRepWithCIImage(output),
      image = api.NSImage.alloc().initWithSize(original.size)
    image.addRepresentation(rep)
    view.image = image
  }
  const state = surface<number>(view, 0, render, () => {
    filter.setValueForKey(null, 'inputImage')
    if (b) filter.setValueForKey(null, 'inputTargetImage')
    view.image = original
  })
  const animate = (
    target: number,
    timing: Transition = { duration: options.duration ?? 650 },
  ) => {
    if (!Number.isFinite(target) || target < 0 || target > 1)
      throw new RangeError('Image progress must be within 0..1.')
    const from = state.get()
    return state.animate((t) => mix(from, target, t), timing)
  }
  const off =
    name === 'distortion'
      ? pointerSource(view).subscribe((pos) => {
          if (pos) {
            x = (pos.x + 1) / 2
            y = (pos.y + 1) / 2
          }
          animate(pos ? 0.5 : 0, { duration: 100 })
        })
      : undefined
  return {
    animate,
    dispose() {
      off?.()
      state.dispose()
    },
  }
}
export const liquid = (view: object, options?: Parameters<typeof imageEffect>[2]) =>
  imageEffect(view, 'liquid', options)
