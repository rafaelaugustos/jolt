import {
  createRecorder,
  type RecordedDocument,
  type RecorderOptions,
} from '../core/scene-record.js'

export type {
  RecordedDocument,
  RecordedMotion,
  RecorderOptions,
} from '../core/scene-record.js'

export interface ElementRecording {
  /** Marks this instant in the document and samples it, so a peak between frames is kept. */
  cue(name: string): void
  /** Takes a last sample, stops reading and returns the document. */
  stop(): RecordedDocument
  /** Stops reading and drops the samples. */
  cancel(): void
}

const DEGREES = 180 / Math.PI

/**
 * Records what elements look like on every animation frame: translation, scale, rotation and
 * opacity from their computed style, whatever moves them. It forces a style read per frame,
 * so use it while authoring. 3D rotations and motion that comes from layout are not read.
 */
export function recordElements(
  elements: Readonly<Record<string, Element>>,
  options: RecorderOptions = {},
): ElementRecording {
  const entries = Object.entries(elements)
  const view = entries[0]?.[1].ownerDocument.defaultView
  if (!view) throw new TypeError('Recording needs elements in a live document.')
  const recorder = createRecorder(options)
  const turns = new Map<string, number>()
  let frame = 0
  let last = -Infinity
  let result: RecordedDocument | undefined
  let ended = false

  const matrix = (style: CSSStyleDeclaration) => {
    const own = style.transform === 'none' ? '' : style.transform
    const parts = [style.translate, style.rotate, style.scale].map((value, index) => {
      if (!value || value === 'none') return ''
      const values = value.split(' ')
      if (index === 1) return values.length === 1 ? `rotate(${value})` : ''
      return `${index ? 'scale' : 'translate'}(${values.slice(0, 2).join(',')})`
    })
    try {
      return new view.DOMMatrixReadOnly(`${parts.join(' ')} ${own}`.trim())
    } catch {
      return new view.DOMMatrixReadOnly(own)
    }
  }
  const read = (now: number) => {
    const time = Math.max(now, last)
    last = time
    const nodes: Record<string, Record<string, number>> = {}
    for (const [name, element] of entries) {
      const style = view.getComputedStyle(element)
      const { a, b, c, d, e, f } = matrix(style)
      const scaleX = Math.hypot(a, b)
      let rotate = scaleX ? Math.atan2(b, a) * DEGREES : 0
      const before = turns.get(name)
      if (before !== undefined) rotate += 360 * Math.round((before - rotate) / 360)
      turns.set(name, rotate)
      nodes[name] = {
        x: e,
        y: f,
        scaleX,
        scaleY: scaleX ? (a * d - b * c) / scaleX : Math.hypot(c, d),
        rotate,
        opacity: Number(style.opacity),
      }
    }
    recorder.capture(time, nodes)
  }
  const tick = (time: number) => {
    read(time)
    frame = view.requestAnimationFrame(tick)
  }
  const end = () => {
    ended = true
    view.cancelAnimationFrame(frame)
  }
  read(view.performance.now())
  frame = view.requestAnimationFrame(tick)

  return {
    cue(name) {
      if (ended) return
      read(view.performance.now())
      recorder.cue(name, last)
    },
    stop() {
      if (result) return result
      if (ended) throw new Error('This recording was cancelled.')
      end()
      read(view.performance.now())
      return (result = recorder.finish())
    },
    cancel: end,
  }
}
