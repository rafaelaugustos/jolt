import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const motion = createWebRuntime(document)
motion.animate([...document.querySelectorAll('li')], 'fadeInUp', { stagger: 30 })
