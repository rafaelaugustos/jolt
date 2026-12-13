import { createWebRuntime } from './public.js'
import type { WebAnimation, WebRuntime } from './public.js'
import type { AnimateOptions, Keyframes, SpringName } from './types.js'

type Call = { animation: string | Keyframes; options?: AnimateOptions | SpringName }

const watched = new Map<string, Call>()
let fallback:
  | { runtime: WebRuntime; observer: IntersectionObserver; seen: WeakSet<Element> }
  | undefined

function watch(element: Element) {
  if (!fallback || fallback.seen.has(element)) return
  for (const className of element.classList)
    if (watched.has(className)) {
      fallback.seen.add(element)
      fallback.observer.observe(element)
      return
    }
}

function scan(root: ParentNode) {
  for (const className of watched.keys())
    for (const element of root.querySelectorAll(`.${CSS.escape(className)}`))
      watch(element)
}

/**
 * Plays `v-motion:inview` with the Web core in browsers without view timelines, which
 * skip the compiled rule. The motion runs once, in time, when the element scrolls in;
 * elements already on screen when this runs stay as they are.
 */
export function inViewFallback(calls: Readonly<Record<string, Call>>) {
  const document = globalThis.document
  if (!document?.defaultView?.IntersectionObserver) return
  for (const [className, call] of Object.entries(calls)) watched.set(className, call)
  if (!fallback) {
    const runtime = createWebRuntime(document)
    const pending = new WeakMap<Element, WebAnimation>()
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement
        const handle = pending.get(element)
        if (!handle) {
          observer.unobserve(element)
          if (entry.isIntersecting || !element.isConnected) continue
          const className = [...element.classList].find((name) => watched.has(name))!
          const { animation, options } = watched.get(className)!
          const held = runtime.animate(element, animation as Keyframes, options)
          held.pause()
          held.progress = 0
          pending.set(element, held)
          observer.observe(element)
        } else if (entry.isIntersecting) {
          observer.unobserve(element)
          pending.delete(element)
          handle.play()
        }
      }
    })
    fallback = { runtime, observer, seen: new WeakSet() }
    new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes)
          if (node instanceof Element) {
            watch(node)
            scan(node)
          }
    }).observe(document.documentElement, { childList: true, subtree: true })
  }
  scan(document)
}
