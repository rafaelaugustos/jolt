<script setup lang="ts">
import { isIOS, Utils, type TouchGestureEventData, type View } from '@nativescript/core'
import { onUnmounted, ref } from 'nativescript-vue'
import { drag, type Drag } from '@rafaelaugusto/jolt'
import { launchArgument } from '../launch'

type Point = { x: number; y: number }
const label = launchArgument('drag-start')
const gap = ref('Drag the card slowly')
const average = ref('')
let stage: View | undefined
let card: View | undefined
let dot: View | undefined
let ring: View | undefined
let controller: Drag | undefined
let grabbed: Point = { x: 60, y: 60 }
let finger: Point | undefined
let dragging = false
let total = 0
let count = 0

function screen(view: View): Point {
  const native = view.nativeViewProtected as android.view.View
  const at = Array.create('int', 2)
  native.getLocationOnScreen(at)
  const density = Utils.layout.getDisplayDensity()
  return { x: at[0]! / density, y: at[1]! / density }
}
function inStage(event: TouchGestureEventData): { finger: Point; local: Point } {
  if (isIOS) {
    const touch = (event.ios.touches as NSSet<UITouch>).anyObject()
    const at = touch.locationInView(stage!.nativeViewProtected)
    const local = touch.locationInView(card!.nativeViewProtected)
    return { finger: { x: at.x, y: at.y }, local: { x: local.x, y: local.y } }
  }
  const motion = event.android as android.view.MotionEvent
  const density = Utils.layout.getDisplayDensity()
  const origin = screen(stage!)
  return {
    finger: {
      x: motion.getRawX() / density - origin.x,
      y: motion.getRawY() / density - origin.y,
    },
    local: { x: event.getX(), y: event.getY() },
  }
}
function grabbedInStage(): Point {
  if (isIOS) {
    const at = (card!.nativeViewProtected as UIView).convertPointToView(
      CGPointMake(grabbed.x, grabbed.y),
      stage!.nativeViewProtected,
    )
    return { x: at.x, y: at.y }
  }
  const from = screen(card!),
    origin = screen(stage!)
  return { x: from.x - origin.x + grabbed.x, y: from.y - origin.y + grabbed.y }
}
function touch(data: TouchGestureEventData) {
  if (!stage || !card || !dot || !ring) return
  if (data.action === 'down') {
    const at = inStage(data)
    grabbed = at.local
    finger = at.finger
    dot.translateX = grabbed.x - 6
    dot.translateY = grabbed.y - 6
    dot.opacity = 1
  } else if (data.action === 'move') finger = inStage(data).finger
  else {
    ring.opacity = 0
    return
  }
  ring.translateX = finger.x - 18
  ring.translateY = finger.y - 18
  ring.opacity = 1
}
function measure() {
  if (!finger || !dragging) return
  const point = grabbedInStage()
  const distance = Math.hypot(finger.x - point.x, finger.y - point.y)
  total += distance
  count++
  gap.value = `Finger to grabbed point: ${distance.toFixed(1)} pt`
}
function stageLoaded(event: { object: View }) {
  stage = event.object
}
function dotLoaded(event: { object: View }) {
  dot = event.object
}
function ringLoaded(event: { object: View }) {
  ring = event.object
}
function cardLoaded(event: { object: View }) {
  card = event.object
  card.on('touch', touch)
  controller?.dispose()
  controller = drag(card, {
    snap: { x: [0], y: [0] },
    onStart: () => {
      dragging = true
      total = count = 0
      average.value = ''
    },
    onMove: measure,
    onRelease: () => {
      dragging = false
      if (count)
        average.value = `Average while dragging: ${(total / count).toFixed(1)} pt`
    },
    onCancel: () => (dragging = false),
  })
}
onUnmounted(() => {
  card?.off('touch', touch)
  controller?.dispose()
})
</script>
<template>
  <GridLayout rows="auto,auto,*,auto,auto" padding="12 20" backgroundColor="white">
    <Label text="Where a drag starts" class="heading" />
    <Label
      row="1"
      textWrap="true"
      color="#52525b"
      :text="
        (label && label !== 'true' ? label + '. ' : '') +
        'The ring follows the finger; the dot marks the point it grabbed.'
      "
    />
    <GridLayout
      row="2"
      backgroundColor="#f4f4f5"
      borderRadius="16"
      margin="12 0"
      @loaded="stageLoaded"
    >
      <AbsoluteLayout
        width="120"
        height="120"
        borderRadius="24"
        backgroundColor="#7c3aed"
        automationText="Drag start card"
        @loaded="cardLoaded"
        ><GridLayout
          width="12"
          height="12"
          borderRadius="6"
          backgroundColor="white"
          borderWidth="2"
          borderColor="#18181b"
          opacity="0"
          isUserInteractionEnabled="false"
          @loaded="dotLoaded"
      /></AbsoluteLayout>
      <AbsoluteLayout isUserInteractionEnabled="false"
        ><GridLayout
          width="36"
          height="36"
          borderRadius="18"
          borderWidth="3"
          borderColor="#f59e0b"
          opacity="0"
          isUserInteractionEnabled="false"
          @loaded="ringLoaded"
      /></AbsoluteLayout>
    </GridLayout>
    <Label row="3" :text="gap" fontSize="17" />
    <Label row="4" :text="average" fontSize="17" />
  </GridLayout>
</template>
