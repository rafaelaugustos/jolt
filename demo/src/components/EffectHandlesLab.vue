<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import {
  animateText,
  loader,
  rollTo,
  shimmer,
  type EffectHandle,
  type PausableAnimation,
} from '@rafaelaugusto/jolt'

const control = {
  color: '#E6EEDA',
  backgroundColor: '#2A3B31',
  borderRadius: 14,
  margin: '0 4',
  fontSize: 14,
}
const placeholder = ref()
const spinner = ref()
const headline = ref()
const total = ref()
const held = ref(false)
const status = ref('Running')
let effects: EffectHandle[] = []
let playing: PausableAnimation[] = []
let amount = 1280

function reveal() {
  for (const animation of playing) animation.stop()
  amount = amount === 1280 ? 4096 : 1280
  playing = [
    animateText(headline.value, { by: 'letter', duration: 520, stagger: 70 }),
    rollTo(total.value, amount, { duration: 1600, stagger: 480 }),
  ]
  if (held.value) for (const animation of playing) animation.pause()
}
function pause() {
  held.value = true
  for (const effect of effects) effect.pause()
  for (const animation of playing) animation.pause()
  status.value = 'Paused · every effect holds its frame'
}
function play() {
  held.value = false
  for (const effect of effects) effect.play()
  for (const animation of playing) animation.play()
  status.value = 'Running'
}
onMounted(() => {
  effects = [
    shimmer(placeholder.value, { duration: 1400 }),
    loader(spinner.value, { style: 'dots', color: '#E3FC62', size: 54, duration: 1100 }),
  ]
})
onUnmounted(() => {
  for (const effect of effects) effect()
  for (const animation of playing) animation.stop()
})
</script>

<template>
  <GridLayout rows="auto,*,auto" backgroundColor="#141B18">
    <StackLayout padding="18 22 10">
      <Label text="EFFECT HANDLES" color="#9DB58C" fontSize="11" letterSpacing=".12" />
      <Label text="Hold that frame" color="#F1F5E6" fontSize="30" fontWeight="bold" />
      <Label :text="status" color="#B8C6AA" fontSize="13" marginTop="4" />
    </StackLayout>
    <StackLayout row="1" padding="8 22">
      <StackLayout ref="placeholder">
        <GridLayout height="120" backgroundColor="#5C7262" borderRadius="20" />
        <Label
          height="14"
          width="80%"
          marginTop="14"
          horizontalAlignment="left"
          backgroundColor="#A9BC9B"
          borderRadius="7"
        />
        <Label
          height="10"
          width="55%"
          marginTop="10"
          horizontalAlignment="left"
          backgroundColor="#7E9477"
          borderRadius="5"
        />
      </StackLayout>
      <GridLayout ref="spinner" height="76" marginTop="18" />
      <Label
        ref="headline"
        text="Every effect answers to pause and play."
        color="#F1F5E6"
        fontSize="22"
        fontWeight="bold"
        textWrap="true"
        marginTop="12"
      />
      <Label
        ref="total"
        text="1280"
        color="#E3FC62"
        fontSize="54"
        fontWeight="bold"
        marginTop="10"
      />
    </StackLayout>
    <GridLayout row="2" columns="*,*,*" padding="10 14 34" backgroundColor="#1B2520">
      <Button text="Reveal" v-bind="control" @tap="reveal" />
      <Button col="1" text="Pause" v-bind="control" @tap="pause" />
      <Button col="2" text="Play" v-bind="control" @tap="play" />
    </GridLayout>
  </GridLayout>
</template>
