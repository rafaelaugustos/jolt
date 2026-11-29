import { describe, expect, it, vi } from 'vitest'
import { nativeSensorReplays } from '../src/sensors/replay.js'

function fixture() {
  let state = { time: 0, duration: 100, paused: false, finished: null as boolean | null }
  const control = {
    begin: vi.fn(() => {
      state = { time: 0, duration: 100, paused: false, finished: null }
    }),
    state: () => ({ ...state }),
    advance: vi.fn((time: number) => {
      state.time = time
    }),
    pause: vi.fn(() => {
      state.paused = true
    }),
    play: vi.fn(() => {
      state.paused = false
    }),
    stop: vi.fn(() => {
      state.finished = false
    }),
  }
  const replays = nativeSensorReplays(control)
  return {
    control,
    replays,
    get state() {
      return state
    },
  }
}

describe('native replay handle', () => {
  it('resolves only at native delivery completion, with no JS timer', async () => {
    const f = fixture(),
      replay = f.replays.replay('trace', {})
    const done = vi.fn()
    void replay.finished.then(done)
    f.state.time = 100
    f.replays.refresh()
    await Promise.resolve()
    expect(done).not.toHaveBeenCalled()
    f.state.finished = true
    f.replays.refresh()
    expect(await replay.finished).toBe(true)
    expect(replay.disposed).toBe(true)
    expect(replay.time).toBe(100)
    replay.stop()
    expect(f.control.stop).not.toHaveBeenCalled()
  })

  it('validates a manual clock and respects both replay and source pause', async () => {
    const f = fixture(),
      replay = f.replays.replay('trace', { manual: true })
    replay.advanceTo(40)
    for (const time of [39, 101, NaN, Infinity])
      expect(() => replay.advanceTo(time)).toThrow(RangeError)
    replay.pause()
    expect(replay.paused).toBe(true)
    expect(() => replay.advanceTo(50)).toThrow(/paused/)
    replay.play()
    replay.advanceTo(60)
    f.state.paused = true // native demand/background state
    expect(replay.paused).toBe(true)
    expect(() => replay.advanceTo(70)).toThrow(/paused/)
    replay.dispose()
    expect(await replay.finished).toBe(false)
    expect(replay.time).toBe(60)
    expect(f.control.stop).toHaveBeenCalledTimes(1)
    expect(() => replay.advanceTo(100)).toThrow(/finished/)
  })

  it('replacement settles the old handle without restarting hardware or letting it stop the new replay', async () => {
    const f = fixture(),
      first = f.replays.replay('first', {})
    f.state.time = 31
    const second = f.replays.replay('second', {})
    expect(await first.finished).toBe(false)
    expect(first.time).toBe(31)
    first.stop()
    first.dispose()
    first.pause()
    first.play()
    expect(f.control.stop).not.toHaveBeenCalled()
    expect(f.control.pause).not.toHaveBeenCalled()
    expect(second.disposed).toBe(false)
    expect(second.time).toBe(0)
    expect(() => second.advanceTo(5)).toThrow(/manual/)
    f.replays.dispose()
    expect(await second.finished).toBe(false)
    expect(f.control.stop).not.toHaveBeenCalled()
  })

  it('handles replacement from a synchronous native status callback', async () => {
    const f = fixture()
    let second: ReturnType<typeof f.replays.replay> | undefined
    f.control.begin.mockImplementationOnce(() => {
      f.state.time = 17
      second = f.replays.replay('second', { manual: true })
    })
    const first = f.replays.replay('first', {})
    expect(await first.finished).toBe(false)
    expect(first.time).toBe(17)
    second!.advanceTo(100)
    f.state.finished = true
    f.replays.refresh()
    expect(await second!.finished).toBe(true)
    expect(first.time).toBe(17)
  })

  it('settles before a stop callback can replace the current native trace', async () => {
    const f = fixture(),
      first = f.replays.replay('first', {})
    let second: ReturnType<typeof f.replays.replay> | undefined
    f.state.time = 22
    f.control.stop.mockImplementationOnce(() => {
      second = f.replays.replay('second', {})
    })
    first.stop()
    expect(await first.finished).toBe(false)
    expect(first.time).toBe(22)
    expect(second!.time).toBe(0)
    expect(second!.disposed).toBe(false)
  })
})
