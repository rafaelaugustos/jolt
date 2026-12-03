export interface Coordinate {
  latitude: number
  longitude: number
}
export interface MapKitCamera extends Coordinate {
  altitude: number
  pitch: number
  heading: number
}
export interface MapLibreCamera extends Coordinate {
  zoom: number
  tilt: number
  bearing: number
}
export interface ScenePose {
  position: readonly [number, number, number]
  orientation: readonly [number, number, number, number]
}

/** Shortest longitude/heading interpolation. Coordinates use a local linear path, not a geodesic. */
export function shortestAngle(from: number, to: number, fraction: number) {
  const delta = ((((to - from + 180) % 360) + 360) % 360) - 180
  return from + delta * fraction
}
export function validateCoordinate(value: Coordinate) {
  if (
    !Number.isFinite(value.latitude) ||
    Math.abs(value.latitude) > 90 ||
    !Number.isFinite(value.longitude)
  )
    throw new RangeError('Coordinates need latitude in -90..90 and a finite longitude.')
}
export function coordinate(from: Coordinate, to: Coordinate, t: number): Coordinate {
  return {
    latitude: Math.max(
      -90,
      Math.min(90, from.latitude + (to.latitude - from.latitude) * t),
    ),
    longitude: shortestAngle(from.longitude, to.longitude, t),
  }
}

/** Unit quaternion slerp; q and -q describe the same orientation. */
export function interpolatePose(a: ScenePose, b: ScenePose, t: number): ScenePose {
  const normalize = (q: readonly number[]) => {
    const length = Math.hypot(...q)
    if (!Number.isFinite(length) || length < 1e-12)
      throw new RangeError('Orientation must be a nonzero finite quaternion.')
    return q.map((v) => v / length)
  }
  const from = normalize(a.orientation),
    to = normalize(b.orientation)
  let dot = from.reduce((sum, v, i) => sum + v * to[i]!, 0)
  if (dot < 0) {
    dot = -dot
    for (let i = 0; i < 4; i++) to[i] = -to[i]!
  }
  const theta = Math.acos(Math.min(1, dot)),
    sine = Math.sin(theta)
  const x = sine < 1e-6 ? 1 - t : Math.sin((1 - t) * theta) / sine,
    y = sine < 1e-6 ? t : Math.sin(t * theta) / sine
  return {
    position: a.position.map(
      (v, i) => v + (b.position[i]! - v) * t,
    ) as unknown as ScenePose['position'],
    orientation: normalize(
      from.map((v, i) => v * x + to[i]! * y),
    ) as unknown as ScenePose['orientation'],
  }
}
