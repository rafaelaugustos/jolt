import type { NativeChannel } from './finite.js'
import { colorMixer, isColorProperty } from '../core/color.js'
import { onDisplayFrame } from './appkit-clock.js'
declare const performance: { now(): number }
const api = globalThis as any
export const layerProperties = [
  'backgroundColor',
  'borderColor',
  'color',
  'borderRadius',
  'borderWidth',
  'shadowOffsetX',
  'shadowOffsetY',
  'shadowOpacity',
  'shadowRadius',
  'rotateX',
  'rotateY',
] as const
export type LayerProperty = (typeof layerProperties)[number]

export function nativeColor(argb: number) {
  return api.NSColor.colorWithSRGBRedGreenBlueAlpha(
    ((argb >>> 16) & 255) / 255,
    ((argb >>> 8) & 255) / 255,
    (argb & 255) / 255,
    (argb >>> 24) / 255,
  )
}
export function packed(color: any) {
  if (!color) return 0
  const rgb = color.colorUsingColorSpace(api.NSColorSpace.sRGBColorSpace)
  if (!rgb) throw new Error('Expected a color convertible to sRGB.')
  return (
    ((Math.round(rgb.alphaComponent * 255) << 24) |
      (Math.round(rgb.redComponent * 255) << 16) |
      (Math.round(rgb.greenComponent * 255) << 8) |
      Math.round(rgb.blueComponent * 255)) >>>
    0
  )
}

export function appKitLayerChannel(view: any, key: LayerProperty): NativeChannel {
  const layer = view.layer
  if (key === 'color' && !view.respondsToSelector('setTextColor:'))
    throw new Error('The color property requires a text control with textColor.')
  const path =
    key === 'borderRadius'
      ? 'cornerRadius'
      : key === 'rotateX'
        ? 'transform.rotation.x'
        : key === 'rotateY'
          ? 'transform.rotation.y'
          : key
  const axis =
    key === 'shadowOffsetX' ? 'width' : key === 'shadowOffsetY' ? 'height' : undefined
  const rotation = key === 'rotateX' || key === 'rotateY'
  function read() {
    if (axis) return Number(layer.shadowOffset[axis])
    if (key === 'color') return packed(view.textColor)
    if (isColorProperty(key))
      return layer[key] ? packed(api.NSColor.colorWithCGColor(layer[key])) : 0
    return Number(layer.valueForKeyPath(path)) * (rotation ? 180 / Math.PI : 1)
  }
  function write(v: number) {
    api.CATransaction.begin()
    try {
      api.CATransaction.setDisableActions(true)
      if (axis) {
        const offset = layer.shadowOffset
        layer.shadowOffset = {
          width: axis === 'width' ? v : offset.width,
          height: axis === 'height' ? v : offset.height,
        }
      } else if (key === 'color') view.textColor = nativeColor(v)
      else if (isColorProperty(key)) layer[key] = nativeColor(v).CGColor
      else {
        if (rotation) {
          const transform = layer.transform
          if (!transform.m34) {
            transform.m34 = -1 / 600
            layer.transform = transform
          }
        }
        layer.setValueForKeyPath(rotation ? (v * Math.PI) / 180 : v, path)
      }
    } finally {
      api.CATransaction.commit()
    }
  }
  return {
    read,
    write,
    play(segment, done) {
      const start = performance.now()
      const colors = isColorProperty(key)
        ? segment.values.slice(1).map((to, i) => colorMixer(segment.values[i]!, to))
        : undefined
      const sample = (progress: number) => {
        let lo = 0,
          hi = segment.times.length - 1
        while (lo + 1 < hi) {
          const mid = (lo + hi) >> 1
          if (segment.times[mid]! <= progress) lo = mid
          else hi = mid
        }
        const span = segment.times[hi]! - segment.times[lo]!
        const t = span
          ? Math.max(0, Math.min(1, (progress - segment.times[lo]!) / span))
          : 1
        return colors
          ? colors[lo]!(t)
          : segment.values[lo]! + (segment.values[hi]! - segment.values[lo]!) * t
      }
      write(segment.values[0]!)
      const off = onDisplayFrame(view, () => {
        const t = (performance.now() - start) / segment.duration
        if (!segment.loop && t >= 1) {
          off()
          write(segment.to)
          done()
        } else write(sample(t % 1))
      })
      return off
    },
  }
}
