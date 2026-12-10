import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime()
motion.animate(document.querySelector('.card'), { opacity: [0, 1], y: [12, 0] }, 'gentle')
