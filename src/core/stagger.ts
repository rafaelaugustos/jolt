export interface StaggerSpacing {
  each: number
  from?: 'first' | 'last' | 'center' | number
}

export type StaggerInput = number | StaggerSpacing | undefined

/** Milliseconds the target at `index` waits among `count` targets that start together. */
export function staggerDelay(stagger: StaggerInput, index: number, count: number) {
  if (stagger === undefined) return 0
  const { each, from = 'first' } =
    typeof stagger === 'number' ? { each: stagger } : stagger
  const origin =
    from === 'first'
      ? 0
      : from === 'last'
        ? count - 1
        : from === 'center'
          ? (count - 1) / 2
          : from
  return each * Math.abs(index - origin)
}

export function checkStagger<T extends StaggerInput>(stagger: T): T {
  if (stagger === undefined) return stagger
  const { each, from = 'first' } =
    typeof stagger === 'number' ? { each: stagger } : (stagger as StaggerSpacing)
  if (
    !Number.isFinite(each) ||
    each < 0 ||
    (typeof from === 'number'
      ? !Number.isFinite(from)
      : from !== 'first' && from !== 'last' && from !== 'center')
  )
    throw new RangeError('Stagger requires finite nonnegative each and a valid origin.')
  return stagger
}

/**
 * Delays for the targets that enter in one pass, in arrival order. A target that
 * enters alone starts at once; the origin counts within the pass.
 */
export function arrivalDelays(stagger: StaggerInput, count: number) {
  return Array.from({ length: count }, (_, index) => staggerDelay(stagger, index, count))
}
