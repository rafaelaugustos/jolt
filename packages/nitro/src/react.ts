import { useCallback, useRef } from 'react'
import type { View } from 'nitro-ui-renderer/hybrids'
import {
  nitroMotion,
  type NitroMotion,
  type NitroMotionOptions,
} from '@rafaelaugusto/jolt-nitro'

export function useNitroMotion(options?: NitroMotionOptions) {
  const motion = useRef<NitroMotion | null>(null)
  const reducedMotion = options?.reducedMotion
  const ref = useCallback(
    (view: View | null) => {
      motion.current?.dispose()
      motion.current = view ? nitroMotion(view, { reducedMotion }) : null
    },
    [reducedMotion],
  )
  return { ref, motion }
}
