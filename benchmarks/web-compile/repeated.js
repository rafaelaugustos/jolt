import { createPreset, createWebRuntime, sequence } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
motion.definePreset('rise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
const cards = document.querySelectorAll('article')
sequence(motion, [
  [cards[0], 'rise'],
  [cards[1], 'rise', { at: '-120' }],
  [cards[2], 'rise', { at: '-120' }],
  [cards[3], 'rise', { at: '-120' }],
  [cards[4], 'rise', { at: '-120' }],
  [cards[5], 'rise', { at: '-120' }],
])
