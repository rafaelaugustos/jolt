import type { MotionDocument } from '@rafaelaugusto/jolt/interaction'

export const dragSnap: MotionDocument = {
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
            friction: 0.998,
            spring: 'snappy',
          },
        },
      },
      bindings: [{ target: 'card', property: 'x', value: 'x' }],
    },
  },
}

export const press: MotionDocument = {
  version: 1,
  parameters: { pressScale: 0.94 },
  curves: { press: { type: 'spring', duration: 250, bounce: 0.2 } },
  interactions: {
    button: {
      inputs: { touch: { kind: 'press', target: 'button' } },
      values: {
        pressed: { kind: 'spring', follow: 'touch.pressed', spring: 'press', initial: 0 },
      },
      bindings: [
        {
          target: 'button',
          property: 'scale',
          value: 'pressed',
          map: { input: [0, 1], output: [1, { param: 'pressScale' }], clamp: false },
        },
      ],
    },
  },
}

export const swipeDismiss: MotionDocument = {
  version: 1,
  parameters: { width: null },
  interactions: {
    row: {
      inputs: { swipe: { kind: 'pan', target: 'row', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'swipe',
          axis: 'x',
          release: {
            snap: [0],
            spring: 'snappy',
            dismiss: {
              to: [{ param: 'width', scale: -1 }, { param: 'width' }],
              distance: { param: 'width', scale: 0.4 },
              velocity: 800,
              event: 'dismiss',
            },
          },
        },
        distance: {
          kind: 'program',
          inputs: ['x'],
          program: [
            { op: 'input', a: 0 },
            { op: 'abs', a: 0 },
          ],
        },
      },
      bindings: [
        { target: 'row', property: 'x', value: 'x' },
        {
          target: 'row',
          property: 'opacity',
          value: 'distance',
          map: { input: [0, { param: 'width' }], output: [1, 0], clamp: true },
        },
      ],
    },
  },
}

export const bottomSheet: MotionDocument = {
  version: 1,
  parameters: { height: null, backdropOpacity: 0.4 },
  interactions: {
    sheet: {
      inputs: { drag: { kind: 'pan', target: 'panel', handle: 'handle', axis: 'y' } },
      values: {
        y: {
          kind: 'drag',
          input: 'drag',
          axis: 'y',
          initial: { param: 'height', scale: 0.6 },
          bounds: [0, { param: 'height' }],
          rubberband: 0.3,
          release: {
            snap: [0, { param: 'height', scale: 0.6 }],
            spring: 'smooth',
            dismiss: {
              to: { param: 'height' },
              distance: { param: 'height', scale: 0.25 },
              velocity: 1200,
              event: 'dismiss',
            },
          },
        },
      },
      bindings: [
        { target: 'panel', property: 'y', value: 'y' },
        {
          target: 'backdrop',
          property: 'opacity',
          value: 'y',
          map: {
            input: [0, { param: 'height' }],
            output: [{ param: 'backdropOpacity' }, 0],
            clamp: true,
          },
        },
      ],
      events: { expanded: { value: 'y', crosses: 1, direction: 'down' } },
    },
  },
}

export const tabs: MotionDocument = {
  version: 1,
  parameters: { width: null, tabWidth: null },
  interactions: {
    tabs: {
      inputs: { swipe: { kind: 'pan', target: 'pager', axis: 'x' } },
      values: {
        x: {
          kind: 'drag',
          input: 'swipe',
          axis: 'x',
          bounds: [{ param: 'width', scale: -3 }, 0],
          rubberband: 0.35,
          release: {
            snap: [
              0,
              { param: 'width', scale: -1 },
              { param: 'width', scale: -2 },
              { param: 'width', scale: -3 },
            ],
            friction: 0.995,
            spring: 'snappy',
          },
        },
      },
      bindings: [
        { target: 'track', property: 'x', value: 'x' },
        {
          target: 'indicator',
          property: 'x',
          value: 'x',
          map: {
            input: [{ param: 'width', scale: -3 }, 0],
            output: [{ param: 'tabWidth', scale: 3 }, 0],
            clamp: false,
          },
        },
      ],
      events: {
        change: { value: 'x', on: 'release' },
        settle: { value: 'x', on: 'settle' },
      },
    },
  },
}

export const cropper: MotionDocument = {
  version: 1,
  parameters: { width: null, height: null },
  interactions: {
    cropper: {
      inputs: {
        pan: { kind: 'pan', target: 'frame', axis: 'both' },
        pinch: { kind: 'pinch', target: 'frame' },
        turn: { kind: 'rotate', target: 'frame' },
      },
      values: {
        x: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          bounds: [
            { param: 'width', scale: -0.5 },
            { param: 'width', scale: 0.5 },
          ],
          rubberband: 0.4,
          release: { spring: 'smooth' },
        },
        y: {
          kind: 'drag',
          input: 'pan',
          axis: 'y',
          bounds: [
            { param: 'height', scale: -0.5 },
            { param: 'height', scale: 0.5 },
          ],
          rubberband: 0.4,
          release: { spring: 'smooth' },
        },
        scale: {
          kind: 'drag',
          input: 'pinch',
          bounds: [1, 4],
          rubberband: 0.3,
          release: { spring: 'smooth' },
        },
        angle: {
          kind: 'drag',
          input: 'turn',
          release: { snap: [-180, -90, 0, 90, 180], spring: 'smooth' },
        },
        touching: { kind: 'spring', follow: 'pan.active', spring: 'snappy' },
        dotX: {
          kind: 'program',
          inputs: ['pan.pointerX'],
          program: [
            { op: 'input', a: 0 },
            { op: 'constant', value: -10 },
            { op: 'add', a: 0, b: 1 },
          ],
        },
        dotY: {
          kind: 'program',
          inputs: ['pan.pointerY'],
          program: [
            { op: 'input', a: 0 },
            { op: 'constant', value: -10 },
            { op: 'add', a: 0, b: 1 },
          ],
        },
      },
      bindings: [
        { target: 'photo', property: 'x', value: 'x' },
        { target: 'photo', property: 'y', value: 'y' },
        { target: 'photo', property: 'scale', value: 'scale' },
        { target: 'photo', property: 'rotate', value: 'angle' },
        { target: 'dot', property: 'x', value: 'dotX' },
        { target: 'dot', property: 'y', value: 'dotY' },
        { target: 'dot', property: 'opacity', value: 'touching' },
      ],
      events: {
        zoomed: { value: 'scale', on: 'settle' },
        turned: { value: 'angle', on: 'release' },
      },
    },
  },
}

export const divider: MotionDocument = {
  version: 1,
  parameters: { width: null },
  interactions: {
    compare: {
      inputs: { pan: { kind: 'pan', target: 'frame', axis: 'x' } },
      values: {
        split: {
          kind: 'drag',
          input: 'pan',
          axis: 'x',
          start: 'pointer',
          initial: { param: 'width', scale: 0.5 },
          bounds: [0, { param: 'width' }],
        },
      },
      bindings: [{ target: 'divider', property: 'x', value: 'split' }],
      events: {
        change: { value: 'split', on: 'release' },
        settle: { value: 'split', on: 'settle' },
      },
    },
  },
}
