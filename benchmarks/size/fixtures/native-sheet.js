import { bottomSheet } from '@rafaelaugusto/jolt/bottom-sheet'

export function open(panel) {
  return bottomSheet(panel, {
    handle: panel.getViewById('handle'),
    snap: ['40%', '100%'],
  })
}
