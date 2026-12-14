import { useRef } from 'react'
import { usePress } from '@rafaelaugusto/jolt/react'

export function usePressable() {
  const ref = useRef(null)
  usePress(ref, { scale: 0.96 })
  return ref
}
