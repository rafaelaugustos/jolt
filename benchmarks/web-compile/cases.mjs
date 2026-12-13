/** Static `animate()` arguments compiled to CSS and played by the core side by side. */
export const cases = [
  { name: 'fadeInUp preset', count: 1, animation: 'fadeInUp' },
  { name: 'popIn preset', count: 1, animation: 'popIn' },
  { name: 'zoomIn preset', count: 1, animation: 'zoomIn' },
  { name: 'flipInX preset', count: 1, animation: 'flipInX' },
  {
    name: 'spring and stagger',
    count: 3,
    animation: { opacity: [0, 1], y: [12, 0] },
    options: { type: 'spring', duration: 400, bounce: 0.15, stagger: 40 },
  },
  {
    name: 'named spring',
    count: 1,
    animation: { x: [0, 120], scale: [0.5, 1] },
    options: 'bouncy',
  },
  {
    name: 'physics spring',
    count: 1,
    animation: { rotate: [0, 90] },
    options: { stiffness: 180, damping: 9 },
  },
  {
    name: 'keyframes, times and eases',
    count: 1,
    animation: { x: [0, 80, 20, 60] },
    options: {
      duration: 600,
      times: [0, 0.2, 0.7, 1],
      ease: ['easeIn', 'linear', 'easeOut'],
    },
  },
  {
    name: 'per-property transition',
    count: 1,
    animation: { x: [0, 100], opacity: [0.2, 1] },
    options: { duration: 500, ease: 'linear', opacity: { duration: 200 } },
  },
  {
    name: 'different curves on one transform',
    count: 1,
    animation: { x: [0, 100], scale: [0.6, 1] },
    options: { x: 'bouncy', scale: { duration: 300, ease: 'easeOut' } },
  },
  {
    name: 'repeat and reverse',
    count: 1,
    animation: { x: [0, 50] },
    options: {
      duration: 200,
      repeat: 3,
      repeatType: 'reverse',
      ease: [0.3, 0.1, 0.2, 1],
    },
  },
  {
    name: 'delay and stagger from center',
    count: 5,
    animation: { x: [0, 90] },
    options: { delay: 120, duration: 300, stagger: { each: 30, from: 'center' } },
  },
  {
    name: 'stagger from the last',
    count: 4,
    animation: 'fadeInLeft',
    options: { stagger: { each: 50, from: 'last' } },
  },
  {
    name: 'color and radius',
    count: 1,
    animation: {
      backgroundColor: ['rgb(0, 136, 255)', 'rgb(255, 0, 0)'],
      borderRadius: [0, 20],
    },
  },
]
