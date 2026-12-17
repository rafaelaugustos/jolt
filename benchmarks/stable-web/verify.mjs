import assert from 'node:assert/strict'
import { test } from 'node:test'
import { animationStats, assess, median, readRun } from './stats.mjs'

const frame = (timestamp, position, marker) => ({ timestamp, position, marker })
const measure = (...interior) =>
  assess('sheet', [frame(0, 160, 0), ...interior, frame(150, 560, 30)], {
    from: 10,
    to: 110,
  })

test('a changing reference is necessary evidence of stationary pixels', () => {
  const missing = measure(frame(20, 170, 2), frame(60, null, 6))
  assert.equal(missing.undecoded, 1)
  assert.equal(missing.coverage, 'unknown')
  assert.equal(measure(frame(20, 170, 2)).coverage, 'unknown')
  assert.equal(measure(frame(20, 170, 2), frame(60, 170, 2)).coverage, 'unknown')
  assert.equal(measure(frame(20, 170, 2), frame(60, 170, 6)).coverage, 'still')
  assert.equal(measure(frame(20, 170, 2), frame(60, 190, 6)).travel, 20)
})

test('reject a missing endpoint and exclude both 5 ms boundary guards', () => {
  assert.throws(
    () => assess('sheet', [frame(0, 160, 0), frame(100, 165, 10)], { from: 0, to: 50 }),
    /endpoints/,
  )
  const row = measure(
    frame(15, 160, 1),
    frame(20, 180, 2),
    frame(50, 181, 5),
    frame(105, 500, 10),
  )
  assert.equal(row.coverage, 'still')
  assert.equal(row.samples, 2)
})

test('nearest ranks pool intervals, long gaps use the cadence for their own page', () => {
  assert.equal(median([8, 8, 1, 4]), 6)
  const row = {
    startup: 1,
    dispatch: 0,
    schedule: 1,
    first: 12,
    threadMs: 10,
    taskMs: 16,
    callbacks: 0,
    idleCallbacks: 0,
    activeBytes: 123,
    retainedBytes: 10,
    sampleMs: 1050,
  }
  const stats = animationStats([
    { ...row, cadence: 16, gaps: Array(95).fill(16) },
    { ...row, cadence: 8, gaps: [10, 16, 20, 22, 24] },
  ])
  assert.equal(stats.long, 4)
  assert.equal(stats.p95, 16)
  assert.equal(stats.p99, 22)
  assert.equal(stats.intervals, 100)
  assert.throws(() => median([NaN]), /Invalid/)
})

test('partial and duplicated trials fail report generation', () => {
  const meta = { kind: 'animate', rounds: 1, fixtures: { css: {} }, sizes: [1] }
  const trial = { round: 0, name: 'css', size: 1, cadence: 16, idleMs: 250, gaps: [16] }
  const input = (...rows) => [meta, ...rows].map((r) => JSON.stringify(r)).join('\n')
  assert.throws(() => readRun(input(trial)), /Incomplete/)
  assert.throws(() => readRun(input({ end: true })), /Missing/)
  assert.throws(() => readRun(input(trial, trial, { end: true })), /repeated/)
  assert.equal(readRun(input(trial, { end: true })).rows.length, 1)
})

test('report refuses inconsistent movement claims and undersized blocks', () => {
  const header = {
    kind: 'scroll',
    rounds: 1,
    browsers: ['chromium'],
    scenes: ['sheet'],
    variants: ['jolt-scroll'],
    delays: [100],
  }
  const record = {
    browser: 'chromium',
    round: 0,
    scene: 'sheet',
    variant: 'jolt-scroll',
    delay: 100,
    ...measure(frame(20, 170, 2), frame(60, 190, 6)),
  }
  const input = (changes) =>
    [
      header,
      { browser: 'chromium', version: '156' },
      { ...record, ...changes },
      { end: true },
    ]
      .map((row) => JSON.stringify(row))
      .join('\n')
  assert.throws(() => readRun(input({ block: 50 })), /Invalid block/)
  assert.throws(() => readRun(input({ coverage: 'unknown' })), /Invalid block/)
  assert.throws(() => readRun(input({ samples: 1 })), /Invalid block/)
  assert.equal(readRun(input({})).rows[0].travel, 20)
})
