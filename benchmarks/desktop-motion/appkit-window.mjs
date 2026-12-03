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

/** Coordinates for the physical window under test. Restore the desktop pointer afterwards. */
export async function inputFor(demo) {
  const { execFile } = await import('node:child_process')
  const { promisify } = await import('node:util')
  const tool = process.env.JOLT_POINTER_TOOL
  if (!tool) throw new Error('Compile window-pointer.swift and set JOLT_POINTER_TOOL.')
  const run = (args) => promisify(execFile)(tool, args.map(String))
  const saved = (await run([])).stdout.trim().split(' ')
  demo.cleanup.push(() => {
    void run(saved).catch(() => {})
  })
  demo.window.level = 4
  demo.window.orderFrontRegardless()
  demo.window.makeKeyWindow()
  function point(view, x = view.bounds.size.width / 2, y = view.bounds.size.height / 2) {
    const p = demo.window.convertPointToScreen(view.convertPointToView({ x, y }, null))
    return [p.x, NSScreen.screens.objectAtIndex(0).frame.size.height - p.y]
  }
  return {
    press: (v) => run([...point(v), 'press']),
    drag: (a, b) => run([...point(a), 'drag', ...point(b)]),
    move: (v, dx, dy) => {
      const [x, y] = point(v)
      return run([x, y, 'drag', x + dx, y + dy])
    },
    key: (v, code) => run([...point(v), 'key', code]),
    scroll: (v, dx, dy, end = 4) => run([...point(v), 'scroll', dx, dy, end]),
  }
}
