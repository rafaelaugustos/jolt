import { gestureRelations, type WebRuntime } from '../../src/web/public.js'
import { replaySensor } from '../../src/web/testing.js'
import { animateLayout } from '../../src/web/entries/layout.js'
import { drag as webDrag } from '../../src/web/entries/gestures.js'
import { press as webPress } from '../../src/web/entries/press.js'
import { sensor } from '../../src/web/entries/sensors.js'
import { bind } from '../../src/web/entries/values.js'

export function portableStory(
  runtime: WebRuntime,
  mode: 'layout' | 'block' | 'press' | 'replay',
) {
  const stage = document.querySelector<HTMLElement>('#stage')!,
    status = document.querySelector<HTMLElement>('#status')!
  document.querySelector('nav')!.style.display = 'none'
  document.querySelector('h1')!.textContent = 'Jolt · Portable controls'
  const subtitle = document.querySelector('main > p')!
  stage.style.padding = '28px'
  stage.innerHTML = ''
  const element = (id: string) => document.getElementById(id)!
  const message = (text: string) => {
    status.textContent = text
  }
  if (mode === 'layout') {
    subtitle.textContent =
      'Resize at the leading edge. Text stays anchored while neighboring rows move.'
    stage.innerHTML =
      '<button id="resize">Expand rows</button><div style="display:flex;gap:32px;margin-top:24px"><section id="ltr" dir="ltr"><div class="growing">LTR · top-left</div><p>Following row</p></section><section id="rtl" dir="rtl"><div class="growing">RTL · top-right</div><p>Following row</p></section></div>'
    for (const host of stage.querySelectorAll<HTMLElement>('section')) {
      host.style.cssText = 'width:350px;background:#26394e;min-height:210px'
      const child = host.firstElementChild as HTMLElement
      child.style.cssText =
        'width:220px;height:70px;background:#63e3c2;color:#10111c;padding:16px'
    }
    message('Top and leading edges · size: false')
    let expanded = false
    element('resize').onclick = async () => {
      expanded = !expanded
      await Promise.all(
        ['ltr', 'rtl'].map(
          (id) =>
            animateLayout(
              runtime,
              element(id),
              () => {
                const child = element(id).firstElementChild as HTMLElement
                child.style.width = expanded ? '310px' : '220px'
                child.style.height = expanded ? '140px' : '70px'
              },
              { size: false, type: 'tween', duration: 650, ease: 'linear' },
            ).finished,
        ),
      )
      message('Top and leading edges stayed fixed · size: false')
    }
    return {}
  }
  if (mode === 'block') {
    subtitle.textContent =
      'One drag wins. The losing drag returns to rest before the contact ends.'
    stage.innerHTML =
      '<button id="reverse">Switch winner</button><div id="parent" style="position:relative;margin-top:20px;width:600px;height:250px;background:#315c91;padding:20px">Outer drag<div id="child" style="margin:40px 0 0 90px;width:300px;height:100px;background:#a7a4ff;padding:24px;color:#10111c">Inner drag · drag here</div></div>'
    const outer = webDrag(runtime, element('parent'), {
        axis: 'x',
        snap: [0],
        onMove: show,
      }),
      inner = webDrag(runtime, element('child'), { axis: 'x', snap: [0], onMove: show })
    let winner = 'inner',
      relation = gestureRelations([{ gesture: inner, other: outer, relation: 'block' }])
    function show() {
      message(
        `${winner} wins · outer ${outer.position.x.toFixed(0)} px · inner ${inner.position.x.toFixed(0)} px`,
      )
    }
    show()
    element('reverse').onclick = () => {
      relation.dispose()
      winner = winner === 'inner' ? 'outer' : 'inner'
      relation = gestureRelations([
        {
          gesture: winner === 'inner' ? inner : outer,
          other: winner === 'inner' ? outer : inner,
          relation: 'block',
        },
      ])
      show()
    }
    return { outer, inner }
  }
  if (mode === 'press') {
    subtitle.textContent =
      'A card can be pressed or swiped. A swipe cancels its press and click.'
    stage.innerHTML =
      '<div id="carousel" style="width:640px;padding:24px;background:#315c91;border-radius:16px"><button id="press-card" style="width:560px;height:140px;font-size:24px;background:#a7a4ff;color:#10111c">Tap me · or swipe this card</button><p>Editable controls keep their own input</p><input id="editor" value="You can still edit this text" style="font-size:18px;width:100%;padding:12px"></div>'
    let clicks = 0
    const press = webPress(runtime, element('press-card'), { scale: 0.95 })
    const drag = webDrag(runtime, element('carousel'), {
      axis: 'x',
      dragFromPress: true,
      snap: [0],
      onMove: () => message(`Swiping · clicks ${clicks} · pressed ${press.pressed}`),
      onSettle: () => message(`At rest · clicks ${clicks}`),
    })
    gestureRelations([{ gesture: drag, other: press, relation: 'block' }])
    element('press-card').onclick = () => {
      clicks++
      message(`Button activated · clicks ${clicks}`)
    }
    message('Tap or swipe · clicks 0')
    return {
      drag,
      press,
      get clicks() {
        return clicks
      },
    }
  }
  subtitle.textContent =
    'The same explicit controls on Web, iOS and Android. These samples are synthetic.'
  stage.innerHTML =
    '<div style="height:100px;background:#26394e;margin-bottom:28px;padding:20px"><div id="sensor-dot" style="width:60px;height:60px;border-radius:50%;background:#a7a4ff"></div></div><div style="display:flex;gap:10px"><button id="advance">Advance 600 ms</button><button id="pause">Pause / resume</button><button id="stop">Stop replay</button></div><p>Manual clock · 0 → 600 → 1200 → 1800 ms</p>'
  const source = sensor(runtime, 'acceleration', {
    reducedMotion: 'continue',
    coordinates: 'device',
  })
  bind(runtime, element('sensor-dot'), { x: source.x })
  const replay = replaySensor(
    source,
    [0, 600, 1200, 1800].map((time) => ({ time, values: [time / 4, 0, 0] })),
    { manual: true },
  )
  replay.advanceTo(0)
  function show() {
    message(
      `${replay.disposed ? 'Finished' : replay.paused ? 'Paused' : 'Playing'} · ${replay.time} ms · sample source: ${source.snapshot().sampleSource}`,
    )
  }
  element('advance').onclick = () => {
    if (!replay.paused && !replay.disposed)
      replay.advanceTo(Math.min(1800, replay.time + 600))
    show()
  }
  element('pause').onclick = () => {
    if (replay.paused) replay.play()
    else replay.pause()
    show()
  }
  element('stop').onclick = () => {
    replay.stop()
    show()
  }
  show()
  return { replay, source }
}
