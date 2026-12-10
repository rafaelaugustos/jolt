import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime()
motion.press(document.querySelector('button'), { scale: 0.96 })
