import { bindOnEngine } from '../engine-bindings.js'
import type { OwnedBinding } from '../interaction.js'
import type { WebRuntime } from '../runtime.js'
import { installValues } from '../value-system.js'
import { engineValues, valueHandle as sharedHandle } from '../value-host.js'
import type {
  WebReadableValue,
  WebValueHandle,
  NumericValue,
  WebBindings,
  WebBinding,
} from '../value.js'

export * from '../value-system.js'

export function valueHandle<T extends WebValueHandle>(
  runtime: WebRuntime,
  node: NumericValue,
  handle: T,
): T & WebReadableValue {
  installValues(runtime)
  return sharedHandle(engineValues(runtime), node, handle)
}

export function bind(
  runtime: WebRuntime,
  target: HTMLElement,
  values: WebBindings,
): WebBinding {
  const binding = bindInLayer(runtime, target, values)
  return { dispose: binding.dispose }
}

export function bindInLayer(
  runtime: WebRuntime,
  target: HTMLElement,
  values: WebBindings,
  layer?: string,
): OwnedBinding {
  installValues(runtime)
  return bindOnEngine(runtime, target, values, layer)
}
