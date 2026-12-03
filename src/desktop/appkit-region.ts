import type { DesktopRect, DesktopScrollSource, DesktopPointerSource } from './region.js'

// The NativeScript bridge exposes AppKit classes after objc.import('AppKit').
const api = globalThis as any
type NSRect = {
  origin: { x: number; y: number }
  size: { width: number; height: number }
}
const rect = (box: NSRect): DesktopRect => ({
  x: box.origin.x,
  y: box.origin.y,
  width: box.size.width,
  height: box.size.height,
})
/** Frame in the native superview's layout coordinates, before layer transforms. */
export const layoutFrame = (view: object): DesktopRect =>
  rect((view as { frame: NSRect }).frame)

export function scrollSource(scrollView: any): DesktopScrollSource {
  const clip = scrollView.contentView
  const document = scrollView.documentView
  if (!clip || !document)
    throw new TypeError('Expected an NSScrollView with a document view.')
  function normalized(box: NSRect) {
    const frame = rect(box)
    if (!document.flipped)
      frame.y =
        document.bounds.origin.y + document.bounds.size.height - frame.y - frame.height
    return frame
  }
  return {
    viewport: () => normalized(clip.documentVisibleRect),
    frame(target) {
      const view = target as any
      return normalized(document.convertRectFromView(view.frame, view.superview))
    },
    subscribe(listener) {
      clip.postsBoundsChangedNotifications = true
      const center = api.NSNotificationCenter.defaultCenter
      const token = center.addObserverForNameObjectQueueUsingBlock(
        'NSViewBoundsDidChangeNotification',
        clip,
        null,
        listener,
      )
      return () => center.removeObserver(token)
    },
  }
}

// A view can leave a still-visible window without an occlusion notification.
let windowProbeClass: any
export function watchViewWindow(view: any, changed: () => void) {
  if (!api.NSView || !api.NativeClass || !view.addSubview) return () => {}
  if (!windowProbeClass) {
    class JoltWindowAttachment extends api.NSView {
      static {
        api.NativeClass(this)
      }
      declare changed?: () => void
      viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        this.changed?.()
      }
    }
    windowProbeClass = JoltWindowAttachment
  }
  const probe = windowProbeClass.new()
  probe.hidden = true
  probe.setAccessibilityElement(false)
  probe.changed = changed
  view.addSubview(probe)
  return () => {
    probe.changed = undefined
    probe.removeFromSuperview()
  }
}

let responder: any
function trackingResponder() {
  if (!responder) {
    class JoltRegionTracking extends api.NSResponder {
      static {
        api.NativeClass(this)
      }
      declare move: (event: any) => void
      declare leave: () => void
      mouseEntered(event: any) {
        this.move(event)
      }
      mouseMoved(event: any) {
        this.move(event)
      }
      mouseExited() {
        this.leave()
      }
    }
    responder = JoltRegionTracking
  }
  return responder.new()
}
export function pointerSource(view: any): DesktopPointerSource {
  return {
    subscribe(listener) {
      const owner = trackingResponder()
      owner.move = (event: any) => {
        const at = view.convertPointFromView(event.locationInWindow, null)
        const { origin, size } = view.bounds
        if (!size.width || !size.height) return listener(null)
        listener({
          x: Math.max(-1, Math.min(1, (2 * (at.x - origin.x)) / size.width - 1)),
          y: Math.max(-1, Math.min(1, (2 * (at.y - origin.y)) / size.height - 1)),
        })
      }
      owner.leave = () => listener(null)
      let inside = false
      // Controls may handle mouseMoved: in their own responder chain. Observe
      // moves without consuming them so an NSButton keeps its native action.
      const monitor = api.NSEvent.addLocalMonitorForEventsMatchingMaskHandler(
        api.NSEventMask.MouseMoved | api.NSEventMask.LeftMouseDragged,
        (event: any) => {
          const point = view.convertPointFromView(event.locationInWindow, null)
          const bounds = view.bounds
          const hit =
            event.windowNumber === view.window?.windowNumber &&
            point.x >= bounds.origin.x &&
            point.y >= bounds.origin.y &&
            point.x < bounds.origin.x + bounds.size.width &&
            point.y < bounds.origin.y + bounds.size.height
          if (hit) owner.move(event)
          else if (inside) owner.leave()
          inside = hit
          return event
        },
      )
      const flags = api.NSTrackingAreaOptions
      const area = api.NSTrackingArea.alloc().initWithRectOptionsOwnerUserInfo(
        view.bounds,
        flags.MouseMoved |
          flags.MouseEnteredAndExited |
          flags.ActiveInKeyWindow |
          flags.InVisibleRect,
        owner,
        null,
      )
      view.addTrackingArea(area)
      const center = api.NSNotificationCenter.defaultCenter
      const resignation = center.addObserverForNameObjectQueueUsingBlock(
        'NSWindowDidResignKeyNotification',
        view.window,
        null,
        () => listener(null),
      )
      return () => {
        api.NSEvent.removeMonitor(monitor)
        view.removeTrackingArea(area)
        center.removeObserver(resignation)
        owner.move = owner.leave = () => {}
      }
    },
  }
}
