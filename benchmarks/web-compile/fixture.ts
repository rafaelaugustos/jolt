import { createWebRuntime } from '../../src/web/public.js'
import {
  compiledHaptic,
  compiledRuntime,
  inViewFallback,
  play,
} from '../../src/web/compiled.js'
import { haptic } from '../../src/web/entries/haptics.js'
import {
  animateBinding,
  hoverBinding,
  inViewBinding,
  pressBinding,
} from '../../src/web/frameworks/binding.js'

const stage = document.querySelector<HTMLElement>('#stage')!

function targets(count: number, className = '') {
  return Array.from({ length: count }, (_, index) => {
    const target = document.createElement('div')
    target.className = `target ${className}`.trim()
    target.style.setProperty('--i', String(index))
    target.style.setProperty('--n', String(count))
    stage.append(target)
    return target
  })
}

/** The element's `translate`, `rotate`, `scale` and `transform` as one matrix. */
function composed(style: CSSStyleDeclaration) {
  const matrix = new DOMMatrix()
  const translate = style.translate
  if (translate && translate !== 'none') {
    const [x = '0', y = '0', z = '0'] = translate.split(' ')
    matrix.translateSelf(parseFloat(x), parseFloat(y), parseFloat(z))
  }
  const rotate = style.rotate
  if (rotate && rotate !== 'none') {
    const parts = rotate.split(' ')
    const angle = parseFloat(parts.at(-1)!)
    if (parts.length === 1) matrix.rotateSelf(angle)
    else if (parts[0] === 'x') matrix.rotateAxisAngleSelf(1, 0, 0, angle)
    else if (parts[0] === 'y') matrix.rotateAxisAngleSelf(0, 1, 0, angle)
    else
      matrix.rotateAxisAngleSelf(
        Number(parts[0]),
        Number(parts[1]),
        Number(parts[2]),
        angle,
      )
  }
  const scale = style.scale
  if (scale && scale !== 'none') {
    const [x = '1', y = x] = scale.split(' ')
    matrix.scaleSelf(Number(x), Number(y))
  }
  if (style.transform !== 'none') matrix.multiplySelf(new DOMMatrix(style.transform))
  return matrix
}

/** Everything the browser renders for an element now, as plain numbers. */
function read(target: Element) {
  const style = getComputedStyle(target)
  const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform)
  const own = ['translate', 'scale', 'rotate'].map((name) => style.getPropertyValue(name))
  return {
    matrix: [...matrix.toFloat64Array()],
    composed: [...composed(style).toFloat64Array()],
    own,
    opacity: Number(style.opacity),
    background: style.backgroundColor,
    radius: parseFloat(style.borderTopLeftRadius),
  }
}

declare global {
  interface Window {
    compile: typeof compile
  }
}
const bindings = { animateBinding, hoverBinding, inViewBinding, pressBinding }
const compile = {
  createWebRuntime,
  compiledRuntime,
  haptic,
  compiledHaptic,
  inViewFallback,
  play,
  targets,
  read,
  stage,
  bindings,
}
window.compile = compile
