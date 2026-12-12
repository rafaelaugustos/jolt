import type { WebRuntime } from '../runtime.js'
import { type WebPathOptions, StrokeSurface } from '../stroke.js'

export function drawPath(
  runtime: WebRuntime,
  target: SVGGeometryElement,
  options: WebPathOptions = {},
) {
  runtime.assert()
  let drawing: StrokeSurface | undefined
  drawing = new StrokeSurface(
    target,
    options,
    {
      document: runtime.document,
      now: () => runtime.now(),
      settings: () => ({
        timeScale: runtime.settings.timeScale,
        reducedMotion: runtime.reduced(),
      }),
      maxKeyframes: runtime.maxKeyframes,
      after: (ms, callback) => runtime.timers.after(ms, callback),
      remember: (animation) => runtime.rememberPlayback(animation),
      preference: (callback) => {
        runtime.preferenceListeners.add(callback)
        return () => runtime.preferenceListeners.delete(callback)
      },
      assert: () => runtime.assert(),
      forget: () => {
        if (runtime.paths.get(target) === drawing) {
          runtime.paths.delete(target)
          runtime.observe()
        }
      },
    },
    runtime.paths.get(target),
  )
  runtime.paths.set(target, drawing)
  runtime.observe()
  return drawing
}
