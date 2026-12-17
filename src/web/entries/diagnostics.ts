import type { WebMotion } from '../context.js'
import { call, use } from '../engine.js'
import { diagnostics as diagnosticsInDiagnostics } from '../features/diagnostics.js'
import type { WebDiagnosticsOptions, WebDiagnostics } from '../diagnostics.js'

export function diagnostics(
  motion: WebMotion,
  options: WebDiagnosticsOptions,
): WebDiagnostics
export function diagnostics(motion: WebMotion, ...args: unknown[]) {
  return use(motion, (runtime) => call(diagnosticsInDiagnostics, runtime, args))
}

export { inspect, type WebRuntimeSnapshot } from '../inspect.js'
