import { createWebRuntime } from '../../src/web/public.js'
import { compiledRuntime, play } from '../../src/web/compiled.js'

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

/** Everything the browser renders for an element now, as plain numbers. */
function read(target: Element) {
  const style = getComputedStyle(target)
  const matrix = new DOMMatrix(style.transform === 'none' ? undefined : style.transform)
  const own = ['translate', 'scale', 'rotate'].map((name) => style.getPropertyValue(name))
  return {
    matrix: [...matrix.toFloat64Array()],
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
const compile = { createWebRuntime, compiledRuntime, play, targets, read, stage }
window.compile = compile
