import { animate } from '@rafaelaugusto/jolt'

export function enter(rows) {
  return animate(rows, 'fadeInUp', { stagger: 30 })
}
