/** Small cancellation contract that works without browser globals in NativeScript. */
export interface SharedReturnSignal {
  readonly aborted: boolean
  addEventListener(
    type: 'abort',
    listener: () => void,
    options?: { once?: boolean },
  ): void
  removeEventListener(type: 'abort', listener: () => void): void
}
export class ReturnScope {
  readonly signal: SharedReturnSignal
  readonly abort: () => void
  constructor() {
    let aborted = false
    const listeners = new Set<() => void>()
    this.signal = {
      get aborted() {
        return aborted
      },
      addEventListener(_type, listener) {
        if (!aborted) listeners.add(listener)
      },
      removeEventListener(_type, listener) {
        listeners.delete(listener)
      },
    }
    this.abort = () => {
      if (aborted) return
      aborted = true
      const copy = [...listeners]
      listeners.clear()
      for (const listener of copy)
        try {
          listener()
        } catch {
          /* Observers cannot prevent cleanup. */
        }
    }
  }
}
