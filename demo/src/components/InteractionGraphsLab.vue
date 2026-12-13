<script setup lang="ts">
import { Color, GridLayout, Label, StackLayout, type EventData } from '@nativescript/core'
import { onUnmounted, ref } from 'nativescript-vue'
import { GestureSurface } from '@rafaelaugusto/jolt/gestures'
import { interaction, type Interaction } from '@rafaelaugusto/jolt/interaction'
import { bottomSheet, dragSnap, press, swipeDismiss } from '../interaction-graphs'
import { usePreviewI18n } from '../showcase/i18n'

defineProps<{ embedded?: boolean; mode?: string }>()
defineEmits<{ back: [] }>()
const { t } = usePreviewI18n()
const counters = ref(t('native frames 0 · JS events 0'))
const latest = ref(t('Drag, press, swipe and pull the sheet.'))
const controls = new Map<string, Interaction>()
let retired = { frames: 0, events: 0 }
let timer: ReturnType<typeof setInterval> | undefined
let restore: ReturnType<typeof setTimeout> | undefined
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
  label.text = t(value)
  label.fontSize = size
  label.color = new Color(color)
  label.textWrap = true
  return label
}
function heading(value: string) {
  const label = text(value, 14)
  label.fontWeight = '600'
  label.marginTop = 14
  label.marginBottom = 6
  return label
}
function report(message: string) {
  latest.value = message
  console.log('JOLT_GRAPH_EVENT', message)
}
function replace(name: string, control: Interaction) {
  const previous = controls.get(name)
  if (previous) {
    retired = {
      frames: retired.frames + previous.frames,
      events: retired.events + previous.events,
    }
    previous.dispose()
  }
  controls.set(name, control)
}

function mount(event: EventData) {
  const host = event.object as StackLayout
  if (mounted) return
  mounted = true
  host.removeChildren()
  const measured = () => host.getActualSize().width

  host.addChild(heading('Drag with snap'))
  const track = box('#DFE5F1', 64, 32)
  const card = new GestureSurface()
  card.width = card.height = 56
  card.borderRadius = 28
  card.margin = 4
  card.horizontalAlignment = 'left'
  card.backgroundColor = new Color('#4168B5')
  card.automationText = 'graph-card'
  track.addChild(card)
  host.addChild(track)

  host.addChild(heading('Press'))
  const button = box('#263345', 52)
  const caption = text('Hold me', 16, '#FFFFFF')
  caption.horizontalAlignment = 'center'
  caption.verticalAlignment = 'middle'
  button.addChild(caption)
  button.automationText = 'graph-button'
  host.addChild(button)

  host.addChild(heading('Swipe to dismiss'))
  const rows = box('#F6D8D5', 56)
  const removed = text('', 14, '#9C3A30')
  removed.horizontalAlignment = 'right'
  removed.verticalAlignment = 'middle'
  removed.marginRight = 16
  rows.addChild(removed)
  host.addChild(rows)

  host.addChild(heading('Sheet'))
  const stage = box('#DFE5F1', 220)
  stage.clipToBounds = true
  const hint = text('Pull the handle up, then drag it down.')
  hint.margin = 16
  const backdrop = box('#0B1220', 220, 0)
  backdrop.isUserInteractionEnabled = false
  const panel = new StackLayout()
  panel.height = 220
  panel.verticalAlignment = 'top'
  panel.borderRadius = 16
  panel.backgroundColor = new Color('#FFFFFF')
  const handle = new GestureSurface()
  handle.height = 40
  handle.automationText = 'graph-handle'
  const grip = box('#B8C1D3', 5, 3)
  grip.width = 44
  grip.horizontalAlignment = 'center'
  grip.verticalAlignment = 'middle'
  handle.addChild(grip)
  const body = text('One graph moves the panel and fades the backdrop.', 14, '#1C2638')
  body.marginLeft = body.marginRight = 16
  panel.addChild(handle)
  panel.addChild(body)
  stage.addChild(hint)
  stage.addChild(backdrop)
  stage.addChild(panel)
  host.addChild(stage)

  const makeRow = () => {
    const row = new GestureSurface()
    row.borderRadius = 16
    row.backgroundColor = new Color('#FFFFFF')
    row.automationText = 'graph-row'
    const label = text('Swipe this row away', 15, '#1C2638')
    label.verticalAlignment = 'middle'
    label.marginLeft = 16
    row.addChild(label)
    if (rows.getChildrenCount() > 1) rows.removeChild(rows.getChildAt(1))
    rows.addChild(row)
    removed.text = ''
    return row
  }
  let row = makeRow()
  const swipe = () => {
    replace(
      'row',
      interaction(
        swipeDismiss,
        'row',
        { row },
        {
          parameters: { width: measured() },
          on: {
            dismiss(value) {
              removed.text = t('Removed')
              report(t(`Row dismissed toward ${Math.round(value)}`))
              restore = setTimeout(() => {
                row = makeRow()
                swipe()
              }, 900)
            },
          },
        },
      ),
    )
  }

  const start = () => {
    if (!measured()) return
    host.off('layoutChanged', start)
    replace(
      'card',
      interaction(dragSnap, 'card', { card }, { parameters: { width: measured() - 64 } }),
    )
    replace('button', interaction(press, 'button', { button }))
    swipe()
    replace(
      'sheet',
      interaction(
        bottomSheet,
        'sheet',
        { panel, handle, backdrop },
        {
          parameters: { height: 220 },
          on: {
            expanded: () => report(t('Sheet expanded')),
            dismiss: (value) => report(t(`Sheet dismissed at ${Math.round(value)}`)),
          },
        },
      ),
    )
    timer = setInterval(() => {
      let frames = retired.frames,
        events = retired.events
      for (const control of controls.values()) {
        frames += control.frames
        events += control.events
      }
      counters.value = t(`native frames ${frames} · JS events ${events}`)
    }, 250)
  }
  host.on('layoutChanged', start)
}

onUnmounted(() => {
  if (timer) clearInterval(timer)
  if (restore) clearTimeout(restore)
  for (const control of controls.values()) control.dispose()
  controls.clear()
})
</script>
<template>
  <StackLayout padding="16" backgroundColor="#F3F5FA">
    <Label
      :text="counters"
      fontSize="14"
      color="#1C2638"
      fontWeight="600"
      automationText="graph-counters"
    />
    <Label :text="latest" fontSize="13" color="#4A5872" marginTop="4" textWrap="true" />
    <StackLayout @loaded="mount" />
  </StackLayout>
</template>
