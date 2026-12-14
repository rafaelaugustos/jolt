import { motion, press } from '@rafaelaugusto/jolt/web/svelte'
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

export function card(node) {
  const actions = [press(node, { scale: 0.96 }), motion(node, follow)]
  return { destroy: () => actions.forEach((action) => action.destroy()) }
}
