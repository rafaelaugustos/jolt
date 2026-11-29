import {
  Application,
  Button,
  Color,
  File,
  GridLayout,
  Label,
  Page,
  StackLayout,
  isAndroid,
  knownFolders,
} from '@nativescript/core'
import { drawBatch, type Drawing } from '@rafaelaugusto/jolt/shapes'

export function runDrawingRetention() {
  Application.run({
    create: () => {
      const page = new Page(),
        root = new StackLayout(),
        slot = new GridLayout(),
        host = new GridLayout()
      page.actionBarHidden = true
      page.backgroundColor = new Color('#10111c')
      root.padding = 24
      page.content = root
      function label(text: string, size: number) {
        const node = new Label()
        node.text = text
        node.fontSize = size
        node.color = new Color('#edf0ff')
        node.textWrap = true
        node.marginBottom = 12
        root.addChild(node)
        return node
      }
      label('JOLT / RETAINED DRAWING', 13)
      label('Always in the picture', 30)
      label(
        'Cache the chart, edit it, then bring it back. Its drawing keeps the latest data.',
        16,
      )
      slot.height = host.height = 200
      slot.backgroundColor = new Color('#191c2d')
      slot.marginBottom = 16
      host.automationText = 'Drawing surface'
      slot.addChild(host)
      root.addChild(slot)
      const status = label('Preparing drawing', 16)
      status.automationText = 'Drawing status'
      let drawing: Drawing | undefined,
        cached = false,
        paused = false,
        revision = 0
      let created = 0,
        disposed = 0,
        loads = 0,
        unloads = 0
      const events: object[] = []
      const nativeCount = () =>
        isAndroid
          ? org.rafaelaugusto.jolt.BatchDrawing.liveCount()
          : JoltBatchDrawing.liveCount()
      function report(event: string) {
        const snapshot = drawing?.snapshot()
        const painters = nativeCount()
        status.text = `${drawing?.disposed ? 'Disposed' : cached ? 'Cached' : paused ? 'Paused' : 'Visible'} · revision ${revision}\nCreated ${created} · disposed ${disposed}\nItems ${snapshot?.items ?? 0} · native surfaces ${painters}`
        events.push({
          event,
          cached,
          paused,
          revision,
          created,
          disposed,
          loads,
          unloads,
          painters,
          loaded: host.isLoaded,
          suspended: drawing?.suspended,
          ...snapshot,
        })
        File.fromPath(
          knownFolders.documents().path + '/drawing-retention.json',
        ).writeTextSync(JSON.stringify(events, null, 2))
      }
      host.on('loaded', () => {
        loads++
        if (!drawing) {
          drawing = drawBatch(host, {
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
          })
          created++
        }
        setTimeout(() => report('loaded'), 50)
      })
      host.on('unloaded', () => {
        unloads++
        setTimeout(() => report('unloaded'), 50)
      })
      function button(text: string, action: () => void) {
        const node = new Button()
        node.text = node.automationText = text
        node.color = new Color('#edf0ff')
        node.backgroundColor = new Color('#303650')
        node.marginBottom = 8
        node.height = 46
        node.on('tap', () => {
          try {
            action()
            report(text)
          } catch (error) {
            events.push({ error: String(error) })
            report('error')
            status.text = 'Error: ' + String(error)
          }
        })
        root.addChild(node)
      }
      button('Cache / restore', () => {
        if (!drawing || drawing.disposed) return
        cached = !cached
        if (cached) slot.removeChild(host)
        else slot.addChild(host)
      })
      button('Update drawing', () => {
        if (!drawing || drawing.disposed) return
        revision++
        drawing.set({
          styles: {
            bars: { fill: revision % 2 ? '#ffc572' : '#b9a7ff', strokeWidth: 0 },
          },
        })
        drawing.update([
          {
            id: 'bar-0',
            style: 'bars',
            kind: 'rect',
            x: 35,
            y: revision % 2 ? 40 : 105,
            width: 65,
            height: revision % 2 ? 130 : 65,
          },
        ])
      })
      button('Pause / resume', () => {
        if (!drawing || drawing.disposed) return
        paused = !paused
        if (paused) drawing.suspend()
        else drawing.resume()
      })
      button('Dispose drawing', () => {
        if (drawing && !drawing.disposed) disposed++
        drawing?.dispose()
        drawing?.dispose()
      })
      page.once('unloaded', () => drawing?.dispose())
      return page
    },
  })
}
