import { useBinding, useScrollValue } from '@rafaelaugusto/jolt/vue'

export function setup() {
  const offset = useScrollValue()
  const bar = useBinding({ scaleX: offset.to([0, 400], [0, 1]) })
  return { scroller: offset, bar }
}
