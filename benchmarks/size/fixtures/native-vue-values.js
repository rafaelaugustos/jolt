import { springValue } from '@rafaelaugusto/jolt'
import { useBinding, useMotionValue } from '@rafaelaugusto/jolt/vue'

export function setup() {
  const x = useMotionValue(0)
  const card = useBinding({ x: springValue(x) })
  return { card, pan: (event) => x.set(event.deltaX) }
}
