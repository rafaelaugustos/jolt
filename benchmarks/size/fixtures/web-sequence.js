import { createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
sequence(motion, [
  [document.querySelector('.card'), 'fadeInUp'],
  [document.querySelector('.badge'), 'fadeIn', { at: '-100' }],
])
