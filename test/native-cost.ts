/// <reference types="node" />
import { readFileSync, writeFileSync } from 'node:fs'
import { expect } from 'vitest'
import type { Driver } from '../src/driver/index.js'

export type Cost = Record<string, number>

const file = (platform: string) =>
  new URL(`../benchmarks/budgets/native-${platform}.json`, import.meta.url)

function read(platform: string): Record<string, Cost> {
  try {
    return JSON.parse(readFileSync(file(platform), 'utf8'))
  } catch {
    return {}
  }
}

/** Fails when a counted native cost grows; JOLT_UPDATE_BUDGETS=1 records the new values. */
export function expectWithinBudget(platform: string, scenario: string, cost: Cost) {
  const budgets = read(platform)
  if (process.env.JOLT_UPDATE_BUDGETS) {
    budgets[scenario] = cost
    writeFileSync(file(platform), JSON.stringify(budgets, null, 2) + '\n')
    return
  }
  const budget = budgets[scenario]
  expect(budget, `${platform} ${scenario} has no budget`).toBeDefined()
  for (const [metric, value] of Object.entries(cost))
    expect(value, `${platform} ${scenario} ${metric}`).toBeLessThanOrEqual(
      budget![metric]!,
    )
}

/** Counts the curves the engine sampled for a driver: tracks sharing one share its arrays. */
export function countSampledCurves(driver: Driver, cost: Cost): Driver {
  const curves = new Set<readonly number[]>()
  cost.sampledCurves = 0
  return {
    ...driver,
    play(view, track, startedAt, onEnd) {
      curves.add(track.values)
      cost.sampledCurves = curves.size
      return driver.play(view, track, startedAt, onEnd)
    },
  }
}
