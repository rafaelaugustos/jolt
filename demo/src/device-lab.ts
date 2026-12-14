import { Application, Folder, isIOS, path, Screen } from '@nativescript/core'
import { launchArgument } from './launch'

const run = () =>
  launchArgument('lab-run') ?? new Date().toISOString().replace(/[:.]/g, '-')
let shared: string | undefined

/**
 * Files for measurements run by hand on a physical phone: the app Documents folder on iOS
 * (`devicectl device copy from --domain-type appDataContainer`); on Android the shared
 * Documents/jolt-device-lab/<lab-run> folder, which `adb pull` can read on Android 11 and
 * later, unlike the app's own folders in a release build.
 */
export function labFolder(name: string) {
  if (isIOS)
    return Folder.fromPath(
      path.join(
        NSFileManager.defaultManager.URLsForDirectoryInDomains(
          NSSearchPathDirectory.DocumentDirectory,
          NSSearchPathDomainMask.UserDomainMask,
        ).firstObject!.path,
        name,
      ),
    )
  shared ??= path.join(
    android.os.Environment.getExternalStoragePublicDirectory(
      android.os.Environment.DIRECTORY_DOCUMENTS,
    ).getAbsolutePath(),
    'jolt-device-lab',
    run(),
  )
  return Folder.fromPath(path.join(shared, name))
}

export function writeLabFile(folder: Folder, name: string, value: unknown) {
  folder
    .getFile(name)
    .writeTextSync(typeof value === 'string' ? value : JSON.stringify(value, null, 1))
}

/** Progress lines for the host scripts: logcat tag `JoltDeviceLab` on Android. */
export function labLog(message: string) {
  if (isIOS) console.log(`JoltDeviceLab ${message}`)
  else android.util.Log.i('JoltDeviceLab', message)
}

/** Keeps the screen on while a session runs, on both platforms. */
export function keepAwake(awake: boolean) {
  if (isIOS) {
    UIApplication.sharedApplication.idleTimerDisabled = awake
    return
  }
  const window = (
    Application.android.foregroundActivity ?? Application.android.startActivity
  )?.getWindow()
  const flag = android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
  if (awake) window?.addFlags(flag)
  else window?.clearFlags(flag)
}

export function now() {
  return isIOS ? CACurrentMediaTime() * 1000 : java.lang.System.nanoTime() / 1e6
}

function rates(values: ArrayLike<number> | undefined) {
  const list: number[] = []
  for (let i = 0; i < (values?.length ?? 0); i++) list.push(values![i]!)
  return list
}

export function deviceInfo() {
  if (isIOS) {
    const screen = UIScreen.mainScreen
    return {
      platform: 'ios',
      system: UIDevice.currentDevice.systemVersion,
      model: UIDevice.currentDevice.model,
      maximumFramesPerSecond: screen.maximumFramesPerSecond,
      scale: screen.scale,
      lowPowerMode: NSProcessInfo.processInfo.lowPowerModeEnabled,
      thermalState: NSProcessInfo.processInfo.thermalState,
      brightness: screen.brightness,
      reduceMotion: UIAccessibilityIsReduceMotionEnabled(),
    }
  }
  const build = android.os.Build
  const activity =
    Application.android.foregroundActivity ?? Application.android.startActivity
  const display = activity?.getWindowManager().getDefaultDisplay()
  return {
    platform: 'android',
    sdk: build.VERSION.SDK_INT,
    release: build.VERSION.RELEASE,
    model: `${build.MANUFACTURER} ${build.MODEL}`,
    fingerprint: build.FINGERPRINT,
    refreshRate: display?.getRefreshRate(),
    supportedRates: rates(display?.getSupportedRefreshRates()),
    density: Screen.mainScreen.scale,
    powerSave: (
      activity?.getSystemService(android.content.Context.POWER_SERVICE) as
        android.os.PowerManager | undefined
    )?.isPowerSaveMode(),
    adaptiveBrightness: activity
      ? android.provider.Settings.System.getInt(
          activity.getContentResolver(),
          android.provider.Settings.System.SCREEN_BRIGHTNESS_MODE,
          0,
        ) === 1
      : undefined,
    animatorScale:
      build.VERSION.SDK_INT >= 33
        ? android.animation.ValueAnimator.getDurationScale()
        : undefined,
  }
}
