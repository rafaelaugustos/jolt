import { type WebBlurOptions, createBlur } from '../blur.js'
import { type WebDrawingOptions as DrawingOptions, createDrawing } from '../drawing.js'
import { type WebGlassOptions, createGlass } from '../glass.js'
import { type WebGradientTextOptions, createGradientText } from '../gradient-text.js'
import { type WebGradientOptions, createGradient } from '../gradient.js'
import {
  type WebImageEffectName,
  type WebImageEffectOptions,
  createImageEffect,
} from '../image-effect.js'
import { type WebLiquidOptions, createLiquid } from '../liquid.js'
import {
  type WebShimmerOptions,
  createShimmer,
  type WebLoaderOptions,
  createLoader,
} from '../loading.js'
import {
  type WebParticleOptions,
  createParticles,
  type WebConfettiOptions,
  createConfetti,
} from '../particles.js'
import { type WebRevealOptions, createReveal, type WebConcealOptions } from '../reveal.js'
import type { WebRuntime } from '../runtime.js'
import { type WebShapeOptions, createShape } from '../shape.js'
import {
  type WebSymbolEffectName,
  type WebSymbolEffectOptions,
  createSymbolEffect,
} from '../symbol-effect.js'
import { effectHost, platformHost } from './hosts.js'

export function glass(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGlassOptions = {},
) {
  runtime.assert()
  return createGlass(target, options, effectHost(runtime))
}

export function symbolEffect(
  runtime: WebRuntime,
  target: HTMLElement,
  effect: WebSymbolEffectName,
  options: WebSymbolEffectOptions = {},
) {
  runtime.assert()
  return createSymbolEffect(target, effect, options, platformHost(runtime))
}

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

export function blur(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebBlurOptions = {},
) {
  runtime.assert()
  return createBlur(target, options, effectHost(runtime))
}

export function shape(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebShapeOptions,
) {
  runtime.assert()
  return createShape(target, options, effectHost(runtime))
}

export function drawBatch(
  runtime: WebRuntime,
  target: HTMLElement,
  options: DrawingOptions,
) {
  runtime.assert()
  return createDrawing(target, options, effectHost(runtime))
}

export function liquid(
  runtime: WebRuntime,
  target: HTMLImageElement,
  options: WebLiquidOptions = {},
) {
  runtime.assert()
  return createLiquid(target, options, effectHost(runtime))
}

export function imageEffect(
  runtime: WebRuntime,
  target: HTMLImageElement,
  effect: WebImageEffectName,
  options: WebImageEffectOptions = {},
) {
  runtime.assert()
  return createImageEffect(target, effect, options, effectHost(runtime))
}

export function gradientText(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGradientTextOptions,
) {
  runtime.assert()
  return createGradientText(target, options, effectHost(runtime))
}

export function gradient(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebGradientOptions,
) {
  runtime.assert()
  return createGradient(target, options, effectHost(runtime))
}

export function reveal(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebRevealOptions = {},
) {
  runtime.assert()
  return createReveal(target, true, options, effectHost(runtime))
}

export function conceal(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebConcealOptions = {},
) {
  runtime.assert()
  return createReveal(target, false, options, effectHost(runtime))
}

export function shimmer(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebShimmerOptions = {},
) {
  runtime.assert()
  return createShimmer(target, options, effectHost(runtime))
}

export function loader(
  runtime: WebRuntime,
  target: HTMLElement,
  options: WebLoaderOptions = {},
) {
  runtime.assert()
  return createLoader(target, options, effectHost(runtime))
}
