import type { EffectHost } from './effect.js'
import type { InteractionHost } from './interaction.js'

export type PlatformHost = EffectHost & InteractionHost
