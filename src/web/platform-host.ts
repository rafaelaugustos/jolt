import type { EffectHost } from './effect.js'
import type { InteractionHost } from './interaction.js'

export type PlatformHost = EffectHost & InteractionHost
/** What a sheet on native scrolling needs: the engine's host, or the core's without the engine. */
export type ScrollSheetHost = Pick<
  PlatformHost,
  'identity' | 'document' | 'error' | 'reduced' | 'onReduced' | 'register'
>
