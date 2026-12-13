import { createWebRuntime } from '../../src/web/runtime.js'
import { interaction } from '../../src/web/features/interaction.js'
import type { WebInteractionGraph } from '../../src/web/interaction-graph.js'
import type { MotionDocument } from '../../src/core/description.js'
import dragSnap from '../../test/fixtures/descriptions/drag-snap.json' with { type: 'json' }
import press from '../../test/fixtures/descriptions/press.json' with { type: 'json' }
import bottomSheet from '../../test/fixtures/descriptions/bottom-sheet.json' with { type: 'json' }
import swipeDismiss from '../../test/fixtures/descriptions/swipe-dismiss.json' with { type: 'json' }

const doc = (value: unknown) => value as MotionDocument
const element = (id: string) => document.getElementById(id)!
const runtime = createWebRuntime(document, { reducedMotion: 'never' })
const log: string[] = []
let rowGraph: WebInteractionGraph | undefined
const graphs: Record<string, WebInteractionGraph> = {}
const retired = { frames: 0, events: 0 }

function swipe() {
  if (rowGraph) {
    retired.frames += rowGraph.frames
    retired.events += rowGraph.events
    rowGraph.dispose()
  }
  rowGraph = interaction(
    runtime,
    doc(swipeDismiss),
    'row',
    { row: element('row') },
    {
      parameters: { width: element('row').offsetWidth },
      on: {
        dismiss(value) {
          log.push(`row dismiss ${Math.round(value)}`)
          element('removed').textContent = 'Removed'
          setTimeout(() => {
            element('removed').textContent = ''
            swipe()
          }, 900)
        },
      },
    },
  )
  graphs.row = rowGraph
}

graphs.card = interaction(
  runtime,
  doc(dragSnap),
  'card',
  { card: element('card') },
  {
    parameters: { width: element('card').parentElement!.clientWidth - 76 },
  },
)
graphs.button = interaction(runtime, doc(press), 'button', { button: element('button') })
graphs.sheet = interaction(
  runtime,
  doc(bottomSheet),
  'sheet',
  { panel: element('panel'), handle: element('handle'), backdrop: element('backdrop') },
  {
    parameters: { height: element('stage').clientHeight },
    on: {
      expanded: () => {
        log.push('sheet expanded')
        element('sheet-status').textContent = 'Expanded'
      },
      dismiss: (value) => {
        log.push(`sheet dismiss ${Math.round(value)}`)
        element('sheet-status').textContent = 'Dismissed'
      },
    },
  },
)
swipe()

const totals = () => {
  let frames = retired.frames,
    events = retired.events
  for (const graph of Object.values(graphs)) {
    frames += graph.frames
    events += graph.events
  }
  return { frames, events }
}
setInterval(() => {
  const { frames, events } = totals()
  element('counters').textContent = `frames ${frames} · events ${events}`
}, 250)

const demo = {
  log,
  totals,
  value: (graph: string, name: string) => graphs[graph]!.value(name),
  frames: (graph: string) => graphs[graph]!.frames,
  events: (graph: string) => graphs[graph]!.events,
  pause: (graph: string) => graphs[graph]!.pause(),
  play: (graph: string) => graphs[graph]!.play(),
}
;(window as unknown as { demo: typeof demo }).demo = demo
export type Demo = typeof demo
