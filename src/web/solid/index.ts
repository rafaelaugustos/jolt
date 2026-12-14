import { createEffect, createSignal, getOwner, onCleanup, type Accessor } from 'solid-js'
import { requireSolid1Binding } from '../../frameworks/solid-version.js'
import {
  animateBinding,
  presenceBinding,
  type PresenceOptions,
  motionBinding,
  type MotionSetup,
  pressBinding,
  hoverBinding,
  inViewBinding,
  type AnimateValue,
  type PressValue,
  type HoverValue,
  type BindingOptions,
} from '../frameworks/binding.js'
export type {
  AnimateValue,
  PressValue,
  HoverValue,
  BindingOptions,
  MotionSetup,
} from '../frameworks/binding.js'

function motionDirective(options: BindingOptions) {
  requireSolid1Binding('@rafaelaugusto/jolt/web/solid')
  return (node: HTMLElement, setup: Accessor<MotionSetup>) => {
    if (!getOwner()) throw new Error('Motion directives require a Solid owner.')
    let binding: ReturnType<typeof motionBinding> | undefined
    onCleanup(() => binding?.destroy())
    createEffect(() => {
      if (binding) binding.update(setup())
      else binding = motionBinding(node, setup(), options)
    })
  }
}

function animateDirective(options: BindingOptions) {
  requireSolid1Binding('@rafaelaugusto/jolt/web/solid')
  return (node: HTMLElement, value: Accessor<AnimateValue | undefined>) => {
    if (!getOwner()) throw new Error('Motion directives require a Solid owner.')
    // First effect applies the declaration after render; server effects do not run.
    let live: ReturnType<typeof animateBinding> | undefined
    onCleanup(() => live?.destroy())
    createEffect(() => {
      live ??= animateBinding(node, undefined, options)
      live.update(value())
    })
  }
}

function pressDirective(options: BindingOptions) {
  requireSolid1Binding('@rafaelaugusto/jolt/web/solid')
  return (node: HTMLElement, value: Accessor<PressValue | undefined>) => {
    if (!getOwner()) throw new Error('Motion directives require a Solid owner.')
    let live: ReturnType<typeof pressBinding> | undefined
    onCleanup(() => live?.destroy())
    createEffect(() => {
      if (!live) live = pressBinding(node, value(), options)
      else live.update(value())
    })
  }
}

function valueDirective<V>(
  options: BindingOptions,
  create: (
    node: HTMLElement,
    value: V | undefined,
    options: BindingOptions,
  ) => { update(value?: V): void; destroy(): void },
) {
  requireSolid1Binding('@rafaelaugusto/jolt/web/solid')
  return (node: HTMLElement, value: Accessor<V | undefined>) => {
    if (!getOwner()) throw new Error('Motion directives require a Solid owner.')
    let live: ReturnType<typeof create> | undefined
    onCleanup(() => live?.destroy())
    createEffect(() => {
      if (!live) live = create(node, value(), options)
      else live.update(value())
    })
  }
}

export function createDirectives(options: BindingOptions = {}) {
  return {
    motion: motionDirective(options),
    animate: animateDirective(options),
    press: pressDirective(options),
    hover: valueDirective<HoverValue>(options, hoverBinding),
    inView: valueDirective<AnimateValue>(options, inViewBinding),
  }
}
export const motion = /* @__PURE__ */ motionDirective({})
export const animate = /* @__PURE__ */ animateDirective({})
export const press = /* @__PURE__ */ pressDirective({})
export const hover = /* @__PURE__ */ valueDirective<HoverValue>({}, hoverBinding)
export const inView = /* @__PURE__ */ valueDirective<AnimateValue>({}, inViewBinding)

export type { PresenceOptions } from '../frameworks/binding.js'
/** Use `show()` with Show and `use:presence` on one retained root. SSR reads only the boolean. */
export function createPresence(
  present: Accessor<boolean>,
  options: PresenceOptions = {},
) {
  requireSolid1Binding('@rafaelaugusto/jolt/web/solid')
  if (!getOwner()) throw new Error('Presence requires a Solid owner.')
  const [retained, retain] = createSignal(present())
  let binding: ReturnType<typeof presenceBinding> | undefined,
    disposed = false
  onCleanup(() => {
    disposed = true
    binding?.destroy()
    binding = undefined
  })
  createEffect(() => {
    const next = present()
    if (next) retain(true)
    binding?.update(next)
    if (!binding && !next) retain(false)
  })
  return {
    show: () => present() || retained(),
    presence(node: HTMLElement) {
      let current: ReturnType<typeof presenceBinding> | undefined
      onCleanup(() => {
        current?.destroy()
        if (binding === current) binding = undefined
      })
      // A newly cloned Solid template can still belong to an inert document.
      // Like the other directives, acquire its runtime only after insertion.
      createEffect(() => {
        if (!current) {
          if (binding && !binding.disposed)
            throw new Error('Presence requires exactly one root.')
          current = presenceBinding(
            node,
            present(),
            () => {
              if (!disposed && !present()) retain(false)
            },
            options,
          )
          binding = current
        } else current.update(present())
      })
    },
  }
}
