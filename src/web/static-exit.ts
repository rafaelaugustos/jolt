// Static DOM for a keyed layout exit. Keep native control appearance and inert
// SVG geometry, without copying identity, event handlers or document references.
type Realm = Window & typeof globalThis
const svgElements = new Set(
  'svg g path circle ellipse rect line polyline polygon title desc'.split(' '),
)
const geometry = new Set(
  'viewBox preserveAspectRatio d points x y x1 y1 x2 y2 width height cx cy r rx ry pathLength transform'.split(
    ' ',
  ),
)
const formInputs = new Set(
  'checkbox radio text email search tel url number range button submit reset'.split(' '),
)

function unsupported(): never {
  throw new Error('unsupported-target')
}

export function freezeStyle(style: CSSStyleDeclaration, css: CSSStyleDeclaration) {
  for (const name of css) style.setProperty(name, css.getPropertyValue(name))
  style.animation = 'none'
  style.transition = 'none'
  style.pointerEvents = 'none'
}

function generated(source: HTMLElement, pseudo: string, view: Realm) {
  const css = view.getComputedStyle(source, pseudo),
    content = css.content
  if (
    css.display === 'none' ||
    content === 'none' ||
    content === 'normal' ||
    (content === '-moz-alt-content' &&
      source instanceof view.HTMLImageElement &&
      source.complete)
  )
    return
  // The computed value serializes a literal string in quotes. Counters,
  // images and layout-dependent generation retain the immediate fallback.
  if (!/^"(?:[^"\\]|\\[\s\S])*"$/.test(content)) unsupported()
  const text = content
    .slice(1, -1)
    .replace(
      /\\([\da-fA-F]{1,6})\s?|\\([\s\S])/g,
      (_, hex: string | undefined, char: string) => {
        if (!hex) return char
        const cp = parseInt(hex, 16)
        return String.fromCodePoint(
          cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? cp : 0xfffd,
        )
      },
    )
  return { css, text }
}

export function staticExitTree(root: HTMLElement, budget: { remaining: number }) {
  const doc = root.ownerDocument,
    view = doc.defaultView! as Realm
  let remaining = budget.remaining
  function spend() {
    if (--remaining < 0) unsupported()
  }
  function copy(source: Element): HTMLElement | SVGElement {
    spend()
    const name = source.localName
    const css = view.getComputedStyle(source)
    let target: HTMLElement | SVGElement
    const html = source instanceof view.HTMLElement
    if (source instanceof view.SVGElement) {
      if (
        !svgElements.has(name) ||
        [
          'fill',
          'stroke',
          'filter',
          'mask',
          'clip-path',
          'marker-start',
          'marker-mid',
          'marker-end',
        ].some((key) => css.getPropertyValue(key).includes('url('))
      )
        unsupported()
      target = doc.createElementNS('http://www.w3.org/2000/svg', name)
      for (const attr of source.attributes) {
        if (geometry.has(attr.name)) target.setAttribute(attr.name, attr.value)
      }
    } else if (html) {
      if (
        name.includes('-') ||
        source.hasAttribute('is') ||
        source.shadowRoot ||
        source.matches(
          'script,style,link,iframe,object,embed,canvas,video,audio,template,base,meta,frame,frameset,portal,slot',
        )
      )
        unsupported()
      if (source instanceof view.HTMLInputElement && !formInputs.has(source.type))
        unsupported()
      target = doc.createElement(name)
      target.inert = true
      target.tabIndex = -1
      if (
        source instanceof view.HTMLImageElement &&
        target instanceof view.HTMLImageElement
      ) {
        if (!source.complete || !source.naturalWidth) unsupported()
        target.src = source.currentSrc || source.src
        target.alt = ''
      }
      if (
        source instanceof view.HTMLTableCellElement &&
        target instanceof view.HTMLTableCellElement
      ) {
        target.colSpan = source.colSpan
        target.rowSpan = source.rowSpan
      }
      if (
        source instanceof view.HTMLButtonElement &&
        target instanceof view.HTMLButtonElement
      ) {
        target.type = 'button'
        target.disabled = source.disabled
      }
      if (
        source instanceof view.HTMLInputElement &&
        target instanceof view.HTMLInputElement
      ) {
        target.type = source.type
        for (const attr of ['min', 'max', 'step', 'size', 'placeholder']) {
          if (source.hasAttribute(attr))
            target.setAttribute(attr, source.getAttribute(attr)!)
        }
        target.value = source.value
        target.checked = source.checked
        target.indeterminate = source.indeterminate
        target.disabled = source.disabled
      }
      if (
        source instanceof view.HTMLTextAreaElement &&
        target instanceof view.HTMLTextAreaElement
      ) {
        target.value = source.value
        target.placeholder = source.placeholder
        target.disabled = source.disabled
      }
      if (
        source instanceof view.HTMLSelectElement &&
        target instanceof view.HTMLSelectElement
      ) {
        target.multiple = source.multiple
        if (source.hasAttribute('size')) target.size = source.size
        target.disabled = source.disabled
      }
      if (
        source instanceof view.HTMLOptGroupElement &&
        target instanceof view.HTMLOptGroupElement
      )
        target.label = source.label
    } else unsupported()

    freezeStyle(target.style, css)
    const addPseudo = (pseudo: string) => {
      if (!html) return
      const shape = generated(source, pseudo, view)
      if (!shape) return
      spend()
      const span = doc.createElement('span')
      freezeStyle(span.style, shape.css)
      span.style.content = 'normal'
      if (shape.text) spend()
      span.textContent = shape.text
      target.append(span)
    }
    addPseudo('::before')
    for (const child of source.childNodes) {
      if (child instanceof view.Element) target.append(copy(child))
      else if (child.nodeType === 3) {
        spend()
        target.append(doc.createTextNode(child.textContent ?? ''))
      }
    }
    addPseudo('::after')
    if (
      source instanceof view.HTMLOptionElement &&
      target instanceof view.HTMLOptionElement
    ) {
      target.label = source.label
      target.disabled = source.disabled
      target.defaultSelected = source.selected
      target.selected = source.selected
    }
    if (
      source instanceof view.HTMLSelectElement &&
      target instanceof view.HTMLSelectElement &&
      !source.multiple
    )
      target.selectedIndex = source.selectedIndex
    return target
  }
  const result = copy(root) as HTMLElement
  budget.remaining = remaining
  return result
}
