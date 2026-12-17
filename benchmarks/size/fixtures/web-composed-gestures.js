import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { gestures } from '@rafaelaugusto/jolt/web/gestures'
import { bind } from '@rafaelaugusto/jolt/web/values'

const motion = createWebRuntime(document)
const { x, y, scale } = gestures(motion, document.querySelector('.viewport'), {
  pan: { resistance: 0.4 },
  pinch: { min: 1, max: 4 },
  wheel: 'ctrl',
})
bind(motion, document.querySelector('.image'), { x, y, scale })
