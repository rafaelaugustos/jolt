import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  confetti as confettiInParticles,
  particles as particlesInParticles,
} from '../features/particles.js'
import type {
  WebParticleOptions,
  WebParticles,
  WebConfettiOptions,
} from '../particles.js'

export function particles(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebParticleOptions,
): WebParticles
export function particles(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(particlesInParticles, runtime, args))
}

export function confetti(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebConfettiOptions,
): WebParticles
export function confetti(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(confettiInParticles, runtime, args))
}
