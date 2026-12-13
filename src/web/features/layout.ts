import { sampled } from '../curve.js'
import { renderedAncestors } from '../geometry.js'
import { type WebLayoutOptions, validateLayout, LayoutOperation } from '../layout.js'
import { type WebRuntime, clone, type Surface } from '../runtime.js'
import { keyOf, type SpringName, properties } from '../types.js'

export function animateLayout(
  runtime: WebRuntime,
  container: HTMLElement,
  changeOrOptions?: (() => void) | WebLayoutOptions | SpringName,
  options?: WebLayoutOptions | SpringName,
) {
  runtime.assert()
  runtime.targets(container)
  const change = typeof changeOrOptions === 'function' ? changeOrOptions : undefined
  const config = change
    ? options
    : (changeOrOptions as WebLayoutOptions | SpringName | undefined)
  validateLayout(change, config)
  const layer = `jolt:layout:${++runtime.nextLayout}`
  let operation: LayoutOperation | undefined
  operation = new LayoutOperation(
    layer,
    container,
    change,
    config,
    {
      scheduler: runtime.scheduler,
      reduced: () => runtime.reduced(),
      preference: runtime.watchPreference,
      release: (target) => runtime.release(target),
      geometry: (target) => runtime.geometryLease(target),
      basis: (target) => layoutBasis(runtime.surfaces.get(target)!),
      heldForDrag: (target) => runtime.heldLayoutNodes.has(target),
      dragPosition: (target) => runtime.drags.get(target)?.handle.position,
      scale: (target) => {
        const surface = runtime.surfaces.get(target)
        const at = runtime.document.timeline.currentTime
        const value = (property: 'scaleX' | 'scaleY') => {
          const key = keyOf(property, layer),
            entry = surface?.state.entries.get(key)
          // Match the presented document tick used by getBoundingClientRect.
          return entry
            ? sampled(
                entry.points,
                entry.owner.time(typeof at === 'number' ? at : undefined),
              )
            : (surface?.state.rest.get(key)?.value ?? 1)
        }
        return { x: value('scaleX'), y: value('scaleY') }
      },
      set: (target, values) => {
        runtime.play(target, values, { duration: 0 }, layer)
      },
      animate: (target, values, options) => runtime.play(target, values, options, layer),
      clear: (target) => {
        const surface = runtime.surfaces.get(target)
        if (!surface || surface.disposed || !target.isConnected) return
        const state = clone(surface.state)
        for (const property of properties) {
          state.entries.delete(keyOf(property, layer))
          state.rest.delete(keyOf(property, layer))
        }
        try {
          runtime.transaction(new Map([[surface, state]]), runtime.now())
        } catch {
          runtime.release(target)
        }
      },
      forget: () => {
        if (runtime.layouts.get(container) === operation) {
          runtime.layouts.delete(container)
          if (!runtime.layouts.size)
            runtime.view.removeEventListener(
              'pointerdown',
              runtime.captureLayoutContact,
              true,
            )
          runtime.observe()
        }
      },
    },
    runtime.layouts.get(container),
  )
  if (!runtime.layouts.size)
    runtime.view.addEventListener('pointerdown', runtime.captureLayoutContact, {
      capture: true,
      passive: true,
    })
  runtime.layouts.set(container, operation)
  runtime.observe()
  return operation
}

export function layoutBasis(surface: Surface) {
  const view = surface.runtime.view
  if (!new view.DOMMatrix(view.getComputedStyle(surface.target).transform).is2D)
    throw new Error('A surface with 3D rotation does not have a 2D FLIP inverse.')
  let matrix = new view.DOMMatrix()
  for (const parent of renderedAncestors(surface.target)) {
    if (parent === surface.target) continue
    const css = view.getComputedStyle(parent)
    const transform = new view.DOMMatrix(
      css.transform === 'none' ? undefined : css.transform,
    )
    if (!transform.is2D || css.perspective !== 'none')
      throw new Error('A projective ancestor does not have a 2D FLIP inverse.')
    const zoom = parseFloat(css.zoom) || 1
    const scale = css.scale === 'none' ? [1, 1] : css.scale.split(' ').map(Number)
    const rotation =
      css.rotate === 'none'
        ? 0
        : parseFloat(css.rotate.replace(/^z\s+/, '')) *
          (css.rotate.endsWith('rad')
            ? 180 / Math.PI
            : css.rotate.endsWith('turn')
              ? 360
              : 1)
    const individual = new view.DOMMatrix()
      .rotate(rotation)
      .scale(scale[0]!, scale[1] ?? scale[0]!)
    matrix = individual.multiply(transform).scale(zoom).multiply(matrix)
  }
  return matrix
    .scale(parseFloat(view.getComputedStyle(surface.target).zoom) || 1)
    .multiply(new view.DOMMatrix(surface.baseline))
}
