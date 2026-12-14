import {
  getCurrentScope,
  onScopeDispose,
  shallowRef,
  watch,
  type Ref,
} from '@vue/runtime-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import {
  nitroInteraction,
  nitroInteractionSlots,
  nitroMotion,
  type NitroInteraction,
  type NitroInteractionOptions,
  type NitroMotion,
  type NitroMotionDocument,
  type NitroMotionOptions,
} from '@rafaelaugusto/jolt-nitro'

export function useNitroMotion(
  target: Readonly<Ref<{ readonly native: View | null } | null>>,
  options?: NitroMotionOptions,
) {
  if (!getCurrentScope()) throw new Error('useNitroMotion requires an active Vue scope.')
  const motion = shallowRef<NitroMotion | null>(null)
  const unwatch = watch(
    () => target.value?.native,
    (view, _, cleanup) => {
      if (!view) return
      const owner = nitroMotion(view, options)
      motion.value = owner
      cleanup(() => {
        owner.dispose()
        motion.value = null
      })
    },
    { immediate: true, flush: 'sync' },
  )
  onScopeDispose(unwatch)
  return motion
}

type NitroTarget = Readonly<Ref<{ readonly native: View | null } | null>>

/**
 * Runs interaction `name` while every slot's component is mounted. Pass `parameters` as a
 * getter to update the running interaction when they change.
 */
export function useNitroInteraction(
  document: NitroMotionDocument,
  name: string,
  targets: Readonly<Record<string, NitroTarget>>,
  options: Omit<NitroInteractionOptions, 'parameters'> & {
    parameters?:
      Readonly<Record<string, number>> | (() => Readonly<Record<string, number>>)
  } = {},
) {
  if (!getCurrentScope())
    throw new Error('useNitroInteraction requires an active Vue scope.')
  const read = () =>
    typeof options.parameters === 'function' ? options.parameters() : options.parameters
  const slots = nitroInteractionSlots(document, name, read())
  const interaction = shallowRef<NitroInteraction | null>(null)
  const stopViews = watch(
    () => slots.map((slot) => targets[slot]?.value?.native ?? null),
    (views, _, cleanup) => {
      if (views.some((view) => !view)) return
      const owner = nitroInteraction(
        document,
        name,
        Object.fromEntries(slots.map((slot, i) => [slot, views[i]!])),
        { ...options, parameters: read() },
      )
      interaction.value = owner
      cleanup(() => {
        owner.dispose()
        interaction.value = null
      })
    },
    { immediate: true, flush: 'sync' },
  )
  const stopParameters = watch(
    () => JSON.stringify(read() ?? {}),
    (parameters) => interaction.value?.update(JSON.parse(parameters)),
  )
  onScopeDispose(() => {
    stopViews()
    stopParameters()
  })
  return interaction
}
