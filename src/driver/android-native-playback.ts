import type { Track } from '../track.js'
import type { AndroidPlayback } from './android-playback.js'

type Playback = typeof org.rafaelaugusto.jolt.KeyframePlayback
type Curve = org.rafaelaugusto.jolt.KeyframePlayback.Curve

const events = new Map<number, (event: number) => void>()
const listening = new WeakSet<Playback>()
const curves = new WeakMap<
  readonly number[],
  { times: readonly number[]; scale: number; curve: Curve }[]
>()
let nextId = 0

/** The native playback class, once the app binary includes it. */
export function playbackClass(): Playback | undefined {
  const native =
    typeof org !== 'undefined' ? org.rafaelaugusto?.jolt?.KeyframePlayback : undefined
  if (typeof native?.start !== 'function') return undefined
  if (!listening.has(native)) {
    listening.add(native)
    native.setListener(
      new native.Listener({
        onEvent(id: number, event: number) {
          events.get(id)?.(event)
        },
      }),
    )
  }
  return native
}

/** Tracks that share a sampled trajectory share its native copy. */
function curveOf(native: Playback, track: Track, scale: number) {
  let known = curves.get(track.values)
  const found = known?.find(
    (entry) => entry.times === track.times && entry.scale === scale,
  )
  if (found) return found.curve
  const curve = native.curve(track.times, track.values, scale)
  if (!known) curves.set(track.values, (known = []))
  known.push({ times: track.times, scale, curve })
  return curve
}

export function nativePlayback(
  native: Playback,
  nativeView: android.view.View,
  property: android.util.Property<android.view.View, java.lang.Float>,
  track: Track,
  scale: number,
  onEnd: () => void,
  fade: () => (() => void) | undefined,
): AndroidPlayback {
  const id = nextId++
  let restoreLayer: (() => void) | undefined
  const releaseLayer = () => {
    restoreLayer?.()
    restoreLayer = undefined
  }
  const fades =
    track.property === 'opacity' &&
    track.values.some((value) => value !== track.values[0])
  events.set(id, (event) => {
    if (event === native.START) restoreLayer = fade()
    else if (event === native.RELEASE) releaseLayer()
    else if (event === native.END) {
      events.delete(id)
      releaseLayer()
      onEnd()
    }
  })
  const playback = native.start(
    nativeView,
    property,
    curveOf(native, track, scale),
    track.duration,
    track.delay,
    track.repeat,
    track.reverse,
    id,
    fades,
    fades,
  )
  return {
    elapsed: () => playback.elapsed(),
    control(position, paused, command = 'seek') {
      playback.control(
        position,
        paused,
        command === 'pause'
          ? native.PAUSE
          : command === 'play'
            ? native.PLAY
            : native.SEEK,
      )
    },
    cancel() {
      if (!events.delete(id)) return
      releaseLayer()
      playback.cancel()
    },
  }
}

/** A timer that follows the animator duration scale, with one native call. */
export function nativeMarker(native: Playback, ms: number, callback: () => void) {
  const id = nextId++
  events.set(id, () => {
    events.delete(id)
    callback()
  })
  const marker = native.marker(ms, id)
  return () => {
    if (events.delete(id)) marker.cancel()
  }
}
