import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import {
  particles as particlesInEffects,
  confetti as confettiInEffects,
  liquid as liquidInEffects,
  imageEffect as imageEffectInEffects,
  gradient as gradientInEffects,
  gradientText as gradientTextInEffects,
  reveal as revealInEffects,
  conceal as concealInEffects,
  shimmer as shimmerInEffects,
  loader as loaderInEffects,
  symbolEffect as symbolEffectInEffects,
} from '../features/effects.js'
import type { WebGradientOptions, WebGradient } from '../gradient.js'
import type {
  WebImageEffectName,
  WebImageEffectOptions,
  WebImageEffect,
} from '../image-effect.js'
import type { WebLiquidOptions, WebLiquid } from '../liquid.js'
import type { WebShimmerOptions, WebLoadingEffect, WebLoaderOptions } from '../loading.js'
import type {
  WebParticleOptions,
  WebParticles,
  WebConfettiOptions,
} from '../particles.js'
import type { WebAnimation } from '../public.js'
import type { WebRevealOptions, WebConcealOptions } from '../reveal.js'

export function particles(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebParticleOptions,
): WebParticles
export function particles(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(particlesInEffects, runtime, args))
}

export function confetti(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebConfettiOptions,
): WebParticles
export function confetti(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(confettiInEffects, runtime, args))
}

export function liquid(
  motion: WebMotion,
  target: HTMLImageElement,
  options?: WebLiquidOptions,
): WebLiquid
export function liquid(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(liquidInEffects, runtime, args))
}

export function imageEffect(
  motion: WebMotion,
  target: HTMLImageElement,
  effect: WebImageEffectName,
  options?: WebImageEffectOptions,
): WebImageEffect
export function imageEffect(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(imageEffectInEffects, runtime, args))
}

export function gradient(
  motion: WebMotion,
  target: HTMLElement,
  options: WebGradientOptions,
): WebGradient
export function gradient(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(gradientInEffects, runtime, args))
}

export function gradientText(
  motion: WebMotion,
  target: HTMLElement,
  options: import('../gradient-text.js').WebGradientTextOptions,
): import('../gradient-text.js').WebGradientText
export function gradientText(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(gradientTextInEffects, runtime, args))
}

export function reveal(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebRevealOptions,
): WebAnimation
export function reveal(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(revealInEffects, runtime, args))
}

export function conceal(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebConcealOptions,
): WebAnimation
export function conceal(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(concealInEffects, runtime, args))
}

export function shimmer(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebShimmerOptions,
): WebLoadingEffect
export function shimmer(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(shimmerInEffects, runtime, args))
}

export function loader(
  motion: WebMotion,
  target: HTMLElement,
  options?: WebLoaderOptions,
): WebLoadingEffect
export function loader(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(loaderInEffects, runtime, args))
}

export function symbolEffect(
  motion: WebMotion,
  target: HTMLElement,
  effect: import('../symbol-effect.js').WebSymbolEffectName,
  options?: import('../symbol-effect.js').WebSymbolEffectOptions,
): import('../symbol-effect.js').WebSymbolEffect
export function symbolEffect(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(symbolEffectInEffects, runtime, args))
}
