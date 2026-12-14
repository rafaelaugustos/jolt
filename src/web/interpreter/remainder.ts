import type { Frame, Segment } from './curve.js'

/** The rest of a segment from `elapsed`, as keyframes and a transition for the engine. */
export function remainder(
  segment: Segment,
  curve: Record<string, unknown>,
  elapsed: number,
  current: Frame,
  speed: number,
  timeScale: number,
): [Frame[], Record<string, unknown>] {
  const timing = Object.fromEntries(
    Object.entries(curve).filter(([key]) => !['delay', 'repeat'].includes(key)),
  )
  const repeat = curve.repeat === 'infinite' ? Infinity : curve.repeat
  if (elapsed < 0)
    return [
      [...segment.frames],
      { ...timing, ...(repeat !== undefined && { repeat }), delay: -elapsed * timeScale },
    ]
  if (segment.repeat)
    return [[...segment.frames], { ...timing, ...(repeat !== undefined && { repeat }) }]
  const remaining = Math.max(0, segment.duration - elapsed) * timeScale
  if (segment.spring)
    return [
      [current, segment.frames.at(-1)!],
      { type: 'spring', ...segment.spring, velocity: speed },
    ]
  const position = segment.progress(elapsed) * (segment.frames.length - 1)
  return [
    [current, ...segment.frames.slice(Math.floor(position) + 1)],
    { duration: remaining, ease: 'easeOut' },
  ]
}
