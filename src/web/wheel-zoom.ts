import { constrain } from '../core/gesture-math.js'
import type { WebGesturePosition } from './gestures.js'
import { inputChild, type inputEvents } from './interaction.js'

// Only the public composed input opts into wheel zoom. Sheet and navigation
// controllers share the pointer recognizer without importing this listener.
export function wheelZoom(
  events: ReturnType<typeof inputEvents>,
  target: HTMLElement,
  policy: true | 'ctrl',
  min: number,
  max: number,
  axis: 'x' | 'y' | 'both' | false,
  read: () => WebGesturePosition | undefined,
  zoom: (e: WheelEvent, next: WebGesturePosition) => void,
) {
  events.on(
    target,
    'wheel',
    (e: WheelEvent) => {
      if (
        e.defaultPrevented ||
        !e.cancelable ||
        inputChild(e, target) ||
        (policy === 'ctrl' && !e.ctrlKey) ||
        !Number.isFinite(e.deltaY) ||
        !e.deltaY
      )
        return
      const current = read()
      if (!current) return
      const rect = target.getBoundingClientRect()
      const pixels =
        e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? rect.height : 1)
      const scale = constrain(current.scale * Math.exp(-pixels * 0.002), min, max)
      if (scale === current.scale) return
      const ratio = scale / current.scale
      const fx = e.clientX - rect.left - rect.width / 2
      const fy = e.clientY - rect.top - rect.height / 2
      const next = { ...current, scale }
      if (axis && axis !== 'y') next.x = fx - (fx - current.x) * ratio
      if (axis && axis !== 'x') next.y = fy - (fy - current.y) * ratio
      zoom(e, next)
    },
    false,
  )
}
