import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bind, motionValue, springValue } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
const x = motionValue(motion, 0)
bind(motion, document.querySelector('.card'), { x: springValue(motion, x) })
addEventListener('pointermove', (event) => x.set(event.clientX))
