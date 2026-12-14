import { numericMap, type NumericMapOptions } from '../core/numeric-map.js'
import { scalarOperations } from '../core/scalar.js'
import { contextOf, type Host, type WebMotion } from './context.js'
import type { CoreState } from './core.js'
import type { WebRuntime as Engine } from './runtime.js'
import { FrameScheduler } from './scheduler.js'
import type { ValuePlayer } from './value-player.js'
import { parseColor } from './style.js'
import {
  ArithmeticValueNode,
  ColorMappedNode,
  DerivedValueNode,
  NumericValue,
  type WebReadableValue,
  type WebValueHandle,
} from './value.js'

/** Values, their handles and their scheduler, which the engine takes over unchanged. */
export interface ValueShare {
  scheduler: FrameScheduler
  nodes: WeakMap<object, NumericValue>
  values: Set<NumericValue>
  /** Handles the engine accepts as its own playback. */
  playbacks: WeakSet<object>
  /** Plays motion values until the engine installs its own value playback. */
  valuePlayer?: ValuePlayer
}

/** What a value needs from its runtime, on the core or on the engine. */
export interface ValueHost {
  share: ValueShare
  document: Document
  report(error: unknown): void
  assert(): void
  reduced(): boolean
  timeScale(): number
}

/** The core's values, created with the first one. */
export function shareOf(core: CoreState, host: Host): ValueShare {
  if (core.share) return core.share
  const { document } = core
  const view = document.defaultView!
  const scheduler = new FrameScheduler({
    now: () => view.performance.now(),
    request: (callback) => view.requestAnimationFrame(callback),
    cancel: (id) => view.cancelAnimationFrame(id),
    error: (error) => view.reportError(error),
  })
  const share: ValueShare = (core.share = {
    scheduler,
    nodes: new WeakMap<object, NumericValue>(),
    values: new Set<NumericValue>(),
    playbacks: new WeakSet(),
  })
  const visibility = () => scheduler.hidden(document.hidden)
  visibility()
  document.addEventListener('visibilitychange', visibility)
  const preference = core.runtime.onReducedMotion(() => {
    if (!host.engine)
      for (const value of [...share.values])
        (value as { preferenceChanged?(): void }).preferenceChanged?.()
  })
  core.cleanups.add(() => {
    document.removeEventListener('visibilitychange', visibility)
    preference()
    for (const value of [...share.values]) value.dispose()
    scheduler.dispose()
  })
  return share
}

export const engineValues = (engine: Engine): ValueHost => ({
  share: engine,
  document: engine.document,
  report: engine.report,
  assert: () => engine.assert(),
  reduced: () => engine.reduced(),
  timeScale: () => engine.settings.timeScale,
})

/** Values of a runtime or scope: on the core until a feature brings the engine in. */
export function valueHostOf(host: Host): ValueHost {
  if (host.engine) return engineValues(host.engine)
  const core = host.core!
  return {
    share: shareOf(core, host),
    document: core.document,
    report: (error) => core.document.defaultView!.reportError(error),
    assert: core.assert,
    reduced: () => core.runtime.reducedMotion(),
    timeScale: () => core.settings.timeScale,
  }
}

/** Create through a runtime or scope; a scope adopts what it creates. */
export function valueFeature<T>(
  motion: WebMotion,
  create: (values: ValueHost, host: Host) => T,
  retain = false,
): T {
  const { host, adopt } = contextOf(motion)
  const make = () => {
    const values = valueHostOf(host)
    values.assert()
    return create(values, host)
  }
  return adopt ? adopt(make, retain) : make()
}

/** Register a node and give its handle the scalar operations and mappings. */
export function valueHandle<T extends WebValueHandle>(
  host: ValueHost,
  node: NumericValue,
  handle: T,
): T & WebReadableValue {
  const { nodes, values } = host.share
  const operations = scalarOperations<WebReadableValue>((op, operand, maximum) => {
    host.assert()
    const right =
      typeof operand === 'object' && operand !== null ? nodes.get(operand) : operand
    if (
      operand !== undefined &&
      !(right instanceof NumericValue) &&
      (typeof operand !== 'number' || !Number.isFinite(operand))
    )
      throw new TypeError('Scalar operands must belong to this runtime.')
    const derived: NumericValue = new ArithmeticValueNode(
      node,
      op,
      right as NumericValue | number | undefined,
      maximum,
      host.report,
      () => values.delete(derived),
    )
    return valueHandle(host, derived, derived.readableHandle())
  })
  const result = Object.assign(handle, operations, {
    to: ((
      input: readonly number[],
      output: readonly number[] | readonly string[],
      options?: NumericMapOptions,
    ) => {
      host.assert()
      if (output.some((v) => typeof v === 'string')) {
        if (!output.every((v) => typeof v === 'string'))
          throw new TypeError('A color mapping requires color strings for every stop.')
        const colors = output.map((value) => parseColor(host.document, value))
        const mapped: ColorMappedNode = new ColorMappedNode(
          node,
          input,
          colors,
          options,
          host.report,
          () => values.delete(mapped),
        )
        const result = mapped.colorHandle()
        values.add(mapped)
        nodes.set(result, mapped)
        return result
      }
      const mapped: NumericValue = new DerivedValueNode(
        node,
        numericMap(input, output as readonly number[], options),
        host.report,
        () => values.delete(mapped),
      )
      return valueHandle(host, mapped, mapped.readableHandle())
    }) as WebReadableValue['to'],
  })
  return register(host, node, result)
}

/** Register a node under a handle that only reads it. */
export function register<T extends object>(
  host: ValueHost,
  node: NumericValue,
  handle: T,
) {
  host.share.values.add(node)
  host.share.nodes.set(handle, node)
  return handle
}
