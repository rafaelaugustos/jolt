import type { NitroInteraction } from '@rafaelaugusto/jolt-nitro'

export const page = {
  flexGrow: 1,
  paddingHorizontal: 24,
  paddingTop: 72,
  gap: 10,
} as const
export const ink = '#0d1117'
export const paper = '#f4f7fb'
export const muted = '#9aa4b2'
export const lime = '#d8ff7a'
export const surface = '#1f2632'
export const trackWidth = 300
export const cardSize = 64
export const sheetHeight = 220

export const layouts = {
  track: { width: trackWidth, height: cardSize, justifyContent: 'center' },
  card: {
    width: cardSize,
    height: cardSize,
    justifyContent: 'center',
    alignItems: 'center',
  },
  button: {
    width: 180,
    height: 56,
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  row: { width: trackWidth, height: 56, justifyContent: 'center', paddingLeft: 18 },
  restore: { height: 32, justifyContent: 'center' },
  stage: { width: trackWidth, height: sheetHeight + 20, overflow: 'hidden' },
  backdrop: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 20,
    height: sheetHeight,
    alignItems: 'center',
  },
  handle: {
    width: trackWidth,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  grip: { width: 44, height: 5 },
} as const

/** Counters refresh twice a second from the executors; no frame calls into JavaScript. */
export function count(
  controls: readonly (NitroInteraction | null)[],
  retired: { frames: number; events: number },
) {
  let frames = retired.frames,
    events = retired.events
  for (const control of controls) {
    if (!control) continue
    frames += control.frames
    events += control.events
  }
  return `Native frames: ${frames} · JS events: ${events}`
}
