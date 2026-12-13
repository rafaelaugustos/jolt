<script setup lang="ts">
import { isIOS, type View } from '@nativescript/core'
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { animate, configure, type Animation } from '@rafaelaugusto/jolt'
import { launchArgument } from '../launch'
import { useLabCapture } from '../lab-capture'

defineEmits<{ back: [] }>()

type Loop = {
  name: string
  color: string
  play: (view: View) => Animation
  read: string
}
const loops: Loop[] = [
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
  setTimeout(
    () => (rates.value = tiles.map((tile, i) => requested(tile, loops[i]!))),
    120,
  )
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
onMounted(() => stayAwake(true))
onUnmounted(() => {
  stayAwake(false)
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
        policy === 'motion'
          ? 'Each loop asks for the rate its motion needs.'
          : 'Every loop asks for the screen maximum.'
      "
    />
    <GridLayout row="2" columns="*,*" rows="*,*,*" margin="8 0">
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
          margin="16"
          horizontalAlignment="center"
          :backgroundColor="loop.color"
          @loaded="tileLoaded(i, $event)"
        />
        <Label :text="loop.name" horizontalAlignment="center" marginTop="10" />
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
    <GridLayout row="4" columns="*,auto,auto" rows="auto,auto" marginTop="8">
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
