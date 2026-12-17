/**
 * Observe a collection once per document/shadow root. Registration touches only
 * the incoming target's ancestors. A mutation can move a whole mounted subtree,
 * so reconcile roots after delivery, including hosts of nested shadow trees.
 */
export function watchMounts<T>(
  document: Document,
  targets: Map<HTMLElement, T>,
  detach: (element: HTMLElement) => void,
  refresh?: (entry: T) => void,
) {
  const observers = new Map<Node, MutationObserver>()
  const watch = (element: Node, keep?: Set<Node>) => {
    for (;;) {
      const root = element.getRootNode()
      keep?.add(root)
      if (!observers.has(root)) {
        const observer = new document.defaultView!.MutationObserver(changed)
        observer.observe(root, {
          childList: true,
          subtree: true,
          attributeFilter: refresh
            ? ['disabled', 'aria-disabled', 'aria-busy', 'inert', 'open', 'hidden']
            : undefined,
        })
        observers.set(root, observer)
      }
      if (root.nodeType !== 11 || !(root as ShadowRoot).host) return
      element = (root as ShadowRoot).host
    }
  }
  const prune = () => {
    if (targets.size && observers.size === 1 && observers.has(document)) return
    const keep = new Set<Node>()
    for (const element of targets.keys()) watch(element, keep)
    for (const [root, observer] of observers)
      if (!keep.has(root)) {
        observer.disconnect()
        observers.delete(root)
      }
  }
  let checking = false
  function changed(records: MutationRecord[]) {
    if (!refresh && !records.some((r) => r.removedNodes.length)) return
    checking = true
    try {
      for (const [element, entry] of [...targets]) {
        if (targets.get(element) !== entry) continue
        if (!element.isConnected || element.ownerDocument !== document) detach(element)
        else {
          if (element.getRootNode() !== document) watch(element)
          refresh?.(entry)
        }
      }
    } finally {
      checking = false
      prune()
    }
  }
  return (element?: HTMLElement) => {
    if (element) watch(element)
    else if (!checking) prune()
  }
}
