<script setup lang="ts">
import { Application, isIOS, knownFolders, type View } from '@nativescript/core'
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { drag, type Drag } from '@rafaelaugusto/jolt'
import { launchArgument } from '../launch'
import { useLabCapture } from '../lab-capture'

defineEmits<{ back: [] }>()
declare global {
  class JoltPredictionTrace extends NSObject {
    static startView(card: UIView): JoltPredictionTrace
    readonly touchCount: number
    readonly frameCount: number
    stop(): string
  }
  namespace org.rafaelaugusto.jolt.fixture {
    class PredictionTrace {
      static start(
        activity: android.app.Activity,
        card: android.view.View,
      ): PredictionTrace
      touchCount(): number
      frameCount(): number
      stop(): string
    }
  }
}

const predict = ref(launchArgument('predict') === 'on')
const status = ref('Drag the card')
const recording = ref(false)
const {
  capturing,
  toggle: capture,
  stayAwake,
} = useLabCapture('prediction', (text) => (status.value = text))
let card: View | undefined
let ghost: View | undefined
let controller: Drag | undefined
let trace: { stop(): string } | undefined
let takes = 0

function attach() {
  controller?.dispose()
  if (!card) return
  controller = drag(card, {
    snap: { x: [0], y: [0] },
    predict: predict.value,
    onStart: ({ x, y }) => {
      ghost!.opacity = 1
      ghost!.translateX = x
      ghost!.translateY = y
    },
    onMove: ({ x, y }) => {
      ghost!.translateX = x
      ghost!.translateY = y
    },
    onRelease: () => (ghost!.opacity = 0),
    onCancel: () => (ghost!.opacity = 0),
  })
}
function cardLoaded(event: { object: View }) {
  card = event.object
  attach()
}
function ghostLoaded(event: { object: View }) {
  ghost = event.object
}
function toggle() {
  predict.value = !predict.value
  attach()
}
function record() {
  if (!card) return
  if (!recording.value) {
    trace = isIOS
      ? JoltPredictionTrace.startView(card.nativeViewProtected)
      : org.rafaelaugusto.jolt.fixture.PredictionTrace.start(
          Application.android.foregroundActivity ?? Application.android.startActivity,
          card.nativeViewProtected,
        )
    recording.value = true
    status.value = 'Recording'
    return
  }
  const json = trace!.stop()
  trace = undefined
  recording.value = false
  const name = `prediction-${predict.value ? 'on' : 'off'}-${++takes}.json`
  knownFolders.documents().getFile(name).writeTextSync(json)
  status.value = `Saved ${name}`
}
onMounted(() => stayAwake(true))
onUnmounted(() => {
  stayAwake(false)
  trace?.stop()
  controller?.dispose()
})
</script>
<template>
  <GridLayout rows="auto,auto,*,auto,auto" padding="12 20" backgroundColor="white">
    <GridLayout columns="auto,*">
      <Button text="Back" @tap="$emit('back')" />
      <Label col="1" text="Touch prediction" class="heading" verticalAlignment="middle" />
    </GridLayout>
    <Label
      row="1"
      textWrap="true"
      color="#52525b"
      text="The outline marks the last real touch. With prediction on, the card is drawn where the system expects the finger to be."
    />
    <GridLayout row="2" backgroundColor="#f4f4f5" borderRadius="16" margin="12 0">
      <GridLayout
        width="120"
        height="120"
        borderRadius="24"
        backgroundColor="#7c3aed"
        automationText="Prediction card"
        @loaded="cardLoaded"
        ><Label
          :text="predict ? 'Predicted' : 'Real touch'"
          color="white"
          fontWeight="bold"
          horizontalAlignment="center"
          verticalAlignment="middle"
      /></GridLayout>
      <GridLayout
        width="120"
        height="120"
        borderRadius="24"
        borderWidth="3"
        borderColor="#f59e0b"
        opacity="0"
        isUserInteractionEnabled="false"
        @loaded="ghostLoaded"
      />
    </GridLayout>
    <Label row="3" :text="status" />
    <GridLayout row="4" columns="*,*,*">
      <Button :text="predict ? 'Prediction: on' : 'Prediction: off'" @tap="toggle" />
      <Button col="1" :text="recording ? 'Stop trace' : 'Record trace'" @tap="record" />
      <Button
        col="2"
        :text="capturing ? 'End capture' : 'Capture'"
        :isEnabled="isIOS"
        @tap="capture"
      />
    </GridLayout>
  </GridLayout>
</template>
