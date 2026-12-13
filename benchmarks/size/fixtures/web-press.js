import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { press } from '@rafaelaugusto/jolt/web/press'

const motion = createWebRuntime(document)
press(motion, document.querySelector('button'), { scale: 0.96 })
