export const features = [
  {
    title: 'Entrances',
    text: 'Presets and keyframes become @keyframes with spring easings.',
  },
  { title: 'Stagger', text: 'Each row reads its index from a custom property.' },
  { title: 'Hover and press', text: 'Selectors and transitions, no event listeners.' },
  { title: 'In view', text: 'A view timeline follows the element into the viewport.' },
]
export const plans = ['Hobby', 'Team', 'Studio']

/** Marks the page hydrated, as the badge and the browser tests read it. */
export function hydrated(name) {
  window.hydrated = performance.now()
  const state = document.querySelector('#state')
  state.textContent = `${name} hydrated after ${Math.round(window.hydrated)} ms`
  state.classList.add('hydrated')
}
