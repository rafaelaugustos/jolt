import type { WebReorderOptions } from '../../src/web/reorder.js'

/** Small windowed renderer used to exercise the public adapter while DOM rows recycle. */
export function virtualList(
  viewport: HTMLElement,
  keys: string[],
  commit: (key: string, index: number) => void,
): WebReorderOptions<string> {
  const height = 46
  viewport.style.cssText = 'height:100%;overflow:auto;position:relative'
  const content = document.createElement('div')
  content.style.cssText = `position:relative;height:${height * keys.length}px`
  viewport.append(content)
  const mounted = new Map<string, HTMLElement>()
  let pinned: string | undefined

  function render() {
    const first = Math.max(0, Math.floor(viewport.scrollTop / height) - 1)
    const last = Math.min(
      keys.length,
      first + Math.ceil(viewport.clientHeight / height) + 3,
    )
    const visible = new Set(keys.slice(first, last))
    if (pinned) visible.add(pinned)
    const pool: HTMLElement[] = []
    for (const [key, row] of mounted) {
      if (visible.has(key)) continue
      mounted.delete(key)
      pool.push(row)
    }
    for (const key of visible) {
      let row = mounted.get(key)
      if (!row) {
        row = pool.pop() ?? document.createElement('div')
        row.style.cssText =
          'position:absolute;left:10px;right:10px;height:42px;border-radius:8px;background:#304764;padding:4px 14px;display:flex;align-items:center;justify-content:space-between'
        if (!row.firstElementChild)
          row.innerHTML = '<span></span><button data-grip>Move</button>'
        row.firstElementChild!.textContent = 'Trail ' + key
        row.lastElementChild!.setAttribute('aria-label', 'Move trail ' + key)
        row.dataset.key = key
        if (!row.isConnected) content.append(row)
        mounted.set(key, row)
      }
      row.style.top = keys.indexOf(key) * height + 'px'
      row.style.background = key === pinned ? '#425f98' : '#304764'
    }
    for (const spare of pool) spare.remove()
  }
  render()
  viewport.addEventListener('scroll', render)
  return {
    items: () => Array.from(mounted, ([key, target]) => ({ key, target })),
    handle: '[data-grip]',
    virtual: {
      keys: () => keys,
      offsetAt: (index) => index * height,
      indexAt: (offset) =>
        Math.min(keys.length - 1, Math.max(0, Math.floor(offset / height))),
      retain(key) {
        pinned = key
        render()
        return () => {
          pinned = undefined
          render()
        }
      },
    },
    edge: { size: 84, speed: 10000 },
    onCommit(move) {
      keys.splice(move.fromIndex, 1)
      keys.splice(move.toIndex, 0, move.key)
      render()
      commit(move.key, move.toIndex)
    },
  }
}
