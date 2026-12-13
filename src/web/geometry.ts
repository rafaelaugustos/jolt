/** The DOM parent chain can continue beyond an element's rendered coordinate root. */
export function topLayer(element: Element): boolean {
  if (element.matches(':modal') || element === element.ownerDocument.fullscreenElement)
    return true
  try {
    if (element.matches(':popover-open')) return true
  } catch {
    /* Older engines have no popover selector. */
  }
  // Discrete overlay transitions can retain top-layer placement during closing.
  return (
    element.ownerDocument
      .defaultView!.getComputedStyle(element)
      .getPropertyValue('overlay') === 'auto'
  )
}

/** Includes the top-layer root, whose own transform still affects descendants. */
export function* renderedAncestors(target: Element): Generator<Element> {
  let node: Element | null = target
  while (node) {
    yield node
    if (topLayer(node)) return
    node = node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null
  }
}

export function identityTransform(element: Element, css: CSSStyleDeclaration): boolean {
  const view = element.ownerDocument.defaultView! as Window & typeof globalThis
  const matrix = new view.DOMMatrixReadOnly(
    css.transform === 'none' ? undefined : css.transform,
  )
  return (
    matrix.isIdentity &&
    (css.translate === 'none' ||
      css.translate.split(/\s+/).every((v) => parseFloat(v) === 0)) &&
    (css.rotate === 'none' || /^(?:z\s+)?0(?:deg|rad|turn|grad)?$/.test(css.rotate)) &&
    (css.scale === 'none' || css.scale.split(/\s+/).every((v) => Number(v) === 1))
  )
}

/** Pure 2D translations preserve the viewport's distances and angles. */
export function translationTransform(
  element: Element,
  css: CSSStyleDeclaration,
): boolean {
  const view = element.ownerDocument.defaultView! as Window & typeof globalThis
  const matrix = new view.DOMMatrixReadOnly(
    css.transform === 'none' ? undefined : css.transform,
  )
  const translation = css.translate === 'none' ? [] : css.translate.split(/\s+/)
  return (
    matrix.is2D &&
    matrix.a === 1 &&
    matrix.b === 0 &&
    matrix.c === 0 &&
    matrix.d === 1 &&
    (translation.length < 3 || parseFloat(translation[2]!) === 0) &&
    (css.rotate === 'none' || /^(?:z\s+)?0(?:deg|rad|turn|grad)?$/.test(css.rotate)) &&
    (css.scale === 'none' || css.scale.split(/\s+/).every((v) => Number(v) === 1))
  )
}

/** Validate only ancestors participating in this rendered coordinate space. */
export function assertDragSpace(
  target: HTMLElement,
  baselineIdentity: boolean,
  translatedAncestors: boolean | ((node: Element) => boolean) = false,
) {
  if (!baselineIdentity)
    throw new TypeError('Drag requires an identity static CSS transform baseline.')
  const view = target.ownerDocument.defaultView!
  for (const node of renderedAncestors(target)) {
    const css = view.getComputedStyle(node)
    if (
      (css.zoom && css.zoom !== '1' && css.zoom !== 'normal') ||
      css.perspective !== 'none' ||
      (node !== target &&
        !identityTransform(node, css) &&
        !(
          translationTransform(node, css) &&
          (typeof translatedAncestors === 'function'
            ? translatedAncestors(node)
            : translatedAncestors)
        ))
    )
      throw new TypeError(
        'Drag does not support transformed or zoomed ancestors inside its rendered coordinate root. Use an untransformed drag surface inside a modal dialog/popover, or remove the affecting transform.',
      )
  }
}
