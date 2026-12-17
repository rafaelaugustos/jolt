import { bindValues } from '../bindings.js'
import { createGestureSheet, type WebBottomSheetOptions } from '../bottom-sheet.js'
import type { Host } from '../context.js'
import { interactionHost } from './hosts.js'
import { surfaceGestures } from '../functions/gestures.js'
import type { ScrollSheetHost } from '../platform-host.js'
import type { sheetSetup } from '../sheet-setup.js'
import { valueHostOf } from '../value-host.js'

let nextLayer = 0

/** Only a gesture execution needs values, input and a private translation layer. */
export function gestureSheet(
  target: HTMLElement,
  options: WebBottomSheetOptions,
  lifecycle: ScrollSheetHost,
  owner: Host,
  setup: ReturnType<typeof sheetSetup>,
) {
  const values = valueHostOf(owner)
  return createGestureSheet(
    target,
    options,
    {
      ...lifecycle,
      register(element, resource, refresh) {
        if (owner.engine || element !== target)
          return lifecycle.register(element, resource, refresh)
        const core = owner.core!
        // A closed dialog keeps the sheet, but not hidden controls inside it.
        // Match engine.unavailable without measuring other mounted surfaces.
        let unregister = lifecycle.register(element, resource, () => {
          if (!element.getClientRects().length) {
            if (/^(none|contents)$/.test(setup.view.getComputedStyle(element).display))
              return resource.dispose()
            for (const child of core.player.surfaces.keys())
              if (
                child !== element &&
                element.contains(child) &&
                !child.getClientRects().length
              )
                core.runtime.release(child)
          }
          refresh()
        })
        const move = (engine: NonNullable<Host['engine']>) => {
          unregister()
          unregister = interactionHost(engine).register(element, resource, refresh)
        }
        ;(core.moves ??= new Set()).add(move)
        return () => {
          core.moves?.delete(move)
          unregister()
        }
      },
      scheduler: values.share.scheduler,
      layer: () => `jolt:sheet:${++nextLayer}`,
      gestures: (element, settings) => surfaceGestures(values, owner, element, settings),
      bindLayer: (element, channels, layer) =>
        bindValues(owner, element, channels, layer),
    },
    setup,
  )
}
