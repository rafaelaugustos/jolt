import { press } from '@rafaelaugusto/jolt/solid'

export function attach(node) {
  press(node, () => ({ scale: 0.96 }))
}
