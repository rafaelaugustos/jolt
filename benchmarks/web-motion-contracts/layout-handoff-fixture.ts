import type { WebRuntime } from '../../src/web/public.js'
import { animateLayout } from '../../src/web/entries/layout.js'
import { dropZones } from '../../src/web/entries/gestures.js'

export function layoutHandoffStory(runtime: WebRuntime) {
  const stage = document.querySelector<HTMLElement>('#stage')!
  const status = document.querySelector<HTMLElement>('#status')!
  document.querySelector('nav')!.style.display = 'none'
  document.querySelector('h1')!.textContent = 'Release board'
  document.querySelector('main > p')!.textContent =
    'Drag the build to Ready while the columns move.'
  stage.innerHTML = `<button id="arrange">Arrange columns</button>
    <div id="columns" style="position:relative;height:350px;direction:ltr">
      <section id="backlog"><strong>Backlog</strong><div id="build">Release candidate</div></section>
      <section id="ready"><strong>Ready</strong></section>
    </div>`
  const element = (id: string) => document.getElementById(id)!
  const columns = element('columns'),
    backlog = element('backlog'),
    ready = element('ready')
  for (const col of [backlog, ready])
    col.style.cssText =
      'position:absolute;top:16px;width:210px;height:180px;padding:16px;background:#2c3e55;color:white;border-radius:12px;box-sizing:border-box;'
  ready.style.left = '290px'
  const card = element('build')
  card.style.cssText =
    'margin-top:24px;height:64px;display:grid;place-items:center;background:#a8efdb;color:#193d34;border-radius:8px;cursor:grab'
  let alternate = false
  function arrange() {
    alternate = !alternate
    return animateLayout(
      runtime,
      columns,
      () => {
        backlog.style.top = alternate ? '140px' : '16px'
        ready.style.top = alternate ? '106px' : '16px'
      },
      { size: false, type: 'tween', duration: 900, ease: 'linear' },
    )
  }
  let commits = 0
  const zones = dropZones(runtime, card, {
    targets: [{ id: 'ready', target: ready }],
    drag: { snap: [0] },
    onEnter: () => {
      ready.style.outline = '2px solid #a8efdb'
    },
    onLeave: () => {
      ready.style.outline = ''
    },
    onDrop: () => {
      commits++
      runtime.set(card, { x: 0, y: 0 })
      ready.append(card)
      status.textContent = `Ready · ${commits} build received`
    },
  })
  element('arrange').onclick = () => {
    arrange()
  }
  status.textContent = 'Ready for a move'
  return {
    arrange,
    zones,
    get commits() {
      return commits
    },
  }
}
