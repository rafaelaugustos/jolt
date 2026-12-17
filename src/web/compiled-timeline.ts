import type { CompiledRuntime } from './compiled.js'

/** A static `scrollLinked()` resolved during the build. */
export interface CompiledScroll {
  frames: readonly CompiledScrollFrame[]
  /** Spatial channels held at their last keyframe, as reduced motion plays them. */
  reduced: readonly CompiledScrollFrame[]
  axis: 'x' | 'y'
  /** Pixel offsets on a scroll timeline, or named ranges on the anchor's view timeline. */
  range: readonly [string, string]
  view?: true
}

export interface CompiledScrollFrame {
  offset: number
  transform: string
  opacity: number
}

export interface CompiledScrollLink {
  readonly execution: 'scroll-timeline' | 'scheduler' | 'released'
  refresh(): void
  dispose(): void
}

type Timeline = new (options: {
  source?: Element | null
  subject?: Element
  axis: 'x' | 'y'
}) => AnimationTimeline

/**
 * Plays a compiled `scrollLinked()` on a scroll timeline, or on the view timeline of an
 * element range's anchor, as `animation-timeline: scroll()` and `view()` do. Browsers
 * without those timelines load the runtime and link the original keyframes and options.
 */
export function scrollLinked(
  runtime: CompiledRuntime,
  source: Document | HTMLElement,
  target: HTMLElement,
  motion: CompiledScroll,
  frames: unknown,
  options: { range: unknown },
): CompiledScrollLink {
  const view = runtime.document.defaultView!
  const Timeline = (view as unknown as Record<string, Timeline | undefined>)[
    motion.view ? 'ViewTimeline' : 'ScrollTimeline'
  ]
  let ended = false
  let fallback: CompiledScrollLink | undefined
  let animation: Animation | undefined
  const query = view.matchMedia?.('(prefers-reduced-motion: reduce)')
  const transform = view.getComputedStyle(target).transform
  const base = transform === 'none' ? '' : `${transform} `
  const keyframes = () =>
    (runtime.reducedMotion() ? motion.reduced : motion.frames).map((frame) => ({
      ...frame,
      transform: base + frame.transform,
    }))
  const update = () => (animation?.effect as KeyframeEffect).setKeyframes(keyframes())
  if (Timeline && view.CSS?.supports('animation-range-start', '1px')) {
    animation = new view.Animation(
      new view.KeyframeEffect(target, keyframes(), {
        duration: 'auto' as never,
        fill: 'both',
        easing: 'linear',
      }),
      new Timeline(
        motion.view
          ? {
              subject: (options.range as { element: Element }).element,
              axis: motion.axis,
            }
          : {
              source: (source === runtime.document
                ? runtime.document.scrollingElement
                : source) as Element,
              axis: motion.axis,
            },
      ),
    )
    Object.assign(animation, { rangeStart: motion.range[0], rangeEnd: motion.range[1] })
    animation.play()
    query?.addEventListener('change', update)
  } else
    import('./compiled-scroll.js')
      .then(({ link }) => {
        if (!ended) fallback = link(runtime, source, target, frames, options)
      })
      .catch((error: unknown) => view.reportError(error))
  return {
    get execution() {
      return ended
        ? 'released'
        : (fallback?.execution ?? (animation ? 'scroll-timeline' : 'scheduler'))
    },
    refresh: () => fallback?.refresh(),
    dispose() {
      if (ended) return
      ended = true
      query?.removeEventListener('change', update)
      if (animation?.playState !== 'idle') animation?.commitStyles()
      animation?.cancel()
      fallback?.dispose()
    },
  }
}
