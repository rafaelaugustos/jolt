import type { SensorReplay, SensorReplayOptions } from '../core/sensor-replay.js'

interface ReplayState {
  time: number
  duration: number
  paused: boolean
  finished: boolean | null
}
/** Native clocks deliver samples. JS only bridges explicit controls and completion. */
export interface NativeReplayControl {
  begin(trace: string, manual: boolean): void
  state(): ReplayState
  advance(milliseconds: number): void
  pause(): void
  play(): void
  stop(): void
}

export function nativeSensorReplays(control: NativeReplayControl) {
  let current: { refresh(): void; abandon(): void } | undefined
  return {
    refresh() {
      current?.refresh()
    },
    dispose() {
      current?.abandon()
      current = undefined
    },
    replay(trace: string, options: SensorReplayOptions): SensorReplay {
      // Replacing the trace does not briefly subscribe to hardware between replays.
      current?.abandon()
      const manual = options.manual === true
      let ended = false
      let state: ReplayState = { time: 0, duration: 0, paused: true, finished: null }
      let resolve!: (completed: boolean) => void
      const finished = new Promise<boolean>((done) => {
        resolve = done
      })
      const finish = (completed: boolean) => {
        if (ended) return
        ended = true
        resolve(completed)
      }
      const refresh = () => {
        if (ended) return
        state = control.state()
        if (state.finished !== null) finish(state.finished)
      }
      const stop = () => {
        refresh()
        if (ended) return
        // A status callback can start a replacement during stop(). Preserve this
        // handle's final state before allowing native callbacks to reenter JS.
        finish(false)
        control.stop()
      }
      current = {
        refresh,
        abandon() {
          refresh()
          finish(false)
        },
      }
      try {
        control.begin(trace, manual)
        refresh()
      } catch (error) {
        finish(false)
        throw error
      }
      return {
        finished,
        get paused() {
          refresh()
          return state.paused
        },
        get disposed() {
          refresh()
          return ended
        },
        get time() {
          refresh()
          return state.time
        },
        get duration() {
          refresh()
          return state.duration
        },
        advanceTo(at) {
          refresh()
          if (!manual) throw new Error('advanceTo requires manual replay.')
          if (ended) throw new Error('Replay has finished.')
          if (!Number.isFinite(at) || at < state.time || at > state.duration)
            throw new RangeError('Replay time must increase within its duration.')
          if (state.paused)
            throw new Error('Replay is paused or has no active sensor consumers.')
          control.advance(at)
          refresh()
        },
        pause() {
          refresh()
          if (!ended) {
            control.pause()
            refresh()
          }
        },
        play() {
          refresh()
          if (!ended) {
            control.play()
            refresh()
          }
        },
        stop,
        dispose: stop,
      }
    },
  }
}
