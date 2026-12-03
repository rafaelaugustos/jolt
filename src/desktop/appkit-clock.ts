const api = globalThis as any
const clocks = new Map<string, { link: any; target: any; tasks: Set<() => void> }>()
let targetType: any

function displayTarget() {
  if (!targetType) {
    class JoltDisplayTarget extends api.NSObject {
      static ObjCExposedMethods = {tick: {returns:api.interop.types.void,params:[api.interop.types.id]}}
      static { api.NativeClass(this) }
      declare frame: () => void
      tick() { this.frame() }
    }
    targetType = JoltDisplayTarget
  }
  return targetType.new()
}

/** A display link is allocated on first demand and invalidated on last release. */
export function onDisplayFrame(view: any, task: () => void) {
  const screen = view?.window?.screen ?? api.NSScreen.mainScreen
  if (!screen?.displayLinkWithTargetSelector) throw new Error('AppKit motion values require a display link on macOS 14 or later.')
  const key = String(screen.deviceDescription.objectForKey('NSScreenNumber'))
  let clock = clocks.get(key)
  if (!clock) {
    const tasks = new Set<()=>void>(), target = displayTarget()
    target.frame = () => { for(const callback of [...tasks]) callback() }
    const link = screen.displayLinkWithTargetSelector(target,'tick:')
    link.addToRunLoopForMode(api.NSRunLoop.mainRunLoop,'kCFRunLoopCommonModes')
    clock = {link,target,tasks}
    clocks.set(key,clock)
  }
  clock.tasks.add(task)
  return () => {
    if (clock.tasks.delete(task) && !clock.tasks.size) {
      clock.link.invalidate()
      clock.target.frame = ()=>{}
      clocks.delete(key)
    }
  }
}

export function reducedMotion() {
  return Boolean(api.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion)
}
export function onReducedMotion(listener:(reduced:boolean)=>void) {
  const center = api.NSWorkspace.sharedWorkspace.notificationCenter
  const token = center.addObserverForNameObjectQueueUsingBlock('NSWorkspaceAccessibilityDisplayOptionsDidChangeNotification',null,null,()=>listener(reducedMotion()))
  return () => center.removeObserver(token)
}

export function watchWindow(view:any,listener:(visible:boolean)=>void) {
  const center = api.NSNotificationCenter.defaultCenter
  const read = () => {
    const win = view.window
    listener(Boolean(win && win.visible && !win.miniaturized && (win.occlusionState & 2) && !api.NSApplication.sharedApplication.hidden))
  }
  const tokens = ['NSWindowDidChangeOcclusionStateNotification','NSWindowDidMiniaturizeNotification','NSWindowDidDeminiaturizeNotification','NSApplicationDidHideNotification','NSApplicationDidUnhideNotification'].map(name => center.addObserverForNameObjectQueueUsingBlock(name,null,null,read))
  read()
  return ()=>tokens.forEach(token=>center.removeObserver(token))
}
