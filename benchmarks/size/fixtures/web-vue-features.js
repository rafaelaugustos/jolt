import { ref } from 'vue'
import { useWebMotion } from '@rafaelaugusto/jolt/web/vue'
import { press } from '@rafaelaugusto/jolt/web/press'
import { bind, motionValue, springValue } from '@rafaelaugusto/jolt/web/values'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

export function setup() {
  const card = ref(null)
  useWebMotion(card).use((scope, node) => {
    press(scope, node, { scale: 0.96 })
    const x = motionValue(scope, 0)
    bind(scope, node, { x: springValue(scope, x) })
    scrollLinked(scope, document, node, { opacity: [0.6, 1] }, { range: [0, 400] })
    const move = (event) => x.set(event.clientX)
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  })
  return card
}
