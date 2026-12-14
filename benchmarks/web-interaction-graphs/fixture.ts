import { createWebRuntime } from '../../src/web/runtime.js'
import { interaction } from '../../src/web/features/interaction.js'
import { drag } from '../../src/web/features/drag.js'
import { gestureRelations } from '../../src/core/gesture-relations.js'
import type {
  WebInteractionGraph,
  WebInteractionOptions,
} from '../../src/web/interaction-graph.js'
import type { MotionDocument } from '../../src/core/description.js'
import tabs from '../../test/fixtures/descriptions/tabs.json' with { type: 'json' }
import cropper from '../../test/fixtures/descriptions/cropper.json' with { type: 'json' }
import divider from '../../test/fixtures/descriptions/divider.json' with { type: 'json' }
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

const months = ['May', 'June', 'July', 'August']
const pagerWidth = element('pager').clientWidth
const clicks: string[] = []
element('track').innerHTML = months
  .map(
    (month) =>
      `<div class="month" style="width:${pagerWidth}px">${month}<button data-month="${month}">Details</button></div>`,
  )
  .join('')
element('indicator').style.width = `${element('pager').clientWidth / 4}px`
element('track').addEventListener('click', (event) => {
  const month = (event.target as HTMLElement).dataset.month
  if (month) clicks.push(month)
})
let index = 0
const status = (text: string) => (element('pager-status').textContent = text)
const show = () => {
  for (const [i, button] of [
    ...element('track').querySelectorAll<HTMLButtonElement>('button'),
  ].entries())
    button.tabIndex = i === index ? 0 : -1
}
function pager(settings: Partial<WebInteractionOptions> = {}) {
  graphs.pager?.dispose()
  graphs.pager = interaction(
    runtime,
    doc(tabs),
    'tabs',
    { pager: element('pager'), track: element('track'), indicator: element('indicator') },
    {
      parameters: { width: pagerWidth, tabWidth: pagerWidth / 4 },
      panFromPress: true,
      accessibility: {
        indicator: { value: 'x', label: 'Month', describe: (_, i) => months[i]! },
      },
      on: {
        change(value) {
          const chosen = Math.round(-value / pagerWidth)
          log.push(`pager change ${chosen}`)
          if ((element('lock') as HTMLInputElement).checked && chosen !== index) {
            graphs.pager!.to('x', -index * pagerWidth)
            status(`Kept ${months[index]}`)
            return
          }
          index = chosen
          status(months[index]!)
          show()
        },
        settle(value) {
          log.push(`pager settle ${Math.round(-value / pagerWidth)}`)
        },
      },
      ...settings,
    },
  )
  return graphs.pager
}
const pagerGraph = pager()
show()
const go = (step: number) => {
  index = Math.max(0, Math.min(3, index + step))
  graphs.pager!.to('x', -index * pagerWidth)
  status(months[index]!)
  show()
}
element('previous').addEventListener('click', () => go(-1))
element('next').addEventListener('click', () => go(1))
const chip = drag(runtime, element('chip'), { axis: 'y', bounds: { top: 0, bottom: 80 } })
let chipRelation = gestureRelations([
  { gesture: pagerGraph.input('swipe'), other: chip, relation: 'waitFor' },
])

const frame = element('frame')
graphs.cropper = interaction(
  runtime,
  doc(cropper),
  'cropper',
  { frame, photo: element('photo'), dot: element('dot') },
  {
    parameters: { width: frame.clientWidth, height: frame.clientHeight },
    on: {
      zoomed: (value) => log.push(`cropper zoomed ${value.toFixed(2)}`),
      turned: (value) => log.push(`cropper turned ${Math.round(value)}`),
    },
  },
)
const compare = element('compare')
graphs.compare = interaction(
  runtime,
  doc(divider),
  'compare',
  { frame: compare, divider: element('divider') },
  {
    parameters: { width: compare.clientWidth },
    on: {
      change: (value) => log.push(`divider change ${Math.round(value)}`),
      settle: (value) => log.push(`divider settle ${Math.round(value)}`),
    },
  },
)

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
  velocity: (graph: string, name: string) => graphs[graph]!.velocity(name),
  to: (graph: string, name: string, target: number) => graphs[graph]!.to(name, target),
  pagerWidth,
  clicks,
  index: () => index,
  chipY: () => chip.position.y,
  repager(settings: Partial<WebInteractionOptions>) {
    chipRelation.dispose()
    const next = pager(settings)
    next.to('x', -index * pagerWidth, { animated: false })
    chipRelation = gestureRelations([
      { gesture: next.input('swipe'), other: chip, relation: 'waitFor' },
    ])
  },
}
;(window as unknown as { demo: typeof demo }).demo = demo
export type Demo = typeof demo
