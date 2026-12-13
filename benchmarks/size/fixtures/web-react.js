import { useRef } from 'react'
import { useAnimate } from '@rafaelaugusto/jolt/web/react'

export function useEntrance() {
  const ref = useRef(null)
  useAnimate(ref, [{ opacity: [0, 1], y: [12, 0] }, 'smooth'])
  return ref
}
