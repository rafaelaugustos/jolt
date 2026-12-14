import {
  createWebRuntime,
  gestureRelations,
  type WebBottomSheet,
  type WebBottomSheetOptions,
  type WebCarousel,
  type WebCarouselOptions,
  type WebRuntime,
  type WebScrollHeader,
  type WebScrollHeaderOptions,
  type WebSwipeToDismiss,
  type WebSwipeToDismissOptions,
} from '../../src/web/public.js'
import { bottomSheet as fullSheet } from '../../src/web/entries/bottom-sheet.js'
import { bottomSheet as gestureSheet } from '../../src/web/entries/gesture-sheet.js'
import { bottomSheet as scrollSheet } from '../../src/web/entries/scroll-sheet.js'
import { carousel, swipeToDismiss } from '../../src/web/entries/scroll-snap.js'
import { scrollHeader } from '../../src/web/entries/scroll.js'
import { scrollSheetAvailable } from '../../src/web/scroll-sheet.js'
import { contextOf } from '../../src/web/context.js'
import { engineFor } from '../../src/web/engine.js'

declare const JOLT_SHEET_ENTRIES: 'full' | 'split'
/** With split entries, each execution comes from its own entry, and `auto` chooses between them. */
const bottomSheet: typeof fullSheet =
  JOLT_SHEET_ENTRIES === 'split'
    ? (motion, panel, options) =>
        options.execution === 'scroll' ||
        (options.execution === 'auto' &&
          scrollSheetAvailable(panel, options, window as never))
          ? scrollSheet(motion, panel, { ...options, execution: 'scroll' })
          : gestureSheet(motion, panel, {
              ...options,
              execution: options.execution === 'auto' ? 'gestures' : options.execution,
            } as Parameters<typeof gestureSheet>[2])
    : fullSheet

const el = (id: string) => document.getElementById(id) as HTMLElement
const stage = el('stage'),
  status = el('status')
const colors = [
  '#8de2ce',
  '#ffd27a',
  '#f4a3c0',
  '#a9c4ff',
  '#c7f08f',
  '#ffb38a',
  '#d3b5ff',
]
type Mode = 'sheet' | 'carousel' | 'swipe' | 'busy' | 'header' | 'headers'
type Settings = {
  header?: Partial<WebScrollHeaderOptions>
  refresh?: boolean
  page?: boolean
  sheet?: Partial<WebBottomSheetOptions>
  carousel?: WebCarouselOptions
  swipe?: WebSwipeToDismissOptions
  reducedMotion?: 'user' | 'always' | 'never'
  rtl?: boolean
  extra?: boolean
  defaultExecution?: boolean
  stageHeight?: string
  hidden?: boolean
  dialog?: boolean
  fitted?: boolean
  bounded?: boolean
  modal?: 'content' | 'full'
}
let runtime: WebRuntime = createWebRuntime(document, { reducedMotion: 'never' })
let pair: WebBottomSheet[] = []
let sheet: WebBottomSheet | undefined,
  slides: WebCarousel | undefined,
  rows: WebSwipeToDismiss[] = [],
  header: WebScrollHeader | undefined,
  headers: WebScrollHeader[] = []
let settle:
  | {
      resolve(): void
      reject(error: unknown): void
      timer?: ReturnType<typeof setTimeout>
    }
  | undefined
let changes: unknown[] = []
let dialog: HTMLDialogElement | undefined, modal: HTMLDialogElement | undefined
const errors: string[] = []
addEventListener('error', (event) => errors.push(event.message))
/** Frames requested by anything but the script clock, such as the runtime's scheduler. */
let requests = 0
const request = window.requestAnimationFrame.bind(window)
window.requestAnimationFrame = (callback) => {
  if (!(callback as { clock?: boolean }).clock) {
    requests++
  }
  return request(callback)
}

function boot(mode: Mode, settings: Settings = {}) {
  runtime.dispose()
  modal?.remove()
  modal = undefined
  if (dialog) {
    dialog.before(stage)
    dialog.remove()
    dialog = undefined
  }
  if (settings.dialog) {
    dialog = document.createElement('dialog')
    dialog.id = 'dialog'
    stage.before(dialog)
    dialog.append(stage)
  }
  runtime = createWebRuntime(document, {
    reducedMotion: settings.reducedMotion ?? 'never',
  })
  sheet = slides = header = settle = undefined
  rows = []
  pair = []
  headers = []
  document.body.classList.toggle('page', !!settings.page)
  stage.className = ''
  stage.style.height = settings.stageHeight ?? ''
  stage.style.display = settings.hidden ? 'none' : ''
  changes = []
  stage.dir = settings.rtl ? 'rtl' : 'ltr'
  el('title').textContent = {
    sheet: 'Bottom sheet on native scrolling',
    carousel: 'Carousel on native scrolling',
    swipe: 'Swipe to dismiss on native scrolling',
    busy: 'The same sheet while the main thread is busy',
    header: 'Collapsing header on a scroll timeline',
    headers: 'The same header while the main thread is busy',
  }[mode]
  el('description').textContent =
    mode === 'busy'
      ? 'Left: pointer gestures and a main-thread spring. Right: native scrolling.'
      : mode === 'headers'
        ? 'Left: updated from script every frame. Right: a scroll timeline.'
        : ''
  const lines = (count: number) =>
    Array.from({ length: count }, (_, i) => `<div>Row ${i + 1}</div>`).join('')
  if (mode === 'sheet' && settings.modal) {
    stage.innerHTML = ''
    modal = document.createElement('dialog')
    modal.id = 'modal'
    modal.className = settings.modal
    modal.innerHTML =
      '<section id="sheet"><div id="content"><div id="handle">Drag</div><div id="entries">' +
      lines(50) +
      '</div></div></section>'
    document.body.append(modal)
    modal.showModal()
    const full = settings.modal === 'full'
    sheet = bottomSheet(runtime, el('sheet'), {
      host: modal,
      handle: el('handle'),
      content: el('content'),
      scrollView: el('entries'),
      snap: [full ? '100%' : 'content'],
      safeArea: { top: full ? 0 : 24 },
      onChange: (point, cause) => changes.push(['change', point, cause]),
      onDismiss: (cause) => changes.push(['dismiss', cause]),
      execution: 'auto',
      ...settings.sheet,
    })
  } else if (mode === 'sheet') {
    stage.innerHTML = settings.fitted
      ? '<div id="backdrop"></div><section id="sheet" class="fitted"><div id="body"><div id="handle">Drag</div><input id="field" placeholder="Fits its content"></div></section>'
      : settings.bounded
        ? '<div id="backdrop"></div><section id="sheet" class="bounded"><div id="content"><div id="handle">Drag</div><div id="entries">' +
          lines(40) +
          '</div></div></section>'
        : '<div id="backdrop"></div><section id="sheet"><div id="handle">Drag · ↑ expand · ↓ collapse</div><input id="field" placeholder="Input stays interactive"><div id="list">' +
          lines(30) +
          '</div></section>' +
          (settings.extra ? '<span id="extra">Extra</span>' : '')
    sheet = bottomSheet(runtime, el('sheet'), {
      host: stage,
      handle: el('handle'),
      ...(settings.fitted
        ? { snap: ['content'], content: el('body') }
        : settings.bounded
          ? { snap: ['content'], content: el('content'), scrollView: el('entries') }
          : { snap: [160, '75%'], scrollView: el('list') }),
      backdrop: el('backdrop'),
      returnFocus: el('action'),
      onChange: (point, cause) => {
        changes.push(['change', point, cause])
        status.textContent = `${sheet?.execution} · ${point ?? 'closed'} · ${cause}`
      },
      onDismiss: (cause) => changes.push(['dismiss', cause]),
      ...(settings.defaultExecution ? {} : { execution: 'auto' as const }),
      ...settings.sheet,
    })
    status.textContent = `${sheet.execution} · closed`
    el('action').onclick = () => sheet!.open()
    el('reverse').onclick = () => sheet!.expand()
  } else if (mode === 'busy') {
    stage.className = 'busy'
    stage.innerHTML = ['gestures', 'scroll']
      .map(
        (side) =>
          `<div class="half" id="${side}"><div class="label" id="${side}-label"></div><div class="host"><div class="shade"></div><section class="panel"><div class="grip">Drag</div></section></div></div>`,
      )
      .join('')
    pair = (['gestures', 'scroll'] as const).map((execution) => {
      const half = el(execution)
      const controller = bottomSheet(
        runtime,
        half.querySelector<HTMLElement>('.panel')!,
        {
          host: half.querySelector<HTMLElement>('.host')!,
          handle: half.querySelector<HTMLElement>('.grip')!,
          backdrop: half.querySelector<HTMLElement>('.shade')!,
          snap: [120, 360],
          dismissible: false,
          keyboard: 'none',
          execution: execution === 'gestures' ? 'gestures' : 'auto',
        },
      )
      el(`${execution}-label`).textContent =
        controller.execution === 'scroll' ? 'Native scrolling' : 'Pointer gestures'
      controller.open(120)
      return controller
    })
    status.textContent = 'Main thread idle'
    el('action').onclick = () => busy()
    el('reverse').onclick = () => pair.forEach((controller) => controller.collapse())
  } else if (mode === 'header' || mode === 'headers') {
    const sides = mode === 'header' ? ['one'] : ['scheduler', 'auto']
    stage.className = mode === 'headers' ? 'busy' : ''
    stage.innerHTML = sides
      .map(
        (side) =>
          `<div class="feed-host" id="${side}"><div class="feed">${Array.from(
            { length: 40 },
            (_, i) =>
              `<div class="entry" data-key="${i}" tabindex="-1">Album ${i + 1}</div>`,
          ).join(
            '',
          )}</div><header class="cover"><div class="art"></div><h2 class="big" tabindex="-1">Your collection</h2></header><div class="small">Your collection</div><div class="tabs">Albums · Songs</div>${mode === 'headers' ? `<div class="label">${side === 'auto' ? 'Scroll timeline' : 'Script every frame'}</div>` : ''}</div>`,
      )
      .join('')
    const make = (host: HTMLElement, execution?: 'auto' | 'scheduler') => {
      const feed = host.querySelector<HTMLElement>('.feed')!
      const q = (name: string) => host.querySelector<HTMLElement>(name)!
      return scrollHeader(runtime, feed, {
        header: q('.cover'),
        artwork: q('.art'),
        title: q('.big'),
        toolbarTitle: q('.small'),
        section: q('.tabs'),
        minimum: 64,
        items: () =>
          [...feed.querySelectorAll<HTMLElement>('.entry')].map((target) => ({
            key: target.dataset.key!,
            target,
          })),
        ...(settings.refresh
          ? {
              onRefresh: () => {
                changes.push(['refresh'])
                return new Promise<void>((resolve, reject) => {
                  settle = { resolve, reject }
                })
              },
              onRefreshError: (error: unknown) => changes.push(['error', String(error)]),
            }
          : {}),
        ...(execution ? { execution } : {}),
        ...settings.header,
      })
    }
    if (mode === 'header') {
      header = make(el('one'))
      status.textContent = `${header.execution} · expanded`
      el('action').onclick = () => header!.scrollToTop({ behavior: 'smooth' })
      el('reverse').onclick = () => header!.scrollToItem('12', { behavior: 'smooth' })
    } else {
      headers = (['scheduler', 'auto'] as const).map((side) => make(el(side), side))
      status.textContent = 'Main thread idle'
      el('action').onclick = () => void busyHeaders()
      el('reverse').onclick = () =>
        headers.forEach((controller) => controller.scrollToTop({ behavior: 'smooth' }))
    }
  } else if (mode === 'carousel') {
    stage.innerHTML =
      '<div id="track">' +
      colors
        .map(
          (color, i) => `<div class="slide" style="background:${color}">${i + 1}</div>`,
        )
        .join('') +
      '</div>'
    slides = carousel(runtime, el('track'), {
      label: 'Colors',
      effect: { scale: [0.82, 1], opacity: [0.55, 1] },
      onChange: (index, cause) => {
        changes.push(['change', index, cause])
        status.textContent = `${slides?.execution} · slide ${index + 1} · ${cause}`
      },
      ...settings.carousel,
    })
    status.textContent = `${slides.execution} · slide 1`
    el('action').onclick = () => slides!.previous()
    el('reverse').onclick = () => slides!.next()
  } else {
    stage.innerHTML =
      '<div id="rows">' +
      ['Archive the report', 'Reply to Ana', 'Book the flight', 'Water the plants']
        .map(
          (text, i) =>
            `<div class="cell"><div class="row" id="row${i}">${text}</div></div>`,
        )
        .join('') +
      '</div>'
    rows = [0, 1, 2, 3].map((i) =>
      swipeToDismiss(runtime, el(`row${i}`), {
        onDismiss: (direction) => {
          changes.push(['dismiss', i, direction])
          status.textContent = `Row ${i + 1} left to the ${direction}`
        },
        ...settings.swipe,
      }),
    )
    status.textContent = `${rows[0]!.execution} · swipe a row`
    el('action').onclick = () => rows.forEach((row) => row.reset())
    el('reverse').onclick = () => rows[0]!.dismiss('left')
  }
}

/** Busy main thread, as a long task would block it. */
function block(ms: number) {
  const end = performance.now() + ms
  while (performance.now() < end) {}
}

/** Both sheets expand, then the main thread blocks for two seconds. */
async function busy(ms = 2000) {
  pair.forEach((controller) =>
    controller.snapPoint === 360 ? controller.collapse() : controller.expand(),
  )
  await blockSoon(ms)
}
/** Both headers scroll toward their next rows, then the main thread blocks. */
async function busyHeaders(ms = 2000) {
  for (const feed of document.querySelectorAll<HTMLElement>('.feed'))
    feed.scrollTo({ top: feed.scrollTop > 200 ? 0 : 520, behavior: 'smooth' })
  await blockSoon(ms)
}
/** Blocks shortly after the next touch begins, once the browser has taken the scroll. */
let touchBlock: Promise<void> | undefined
function blockOnTouch(ms = 2000) {
  touchBlock = new Promise((done) =>
    document.addEventListener(
      'touchstart',
      () => setTimeout(() => void blockSoon(ms).then(done), 60),
      { once: true, passive: true },
    ),
  )
}
async function blockSoon(ms = 2000) {
  status.textContent = `Main thread blocked for ${ms / 1000} s`
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
  block(ms)
  status.textContent = 'Main thread idle'
}

const clockStart = performance.now()
const tick = Object.assign(
  () => {
    el('clock').textContent =
      `Script clock ${((performance.now() - clockStart) / 1000).toFixed(2)} s`
    requestAnimationFrame(tick)
  },
  { clock: true },
)
requestAnimationFrame(tick)

if (new URL(location.href).searchParams.has('touches'))
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const)
    document.addEventListener(
      type,
      (event) => {
        document.querySelectorAll('.touch').forEach((dot) => dot.remove())
        if (type === 'touchend' || type === 'touchcancel') return
        for (const touch of event.touches) {
          const dot = document.createElement('div')
          dot.className = 'touch'
          dot.style.left = `${touch.clientX}px`
          dot.style.top = `${touch.clientY}px`
          document.body.append(dot)
        }
      },
      { passive: true },
    )

/** On devices, the driver reads touches and state from the server instead of a debugger. */
const reportId = new URL(location.href).searchParams.get('report')
if (reportId) {
  const post = (body: object) =>
    void fetch('/report', {
      method: 'POST',
      body: JSON.stringify({ ...body, id: reportId }),
    }).catch(() => {})
  document.addEventListener(
    'touchstart',
    (event) => {
      const touch = event.changedTouches[0]!
      post({ touch: [touch.clientX, touch.clientY] })
    },
    { passive: true, capture: true },
  )
  let last = ''
  setInterval(() => {
    const state = JSON.stringify({
      status: status.textContent,
      changes,
      dpr: devicePixelRatio,
      viewport: [innerWidth, innerHeight],
      sheet: sheet && {
        execution: sheet.execution,
        height: Math.round(sheet.visibleHeight),
        snap: sheet.snapPoint,
      },
      list: document.getElementById('list')?.scrollTop,
      carousel: slides && { execution: slides.execution, index: slides.index },
      rows: rows.map((row) => row.dismissed),
      fades: [...document.querySelectorAll('.row')].map(
        (row) => +getComputedStyle(row).opacity,
      ),
      rects: Object.fromEntries(
        ['#action', '#handle', '#list', '#track', '.row', '.feed'].map((selector) => [
          selector,
          [...document.querySelectorAll(selector)].map((target) => {
            const { x, y, width, height } = target.getBoundingClientRect()
            return [x, y, width, height].map(Math.round)
          }),
        ]),
      ),
      header: header && {
        execution: header.execution,
        ...header.state,
        error: undefined,
        cover: new DOMMatrix(
          getComputedStyle(document.querySelector('.cover')!).transform,
        ).f,
      },
    })
    if (state !== last) post(JSON.parse((last = state)) as object)
  }, 200)
  /** Recordings finish each refresh after a moment, as a fetch would. */
  if (new URL(location.href).searchParams.has('complete'))
    setInterval(() => {
      if (settle && !settle.timer)
        settle.timer = setTimeout(() => fixture.refreshed(), 1200)
    }, 100)
}

const fixture = {
  boot,
  entries: JOLT_SHEET_ENTRIES,
  fullSheet,
  gestureSheet,
  scrollSheet,
  engineAttached: () => !!contextOf(runtime).host.engine,
  attachEngine: () => void engineFor(runtime),
  block,
  blockSoon,
  blockOnTouch,
  get touchBlock() {
    return touchBlock
  },
  busy,
  el,
  gestureRelations,
  get runtime() {
    return runtime
  },
  get sheet() {
    return sheet!
  },
  get carousel() {
    return slides!
  },
  get header() {
    return header!
  },
  get headers() {
    return headers
  },
  refreshed(error?: string) {
    const current = settle
    settle = undefined
    if (error) current?.reject(new Error(error))
    else current?.resolve()
  },
  busyHeaders,
  get rows() {
    return rows
  },
  get changes() {
    return changes
  },
  get errors() {
    return errors
  },
  get requests() {
    return requests
  },
  get pair() {
    return pair
  },
}
declare global {
  interface Window {
    fixture: typeof fixture
    ready: Promise<void>
  }
}
window.fixture = fixture
const query = new URL(location.href).searchParams
boot(
  (query.get('mode') as Mode | null) ?? 'sheet',
  JSON.parse(query.get('settings') ?? '{}') as Settings,
)
if (query.has('open')) sheet?.open()
window.ready = Promise.resolve()
