import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, rect } from './appkit-window.mjs'
import { tableChanges, collectionChanges } from '../../dist/desktop/appkit.js'
const demo = demoWindow('Jolt · Table and collection', 650, 370)
const rows = ['Draft', 'Review', 'Publish'],
  cards = ['One', 'Two', 'Three']
const scroller = NSScrollView.alloc().initWithFrame(rect(25, 30, 272, 260))
const table = NSTableView.alloc().initWithFrame(rect(0, 0, 272, 260))
const col = NSTableColumn.alloc().initWithIdentifier('title')
col.width = 260
table.addTableColumn(col)
table.headerView = null
table.rowHeight = 49
class Data extends NSObject {
  static ObjCProtocols = [
    NSTableViewDataSource,
    NSTableViewDelegate,
    NSCollectionViewDataSource,
  ]
  static {
    NativeClass(this)
  }
  numberOfRowsInTableView() {
    return rows.length
  }
  tableViewViewForTableColumnRow(table, column, row) {
    const v =
      table.makeViewWithIdentifierOwner('row', null) ?? NSTextField.labelWithString('')
    v.identifier = 'row'
    v.stringValue = rows[row] ?? ''
    v.font = NSFont.systemFontOfSize(19)
    v.alphaValue = 1
    return v
  }
  collectionViewNumberOfItemsInSection() {
    return cards.length
  }
  collectionViewItemForRepresentedObjectAtIndexPath(collection, path) {
    const item = collection.makeItemWithIdentifierForIndexPath('card', path)
    if (!item.textField) {
      const surface = NSView.alloc().initWithFrame(rect(0, 0, 124, 60))
      surface.wantsLayer = true
      surface.layer.cornerRadius = 8
      surface.layer.backgroundColor = NSColor.systemIndigoColor.CGColor
      const field = NSTextField.labelWithString('')
      field.frame = rect(10, 14, 108, 32)
      field.font = NSFont.boldSystemFontOfSize(18)
      surface.addSubview(field)
      item.view = surface
      item.textField = field
    }
    item.textField.stringValue = cards[path.item] ?? ''
    return item
  }
}
const data = Data.new()
table.dataSource = data
table.delegate = data
scroller.documentView = table
demo.window.contentView.addSubview(scroller)
table.reloadData()
const right = NSScrollView.alloc().initWithFrame(rect(320, 30, 300, 260))
const collection = NSCollectionView.alloc().initWithFrame(rect(0, 0, 300, 260)),
  flow = NSCollectionViewFlowLayout.new()
flow.itemSize = { width: 124, height: 60 }
flow.minimumInteritemSpacing = 8
flow.minimumLineSpacing = 8
collection.collectionViewLayout = flow
collection.registerClassForItemWithIdentifier(NSCollectionViewItem, 'card')
collection.dataSource = data
right.documentView = collection
demo.window.contentView.addSubview(right)
collection.reloadData()
await demo.run(async () => {
  const item = collection.itemAtIndexPath(NSIndexPath.indexPathForItemInSection(0, 0))
  assert(
    item?.view.window && item.textField.stringValue === 'One',
    'visible collection item',
  )
  const initial = table.numberOfRows
  assert.equal(initial, 3)
  demo.label.stringValue = 'Insert a table row and a collection item'
  const add = { insert: [1] }
  tableChanges(table, add, () => rows.splice(1, 0, 'Edit'))
  await collectionChanges(collection, add, () => cards.splice(1, 0, 'New'))
  assert.equal(table.numberOfRows, 4)
  await wait(650)
  demo.label.stringValue = 'Move the inserted items'
  const move = { move: [{ from: 1, to: 3 }] }
  tableChanges(table, move, () => rows.push(...rows.splice(1, 1)))
  await collectionChanges(collection, move, () => cards.push(...cards.splice(1, 1)))
  await wait(650)
  demo.label.stringValue = 'Remove items · reuse native cells'
  const remove = { remove: [0] }
  tableChanges(table, remove, () => rows.shift())
  await collectionChanges(collection, remove, () => cards.shift())
  assert.equal(table.numberOfRows, 3)
  assert.equal(collection.numberOfItemsInSection(0), 3)
  await wait(800)
})
