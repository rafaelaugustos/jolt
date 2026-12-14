import { describe, expect, it } from 'vitest'
import { copies, staleCopies } from '../scripts/sync-interaction-executors.mjs'

describe('interaction executor copies', () => {
  it('ship the SwiftUI and NitroUI packages the same executor sources as the plugins', () => {
    expect(copies.length).toBeGreaterThan(0)
    expect(staleCopies().map(([, to]) => to)).toEqual([])
  })
})
