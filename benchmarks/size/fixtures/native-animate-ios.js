import { animate } from '@rafaelaugusto/jolt'

export function show(view) {
  return animate(view, { opacity: [0, 1], y: [12, 0] }, 'gentle')
}
