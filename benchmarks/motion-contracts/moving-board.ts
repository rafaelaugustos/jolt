import {
  Button,
  Color,
  GridLayout,
  Label,
  StackLayout,
  isAndroid,
} from '@nativescript/core'
import { animateLayout, dropZones, type Animation } from '@rafaelaugusto/jolt'

/** Real native reference for a drop admitted during a parent's layout transition. */
export function movingBoard(host: GridLayout, report: (message: string) => void) {
  const board = new GridLayout()
  board.rows = 'auto,*'
  board.columns = '*,*'
  host.addChild(board)
  const arrange = new Button()
  arrange.text = arrange.automationText = 'Arrange lanes'
  arrange.color = new Color('#ffffff')
  arrange.backgroundColor = new Color('#28445e')
  arrange.colSpan = 2
  board.addChild(arrange)
  const lane = (name: string, col: number, color: string) => {
    const panel = new StackLayout()
    panel.clipToBounds = false
    panel.automationText = name
    panel.row = 1
    panel.col = col
    panel.margin = 5
    panel.padding = 7
    panel.height = 190
    panel.verticalAlignment = 'top'
    panel.backgroundColor = new Color(color)
    const title = new Label()
    title.text = name
    title.color = new Color('white')
    title.marginBottom = 6
    panel.addChild(title)
    board.addChild(panel)
    return panel
  }
  // Draw the source last so its child remains visible across both native lanes.
  const ready = lane('Ready', 1, '#24544e')
  const backlog = lane('Backlog', 0, '#25435b')
  if (isAndroid) {
    // Allow the grabbed child to paint and hit-test outside its lane.
    for (const view of [board, backlog, ready]) {
      view.android.setClipChildren(false)
      view.android.setClipToPadding(false)
    }
    backlog.android.setTranslationZ(1)
  }
  function buildCard(label: string) {
    const card = new Label()
    card.text = 'Build'
    card.automationText = label
    card.height = 105
    card.padding = 8
    card.borderRadius = 10
    card.color = new Color('white')
    card.backgroundColor = new Color('#7060ad')
    return card
  }
  const card = buildCard('Build card')
  backlog.addChild(card)
  let layout: Animation | undefined
  let active = false,
    commit = 0,
    disposed = false
  const drop = dropZones(card, {
    targets: [{ id: 'ready', target: ready }],
    drag: { snap: [0] },
    onStart: () => {
      active = !!layout
      report(active ? 'Caught moving lane' : 'Caught resting lane')
    },
    onDrop: () => {
      if (commit) return
      report(
        'Build to Ready · ' + ++commit + ' · ' + (active ? 'during layout' : 'at rest'),
      )
      // Render the accepted application state, retiring the old card after the input callback.
      setTimeout(() => {
        if (disposed) return
        drop.dispose()
        backlog.removeChild(card)
        ready.addChild(buildCard('Accepted build'))
      }, 0)
    },
  })
  arrange.on('tap', () => {
    const next = animateLayout(
      board,
      () => {
        backlog.marginTop = 44
        ready.marginTop = 24
      },
      { type: 'tween', duration: 1600, ease: 'linear', size: false, enter: false },
    )
    layout = next
    void next.finished.then(() => {
      if (layout === next) layout = undefined
    })
  })
  return {
    dispose() {
      disposed = true
      layout?.stop()
      drop.dispose()
    },
  }
}
