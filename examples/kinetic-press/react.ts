import {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactElement,
} from 'react'
import {
  registerApp,
  TapGestureRecognizer,
  Text,
  useSafeAreaInsets,
  View,
} from 'nitro-ui-renderer'
import type { View as NativeView } from 'nitro-ui-renderer/hybrids'
import type { NitroMotion } from '@rafaelaugusto/jolt-nitro'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/react'
import display from './fonts/ArchivoBlack-Regular.ttf'
import mono from './fonts/SpaceMono-Regular.ttf'
import { Press } from './press'
import { scene } from './scene'
import type { Piece } from './artwork'

interface Props {
  item: Piece
  press: Press
}
function children({ item, press }: Props) {
  return item.children?.map((piece, i) =>
    h(Cell, { key: piece.key ?? piece.motion ?? i, item: piece, press }),
  )
}
function Moving(props: Props) {
  const { item, press } = props
  const binding = useNitroMotion({
    reducedMotion: press.state.reduced ? 'always' : 'user',
  })
  const previous = useRef<NitroMotion | null>(null)
  const set = useCallback(
    (view: NativeView | null) => {
      const old = previous.current
      binding.ref(view)
      const owner = binding.motion.current
      previous.current = owner
      press.mounted(item.motion!, owner, old ?? undefined)
    },
    [binding.ref, binding.motion, item.motion, press],
  )
  return h(View, { ref: set, layout: item.layout, style: item.style }, children(props))
}
function Action(props: Props) {
  const { item, press } = props
  const tap = useMemo(() => new TapGestureRecognizer(), [])
  tap.onTap = () => press.act(item.command!)
  return h(
    View,
    { layout: item.layout, style: item.style, gestureRecognizers: [tap] },
    children(props),
  )
}
function Cell(props: Props): ReactElement {
  const { item } = props
  if (item.type) {
    const t = item.type
    return h(
      Text,
      {
        layout: item.layout,
        fontSize: t.size,
        color: t.color,
        font: t.face === 'display' ? display : t.face === 'mono' ? mono : undefined,
        fontWeight: t.bold ? 'semibold' : 'regular',
      },
      t.text,
    )
  }
  if (item.motion) return h(Moving, props)
  if (item.command) return h(Action, props)
  return h(View, { layout: item.layout, style: item.style }, children(props))
}
function App() {
  const press = useMemo(() => new Press(), [])
  const state = useSyncExternalStore(press.subscribe, press.snapshot)
  const safe = useSafeAreaInsets()
  useEffect(() => () => press.dispose(), [press])
  const item = scene(state, safe)
  return h(Cell, { key: item.key, item, press })
}
registerApp(App)
