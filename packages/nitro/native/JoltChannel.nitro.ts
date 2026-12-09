import { Android, iOS, type HybridObject } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/JoltChannel'

@iOS({ language: 'swift', implementation: { className: 'HybridJoltChannel' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridJoltChannel' } })
export declare class JoltChannel extends HybridObject {
  public constructor()
  attach(view: View, property: string): void
  read(): number
  write(value: number): void
  play(
    times: number[],
    values: number[],
    durationMs: number,
    loop: boolean,
    finished: () => void,
  ): void
  stop(): void
  reducedMotion(): boolean
  elapsedMs(): number
}
