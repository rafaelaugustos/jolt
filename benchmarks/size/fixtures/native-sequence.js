import { sequence } from '@rafaelaugusto/jolt'

export function show(card, badge) {
  return sequence([
    [card, 'fadeInUp'],
    [badge, 'fadeIn', { at: '-100' }],
  ])
}
