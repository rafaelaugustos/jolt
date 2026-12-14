<script setup lang="ts">
import { Application, isIOS, type View } from '@nativescript/core'
import { computed, onMounted, onUnmounted, ref } from 'nativescript-vue'
import { drag, type Drag } from '@rafaelaugusto/jolt'
import {
  deviceInfo,
  keepAwake,
  labFolder,
  labLog,
  now,
  writeLabFile,
} from '../device-lab'

type PathName = 'line' | 'shake' | 'circle' | 'stop'
interface Exercise {
  name: PathName
  title: string
  text: string
  minimumMs: number
  minimumTravel: number
}
const exercises: Exercise[] = [
  {
    name: 'line',
    title: 'Slow passes',
    text: 'Put your finger on the purple square and drag its white dot along the line to the right end, then all the way to the left end, about 2 seconds each way. Then lift.',
    minimumMs: 1500,
    minimumTravel: 300,
  },
  {
    name: 'shake',
    title: 'Quick shakes',
    text: 'Drag the square left and right between the two marks as fast as is comfortable, turning sharply at each mark, for about 3 seconds. Then lift.',
    minimumMs: 1500,
    minimumTravel: 300,
  },
  {
    name: 'circle',
    title: 'Circles',
    text: "Trace the gray circle with the square's dot twice, at a steady pace. Then lift.",
    minimumMs: 1500,
    minimumTravel: 600,
  },
  {
    name: 'stop',
    title: 'Fling and stop',
    text: 'Drag the square to the left mark. Then move it quickly onto the red mark and stop dead there. Hold still for a second, then lift.',
    minimumMs: 600,
    minimumTravel: 250,
  },
]
const PASSES = 3
/** Prediction per block: ABBA, starting with the other state on every second exercise. */
const orders = [
  [false, true, true, false],
  [true, false, false, true],
]
const demos: { path: PathName; predict: boolean }[] = [
  { path: 'shake', predict: false },
  { path: 'shake', predict: true },
  { path: 'circle', predict: false },
  { path: 'circle', predict: true },
]

declare global {
  class JoltPredictionTrace extends NSObject {
    static startView(card: UIView): JoltPredictionTrace
    stop(): string
  }
  class JoltScreenCapture extends NSObject {
    static startWithCompletion(completion: (error: string | null) => void): void
    static stopToPathCompletion(
      path: string,
      completion: (error: string | null) => void,
    ): void
  }
}

type Stage =
  | { kind: 'intro' }
  | { kind: 'ready'; exercise: number }
  | { kind: 'measure'; exercise: number; block: number }
  | { kind: 'record' }
  | { kind: 'demo'; step: number }
  | { kind: 'saving' }
  | { kind: 'done' }
const stage = ref<Stage>({ kind: 'intro' })
const passes = ref(0)
const feedback = ref('')
const predict = ref(false)
const showGhost = ref(false)
const folder = labFolder('prediction-session')
const started = new Date().toISOString()
const blocks: Record<string, unknown>[] = []
let block: { passes: Record<string, unknown>[]; rejected: Record<string, unknown>[] }
let card: View | undefined
let ghost: View | undefined
let controller: Drag | undefined
let trace: { stop(): string } | undefined
let contact: { at: number; x: number; y: number; travel: number } | undefined

const exercise = computed(() => {
  const value = stage.value
  if (value.kind === 'ready' || value.kind === 'measure')
    return exercises[value.exercise]!
  if (value.kind === 'demo')
    return exercises.find((item) => item.name === demos[value.step]!.path)!
  return undefined
})
const guide = computed(() => exercise.value?.name)

function attach() {
  controller?.dispose()
  if (!card) return
  card.translateX = 0
  card.translateY = 0
  controller = drag(card, {
    snap: { x: [0], y: [0] },
    predict: predict.value,
    onStart: ({ x, y }) => {
      contact = { at: now(), x, y, travel: 0 }
      if (!ghost) return
      ghost.translateX = x
      ghost.translateY = y
      ghost.opacity = showGhost.value ? 1 : 0
    },
    onMove: ({ x, y }) => {
      if (contact) {
        contact.travel += Math.hypot(x - contact.x, y - contact.y)
        contact.x = x
        contact.y = y
      }
      if (!ghost) return
      ghost.translateX = x
      ghost.translateY = y
    },
    onRelease: () => finish(),
    onCancel: () => finish(),
  })
}

function startTrace() {
  if (!card) return
  trace = isIOS
    ? JoltPredictionTrace.startView(card.nativeViewProtected)
    : org.rafaelaugusto.jolt.fixture.PredictionTrace.start(
        Application.android.foregroundActivity ?? Application.android.startActivity,
        card.nativeViewProtected,
      )
}

function finish() {
  if (ghost) ghost.opacity = 0
  const done = contact
  contact = undefined
  if (!done) return
  const pass = {
    durationMs: Math.round(now() - done.at),
    travel: Math.round(done.travel),
  }
  const value = stage.value
  const item = exercise.value!
  const valid = pass.durationMs >= item.minimumMs && pass.travel >= item.minimumTravel
  if (value.kind === 'measure') {
    if (!valid) {
      block.rejected.push(pass)
      feedback.value = `That pass was too short (${(pass.durationMs / 1000).toFixed(1)} s, ${pass.travel} long). Please do it again.`
      return
    }
    block.passes.push(pass)
    passes.value++
    feedback.value = ''
    if (block.passes.length === PASSES) nextBlock()
  } else if (value.kind === 'demo') {
    if (!valid) {
      feedback.value = `A little longer, please (${(pass.durationMs / 1000).toFixed(1)} s, ${pass.travel} long). Do it again.`
      return
    }
    feedback.value = ''
    nextDemo()
  }
}

function startBlock(exerciseIndex: number, blockIndex: number) {
  predict.value = orders[exerciseIndex % 2]![blockIndex]!
  attach()
  block = { passes: [], rejected: [] }
  startTrace()
  stage.value = { kind: 'measure', exercise: exerciseIndex, block: blockIndex }
  labLog(`block ${exercises[exerciseIndex]!.name} ${blockIndex + 1}`)
}

function nextBlock() {
  const value = stage.value
  if (value.kind !== 'measure') return
  const item = exercises[value.exercise]!
  const file = `${item.name}-${predict.value ? 'on' : 'off'}-${value.block + 1}.json`
  writeLabFile(folder, file, trace!.stop())
  trace = undefined
  blocks.push({
    path: item.name,
    block: value.block + 1,
    predict: predict.value,
    file,
    ...block,
  })
  writeManifest()
  if (value.block < 3) return startBlock(value.exercise, value.block + 1)
  passes.value = 0
  if (value.exercise + 1 < exercises.length)
    stage.value = { kind: 'ready', exercise: value.exercise + 1 }
  else stage.value = { kind: 'record' }
}

function begin() {
  const value = stage.value
  if (value.kind === 'intro') {
    stage.value = { kind: 'ready', exercise: 0 }
    return
  }
  if (value.kind === 'ready') {
    passes.value = 0
    startBlock(value.exercise, 0)
    return
  }
  if (value.kind === 'record') startRecording()
}

function startRecording() {
  showGhost.value = true
  labLog('record-start')
  if (!isIOS) return startDemo(0)
  JoltScreenCapture.startWithCompletion((error) => {
    if (error) feedback.value = `Screen recording unavailable: ${error}`
    startDemo(0)
  })
}

function startDemo(step: number) {
  predict.value = demos[step]!.predict
  attach()
  stage.value = { kind: 'demo', step }
}

function nextDemo() {
  const value = stage.value
  if (value.kind !== 'demo') return
  if (value.step + 1 < demos.length) return startDemo(value.step + 1)
  stage.value = { kind: 'saving' }
  showGhost.value = false
  const done = () => {
    labLog('record-stop')
    writeManifest(true)
    labLog('session-done')
    stage.value = { kind: 'done' }
  }
  if (!isIOS) return setTimeout(done, 800)
  JoltScreenCapture.stopToPathCompletion(
    `${folder.path}/prediction-demo-ios.mp4`,
    (error) => {
      if (error) feedback.value = `Screen recording failed: ${error}`
      done()
    },
  )
}

function writeManifest(complete = false) {
  writeLabFile(folder, 'session.json', {
    started,
    complete,
    device: deviceInfo(),
    passesPerBlock: PASSES,
    exercises: exercises.map(({ name, minimumMs, minimumTravel }) => ({
      name,
      minimumMs,
      minimumTravel,
    })),
    blocks,
  })
}

const title = computed(() => {
  const value = stage.value
  switch (value.kind) {
    case 'intro':
      return 'Touch prediction session'
    case 'ready':
    case 'measure':
      return `${value.exercise + 1} of ${exercises.length}: ${exercise.value!.title}`
    case 'record':
      return 'Last part: a short recording'
    case 'demo':
      return `Recording ${value.step + 1} of ${demos.length}: ${exercise.value!.title}`
    case 'saving':
      return 'Saving…'
    case 'done':
      return 'Done, thank you'
  }
})
const text = computed(() => {
  const value = stage.value
  switch (value.kind) {
    case 'intro':
      return 'About 6 minutes. Hold the phone upright and drag with one finger, the way you normally would. The app records every touch and every frame; just follow the instructions on screen.\n\nThere are four exercises with 12 passes each. Lift your finger at the end of every pass.'
    case 'ready':
      return `${exercise.value!.text}\n\nRead this, then tap Continue and do 12 passes.`
    case 'measure':
      return exercise.value!.text
    case 'record':
      return isIOS
        ? 'Now the screen is recorded for four short passes. The orange outline shows where your finger really is. iOS asks for permission first: tap Record Screen.'
        : 'Now the screen is recorded for four short passes. The orange outline shows where your finger really is.'
    case 'demo':
      return `${exercise.value!.text}\n\nPrediction is ${predict.value ? 'on' : 'off'} for this pass.`
    case 'saving':
      return 'Saving the files.'
    case 'done':
      return 'All files are saved. You can put the phone down.'
  }
})
const progress = computed(() => {
  const value = stage.value
  if (value.kind === 'measure') return `Pass ${passes.value + 1} of ${PASSES * 4}`
  return ''
})
const action = computed(() => {
  const value = stage.value
  if (value.kind === 'intro') return 'Start'
  if (value.kind === 'ready') return 'Continue'
  if (value.kind === 'record') return 'Start recording'
  return ''
})
const showStage = computed(() => ['ready', 'measure', 'demo'].includes(stage.value.kind))

onMounted(() => {
  keepAwake(true)
  labLog('session-ready')
})
onUnmounted(() => {
  keepAwake(false)
  trace?.stop()
  controller?.dispose()
})
</script>
<template>
  <GridLayout rows="auto,auto,*,auto,auto" padding="16 20" backgroundColor="white">
    <Label :text="title" class="heading" textWrap="true" />
    <Label
      row="1"
      :text="text"
      textWrap="true"
      color="#3f3f46"
      fontSize="16"
      marginTop="8"
    />
    <GridLayout
      row="2"
      backgroundColor="#f4f4f5"
      borderRadius="16"
      margin="12 0"
      :visibility="showStage ? 'visible' : 'hidden'"
    >
      <GridLayout
        v-if="guide === 'line' || guide === 'stop'"
        width="240"
        height="3"
        backgroundColor="#a1a1aa"
      />
      <GridLayout
        v-if="guide === 'line' || guide === 'stop'"
        width="16"
        height="16"
        borderRadius="8"
        backgroundColor="#52525b"
        translateX="-120"
      />
      <GridLayout
        v-if="guide === 'line'"
        width="16"
        height="16"
        borderRadius="8"
        backgroundColor="#52525b"
        translateX="120"
      />
      <GridLayout
        v-if="guide === 'stop'"
        width="28"
        height="28"
        borderRadius="14"
        backgroundColor="#dc2626"
        translateX="120"
      />
      <GridLayout
        v-if="guide === 'shake'"
        width="160"
        height="3"
        backgroundColor="#a1a1aa"
      />
      <GridLayout
        v-if="guide === 'shake'"
        width="16"
        height="16"
        borderRadius="8"
        backgroundColor="#52525b"
        translateX="-80"
      />
      <GridLayout
        v-if="guide === 'shake'"
        width="16"
        height="16"
        borderRadius="8"
        backgroundColor="#52525b"
        translateX="80"
      />
      <GridLayout
        v-if="guide === 'circle'"
        width="200"
        height="200"
        borderRadius="100"
        borderWidth="3"
        borderColor="#a1a1aa"
      />
      <GridLayout
        width="72"
        height="72"
        borderRadius="18"
        backgroundColor="#7c3aed"
        opacity="0.9"
        automationText="Prediction card"
        @loaded="card = $event.object"
      >
        <GridLayout width="10" height="10" borderRadius="5" backgroundColor="white" />
      </GridLayout>
      <GridLayout
        width="72"
        height="72"
        borderRadius="18"
        borderWidth="3"
        borderColor="#f59e0b"
        opacity="0"
        isUserInteractionEnabled="false"
        @loaded="ghost = $event.object"
      />
    </GridLayout>
    <Label
      row="3"
      :text="feedback || progress"
      :color="feedback ? '#dc2626' : '#18181b'"
      fontSize="18"
      fontWeight="bold"
      textWrap="true"
      horizontalAlignment="center"
    />
    <Button
      row="4"
      :text="action"
      :visibility="action ? 'visible' : 'collapse'"
      @tap="begin"
    />
  </GridLayout>
</template>
