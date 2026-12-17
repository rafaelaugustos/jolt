import { createWebRuntime, gestureRelations } from '@rafaelaugusto/jolt/web'
import { bottomSheet } from '@rafaelaugusto/jolt/web/bottom-sheet'
import { gestures } from '@rafaelaugusto/jolt/web/gestures'
import { bind } from '@rafaelaugusto/jolt/web/values'
import { haptic } from '@rafaelaugusto/jolt/web/haptics'

// A photo editor shares its input and value implementation with its container.
const runtime = createWebRuntime(document)
const sheet = bottomSheet(runtime, document.querySelector('.sheet'), {
  execution: 'gestures',
  host: document.body,
  handle: document.querySelector('.handle'),
  snap: ['40%', '100%'],
  onChange: () => haptic(runtime, 'light'),
})
const crop = gestures(runtime, document.querySelector('.viewport'), {
  pan: true,
  pinch: { min: 1, max: 4 },
  wheel: 'ctrl',
})
gestureRelations([{ gesture: crop, kind: 'pinch', other: sheet, relation: 'block' }])
bind(runtime, document.querySelector('.image'), {
  x: crop.x,
  y: crop.y,
  scale: crop.scale,
})
sheet.open()
