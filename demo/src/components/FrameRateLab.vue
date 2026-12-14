<script setup lang="ts">
import { Application, isIOS, type View } from '@nativescript/core'
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { animate, configure, type Animation } from '@rafaelaugusto/jolt'
import { launchArgument } from '../launch'
import { useLabCapture } from '../lab-capture'
import { deviceInfo, keepAwake, labFolder, labLog, writeLabFile } from '../device-lab'

declare global {
  namespace org.rafaelaugusto.jolt.fixture {
    class PowerProbe {
      static start(activity: android.app.Activity): PowerProbe
      mark(label: string): void
      stop(): string
    }
  }
}

defineEmits<{ back: [] }>()

type Loop = {
  name: string
  color: string
  play: (view: View) => Animation
  read: string
}
const allLoops: Loop[] = [
  {
    name: 'Float',
    color: '#7c3aed',
    read: 'y',
    play: (view) =>
      animate(
        view,
        { y: [0, 14] },
        { duration: 1600, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
      ),
  },
  {
    name: 'Breathe',
    color: '#0ea5e9',
    read: 'opacity',
    play: (view) =>
      animate(
        view,
        { opacity: [1, 0.55] },
        { duration: 1400, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
      ),
  },
  {
    name: 'Pulse',
    color: '#f97316',
    read: 'scaleX',
    play: (view) =>
      animate(
        view,
        { scale: [1, 1.08] },
        { duration: 1200, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
      ),
  },
  {
    name: 'Drift',
    color: '#10b981',
    read: 'x',
    play: (view) =>
      animate(
        view,
        { x: [-24, 24] },
        { duration: 2400, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
      ),
  },
  {
    name: 'Glide',
    color: '#d97706',
    read: 'x',
    play: (view) =>
      animate(
        view,
        { x: [-60, 60] },
        { duration: 1500, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
      ),
  },
  {
    name: 'Spin',
    color: '#e11d48',
    read: 'rotate',
    play: (view) =>
      animate(
        view,
        { rotate: [0, 360] },
        { duration: 8000, ease: 'linear', repeat: Infinity },
      ),
  },
  {
    name: 'Tint',
    color: '#64748b',
    read: 'backgroundColor',
    play: (view) =>
      animate(
        view,
        { backgroundColor: ['#64748b', '#a855f7'] },
        { duration: 2000, ease: 'easeInOut', repeat: Infinity, repeatType: 'reverse' },
      ),
  },
]

const policy = ref<'maximum' | 'motion'>(
  launchArgument('frame-rate') === 'motion' ? 'motion' : 'maximum',
)
const only = launchArgument('loops')?.split(',')
/** `--loops=Float,Breathe` keeps only the named loops. */
const loops = only ? allLoops.filter((loop) => only.includes(loop.name)) : allLoops
const rates = ref<string[]>(loops.map(() => ''))
const tiles: View[] = []
let playing: Animation[] = []
let thrown: View | undefined
let throws = 0

const keyPaths: Record<string, string> = {
  y: 'jolt:y',
  x: 'jolt:x',
  opacity: 'jolt:opacity',
  scaleX: 'jolt:scaleX',
  rotate: 'jolt:rotate',
  backgroundColor: 'jolt:backgroundColor',
}
const categories: Record<number, string> = { [-2]: 'low', [-3]: 'normal', [-4]: 'high' }

/** Reads back what the platform was asked for, not what the display chose. */
function requested(view: View, loop: Loop) {
  const native = view.nativeViewProtected
  if (!native) return ''
  if (isIOS) {
    const animation = (native as UIView).layer.animationForKey(keyPaths[loop.read]!) as
      CAAnimation | undefined
    const range = animation?.preferredFrameRateRange
    return range ? `${range.minimum}–${range.maximum} Hz` : ''
  }
  if (android.os.Build.VERSION.SDK_INT < 35) return 'Android 15+'
  const rate = (
    native as android.view.View & { getRequestedFrameRate(): number }
  ).getRequestedFrameRate()
  return Number.isNaN(rate) ? 'default' : (categories[rate] ?? `${rate} Hz`)
}

function start() {
  for (const animation of playing) animation.stop()
  configure({ frameRate: policy.value })
  playing = tiles.map((tile, i) => loops[i]!.play(tile))
  setTimeout(() => {
    rates.value = tiles.map((tile, i) => requested(tile, loops[i]!))
    labLog(
      `frame-rate ${policy.value} ${loops.map((loop, i) => `${loop.name}=${rates.value[i]}`).join(' ')}`,
    )
  }, 120)
}
let started = false
/** Scale and rotation rates depend on the tile size, so the loops start after layout. */
function tileLoaded(index: number, event: { object: View }) {
  tiles[index] = event.object
  event.object.once('layoutChanged', () => {
    const ready = tiles.filter((tile) => tile?.getActualSize().width).length
    if (!started && ready === loops.length) {
      started = true
      start()
    }
  })
}

type Policy = 'maximum' | 'motion'
/**
 * `--power-run` plays the loops under alternating policies (ABBA BAAB by default), each
 * block settling for `--settle-seconds` before `--block-seconds` of measurement. Android
 * samples the fuel gauge and the drawn frames itself; on iOS the blocks' wall-clock
 * times split an Instruments Power Profiler trace recorded over the whole run.
 */
const powerRun = launchArgument('power-run') !== undefined
const settleSeconds = Number(launchArgument('settle-seconds') ?? 30)
const blockSeconds = Number(launchArgument('block-seconds') ?? 150)
const order = (
  launchArgument('order') ?? 'maximum,motion,motion,maximum,motion,maximum,maximum,motion'
).split(',') as Policy[]
const runState = ref<'waiting' | 'running' | 'done'>('waiting')
const runText = ref(
  `Power run: ${order.length} blocks of ${Math.round(((settleSeconds + blockSeconds) * 10) / 60) / 10} min, about ${Math.round((order.length * (settleSeconds + blockSeconds)) / 60)} min in all. Unplug the phone, then tap Start and leave it untouched until this says the run is finished.`,
)
const blocks: Record<string, unknown>[] = []
let probe: { mark(label: string): void; stop(): string } | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let brightness: number | undefined
const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 5)

function batteryState() {
  if (!isIOS) return {}
  const device = UIDevice.currentDevice
  return {
    batteryLevel: device.batteryLevel,
    batteryState: device.batteryState,
    thermalState: NSProcessInfo.processInfo.thermalState,
    lowPowerMode: NSProcessInfo.processInfo.lowPowerModeEnabled,
    brightness: UIScreen.mainScreen.brightness,
  }
}

function setBrightness(value: number | undefined) {
  if (isIOS) {
    if (value === undefined) return
    UIScreen.mainScreen.brightness = value
    return
  }
  const window = (
    Application.android.foregroundActivity ?? Application.android.startActivity
  )?.getWindow()
  if (!window) return
  const attributes = window.getAttributes()
  attributes.screenBrightness = value ?? -1
  window.setAttributes(attributes)
}

function beginRun() {
  if (runState.value !== 'waiting') return
  runState.value = 'running'
  if (isIOS) {
    UIDevice.currentDevice.batteryMonitoringEnabled = true
    brightness = UIScreen.mainScreen.brightness
  }
  setBrightness(0.5)
  if (!isIOS)
    probe = org.rafaelaugusto.jolt.fixture.PowerProbe.start(
      Application.android.foregroundActivity ?? Application.android.startActivity,
    )
  runBlock(0, Date.now())
}

function runBlock(index: number, runStarted: number) {
  if (index >= order.length) return finishRun()
  policy.value = order[index]!
  start()
  const block: Record<string, unknown> = {
    index: index + 1,
    policy: policy.value,
    settleFrom: Date.now(),
  }
  blocks.push(block)
  probe?.mark(`settle ${index + 1} ${policy.value}`)
  labLog(`power settle ${index + 1} ${policy.value}`)
  const end = runStarted + order.length * (settleSeconds + blockSeconds) * 1000
  runText.value = `Power run: block ${index + 1} of ${order.length} (${policy.value}). Finishes around ${clock(end)}. Keep the phone unplugged and untouched.`
  timer = setTimeout(() => {
    probe?.mark(`measure ${index + 1} ${policy.value}`)
    Object.assign(block, { measureFrom: Date.now(), atStart: batteryState() })
    timer = setTimeout(() => {
      Object.assign(block, { measureTo: Date.now(), atEnd: batteryState() })
      runBlock(index + 1, runStarted)
    }, blockSeconds * 1000)
  }, settleSeconds * 1000)
}

function finishRun() {
  for (const animation of playing) animation.stop()
  playing = []
  const android = probe ? JSON.parse(probe.stop()) : undefined
  probe = undefined
  setBrightness(brightness)
  const name = `${launchArgument('lab-run') ?? `run-${new Date().toISOString().replace(/[:.]/g, '-')}`}.json`
  writeLabFile(labFolder('frame-rate-power'), name, {
    device: deviceInfo(),
    settleSeconds,
    blockSeconds,
    order,
    blocks,
    android,
  })
  runState.value = 'done'
  runText.value = `Power run finished (${name}). You can plug the phone back in.`
  labLog(`power-done ${name}`)
}
function toggle() {
  policy.value = policy.value === 'maximum' ? 'motion' : 'maximum'
  start()
}
function hurl() {
  if (!thrown) return
  const to = ++throws % 2 ? 220 : 0
  animate(thrown, { x: to }, { type: 'spring', duration: 450, bounce: 0.2 })
}
const status = ref('')
const {
  capturing,
  toggle: capture,
  stayAwake,
} = useLabCapture('frame-rate', (text) => (status.value = text))
onMounted(() => {
  stayAwake(true)
  if (powerRun) keepAwake(true)
})
onUnmounted(() => {
  stayAwake(false)
  if (powerRun) keepAwake(false)
  if (timer !== undefined) clearTimeout(timer)
  probe?.stop()
  for (const animation of playing) animation.stop()
  configure({ frameRate: 'maximum' })
})
</script>
<template>
  <GridLayout rows="auto,auto,*,auto,auto" padding="12 20" backgroundColor="white">
    <GridLayout columns="auto,*">
      <Button text="Back" @tap="$emit('back')" />
      <Label col="1" text="Frame rates" class="heading" verticalAlignment="middle" />
    </GridLayout>
    <Label
      row="1"
      textWrap="true"
      color="#52525b"
      :text="
        powerRun
          ? runText
          : policy === 'motion'
            ? 'Each loop asks for the rate its motion needs.'
            : 'Every loop asks for the screen maximum.'
      "
    />
    <GridLayout row="2" columns="*,*" rows="*,*,*,*" margin="8 0">
      <StackLayout
        v-for="(loop, i) in loops"
        :key="loop.name"
        :row="Math.floor(i / 2)"
        :col="i % 2"
        verticalAlignment="middle"
      >
        <GridLayout
          width="64"
          height="64"
          borderRadius="16"
          margin="12"
          horizontalAlignment="center"
          :backgroundColor="loop.color"
          @loaded="tileLoaded(i, $event)"
        />
        <Label :text="loop.name" horizontalAlignment="center" marginTop="4" />
        <Label
          :text="rates[i]"
          color="#71717a"
          fontSize="12"
          horizontalAlignment="center"
        />
      </StackLayout>
    </GridLayout>
    <GridLayout row="3" height="72" backgroundColor="#f4f4f5" borderRadius="16">
      <GridLayout
        width="48"
        height="48"
        borderRadius="12"
        backgroundColor="#18181b"
        horizontalAlignment="left"
        marginLeft="12"
        @loaded="thrown = $event.object"
      />
    </GridLayout>
    <Button
      v-if="powerRun"
      row="4"
      :text="
        runState === 'waiting'
          ? 'Start'
          : runState === 'running'
            ? 'Running…'
            : 'Finished'
      "
      :isEnabled="runState === 'waiting'"
      @tap="beginRun"
    />
    <GridLayout v-else row="4" columns="*,auto,auto" rows="auto,auto" marginTop="8">
      <Button
        :text="policy === 'motion' ? 'Frame rate: motion' : 'Frame rate: maximum'"
        @tap="toggle"
      />
      <Button col="1" text="Throw" @tap="hurl" />
      <Button
        col="2"
        :text="capturing ? 'End capture' : 'Capture'"
        :isEnabled="isIOS"
        @tap="capture"
      />
      <Label row="1" colSpan="3" :text="status" />
    </GridLayout>
  </GridLayout>
</template>
