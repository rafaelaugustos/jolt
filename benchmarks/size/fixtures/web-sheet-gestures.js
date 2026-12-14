import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/gesture-sheet'

const motion = createWebRuntime(document)
bottomSheet(motion, document.querySelector('.sheet'), {
  host: document.body,
  handle: document.querySelector('.handle'),
  snap: ['40%', '100%'],
})
