import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { animate } from '../src/index.js'
import { setDriver } from '../src/driver/index.js'
import { createIOSDriver } from '../src/driver/ios.js'
import { forgetSharedMotions } from '../src/core/track.js'
import { createView } from './helpers.js'
import { countSampledCurves, expectWithinBudget, type Cost } from './native-cost.js'

let cost: Cost
let distinct: Set<string>

class Layer {
  presentationLayer() {
    return this
  }
  convertTimeFromLayer(time: number) {
    return time
  }
  addAnimationForKey() {
    cost.layerSubmissions!++
  }
  removeAnimationForKey() {}
}

beforeEach(() => {
  cost = {
    curves: 0,
    arrays: 0,
    values: 0,
    distinctArrays: 0,
    nativeAdds: 0,
    blocks: 0,
    animations: 0,
    layerSubmissions: 0,
    transactions: 0,
  }
  distinct = new Set()
  forgetSharedMotions()
  vi.useFakeTimers()
  vi.stubGlobal('CACurrentMediaTime', () => 1)
  vi.stubGlobal('UIAccessibilityIsReduceMotionEnabled', () => false)
  vi.stubGlobal('CAKeyframeAnimation', {
    animationWithKeyPath: () => {
      cost.animations!++
      return { removedOnCompletion: true, respondsToSelector: () => true }
    },
  })
  vi.stubGlobal('UIScreen', { mainScreen: { maximumFramesPerSecond: 120 } })
  vi.stubGlobal(
    'CAFrameRateRangeMake',
    (minimum: number, maximum: number, preferred: number) => ({
      minimum,
      maximum,
      preferred,
    }),
  )
  vi.stubGlobal('NSArray', {
    arrayWithArray: (values: unknown[]) => {
      cost.arrays!++
      cost.values! += values.length
      distinct.add(JSON.stringify(values))
      cost.distinctArrays = distinct.size
      return values
    },
  })
  vi.stubGlobal('kCAFillModeBackwards', 'backwards')
  vi.stubGlobal('CATransaction', {
    begin: () => cost.transactions!++,
    setDisableActions() {},
    setCompletionBlock: () => cost.blocks!++,
    commit() {},
  })
  vi.stubGlobal('JoltKeyframeCurve', {
    curveWithValuesTimes: () => {
      cost.curves!++
      return {}
    },
  })
  vi.stubGlobal('JoltKeyframePlayback', {
    setHandler: () => cost.blocks!++,
    addToViewLayerShadowKeyKeyPathCurveDurationRepeatCountAutoreversesBeginTimeRemovedOnCompletionCompletion:
      () => cost.nativeAdds!++,
  })
  setDriver(countSampledCurves(createIOSDriver(), cost))
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function rows(count: number) {
  return Array.from({ length: count }, () => {
    const view = createView()
    view.nativeViewProtected = { layer: new Layer() }
    return view
  })
}

describe('iOS native cost per animate() call', () => {
  for (const count of [50, 200])
    it(`counts what a ${count}-row fadeInUp stagger hands to native playback`, () => {
      animate(rows(count), 'fadeInUp', { stagger: 30 })
      expectWithinBudget('ios', `fadeInUp-stagger-${count}`, cost)
    })
})
