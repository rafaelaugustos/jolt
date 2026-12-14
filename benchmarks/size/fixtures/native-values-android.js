import { bind, motionValue, springValue } from '@rafaelaugusto/jolt'

export function follow(card, surface) {
  const x = motionValue(0)
  bind(card, { x: springValue(x) })
  surface.on('pan', (event) => x.set(event.deltaX))
}
