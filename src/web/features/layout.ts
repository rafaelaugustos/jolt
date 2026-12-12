import { sampled } from '../curve.js'
import { renderedAncestors } from '../geometry.js'
import { type WebLayoutOptions, validateLayout, LayoutOperation } from '../layout.js'
import { type WebRuntime, clone, Owner, type Surface } from '../runtime.js'
import {
  type WebSharedLayoutOptions,
  type WebSharedLayout,
  createSharedLayout,
} from '../shared-layout.js'
import {
  type WebSizeValues,
  type WebSizeOptions,
  validateSize,
  SizeOperation,
} from '../size.js'
import { keyOf, type SpringName, properties } from '../types.js'

export function sharedLayout(
  runtime: WebRuntime,
  container: HTMLElement,
  options: WebSharedLayoutOptions = {},
): WebSharedLayout {
  runtime.assert()
  runtime.targets(container)
  if (runtime.sharedLayouts.has(container))
    throw new Error('The container already has a shared layout owner.')
  const layer = `jolt:shared:${++runtime.nextShared}`
  const control = createSharedLayout(container, options, {
    scheduler: runtime.scheduler,
    reduced: () => runtime.reduced(),
    preference: runtime.watchPreference,
    animate: (target, frames, transition) => runtime.animate(target, frames, transition),
    hide: (target) => {
      runtime.play(target, { opacity: 0 }, { duration: 0 }, layer)
    },
    reveal: (target) => {
      const surface = runtime.surfaces.get(target)
      if (!surface || surface.disposed || !target.isConnected) return
      const state = clone(surface.state)
      state.rest.delete(keyOf('opacity', layer))
      state.entries.delete(keyOf('opacity', layer))
      try {
        runtime.transaction(new Map([[surface, state]]), runtime.now())
      } catch {
        runtime.release(target)
      }
    },
    release: (target) => runtime.release(target),
    forget: () => {
      runtime.sharedLayouts.delete(container)
      runtime.observe()
    },
  })
  runtime.sharedLayouts.set(container, control)
  runtime.observe()
  return control
}

export function animateSize(
  runtime: WebRuntime,
  target: HTMLElement,
  values: WebSizeValues,
  changeOrOptions?: (() => void) | WebSizeOptions | SpringName,
  options?: WebSizeOptions | SpringName,
) {
  runtime.assert()
  runtime.targets(target)
  const change = typeof changeOrOptions === 'function' ? changeOrOptions : undefined
  const config = change
    ? options
    : (changeOrOptions as WebSizeOptions | SpringName | undefined)
  validateSize(values, change, config)
  let operation: SizeOperation | undefined
  operation = new SizeOperation(
    target,
    { ...values },
    change,
    config,
    {
      scheduler: runtime.scheduler,
      settings: () => ({
        timeScale: runtime.settings.timeScale,
        reducedMotion: runtime.reduced(),
      }),
      geometry: (target) => runtime.geometryLease(target),
      forget: () => {
        if (runtime.sizes.get(target) === operation) runtime.sizes.delete(target)
      },
    },
    runtime.sizes.get(target),
  )
  runtime.sizes.set(target, operation)
  return operation
}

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

// Keep the grabbed translation at its presented pose while siblings finish their FLIP.
// Pending or replacement passes reanchor the same branch around framework writes.
export function holdDragLayout(
  runtime: WebRuntime,
  target: HTMLElement,
  contactTime: number,
  contact?: PointerEvent,
) {
  const transforms = contact && runtime.contactTransforms.get(contact)
  const nodes = new Map<HTMLElement, HTMLElement | null>()
  const release = () => {
    for (const [node, parent] of nodes) {
      const count = runtime.heldLayoutNodes.get(node)!
      if (count > 1) runtime.heldLayoutNodes.set(node, count - 1)
      else {
        runtime.heldLayoutNodes.delete(node)
        const current = runtime.layoutFor(node)
        current?.releaseDrag(node)
        // An accepted drop can reparent the source synchronously in onDrop.
        if (parent && parent !== node.parentElement)
          runtime.layouts.get(parent)?.releaseDrag(node)
      }
    }
  }
  try {
    for (const node of renderedAncestors(target)) {
      if (!(node instanceof runtime.view.HTMLElement)) continue
      const count = runtime.heldLayoutNodes.get(node) ?? 0
      runtime.heldLayoutNodes.set(node, count + 1)
      nodes.set(node, node.parentElement)
      const operation = runtime.layoutFor(node)
      if (!count) operation?.claimPending(node, contactTime)
      const animation = operation?.translation(node)
      if (!count && animation instanceof Owner && !animation.settled) {
        const presented = runtime.document.timeline.currentTime
        const estimate = animation.time(
          typeof presented === 'number' ? presented : undefined,
        )
        runtime.control(animation, {
          time: runtime.surfaces
            .get(node)!
            .paintedLayoutTime(
              animation,
              operation!.layer,
              estimate,
              transforms?.get(animation),
            ),
          paused: true,
          pending: animation.pending,
        })
      }
    }
    return release
  } catch (error) {
    release()
    throw error
  }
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
