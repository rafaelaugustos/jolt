import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { demoWindow, rect } from './appkit-window.mjs'
import {
  mapKitCamera,
  sceneKitPose,
  sceneKitFieldOfView,
  sceneKitMaterialDiffuse,
} from '../../dist/desktop/appkit.js'
objc.import('MapKit')
objc.import('SceneKit')
const demo = demoWindow('Jolt · MapKit and SceneKit', 700, 380)
const map = MKMapView.alloc().initWithFrame(rect(20, 25, 365, 270))
const world = SCNView.alloc().initWithFrameOptions(rect(400, 25, 275, 270), null)
demo.window.contentView.addSubview(map)
demo.window.contentView.addSubview(world)
world.scene = SCNScene.scene()
world.backgroundColor = NSColor.windowBackgroundColor
world.autoenablesDefaultLighting = true
const node = SCNNode.nodeWithGeometry(
  SCNBox.boxWithWidthHeightLengthChamferRadius(1.7, 1.7, 1.7, 0.17),
)
world.scene.rootNode.addChildNode(node)
const material = SCNMaterial.material()
material.diffuse.contents = NSColor.systemOrangeColor
node.geometry.firstMaterial = material
const eye = SCNNode.node()
eye.camera = SCNCamera.camera()
eye.position = { x: 0, y: 0, z: 6 }
world.scene.rootNode.addChildNode(eye)
world.pointOfView = eye
await demo.run(async () => {
  const camera = mapKitCamera(map),
    pose = sceneKitPose(node, world),
    fov = sceneKitFieldOfView(eye.camera, world),
    paint = sceneKitMaterialDiffuse(material, world)
  demo.cleanup.push(camera.dispose, pose.dispose, fov.dispose, paint.dispose)
  const start = {
    latitude: 37.805,
    longitude: -122.468,
    altitude: 38000,
    pitch: 0,
    heading: 0,
  }
  camera.set(start)
  await wait(1200)
  demo.label.stringValue = 'San Francisco · camera approach'
  const destination = {
    latitude: 37.799,
    longitude: -122.419,
    altitude: 6400,
    pitch: 35,
    heading: 25,
  }
  const c = camera.animate(destination, { duration: 1900, ease: 'easeInOut' })
  const angle = 0.9
  const p = pose.animate(
    { position: [0.55, 0, 0], orientation: [0, Math.sin(angle), 0, Math.cos(angle)] },
    { duration: 1750 },
  )
  assert(await p.finished)
  assert(await c.finished)
  assert(Math.abs(pose.get().position[0] - 0.55) < 0.02)
  assert(Math.abs(camera.get().latitude - destination.latitude) < 0.03)
  demo.label.stringValue = 'SceneKit · material, camera and pose'
  const m = paint.animate(0xff4598ba, { duration: 1100 }),
    f = fov.animate(48, { duration: 1100 })
  assert(
    await pose.animate(
      { position: [-0.45, 0, 0], orientation: [0.35, 0.2, 0.15, 0.9] },
      { duration: 1250 },
    ).finished,
  )
  assert(await m.finished)
  assert(await f.finished)
  await wait(850)
})
