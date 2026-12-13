import {
  createApp,
  defineComponent,
  h,
  ref,
  shallowRef,
  Transition,
  onMounted,
} from 'vue'
import { useWebMotion } from '@rafaelaugusto/jolt/web/vue'
import { sequence, type WebMotionValue } from '@rafaelaugusto/jolt/web'
import { timeline } from '@rafaelaugusto/jolt/web/timeline'
import { gestures as webGestures } from '@rafaelaugusto/jolt/web/gestures'
import {
  motionValue,
  springValue,
  bind,
  playbackProgress,
} from '@rafaelaugusto/jolt/web/values'
import { drawPath } from '@rafaelaugusto/jolt/web/stroke'
import { motionStates } from '@rafaelaugusto/jolt/web/states'
import { decay } from '@rafaelaugusto/jolt/web/physics'
import { press } from '@rafaelaugusto/jolt/web/press'
import { animateLayout, animateSize } from '@rafaelaugusto/jolt/web/layout'

createApp(
  defineComponent({
    setup() {
      const target = shallowRef<HTMLElement | null>(null),
        shown = ref(true)
      const motion = useWebMotion(target, {
        initial: { opacity: 0 },
        enter: { keyframes: { opacity: 1 }, transition: { duration: 120 } },
        leave: { keyframes: { opacity: 0 }, transition: { duration: 300 } },
      })
      let input: WebMotionValue
      let orchestrate: () => Promise<boolean>
      motion.use((scope, element) => {
        const inputSurface = document.createElement('div')
        inputSurface.style.cssText = 'width:120px;height:40px'
        element.parentElement!.append(inputSurface)
        scope.add(() => inputSurface.remove())
        const gestures = webGestures(scope, inputSurface, { pan: true, pinch: true })
        gestures.jumpTo({ x: 10 })
        element.dataset.gestureReady = String(gestures.position.x === 10)
        input = motionValue(scope, 0)
        const follower = springValue(scope, input)
        bind(scope, element, { x: follower })
        scope.observeGeometry(element)
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        const path = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement
        path.setAttribute('d', 'M0 0L100 50')
        path.setAttribute('stroke', 'red')
        svg.append(path)
        element.append(svg)
        const drawing = drawPath(scope, path, { progress: 0 })
        scope.add(() => svg.remove())
        const states = motionStates(
          scope,
          { card: element },
          { ready: { card: { rotate: 0 } }, working: { card: { rotate: 10 } } },
          { transition: { duration: 40 } },
        )
        orchestrate = async () => {
          const animation = scope.animate(input, [55, 80], { duration: 60 })
          const progress = playbackProgress(scope, animation)
          const steps = sequence(scope, [
            () => animation,
            () => decay(scope, element, { y: 100 }, { snap: [0] }),
          ])
          const scene = timeline(scope, [
            {
              at: 0,
              run: () => scope.animate(element, { opacity: 1 }, { duration: 60 }),
            },
          ])
          scene.pause()
          scene.play()
          const done = await Promise.all([
            steps.finished,
            scene.finished,
            states.to('working').finished,
            drawing.animate(1, { duration: 60 }).finished,
          ])
          await states.to('ready').finished
          return done.every(Boolean) && progress.get() === 1
        }
      })
      onMounted(() => {
        motion.set({ scale: 1.1 })
        press(motion.scope(), target.value!)
      })
      return () =>
        h('main', [
          h(
            'button',
            {
              id: 'orchestration',
              async onClick() {
                document.querySelector('#orchestration-status')!.textContent = String(
                  await orchestrate(),
                )
              },
            },
            'Orchestration',
          ),
          h('output', { id: 'orchestration-status' }),
          h('button', { id: 'continuous', onClick: () => input.set(55) }, 'Continuous'),
          h(
            'button',
            { id: 'toggle', onClick: () => (shown.value = !shown.value) },
            'Toggle',
          ),
          h(
            'button',
            {
              id: 'visual',
              async onClick() {
                const paint = motion.animate(
                  { backgroundColor: '#0f0', borderRadius: '20px 8px' },
                  { duration: 60 },
                )
                const size = animateSize(
                  motion.scope(),
                  target.value!,
                  { width: 220, height: 120 },
                  { duration: 80 },
                )
                const done = await Promise.all([paint.finished, size.finished])
                const layout = await animateLayout(
                  motion.scope(),
                  target.value!,
                  () => {
                    target.value!.textContent = 'Resized and recolored'
                  },
                  { duration: 40 },
                ).finished
                document.querySelector('#visual-status')!.textContent = String(
                  done.every(Boolean) && layout,
                )
              },
            },
            'Visual motion',
          ),
          h(
            Transition,
            {
              ...motion.transition,
              appear: true,
              onAfterEnter: () =>
                (document.querySelector('#status')!.textContent = 'entered'),
              onAfterLeave: () =>
                (document.querySelector('#status')!.textContent = 'left'),
            },
            {
              default: () =>
                shown.value
                  ? h(
                      'button',
                      {
                        id: 'card',
                        ref: target,
                        style: 'width:180px;height:100px;margin:80px',
                      },
                      'Press',
                    )
                  : null,
            },
          ),
        ])
    },
  }),
).mount('#app')
