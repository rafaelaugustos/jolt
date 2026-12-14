import {
  BaseTransition,
  defineComponent,
  h,
  onUnmounted,
  onBeforeUpdate,
  onActivated,
  onDeactivated,
  readonly,
  shallowRef,
  type App,
  type BaseTransitionProps,
  type NSVElement,
  type ObjectDirective,
  type PropType,
  type Ref,
} from 'nativescript-vue'
import {
  animateLayout,
  type LayoutOptions,
  type Animation,
  springs,
  gradient,
  press,
  motionScope,
  bind,
  motionValue,
  scrollValue,
  onKeyboard,
  onReducedMotion,
  stop,
  type Bindings,
  type MotionValue,
  type ScrollValue,
  type Target,
  reducedMotion,
  type KeyboardState,
  type MotionScope,
  type AnimateOptions,
  type Keyframes,
  type PlaybackAnimation,
  type PresetName,
  type SpringName,
  type Gradient,
  type GradientOptions,
  type Transition,
} from '../index.js'
import type { LayoutExit } from '../core/layout-exit.js'
import { isValue } from '../value-hooks.js'
import { scopeOwnership } from '../scope-ownership.js'
import { prepareGradient, type GradientValues } from '../gradient.js'
import { currentKeyboard } from '../keyboard.js'
import { animate, toView } from '../animate.js'
import { shape, type Shape, type ShapeOptions } from '../shapes/index.js'

type Host = NSVElement
type Options = AnimateOptions | SpringName

/** A preset name or keyframes, alone or paired with a transition. */
export type AnimateValue =
  PresetName | Keyframes | readonly [animation: PresetName | Keyframes, options?: Options]

/** The gradient, alone or paired with the transition for later changes. */
export type GradientValue =
  | GradientOptions
  | readonly [gradient: GradientOptions, transition?: Transition | SpringName]

/** The pressed keyframes, alone or paired with a transition. */
export type PressValue = Keyframes | readonly [pressed: Keyframes, options?: Options]

export interface TransitionProps {
  /** Played when the child is inserted. */
  enter?: AnimateValue
  /** Played before the child is removed. */
  leave?: AnimateValue
  /** Also play `enter` on the first render. */
  appear?: boolean
  mode?: 'in-out' | 'out-in' | 'default'
}

const animations = new WeakMap<object, PlaybackAnimation>()
const scopes = new WeakMap<object, ReturnType<typeof scopeOwnership>>()
const removers = new WeakMap<object, () => void>()
const gradients = new WeakMap<
  object,
  { gradient: Gradient; colors: number; release?: () => void }
>()

function split<T>(
  value: T | readonly [T, Options?],
): [animation: T, options: Options | undefined] {
  return Array.isArray(value)
    ? [value[0] as T, value[1] as Options | undefined]
    : [value as T, undefined]
}

function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (isValue(a) || isValue(b)) return false
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null)
    return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) =>
      same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  )
}

function play(el: Host, value: AnimateValue) {
  const [animation, options] = split<PresetName | Keyframes>(value)
  let owned = scopes.get(el)
  if (!owned) scopes.set(el, (owned = scopeOwnership()))
  const [, startOwned] = owned
  const handle = startOwned(() => animate(el, animation, options))
  animations.set(el, handle)
  return handle
}

function cancel(el: Host) {
  scopes.get(el)?.[0].dispose()
  scopes.delete(el)
  animations.delete(el)
}

function attach(el: Host, value: PressValue | undefined) {
  const [pressed, options] = value === undefined ? [] : split<Keyframes>(value)
  removers.set(el, press(el, pressed, options))
}

/**
 * Plays an animation when the element mounts, and again whenever the value changes.
 *
 * ```vue
 * <Label v-animate="'fadeInUp'" />
 * <Label v-animate="['popIn', { delay: 200 }]" />
 * ```
 */
export const vAnimate: ObjectDirective<Host, AnimateValue> = {
  mounted(el, { value }) {
    play(el, value)
  },
  updated(el, { value, oldValue }) {
    if (!same(value, oldValue)) play(el, value)
  },
  unmounted: cancel,
}

/**
 * Press feedback while a finger is on the element.
 *
 * ```vue
 * <GridLayout v-press />
 * <GridLayout v-press="{ scale: 0.95 }" />
 * ```
 */
export const vPress: ObjectDirective<Host, PressValue | undefined> = {
  mounted(el, { value }) {
    attach(el, value)
  },
  updated(el, { value, oldValue }) {
    if (same(value, oldValue)) return
    removers.get(el)?.()
    attach(el, value)
  },
  unmounted(el) {
    removers.get(el)?.()
    removers.delete(el)
  },
}

function paint(el: Host, value: GradientValue, animated: boolean) {
  const [options, transition] = (Array.isArray(value) ? value : [value]) as [
    GradientOptions,
    (Transition | SpringName)?,
  ]
  const current = gradients.get(el)
  prepareGradient(options)
  const colors = options.colors.length
  const hasBindings = [
    options.angle,
    options.radius,
    options.center?.x,
    options.center?.y,
    ...options.colors,
    ...(options.stops ?? []),
  ].some(isValue)
  if (current && current.gradient.type === options.type) {
    const { type, ...values } = options
    const previous = current.release
    if (hasBindings) current.release = current.gradient.bind(values)
    else {
      if (animated && current.colors === colors)
        current.gradient.animate(values as GradientValues, transition)
      else current.gradient.set(values as GradientValues)
      current.release = undefined
    }
    previous?.()
    current.colors = colors
    return
  }
  current?.gradient.remove()
  // Track directive ownership explicitly, including bindings omitted on a later update.
  const made = gradient(el, options)
  const release = hasBindings ? made.bind(options) : undefined
  gradients.set(el, { gradient: made, colors, release })
}

/**
 * Paints a native gradient behind the element, and animates to the new values when they change.
 * A change of type, or of the number of colors, applies at once.
 *
 * ```vue
 * <GridLayout v-gradient="{ type: 'linear', colors: ['#18181B', '#3F3F46'], angle: 135 }" />
 * <GridLayout v-gradient="[{ type: 'linear', colors: active ? hot : cold }, 'snappy']" />
 * ```
 */
export const vGradient: ObjectDirective<Host, GradientValue> = {
  mounted(el, { value }) {
    paint(el, value, false)
  },
  updated(el, { value, oldValue }) {
    if (!same(value, oldValue)) paint(el, value, true)
  },
  unmounted(el) {
    gradients.get(el)?.gradient.remove()
    gradients.delete(el)
  },
}

/** The hooks `JoltTransition` hands to Vue's `BaseTransition`. */
export function transitionHooks(props: TransitionProps): BaseTransitionProps<Host> {
  const run = (value: AnimateValue | undefined) => (el: Host, done: () => void) => {
    if (value === undefined) {
      done()
      return
    }
    const handle = play(el, value)
    void handle.finished.then(() => {
      if (animations.get(el) === handle) animations.delete(el)
      done()
    })
  }
  const hooks: BaseTransitionProps<Host> = {
    onEnter: run(props.enter),
    onEnterCancelled: cancel,
    onLeave: run(props.leave),
    onLeaveCancelled: cancel,
  }
  if (props.appear) {
    hooks.onAppear = hooks.onEnter
    hooks.onAppearCancelled = cancel
  }
  return hooks
}

const value = {
  type: [String, Object, Array] as PropType<AnimateValue>,
  default: undefined,
}

/**
 * Animates a child in and out. Vue keeps the element until the leave animation settles.
 *
 * ```vue
 * <JoltTransition enter="popIn" leave="fadeOut">
 *   <Label v-if="visible" text="Saved" />
 * </JoltTransition>
 * ```
 */
export const JoltTransition = /* @__PURE__ */ defineComponent({
  name: 'JoltTransition',
  props: {
    enter: value,
    leave: value,
    appear: Boolean,
    mode: { type: String as PropType<TransitionProps['mode']>, default: undefined },
  },
  setup(props, { slots }) {
    return () =>
      h(
        BaseTransition,
        { ...transitionHooks(props), mode: props.mode, appear: props.appear },
        slots,
      )
  },
})

/** Keyed direct children; fades entrances, snapshots removals, and moves survivors. */
export const JoltTransitionGroup = /* @__PURE__ */ defineComponent({
  name: 'JoltTransitionGroup',
  inheritAttrs: false,
  props: {
    tag: { type: String, default: 'StackLayout' },
    enter: { type: Boolean, default: true },
    leave: {
      type: [String, Object, Boolean] as PropType<LayoutExit>,
      default: 'fadeOut',
    },
    move: {
      type: [String, Object] as PropType<SpringName | LayoutOptions>,
      default: 'snappy',
    },
  },
  setup(props, { slots, attrs }) {
    let host: Target | null = null,
      animation: Animation | undefined
    const stop = () => {
      animation?.stop()
      animation = undefined
    }
    onBeforeUpdate(() => {
      if (!host) return
      const move = typeof props.move === 'string' ? springs[props.move] : props.move
      animation = animateLayout(host, { ...move, enter: props.enter, exit: props.leave })
    })
    onDeactivated(stop)
    onUnmounted(stop)
    return () =>
      h(
        props.tag,
        {
          ...attrs,
          ref: (value: unknown) => {
            host = value as Target | null
          },
        },
        slots.default?.(),
      )
  },
})

/** Registers `v-animate`, `v-press`, `v-gradient`, `JoltTransition` and `JoltTransitionGroup`. */
export function install(app: App) {
  app.directive('animate', vAnimate)
  app.directive('press', vPress)
  app.directive('gradient', vGradient)
  app.component('JoltTransition', JoltTransition)
  app.component('JoltTransitionGroup', JoltTransitionGroup)
}

export default { install }

/** Call in setup(): suspend cached components and dispose only on actual unmount. */
export function useMotionScope(): MotionScope {
  const scope = motionScope()
  onUnmounted(() => scope.dispose())
  onDeactivated(() => scope.suspend())
  onActivated(() => scope.resume())
  return scope
}

/** A retained drawing bound through a template ref; replace/unmount disposes its owner. */
export function useShape(options: ShapeOptions): {
  readonly current: Shape | null
  ref(target: Target | null): void
} {
  const scope = useMotionScope()
  let current: Shape | null = null
  let view: ReturnType<typeof toView> | null = null
  onUnmounted(() => {
    current = null
    view = null
  })
  return {
    get current() {
      return current
    },
    ref(target) {
      if (scope.disposed) return
      const next = target ? toView(target) : null
      if (next === view) return
      if (current) scope.release(current)
      current = null
      view = null
      if (next) {
        current = scope.resource(() =>
          shape(next, { ...options, unload: options.unload ?? 'pause' }),
        )
        view = next
      }
    },
  }
}

/** Call in setup(): whether motion is reduced, kept up to date until the component unmounts. */
export function useReducedMotion(): Readonly<Ref<boolean>> {
  const reduced = shallowRef(reducedMotion())
  const off = onReducedMotion((value) => (reduced.value = value))
  onUnmounted(off)
  return readonly(reduced)
}

/** Call in setup(): the keyboard's state, kept up to date until the component unmounts. */
export function useKeyboard(): Readonly<Ref<KeyboardState>> {
  const keyboard = shallowRef<KeyboardState>(currentKeyboard())
  const off = onKeyboard((next) => (keyboard.value = next))
  keyboard.value = currentKeyboard()
  onUnmounted(off)
  return readonly(keyboard) as Readonly<Ref<KeyboardState>>
}

/** Call in setup(): a motion value that stops when the component unmounts. */
export function useMotionValue(initial = 0): MotionValue {
  const value = motionValue(initial)
  onUnmounted(() => stop(value))
  return value
}

/**
 * Call in setup(): a template ref that binds motion values to the element on mount
 * and releases them on unmount. A recreated element picks the values up again.
 */
export function useBinding(bindings: Bindings): (element: Target | null) => void {
  let element: Target | null = null
  let release: (() => void) | undefined
  onUnmounted(() => {
    release?.()
    release = undefined
  })
  return (next) => {
    if (next === element) return
    release?.()
    release = undefined
    element = next
    if (next) release = bind(next, bindings)
  }
}

/**
 * Call in setup(): a scroll offset as a value. Pass its `ref` to the ScrollView's
 * template ref; it stops following when the component unmounts.
 */
export function useScrollValue(options?: { axis?: 'x' | 'y' }): ScrollValue {
  const value = scrollValue(null, options)
  onUnmounted(() => value.dispose())
  return value
}
