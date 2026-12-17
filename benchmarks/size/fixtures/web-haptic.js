import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { haptic } from '@rafaelaugusto/jolt/web/haptics'

const motion = createWebRuntime(document)
const field = document.querySelector('.field')
field.addEventListener('click', () => {
  motion.animate(field, { x: [0, -4, 4, 0] }, { duration: 180 })
  haptic(motion, 'light')
})
