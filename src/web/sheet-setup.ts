import {
  validateSnaps,
  validateSheetDismissal,
  type SheetChangeCause,
  type SheetGeometry,
  type SheetSnap,
} from '../core/sheet-geometry.js'
import { effectOptions, effectTarget, type EffectHost } from './effect.js'
import { bounded } from './surface-effect.js'
import type { WebBottomSheetOptions } from './bottom-sheet.js'

const optionNames = [
  'host',
  'handle',
  'snap',
  'scrollView',
  'content',
  'backdrop',
  'backdropOpacity',
  'keyboard',
  'dismissible',
  'dragDismiss',
  'safeArea',
  'returnFocus',
  'spring',
  'label',
  'accessibility',
  'execution',
  'onChange',
  'onDismiss',
]

/** Validation and settings shared by the gesture and scroll executions. */
export function sheetSetup(
  panel: HTMLElement,
  options: WebBottomSheetOptions,
  host: Pick<EffectHost, 'document'>,
) {
  const view = effectTarget(panel, host)
  effectOptions(options, optionNames)
  effectTarget(options.host, host)
  effectTarget(options.handle, host)
  if (
    panel.parentElement !== options.host ||
    !panel.contains(options.handle) ||
    panel === options.handle
  )
    throw new TypeError(
      'A sheet needs a direct host parent and a separate handle inside its panel.',
    )
  if (view.getComputedStyle(options.host).position === 'static')
    throw new TypeError('Position the sheet host before creating a sheet.')
  for (const target of [options.content, options.scrollView])
    if (target) {
      effectTarget(target, host)
      if (!panel.contains(target) || panel === target)
        throw new TypeError('Sheet content and scrolling belong inside the panel.')
    }
  if (options.backdrop) {
    effectTarget(options.backdrop, host)
    if (options.backdrop.parentElement !== options.host || options.backdrop === panel)
      throw new TypeError('The backdrop must be a sibling of the sheet.')
  }
  if (options.keyboard !== undefined && !['follow', 'none'].includes(options.keyboard))
    throw new TypeError('Unknown keyboard policy.')
  if (
    options.execution !== undefined &&
    !['auto', 'scroll', 'gestures'].includes(options.execution)
  )
    throw new TypeError('Unknown sheet execution.')
  validateSheetDismissal(options)
  for (const callback of [options.onChange, options.onDismiss])
    if (callback !== undefined && typeof callback !== 'function')
      throw new TypeError('Sheet callbacks must be functions.')
  const labels = options.accessibility
  if (labels !== undefined) {
    effectOptions(labels, ['label', 'value'])
    if (labels.label !== undefined && typeof labels.label !== 'string')
      throw new TypeError('accessibility.label must be a string.')
    if (labels.value !== undefined && typeof labels.value !== 'function')
      throw new TypeError('accessibility.value must be a function.')
  }
  validateSnaps(options.snap)
  const opacity = bounded(options.backdropOpacity ?? 0.4, 'backdropOpacity', 0, 1)
  if (options.safeArea) effectOptions(options.safeArea, ['top', 'bottom'])
  const safeTop = bounded(options.safeArea?.top ?? 0, 'safeArea.top', 0, 10000),
    safeBottom = bounded(options.safeArea?.bottom ?? 0, 'safeArea.bottom', 0, 10000)
  return {
    view,
    snaps: [...options.snap] as SheetSnap[],
    opacity,
    safeTop,
    safeBottom,
    labels,
    label: labels?.label ?? options.label ?? 'Sheet height',
  }
}

/** Spoken handle value for the selected stop, cached until the stop changes. */
export function sheetValueText(
  labels: WebBottomSheetOptions['accessibility'],
  error: (error: unknown) => void,
) {
  let spoken: { point: SheetSnap | null; text: string | undefined } | undefined
  return {
    reset: () => (spoken = undefined),
    text(point: SheetSnap | null) {
      if (!spoken || spoken.point !== point) {
        let text: string | undefined = point === null ? 'Closed' : String(point)
        if (labels?.value)
          try {
            const custom = labels.value(point)
            text = typeof custom === 'string' ? custom : undefined
          } catch (failure) {
            error(failure)
          }
        spoken = { point, text }
      }
      return spoken.text
    },
  }
}

/* Use the latest measurements for commands and keys. Read the visible
 * height only once, even if many stops share the same clamped height. */
export function sheetCommands(
  geometry: () => SheetGeometry,
  visible: () => number,
  move: (point: SheetSnap | null, cause: SheetChangeCause) => void,
  dismissible: boolean,
) {
  const ordered = () => [...geometry().stops].sort((a, b) => a.height - b.height)
  const first = () => ordered()[0]!.point
  const step = (up: boolean, cause: SheetChangeCause) => {
    const height = visible()
    const stops = ordered()
    if (!up) stops.reverse()
    const next = stops.find((stop) =>
      up ? stop.height > height + 1 : stop.height < height - 1,
    )
    move((next ?? stops.at(-1)!).point, cause)
  }
  const dismiss = (cause: SheetChangeCause) => {
    if (dismissible) move(null, cause)
  }
  const key = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return
    if (event.key === 'ArrowUp') step(true, 'accessibility')
    else if (event.key === 'ArrowDown') step(false, 'accessibility')
    else if (event.key === 'Home') move(first(), 'accessibility')
    else if (event.key === 'End') move(ordered().at(-1)!.point, 'accessibility')
    else if (event.key === 'Escape') dismiss('back')
    else return
    event.preventDefault()
  }
  return { first, step, dismiss, key }
}
