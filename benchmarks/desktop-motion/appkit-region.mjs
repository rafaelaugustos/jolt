import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import '@nativescript/macos-node-api'
import {
  appKitMotion,
  stagger,
  sequence,
  animateLayout,
  layoutFrame,
  scrollSource,
  scrollLinked,
  viewportEnter,
  pointerSource,
  pointerFollow,
} from '../../dist/desktop/appkit.js'

objc.import('AppKit')
objc.import('QuartzCore')
const box = (x, y, width, height) => ({ origin: { x, y }, size: { width, height } })
const app = NSApplication.sharedApplication
app.setActivationPolicy(NSApplicationActivationPolicy.Regular)
const win = NSWindow.alloc().initWithContentRectStyleMaskBackingDefer(
  box(0, 0, 560, 324),
  NSWindowStyleMask.Titled | NSWindowStyleMask.Closable,
  NSBackingStoreType.Buffered,
  false,
)
win.releasedWhenClosed = false
win.title = 'Jolt · Desktop regions'
function label(title, x, y, width, size) {
  const text = NSTextField.labelWithString(title)
  text.font = NSFont.systemFontOfSize(size)
  text.frame = box(x, y, width, size + 12)
  win.contentView.addSubview(text)
  return text
}
const status = label('Library', 24, 263, 505, 26)
const detail = label('New arrivals', 24, 234, 510, 15)
const scroll = NSScrollView.alloc().initWithFrame(box(24, 26, 510, 196))
scroll.hasVerticalScroller = true
win.contentView.addSubview(scroll)
class JoltLibraryDocument extends NSView {
  static {
    NativeClass(this)
  }
  get flipped() {
    return true
  }
}
const document = JoltLibraryDocument.alloc().initWithFrame(box(0, 0, 482, 412))
scroll.documentView = document
function card(title, index) {
  const text = NSButton.alloc().initWithFrame(box(12, 8 + 54 * index, 335, 44))
  text.title = title
  document.addSubview(text)
  return { text, owner: appKitMotion(text, { reducedMotion: 'never' }) }
}
const items = [
  'Photography',
  'Architecture',
  'Illustration',
  'Typography',
  'Field notes',
  'Postcards',
].map(card)
const owners = items.map((i) => i.owner)
const clean = []
app.finishLaunching()
win.center()
win.makeKeyAndOrderFront(null)
app.activateIgnoringOtherApps(true)
const pump = setInterval(() => {
  for (let i = 0; i < 64; i++) {
    const event = app.nextEventMatchingMaskUntilDateInModeDequeue(
      0x7fffffff,
      null,
      'kCFRunLoopDefaultMode',
      true,
    )
    if (!event) break
    app.sendEvent(event)
  }
  app.updateWindows()
}, 4)
const completed = async (handle) =>
  assert.equal(
    await Promise.race([handle.finished, wait(4500).then(() => 'timed out')]),
    true,
  )
let recorder, recorded
try {
  await wait(500)
  for (const owner of owners)
    owner.animate({ opacity: 0, x: -25 }, { reducedMotion: true })
  if (process.argv[2]) {
    recorder = spawn(
      'screencapture',
      ['-v', '-l', String(win.windowNumber), process.argv[2]],
      { stdio: 'inherit' },
    )
    recorded = once(recorder, 'exit')
    await wait(650)
  }
  detail.stringValue = 'Children arrive in order'
  const arrival = stagger(owners, { opacity: 1, x: 0 }, { duration: 450, stagger: 180 })
  await wait(150)
  assert(owners[0].read('opacity') > owners[2].read('opacity'))
  arrival.suspend()
  const held = owners[0].read('x')
  await wait(200)
  assert(Math.abs(owners[0].read('x') - held) < 1)
  arrival.resume()
  await completed(arrival)
  await completed(
    sequence(
      owners.slice(0, 3).map((owner, i) => ({
        owner,
        at: i * 120,
        values: { scale: [1, 1.06, 1] },
        transition: { duration: 400 },
      })),
    ),
  )
  detail.stringValue = 'Reorder the shelf and remove Illustration'
  const play = animateLayout(owners, layoutFrame)
  const next = [items[1], items[0], ...items.slice(3)]
  next.forEach(({ text }, i) => {
    text.frame = box(12, 8 + 54 * i, 335, 44)
  })
  let removed = false
  await completed(
    play(
      next.map((i) => i.owner),
      {
        exit: { x: 120, opacity: 0 },
        transition: { duration: 820 },
        onExit(owner) {
          owner.target.removeFromSuperview()
          removed = true
        },
      },
    ),
  )
  assert(removed)
  await wait(350)
  detail.stringValue = 'Scroll to reveal Postcards'
  const source = scrollSource(scroll)
  const last = items.at(-1).owner
  last.animate({ opacity: 0 }, { reducedMotion: true })
  const entry = viewportEnter(
    source,
    [last],
    { opacity: [0, 1], x: [50, 0] },
    { amount: 0.5, transition: { duration: 650 } },
  )
  clean.push(entry.dispose)
  const off = scrollLinked(source, items[3].owner, { x: [0, 80] }, { range: [0, 140] })
  for (let y = 0; y <= 140; y += 4) {
    scroll.contentView.scrollToPoint({ x: 0, y })
    scroll.reflectScrolledClipView(scroll.contentView)
    await wait(18)
  }
  await wait(750)
  assert(Math.abs(items[3].owner.read('x') - 80) < 2)
  assert(last.read('opacity') > 0.99)
  scroll.contentView.scrollToPoint({ x: 0, y: 0 })
  scroll.reflectScrolledClipView(scroll.contentView)
  await wait(100)
  assert(items[3].owner.read('x') < 2)
  off()
  detail.stringValue = 'A repeating float holds and resumes'
  const loop = owners[0].animate(
    { y: [0, 12] },
    { repeat: Infinity, repeatType: 'reverse', duration: 440, repeatDelay: 100 },
  )
  await wait(650)
  loop.pause()
  const height = owners[0].read('y')
  assert(height > 0.5)
  await wait(360)
  assert(Math.abs(owners[0].read('y') - height) < 1)
  loop.resume()
  await wait(1250)
  loop.stop()
  assert.equal(await loop.finished, false)
  detail.stringValue = 'Removing a shelf holds its repeating spring'
  const detached = owners[0].animate(
    { x: [0, 65] },
    { type: 'spring', stiffness: 130, damping: 17, repeat: Infinity, repeatDelay: 160 },
  )
  await wait(180)
  items[0].text.removeFromSuperview()
  const position = owners[0].read('x')
  await wait(420)
  assert(Math.abs(owners[0].read('x') - position) < 1)
  document.addSubview(items[0].text)
  await wait(480)
  detached.pause()
  detached.cancel()
  assert.equal(await detached.finished, false)
  owners[0].animate({ x: 0 }, { reducedMotion: true })
  detail.stringValue = 'The card follows the pointer and returns to rest'
  const view = items[1].text
  const pointer = pointerSource(view)
  const stopFollow = pointerFollow(pointer, items[0].owner, { x: 70, y: 12 })
  clean.push(stopFollow)
  const binary = process.env.JOLT_POINTER_TOOL
  if (!binary)
    throw new Error(
      'Build window-pointer.swift and set JOLT_POINTER_TOOL to the executable.',
    )
  const original = execFileSync(binary, { encoding: 'utf8' }).trim().split(' ')
  clean.push(() => execFileSync(binary, original))
  function move(x, y) {
    const point = win.convertPointToScreen(view.convertPointToView({ x, y }, null))
    const height = NSScreen.screens.objectAtIndex(0).frame.size.height
    execFileSync(binary, [String(point.x), String(height - point.y)])
  }
  win.acceptsMouseMovedEvents = true
  win.orderFrontRegardless()
  win.makeKeyWindow()
  move(-5, 20)
  await wait(150)
  for (let i = 0; i <= 20; i++) {
    move(view.bounds.size.width * (0.1 + i * 0.04), 20)
    await wait(40)
  }
  await wait(550)
  assert(
    items[0].owner.read('x') > 45,
    'Native mouse tracking: ' +
      JSON.stringify([
        items[0].owner.read('x'),
        Boolean(win.keyWindow),
        Boolean(app.active),
        win.mouseLocationOutsideOfEventStream.x,
        win.mouseLocationOutsideOfEventStream.y,
        view.convertPointFromView(win.mouseLocationOutsideOfEventStream, null).x,
        view.convertPointFromView(win.mouseLocationOutsideOfEventStream, null).y,
        view.bounds.size.width,
        view.bounds.size.height,
      ]),
  )
  move(-8, 20)
  await wait(650)
  assert(Math.abs(items[0].owner.read('x')) < 1)
  owners[0].configure({ reducedMotion: 'always' })
  await completed(owners[0].animate({ x: [0, 25] }, { repeat: Infinity }))
  assert.equal(owners[0].read('x'), 0)
  console.log(
    'AppKit region, layout, scroll, repeat, pointer and reduction checks passed.',
  )
} finally {
  if (recorder && recorder.exitCode === null) recorder.kill('SIGINT')
  if (recorded) await recorded
  for (const off of clean) off()
  for (const owner of owners) owner.dispose()
  clearInterval(pump)
  win.close()
}
