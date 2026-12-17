import type { CoreState } from './core.js'
import type { Point } from './curve.js'
import {
  cssValue,
  type Channel,
  type Internals,
  type Surface,
} from './interpreter/player.js'
import { nativeScrollBinding, type NativeScrollBinding } from './scroll.js'
import type { NumericValue } from './value.js'

type Realm = Window &
  typeof globalThis & {
    ScrollTimeline?: new (options: { source: Element; axis: string }) => AnimationTimeline
  }

function sample(points: readonly Point[], time: number) {
  let index = 1
  while (index < points.length - 1 && points[index]!.time < time) index++
  const from = points[index - 1]!,
    to = points[index]!
  return to.time === from.time
    ? to.value
    : from.value +
        (to.value - from.value) *
          Math.min(1, Math.max(0, (time - from.time) / (to.time - from.time)))
}

// Installed only by the scroll entries. A plain value, gesture or graph
// binding never needs to synthesize a ScrollTimeline or its sample table.
export function playScrollBinding(
  core: CoreState,
  internals: Internals,
  surface: Surface,
  group: string,
  depth: boolean,
  channels: Channel[],
  timelines: WeakSet<Animation>,
) {
  const view = core.document.defaultView as Realm
  const [, , composed, , pose] = internals

  if (!view.ScrollTimeline || !view.CSS.supports('animation-range-start', '1px')) return
  const natives = new Map<string, NativeScrollBinding>()
  let first: NativeScrollBinding | undefined
  for (const channel of channels) {
    if (channel.lives.some((live) => live.run.held === undefined)) return
    if (!channel.source) continue
    if (channel.layer) return
    const native = nativeScrollBinding(channel.source as NumericValue, channel.property)
    first ??= native
    if (
      !native?.native ||
      // Singular scale endpoints fail to interpolate on WebKit's scroll timeline.
      (native.property.startsWith('scale') &&
        native.points.some((point) => point.value <= 0)) ||
      native.scroll !== first!.scroll ||
      native.range[0] !== first!.range[0] ||
      native.range[1] !== first!.range[1]
    )
      return
    natives.set(channel.property, native)
  }
  if (!first) return
  const at = core.player.now()
  const offsets = [
    ...new Set([...natives.values()].flatMap((n) => n.points.map((p) => p.time))),
  ].sort((a, b) => a - b)
  const frames = offsets.map((time) => {
    const value = (property: string) => {
      const native = natives.get(property)
      return composed(
        surface,
        property,
        at,
        native && (native.spatiallyReduced ? native.get() : sample(native.points, time)),
      )
    }
    return {
      [group]:
        group === 'transform'
          ? pose(surface, value, depth)
          : String(cssValue(group, value(group))),
      offset: time / 1000,
    }
  })
  const animation = new view.Animation(
    new view.KeyframeEffect(surface.element, frames, {
      duration: 'auto' as never,
      fill: 'both',
      easing: 'linear',
    }),
    new view.ScrollTimeline!({ source: first.scroll.element, axis: first.scroll.axis }),
  )
  try {
    if (!('rangeStart' in animation)) throw new Error('Animation ranges are unsupported.')
    Object.assign(animation, {
      rangeStart: `${first.range[0]}px`,
      rangeEnd: `${first.range[1]}px`,
    })
    void animation.finished.catch(() => {})
    animation.play()
  } catch {
    animation.cancel()
    return false
  }
  surface.animations.set(group, animation)
  timelines.add(animation)
  return true
}
