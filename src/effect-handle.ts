/** A cleanup function that can also hold its effect in place. */
export interface EffectHandle {
  (): void
  /** True once the effect was stopped or ended on its own. */
  readonly disposed: boolean
  readonly paused: boolean
  readonly suspended: boolean
  pause(): void
  play(): void
  /** A second hold for lifecycle owners; it never clears a `pause()`. */
  suspend(): void
  resume(): void
  cancel(): void
  dispose(): void
}

export interface EffectSource {
  readonly ended: boolean
  stop(): void
  hold(held: boolean): void
}

export function effectHandle(source?: EffectSource): EffectHandle {
  let paused = false
  let suspended = false
  const ended = () => source?.ended ?? true
  const stop = () => source?.stop()
  const apply = () => {
    if (!ended()) source!.hold(paused || suspended)
  }
  return Object.defineProperties(
    Object.assign(stop, {
      pause() {
        if (paused || ended()) return
        paused = true
        apply()
      },
      play() {
        if (!paused || ended()) return
        paused = false
        apply()
      },
      suspend() {
        if (suspended || ended()) return
        suspended = true
        apply()
      },
      resume() {
        if (!suspended || ended()) return
        suspended = false
        apply()
      },
      cancel: stop,
      dispose: stop,
    }),
    {
      disposed: { get: ended },
      paused: { get: () => paused },
      suspended: { get: () => suspended },
    },
  ) as EffectHandle
}

/** Freezes a layer tree at its current time. */
export function holdLayer(layer: CALayer) {
  if (layer.speed === 0) return
  const time = layer.convertTimeFromLayer(CACurrentMediaTime(), null)
  layer.speed = 0
  layer.timeOffset = time
}

export function releaseLayer(layer: CALayer) {
  if (layer.speed !== 0) return
  const held = layer.timeOffset
  layer.speed = 1
  layer.timeOffset = 0
  layer.beginTime = 0
  layer.beginTime = layer.convertTimeFromLayer(CACurrentMediaTime(), null) - held
}
