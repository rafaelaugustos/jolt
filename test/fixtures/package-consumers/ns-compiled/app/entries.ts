import { Frame, Label, ScrollView, StackLayout } from '@nativescript/core'
import { audioCue } from '@rafaelaugusto/jolt/audio'
import { blur } from '@rafaelaugusto/jolt/blur'
import { bottomSheet, GestureSurface } from '@rafaelaugusto/jolt/bottom-sheet'
import { registerCurveTables } from '@rafaelaugusto/jolt/compiled'
import { fullEngine } from '@rafaelaugusto/jolt/engine'
import { gestures } from '@rafaelaugusto/jolt/gestures'
import { supportsLiquidGlass } from '@rafaelaugusto/jolt/glass'
import { createMotionInspector } from '@rafaelaugusto/jolt/inspector'
import { interaction } from '@rafaelaugusto/jolt/interaction'
import {
  interactiveModal,
  interactiveNavigation,
} from '@rafaelaugusto/jolt/interactive-navigation'
import { mapLibreCamera } from '@rafaelaugusto/jolt/native'
import { physicsWorld } from '@rafaelaugusto/jolt/physics'
import { predictiveBack } from '@rafaelaugusto/jolt/predictive-back'
import { reorder } from '@rafaelaugusto/jolt/reorder'
import { rig2d } from '@rafaelaugusto/jolt/rig'
import { sensor } from '@rafaelaugusto/jolt/sensors'
import { shape } from '@rafaelaugusto/jolt/shapes'
import { sharedLayout } from '@rafaelaugusto/jolt/shared-layout'
import { sharedNavigation } from '@rafaelaugusto/jolt/shared-navigation'
import {
  nativeScrollHandoffTraceGraph,
  nativeTracePosition,
  observeScrollHandoffInputs,
  traceMetadata,
} from '@rafaelaugusto/jolt/testing/native'

/** Every native subpath entry, so the compiler translates the modules each one reaches. */
export function useEntries(root: StackLayout) {
  const frame = Frame.topmost()
  const panel = new GestureSurface()
  const handle = new Label()
  panel.addChild(handle)
  root.addChild(panel)
  const rows = new StackLayout()
  const items = [new Label(), new Label()]
  for (const item of items) rows.addChild(item)
  root.addChild(rows)
  const part = new Label()
  root.addChild(part)
  const scroll = new ScrollView()
  fullEngine()
  registerCurveTables([])
  return [
    bottomSheet(panel, { handle, snap: [200, '80%'] }),
    gestures(panel),
    reorder(rows, {
      items: () => items.map((target, index) => ({ key: index, target })),
      onCommit: () => {},
    }),
    sharedLayout(root),
    interactiveNavigation(frame),
    interactiveModal(),
    predictiveBack(root, { x: [0, 80] }, { commit: () => true }),
    sharedNavigation(frame),
    shape(root, { d: 'M0 0 L10 10', viewBox: [0, 0, 10, 10] }),
    blur(root),
    supportsLiquidGlass(),
    sensor('gravity'),
    physicsWorld(root, [{ id: 'a', view: part, radius: 10, x: 20, y: 20 }]),
    rig2d(
      {
        parts: { body: { pivot: { x: 0.5, y: 0.5 } } },
        poses: { rest: { body: { rotate: 0 } } },
      },
      { body: part },
    ),
    audioCue('tap.mp3'),
    createMotionInspector({ development: true }),
    interaction({ version: 1 }, 'tap', { card: part }),
    mapLibreCamera(part),
    nativeScrollHandoffTraceGraph([], panel, scroll),
    observeScrollHandoffInputs(scroll, { input: () => {} }, () => Date.now()),
    traceMetadata(),
    nativeTracePosition(part, 'x'),
  ]
}
