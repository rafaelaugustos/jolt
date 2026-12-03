import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, rect, inputFor } from './appkit-window.mjs'
import { appKitMotion, reorder, dropZones } from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Reorder and drop', 615, 375)
const scroller = NSScrollView.alloc().initWithFrame(rect(22, 37, 260, 255))
const doc = NSView.alloc().initWithFrame(rect(0, 0, 244, 420))
scroller.documentView = doc
scroller.hasVerticalScroller = true
demo.window.contentView.addSubview(scroller)
const names = ['Inbox', 'Research', 'Notes', 'Review', 'Archive', 'Ideas', 'History']
class FocusableRow extends NSView {
  static {
    NativeClass(this)
  }
  get acceptsFirstResponder() {
    return true
  }
}
const rows = names.map((key) => {
  const view = FocusableRow.alloc().initWithFrame(rect(0, 0, 225, 46))
  const title = NSTextField.labelWithString(key)
  title.frame = rect(8, 7, 208, 30)
  view.addSubview(title)
  view.wantsLayer = true
  view.layer.backgroundColor = NSColor.controlBackgroundColor.CGColor
  title.font = NSFont.boldSystemFontOfSize(18)
  doc.addSubview(view)
  return { key, view }
})
function layout() {
  rows.forEach(({ view }, i) => (view.frame = rect(5, 368 - 56 * i, 225, 46)))
}
layout()
scroller.contentView.scrollToPoint({ x: 0, y: 165 })
scroller.reflectScrolledClipView(scroller.contentView)
const tile = NSTextField.labelWithString('  Document')
tile.frame = rect(306, 222, 132, 46)
tile.wantsLayer = true
tile.layer.backgroundColor = NSColor.systemIndigoColor.CGColor
demo.window.contentView.addSubview(tile)
const box = NSTextField.labelWithString('   Drop here')
box.frame = rect(421, 72, 158, 68)
box.wantsLayer = true
box.layer.backgroundColor = NSColor.systemTealColor.CGColor
demo.window.contentView.addSubview(box)
await demo.run(async () => {
  const input = await inputFor(demo)
  const first = rows[0],
    owner = appKitMotion(first.view),
    file = appKitMotion(tile)
  let commits = 0,
    drops = 0,
    accept = false
  const list = reorder(owner, {
    key: first.key,
    rows: () => rows,
    scrollView: scroller,
    onCommit(move) {
      commits++
      rows.splice(move.toIndex, 0, rows.splice(move.fromIndex, 1)[0])
      layout()
    },
  })
  const zone = dropZones(file, {
    targets: [{ id: 'archive', target: box, accept: () => accept }],
    onDrop() {
      drops++
      box.stringValue = '   Filed ✓'
    },
  })
  demo.cleanup.push(owner.dispose, file.dispose, list.dispose, zone.dispose)
  demo.label.stringValue = 'Reorder · drag one row down'
  await input.move(first.view, 0, 77)
  await wait(650)
  assert.equal(commits, 1, 'single reorder commit')
  assert.equal(rows[1].key, first.key)
  demo.label.stringValue = 'Move up · accessibility action'
  assert(first.view.accessibilityCustomActions.count >= 2)
  const action = first.view.accessibilityCustomActions.objectAtIndex(0)
  assert(action.handler())
  assert.equal(rows[0].key, first.key)
  demo.window.makeFirstResponder(first.view)
  await input.key(first.view, 125)
  assert.equal(rows[1].key, first.key)
  await input.key(first.view, 126)
  assert.equal(rows[0].key, first.key)
  await wait(450)
  demo.label.stringValue = 'Escape cancels an active reorder'
  const before = commits
  const drag = input.move(first.view, 0, 145)
  await wait(410)
  await input.key(first.view, 53)
  await drag
  assert.equal(commits, before)
  demo.label.stringValue = 'Drop rejected · return to origin'
  await input.drag(tile, box)
  await wait(650)
  assert.equal(drops, 0)
  assert(Math.abs(file.read('x')) < 2)
  accept = true
  demo.label.stringValue = 'Drop accepted · file the document'
  await input.drag(tile, box)
  await wait(750)
  assert.equal(drops, 1, 'accepted drop')
})
