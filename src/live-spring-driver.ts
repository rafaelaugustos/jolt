import type { ScalarInstruction } from './core/scalar-program.js'
import { extensions } from './extensions.js'
import { isAndroid, type View } from '@nativescript/core'
import type { NumericProperty } from './properties.js'
import { isLivePaint, livePaintConfig, type LiveEdge } from './live-paint.js'
import { retainInteractiveLayout } from './driver/ios-layout.js'

export interface LiveMapping {
  input: readonly number[]
  output: readonly number[]
  clamp: boolean
  /** Final mapping only: premultiplied OKLab, packed unsigned ARGB output. */
  color?: boolean
}
export type LiveProperty =
  | NumericProperty
  | LiveEdge
  | 'backgroundColor'
  | 'borderColor'
  | 'color'
  | 'borderRadius'
  | 'borderWidth'
export interface LiveSpringPhysics {
  stiffness: number
  damping: number
  mass: number
  restDelta: number
  restSpeed: number
}
export interface LiveInput {
  value: number
  running: boolean
  elapsed: number
  duration: number
  delay: number
  repeat: number
  reverse: boolean
  to: number
  times: readonly number[]
  values: readonly number[]
}
export interface LiveBinding {
  value(): number
  layers(inputs: readonly LiveInput[]): void
  cancel(): void
}
export interface LiveNode {
  compute?(sources: readonly LiveNode[], program: readonly ScalarInstruction[]): void
  position(): number
  velocity(): number
  moving(): boolean
  follow(source: LiveNode, maps: readonly LiveMapping[]): void
  update(input: LiveInput): void
  /** Several sampled inputs over a rest value, each on its own clock, summed natively. */
  inputs(rest: number, inputs: readonly LiveInput[]): void
  reduced(value: boolean): void
  paused(value: boolean): void
  /** Drops the velocity where the node is. Absent on a binary built before it existed. */
  rest?(): void
  bind(view: View, property: LiveProperty, maps: readonly LiveMapping[]): LiveBinding
  dispose(): void
}
export interface LiveSpringDriver {
  create(initial: number, physics: LiveSpringPhysics, reduced: boolean): LiveNode
  sync(view: View): void
}
let override: LiveSpringDriver | undefined
export function setLiveSpringDriver(driver: LiveSpringDriver | undefined) {
  override = driver
  extensions.live = syncLiveSprings
}
export function liveSpringDriver(): LiveSpringDriver {
  if (override) return override
  if (!available())
    throw new Error(
      'springValue() needs the Jolt native classes. Rebuild the native app after upgrading Jolt.',
    )
  return nativeDriver
}
/** Native composition is optional: an app binary without the classes keeps sampled playback. */
export function liveComposition(): LiveSpringDriver | undefined {
  return override ?? (available() ? nativeDriver : undefined)
}
export const stillPhysics: LiveSpringPhysics = {
  stiffness: 100,
  damping: 20,
  mass: 1,
  restDelta: 0.001,
  restSpeed: 0.01,
}
function available() {
  return isAndroid
    ? typeof org !== 'undefined' &&
        typeof org.rafaelaugusto.jolt.LiveSpring === 'function'
    : typeof JoltLiveSpring !== 'undefined'
}
/** Native views with live bindings. A view without one has nothing to sync. */
const boundViews = new WeakMap<object, number>()
/** Registers a native view whose live bindings must be reapplied when its layout changes. */
export function retainBound(native: object) {
  boundViews.set(native, (boundViews.get(native) ?? 0) + 1)
  extensions.live = syncLiveSprings
  let released = false
  return () => {
    if (released) return
    released = true
    boundViews.set(native, boundViews.get(native)! - 1)
  }
}
export function syncLiveSprings(view: View) {
  if (override) override.sync(view)
  else if (
    view.nativeViewProtected &&
    boundViews.get(view.nativeViewProtected) &&
    available()
  )
    nativeDriver.sync(view)
}
/** Validate every loaded native target before bind() replaces any existing owner. */
export function validateLivePaintRuntime(view: View, property: string) {
  if (override || !isLivePaint(property) || !view.nativeViewProtected) return
  if (!isAndroid) {
    if (typeof JoltLivePaint === 'undefined')
      throw new Error('Live paint needs rebuilt Jolt native classes.')
    return
  }
  const colors = ['backgroundColor', 'borderColor', 'color']
  const color = colors.indexOf(property)
  const channels = [
    'borderRadius',
    'borderWidth',
    'elevation',
    'translationZ',
    'borderTopLeftRadius',
    'borderTopRightRadius',
    'borderBottomRightRadius',
    'borderBottomLeftRadius',
    'borderTopWidth',
    'borderRightWidth',
    'borderBottomWidth',
    'borderLeftWidth',
  ]
  const target =
    color >= 0
      ? new org.rafaelaugusto.jolt.ColorTarget(view.nativeViewProtected, color, 0)
      : new org.rafaelaugusto.jolt.DecorationTarget(
          view.nativeViewProtected,
          channels.indexOf(property),
          0,
          0,
        )
  if (!target.isSupported())
    throw new TypeError(`Unsupported native live paint target for ${property}.`)
}
const handles = new WeakMap<
  LiveNode,
  org.rafaelaugusto.jolt.LiveSpring | JoltLiveSpring
>()
/** Internal native input connection; never exposes handles through the public value API. */
export function nativeLiveNode(node: LiveNode) {
  const handle = handles.get(node)
  if (!handle) throw new Error('A gesture needs a native live value node.')
  return handle
}
const nativeDriver: LiveSpringDriver = {
  create(initial, physics, reduced) {
    const { stiffness, damping, mass, restDelta, restSpeed } = physics
    if (isAndroid) {
      const native = new org.rafaelaugusto.jolt.LiveSpring(
        initial,
        stiffness,
        damping,
        mass,
        restDelta,
        restSpeed,
        reduced,
      )
      const node: LiveNode = {
        compute: (sources, program) => {
          const inputs = Array.create(org.rafaelaugusto.jolt.LiveSpring, sources.length)
          sources.forEach((source, i) => {
            inputs[i] = handles.get(source) as org.rafaelaugusto.jolt.LiveSpring
          })
          native.compute(inputs, JSON.stringify(program))
        },
        position: () => native.getPosition(),
        velocity: () => native.getVelocity(),
        moving: () => native.isMoving(),
        follow: (source, maps) =>
          native.follow(
            handles.get(source) as org.rafaelaugusto.jolt.LiveSpring,
            JSON.stringify(maps),
          ),
        update: (input) =>
          input.running
            ? native.updateInput(JSON.stringify(input))
            : native.setTarget(input.value),
        inputs: (rest, inputs) => native.setInputs(rest, JSON.stringify(inputs)),
        reduced: (value) => native.setReduced(value),
        paused: (value) => native.setPaused(value),
        rest: () => native.rest?.(),
        bind(view, property, maps) {
          const binding = native.bind(
            view.nativeViewProtected,
            property,
            JSON.stringify(maps),
          )
          const release = retainBound(view.nativeViewProtected)
          return {
            value: () => binding.getValue(),
            layers: (inputs) => binding.setLayers(JSON.stringify(inputs)),
            cancel: () => {
              binding.cancel()
              release()
            },
          }
        },
        dispose: () => native.dispose(),
      }
      handles.set(node, native)
      return node
    }
    const native = JoltLiveSpring.createStiffnessDampingMassRestDeltaRestSpeedReduced(
      initial,
      stiffness,
      damping,
      mass,
      restDelta,
      restSpeed,
      reduced,
    )
    const node: LiveNode = {
      compute: (sources, program) => {
        const inputs = NSMutableArray.alloc().initWithCapacity(
          sources.length,
        ) as NSMutableArray<JoltLiveSpring>
        sources.forEach((source) =>
          inputs.addObject(handles.get(source) as JoltLiveSpring),
        )
        native.computeProgram(inputs, JSON.stringify(program))
      },
      position: () => native.position,
      velocity: () => native.velocity,
      moving: () => native.moving,
      follow: (source, maps) =>
        native.followMappings(
          handles.get(source) as JoltLiveSpring,
          JSON.stringify(maps),
        ),
      update: (input) =>
        input.running
          ? native.updateInput(JSON.stringify(input))
          : native.setTarget(input.value),
      inputs: (rest, inputs) => native.setInputsRest(JSON.stringify(inputs), rest),
      reduced: (value) => native.setReduced(value),
      paused: (value) => native.setPaused(value),
      rest: () => native.rest?.(),
      bind(view, property, maps) {
        if (isLivePaint(property)) {
          if (typeof JoltLivePaint === 'undefined')
            throw new Error('Live paint needs rebuilt Jolt native classes.')
          JoltLivePaint.configureConfigBorder(
            view.nativeViewProtected,
            livePaintConfig(view),
            view.nativeViewProtected.borderLayer ?? null,
          )
        }
        const releaseLayout = retainInteractiveLayout(view)
        let binding: JoltLiveSpringBinding
        try {
          binding = native.bindPropertyMappings(
            view.nativeViewProtected,
            property,
            JSON.stringify(maps),
          )
        } catch (error) {
          releaseLayout()
          throw error
        }
        const release = retainBound(view.nativeViewProtected)
        return {
          value: () => binding.value,
          layers: (inputs) => binding.setLayers(JSON.stringify(inputs)),
          cancel: () => {
            binding.cancel()
            releaseLayout()
            release()
          },
        }
      },
      dispose: () => native.dispose(),
    }
    handles.set(node, native)
    return node
  },
  sync(view) {
    if (isAndroid) org.rafaelaugusto.jolt.LiveSpring.sync(view.nativeViewProtected)
    else {
      if (typeof JoltLivePaint !== 'undefined')
        JoltLivePaint.refreshConfigBorder(
          view.nativeViewProtected,
          livePaintConfig(view),
          view.nativeViewProtected.borderLayer ?? null,
        )
      JoltLiveSpring.sync(view.nativeViewProtected)
    }
  },
}
