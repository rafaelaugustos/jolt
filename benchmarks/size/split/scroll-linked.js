import { scrollLinked } from '@rafaelaugusto/jolt/web/scroll'
import { motion } from './motion.js'

export const progress = scrollLinked(
  motion,
  document,
  document.querySelector('.bar'),
  { scaleX: [0, 1] },
  { range: [0, 400] },
)
