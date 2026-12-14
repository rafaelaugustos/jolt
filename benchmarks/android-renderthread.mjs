import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { measureVideo, summarizeTrial } from './android-renderthread-report.mjs'

const [serial, outputArgument, apk] = process.argv.slice(2)
if (!serial || !outputArgument)
  throw Error(
    'Usage: node benchmarks/android-renderthread.mjs DEVICE OUTPUT_DIRECTORY [APK]',
  )
const output = resolve(outputArgument)
const pkg = process.env.JOLT_APP_ID ?? 'org.nativescript.jolt.benchmark'
const adb = (...args) =>
  execFileSync('adb', ['-s', serial, ...args], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  }).trim()
const report = () => {
  const messages = new Map()
  for (const line of adb('logcat', '-d', '-v', 'raw', '-s', 'JoltRenderThread:I').split(
    '\n',
  )) {
    const match = /^(\d+):(\d+) (\d+)\/(\d+) (.*)$/.exec(line.trimEnd())
    if (!match) continue
    const key = `${match[1]}:${match[2].padStart(6, '0')}`
    const message = messages.get(key) ?? { parts: Number(match[4]), chunks: [] }
    message.chunks[Number(match[3]) - 1] = match[5]
    messages.set(key, message)
  }
  const complete = [...messages.entries()]
    .filter(
      ([, message]) =>
        message.chunks.filter((chunk) => chunk !== undefined).length === message.parts,
    )
    .sort(([a], [b]) => (a < b ? -1 : 1))
  const latest = complete.at(-1)
  return latest ? JSON.parse(latest[1].chunks.join('')) : { phase: 'missing' }
}
const save = (file, value) =>
  writeFileSync(
    join(output, file),
    typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n',
  )
async function until(check, timeout, failure) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = check()
    if (value) return value
    await sleep(250)
  }
  throw Error(failure)
}

mkdirSync(output, { recursive: true })
const emulator =
  adb('shell', 'getprop', 'ro.kernel.qemu') === '1' ||
  adb('shell', 'getprop', 'ro.boot.qemu') === '1'
const viaConsole =
  (process.env.JOLT_RT_RECORDER ?? (emulator ? 'emulator' : 'device')) === 'emulator'
if (viaConsole && !emulator) throw Error('Console recording needs an emulator.')
/** The emulator console records on the host; physical devices use screenrecord. */
function record(video) {
  if (viaConsole) {
    adb(
      'emu',
      'screenrecord',
      'start',
      '--time-limit',
      '8',
      '--fps',
      '60',
      '--size',
      '540x1200',
      '--bit-rate',
      '24000000',
      video,
    )
    return async () => {
      adb('emu', 'screenrecord', 'stop')
      let size = -1
      await until(
        () => {
          const next = existsSync(video) ? statSync(video).size : -1
          const stable = next > 0 && next === size
          size = next
          return stable
        },
        15_000,
        `Recording ${video} was not written.`,
      )
    }
  }
  const remote = '/sdcard/jolt-renderthread.mp4'
  const child = spawn('adb', [
    '-s',
    serial,
    'shell',
    'screenrecord',
    '--bit-rate',
    '20000000',
    '--time-limit',
    '8',
    remote,
  ])
  const exited = new Promise((done) => child.on('close', done))
  return async () => {
    adb('shell', 'pkill', '-INT', 'screenrecord')
    await exited
    await until(
      () => {
        try {
          return !adb('shell', 'pidof', 'screenrecord')
        } catch {
          return true
        }
      },
      15_000,
      'screenrecord did not stop.',
    )
    adb('pull', remote, video)
    adb('shell', 'rm', '-f', remote)
  }
}
if (apk) adb('install', '-r', apk)
adb('shell', 'settings', 'put', 'global', 'animator_duration_scale', '1')
adb('shell', 'am', 'force-stop', pkg)
try {
  adb('logcat', '-c')
} catch {
  console.warn('Could not clear logcat; older sessions are ignored by their start time.')
}
adb('shell', 'am', 'start', '-W', '-n', `${pkg}/com.tns.NativeScriptActivity`)
const ready = await until(
  () => {
    const value = report()
    if (value.phase === 'error') throw Error(value.error)
    return value.phase === 'ready' && value
  },
  60_000,
  'The research entry did not become ready.',
)
if (ready.debuggable || ready.build?.bundleMode !== 'production')
  throw Error('Use the release build with production JavaScript.')
const props = Object.fromEntries(
  [
    'ro.build.fingerprint',
    'ro.build.version.sdk',
    'ro.build.version.release',
    'ro.product.cpu.abi',
    'ro.hardware.egl',
    'ro.kernel.qemu.gles',
  ].map((key) => [key, adb('shell', 'getprop', key)]),
)
save('device.json', {
  serial,
  emulator,
  recorder: viaConsole ? 'emulator console' : 'adb shell screenrecord',
  collectedAt: new Date().toISOString(),
  props,
  ready,
})

const results = []
for (const [index, mode] of ['idle', 'main', 'main', 'idle', 'main', 'idle'].entries()) {
  const id = index + 1
  const video = join(output, `${id}-${mode}.${viaConsole ? 'webm' : 'mp4'}`)
  if (existsSync(video)) throw Error(`${video} already exists.`)
  const stop = record(video)
  await sleep(800)
  adb(
    'shell',
    'am',
    'broadcast',
    '-a',
    'org.nativescript.jolt.RENDER_THREAD_BENCHMARK',
    '-p',
    pkg,
    '--es',
    'mode',
    mode,
  )
  const done = await until(
    () => {
      const value = report()
      if (value.phase === 'error') throw Error(value.error)
      return value.phase === 'done' && value.trial?.id === id && value
    },
    15_000,
    `Trial ${id} did not finish.`,
  )
  await sleep(300)
  await stop()
  const measurement = await measureVideo(video, ready.bounds, ready.screen)
  save(`${id}-${mode}-frames.json`, measurement)
  const summary = summarizeTrial(measurement, mode, {
    delayMs: ready.workDelayMs,
    workMs: ready.workMs,
  })
  results.push({
    id,
    mode,
    hostLoad: loadavg(),
    app: done.trial,
    video: measurement.video,
    summary,
  })
  console.log(
    id,
    mode,
    JSON.stringify(summary.window),
    JSON.stringify(
      Object.fromEntries(
        Object.entries(summary.duringWork ?? {}).map(([k, v]) => [k, v.longestStillMs]),
      ),
    ),
  )
  await sleep(600)
}
save(
  'logcat.txt',
  adb('logcat', '-d', '-v', 'threadtime')
    .split('\n')
    .filter((line) =>
      /hiddenapi|Accessing hidden|RenderNodeAnimator|StrictMode|AnimatedVectorDrawable|RuntimeShader|AnimatedImageDrawable|JS:|AndroidRuntime|FATAL/.test(
        line,
      ),
    )
    .join('\n'),
)
save('summary.json', { device: { serial, emulator, props }, ready, results })
