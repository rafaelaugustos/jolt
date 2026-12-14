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

/** Values as the React, Svelte, Solid and Angular bindings take them. */
export const declarations = [
  { name: 'entrance preset', kind: 'enter', value: 'fadeInUp' },
  { name: 'entrance with delay', kind: 'enter', value: ['zoomIn', { delay: 180 }] },
  {
    name: 'entrance keyframes and spring',
    kind: 'enter',
    value: [{ opacity: [0, 1], x: [-40, 0] }, 'bouncy'],
  },
  { name: 'hover', kind: 'hover', value: { scale: 1.05, y: -2 } },
  { name: 'hover with a spring', kind: 'hover', value: [{ y: -6 }, 'snappy'] },
  { name: 'hover with a tween', kind: 'hover', value: [{ x: 12 }, { duration: 300 }] },
  { name: 'press default', kind: 'press', value: undefined },
  { name: 'press', kind: 'press', value: { scale: 0.94 } },
  {
    name: 'press with a transition',
    kind: 'press',
    value: [{ scale: 0.9, rotate: 4 }, { transition: 'bouncy' }],
  },
  { name: 'in view', kind: 'inview', value: 'zoomIn' },
  {
    name: 'in view with keyframes',
    kind: 'inview',
    value: [{ opacity: [0, 1], y: [40, 0] }],
  },
]

/**
 * `sequence()` calls, each step a target index, an animation and options with `at`. A
 * target with a count of more than one is an array of elements.
 */
export const sequences = [
  {
    name: 'steps in order',
    targets: [1, 1, 1],
    steps: [
      [0, 'popIn'],
      [1, 'fadeInUp'],
      [2, { opacity: [0, 1], x: [-24, 0] }, { duration: 300 }],
    ],
  },
  {
    name: 'overlap, together and stagger',
    targets: [1, 3, 1],
    steps: [
      [0, 'zoomIn'],
      [1, 'fadeInUp', { stagger: 40, at: '-150' }],
      [2, { opacity: [0, 1] }, { duration: 200, at: '<' }],
    ],
  },
  {
    name: 'gaps and absolute times',
    targets: [1, 1, 1],
    steps: [
      [0, { x: [0, 60] }, { duration: 250, ease: 'easeOut' }],
      [1, 'fadeIn', { at: '+120' }],
      [2, 'popIn', { at: 600 }],
      [0, { x: [60, 0] }, { duration: 200, at: 1100 }],
    ],
  },
  {
    name: 'springs arrive before they settle',
    targets: [1, 1, 2],
    steps: [
      [0, { y: [30, 0], opacity: [0, 1] }, 'bouncy'],
      [1, { scale: [0.6, 1] }, { stiffness: 200, damping: 12, at: '+0' }],
      [2, 'fadeInLeft', { stagger: { each: 60, from: 'last' }, at: '-80' }],
    ],
  },
  {
    name: 'defined presets',
    presets: {
      rise: ['createPreset', 'fadeInUp', { distance: 48, duration: 350 }],
      glow: {
        keyframes: { opacity: [0.4, 1], scale: [0.9, 1] },
        transition: { type: 'spring', stiffness: 260, damping: 20 },
      },
    },
    targets: [1, 1],
    steps: [
      [0, 'rise'],
      [1, 'glow', { at: '-200' }],
    ],
  },
]

/**
 * Static `scrollLinked()` calls. `range: 'anchor'` links to the cell's anchor with the
 * given alignments; `source: 'scroller'` scrolls the cell's own container.
 */
export const scrolls = [
  {
    name: 'pixel range on the page',
    frames: { y: [0, -60], scale: [1, 0.9], opacity: [1, 0.4] },
    options: { range: [100, 500] },
  },
  {
    name: 'times and three keyframes',
    frames: { x: [0, 80, 40], rotate: [0, 10, 0], opacity: [0.2, 1, 0.6] },
    options: { range: [0, 800], times: [0, 0.25, 1] },
  },
  {
    name: 'anchor entering and leaving',
    frames: { x: [0, -120], opacity: [0, 1] },
    options: { range: 'anchor' },
  },
  {
    name: 'anchor alignments',
    frames: { scaleX: [0.6, 1], y: [40, 0] },
    options: { range: 'anchor', start: 'center end', end: 'start start' },
  },
  {
    name: 'scrolling container',
    frames: { x: [0, 100], opacity: [1, 0.3] },
    options: { range: [0, 300] },
    source: 'scroller',
  },
]
