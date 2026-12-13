import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
motion.animate([...document.querySelectorAll('li')], 'fadeInUp', { stagger: 30 })
motion.animate(document.querySelector('.card'), { opacity: [0, 1], y: [12, 0] }, 'smooth')
