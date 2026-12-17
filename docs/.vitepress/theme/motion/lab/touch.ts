import type { WebZoomable } from '../../../../../src/web/public'
import {
  type Experiment,
  tile,
  travel,
  element,
  action,
  resetWords,
  photo,
} from './types'
import { press } from '../../../../../src/web/entries/press.js'
import {
  drag as webDrag,
  gestures,
  pointerFollow,
} from '../../../../../src/web/entries/gestures.js'
import { dragValue } from '../../../../../src/web/entries/value-drag.js'
import { bind, motionValue } from '../../../../../src/web/entries/values.js'
import { zoomable } from '../../../../../src/web/entries/zoom.js'
import { reorder as webReorder } from '../../../../../src/web/entries/reorder.js'
import { compileInteraction } from '../../../../../src/core/interaction-graph.js'
import {
  interaction,
  packedInteraction,
  type PackedGraph,
} from '../../../../../src/web/entries/interaction.js'
import type { MotionDocument } from '../../../../../src/core/description.js'

const snapGraph: MotionDocument = {
  version: 1,
  parameters: { travel: null },
  interactions: {
    card: {
      inputs: { pan: { kind: 'pan', target: 'card', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          bounds: [{ param: 'travel', scale: -1 }, { param: 'travel' }],
          rubberband: 0.55,
          release: {
            snap: [{ param: 'travel', scale: -1 }, 0, { param: 'travel' }],
            friction: 0.998,
            spring: 'snappy',
          },
        },
      },
      bindings: [{ target: 'card', property: 'x', value: 'x' }],
    },
  },
}

// The full-width lab can reuse one program across remounts. Narrow stages
// measure the available distance for each run.
let fullWidthSnap: PackedGraph | undefined

export const touchExperiments: Experiment[] = [
  {
    id: 'press',
    family: 'touch',
    title: [
      'Press feedback',
      'Resposta ao pressionar',
      'Respuesta al pulsar',
      '按压反馈',
    ],
    hint: [
      'Hold, release, slide outside. Space and Enter work too.',
      'Segure, solte, saia do botão. Espaço e Enter também funcionam.',
      'Mantén, suelta, sal del botón. Espacio y Enter también funcionan.',
      '按住、松开、移出按钮，也支持空格与回车。',
    ],
    guide: 'web-press',
    apis: ['press'],
    manual: true,
    runLabel: ['Focus button', 'Focar o botão', 'Enfocar botón', '聚焦按钮'],
    code: `press(scope, button, { scale: .88, rotate: -6 },\n  { transition: 'bouncy' })`,
    mount(ctx) {
      const card = tile(ctx, '↓')
      press(ctx.scope, card, { scale: 0.88, rotate: -6 }, { transition: 'bouncy' })
      return { run: () => card.focus({ preventScroll: true }) }
    },
  },
  ...(['drag', 'inertia'] as const).map((id): Experiment => ({
    id,
    family: 'touch',
    title:
      id === 'drag'
        ? ['Drag & snap', 'Arraste e snap', 'Arrastre y snap', '拖动与吸附']
        : ['Inertial drag', 'Arraste com inércia', 'Arrastre con inercia', '惯性拖动'],
    hint:
      id === 'drag'
        ? ['Drag it. Let go.', 'Arraste. Solte.', 'Arrastra. Suelta.', '拖动，然后松手。']
        : [
            'Throw it toward a stop. Catch it while it moves.',
            'Lance até uma parada. Segure enquanto se move.',
            'Lánzalo a una parada. Atrápalo en movimiento.',
            '甩向停点，在移动中再次抓住。',
          ],
    guide: id === 'drag' ? 'web-dynamic#drag' : 'web-gestures#drag',
    apis: ['drag', 'set'],
    runLabel: resetWords,
    code:
      id === 'drag'
        ? `drag(scope, card, {\n  bounds: { left: -100, right: 100, top: -65, bottom: 65 },\n  snap: { x: [0], y: [0] }, rubberband: true,\n  spring: { bounce: .4, duration: 650 }\n})`
        : `drag(scope, card, {\n  axis: 'x', release: 'decay', friction: .994,\n  bounds: { left: -100, right: 100 },\n  snap: { x: [-100, 0, 100] }, rubberband: true\n})`,
    mount(ctx) {
      const card = tile(ctx)
      card.classList.add('draggable')
      const d = travel(ctx)
      const options =
        id === 'drag'
          ? {
              bounds: { left: -d, right: d, top: -65, bottom: 65 },
              snap: { x: [0], y: [0] },
              spring: { bounce: 0.4, duration: 650 },
              rubberband: true,
            }
          : {
              axis: 'x' as const,
              release: 'decay' as const,
              friction: 0.994,
              bounds: { left: -d, right: d },
              snap: { x: [-d, 0, d] },
              rubberband: true,
            }
      let drag = webDrag(ctx.scope, card, options)
      return {
        run() {
          drag.dispose()
          ctx.scope.set(card, { x: 0, y: 0 })
          drag = webDrag(ctx.scope, card, options)
        },
      }
    },
  })),
  {
    id: 'value-drag',
    family: 'touch',
    title: ['Value drag', 'Arrasto de valor', 'Arrastre de valor', '数值拖动'],
    hint: [
      'Drag the tile to a stop or use the arrow keys.',
      'Arraste o bloco até uma parada ou use as setas.',
      'Arrastra el bloque hasta un punto o usa las flechas.',
      '拖动方块到停靠点，或使用方向键。',
    ],
    guide: 'web-gestures#drag',
    apis: ['dragValue', 'motionValue', 'bind', 'animate'],
    runLabel: resetWords,
    manual: true,
    code: `const x = motionValue(scope, 0)\nbind(scope, card, { x })\ndragValue(scope, card, {\n  axis: 'x', value: x, snap: [-100, 0, 100],\n  bounds: { left: -100, right: 100 }\n})`,
    mount(ctx) {
      const card = tile(ctx, '↔')
      card.classList.add('draggable')
      const d = travel(ctx)
      const x = motionValue(ctx.scope, 0)
      bind(ctx.scope, card, { x })
      dragValue(ctx.scope, card, {
        value: x,
        axis: 'x',
        bounds: { left: -d, right: d },
        snap: [-d, 0, d],
      })
      const move = (to: number) => ctx.scope.animate(x, to, 'snappy')
      card.onkeydown = (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
        event.preventDefault()
        move(event.key === 'ArrowRight' ? d : -d)
      }
      card.onclick = (event) => {
        if (!event.detail) move(0)
      }
      return { run: () => move(0) }
    },
  },
  {
    id: 'interaction-graph',
    family: 'touch',
    title: ['Interaction graph', 'Grafo de interação', 'Grafo de interacción', '交互图'],
    hint: [
      'Drag or throw it. One document runs the drag, release and snap.',
      'Arraste ou lance. Um documento executa o arraste, a soltura e o encaixe.',
      'Arrástralo o lánzalo. Un documento ejecuta el arrastre, la soltura y el anclaje.',
      '拖动或甩出。一个文档负责拖动、松手和吸附。',
    ],
    guide: 'interaction-graphs#web',
    apis: ['interaction', 'packedInteraction', 'set'],
    runLabel: resetWords,
    code: `const snapGraph = {\n  version: 1,\n  parameters: { travel: null },\n  interactions: { card: {\n    inputs: { pan: { kind: 'pan', target: 'card', axis: 'x' } },\n    values: { x: {\n      kind: 'drag', input: 'pan', axis: 'x', rubberband: .55,\n      bounds: [{ param: 'travel', scale: -1 }, { param: 'travel' }],\n      release: {\n        snap: [{ param: 'travel', scale: -1 }, 0, { param: 'travel' }],\n        friction: .998, spring: 'snappy'\n      }\n    } },\n    bindings: [{ target: 'card', property: 'x', value: 'x' }]\n  } }\n}\n\ninteraction(scope, snapGraph, 'card', { card }, {\n  parameters: { travel: 100 }\n})`,
    mount(ctx) {
      const card = tile(ctx)
      card.classList.add('draggable')
      const start = () => {
        const distance = travel(ctx)
        if (distance === 115) {
          fullWidthSnap ??= {
            compiled: compileInteraction(snapGraph, 'card', {
              platform: 'web',
              parameters: { travel: 115 },
            }),
          }
          return packedInteraction(ctx.scope, fullWidthSnap, { card })
        }
        return interaction(
          ctx.scope,
          snapGraph,
          'card',
          { card },
          { parameters: { travel: distance } },
        )
      }
      let graph = start()
      return {
        run() {
          graph.dispose()
          ctx.scope.set(card, { x: 0 })
          graph = start()
        },
      }
    },
  },
  {
    id: 'gestures',
    family: 'touch',
    title: [
      'Pan, pinch & rotate',
      'Pan, pinça e rotação',
      'Pan, pinza y rotación',
      '平移、缩放与旋转',
    ],
    hint: [
      'Drag with one contact. Pinch and rotate with two.',
      'Arraste com um contato. Use dois para pinça e rotação.',
      'Arrastra con un contacto. Usa dos para pinza y rotación.',
      '单指拖动，双指缩放与旋转。',
    ],
    guide: 'web-gestures#contacts',
    apis: ['gestures', 'bind'],
    runLabel: resetWords,
    code: `const gesture = gestures(scope, surface, {\n  pan: { bounds: { left: -100, right: 100, top: -80, bottom: 80 } },\n  pinch: { min: .6, max: 2 }, rotate: true\n})\nbind(scope, card, { x: gesture.x, y: gesture.y,\n  scale: gesture.scale, rotate: gesture.rotate })`,
    mount(ctx) {
      const card = element(ctx.host, 'div', 'lab-tile lab-object', '✳︎')
      const gesture = gestures(ctx.scope, ctx.host, {
        pan: { bounds: { left: -travel(ctx), right: travel(ctx), top: -80, bottom: 80 } },
        pinch: { min: 0.6, max: 2 },
        rotate: true,
      })
      bind(ctx.scope, card, {
        x: gesture.x,
        y: gesture.y,
        scale: gesture.scale,
        rotate: gesture.rotate,
      })
      return {
        run: () => gesture.settleTo({ x: 0, y: 0, scale: 1, rotate: 0 }),
        actions: [
          action('rotate', ['Rotate', 'Girar', 'Girar', '旋转'], () =>
            gesture.settleTo({ rotate: gesture.position.rotate + 45 }),
          ),
          action('scale', ['Zoom', 'Ampliar', 'Ampliar', '缩放'], () =>
            gesture.settleTo({ scale: gesture.position.scale > 1 ? 1 : 1.6 }),
          ),
        ],
      }
    },
  },
  {
    id: 'pointer',
    family: 'touch',
    title: ['Pointer follow', 'Siga o ponteiro', 'Sigue el puntero', '跟随指针'],
    hint: [
      'Move inside the stage. Leave to let it settle.',
      'Mova dentro da área. Saia para deixar acomodar.',
      'Muévete dentro del área. Sal para dejarlo reposar.',
      '在区域内移动，离开后回到原位。',
    ],
    guide: 'web-lifecycle#pointer',
    apis: ['pointerFollow', 'bind', 'observeGeometry', 'refresh'],
    runLabel: resetWords,
    code: `const pointer = pointerFollow(scope, region, {\n  range: { x: [-90, 90], y: [-60, 60] },\n  spring: { stiffness: 160, damping: 18 }\n})\nbind(scope, card, { x: pointer.x, y: pointer.y })\nscope.observeGeometry(card)`,
    mount(ctx) {
      const card = element(ctx.host, 'div', 'lab-tile lab-object', '↗')
      const pointer = pointerFollow(ctx.scope, ctx.host, {
        range: { x: [-travel(ctx), travel(ctx)], y: [-60, 60] },
        spring: { stiffness: 160, damping: 18 },
      })
      bind(ctx.scope, card, { x: pointer.x, y: pointer.y })
      ctx.scope.observeGeometry(card)
      ctx.motion.refresh(card)
      return {
        run() {
          pointer.update({ disabled: true })
          pointer.update({ disabled: false })
        },
      }
    },
  },
  {
    id: 'zoom',
    family: 'touch',
    title: ['Photo zoom', 'Zoom de imagem', 'Zoom de imagen', '图片缩放'],
    hint: [
      'Double tap, pinch, pan. Keep the point under your fingers.',
      'Toque duas vezes, use pinça, arraste. Mantenha o ponto sob os dedos.',
      'Doble toque, pinza, arrastre. Mantén el punto bajo tus dedos.',
      '双击、缩放、拖动，保持手指下的焦点。',
    ],
    guide: 'web-gestures#zoom',
    apis: ['zoomable'],
    runLabel: ['Zoom', 'Ampliar', 'Ampliar', '缩放'],
    code: `await photo.decode()\nconst zoom = zoomable(scope, photo, {\n  viewport, scale: [1, 4], doubleTap: 2.5, dismiss: false\n})\nzoom.zoomTo(2.5)\n// zoom.reset()`,
    mount(ctx) {
      const viewport = element(ctx.host, 'div', 'lab-zoom')
      const image = photo(ctx, viewport)
      let zoom: WebZoomable | undefined
      const ready = image.decode().then(() => {
        if (ctx.alive())
          zoom = zoomable(ctx.scope, image, {
            viewport,
            scale: [1, 4],
            doubleTap: 2.5,
            dismiss: false,
          })
      })
      ready.catch((error) => {
        if (ctx.alive()) ctx.report(String(error))
      })
      return {
        async run() {
          await ready
          if (ctx.alive()) zoom?.zoomTo(zoom.state.scale > 1 ? 1 : 2.5)
        },
        actions: [action('reset-zoom', resetWords, () => zoom?.reset())],
      }
    },
  },
  {
    id: 'reorder',
    family: 'touch',
    title: ['Reorder', 'Reordenar', 'Reordenar', '重新排序'],
    hint: [
      'Grab a handle. Or use Space, arrows and Enter.',
      'Segure pela alça. Ou use Espaço, setas e Enter.',
      'Toma un asa. O usa Espacio, flechas y Enter.',
      '抓住把手，或使用空格、方向键与回车。',
    ],
    guide: 'web-gestures#reorder',
    apis: ['reorder'],
    runLabel: ['Move first down', 'Descer o primeiro', 'Bajar el primero', '下移首项'],
    code: `reorder(scope, list, {\n  items: () => rows.map(row => ({ key: row.id, target: row.element })),\n  handle: '[data-reorder-handle]',\n  onCommit: ({ key, beforeKey }) => moveItemBefore(key, beforeKey)\n})`,
    mount(ctx) {
      const list = element(ctx.host, 'div', 'lab-list')
      const rows = ['01', '02', '03', '04'].map((key) => {
        const row = element(list, 'div', 'lab-list-row')
        row.dataset.key = key
        const handle = element(row, 'button', 'lab-grab', '⠿')
        handle.dataset.reorderHandle = ''
        handle.setAttribute(
          'aria-label',
          ctx.t(['Move item ', 'Mover item ', 'Mover elemento ', '移动项目 ']) + key,
        )
        element(row, 'span', '', ctx.t(['Track ', 'Faixa ', 'Pista ', '音轨 ']) + key)
        return { key, target: row }
      })
      const reorder = webReorder(ctx.scope, list, {
        items: () => rows,
        handle: '[data-reorder-handle]',
        onCommit: ({ fromIndex, toIndex }) => {
          const moved = rows.splice(fromIndex, 1)[0]!
          rows.splice(toIndex, 0, moved)
          list.append(...rows.map((row) => row.target))
        },
        accessibility: {
          label: (key) => ctx.t(['Track ', 'Faixa ', 'Pista ', '音轨 ']) + key,
        },
      })
      return { run: () => reorder.moveDown(rows[0]!.key) }
    },
  },
]
