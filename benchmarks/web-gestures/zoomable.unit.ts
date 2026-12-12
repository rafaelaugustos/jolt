import { describe, expect, it, vi } from 'vitest'
import { createZoomable, type WebZoomable } from '../../src/web/zoomable.js'
import type { WebGesturesOptions, WebGestures } from '../../src/web/gestures.js'
import type { InteractionHost } from '../../src/web/interaction.js'
import { FrameScheduler } from '../../src/web/scheduler.js'
import { NumericValue } from '../../src/web/value.js'

// Isolate the zoom controller from DOM event dispatch and CSS ownership. Browser
// regressions exercise those adapters and the real gesture/animation runtime.
vi.mock('../../src/web/interaction.js', async (original) => ({
  ...(await original<typeof import('../../src/web/interaction.js')>()),
  inputEvents: () => ({ on: vi.fn(), dispose: vi.fn() }),
  ownStyle: () => vi.fn(),
  ownAttribute: () => vi.fn(),
}))

function scene(reduced: boolean, onSettled: () => void) {
  const error = vi.fn()
  const scheduler = new FrameScheduler({
    now: () => 0,
    request: () => 1,
    cancel: vi.fn(),
    error,
  })
  class Observer {
    observe = vi.fn()
    disconnect = vi.fn()
  }
  class Image {}
  const document = {
    defaultView: {
      HTMLImageElement: Image,
      ResizeObserver: Observer,
      MutationObserver: Observer,
      getComputedStyle: () => ({ objectFit: 'contain' }),
    },
  }
  const viewport = {
    ownerDocument: document,
    isConnected: true,
    clientWidth: 600,
    clientHeight: 400,
    hasAttribute: () => false,
  }
  const image = Object.assign(new Image(), {
    ownerDocument: document,
    parentElement: viewport,
    isConnected: true,
    complete: true,
    naturalWidth: 1200,
    naturalHeight: 800,
    clientWidth: 600,
    clientHeight: 400,
  }) as unknown as HTMLImageElement
  const backdrop = { ownerDocument: document } as unknown as HTMLElement,
    chrome = { ownerDocument: document } as unknown as HTMLElement
  const opacity = new NumericValue(scheduler, 1, error, vi.fn())
  const setOpacity = vi.spyOn(opacity, 'set')
  let callbacks: WebGesturesOptions, finish: (() => void) | undefined
  let position = { x: 0, y: 0, scale: 1, rotate: 0 }
  const gesture = {
    get position() {
      return position
    },
    play: vi.fn(),
    pause: vi.fn(),
    cancel: vi.fn(),
    updateBounds: vi.fn(),
    jumpTo(next: Partial<typeof position>) {
      position = { ...position, ...next }
    },
    settleTo(next: Partial<typeof position>) {
      const settle = () => {
        position = { ...position, ...next }
        callbacks.onSettled?.({ ...position } as never)
      }
      if (reduced) settle()
      else finish = settle
    },
    dispose: vi.fn(),
  }
  const bindings: { target: HTMLElement; dispose: ReturnType<typeof vi.fn> }[] = []
  const host = {
    scheduler,
    error,
    layer: () => 'zoom-test',
    motionValue: () => opacity,
    gestures: (_target: HTMLElement, options: WebGesturesOptions) => {
      callbacks = options
      return gesture as unknown as WebGestures
    },
    bindLayer: (target: HTMLElement) => {
      const binding = { target, dispose: vi.fn() }
      bindings.push(binding)
      return binding
    },
    refresh: vi.fn(),
    register: () => vi.fn(),
  } as unknown as Parameters<typeof createZoomable>[2]
  const zoom = createZoomable(image, { backdrop, chrome, onSettled }, host)
  return {
    zoom,
    opacity,
    setOpacity,
    error,
    bindings,
    gesture,
    finish: () => finish?.(),
  }
}

describe('Web photo callback disposal', () => {
  for (const mode of ['unanimated', 'animated', 'reduced'] as const)
    for (const paused of [false, true])
      it(`allows disposal during ${mode} reset${paused ? ' while paused' : ''}`, () => {
        let zoom: WebZoomable,
          closing = false,
          writesAtDisposal = 0,
          pausesAtDisposal = 0
        const settled = vi.fn(() => {
          if (!closing) return
          expect(zoom.state.scale).toBe(1)
          zoom.dispose()
          writesAtDisposal = s.setOpacity.mock.calls.length
          pausesAtDisposal = s.gesture.pause.mock.calls.length
        })
        const s = scene(mode === 'reduced', settled)
        zoom = s.zoom
        zoom.zoomTo(2, undefined, false)
        settled.mockClear()
        if (paused) zoom.pause()
        closing = true
        expect(() => zoom.reset(mode !== 'unanimated')).not.toThrow()
        if (mode === 'animated') {
          expect(settled).not.toHaveBeenCalled()
          expect(() => s.finish()).not.toThrow()
        }
        expect(settled).toHaveBeenCalledOnce()
        expect(zoom.disposed).toBe(true)
        expect(zoom.ready).toBe(false)
        expect(s.opacity.disposed).toBe(true)
        expect(s.gesture.dispose).toHaveBeenCalledOnce()
        // Both optional opacity targets and the image transform must be released.
        expect(s.bindings).toHaveLength(3)
        for (const binding of s.bindings) expect(binding.dispose).toHaveBeenCalledOnce()
        expect(s.setOpacity).toHaveBeenCalledTimes(writesAtDisposal)
        expect(s.gesture.pause).toHaveBeenCalledTimes(pausesAtDisposal)
        expect(s.error).not.toHaveBeenCalled()
      })
})
