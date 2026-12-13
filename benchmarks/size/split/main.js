import { motion } from './motion.js'

motion.animate(document.querySelector('.card'), { opacity: [0, 1] }, 'gentle')

export const pages = {
  scroll: () => import('./scroll-linked.js'),
  drag: () => import('./drag.js'),
}
