import { defineComponent, h, onScopeDispose, ref, shallowRef } from '@vue/runtime-core'
import {
  Pressable,
  registerApp,
  Text,
  View,
  type ViewHandle,
} from '@getcortexlabs/nitroui-vue'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/vue'
import { bottomSheet, dragSnap, press, swipeDismiss } from './documents'
import {
  cardSize,
  count,
  ink,
  layouts,
  lime,
  muted,
  page,
  paper,
  sheetHeight,
  surface,
  trackWidth,
} from './scene'

const action = (label: string, onPress: () => void) =>
  h(Pressable, { layout: layouts.restore, onPress, accessibilityLabel: label }, () =>
    h(Text, { color: lime, fontSize: 15, fontWeight: 'semibold' }, () => label),
  )
const label = (text: string) =>
  h(Text, { color: muted, fontSize: 12, fontWeight: 'semibold' }, () =>
    text.toUpperCase(),
  )
const target = () => shallowRef<ViewHandle | null>(null)

registerApp(
  defineComponent(() => {
    const status = ref('Drag, press, swipe or pull the sheet')
    const counter = ref('Native frames: 0 · JS events: 0')
    const rowKey = ref(0)
    const sheetKey = ref(0)
    const retired = { frames: 0, events: 0 }
    const slots = {
      card: target(),
      button: target(),
      row: target(),
      panel: target(),
      handle: target(),
      backdrop: target(),
    }
    const card = useNitroInteraction(
      dragSnap,
      'card',
      { card: slots.card },
      {
        parameters: { width: trackWidth - cardSize },
      },
    )
    const button = useNitroInteraction(
      press,
      'button',
      { button: slots.button },
      {
        parameters: { pressScale: 0.86 },
      },
    )
    const row = useNitroInteraction(
      swipeDismiss,
      'row',
      { row: slots.row },
      {
        parameters: { width: trackWidth },
        on: {
          dismiss: (value) => {
            status.value = value > 0 ? 'Row dismissed right' : 'Row dismissed left'
          },
        },
      },
    )
    const sheet = useNitroInteraction(
      bottomSheet,
      'sheet',
      { panel: slots.panel, handle: slots.handle, backdrop: slots.backdrop },
      {
        parameters: { height: sheetHeight },
        on: {
          expanded: () => (status.value = 'Sheet expanded'),
          dismiss: () => (status.value = 'Sheet dismissed'),
        },
      },
    )
    const timer = setInterval(() => {
      counter.value = count([card.value, button.value, row.value, sheet.value], retired)
    }, 500)
    onScopeDispose(() => clearInterval(timer))
    const retire = (control: typeof row.value) => {
      if (!control) return
      retired.frames += control.frames
      retired.events += control.events
    }
    return () =>
      h(View, { layout: page, style: { background: ink } }, () => [
        h(
          Text,
          { color: lime, fontSize: 13, fontWeight: 'bold' },
          () => 'JOLT · NITROUI VUE',
        ),
        h(
          Text,
          { color: paper, fontSize: 30, fontWeight: 'bold' },
          () => 'Declared once, run natively.',
        ),
        h(Text, { color: paper, fontSize: 14 }, () => counter.value),
        label('Drag with snap'),
        h(
          View,
          {
            layout: layouts.track,
            style: { background: surface, cornerRadius: cardSize / 2 },
          },
          () =>
            h(
              View,
              {
                ref: slots.card,
                layout: layouts.card,
                style: { background: lime, cornerRadius: 18 },
              },
              () =>
                h(
                  Text,
                  {
                    layout: { width: cardSize },
                    textAlign: 'center',
                    color: ink,
                    fontSize: 15,
                    fontWeight: 'bold',
                  },
                  () => 'Snap',
                ),
            ),
        ),
        label('Press'),
        h(
          View,
          {
            ref: slots.button,
            layout: layouts.button,
            style: { background: lime, cornerRadius: 28 },
          },
          () => h(Text, { color: ink, fontSize: 20, fontWeight: 'bold' }, () => 'Hold'),
        ),
        label('Swipe to dismiss'),
        h(
          View,
          {
            key: rowKey.value,
            ref: slots.row,
            layout: layouts.row,
            style: { background: surface, cornerRadius: 16 },
          },
          () => h(Text, { color: paper, fontSize: 17 }, () => 'Swipe me away'),
        ),
        action('Restore row', () => {
          retire(row.value)
          rowKey.value++
        }),
        h(
          View,
          {
            key: sheetKey.value,
            layout: layouts.stage,
            style: { background: '#161b24', cornerRadius: 18 },
          },
          () => [
            h(View, {
              ref: slots.backdrop,
              layout: layouts.backdrop,
              style: { background: '#000000' },
            }),
            h(
              View,
              {
                ref: slots.panel,
                layout: layouts.panel,
                style: { background: '#283246', cornerRadius: 18 },
              },
              () => [
                h(View, { ref: slots.handle, layout: layouts.handle }, () =>
                  h(View, {
                    layout: layouts.grip,
                    style: { background: muted, cornerRadius: 3 },
                  }),
                ),
                h(
                  Text,
                  { color: paper, fontSize: 18, fontWeight: 'bold' },
                  () => 'Sheet',
                ),
                h(
                  Text,
                  { color: muted, fontSize: 13 },
                  () => 'Pull up to expand, flick down to dismiss.',
                ),
              ],
            ),
          ],
        ),
        action('Reset sheet', () => {
          retire(sheet.value)
          sheetKey.value++
        }),
        h(Text, { color: muted, fontSize: 14 }, () => status.value),
      ])
  }),
)
