import { Android, iOS, type HybridObject } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'

export * from '#nitro/JoltInteraction'

@iOS({ language: 'swift', implementation: { className: 'HybridJoltInteraction' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridJoltInteraction' } })
export declare class JoltInteraction extends HybridObject {
  public constructor()
  platform(): string
  reducedMotion(): boolean
  attach(
    program: number[],
    inputs: View[],
    bindings: string,
    views: View[],
    reduced: boolean,
    onEvent: (event: number, value: number) => void,
  ): void
  frames(): number
  events(): number
  value(node: number): number
  setReduced(reduced: boolean): void
  setEnabled(enabled: boolean): void
  cancel(): void
  release(): void
}
