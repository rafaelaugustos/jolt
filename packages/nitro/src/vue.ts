import {
  getCurrentScope,
  onScopeDispose,
  shallowRef,
  watch,
  type Ref,
} from '@vue/runtime-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import {
  nitroMotion,
  type NitroMotion,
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
