import {
  absolute,
  artwork,
  box,
  ink,
  paper,
  prints,
  shape,
  type Command,
  type Layout,
  type Piece,
} from './artwork'
import type { State } from './press'

const pink = '#F8734E'
const soft = '#CFCCBE'
const mid = '#626359'
const center: Layout = { alignItems: 'center', justifyContent: 'center' }
const row: Layout = { flexDirection: 'row', alignItems: 'center' }
const spread: Layout = { ...row, justifyContent: 'space-between' }
const fill: Layout = { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }
const type = (
  text: string,
  size: number,
  color = ink,
  face: 'display' | 'mono' | 'body' = 'body',
  layout: Layout = {},
  bold = false,
): Piece => ({
  layout,
  type: { text, size, color, face, bold },
})
const rule = (color: string) => box({ height: 1, flexShrink: 0 }, { background: color })
const serial = (i: number) => String(i + 1).padStart(2, '0')
function logo(size: number, color: string, moving = false) {
  const width = size * 0.74
  return box(
    { width: size, height: size },
    {},
    [0, 1, 2].map((i) =>
      box(
        absolute(size * 0.1, size * (0.18 + i * 0.22), width, size * 0.19),
        {},
        [
          box(
            { flexGrow: 1 },
            { background: color, cornerRadius: size * 0.035, rotate: -18 },
          ),
        ],
        moving ? { motion: 'leaf-' + i } : {},
      ),
    ),
    moving ? { motion: 'mark' } : {},
  )
}
function button(label: string, command: Command, primary = false, grow = false) {
  return box(
    {
      ...center,
      flexDirection: 'row',
      gap: 10,
      height: 49,
      paddingHorizontal: 16,
      ...(grow ? { flexGrow: 1 } : {}),
      borderWidth: 1,
    },
    {
      background: primary ? ink : paper,
      borderColor: ink,
      cornerRadius: 25,
    },
    [type(label, 15, primary ? paper : ink, 'body', {}, true)],
    { command, label },
  )
}
function intro(top: number, bottom: number) {
  return box(
    { flex: 1, paddingTop: top, paddingBottom: bottom, paddingHorizontal: 28 },
    { background: ink },
    [
      box({ flex: 1, ...center, gap: 16 }, {}, [
        logo(116, pink, true),
        box({ alignItems: 'center' }, {}, [type('Kinetic Press', 40, paper, 'display')], {
          motion: 'word',
        }),
        box({}, {}, [type('A POCKET GALLERY OF MOVING PRINTS', 10, '#DED9CB', 'mono')], {
          motion: 'tag',
        }),
      ]),
    ],
    { key: 'intro' },
  )
}
function poster(state: State) {
  const p = prints[state.index]!
  const darkPaper = state.index !== 0
  const textInk = darkPaper ? paper : p.dark
  return box(
    {
      flex: 1,
      minHeight: 267,
      maxHeight: 502,
      paddingHorizontal: 20,
      paddingTop: 17,
      paddingBottom: 15,
      overflow: 'hidden',
    },
    { background: p.ground, cornerRadius: 5 },
    [
      box(spread, {}, [
        type(p.family.toUpperCase(), 10, textInk, 'mono'),
        box(
          { ...row, gap: 3 },
          {},
          [p.dark, p.middle, p.light].map((color) =>
            box({ width: 8, height: 8 }, { background: color }),
          ),
        ),
      ]),
      box({ flex: 1, ...center }, {}, [artwork(state.index)]),
      box({ gap: 4 }, {}, [
        rule(textInk),
        type(p.title, state.index === 2 ? 34 : 40, textInk, 'display'),
      ]),
    ],
    { key: 'print-' + state.index, motion: 'poster' },
  )
}
function playback(state: State) {
  const action =
    state.transport === 'playing'
      ? 'Pause'
      : state.transport === 'paused'
        ? 'Play'
        : 'Replay'
  const symbols =
    state.transport === 'playing'
      ? [shape(1, 2, 4, 12, ink, 1), shape(9, 2, 4, 12, ink, 1)]
      : [type('›', 23, ink, 'display')]
  return box({ ...row, gap: 10 }, {}, [
    box(
      { ...row, ...center, flexGrow: 1, height: 50, gap: 8, borderWidth: 1 },
      { borderColor: ink, cornerRadius: 26 },
      [
        box({ width: 15, height: 17, ...center }, {}, symbols, { motion: 'cue' }),
        type(action, 16, ink, 'body', {}, true),
      ],
      { command: 'transport', label: action },
    ),
    box(
      { ...row, ...center, flexGrow: 1.4, height: 50, gap: 12 },
      { background: ink, cornerRadius: 26 },
      [type('Next print', 16, paper, 'body', {}, true), type('→', 20, '#F5A68B', 'body')],
      { command: 'next', label: 'Next print' },
    ),
  ])
}
function gallery(state: State, top: number, bottom: number) {
  return box(
    { flex: 1, paddingTop: top, paddingBottom: bottom, paddingHorizontal: 22 },
    { background: paper },
    [
      box({ ...spread, height: 54 }, {}, [
        box({ ...row, gap: 7 }, {}, [
          logo(32, ink),
          type('Kinetic Press', 22, ink, 'display'),
        ]),
        box(
          { ...center, minWidth: 64, height: 43 },
          {},
          [type('Notes ↗', 13, ink, 'mono')],
          { command: 'notes', label: 'Print notes' },
        ),
      ]),
      rule(ink),
      box({ flex: 1, justifyContent: 'center', gap: 11, paddingVertical: 12 }, {}, [
        box(spread, {}, [
          type('THE COLLECTION', 11, mid, 'mono'),
          type(serial(state.index) + ' / 03', 11, mid, 'mono'),
        ]),
        poster(state),
        box({ ...spread, height: 28 }, {}, [
          type(prints[state.index]!.caption, 13, mid),
          box(
            { ...row, gap: 5 },
            {},
            prints.map((p, i) =>
              box(
                { width: i === state.index ? 26 : 9, height: 6 },
                { background: i === state.index ? ink : soft, cornerRadius: 3 },
              ),
            ),
          ),
        ]),
      ]),
      box({ gap: 10, paddingBottom: 7 }, {}, [
        rule(soft),
        box({ ...spread, height: 26 }, {}, [
          type('Playback', 17, ink, 'body', {}, true),
          type(
            state.transport === 'playing'
              ? 'IN MOTION'
              : state.transport === 'paused'
                ? 'PAUSED'
                : 'AT REST',
            10,
            mid,
            'mono',
          ),
        ]),
        playback(state),
      ]),
    ],
    { key: 'gallery' },
  )
}
function notes(state: State, top: number, bottom: number) {
  const p = prints[state.index]!
  return box(
    { ...fill, paddingTop: top + 12, paddingBottom: bottom + 7, paddingHorizontal: 24 },
    { background: paper },
    [
      box({ ...spread, height: 49 }, {}, [
        type('Print notes', 23, ink, 'display'),
        box(
          { ...center, minWidth: 54, height: 44 },
          {},
          [type('Close', 14, ink, 'mono')],
          { command: 'close', label: 'Close' },
        ),
      ]),
      rule(ink),
      box({ flex: 1, justifyContent: 'center', gap: 18 }, {}, [
        type(
          'FIG. ' + serial(state.index) + '   /   ' + p.family.toUpperCase(),
          11,
          mid,
          'mono',
        ),
        type(p.title, state.index === 2 ? 36 : 41, ink, 'display'),
        box(
          { flexDirection: 'row', height: 58, overflow: 'hidden' },
          { cornerRadius: 3 },
          [p.ground, p.dark, p.middle, p.light].map((color) =>
            box({ flex: 1 }, { background: color }),
          ),
        ),
        type(p.note, 19),
      ]),
      rule(soft),
      box(
        { ...spread, height: 62 },
        {},
        [
          type('Reduce motion', 17, ink, 'body', {}, true),
          type(state.reduced ? 'ON' : 'SYSTEM', 12, mid, 'mono'),
        ],
        { command: 'reduce', label: 'Reduce motion' },
      ),
      box({ flexDirection: 'row', gap: 10 }, {}, [
        button('Replay intro', 'intro', false, true),
        button('Back to print', 'close', true, true),
      ]),
    ],
    { key: 'notes', motion: 'sheet' },
  )
}
export function scene(state: State, safe: { top: number; bottom: number }) {
  const top = Math.max(12, safe.top + 5)
  const bottom = Math.max(14, safe.bottom + 3)
  if (state.page === 'intro') return intro(top, bottom)
  return box(
    { flex: 1 },
    { background: paper },
    [gallery(state, top, bottom), ...(state.notes ? [notes(state, top, bottom)] : [])],
    { key: 'edition' },
  )
}
