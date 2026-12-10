import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime()
motion.animate([...document.querySelectorAll('li')], 'fadeInUp', { stagger: 30 })
