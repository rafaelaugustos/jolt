const api = globalThis as any
const clocks = new Map<string, { link: any; target: any; tasks: Set<() => void> }>()
let targetType: any

function displayTarget() {
  if (!targetType) {
    class JoltDisplayTarget extends api.NSObject {
      static ObjCExposedMethods = {
        tick: { returns: api.interop.types.void, params: [api.interop.types.id] },
      }
      static {
        api.NativeClass(this)
      }
      declare frame: () => void
      tick(_link: unknown) {
        this.frame()
      }
    }
    targetType = JoltDisplayTarget
  }
  return targetType.new()
}

// The 0.5 Node-API metadata predates the macOS 14 display-link selectors.
// NSInvocation uses their signatures from the installed framework.
export function invokeAppKit(
  object: any,
  selector: string,
  args: readonly (readonly [any, unknown])[],
  result = false,
) {
  const invocation = api.NSInvocation.invocationWithMethodSignature(
    object.methodSignatureForSelector(selector),
  )
  invocation.target = object
  invocation.selector = selector
  const references = args.map(([type, value]) => new api.interop.Reference(type, value))
  references.forEach((ref, i) => invocation.setArgumentAtIndex(ref, i + 2))
  invocation.invoke()
  if (result) {
    const returned = new api.interop.Reference(api.interop.types.id)
    invocation.getReturnValue(returned)
    return returned.value
  }
}

/** A display link is allocated on first demand and invalidated on last release. */
export function onDisplayFrame(view: any, task: () => void) {
  const screen = view?.window?.screen ?? api.NSScreen.mainScreen
  if (!screen?.respondsToSelector('displayLinkWithTarget:selector:'))
    throw new Error('AppKit motion values require a display link on macOS 14 or later.')
  const key = String(screen.deviceDescription.objectForKey('NSScreenNumber'))
  let clock = clocks.get(key)
  if (!clock) {
    const tasks = new Set<() => void>(),
      target = displayTarget()
    target.frame = () => {
      for (const callback of [...tasks]) callback()
    }
    const types = api.interop.types
    const link = invokeAppKit(
      screen,
      'displayLinkWithTarget:selector:',
      [
        [types.id, target],
        [types.selector, 'tick'],
      ],
      true,
    )
    for (const mode of [
      'kCFRunLoopDefaultMode',
      'NSEventTrackingRunLoopMode',
      'NSModalPanelRunLoopMode',
    ])
      invokeAppKit(link, 'addToRunLoop:forMode:', [
        [types.id, api.NSRunLoop.mainRunLoop],
        [types.id, api.NSString.stringWithString(mode)],
      ])
    clock = { link, target, tasks }
    clocks.set(key, clock)
  }
  clock.tasks.add(task)
  return () => {
    if (clock.tasks.delete(task) && !clock.tasks.size) {
      invokeAppKit(clock.link, 'invalidate', [])
      clock.target.frame = () => {}
      clocks.delete(key)
    }
  }
}

let scale = 1
let policy: 'user' | 'always' | 'never' = 'user'
const changes = new Set<() => void>()
export const appKitTimeScale = () => scale
export function configure(options: {
  timeScale?: number
  reducedMotion?: typeof policy
}) {
  const { timeScale, reducedMotion } = options
  if (timeScale !== undefined && (!Number.isFinite(timeScale) || timeScale <= 0))
    throw new RangeError('timeScale must be positive and finite.')
  if (reducedMotion !== undefined && !['always', 'never', 'user'].includes(reducedMotion))
    throw new TypeError('Unknown reduced motion policy.')
  if (timeScale !== undefined) scale = timeScale
  if (reducedMotion !== undefined) {
    policy = reducedMotion
    for (const change of changes) change()
  }
}
export function reducedMotion() {
  return (
    policy === 'always' ||
    (policy === 'user' &&
      Boolean(api.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion))
  )
}
export function onReducedMotion(listener: (reduced: boolean) => void) {
  let previous = reducedMotion()
  const update = () => {
    const next = reducedMotion()
    if (next !== previous) {
      previous = next
      listener(next)
    }
  }
  const center = api.NSWorkspace.sharedWorkspace.notificationCenter
  const token = center?.addObserverForNameObjectQueueUsingBlock(
    'NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification',
    null,
    null,
    update,
  )
  changes.add(update)
  return () => {
    changes.delete(update)
    if (token != null) center.removeObserver(token)
  }
}

export function watchWindow(view: any, listener: (visible: boolean) => void) {
  const center = api.NSNotificationCenter.defaultCenter
  const read = () => {
    const win = view.window
    listener(
      Boolean(
        win &&
        win.visible &&
        !win.miniaturized &&
        win.occlusionState & 2 &&
        !api.NSApplication.sharedApplication.hidden,
      ),
    )
  }
  const tokens = [
    'NSWindowDidChangeOcclusionStateNotification',
    'NSWindowDidMiniaturizeNotification',
    'NSWindowDidDeminiaturizeNotification',
    'NSApplicationDidHideNotification',
    'NSApplicationDidUnhideNotification',
  ].map((name) => center.addObserverForNameObjectQueueUsingBlock(name, null, null, read))
  read()
  return () => tokens.forEach((token) => center.removeObserver(token))
}
