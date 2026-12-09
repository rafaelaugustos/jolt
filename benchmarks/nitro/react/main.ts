import { createElement as h, useMemo, useState } from 'react'
import { registerApp, TapGestureRecognizer, Text, View } from 'nitro-ui-renderer'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/react'
import {
  button,
  ink,
  mint,
  page,
  paper,
  pulse,
  tile,
  track,
  trackColor,
  travel,
} from './scene'

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  const tap = useMemo(() => new TapGestureRecognizer(), [])
  tap.onTap = onPress
  return h(
    View,
    {
      layout: button,
      style: { background: ink, cornerRadius: 14 },
      gestureRecognizers: [tap],
    },
    h(Text, { color: paper, fontSize: 17, fontWeight: 'semibold' }, label),
  )
}

function App() {
  const { ref, motion } = useNitroMotion()
  const [shown, setShown] = useState(true)
  return h(
    View,
    { layout: page, style: { background: paper } },
    h(Text, { color: ink, fontSize: 17 }, 'Jolt  /  NitroUI React'),
    h(Text, { color: ink, fontSize: 36, fontWeight: 'bold' }, 'Spring relay'),
    h(
      Text,
      { color: ink, fontSize: 17 },
      'Send the tile right, then catch it on the way back.',
    ),
    h(
      View,
      { layout: track, style: { background: trackColor, cornerRadius: 20 } },
      shown
        ? h(
            View,
            { ref, layout: tile, style: { background: '#387448', cornerRadius: 18 } },
            h(View, {
              layout: { width: 14, height: 14, margin: 12 },
              style: { background: mint, cornerRadius: 7 },
            }),
          )
        : null,
    ),
    h(Action, {
      label: 'Send right',
      onPress: () => {
        if (motion.current) {
          pulse(motion.current)
          travel(motion.current, true)
        }
      },
    }),
    h(Action, {
      label: 'Catch left',
      onPress: () => {
        if (motion.current) travel(motion.current, false)
      },
    }),
    h(Action, {
      label: shown ? 'Remove tile' : 'Restore tile',
      onPress: () => setShown(!shown),
    }),
  )
}
registerApp(App)
