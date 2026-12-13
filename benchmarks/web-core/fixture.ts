import { createWebRuntime, sequence } from '../../src/web/public.js'
import { fullEngine } from '../../src/web/entries/engine.js'
import { press } from '../../src/web/entries/press.js'
import { withTimelineCues } from '../../src/web/entries/timeline.js'
import { playbackProgress } from '../../src/web/entries/values.js'

const stage = document.querySelector<HTMLElement>('#stage')!

function targets(count = 1, css = '') {
  return Array.from({ length: count }, () => {
    const target = document.createElement('div')
    target.className = 'target'
    target.style.cssText = css
    stage.append(target)
    return target
  })
}

/** Translation, scale, rotation and opacity as the browser renders them now. */
function read(target: Element) {
  const style = getComputedStyle(target)
  const matrix = new DOMMatrix(style.transform)
  return {
    x: matrix.m41,
    y: matrix.m42,
    scale: Math.hypot(matrix.m11, matrix.m12),
    rotate: (Math.atan2(matrix.m12, matrix.m11) * 180) / Math.PI,
    opacity: Number(style.opacity),
    background: style.backgroundColor,
    radius: parseFloat(style.borderTopLeftRadius),
  }
}

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve))

declare global {
  interface Window {
    core: typeof core
  }
}
const core = {
  createWebRuntime,
  sequence,
  fullEngine,
  press,
  withTimelineCues,
  playbackProgress,
  targets,
  read,
  frame,
}
window.core = core
