import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import '@nativescript/macos-node-api'
objc.import('AppKit')
objc.import('QuartzCore')
export const rect = (x, y, width, height) => ({
  origin: { x, y },
  size: { width, height },
})
export function demoWindow(title, width = 560, height = 310) {
  const app = NSApplication.sharedApplication
  app.setActivationPolicy(NSApplicationActivationPolicy.Regular)
  const window = NSWindow.alloc().initWithContentRectStyleMaskBackingDefer(
    rect(0, 0, width, height),
    NSWindowStyleMask.Titled | NSWindowStyleMask.Closable,
    NSBackingStoreType.Buffered,
    false,
  )
  window.releasedWhenClosed = false
  window.title = title
  window.acceptsMouseMovedEvents = true
  const label = NSTextField.labelWithString(title)
  label.font = NSFont.systemFontOfSize(21)
  label.frame = rect(28, height - 64, width - 56, 38)
  window.contentView.addSubview(label)
  const cleanup = []
  function card(title, x, y, w = 145) {
    const view = NSButton.alloc().initWithFrame(rect(x, y, w, 46))
    view.title = title
    window.contentView.addSubview(view)
    return view
  }
  async function run(play) {
    app.finishLaunching()
    window.center()
    window.makeKeyAndOrderFront(null)
    app.activateIgnoringOtherApps(true)
    const pump = setInterval(() => {
      for (let i = 0; i < 64; i++) {
        const ev = app.nextEventMatchingMaskUntilDateInModeDequeue(
          Number.MAX_SAFE_INTEGER,
          null,
          'kCFRunLoopDefaultMode',
          true,
        )
        if (!ev) break
        app.sendEvent(ev)
      }
      NSRunLoop.mainRunLoop.runModeBeforeDate(
        'kCFRunLoopDefaultMode',
        NSDate.dateWithTimeIntervalSinceNow(0.001),
      )
      app.updateWindows()
    }, 4)
    let recorder, recorded
    try {
      await wait(400)
      if (process.argv[2]) {
        recorder = spawn(
          'screencapture',
          ['-v', '-l', String(window.windowNumber), process.argv[2]],
          { stdio: 'inherit' },
        )
        recorded = once(recorder, 'exit')
        await wait(600)
      }
      await play()
      await wait(400)
    } finally {
      if (recorder && recorder.exitCode === null) recorder.kill('SIGINT')
      if (recorded) await recorded
      for (const off of cleanup.reverse()) off()
      clearInterval(pump)
      window.close()
    }
  }
  return { window, label, card, run, cleanup }
}
