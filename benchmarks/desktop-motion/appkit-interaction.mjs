import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import {
  appKitMotion,
  interactionSurface,
  motionScope,
} from '../../dist/desktop/appkit.js'
import { demoWindow } from './appkit-window.mjs'
const exec = promisify(execFile)
const tool = process.env.JOLT_POINTER_TOOL
if (!tool) throw new Error('Build window-pointer.swift and set JOLT_POINTER_TOOL.')
const demo = demoWindow('Jolt · Press and hover')
const button = demo.card('Save changes', 72, 126, 210)
const detail = demo.card('Saved', 310, 126, 130)
await demo.run(async () => {
  const original = (await exec(tool, [])).stdout.trim().split(' ')
  const win = demo.window
  const owner = appKitMotion(button, { reducedMotion: 'never' })
  const scope = motionScope(button)
  scope.own(owner)
  const surface = interactionSurface(owner, { pressed: { scale: 0.82 }, hover: { y: 7 } })
  demo.cleanup.push(
    () => scope.dispose(),
    () => surface.dispose(),
    () => {
      exec(tool, original).catch(() => {})
    },
  )
  let count = 0
  class JoltSaveAction extends NSObject {
    static ObjCExposedMethods = {
      save: { returns: interop.types.void, params: [interop.types.id] },
    }
    static {
      NativeClass(this)
    }
    save() {
      detail.title = 'Saved ' + ++count
    }
  }
  const target = JoltSaveAction.new()
  button.target = target
  button.action = 'save'
  const viewX = () =>
    button.convertPointFromView(win.mouseLocationOutsideOfEventStream, null).x
  const send = (x, y, mode) => {
    const p = win.convertPointToScreen(button.convertPointToView({ x, y }, null))
    const h = NSScreen.screens.objectAtIndex(0).frame.size.height
    return exec(tool, [String(p.x), String(h - p.y), ...(mode ? [mode] : [])])
  }
  win.level = 4
  win.orderFrontRegardless()
  win.makeKeyWindow()
  await send(-25, 20)
  await wait(180)
  demo.label.stringValue = 'Hover lifts the button'
  for (let x = 35; x < 100; x += 10) {
    await send(x, 20)
    await wait(24)
  }
  await wait(500)
  assert(
    owner.read('y') > 5,
    'hover ' +
      surface.hovered +
      ' y ' +
      owner.read('y') +
      ' held ' +
      owner.suspended +
      ' key ' +
      win.keyWindow +
      ' pointer ' +
      viewX(),
  )
  demo.label.stringValue = 'Press, release, and save'
  let lowest = 1
  const poll = setInterval(() => {
    lowest = Math.min(lowest, owner.read('scaleX'))
  }, 8)
  try {
    await send(85, 20, 'press')
    await wait(500)
  } finally {
    clearInterval(poll)
  }
  assert(lowest < 0.94, 'pointer press ' + lowest)
  assert.equal(count, 1)
  assert(Math.abs(owner.read('scaleX') - 1) < 0.02, 'release')
  demo.label.stringValue = 'Space activates the focused button'
  win.makeFirstResponder(button)
  await send(85, 20, 'space')
  await wait(500)
  assert.equal(count, 2)
  await send(-25, 20)
  await wait(450)
  assert(Math.abs(owner.read('y')) < 1, 'leave')
  demo.label.stringValue = 'A disabled button ignores the press'
  button.enabled = false
  await send(85, 20, 'press')
  await wait(300)
  assert.equal(count, 2)
  assert.equal(surface.pressed, false)
  demo.label.stringValue = 'Removing the hovered button clears its feedback'
  button.enabled = true
  await send(-25, 20)
  await send(85, 20)
  await wait(450)
  assert.equal(surface.hovered, true)
  button.removeFromSuperview()
  await wait(500)
  assert.equal(surface.hovered, false, 'removing a hovered control clears feedback')
  assert(Math.abs(owner.read('y')) < 1)
  console.log(
    'AppKit hover, press feedback, button action, keyboard and disabled state passed.',
  )
})
