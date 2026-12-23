import assert from 'node:assert/strict'

for (const name of [
  'window',
  'document',
  'HTMLElement',
  'requestAnimationFrame',
  'MutationObserver',
  'matchMedia',
])
  Object.defineProperty(globalThis, name, {
    configurable: true,
    get() {
      throw new Error(`Import accessed ${name}`)
    },
  })
for (const name of [
  'setTimeout',
  'setInterval',
  'setImmediate',
  'queueMicrotask',
  'addEventListener',
])
  globalThis[name] = () => {
    throw new Error(`Import scheduled ${name}`)
  }

const entry = process.argv[2] ?? '@rafaelaugusto/jolt/web'
const module = await import(entry)
if (module.render) assert.equal(module.render(), '<main data-motion="function"></main>')
else if (entry.endsWith('/web/audio')) assert.deepEqual(Object.keys(module), ['audioCue'])
else if (entry.endsWith('/web/record'))
  assert.deepEqual(Object.keys(module), ['recordElements'])
else if (entry.endsWith('/web/inspector'))
  assert.deepEqual(Object.keys(module), [
    'createMotionInspector',
    'inspectorPlot',
    'inspectorSpring',
    'springCode',
  ])
else if (entry.endsWith('/web/testing')) {
  for (const name of [
    'recordInteraction',
    'replayInteraction',
    'replaySensor',
    'parseTrace',
  ])
    assert.equal(typeof module[name], 'function')
} else if (entry !== '@rafaelaugusto/jolt/web') {
  assert(Object.keys(module).length > 0)
  for (const value of Object.values(module)) assert.equal(typeof value, 'function')
} else
  assert.deepEqual(Object.keys(module), [
    'createPreset',
    'createWebRuntime',
    'cubicBezier',
    'drawingLimits',
    'gestureRelations',
    'listTransferOptions',
    'listTransferScroll',
    'origamiSpring',
    'presets',
    'resolveListTarget',
    'sequence',
    'springs',
  ])
console.log('PASS: SSR import without platform globals, timers or listeners')
