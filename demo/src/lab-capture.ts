import { isIOS, knownFolders } from '@nativescript/core'
import { ref } from 'nativescript-vue'
import { launchArgument } from './launch'

declare global {
  class JoltScreenCapture extends NSObject {
    static startWithCompletion(completion: (error: string | null) => void): void
    static stopToPathCompletion(
      path: string,
      completion: (error: string | null) => void,
    ): void
  }
}

/**
 * iOS only: records the app's own screen with ReplayKit into Documents/<name>.mp4, where
 * the name comes from `--capture=<name>`. Measurements run untouched for minutes, so the
 * lab also keeps the iPhone awake while it is open.
 */
export function useLabCapture(fallback: string, report: (status: string) => void) {
  const capturing = ref(false)
  function toggle() {
    if (!isIOS) return
    if (!capturing.value) {
      JoltScreenCapture.startWithCompletion((error) => {
        capturing.value = !error
        report(error ?? 'Capturing')
      })
      return
    }
    const name = launchArgument('capture') ?? fallback
    JoltScreenCapture.stopToPathCompletion(
      `${knownFolders.documents().path}/${name}.mp4`,
      (error) => {
        capturing.value = false
        report(error ?? `Captured ${name}.mp4`)
      },
    )
  }
  const stayAwake = (awake: boolean) => {
    if (isIOS) UIApplication.sharedApplication.idleTimerDisabled = awake
  }
  return { capturing, toggle, stayAwake }
}
