import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectHandle, holdLayer, releaseLayer } from '../src/effect-handle.js'
import { motionScope } from '../src/index.js'
import './helpers.js'

class Layer {
  speed = 1
  timeOffset = 0
  beginTime = 0
  convertTimeFromLayer(time: number) {
    return (time - this.beginTime) * this.speed + this.timeOffset
  }
}
let media: number
const local = (layer: Layer) => layer.convertTimeFromLayer(media)
function source() {
  const state = { ended: false, holds: [] as boolean[], stops: 0 }
  return {
    state,
    source: {
      get ended() {
        return state.ended
      },
      stop() {
        state.stops++
        state.ended = true
      },
      hold(held: boolean) {
        state.holds.push(held)
      },
    },
  }
}

beforeEach(() => {
  media = 50
  vi.stubGlobal('CACurrentMediaTime', () => media)
})
afterEach(() => vi.unstubAllGlobals())

describe('layer holds', () => {
  it('freezes a layer at its current time and continues from there', () => {
    const layer = new Layer() as Layer & CALayer
    layer.beginTime = 20
    holdLayer(layer)
    expect(layer.speed).toBe(0)
    expect(local(layer)).toBe(30)
    media = 58
    expect(local(layer)).toBe(30)
    holdLayer(layer)
    expect(layer.timeOffset).toBe(30)
    releaseLayer(layer)
    expect(layer.speed).toBe(1)
    expect(local(layer)).toBe(30)
    media = 61
    expect(local(layer)).toBe(33)
    releaseLayer(layer)
    expect(local(layer)).toBe(33)
  })
})

describe('effect handles', () => {
  it('stays a callable cleanup with the same stop under every name', () => {
    const { source: effect, state } = source()
    const handle = effectHandle(effect)
    expect(typeof handle).toBe('function')
    expect(handle.disposed).toBe(false)
    handle()
    handle.cancel()
    handle.dispose()
    expect(state.stops).toBe(3)
    expect(handle.disposed).toBe(true)
  })
  it('holds while paused or suspended and releases only when both are cleared', () => {
    const { source: effect, state } = source()
    const handle = effectHandle(effect)
    handle.pause()
    handle.pause()
    handle.suspend()
    expect([handle.paused, handle.suspended]).toEqual([true, true])
    handle.resume()
    expect(handle.paused).toBe(true)
    handle.play()
    expect(state.holds).toEqual([true, true, true, false])
    expect([handle.paused, handle.suspended]).toEqual([false, false])
  })
  it('ignores controls once the effect ended, and for a platform without the effect', () => {
    const { source: effect, state } = source()
    const handle = effectHandle(effect)
    state.ended = true
    handle.pause()
    handle.suspend()
    expect(state.holds).toEqual([])
    expect(handle.paused).toBe(false)
    const inert = effectHandle()
    inert.pause()
    inert()
    expect(inert.disposed).toBe(true)
  })
  it('is paused and resumed by a motion scope that adopts it', () => {
    const { source: effect, state } = source()
    const scope = motionScope()
    const handle = scope.add(effectHandle(effect))
    scope.suspend()
    expect(handle.paused).toBe(true)
    scope.resume()
    expect(state.holds).toEqual([true, false])
    scope.dispose()
    expect(handle.disposed).toBe(true)
  })
})
