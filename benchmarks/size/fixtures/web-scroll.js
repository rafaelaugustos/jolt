import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

const motion = createWebRuntime(document)
scrollLinked(
  motion,
  document,
  document.querySelector('.bar'),
  { scaleX: [0, 1] },
  { range: [0, 400] },
)
