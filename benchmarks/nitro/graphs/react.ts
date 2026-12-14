import { createElement as h, useEffect, useMemo, useRef, useState } from 'react'
import { registerApp, TapGestureRecognizer, Text, View } from 'nitro-ui-renderer'
import { useNitroInteraction } from '@rafaelaugusto/jolt-nitro/react'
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

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  const tap = useMemo(() => new TapGestureRecognizer(), [])
  tap.onTap = onPress
  return h(
    View,
    { layout: layouts.restore, gestureRecognizers: [tap] },
    h(Text, { color: lime, fontSize: 15, fontWeight: 'semibold' }, label),
  )
}

const label = (text: string) =>
  h(Text, { color: muted, fontSize: 12, fontWeight: 'semibold' }, text.toUpperCase())

function App() {
  const [status, setStatus] = useState('Drag, press, swipe or pull the sheet')
  const [counter, setCounter] = useState('Native frames: 0 · JS events: 0')
  const [rowKey, setRowKey] = useState(0)
  const [sheetKey, setSheetKey] = useState(0)
  const retired = useRef({ frames: 0, events: 0 })
  const card = useNitroInteraction(dragSnap, 'card', {
    parameters: { width: trackWidth - cardSize },
  })
  const button = useNitroInteraction(press, 'button', {
    parameters: { pressScale: 0.86 },
  })
  const row = useNitroInteraction(swipeDismiss, 'row', {
    parameters: { width: trackWidth },
    on: {
      dismiss: (value) =>
        setStatus(value > 0 ? 'Row dismissed right' : 'Row dismissed left'),
    },
  })
  const sheet = useNitroInteraction(bottomSheet, 'sheet', {
    parameters: { height: sheetHeight },
    on: {
      expanded: () => setStatus('Sheet expanded'),
      dismiss: () => setStatus('Sheet dismissed'),
    },
  })
  const all = [card, button, row, sheet]
  useEffect(() => {
    const timer = setInterval(
      () =>
        setCounter(
          count(
            all.map((each) => each.interaction.current),
            retired.current,
          ),
        ),
      500,
    )
    return () => clearInterval(timer)
  })
  const retire = (owner: typeof row) => {
    const control = owner.interaction.current
    if (!control) return
    retired.current.frames += control.frames
    retired.current.events += control.events
  }
  return h(
    View,
    { layout: page, style: { background: ink } },
    h(Text, { color: lime, fontSize: 13, fontWeight: 'bold' }, 'JOLT · NITROUI REACT'),
    h(
      Text,
      { color: paper, fontSize: 30, fontWeight: 'bold' },
      'Declared once, run natively.',
    ),
    h(Text, { color: paper, fontSize: 14 }, counter),
    label('Drag with snap'),
    h(
      View,
      {
        layout: layouts.track,
        style: { background: surface, cornerRadius: cardSize / 2 },
      },
      h(
        View,
        {
          ref: card.ref('card'),
          layout: layouts.card,
          style: { background: lime, cornerRadius: 18 },
        },
        h(
          Text,
          {
            layout: { width: cardSize },
            textAlign: 'center',
            color: ink,
            fontSize: 15,
            fontWeight: 'bold',
          },
          'Snap',
        ),
      ),
    ),
    label('Press'),
    h(
      View,
      {
        ref: button.ref('button'),
        layout: layouts.button,
        style: { background: lime, cornerRadius: 28 },
      },
      h(Text, { color: ink, fontSize: 20, fontWeight: 'bold' }, 'Hold'),
    ),
    label('Swipe to dismiss'),
    h(
      View,
      {
        key: rowKey,
        ref: row.ref('row'),
        layout: layouts.row,
        style: { background: surface, cornerRadius: 16 },
      },
      h(Text, { color: paper, fontSize: 17 }, 'Swipe me away'),
    ),
    h(Action, {
      label: 'Restore row',
      onPress: () => {
        retire(row)
        setRowKey(rowKey + 1)
      },
    }),
    h(
      View,
      {
        key: sheetKey,
        layout: layouts.stage,
        style: { background: '#161b24', cornerRadius: 18 },
      },
      h(View, {
        ref: sheet.ref('backdrop'),
        layout: layouts.backdrop,
        style: { background: '#000000' },
      }),
      h(
        View,
        {
          ref: sheet.ref('panel'),
          layout: layouts.panel,
          style: { background: '#283246', cornerRadius: 18 },
        },
        h(
          View,
          { ref: sheet.ref('handle'), layout: layouts.handle },
          h(View, {
            layout: layouts.grip,
            style: { background: muted, cornerRadius: 3 },
          }),
        ),
        h(Text, { color: paper, fontSize: 18, fontWeight: 'bold' }, 'Sheet'),
        h(
          Text,
          { color: muted, fontSize: 13 },
          'Pull up to expand, flick down to dismiss.',
        ),
      ),
    ),
    h(Action, {
      label: 'Reset sheet',
      onPress: () => {
        retire(sheet)
        setSheetKey(sheetKey + 1)
      },
    }),
    h(Text, { color: muted, fontSize: 14 }, status),
  )
}
registerApp(App)
