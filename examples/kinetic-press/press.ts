import type { NitroAnimation, NitroMotion } from '@rafaelaugusto/jolt-nitro'
import { prints, type Command } from './artwork'

export interface State {
  page: 'intro' | 'gallery'
  index: number
  notes: boolean
  reduced: boolean
  transport: 'playing' | 'paused' | 'rest'
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const complete = (handles: NitroAnimation[]) =>
  Promise.all(handles.map((h) => h.finished)).then((flags) => flags.every(Boolean))

/** One instance per native window. Only Jolt drives the animated view properties. */
export class Press {
  state: State = {
    page: 'intro',
    index: 0,
    notes: false,
    reduced: false,
    transport: 'rest',
  }
  private readonly owners = new Map<string, NitroMotion>()
  private readonly listeners = new Set<() => void>()
  private handles: NitroAnimation[] = []
  private cue?: NitroAnimation
  private sequence = 0
  private ready = false
  private switching = false
  private revealSheet = false
  private disposed = false
  private scheduled = false

  subscribe = (update: () => void) => {
    this.listeners.add(update)
    return () => {
      this.listeners.delete(update)
    }
  }
  snapshot = () => this.state
  private update(values: Partial<State>) {
    this.state = { ...this.state, ...values }
    for (const update of this.listeners) update()
  }
  mounted(id: string, owner: NitroMotion | null, previous?: NitroMotion) {
    if (!owner) {
      if (!previous || this.owners.get(id) === previous) this.owners.delete(id)
      return
    }
    this.owners.set(id, owner)
    if (id === 'sheet' && this.state.notes && this.revealSheet) {
      this.revealSheet = false
      owner.preset('fadeIn')
      owner.animate({ y: [38, 0] }, 'smooth')
    }
    this.schedule()
  }
  private schedule() {
    if (this.scheduled || this.disposed) return
    this.scheduled = true
    void Promise.resolve().then(() => {
      this.scheduled = false
      if (this.ready || this.disposed || this.state.notes) return
      const splash = this.state.page === 'intro'
      const required = splash
        ? ['mark', 'word', 'tag', 'leaf-0', 'leaf-1', 'leaf-2']
        : [
            'poster',
            'form',
            ...Array.from({ length: this.plates }, (_, i) => 'plate-' + i),
          ]
      if (!required.every((id) => this.owners.has(id))) return
      this.ready = true
      if (splash) void this.intro()
      else this.startPrint(true)
    })
  }
  private get plates() {
    return this.state.index === 1 ? 7 : 8
  }
  private owner(id: string) {
    return this.owners.get(id)!
  }
  private async intro() {
    const token = ++this.sequence
    const mark = this.owner('mark')
    const entrance = [
      mark.animate(
        { rotate: [-56, 9, 0], scale: [0.55, 1.09, 1] },
        { duration: 940, times: [0, 0.68, 1], ease: 'easeOut' },
      ),
      this.owner('word').preset('fadeInUp', 180),
      this.owner('tag').preset('fadeIn', 360),
      ...[0, 1, 2].map((i) =>
        this.owner('leaf-' + i).animate(
          { x: [(i - 1) * 66, 0], y: [56 - i * 26, 0] },
          { type: 'spring', duration: 750, bounce: 0.22, delay: i * 75 },
        ),
      ),
    ]
    if (!(await complete(entrance)) || token !== this.sequence) return
    await sleep(this.state.reduced ? 180 : 560)
    if (token !== this.sequence) return
    const gone = await complete([
      this.owner('tag').preset('fadeOut'),
      this.owner('word').preset('fadeOutDown'),
      mark.preset('fadeOut'),
    ])
    if (gone && token === this.sequence) this.changePage('gallery')
  }
  private startPrint(enter: boolean) {
    const token = ++this.sequence
    const index = this.state.index
    if (enter) this.owner('poster').preset('popIn')
    const handles = [
      this.owner('form').animate(
        { rotate: [0, index === 2 ? 38 : -5, 0], scale: [1.12, 1.2, 1.12] },
        { duration: 5700, times: [0, 0.52, 1], ease: 'easeInOut' },
      ),
    ]
    for (let i = 0; i < this.plates; i++) {
      const sign = i % 2 ? 1 : -1
      const values =
        index === 0
          ? { x: [0, sign * (12 + i * 2), -sign * 10, 0], y: [0, i - 3, 0, 0] }
          : index === 1
            ? {
                y: [0, -29, 25, 0],
                scaleY: [1, 1.17, 0.85, 1],
                scaleX: [1, 0.78, 1.1, 1],
              }
            : {
                rotate: [0, sign * 30, -sign * 14, 0],
                scaleX: [1, 0.74, 1.12, 1],
                scaleY: [1, 1.2, 0.93, 1],
              }
      handles.push(
        this.owner('plate-' + i).animate(values, {
          duration: 4950,
          times: [0, 0.32, 0.68, 1],
          delay: i * 75,
          ease: 'easeInOut',
        }),
      )
    }
    this.handles = handles
    this.update({ transport: 'playing' })
    void complete(handles).then((finished) => {
      if (finished && token === this.sequence) {
        this.handles = []
        this.update({ transport: 'rest' })
      }
    })
  }
  private clear() {
    ++this.sequence
    this.cue?.stop()
    this.cue = undefined
    for (const handle of this.handles) handle.cancel()
    this.handles = []
  }
  private changePage(page: State['page']) {
    this.clear()
    this.ready = false
    this.switching = false
    this.update({ page, notes: false, transport: 'rest' })
    this.schedule()
  }
  private async next() {
    if (this.switching || !this.ready) return
    this.switching = true
    const form = this.owner('form')
    // Replacing just rotation inherits its current velocity; scale can be stopped independently.
    const angle = form.read('rotate')
    form.stop(['scale'])
    form.animate({ rotate: angle - 9, x: -22 }, 'snappy')
    this.clear()
    const token = this.sequence
    if (
      !(await this.owner('poster').preset('fadeOutDown').finished) ||
      token !== this.sequence
    )
      return
    this.ready = false
    this.switching = false
    this.update({ index: (this.state.index + 1) % prints.length, transport: 'rest' })
  }
  act = (command: Command) => {
    if (this.disposed || this.switching) return
    if (command === 'next') {
      void this.next()
      return
    }
    if (command === 'intro') {
      this.changePage('intro')
      return
    }
    if (command === 'notes') {
      if (this.state.page !== 'gallery') return
      for (const o of this.owners.values()) o.suspend()
      this.revealSheet = true
      this.update({ notes: true })
      return
    }
    if (command === 'close') {
      this.update({ notes: false })
      for (const o of this.owners.values()) o.resume()
      this.schedule()
      return
    }
    if (command === 'reduce') {
      this.clear()
      this.ready = false
      this.update({ reduced: !this.state.reduced, transport: 'rest' })
      return
    }
    if (this.state.page !== 'gallery' || this.state.notes || !this.ready) return
    this.cue?.stop()
    this.cue = this.owners.get('cue')?.animate({ scale: [0.7, 1] }, 'bouncy')
    if (this.state.transport === 'rest') {
      this.startPrint(false)
      return
    }
    if (this.state.transport === 'paused') {
      for (const handle of this.handles) handle.play()
      this.update({ transport: 'playing' })
    } else {
      for (const handle of this.handles) handle.pause()
      this.update({ transport: this.handles.some((h) => h.paused) ? 'paused' : 'rest' })
    }
  }
  dispose() {
    this.disposed = true
    this.clear()
    for (const o of this.owners.values()) o.dispose()
    this.owners.clear()
    this.listeners.clear()
  }
}
