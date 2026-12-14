import { createPreset, createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
motion.definePreset('rise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
motion.definePreset('glow', {
  keyframes: { opacity: [0.4, 1], scale: [0.96, 1] },
  transition: { type: 'spring', stiffness: 260, damping: 20 },
})
motion.animate([...document.querySelectorAll('li')], 'rise', { stagger: 30 })
motion.animate(document.querySelector('.card'), 'glow')
