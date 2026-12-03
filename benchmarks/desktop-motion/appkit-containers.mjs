import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, inputFor, rect } from './appkit-window.mjs'
import {
  appKitMotion,
  scrollHeader,
  bottomSheet,
  interactiveNavigation,
} from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Scroll and navigation', 630, 405)
function panel(parent, x, y, w, h, color) {
  const v = NSView.alloc().initWithFrame(rect(x, y, w, h))
  v.wantsLayer = true
  v.layer.backgroundColor = color.CGColor
  parent.addSubview(v)
  return v
}
const root = demo.window.contentView
const scroll = NSScrollView.alloc().initWithFrame(rect(24, 35, 328, 207))
root.addSubview(scroll)
scroll.hasVerticalScroller = true
const doc = NSView.alloc().initWithFrame(rect(0, 0, 310, 620))
const mark = (parent, text, x, y, w, h) => {
  const l = NSTextField.labelWithString(text)
  l.frame = rect(x, y, w, h)
  l.font = NSFont.systemFontOfSize(18)
  parent.addSubview(l)
  return l
}
for (let i = 0; i < 13; i++) mark(doc, 'Chapter ' + (i + 1), 12, 580 - i * 47, 250, 39)
scroll.documentView = doc
scroll.contentView.scrollToPoint({ x: 0, y: 413 })
scroll.reflectScrolledClipView(scroll.contentView)
const header = panel(root, 24, 238, 328, 90, NSColor.systemIndigoColor)
mark(header, 'Library', 15, 12, 220, 27)
const navigationHost = panel(root, 369, 35, 230, 290, NSColor.controlBackgroundColor)
navigationHost.layer.masksToBounds = true
const destination = panel(navigationHost, 0, 0, 230, 290, NSColor.systemIndigoColor)
mark(destination, 'Archive', 20, 226, 190, 40)
mark(destination, 'Finished reading', 20, 175, 190, 40)
const sheetHost = panel(navigationHost, 0, 0, 230, 290, NSColor.controlBackgroundColor)
sheetHost.layer.masksToBounds = true
const shade = mark(sheetHost, 'Reading room', 18, 220, 194, 42)
const sheet = panel(sheetHost, 0, 0, 230, 290, NSColor.systemTealColor)
const handle = NSButton.alloc().initWithFrame(rect(20, 236, 190, 42))
handle.title = 'Reading list'
sheet.addSubview(handle)
const inner = NSScrollView.alloc().initWithFrame(rect(15, 30, 200, 191))
const articles = NSView.alloc().initWithFrame(rect(0, 0, 196, 420))
for (let i = 0; i < 10; i++)
  mark(articles, 'Article ' + (i + 1), 8, 380 - i * 40, 180, 35)
inner.documentView = articles
inner.drawsBackground = false
sheet.addSubview(inner)
inner.contentView.scrollToPoint({ x: 0, y: 229 })
inner.reflectScrolledClipView(inner.contentView)
await demo.run(async () => {
  const input = await inputFor(demo),
    options = { expanded: 90, minimum: 42, section: 0, rowHeight: 47 }
  const headerHandle = scrollHeader(scroll, header, options)
  const a = appKitMotion(sheet),
    b = appKitMotion(sheetHost),
    incoming = appKitMotion(destination)
  const events = []
  const panel = bottomSheet(a, {
    handle,
    scrollView: inner,
    backdrop: sheetHost,
    snaps: [60, 150, 260],
    initial: 60,
    onChange: (snap, cause) => events.push([snap, cause]),
  })
  demo.cleanup.push(
    a.dispose,
    b.dispose,
    incoming.dispose,
    headerHandle.dispose,
    panel.dispose,
  )
  demo.label.stringValue = 'Scroll a chapter · collapse the header'
  await input.scroll(scroll, 0, -13)
  await wait(300)
  assert(headerHandle.progress > 0.9, 'collapsed ' + headerHandle.progress)
  headerHandle.remeasure({ ...options, expanded: 105 })
  assert(headerHandle.progress > 0.9)
  await input.scroll(scroll, 0, 25)
  await wait(350)
  assert(headerHandle.progress < 0.2, 'expanded ' + headerHandle.progress)
  await input.move(header, 0, -120)
  await wait(180)
  assert(headerHandle.progress > 0.9, 'header drag handed off to scroll')
  headerHandle.scrollToTop()
  assert(headerHandle.progress < 0.1)
  demo.label.stringValue = 'Sheet · drag the handle, then use arrow keys'
  await input.move(handle, 0, -106)
  await wait(700)
  assert(
    events.some((e) => e[1] === 'drag'),
    'drag snap',
  )
  demo.window.makeFirstResponder(handle)
  await input.key(handle, 126)
  await wait(460)
  assert(
    events.some((e) => e[1] === 'accessibility'),
    'keyboard snap',
  )
  await panel.snap(260).finished
  await input.move(inner, 0, -95)
  await wait(400)
  assert(inner.contentView.bounds.origin.y < 220, 'sheet hands drag to its scroll view')
  demo.window.makeFirstResponder(handle)
  await input.key(handle, 53)
  await wait(520)
  assert.equal(panel.selected, null)
  await panel.snap(60).finished
  await input.press(shade)
  await wait(500)
  assert.deepEqual(events.at(-1), [null, 'backdrop'])
  await panel.snap(150).finished
  demo.window.makeFirstResponder(null)
  demo.label.stringValue = 'Horizontal navigation · cancel, then commit'
  let commits = 0
  const nav = interactiveNavigation(b, {
    incoming,
    onCommit() {
      commits++
    },
  })
  demo.cleanup.push(nav.dispose)
  await input.scroll(sheetHost, 9, 0, 8)
  await wait(540)
  assert(Math.abs(b.read('x')) < 2)
  assert(incoming.read('x') < -40)
  await input.scroll(sheetHost, 14, 0)
  await wait(650)
  assert.equal(commits, 1, 'navigation commit')
  assert(Math.abs(incoming.read('x')) < 2)
})
