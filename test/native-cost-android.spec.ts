import { Utils } from '@nativescript/core'
import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { animate } from '../src/index.js'
import { setDriver } from '../src/driver/index.js'
import { createAndroidDriver } from '../src/driver/android.js'
import { createView } from './helpers.js'
import { countSampledCurves, expectWithinBudget, type Cost } from './native-cost.js'

vi.mock('@nativescript/core', async () => ({
  ...(await import('./shims/core.js')),
  isAndroid: true,
  isIOS: false,
}))

let cost: Cost
let distinct: Set<string>
let createDescriptor: PropertyDescriptor | undefined

class NativeView {
  values: Record<string, number> = {}
  getWidth() {
    return 300
  }
  getHeight() {
    return 56
  }
  isHardwareAccelerated() {
    return true
  }
  getLayerType() {
    return 0
  }
  setLayerType() {}
  getChildCount() {
    return 0
  }
  getHasOverlappingRendering() {
    return true
  }
  forceHasOverlappingRendering() {}
}
for (const property of [
  'Alpha',
  'TranslationX',
  'TranslationY',
  'ScaleX',
  'ScaleY',
  'Rotation',
])
  Object.assign(NativeView.prototype, {
    [`get${property}`](this: NativeView) {
      return (
        this.values[property] ??
        (property === 'Alpha' || property.startsWith('Scale') ? 1 : 0)
      )
    },
    [`set${property}`](this: NativeView, value: number) {
      this.values[property] = value
    },
  })

class NativeAnimator {
  setDuration() {}
  setStartDelay() {}
  setInterpolator() {}
  setRepeatCount() {}
  setRepeatMode() {}
  addListener() {}
  start() {}
  cancel() {}
  pause() {}
  resume() {}
  getCurrentPlayTime() {
    return 0
  }
  setCurrentPlayTime() {}
}

function record(times: number[], values: number[]) {
  cost.factoryCalls!++
  cost.arrays! += 2
  cost.values! += times.length + values.length
  distinct.add(JSON.stringify(times))
  distinct.add(JSON.stringify(values))
  cost.distinctArrays = distinct.size
  return new NativeAnimator()
}

beforeEach(() => {
  cost = { factoryCalls: 0, arrays: 0, values: 0, distinctArrays: 0 }
  distinct = new Set()
  vi.useFakeTimers()
  createDescriptor = Object.getOwnPropertyDescriptor(Array, 'create')
  Object.defineProperty(Array, 'create', {
    configurable: true,
    value: (_type: unknown, length: number) => Array.from({ length }),
  })
  vi.spyOn(Utils.layout, 'getDisplayDensity').mockReturnValue(3)
  vi.stubGlobal('android', {
    os: {
      SystemClock: { uptimeMillis: () => 1000 },
      Build: { VERSION: { SDK_INT: 34 } },
    },
    provider: {
      Settings: {
        Global: {
          ANIMATOR_DURATION_SCALE: 'animator_duration_scale',
          getFloat: (_resolver: unknown, _name: string, fallback: number) => fallback,
        },
      },
    },
    view: {
      View: {
        SCALE_X: 'scaleX',
        SCALE_Y: 'scaleY',
        TRANSLATION_X: 'translationX',
        TRANSLATION_Y: 'translationY',
        ROTATION_X: 'rotationX',
        ROTATION_Y: 'rotationY',
        ROTATION: 'rotation',
        ALPHA: 'alpha',
        LAYER_TYPE_NONE: 0,
        LAYER_TYPE_HARDWARE: 2,
      },
      ViewGroup: class {},
      animation: { LinearInterpolator: class {} },
    },
    widget: { TextView: class {} },
    animation: {
      ValueAnimator: {
        INFINITE: -1,
        REVERSE: 2,
        RESTART: 1,
        ofFloat: () => new NativeAnimator(),
        areAnimatorsEnabled: () => true,
      },
      Animator: {
        AnimatorListener: class {
          constructor(listener: object) {
            return listener
          }
        },
      },
    },
  })
  vi.stubGlobal('org', {
    rafaelaugusto: {
      jolt: {
        KeyframeFactory: {
          createCompact: (
            _view: unknown,
            _property: string,
            times: number[],
            values: number[],
          ) => record(times, values),
        },
      },
    },
  })
  setDriver(countSampledCurves(createAndroidDriver(), cost))
})

afterEach(() => {
  if (createDescriptor) Object.defineProperty(Array, 'create', createDescriptor)
  else delete (Array as unknown as { create?: unknown }).create
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function rows(count: number) {
  return Array.from({ length: count }, () => {
    const view = createView()
    view.nativeViewProtected = new NativeView()
    return view
  })
}

describe('Android native cost per animate() call', () => {
  for (const count of [50, 200])
    it(`counts what a ${count}-row fadeInUp stagger hands to the keyframe factory`, () => {
      animate(rows(count), 'fadeInUp', { stagger: 30 })
      expectWithinBudget('android', `fadeInUp-stagger-${count}`, cost)
    })
})
