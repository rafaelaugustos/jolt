import type { View } from 'nitro-ui-renderer/hybrids'
import type {
  NitroInteraction,
  NitroInteractionOptions,
  NitroMotion,
  NitroMotionDocument,
  NitroMotionOptions,
} from './src/types.js'
export type * from './src/types.js'
export declare function nitroMotion(view: View, options?: NitroMotionOptions): NitroMotion
export declare function nitroInteraction(
  document: NitroMotionDocument,
  name: string,
  views: Readonly<Record<string, View>>,
  options?: NitroInteractionOptions,
): NitroInteraction
export declare function nitroInteractionSlots(
  document: NitroMotionDocument,
  name: string,
  parameters?: Readonly<Record<string, number>>,
): string[]
