import { registerNativeProperty } from './native-property.js'

import {
  shortestAngle,
  validateCoordinate,
  coordinate,
  interpolatePose,
  type Coordinate,
  type MapKitCamera,
  type MapLibreCamera,
  type ScenePose,
} from './core/scene-geometry.js'
export { shortestAngle, interpolatePose } from './core/scene-geometry.js'
export type {
  Coordinate,
  MapKitCamera,
  MapLibreCamera,
  ScenePose,
} from './core/scene-geometry.js'

export const mapKitCoordinate = registerNativeProperty<Coordinate>({
  name: 'jolt.mapkit/coordinate',
  units: ['latitude degrees', 'longitude degrees'],
  platforms: ['ios'],
  spatial: true,
  encode: (v) => [v.latitude, v.longitude],
  decode: (v) => ({ latitude: v[0]!, longitude: v[1]! }),
  validate: validateCoordinate,
  interpolate: coordinate,
  create: (target) => JoltReferenceProperties.mapCoordinate(target as NSObject),
})
export const mapKitCamera = registerNativeProperty<MapKitCamera>({
  name: 'jolt.mapkit/camera',
  units: [
    'latitude degrees',
    'longitude degrees',
    'altitude meters',
    'pitch degrees',
    'heading degrees',
  ],
  platforms: ['ios'],
  spatial: true,
  encode: (v) => [v.latitude, v.longitude, v.altitude, v.pitch, v.heading],
  decode: (v) => ({
    latitude: v[0]!,
    longitude: v[1]!,
    altitude: v[2]!,
    pitch: v[3]!,
    heading: v[4]!,
  }),
  validate(v) {
    validateCoordinate(v)
    if (v.altitude < 1 || v.pitch < 0 || v.pitch > 80)
      throw new RangeError('MapKit camera needs altitude >= 1m and pitch 0..80 degrees.')
  },
  interpolate: (a, b, t) => ({
    ...coordinate(a, b, t),
    altitude: Math.max(1, a.altitude + (b.altitude - a.altitude) * t),
    pitch: Math.max(0, Math.min(80, a.pitch + (b.pitch - a.pitch) * t)),
    heading: shortestAngle(a.heading, b.heading, t),
  }),
  create: (target) => JoltReferenceProperties.mapCamera(target as NSObject),
})
export const mapLibreCoordinate = registerNativeProperty<Coordinate>({
  name: 'jolt.maplibre/coordinate',
  units: ['latitude degrees', 'longitude degrees'],
  platforms: ['android'],
  spatial: true,
  encode: (v) => [v.latitude, v.longitude],
  decode: (v) => ({ latitude: v[0]!, longitude: v[1]! }),
  validate: validateCoordinate,
  interpolate: coordinate,
  create: (target) => new org.rafaelaugusto.jolt.MapLibrePropertySink(target, false),
})
export const mapLibreCamera = registerNativeProperty<MapLibreCamera>({
  name: 'jolt.maplibre/camera',
  units: [
    'latitude degrees',
    'longitude degrees',
    'zoom level',
    'tilt degrees',
    'bearing degrees',
  ],
  platforms: ['android'],
  spatial: true,
  encode: (v) => [v.latitude, v.longitude, v.zoom, v.tilt, v.bearing],
  decode: (v) => ({
    latitude: v[0]!,
    longitude: v[1]!,
    zoom: v[2]!,
    tilt: v[3]!,
    bearing: v[4]!,
  }),
  validate(v) {
    validateCoordinate(v)
    if (v.zoom < 0 || v.zoom > 24 || v.tilt < 0 || v.tilt > 60)
      throw new RangeError('MapLibre camera needs zoom 0..24 and tilt 0..60 degrees.')
  },
  interpolate: (a, b, t) => ({
    ...coordinate(a, b, t),
    zoom: Math.max(0, Math.min(24, a.zoom + (b.zoom - a.zoom) * t)),
    tilt: Math.max(0, Math.min(60, a.tilt + (b.tilt - a.tilt) * t)),
    bearing: shortestAngle(a.bearing, b.bearing, t),
  }),
  create: (target) => new org.rafaelaugusto.jolt.MapLibrePropertySink(target, true),
})

export const sceneKitPose = registerNativeProperty<ScenePose>({
  name: 'jolt.scenekit/pose',
  units: [
    'x scene units',
    'y scene units',
    'z scene units',
    'quaternion x',
    'quaternion y',
    'quaternion z',
    'quaternion w',
  ],
  platforms: ['ios'],
  spatial: true,
  encode: (v) => [...v.position, ...v.orientation],
  decode: (v) => ({
    position: [v[0]!, v[1]!, v[2]!],
    orientation: [v[3]!, v[4]!, v[5]!, v[6]!],
  }),
  validate(v) {
    if (
      v.position.length !== 3 ||
      v.orientation.length !== 4 ||
      Math.hypot(...v.orientation) < 1e-12
    )
      throw new RangeError('Scene pose needs a 3D position and a nonzero quaternion.')
  },
  interpolate: interpolatePose,
  create: (target) => JoltReferenceProperties.scenePose(target as NSObject),
})
