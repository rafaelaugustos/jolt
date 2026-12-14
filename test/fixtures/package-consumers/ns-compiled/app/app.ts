import { Application, Button, Label, Page, StackLayout } from '@nativescript/core'
import { animate, animateLayout, motionScope, press } from '@rafaelaugusto/jolt'
import { useEntries } from './entries'
import { useSurface } from './surface'

function createPage(): Page {
  const page = new Page()
  page.actionBarHidden = true
  const root = new StackLayout()
  root.padding = 24
  const card = new Label()
  card.text = 'Jolt'
  card.fontSize = 32
  const add = new Button()
  add.text = 'Add a row'
  const more = new Button()
  more.text = 'Everything else'
  const list = new StackLayout()
  const scope = motionScope()
  scope.add(press(add))
  scope.add(press(card, { scale: 0.92, opacity: 0.8 }, 'snappy'))
  let count = 0
  add.on('tap', () => {
    count += 1
    scope.add(
      animateLayout(list, () => {
        const row = new Label()
        row.text = `Row ${count}`
        list.insertChild(row, 0)
      }),
    )
    scope.add(animate(card, { rotate: count % 2 ? 6 : -6, scale: 1.05 }, 'bouncy'))
  })
  more.on('tap', () => {
    useSurface(root)
    useEntries(root)
  })
  page.on('navigatedFrom', () => scope.dispose())
  root.addChild(card)
  root.addChild(add)
  root.addChild(more)
  root.addChild(list)
  page.content = root
  return page
}

Application.run({ create: createPage })
