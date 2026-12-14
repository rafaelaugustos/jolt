import { createWebRuntime } from '@rafaelaugusto/jolt/web'
import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'

const motion = createWebRuntime(document)
scrollLinked(
  motion,
  document,
  document.querySelector('.header'),
  { y: [0, -60], opacity: [1, 0.4] },
  { range: [0, 400] },
)
scrollLinked(
  motion,
  document,
  document.querySelector('.ribbon'),
  { x: [0, -220] },
  { range: { element: document.querySelector('.section') } },
)
