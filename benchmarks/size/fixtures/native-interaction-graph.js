import { interaction } from '@rafaelaugusto/jolt/interaction'

const dragSnap = {
  version: 1,
  parameters: { width: null },
  interactions: {
    card: {
      inputs: { pan: { kind: 'pan', target: 'card', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          bounds: [0, { param: 'width' }],
          rubberband: 0.55,
          release: {
            snap: [0, { param: 'width', scale: 0.5 }, { param: 'width' }],
            spring: 'snappy',
          },
        },
      },
      events: { settled: { value: 'x', on: 'settle' } },
      bindings: [{ target: 'card', property: 'x', value: 'x' }],
    },
  },
}

export function attach(card) {
  interaction(
    dragSnap,
    'card',
    { card },
    { parameters: { width: 240 }, on: { settled: (x) => console.log(x) } },
  )
}
