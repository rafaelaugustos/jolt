import { press } from '@rafaelaugusto/jolt/svelte'

export function attach(node) {
  return press(node, { scale: 0.96 })
}
