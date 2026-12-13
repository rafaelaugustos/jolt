import { Label } from '@nativescript/core'
import { animate, motionValue, type PlaybackAnimation } from '@rafaelaugusto/jolt'
import { mapKitCoordinate } from '@rafaelaugusto/jolt/native'
import { rig2d } from '@rafaelaugusto/jolt/rig'
import { audioCue } from '@rafaelaugusto/jolt/audio'
import { fullEngine } from '@rafaelaugusto/jolt/engine'
import {
  gradientText,
  motionBehaviors,
  withTimelineCues,
  motionScope,
} from '@rafaelaugusto/jolt'
import { useMotionScope, useShape, vPress } from '@rafaelaugusto/jolt/vue'
import { useAnimate, usePress } from '@rafaelaugusto/jolt/react'
import {
  animate as svelteAnimate,
  press as sveltePress,
} from '@rafaelaugusto/jolt/svelte'
import { animate as solidAnimate, press as solidPress } from '@rafaelaugusto/jolt/solid'
import {
  JoltAnimateDirective,
  JoltPressDirective,
  JoltIfDirective,
} from '@rafaelaugusto/jolt/angular'
import { createRef } from 'react'

function ReactConsumer() {
  const ref = createRef<{ nativeView: Label }>()
  const play = useAnimate(ref, [{ x: 10 }, 'snappy'])
  usePress(ref, { scale: 0.95 })
  play('fadeIn')
  // @ts-expect-error Native framework bindings reject DOM refs.
  useAnimate(createRef<{ tagName: string }>())
  return ref
}
const svelte = svelteAnimate({ nativeView: new Label() }, 'fadeIn')
svelte.update([{ x: 20 }, { duration: 500 }])
svelte.destroy()
sveltePress(new Label()).destroy()
solidAnimate(new Label(), () => [{ opacity: 1 }, 'snappy'])
solidPress(new Label(), () => ({ scale: 0.95 }))
void [ReactConsumer, JoltAnimateDirective, JoltPressDirective, JoltIfDirective]
// @ts-expect-error Unknown presets do not pass through the new actions.
svelteAnimate(new Label(), 'not-a-preset')

fullEngine()
animate(new Label(), { x: 10, borderRadius: 8 }, { haptic: 'light' })
const animation: PlaybackAnimation = animate(new Label(), { x: 100 }, 'snappy')
animation.pause()
animation.progress = 0.5
animate(motionValue(0), 100)
mapKitCoordinate({}).animate({ latitude: 1, longitude: 2 })
void [useMotionScope, vPress]
const resources = motionScope()
resources.resource(() => audioCue('~/assets/cue.wav', { iosSession: 'ambient' }))
resources.resource(() => gradientText(new Label(), { colors: ['red', 'blue'] }))
resources.retain(rig2d({ parts: { arm: {} }, poses: { wave: { arm: { rotate: 20 } } } }))
resources.retain(motionBehaviors({ idle: { run() {} } }, { rest: 'idle' }))
resources.add(
  withTimelineCues(animate(new Label(), { x: 10 }, { duration: 500 }), [
    { name: 'impact', at: 200, effect() {} },
  ]),
)
void useShape
resources.dispose()
// @ts-expect-error Existing native coordinate contract is preserved.
mapKitCoordinate({}).set({ latitude: 1 })

// The packed native testing entry shares the Web replay handle contract.
import { sensor as nativeSensor } from '@rafaelaugusto/jolt/sensors'
import {
  replaySensor,
  type SensorReplay,
  type SensorReplayOptions,
} from '@rafaelaugusto/jolt/testing'
const replayOptions: SensorReplayOptions = { manual: true }
const replaySource = nativeSensor('acceleration')
const nativeReplay: SensorReplay = replaySensor(
  replaySource,
  [
    { time: 0, values: [0, 0, 0] },
    { time: 100, values: [1, 0, 0] },
  ],
  replayOptions,
)
const replayFinished: Promise<boolean> = nativeReplay.finished
const replayPaused: boolean = nativeReplay.paused
const sampleSource: 'device-event' | 'replay' | 'none' =
  replaySource.snapshot().sampleSource
nativeReplay.pause()
nativeReplay.play()
nativeReplay.advanceTo(100)
nativeReplay.stop()
nativeReplay.dispose()
void [
  replayFinished,
  replayPaused,
  sampleSource,
  nativeReplay.duration,
  nativeReplay.time,
  nativeReplay.disposed,
]
