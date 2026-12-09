import {
  defineComponent,
  h,
  markRaw,
  onScopeDispose,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from '@vue/runtime-core'
import {
  Pressable,
  registerApp,
  Text,
  useSafeAreaInsets,
  View,
  type FontAsset,
  type ViewHandle,
} from '@getcortexlabs/nitroui-vue'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/vue'
import display from './fonts/ArchivoBlack-Regular.ttf'
import mono from './fonts/SpaceMono-Regular.ttf'
import { Press } from './press'
import { scene } from './scene'
import type { Piece } from './artwork'

const Moving = defineComponent({
  props: {
    item: { type: Object as PropType<Piece>, required: true },
    press: { type: Object as PropType<Press>, required: true },
    reduced: Boolean,
  },
  setup(props) {
    const target = shallowRef<ViewHandle | null>(null)
    const motion = useNitroMotion(target, {
      reducedMotion: props.reduced ? 'always' : 'user',
    })
    watch(
      motion,
      (owner, old) => props.press.mounted(props.item.motion!, owner, old ?? undefined),
      { flush: 'sync' },
    )
    onScopeDispose(() => {
      if (motion.value) props.press.mounted(props.item.motion!, null, motion.value)
    })
    return () =>
      h(View, { ref: target, layout: props.item.layout, style: props.item.style }, () =>
        children(props.item, props.press),
      )
  },
})
function children(item: Piece, press: Press): VNode[] {
  return (item.children ?? []).map((piece, i) => draw(piece, press, i))
}
function draw(item: Piece, press: Press, index: number): VNode {
  const key = item.key ?? item.motion ?? index
  if (item.type) {
    const t = item.type
    const font = t.face === 'display' ? display : t.face === 'mono' ? mono : undefined
    return h(
      Text,
      {
        key,
        layout: item.layout,
        fontSize: t.size,
        color: t.color,
        font: font as FontAsset | undefined,
        fontWeight: t.bold ? 'semibold' : 'regular',
      },
      () => t.text,
    )
  }
  if (item.motion)
    return h(Moving, {
      key: String(key) + ':' + press.state.reduced,
      item,
      press,
      reduced: press.state.reduced,
    })
  if (item.command)
    return h(
      Pressable,
      {
        key,
        layout: item.layout,
        style: item.style,
        accessibilityLabel: item.label,
        onPress: () => press.act(item.command!),
      },
      () => children(item, press),
    )
  return h(View, { key, layout: item.layout, style: item.style }, () =>
    children(item, press),
  )
}
registerApp(
  defineComponent(() => {
    const press = markRaw(new Press())
    const state = shallowRef(press.state)
    const off = press.subscribe(() => {
      state.value = press.state
    })
    const safe = useSafeAreaInsets()
    onScopeDispose(() => {
      off()
      press.dispose()
    })
    return () => draw(scene(state.value, safe.value), press, 0)
  }),
)
