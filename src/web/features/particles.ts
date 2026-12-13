import {
  type WebParticleOptions,
  createParticles,
  type WebConfettiOptions,
  createConfetti,
} from '../particles.js'
import type { WebRuntime } from '../runtime.js'
import { effectHost } from './hosts.js'

export function particles(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebParticleOptions = {},
) {
  runtime.assert()
  return createParticles(target, options, effectHost(runtime))
}

export function confetti(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebConfettiOptions = {},
) {
  runtime.assert()
  return createConfetti(target, options, effectHost(runtime))
}
