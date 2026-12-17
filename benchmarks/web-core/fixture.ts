import { inspect } from '../../src/web/entries/diagnostics.js'
import { interaction } from '../../src/web/entries/interaction.js'
import { gestures, drag } from '../../src/web/entries/gestures.js'
import { haptic } from '../../src/web/entries/haptics.js'
import { bottomSheet } from '../../src/web/entries/bottom-sheet.js'
import { contextOf } from '../../src/web/context.js'
import { createWebRuntime, sequence, gestureRelations } from '../../src/web/public.js'
import { fullEngine } from '../../src/web/entries/engine.js'
import { withTimelineCues } from '../../src/web/entries/timeline.js'
import {
  bind,
  motionValue,
  playbackProgress,
  springValue,
} from '../../src/web/entries/values.js'
import { scrollLinked } from '../../src/web/entries/scroll.js'
import { dragValue } from '../../src/web/entries/value-drag.js'
import { press } from '../../src/web/entries/press.js'
import { engineFor } from '../../src/web/engine.js'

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
  inspect,
  gestures,
  drag,
  haptic,
  bottomSheet,
  gestureRelations,
  contextOf,
  createWebRuntime,
  sequence,
  fullEngine,
  withTimelineCues,
  playbackProgress,
  motionValue,
  springValue,
  bind,
  scrollLinked,
  press,
  dragValue,
  interaction,
  engineFor,
  targets,
  read,
  frame,
}
window.core = core
