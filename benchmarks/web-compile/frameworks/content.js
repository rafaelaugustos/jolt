/* global __VARIANT__ */
// The same components build with the Jolt plugin (`compiled`) and without it (`runtime`).
export const features =
  __VARIANT__ === 'compiled'
    ? [
        {
          title: 'Entrances',
          text: 'Presets and keyframes become @keyframes with spring easings.',
        },
        { title: 'Stagger', text: 'Each row reads its index from a custom property.' },
        {
          title: 'Hover and press',
          text: 'Selectors and transitions, no event listeners.',
        },
        {
          title: 'In view',
          text: 'A view timeline follows the element into the viewport.',
        },
      ]
    : [
        { title: 'Entrances', text: 'The bindings play presets and keyframes.' },
        { title: 'Stagger', text: 'Each row delays by its index.' },
        { title: 'Hover and press', text: 'Pointer listeners animate their own layers.' },
        { title: 'In view', text: 'The element drives its motion while it scrolls in.' },
      ]
export const plans = ['Hobby', 'Team', 'Studio']
export const copy =
  __VARIANT__ === 'compiled'
    ? {
        eyebrow: 'Compiled motion',
        lead: 'Static motion is resolved during the build. The page ships CSS, not animation code.',
      }
    : {
        eyebrow: 'Runtime motion',
        lead: 'The same components without the build plugin: the Jolt bindings play the motion.',
      }

/** Marks the page hydrated, as the badge and the browser tests read it. */
export function hydrated(name) {
  window.hydrated = performance.now()
  const state = document.querySelector('#state')
  state.textContent = `${name} (${__VARIANT__}) hydrated after ${Math.round(window.hydrated)} ms`
  state.classList.add('hydrated')
}
