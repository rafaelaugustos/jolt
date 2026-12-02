<script setup lang="ts">
import type { ScrollView } from '@nativescript/core'
import { onMounted, onUnmounted, ref } from 'nativescript-vue'
import { viewportEnter, type ViewportEntrance } from '@rafaelaugusto/jolt'

const stops = [
  ['Trailhead', 'Pine needles and a cold start', '#2F4A3C'],
  ['First ridge', 'The valley opens to the east', '#3B5B49'],
  ['Creek crossing', 'Stepping stones, mostly dry', '#35566A'],
  ['Switchbacks', 'Eleven turns to the saddle', '#4A4E77'],
  ['Saddle', 'Wind from both sides', '#6A4B74'],
  ['Scree field', 'Loose rock, short steps', '#7A4A55'],
  ['False summit', 'It always looks closer', '#8A5A3C'],
  ['Summit', 'Coffee tastes better up here', '#8C7632'],
  ['Long way down', 'Knees remember everything', '#4F6A3A'],
  ['Back at the car', 'Boots off, windows down', '#2F4A3C'],
] as const
const control = {
  color: '#E6EEDA',
  backgroundColor: '#2A3B31',
  borderRadius: 14,
  margin: '0 4',
  fontSize: 14,
}
const cards = ref([])
const scroller = ref()
const replay = ref(true)
const status = ref('Scroll to bring the stops in')
let entrance: ViewportEntrance | undefined
let reporter: ReturnType<typeof setInterval> | undefined
let glide: ReturnType<typeof setInterval> | undefined

function observe() {
  entrance?.dispose()
  for (const card of cards.value as { nativeView: { opacity: number } }[])
    card.nativeView.opacity = 0
  entrance = viewportEnter(
    cards.value,
    { opacity: [0, 1], y: [44, 0], scale: [0.92, 1] },
    {
      once: !replay.value,
      amount: 0.3,
      transition: { type: 'spring', duration: 620, bounce: 0.28, stagger: 70 },
    },
  )
}
function report() {
  if (!entrance) return
  status.value = `${entrance.completed} of ${stops.length} entered · ${entrance.pending} playing`
}
function scrollTo(bottom: boolean) {
  const view = scroller.value?.nativeView as ScrollView | undefined
  if (!view) return
  clearInterval(glide)
  const from = view.verticalOffset
  const to = bottom ? view.scrollableHeight : 0
  const started = Date.now()
  glide = setInterval(() => {
    const t = Math.min(1, (Date.now() - started) / 2600)
    view.scrollToVerticalOffset(
      from + (to - from) * (0.5 - Math.cos(Math.PI * t) / 2),
      false,
    )
    if (t === 1) clearInterval(glide)
  }, 16)
}
function toggleReplay() {
  replay.value = !replay.value
  observe()
}
onMounted(() => {
  observe()
  reporter = setInterval(report, 250)
})
onUnmounted(() => {
  clearInterval(reporter)
  clearInterval(glide)
  entrance?.dispose()
})
</script>

<template>
  <GridLayout rows="auto,*,auto" backgroundColor="#101915">
    <StackLayout padding="18 22 14">
      <Label
        text="VIEWPORT ENTRANCES"
        color="#9DB58C"
        fontSize="11"
        letterSpacing=".12"
      />
      <Label text="Summit day" color="#F1F5E6" fontSize="30" fontWeight="bold" />
      <Label :text="status" color="#B8C6AA" fontSize="13" marginTop="4" />
    </StackLayout>
    <ScrollView ref="scroller" row="1" automationText="Viewport stops">
      <StackLayout padding="6 18 24">
        <GridLayout
          v-for="([title, note, color], index) in stops"
          :key="title"
          ref="cards"
          rows="*,*"
          columns="auto,*"
          height="118"
          marginBottom="14"
          padding="0 20"
          borderRadius="24"
          :backgroundColor="color"
        >
          <Label
            rowSpan="2"
            :text="String(index + 1).padStart(2, '0')"
            color="#FFFFFF"
            opacity="0.55"
            fontSize="34"
            fontWeight="bold"
            marginRight="16"
            verticalAlignment="middle"
          />
          <Label
            col="1"
            :text="title"
            color="#FFFFFF"
            fontSize="21"
            fontWeight="bold"
            verticalAlignment="bottom"
          />
          <Label
            col="1"
            row="1"
            :text="note"
            color="#FFFFFF"
            opacity="0.8"
            fontSize="14"
            textWrap="true"
            verticalAlignment="top"
          />
        </GridLayout>
      </StackLayout>
    </ScrollView>
    <GridLayout row="2" columns="*,*,*" padding="10 14 34" backgroundColor="#16211B">
      <Button text="Scroll down" v-bind="control" @tap="scrollTo(true)" />
      <Button col="1" text="Scroll up" v-bind="control" @tap="scrollTo(false)" />
      <Button
        col="2"
        :text="replay ? 'Replay: on' : 'Replay: off'"
        automationText="Toggle replay"
        v-bind="control"
        @tap="toggleReplay"
      />
    </GridLayout>
  </GridLayout>
</template>
