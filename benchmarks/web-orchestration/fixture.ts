import { demo } from './demo.js'
import { createWebRuntime as createEngine } from '../../src/web/runtime.js'
import { installValues } from '../../src/web/value-system.js'
import { exposeFeatures } from '../web-shared/features.js'
import { createScene } from '../../src/core/sampled-scene.js'
import { stageScene } from '../../src/core/scene-stage.js'
import { recordElements } from '../../src/web/record.js'
import { directedDocument, directedStaging } from './directed.js'

exposeFeatures()
/** The full engine, as `fullEngine()` installs it, with value playback. */
function createWebRuntime(...args: Parameters<typeof createEngine>) {
  const runtime = createEngine(...args)
  installValues(runtime)
  return runtime
}

export const lab = {
  createWebRuntime,
  createScene,
  stageScene,
  recordElements,
  directedDocument,
  directedStaging,
  makePath() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 600 180')
    svg.style.cssText = 'width:600px;height:180px'
    const path = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement
    path.setAttribute('d', 'M 10 90 C 100 0 200 180 400 90')
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', '#86c5b8')
    path.setAttribute('stroke-width', '6')
    path.setAttribute('stroke-linecap', 'round')
    svg.append(path)
    document.body.append(svg)
    return path
  },
  makeTarget() {
    const target = document.createElement('button')
    target.className = 'test-target'
    target.textContent = 'Motion'
    document.querySelector('#stage')!.append(target)
    return target
  },
}
Object.assign(window, { lab })
declare global {
  var lab: typeof import('./fixture.js').lab
  var rt: ReturnType<typeof createWebRuntime>
  var target: HTMLElement
}

const mode = new URLSearchParams(location.search).get('demo')
if (mode) demo(mode)
