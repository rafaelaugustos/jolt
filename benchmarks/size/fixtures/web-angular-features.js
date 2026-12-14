import { JoltMotionDirective, JoltPressDirective } from '@rafaelaugusto/jolt/web/angular'
import { bind, motionValue, springValue } from '@rafaelaugusto/jolt/web/values'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

export const imports = [JoltPressDirective, JoltMotionDirective]

export function follow(scope, node) {
  const x = motionValue(scope, 0)
  bind(scope, node, { x: springValue(scope, x) })
  scrollLinked(scope, document, node, { opacity: [0.6, 1] }, { range: [0, 400] })
  const move = (event) => x.set(event.clientX)
  addEventListener('pointermove', move)
  return () => removeEventListener('pointermove', move)
}
