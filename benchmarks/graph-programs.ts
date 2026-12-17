// Build with --env.graphPrograms. The first call has a closed document and
// fixed parameters. The second reads its document at runtime for comparison.
import {
  Application,
  Color,
  GridLayout,
  Label,
  Page,
  StackLayout,
  knownFolders,
} from '@nativescript/core'
import { interaction, type MotionDocument } from '@rafaelaugusto/jolt/interaction'
import { interaction as runtime } from '../dist/interaction/index.js'
import documentJson from '../test/fixtures/descriptions/drag-snap.json'
import { configure } from '../dist/index.js'
import { GestureSurface } from '@rafaelaugusto/jolt/gestures'

const spec = {
  version: 1,
  parameters: { width: null },
  interactions: {
    card: {
      inputs: { pan: { kind: 'pan', target: 'card', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          bounds: [0, { param: 'width' }],
          rubberband: 0.55,
          release: {
            snap: [0, { param: 'width', scale: 0.5 }, { param: 'width' }],
            friction: 0.998,
            spring: 'snappy',
          },
        },
      },
      bindings: [{ target: 'card', property: 'x', value: 'x' }],
    },
  },
} as const
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
function create() {
  configure({ reducedMotion: 'never' })
  const page = new Page()
  page.actionBarHidden = true
  page.backgroundColor = new Color('#0f172a')
  const stack = new StackLayout()
  stack.padding = 28
  stack.verticalAlignment = 'middle'
  page.content = stack
  function label(title: string, size: number, color = '#f8fafc') {
    const text = new Label()
    text.text = title
    text.textWrap = true
    text.fontSize = size
    text.color = new Color(color)
    text.marginBottom = 12
    stack.addChild(text)
    return text
  }
  label('Jolt   /   Interaction graphs', 21)
  label('One spring, two build paths', 15, '#bacbe2')
  function lane(name: string, color: string) {
    label(name, 16, color)
    const grid = new GridLayout()
    grid.backgroundColor = new Color('#1e293b')
    grid.height = 76
    grid.borderRadius = 16
    grid.marginBottom = 24
    const card = new GestureSurface()
    card.backgroundColor = new Color(color)
    card.horizontalAlignment = 'left'
    card.height = 60
    card.width = 42
    card.borderRadius = 13
    grid.addChild(card)
    stack.addChild(grid)
    return card
  }
  const top = lane('Packed by webpack', '#5eead4')
  const bottom = lane('Built in the app', '#fbbf24')
  const status = label('Ready', 14)
  const save = (report: object) => {
    console.log('JOLT_GRAPHS ' + JSON.stringify(report))
    knownFolders
      .documents()
      .getFile('jolt-graph-programs.json')
      .writeTextSync(JSON.stringify(report))
  }
  async function run() {
    const packed = interaction(
      spec,
      'card',
      { card: top },
      { parameters: { width: 240 } },
    )
    const live = runtime(
      documentJson as unknown as MotionDocument,
      'card',
      { card: bottom },
      { parameters: { width: 240 } },
    )
    const runs = []
    for (const target of [240, 0, 120, 240, 0]) {
      status.text = 'Moving to ' + target + '   ·   native spring'
      live.to('x', target, { velocity: target ? -400 : 400 })
      packed.to('x', target, { velocity: target ? -400 : 400 })
      await wait(1150)
      runs.push([target, packed.value('x'), live.value('x')])
    }
    const frames = [packed.frames, live.frames],
      events = [packed.events, live.events]
    const pass =
      runs.every(([target, a, b]) => target === a && a === b) &&
      frames.every((n) => n > 0) &&
      events.every((n) => n === 0)
    status.text = pass ? '5 matching stops   ·   0 JS events' : 'Check graph results'
    save({ runs, frames, events, pass })
    packed.dispose()
    live.dispose()
  }
  page.once('loaded', () =>
    setTimeout(
      () =>
        run().catch((error) => {
          status.text = String(error)
          save({ error: String(error) })
        }),
      1200,
    ),
  )
  return page
}
Application.run({ create })
