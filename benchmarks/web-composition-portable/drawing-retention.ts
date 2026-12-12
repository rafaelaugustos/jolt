import { createApp, defineComponent, h, KeepAlive, nextTick, ref, shallowRef } from 'vue'
import { useWebMotion } from '../../src/web/vue/index.js'
import type { Drawing, DrawingOptions, WebRuntime } from '../../src/web/public.js'
import { drawBatch } from '../../src/web/entries/shapes.js'

export function drawingOptions(
  unload: DrawingOptions['unload'] = 'pause',
): DrawingOptions {
  return {
    unload,
    viewBox: [0, 0, 360, 180],
    styles: { bars: { fill: '#63e3c2', strokeWidth: 0 } },
    items: [45, 95, 135].map((height, i) => ({
      id: `bar-${i}`,
      style: 'bars',
      kind: 'rect',
      x: 35 + i * 105,
      y: 170 - height,
      width: 65,
      height,
    })),
  }
}

export function mountDrawingRetention(runtime: WebRuntime) {
  const visible = ref(true)
  let drawing: Drawing,
    target: HTMLElement,
    created = 0,
    disposed = 0
  let revision = 0,
    mounted = true
  const originals: Element[] = []
  const report = () => {
    document.querySelector('#batch-status')!.textContent =
      `Created: ${created} · Disposed: ${disposed} · ${!mounted ? 'Unmounted' : visible.value ? 'Visible' : 'Cached'} · Revision: ${revision}`
  }
  const Child = defineComponent({
    setup() {
      const element = shallowRef<HTMLElement | null>(null)
      const motion = useWebMotion(element, { runtime })
      motion.resource((_scope, host) => {
        target = host
        drawing = drawBatch(runtime, host, drawingOptions())
        created++
        originals.push(...host.querySelectorAll('path'))
        const dispose = drawing.dispose.bind(drawing)
        drawing.dispose = () => {
          if (!drawing.disposed) disposed++
          dispose()
          report()
        }
        report()
        return drawing
      })
      return () =>
        h('div', { ref: element, id: 'batch-host', style: 'width:100%;height:220px' })
    },
  })
  const app = createApp({
    render: () =>
      h(KeepAlive, null, {
        default: () =>
          visible.value ? h(Child) : h('p', 'Chart cached — its drawing is retained.'),
      }),
  })
  app.mount('#batch-stage')
  const api = {
    get drawing() {
      return drawing
    },
    get target() {
      return target
    },
    originals,
    async toggle() {
      visible.value = !visible.value
      await nextTick()
      report()
    },
    update() {
      revision++
      drawing.set({ styles: { bars: { fill: '#ffc572', strokeWidth: 0 } } })
      drawing.update([
        {
          id: 'bar-0',
          style: 'bars',
          kind: 'rect',
          x: 35,
          y: 40,
          width: 65,
          height: 130,
        },
      ])
      report()
    },
    unmount() {
      app.unmount()
      mounted = false
      report()
    },
    counts: () => ({ created, disposed }),
  }
  for (const [label, action] of [
    ['Cache / restore chart', api.toggle],
    ['Update chart', api.update],
    ['Unmount chart', api.unmount],
  ] as const) {
    const button = document.createElement('button')
    button.textContent = label
    button.onclick = () => {
      void action()
    }
    document.querySelector('#batch-controls')!.append(button)
  }
  report()
  return api
}
