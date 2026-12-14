import { useRef } from 'react'
import { useMotion, usePress } from '@rafaelaugusto/jolt/web/react'
import { bind, motionValue, springValue } from '@rafaelaugusto/jolt/web/values'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

function follow(scope, node) {
  const x = motionValue(scope, 0)
  bind(scope, node, { x: springValue(scope, x) })
  scrollLinked(scope, document, node, { opacity: [0.6, 1] }, { range: [0, 400] })
  const move = (event) => x.set(event.clientX)
  addEventListener('pointermove', move)
  return () => removeEventListener('pointermove', move)
}

export function useCard() {
  const ref = useRef(null)
  usePress(ref, { scale: 0.96 })
  useMotion(ref, follow)
  return ref
}
