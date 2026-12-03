import { textPieces, MAX_TEXT_GRAPHEMES, type TextGrouping } from '../core/text-pieces.js'
import {
  resolveGradientText,
  type GradientTextDefinition,
} from '../core/gradient-text.js'
import { graphemes } from '../core/roll-diff.js'
import { parameter } from './appkit-layout.js'
import { nativeColor } from './appkit-layer.js'

const api = globalThis as any
type PresentedDigit = { slot: number; text: string; x: number; y: number; width: number }
const current = new WeakMap<object, { stop(): void; snapshot?(): PresentedDigit[] }>()
function ink(field: any, color: any) {
  const before = api.NSAppearance.currentAppearance
  try {
    api.NSAppearance.currentAppearance = field.effectiveAppearance
    return color.colorUsingColorSpace(api.NSColorSpace.sRGBColorSpace) ?? color
  } finally {
    api.NSAppearance.currentAppearance = before
  }
}
const clamp = (p: number) => Math.max(0, Math.min(1, p))
export function animateText(
  field: any,
  options: {
    by?: TextGrouping
    duration?: number
    stagger?: number
    delay?: number
    y?: number
  } = {},
) {
  const { by = 'letter', duration = 400, stagger = 35, delay = 0, y = 12 } = options
  if (
    !['letter', 'word'].includes(by) ||
    ![duration, stagger, delay].every((n) => Number.isFinite(n) && n >= 0) ||
    !Number.isFinite(y)
  )
    throw new RangeError('Invalid text entrance.')
  function replay() {
    current.get(field)?.stop()
    const original = field.attributedStringValue
    const pieces = textPieces(original.string, by)
    const text = api.NSMutableAttributedString.alloc().initWithAttributedString(original)
    const color = field.textColor ?? api.NSColor.labelColor
    const end =
      duration && pieces.length <= MAX_TEXT_GRAPHEMES
        ? delay + duration + Math.max(0, pieces.length - 1) * stagger
        : 0
    const handle = parameter(
      field,
      0,
      end,
      (ms) => {
        if (ms >= end) {
          field.attributedStringValue = original
          return
        }
        for (const part of pieces) {
          const progress = clamp((ms - delay - part.group * stagger) / duration)
          const range = { location: part.start, length: part.end - part.start }
          text.addAttributeValueRange(
            'NSColor',
            ink(field, color).colorWithAlphaComponent(progress),
            range,
          )
          text.addAttributeValueRange('NSBaselineOffset', -(1 - progress) * y, range)
        }
        field.attributedStringValue = text
      },
      { duration: end, ease: 'linear' },
    )
    function stop() {
      handle.stop()
      if (current.get(field) === resource) {
        current.delete(field)
        field.attributedStringValue = original
      }
    }
    const resource = { ...handle, stop, dispose: stop, replay }
    current.set(field, resource)
    void handle.finished.then(() => {
      if (current.get(field) === resource) {
        current.delete(field)
        field.attributedStringValue = original
      }
    })
    return resource
  }
  return replay()
}

export function rollTo(
  field: any,
  target: number | string,
  options: {
    duration?: number
    direction?: 'up' | 'down' | 'auto'
    format?: (n: number) => string
  } = {},
) {
  const duration = options.duration ?? 600
  if (
    !Number.isFinite(duration) ||
    duration < 0 ||
    (typeof target === 'number' && !Number.isFinite(target))
  )
    throw new RangeError('Invalid rolling value or duration.')
  const previous = current.get(field)
  const old = String(field.stringValue)
  const held = previous?.snapshot?.()
  const next = typeof target === 'number' ? (options.format ?? String)(target) : target
  previous?.stop()
  field.stringValue = next
  const oldFont = field.font,
    color = field.textColor
  field.font = api.NSFont.monospacedDigitSystemFontOfSizeWeight(oldFont.pointSize, 0)
  field.wantsLayer = true
  const host = api.CALayer.layer()
  host.frame = field.bounds
  host.masksToBounds = true
  field.layer.addSublayer(host)
  const font = field.font,
    height = field.bounds.size.height
  const width = (s: string) =>
    api.NSAttributedString.alloc().initWithStringAttributes(s, { NSFont: font }).size()
      .width
  function layout(text: string) {
    let left =
      field.alignment === 2
        ? field.bounds.size.width - width(text) - 2
        : field.alignment === 1
          ? (field.bounds.size.width - width(text)) / 2
          : 2
    const chars = graphemes(text)
    return chars.map((part, i) => {
      const w = width(part.text),
        x = left
      left += w
      return { slot: chars.length - i, text: part.text, x, y: 0, width: w }
    })
  }
  const scale = field.window?.backingScaleFactor ?? 1
  const direction =
    options.direction === 'down' ||
    (options.direction !== 'up' && Number(next) < Number(old))
      ? -1
      : 1
  function glyph(s: string, x: number, w: number) {
    const l = api.CATextLayer.layer()
    l.string = api.NSAttributedString.alloc().initWithStringAttributes(s, {
      NSFont: font,
      NSColor: ink(field, color),
    })
    l.contentsScale = scale
    l.foregroundColor = color.CGColor
    l.alignmentMode = 'center'
    l.frame = { origin: { x, y: 0 }, size: { width: w, height } }
    host.addSublayer(l)
    return l
  }
  const before = held ?? layout(old),
    after = layout(next)
  const used = new Set<PresentedDigit>()
  const layers = after.map((to) => {
    const match = before
      .filter((d) => d.slot === to.slot && d.text === to.text)
      .sort((a, b) => Math.abs(a.y) - Math.abs(b.y))[0]
    if (match) used.add(match)
    const from = match ?? { ...to, y: -direction * height }
    return { from, to, layer: glyph(to.text, from.x, to.width), shown: { ...from } }
  })
  for (const from of before)
    if (!used.has(from)) {
      const to = { ...from, y: direction * height }
      layers.push({
        from,
        to,
        layer: glyph(from.text, from.x, from.width),
        shown: { ...from },
      })
    }
  field.textColor = api.NSColor.clearColor
  const handle = parameter(
    field,
    0,
    1,
    (t) => {
      api.CATransaction.begin()
      api.CATransaction.setDisableActions(true)
      try {
        for (const { from, to, layer, shown } of layers) {
          shown.x = from.x + (to.x - from.x) * t
          shown.y = from.y + (to.y - from.y) * t
          layer.setValueForKeyPath(shown.y, 'transform.translation.y')
          layer.setValueForKeyPath(shown.x - from.x, 'transform.translation.x')
        }
      } finally {
        api.CATransaction.commit()
      }
    },
    { duration, ease: 'easeOut' },
  )
  const restore = () => {
    if (current.get(field) === resource) {
      current.delete(field)
      host.removeFromSuperlayer()
      field.textColor = color
      field.font = oldFont
    }
  }
  function stop() {
    handle.stop()
    restore()
  }
  const resource = {
    ...handle,
    snapshot: () =>
      layers.filter((d) => Math.abs(d.shown.y) < height).map((d) => ({ ...d.shown })),
    stop,
    dispose: stop,
  }
  current.set(field, resource)
  void handle.finished.then(restore)
  return resource
}

export function appKitARGB(color: string | number): number {
  if (
    typeof color === 'number' &&
    Number.isInteger(color) &&
    color >= 0 &&
    color <= 0xffffffff
  )
    return color
  const hex =
    typeof color === 'string' ? color.match(/^#([a-f0-9]{6})([a-f0-9]{2})?$/i) : undefined
  if (!hex) throw new TypeError('Expected packed ARGB, #RRGGBB or #RRGGBBAA.')
  return parseInt((hex[2] ?? 'ff') + hex[1], 16)
}
export function gradientText(
  field: any,
  options: GradientTextDefinition<number | string>,
) {
  const { paint, direction } = resolveGradientText(options, appKitARGB)
  current.get(field)?.stop()
  field.wantsLayer = true
  const grad = api.CAGradientLayer.layer(),
    glyph = api.CATextLayer.layer()
  const color = field.textColor,
    font = field.font
  const originalText = field.stringValue,
    originalAX = field.accessibilityLabel
  grad.frame = field.bounds
  grad.colors = paint.colors.map((c) => nativeColor(c).CGColor)
  grad.locations = paint.stops
  const angle = (paint.angle * Math.PI) / 180,
    x = Math.cos(angle) / 2,
    y = Math.sin(angle) / 2
  grad.startPoint = { x: 0.5 - x, y: 0.5 - y }
  grad.endPoint = { x: 0.5 + x, y: 0.5 + y }
  glyph.string = api.NSAttributedString.alloc().initWithStringAttributes(
    field.stringValue,
    { NSFont: font, NSColor: api.NSColor.whiteColor },
  )
  glyph.alignmentMode =
    field.alignment === 1 ? 'center' : field.alignment === 2 ? 'right' : 'left'
  glyph.foregroundColor = api.NSColor.whiteColor.CGColor
  glyph.frame = field.bounds
  glyph.contentsScale = field.window?.backingScaleFactor ?? 1
  grad.mask = glyph
  field.layer.addSublayer(grad)
  field.stringValue = ''
  field.accessibilityLabel = originalAX || originalText
  const band = api.CAGradientLayer.layer()
  band.colors = [
    nativeColor(0).CGColor,
    nativeColor(paint.sheen).CGColor,
    nativeColor(0).CGColor,
  ]
  band.startPoint = { x: 0, y: 0.5 }
  band.endPoint = { x: 1, y: 0.5 }
  band.hidden = true
  grad.addSublayer(band)
  let active: ReturnType<typeof parameter> | undefined,
    disposed = false
  function sheen(duration = 850) {
    if (disposed) throw new Error('Gradient text was disposed.')
    active?.stop()
    const { width, height } = field.bounds.size,
      w = width * paint.width
    band.hidden = false
    const handle = parameter(
      field,
      0,
      1,
      (t) => {
        api.CATransaction.begin()
        api.CATransaction.setDisableActions(true)
        band.frame = {
          origin: { x: (direction === 'left' ? 1 - t : t) * (width + w) - w, y: 0 },
          size: { width: w, height },
        }
        api.CATransaction.commit()
      },
      { duration, ease: 'linear' },
    )
    active = handle
    void handle.finished.then(() => {
      if (active === handle) band.hidden = true
    })
    return handle
  }
  function stop() {
    if (disposed) return
    disposed = true
    active?.stop()
    grad.removeFromSuperlayer()
    field.stringValue = originalText
    field.accessibilityLabel = originalAX
    field.textColor = color
    if (current.get(field) === resource) current.delete(field)
  }
  const resource = { sheen, stop, dispose: stop }
  current.set(field, resource)
  return resource
}
