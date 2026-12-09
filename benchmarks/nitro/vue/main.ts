import { defineComponent, h, ref, shallowRef } from '@vue/runtime-core'
import {
  Pressable,
  registerApp,
  Text,
  View,
  type ViewHandle,
} from '@getcortexlabs/nitroui-vue'
import { useNitroMotion } from '@rafaelaugusto/jolt-nitro/vue'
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

const action = (label: string, onPress: () => void) =>
  h(
    Pressable,
    {
      layout: button,
      style: { background: ink, cornerRadius: 14 },
      onPress,
      accessibilityLabel: label,
    },
    () => h(Text, { color: paper, fontSize: 17, fontWeight: 'semibold' }, () => label),
  )

registerApp(
  defineComponent(() => {
    const target = shallowRef<ViewHandle | null>(null)
    const motion = useNitroMotion(target)
    const shown = ref(true)
    return () =>
      h(View, { layout: page, style: { background: paper } }, () => [
        h(Text, { color: ink, fontSize: 17 }, () => 'Jolt  /  NitroUI Vue'),
        h(Text, { color: ink, fontSize: 36, fontWeight: 'bold' }, () => 'Spring relay'),
        h(
          Text,
          { color: ink, fontSize: 17 },
          () => 'Send the tile right, then catch it on the way back.',
        ),
        h(
          View,
          { layout: track, style: { background: trackColor, cornerRadius: 20 } },
          () =>
            shown.value
              ? h(
                  View,
                  {
                    ref: target,
                    layout: tile,
                    style: { background: '#387448', cornerRadius: 18 },
                  },
                  () =>
                    h(View, {
                      layout: { width: 14, height: 14, margin: 12 },
                      style: { background: mint, cornerRadius: 7 },
                    }),
                )
              : null,
        ),
        action('Send right', () => {
          if (motion.value) {
            pulse(motion.value)
            travel(motion.value, true)
          }
        }),
        action('Catch left', () => {
          if (motion.value) travel(motion.value, false)
        }),
        action(shown.value ? 'Remove tile' : 'Restore tile', () => {
          shown.value = !shown.value
        }),
      ])
  }),
)
