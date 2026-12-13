import { createWebRuntime } from '@rafaelaugusto/jolt/web'

const entrance = createWebRuntime(document)
entrance.animate([...document.querySelectorAll('li')], 'fadeInUp', { stagger: 30 })

const motion = createWebRuntime(document)
const card = document.querySelector('.card')
card.addEventListener('pointermove', (event) =>
  motion.animate(card, { x: event.offsetX / 10 }, 'snappy'),
)
