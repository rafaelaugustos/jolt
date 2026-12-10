import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime()
motion.bottomSheet(document.querySelector('.sheet'), {
  host: document.body,
  handle: document.querySelector('.handle'),
  snap: ['40%', '100%'],
})
