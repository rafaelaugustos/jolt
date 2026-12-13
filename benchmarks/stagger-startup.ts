import {
  Application,
  Button,
  Color,
  Device,
  GridLayout,
  Label,
  Page,
  ScrollView,
  StackLayout,
  isIOS,
  knownFolders,
} from '@nativescript/core'
import { animate } from '../dist/index.js'
import { getDriver, setDriver, type Driver } from '../dist/driver/index.js'
import type { Track } from '../dist/track.js'
import { curveTableUse } from '../dist/core/curve-tables.js'

declare const __BENCHMARK_BUILD__: Record<string, unknown>

const warmups = 5
const repetitions = 30
const pauseMs = 150
const busyMs = 40
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface Host {
  name: string
  now(): number
  thermalState(): string
  assertConditions(): void
  device(): Record<string, unknown>
  keepAwake(awake: boolean): void
  autorun(): boolean
  save(json: string): string
  nativeSubmissions(rows: Label[], tracks: number): Record<string, number>
}

function iosHost(): Host {
  const thermalNames = ['nominal', 'fair', 'serious', 'critical']
  const thermalState = () => thermalNames[NSProcessInfo.processInfo.thermalState]!
  let previousIdleTimer = false
  return {
    name: 'iOS',
    now: () => CACurrentMediaTime() * 1000,
    thermalState,
    assertConditions() {
      if (UIApplication.sharedApplication.applicationState !== UIApplicationState.Active)
        throw new Error('Keep the benchmark in the foreground for the entire run.')
      if (NSProcessInfo.processInfo.thermalState !== NSProcessInfoThermalState.Nominal)
        throw new Error('Let the device cool to a nominal thermal state, then run again.')
      if (NSProcessInfo.processInfo.lowPowerModeEnabled)
        throw new Error('Disable Low Power Mode before measuring.')
    },
    device: () => ({
      model: Device.model,
      os: Device.osVersion,
      osBuild: NSProcessInfo.processInfo.operatingSystemVersionString,
      simulator: !!NSProcessInfo.processInfo.environment.objectForKey(
        'SIMULATOR_MODEL_IDENTIFIER',
      ),
      maximumFramesPerSecond: UIScreen.mainScreen.maximumFramesPerSecond,
      thermalState: thermalState(),
      lowPowerMode: NSProcessInfo.processInfo.lowPowerModeEnabled,
      reduceMotion: UIAccessibilityIsReduceMotionEnabled(),
    }),
    keepAwake(awake) {
      if (awake) previousIdleTimer = UIApplication.sharedApplication.idleTimerDisabled
      UIApplication.sharedApplication.idleTimerDisabled = awake || previousIdleTimer
    },
    autorun: () =>
      NSProcessInfo.processInfo.environment.objectForKey('JOLT_BENCHMARK_AUTORUN') ===
      '1',
    save(json) {
      knownFolders.documents().getFile('jolt-startup.json').writeTextSync(json)
      return 'Documents/jolt-startup.json'
    },
    nativeSubmissions: (rows, tracks) => ({
      nativeArrays: tracks * 2,
      layerSubmissions: rows.reduce(
        (sum, row) =>
          sum +
          ((row.nativeViewProtected as UIView & { outerShadowContainerLayer?: CALayer })
            .outerShadowContainerLayer
            ? 4
            : 2),
        0,
      ),
    }),
  }
}

function androidHost(): Host {
  const thermalNames = [
    'none',
    'light',
    'moderate',
    'severe',
    'critical',
    'emergency',
    'shutdown',
  ]
  const context = () => Application.android.context as android.content.Context
  const power = () =>
    context().getSystemService(
      android.content.Context.POWER_SERVICE,
    ) as android.os.PowerManager
  const thermalState = () =>
    android.os.Build.VERSION.SDK_INT >= 29
      ? (thermalNames[power().getCurrentThermalStatus()] ?? 'unknown')
      : 'unavailable'
  const activity = () => Application.android.foregroundActivity as android.app.Activity
  const keepScreenOn = android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
  return {
    name: 'Android',
    now: () => java.lang.System.nanoTime() / 1e6,
    thermalState,
    assertConditions() {
      if (Application.inBackground || !Application.android.foregroundActivity)
        throw new Error('Keep the benchmark in the foreground for the entire run.')
      const state = thermalState()
      if (state !== 'none' && state !== 'unavailable')
        throw new Error(`Let the device cool (thermal status ${state}), then run again.`)
      if (power().isPowerSaveMode())
        throw new Error('Disable Battery Saver before measuring.')
    },
    device() {
      const Build = android.os.Build
      const display = activity().getWindowManager().getDefaultDisplay()
      return {
        manufacturer: Build.MANUFACTURER,
        model: Build.MODEL,
        os: Device.osVersion,
        sdk: Build.VERSION.SDK_INT,
        emulator: /generic|emulator|sdk_gphone/i.test(
          `${Build.FINGERPRINT} ${Build.MODEL}`,
        ),
        refreshRate: display.getRefreshRate(),
        thermalState: thermalState(),
        powerSaveMode: power().isPowerSaveMode(),
      }
    },
    keepAwake(awake) {
      const window = activity().getWindow()
      if (awake) window.addFlags(keepScreenOn)
      else window.clearFlags(keepScreenOn)
    },
    autorun: () =>
      (Application.android.foregroundActivity ?? Application.android.startActivity)
        ?.getIntent()
        ?.getStringExtra('JOLT_BENCHMARK_AUTORUN') === '1',
    save(json) {
      const directory = context().getExternalFilesDir(null)!
      const file = new java.io.File(directory, 'jolt-startup.json')
      const writer = new java.io.FileWriter(file)
      writer.write(json)
      writer.close()
      return file.getAbsolutePath()
    },
    nativeSubmissions: (_rows, tracks) => ({
      nativeArrays: tracks * 2,
      factoryCalls: tracks,
    }),
  }
}

const host = isIOS ? iosHost() : androidHost()
const now = () => host.now()

type DriverCalls = Record<string, { calls: number; ms: number }>

interface Sample {
  totalMs: number
  driverMs?: number
  outsideDriverMs?: number
  otherDriverCalls?: DriverCalls
  cancellationDriverCalls?: DriverCalls
}

function summary(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return {
    min: sorted[0],
    median:
      sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    max: sorted[sorted.length - 1],
  }
}

function summarizeCalls(samples: DriverCalls[]) {
  const names = [...new Set(samples.flatMap((calls) => Object.keys(calls)))]
  return Object.fromEntries(
    names.map((name) => [
      name,
      {
        calls: summary(samples.map((calls) => calls[name]?.calls ?? 0)),
        ms: summary(samples.map((calls) => calls[name]?.ms ?? 0)),
      },
    ]),
  )
}

function assertReady(rows: Label[]) {
  host.assertConditions()
  if (
    rows.some(
      (row) =>
        !row.isLoaded || !row.nativeViewProtected || row.getActualSize().height <= 0,
    )
  ) {
    throw new Error('All rows must be loaded and laid out before measuring.')
  }
}

function reset(rows: Label[]) {
  for (const row of rows) {
    row.opacity = 1
    row.translateY = 0
  }
}

async function measure(rows: Label[], instrumented: boolean, native: Driver, busy = 0) {
  let driverMs = 0
  let driverCalls: DriverCalls = {}
  const timed = (name: string, method: (...args: unknown[]) => unknown) =>
    function (this: unknown, ...args: unknown[]) {
      const start = now()
      try {
        return method.apply(native, args)
      } finally {
        const entry = (driverCalls[name] ??= { calls: 0, ms: 0 })
        entry.calls++
        entry.ms += now() - start
      }
    }
  const driver: Driver = {
    ...(Object.fromEntries(
      Object.entries(native).map(([name, value]) => [
        name,
        typeof value === 'function' && name !== 'now' ? timed(name, value) : value,
      ]),
    ) as unknown as Driver),
    play(...args) {
      const start = now()
      const handle = native.play(...args)
      driverMs += now() - start
      return handle
    },
  }
  setDriver(instrumented ? driver : native)
  const samples: Sample[] = []
  try {
    for (let i = -warmups; i < repetitions; i++) {
      reset(rows)
      await pause(pauseMs)
      assertReady(rows)
      driverMs = 0
      const otherDriverCalls: DriverCalls = (driverCalls = {})
      const busyUntil = now() + busy
      while (now() < busyUntil) {}
      const start = now()
      const animation = animate(rows, 'fadeInUp', { stagger: 30 })
      const totalMs = now() - start
      const cancellationDriverCalls: DriverCalls = (driverCalls = {})
      // Cancellation, native transaction flushing, and the next run's reset are not timed.
      animation.stop()
      if (await animation.finished) throw new Error('Expected the run to be cancelled.')
      if (i >= 0) {
        samples.push(
          instrumented
            ? {
                totalMs,
                driverMs,
                outsideDriverMs: totalMs - driverMs,
                otherDriverCalls,
                cancellationDriverCalls,
              }
            : { totalMs },
        )
      }
    }
    return {
      samples,
      totalMs: summary(samples.map((sample) => sample.totalMs)),
      ...(instrumented
        ? {
            driverMs: summary(samples.map((sample) => sample.driverMs!)),
            outsideDriverMs: summary(samples.map((sample) => sample.outsideDriverMs!)),
            otherDriverCalls: summarizeCalls(
              samples.map((sample) => sample.otherDriverCalls!),
            ),
            cancellationDriverCalls: summarizeCalls(
              samples.map((sample) => sample.cancellationDriverCalls!),
            ),
          }
        : {}),
    }
  } finally {
    setDriver(native)
  }
}

async function inspectTracks(rows: Label[], native: Driver) {
  const tracks: Track[] = []
  setDriver({
    ...native,
    play(view, track, startedAt, onEnd) {
      tracks.push(track)
      return native.play(view, track, startedAt, onEnd)
    },
  })
  try {
    reset(rows)
    await pause(pauseMs)
    assertReady(rows)
    const animation = animate(rows, 'fadeInUp', { stagger: 30 })
    animation.stop()
    await animation.finished
    if (tracks.length !== rows.length * 2) throw new Error('Unexpected track count.')
    const uniqueValues = new Set(tracks.map((track) => JSON.stringify(track.values)))
    const uniqueTimes = new Set(tracks.map((track) => JSON.stringify(track.times)))
    return {
      tracks: tracks.length,
      values: tracks.reduce((sum, track) => sum + track.values.length, 0),
      keyTimes: tracks.reduce((sum, track) => sum + track.times.length, 0),
      uniqueValueArrays: uniqueValues.size,
      uniqueKeyTimeArrays: uniqueTimes.size,
      ...host.nativeSubmissions(rows, tracks.length),
      properties: [...new Set(tracks.map((track) => track.property))],
      lastDelayMs: Math.max(...tracks.map((track) => track.delay)),
      sampledTracks: tracks.filter((track) => track.sampling !== undefined).length,
    }
  } finally {
    setDriver(native)
  }
}

function createPage() {
  const page = new Page()
  page.actionBarHidden = true
  page.backgroundColor = new Color('#101827')
  const layout = new GridLayout()
  layout.rows = 'auto, auto, *'
  layout.padding = 16
  const status = new Label()
  status.text = `Jolt · ${host.name} startup benchmark\n50 and 200 rows · fadeInUp · stagger 30 ms`
  status.color = new Color('#ffffff')
  status.textWrap = true
  layout.addChild(status)
  const button = new Button()
  button.text = 'Run benchmark'
  GridLayout.setRow(button, 1)
  layout.addChild(button)
  const scroll = new ScrollView()
  GridLayout.setRow(scroll, 2)
  layout.addChild(scroll)
  const stack = new StackLayout()
  scroll.content = stack
  page.content = layout

  let running = false
  const run = async () => {
    if (running) return
    running = true
    button.isEnabled = false
    const native = getDriver()
    host.keepAwake(true)
    const report = {
      schema: 1,
      startedAt: new Date().toISOString(),
      build: __BENCHMARK_BUILD__,
      platform: host.name,
      device: host.device(),
      settings: { warmups, repetitions, pauseMs, busyMs, staggerMs: 30 },
      cases: [] as unknown[],
      completed: false,
      error: undefined as string | undefined,
      finishedAt: '',
      finalThermalState: '',
      curveTableHits: 0,
    }
    try {
      // Each case has exactly this many attached, non-virtualized rows, including offscreen rows.
      for (const count of [50, 200]) {
        stack.removeChildren()
        const rows = Array.from({ length: count }, (_, i) => {
          const row = new Label()
          row.text = `Row ${i + 1}`
          row.height = 36
          row.marginBottom = 4
          row.paddingLeft = 12
          row.color = new Color('#ffffff')
          row.backgroundColor = new Color('#243349')
          stack.addChild(row)
          return row
        })
        status.text = `Measuring ${count} rows… Keep this app in the foreground.`
        await pause(1000)
        const plain = await measure(rows, false, native)
        const diagnostic = await measure(rows, true, native)
        const afterBusy = await measure(rows, false, native, busyMs)
        const workload = await inspectTracks(rows, native)
        reset(rows)
        await pause(pauseMs)
        // Let one real stagger finish to check completion; it is not a timing sample.
        const animation = animate(rows, 'fadeInUp', { stagger: 30 })
        const timeout = setTimeout(() => animation.stop(), 15000)
        const completed = await animation.finished
        clearTimeout(timeout)
        if (!completed) throw new Error('The full stagger did not finish successfully.')
        assertReady(rows)
        report.cases.push({
          rows: count,
          plain,
          diagnostic,
          afterBusy,
          workload,
          completionVerified: true,
        })
      }
      report.completed = true
      report.curveTableHits = curveTableUse.hits
    } catch (error) {
      report.error = String(error)
      status.text = `Benchmark failed: ${report.error}`
    } finally {
      setDriver(native)
      report.finishedAt = new Date().toISOString()
      report.finalThermalState = host.thermalState()
      const saved = host.save(JSON.stringify(report, null, 2))
      if (report.completed) status.text = `Done. Results saved to ${saved}.`
      console.log(`JOLT_BENCHMARK ${JSON.stringify(report)}`)
      host.keepAwake(false)
      button.isEnabled = true
      running = false
    }
  }
  button.on('tap', run)
  page.once('loaded', () => {
    setTimeout(() => {
      if (host.autorun()) run()
    }, 2000)
  })
  return page
}

Application.run({ create: createPage })
