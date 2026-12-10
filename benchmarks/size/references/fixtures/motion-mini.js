import { animate } from 'motion/mini'

animate(document.querySelector('.card'), {
  opacity: [0, 1],
  transform: ['translateY(12px)', 'none'],
})
