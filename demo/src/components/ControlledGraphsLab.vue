<script setup lang="ts">
import {
  AbsoluteLayout,
  Button,
  Color,
  GridLayout,
  Label,
  StackLayout,
  type EventData,
} from '@nativescript/core'
import { onUnmounted, ref } from 'nativescript-vue'
import { drag, gestureRelations, type Drag } from '@rafaelaugusto/jolt'
import { GestureSurface } from '@rafaelaugusto/jolt/gestures'
import { interaction, type Interaction } from '@rafaelaugusto/jolt/interaction'
import { cropper, divider, tabs } from '../interaction-graphs'
import { usePreviewI18n } from '../showcase/i18n'

defineProps<{ embedded?: boolean; mode?: string }>()
defineEmits<{ back: [] }>()
const { t } = usePreviewI18n()
const counters = ref(t('native frames 0 · JS events 0'))
const latest = ref(t('Use the buttons, drag the months, pinch and turn the photo.'))
const rejecting = ref(false)
const months = ['May', 'June', 'July', 'August']
const controls: Interaction[] = []
const disposers: (() => void)[] = []
let timer: ReturnType<typeof setInterval> | undefined
let mounted = false

function box(color: string, height: number, radius = 16) {
  const view = new GridLayout()
  view.height = height
  view.borderRadius = radius
  view.backgroundColor = new Color(color)
  return view
}
function text(value: string, size = 14, color = '#4A5872') {
  const label = new Label()
  label.text = value
  label.fontSize = size
  label.color = new Color(color)
  label.textWrap = true
  return label
}
function heading(value: string) {
  const label = text(t(value), 14)
  label.fontWeight = '600'
  label.marginTop = 14
  label.marginBottom = 6
  return label
}
function button(value: string, automation: string) {
  const view = new Button()
  view.text = t(value)
  view.automationText = automation
  view.fontSize = 14
  view.fontWeight = '600'
  view.color = new Color('#1C2638')
  view.backgroundColor = new Color('#FFFFFF')
  view.borderRadius = 10
  view.height = 36
  view.padding = '0 14'
  view.marginRight = 8
  return view
}
function report(message: string) {
  latest.value = message
  console.log('JOLT_GRAPH_EVENT', message)
}

function mount(event: EventData) {
  const host = event.object as StackLayout
  if (mounted) return
  mounted = true
  host.removeChildren()

  host.addChild(heading('Controlled pager'))
  const header = new GridLayout()
  header.columns = '*,*,*,*'
  header.height = 30
  months.forEach((month, column) => {
    const label = text(t(month), 13)
    label.fontWeight = '600'
    label.textAlignment = 'center'
    label.col = column
    header.addChild(label)
  })
  const indicator = box('#00000000', 30, 0)
  indicator.colSpan = 4
  indicator.horizontalAlignment = 'left'
  indicator.borderBottomWidth = 3
  indicator.borderBottomColor = new Color('#4168B5')
  indicator.automationText = 'controlled-tabs'
  header.addChild(indicator)
  host.addChild(header)

  const pager = new GestureSurface()
  pager.height = 104
  pager.marginTop = 6
  pager.borderRadius = 16
  pager.clipToBounds = true
  pager.backgroundColor = new Color('#DFE5F1')
  pager.automationText = 'controlled-pager'
  const viewport = new AbsoluteLayout()
  const track = new StackLayout()
  track.orientation = 'horizontal'
  track.height = pager.height
  viewport.addChild(track)
  const pages = months.map((month) => {
    const page = new StackLayout()
    page.verticalAlignment = 'middle'
    const title = text(t(month), 20, '#1C2638')
    title.fontWeight = '700'
    title.textAlignment = 'center'
    const details = button('Details', `controlled-details-${month}`)
    details.horizontalAlignment = 'center'
    details.marginTop = 6
    details.marginRight = 0
    details.color = new Color('#FFFFFF')
    details.backgroundColor = new Color('#263345')
    details.on('tap', () => report(t(`Opened ${month}`)))
    page.addChild(title)
    page.addChild(details)
    track.addChild(page)
    return page
  })
  const chip = new GestureSurface()
  chip.width = chip.height = 30
  chip.borderRadius = 15
  chip.margin = 10
  chip.horizontalAlignment = 'right'
  chip.verticalAlignment = 'top'
  chip.backgroundColor = new Color('#D9822B')
  chip.automationText = 'controlled-chip'
  pager.addChild(viewport)
  pager.addChild(chip)
  host.addChild(pager)

  const row = new GridLayout()
  row.columns = 'auto,auto,*'
  row.rows = 'auto'
  row.marginTop = 8
  const previous = button('Previous', 'controlled-previous')
  const next = button('Next', 'controlled-next')
  next.col = 1
  const lock = button('Accept changes', 'controlled-reject')
  lock.col = 2
  lock.marginRight = 0
  lock.horizontalAlignment = 'right'
  lock.on('tap', () => {
    rejecting.value = !rejecting.value
    lock.text = t(rejecting.value ? 'Reject changes' : 'Accept changes')
    lock.color = new Color(rejecting.value ? '#FFFFFF' : '#1C2638')
    lock.backgroundColor = new Color(rejecting.value ? '#9C3A30' : '#FFFFFF')
  })
  row.addChild(previous)
  row.addChild(next)
  row.addChild(lock)
  host.addChild(row)

  host.addChild(heading('Pinch and rotate'))
  const frame = new GestureSurface()
  frame.height = 180
  frame.borderRadius = 16
  frame.clipToBounds = true
  frame.backgroundColor = new Color('#1C2638')
  frame.automationText = 'controlled-frame'
  const photo = box('#D9534F', 84, 12)
  photo.width = 124
  photo.horizontalAlignment = 'center'
  photo.verticalAlignment = 'middle'
  photo.isUserInteractionEnabled = false
  const band = box('#F0B35A', 28, 0)
  band.verticalAlignment = 'top'
  photo.addChild(band)
  const dot = box('#00000000', 20, 10)
  dot.width = 20
  dot.borderWidth = 3
  dot.borderColor = new Color('#FFFFFF')
  dot.horizontalAlignment = 'left'
  dot.verticalAlignment = 'top'
  dot.isUserInteractionEnabled = false
  frame.addChild(photo)
  frame.addChild(dot)
  host.addChild(frame)

  host.addChild(heading('Pointer divider'))
  const compare = new GestureSurface()
  compare.height = 44
  compare.borderRadius = 14
  compare.clipToBounds = true
  compare.backgroundColor = new Color('#6FB07C')
  compare.automationText = 'controlled-compare'
  const split = box('#FFFFFF', 44, 0)
  split.width = 4
  split.horizontalAlignment = 'left'
  split.isUserInteractionEnabled = false
  compare.addChild(split)
  host.addChild(compare)

  let index = 0
  let measured = ''
  let pagerControl: Interaction | undefined
  let cropControl: Interaction | undefined
  let dividerControl: Interaction | undefined
  const show = (message: string) => report(message)
  const size = (width: number) => {
    track.width = width * 4
    for (const page of pages) page.width = width
    indicator.width = width / 4
    host.requestLayout()
  }
  const go = (step: number) => {
    const width = pager.getActualSize().width
    index = Math.max(0, Math.min(3, index + step))
    pagerControl?.to('x', -index * width)
    show(t(months[index]!))
  }
  previous.on('tap', () => go(-1))
  next.on('tap', () => go(1))
  const build = (
    width: number,
    crop: { width: number; height: number },
    span: number,
  ) => {
    pagerControl = interaction(
      tabs,
      'tabs',
      { pager, track, indicator },
      {
        parameters: { width, tabWidth: width / 4 },
        accessibility: {
          indicator: {
            value: 'x',
            label: t('Month'),
            describe: (_, at) => t(months[at]!),
            actions: { next: t('Next'), previous: t('Previous') },
          },
        },
        on: {
          change(value) {
            const current = pager.getActualSize().width
            const chosen = Math.round(-value / current)
            if (rejecting.value && chosen !== index) {
              pagerControl?.to('x', -index * current)
              show(t(`Kept ${months[index]}`))
              return
            }
            index = chosen
            show(t(months[index]!))
          },
          settle(value) {
            const current = pager.getActualSize().width
            console.log('JOLT_GRAPH_EVENT', `settled ${Math.round(-value / current)}`)
          },
        },
      },
    )
    controls.push(pagerControl)
    const chipDrag: Drag = drag(chip, {
      axis: 'y',
      bounds: { top: 0, bottom: 60 },
      rubberband: true,
    })
    const relations = gestureRelations([
      { gesture: pagerControl.input('swipe'), other: chipDrag, relation: 'waitFor' },
    ])
    disposers.push(
      () => relations.dispose(),
      () => chipDrag.dispose(),
    )
    cropControl = interaction(
      cropper,
      'cropper',
      { frame, photo, dot },
      {
        parameters: { width: crop.width, height: crop.height },
        on: {
          zoomed: (value) => show(t(`Zoom ${value.toFixed(2)}×`)),
          turned: (value) => show(t(`Turned to ${Math.round(value)}°`)),
        },
      },
    )
    dividerControl = interaction(
      divider,
      'compare',
      { frame: compare, divider: split },
      {
        parameters: { width: span },
        on: { change: (value) => show(t(`Divider at ${Math.round(value)}`)) },
      },
    )
    controls.push(cropControl, dividerControl)
    timer = setInterval(() => {
      let frames = 0,
        events = 0
      for (const control of controls) {
        frames += control.frames
        events += control.events
      }
      counters.value = t(`native frames ${frames} · JS events ${events}`)
    }, 250)
  }
  const layout = () => {
    const width = pager.getActualSize().width
    const crop = frame.getActualSize()
    const span = compare.getActualSize().width
    if (!width || !crop.height || !span) return
    const key = [width, crop.width, crop.height, span].join()
    if (key === measured) return
    measured = key
    setTimeout(() => size(width))
    if (!pagerControl) return build(width, crop, span)
    pagerControl.update({ width, tabWidth: width / 4 })
    if (pagerControl.value('x') !== -index * width)
      pagerControl.to('x', -index * width, { animated: false })
    cropControl?.update({ width: crop.width, height: crop.height })
    dividerControl?.update({ width: span })
  }
  const measuredViews = [host, pager, frame, compare]
  for (const view of measuredViews) view.on('layoutChanged', layout)
  disposers.push(() => {
    for (const view of measuredViews) view.off('layoutChanged', layout)
  })
}

onUnmounted(() => {
  if (timer) clearInterval(timer)
  for (const dispose of disposers) dispose()
  for (const control of controls) control.dispose()
  controls.length = 0
})
</script>
<template>
  <StackLayout padding="16" backgroundColor="#F3F5FA">
    <Label
      :text="counters"
      fontSize="14"
      color="#1C2638"
      fontWeight="600"
      automationText="controlled-counters"
    />
    <Label
      :text="latest"
      fontSize="13"
      color="#4A5872"
      marginTop="4"
      textWrap="true"
      automationText="controlled-status"
    />
    <StackLayout @loaded="mount" />
  </StackLayout>
</template>
