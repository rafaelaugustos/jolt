/**
 * A JavaScript copy of platforms/android/.../KeyframePlayback.java, built on whatever
 * `KeyframeFactory` and `ValueAnimator` the test stubs, so driver tests can run
 * against the native playback path.
 */
interface Animator {
  addListener(listener: object): void
  setDuration(ms: number): void
  setStartDelay(ms: number): void
  setRepeatCount(count: number): void
  setRepeatMode(mode: number): void
  start(): void
  cancel(): void
  pause(): void
  resume(): void
  getCurrentPlayTime(): number
  setCurrentPlayTime(ms: number): void
}

interface Curve {
  times: number[]
  values: number[]
  unit: number
  first: number
}

type Factory = {
  createCompact(
    view: unknown,
    property: unknown,
    times: number[],
    values: number[],
    unit: number,
  ): Animator
}

export function createKeyframePlayback(factory: () => Factory) {
  let listener: { onEvent(id: number, event: number): void } | null = null
  const emit = (id: number, event: number) => listener?.onEvent(id, event)
  const START = 0,
    RELEASE = 1,
    END = 2,
    MARKER = 3,
    PAUSE = 1,
    PLAY = 2

  class KeyframePlayback {
    static START = START
    static RELEASE = RELEASE
    static END = END
    static MARKER = MARKER
    static SEEK = 0
    static PAUSE = PAUSE
    static PLAY = PLAY
    static Listener = class {
      constructor(callbacks: { onEvent(id: number, event: number): void }) {
        return callbacks
      }
    }
    static setListener(next: typeof listener) {
      listener = next
    }
    static curve(times: number[], values: number[], unit: number): Curve {
      if (times.length !== values.length || values.length < 2)
        throw new Error('A track needs matching times and at least two values')
      return { times: [...times], values: [...values], unit, first: values[0]! * unit }
    }
    static start(
      view: Record<string, (value: number) => void>,
      property: string,
      curve: Curve,
      duration: number,
      delay: number,
      repeat: number,
      reverse: boolean,
      id: number,
      notifyStart: boolean,
      notifyRelease: boolean,
    ) {
      const animator = factory().createCompact(
        view,
        property,
        curve.times,
        curve.values,
        curve.unit,
      )
      animator.setDuration(Math.max(Math.round(duration), 1))
      animator.setStartDelay(Math.max(Math.round(delay), 0))
      if (repeat > 0) {
        animator.setRepeatCount(repeat === Infinity ? -1 : repeat)
        animator.setRepeatMode(reverse ? 2 : 1)
      }
      view[`set${property[0]!.toUpperCase()}${property.slice(1)}`]!(curve.first)
      const playback = new KeyframePlayback(
        animator,
        id,
        delay,
        notifyStart,
        notifyRelease,
      )
      animator.start()
      return playback
    }
    static marker(ms: number, id: number) {
      const marker = (
        android.animation.ValueAnimator as unknown as { ofFloat(): Animator }
      ).ofFloat()
      marker.setDuration(Math.max(Math.round(ms), 0))
      let cancelled = false
      marker.addListener({
        onAnimationStart() {},
        onAnimationRepeat() {},
        onAnimationCancel() {
          cancelled = true
        },
        onAnimationEnd() {
          if (!cancelled) emit(id, MARKER)
        },
      })
      marker.start()
      return marker
    }

    suppressed = false
    stopped = false
    started = false
    acquired = false
    holding = false
    held = 0
    origin = 0
    delay: number

    constructor(
      readonly animator: Animator,
      readonly id: number,
      readonly trackDelay: number,
      notifyStart: boolean,
      notifyRelease: boolean,
    ) {
      this.delay = trackDelay
      animator.addListener({
        onAnimationStart: () => {
          if (this.suppressed || this.stopped) return
          this.started = true
          if (!this.acquired) {
            this.acquired = true
            if (notifyStart) emit(id, START)
          }
        },
        onAnimationRepeat() {},
        onAnimationCancel: () => {
          if (!this.suppressed && !this.stopped && notifyRelease) emit(id, RELEASE)
        },
        onAnimationEnd: () => {
          if (this.suppressed || this.stopped || this.holding) return
          this.stopped = true
          emit(this.id, END)
        },
      })
    }

    elapsed() {
      if (this.holding) return this.held
      return this.started
        ? this.origin + this.delay + this.animator.getCurrentPlayTime()
        : this.origin
    }

    control(position: number, paused: boolean, command: number) {
      if (this.stopped) return
      if (command === PAUSE) {
        this.holding = true
        this.held = position
        this.animator.pause()
        return
      }
      if (command === PLAY) {
        this.holding = false
        this.animator.resume()
        return
      }
      this.suppressed = true
      this.animator.cancel()
      this.started = false
      this.origin = Math.min(position, this.trackDelay)
      this.delay = Math.max(0, this.trackDelay - position)
      this.animator.setStartDelay(Math.round(this.delay))
      this.holding = paused
      this.held = position
      this.suppressed = false
      this.animator.start()
      if (paused) this.animator.pause()
      if (position >= this.trackDelay)
        this.animator.setCurrentPlayTime(
          Math.max(0, Math.round(position - this.trackDelay)),
        )
    }

    cancel() {
      if (this.stopped) return
      this.stopped = true
      this.animator.cancel()
    }
  }
  return KeyframePlayback
}
