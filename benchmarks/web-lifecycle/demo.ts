import type { LifecycleLab } from './fixture.js'
import { advancedDemo } from './advanced-demo.js'
import { pointerFollow } from '../../src/web/entries/gestures.js'
import { bind, motionValue, springValue } from '../../src/web/entries/values.js'
import { press as webPress } from '../../src/web/entries/press.js'
import { viewportEnter } from '../../src/web/features/viewport.js'
import { press as runPress } from '../../src/web/features/press.js'

export function demo(lab: LifecycleLab) {
  const mode = new URLSearchParams(location.search).get('demo')!
  const title = document.querySelector('h1')!,
    description = document.querySelector('#description')!,
    status = document.querySelector('#status')!
  const control = (id: string, label: string, click: () => void) => {
    const button = document.createElement('button')
    button.id = id
    button.textContent = label
    button.addEventListener('click', click)
    document.querySelector('#controls')!.append(button)
  }
  if (['overlay', 'shared', 'recipes', 'diagnostics'].includes(mode)) {
    advancedDemo(lab, mode, control)
    return
  }
  const scrolling = mode === 'viewport' || mode === 'arrival'
  lab.scroller.style.display = scrolling ? 'block' : 'none'
  lab.region.style.display = mode === 'vue' || scrolling ? 'none' : 'grid'
  lab.sibling.style.display = mode === 'scopes' ? 'inline-block' : 'none'
  if (mode === 'pointer') {
    title.textContent = 'Follow, press, pulse'
    description.textContent =
      'Move inside the region. The button follows with a spring; press and pulse keep their own motion.'
    const scope = lab.rt.scope()
    const pointer = pointerFollow(scope, lab.region, {
      range: { x: [-90, 90], y: [-45, 45] },
      spring: { stiffness: 150, damping: 18 },
    })
    bind(scope, lab.target, { x: pointer.x, y: pointer.y })
    webPress(scope, lab.target)
    lab.target.textContent = 'Press'
    lab.target.addEventListener('click', () => scope.animate(lab.target, 'pulse'))
    control('reduced', 'Reduce motion', () => {
      lab.rt.configure({ reducedMotion: 'always' })
      status.textContent =
        'Pointer following settles at rest. Press and clicks stay available.'
    })
    control('restore', 'Restore motion', () => {
      lab.rt.configure({ reducedMotion: 'never' })
      status.textContent = 'Move again: old pointer input is not replayed.'
    })
    control('dispose', 'Dispose', () => {
      scope.dispose()
      status.textContent = 'Disposed: input, values, springs and bindings released.'
    })
  } else if (mode === 'viewport') {
    title.textContent = 'Enter when visible'
    description.textContent =
      'Scroll the cards into view. Cards that arrive together stagger in arrival order; scrolling out cancels pending entrances.'
    lab.scroller.style.height = '330px'
    lab.scroller.style.width = '600px'
    viewportEnter(lab.rt, lab.cards, {
      root: lab.scroller,
      once: false,
      keyframes: { y: [36, 0], opacity: [0, 1] },
      transition: { duration: 650, stagger: 130 },
    })
    control('remove', 'Remove last card', () => {
      lab.cards[2]!.remove()
      status.textContent =
        'Removed card: its observation and queued playback are cancelled.'
    })
    control('reduced', 'Reduce motion', () => {
      lab.rt.configure({ reducedMotion: 'always' })
      status.textContent = 'Content remains readable without decorative entrances.'
    })
  } else if (mode === 'arrival') {
    title.textContent = 'Arrival order'
    description.textContent =
      'A card that scrolls in alone starts at once. Tiles that arrive in the same pass follow one another by 160 ms.'
    document.body.style.padding = '20px'
    Object.assign(lab.scroller.style, {
      height: '500px',
      width: '100%',
      overscrollBehavior: 'contain',
    })
    const gap = '<div style="height: 300px"></div>'
    const card = (label: string, note: string) =>
      `<div class="card arrival"><strong>${label}</strong> · ${note}</div>`
    const tile = (label: string) =>
      `<div class="card arrival" style="flex: 1; text-align: center"><strong>${label}</strong></div>`
    lab.scroller.innerHTML = [
      card('01', 'visible at start'),
      card('02', 'visible at start'),
      gap,
      gap,
      card('03', 'alone'),
      gap,
      card('04', 'alone'),
      gap,
      `<div style="display: flex; gap: 10px">${tile('05')}${tile('06')}${tile('07')}</div>`,
      gap,
      card('08', 'alone'),
      gap,
    ].join('')
    viewportEnter(lab.rt, [...lab.scroller.querySelectorAll<HTMLElement>('.arrival')], {
      root: lab.scroller,
      threshold: 0.6,
      keyframes: { y: [48, 0], opacity: [0, 1] },
      transition: { duration: 700, stagger: 160 },
    })
    status.textContent = 'Card 08 is the eighth target and still starts at once.'
  } else if (mode === 'scopes') {
    title.textContent = 'One runtime, independent owners'
    description.textContent =
      'Retarget both springs, remove one interaction, and keep using the other.'
    const first = lab.rt.scope(),
      second = lab.rt.scope()
    const a = motionValue(first, 0),
      b = motionValue(second, 0)
    bind(first, lab.target, { x: springValue(first, a) })
    bind(second, lab.sibling, { x: springValue(second, b) })
    runPress(lab.rt, lab.target)
    lab.target.textContent = 'Press'
    let removed = false
    control('retarget', 'Retarget both', () => {
      if (!removed) a.set(a.get() ? 0 : 90)
      b.set(b.get() ? 0 : 150)
      status.textContent = removed
        ? 'The remaining owner continues. Host press is still independent.'
        : 'Both owners share one scheduler.'
    })
    control('remove', 'Dispose first owner', () => {
      first.dispose()
      removed = true
      status.textContent =
        'First owner disposed. The shared runtime and second spring remain alive.'
    })
    control('suspend', 'Suspend second', () => {
      second.suspend()
      status.textContent =
        'Second spring paused; its binding is released at the current position.'
    })
  } else {
    title.textContent = 'Vue: keep, replace, clean up'
    description.textContent =
      'Retarget a spring, pulse the button, then deactivate or replace its ref. Vue renders do not drive the frames.'
    lab.vue = lab.mountVue()
    control('unmount', 'Unmount', () => {
      lab.vue!.unmount()
      status.textContent =
        'Unmounted: continuous resources, observers and owned runtime released.'
    })
  }
}
