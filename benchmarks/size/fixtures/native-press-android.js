import { press } from '@rafaelaugusto/jolt'

export function attach(button) {
  return press(button, { scale: 0.96 })
}
