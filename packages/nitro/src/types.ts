export type NitroProperty = 'x' | 'y' | 'scaleX' | 'scaleY' | 'rotate' | 'opacity'
export type NitroValues = Partial<
  Record<NitroProperty | 'scale', number | readonly (number | null)[]>
>
export type NitroTransition =
  | 'smooth'
  | 'snappy'
  | 'bouncy'
  | {
      type?: 'spring' | 'tween'
      duration?: number
      delay?: number
      times?: readonly number[]
      ease?: 'linear' | 'easeIn' | 'easeOut' | 'easeInOut'
      stiffness?: number
      damping?: number
      mass?: number
      bounce?: number
      velocity?: number
      reducedMotion?: boolean
    }
export type NitroPreset = 'fadeIn' | 'fadeInUp' | 'popIn' | 'fadeOut' | 'fadeOutDown'
export type NitroMotionOptions = { reducedMotion?: 'user' | 'always' | 'never' }
export interface NitroAnimation {
  readonly finished: Promise<boolean>
  readonly paused: boolean
  pause(): void
  play(): void
  stop(): void
  cancel(): void
}
export interface NitroMotion {
  animate(values: NitroValues, transition?: NitroTransition): NitroAnimation
  /** Delay in milliseconds, for example index * 45 for a stagger. */
  preset(name: NitroPreset, delay?: number): NitroAnimation
  read(property: NitroProperty): number
  stop(properties?: readonly (NitroProperty | 'scale')[]): void
  suspend(): void
  resume(): void
  dispose(): void
}

/** A portable motion document: the `MotionDocument` of `@rafaelaugusto/jolt`. */
export interface NitroMotionDocument {
  readonly version: 1
  readonly parameters?: Readonly<Record<string, number | null>>
  readonly curves?: Readonly<Record<string, unknown>>
  readonly motions?: Readonly<Record<string, unknown>>
  readonly sequences?: Readonly<Record<string, unknown>>
  readonly interactions?: Readonly<Record<string, unknown>>
}
export interface NitroInteractionOptions {
  /** Values for the document's parameters, such as measured sizes. */
  parameters?: Readonly<Record<string, number>>
  /** Handlers for declared events. They are the only calls the interaction makes into JavaScript. */
  on?: Readonly<Record<string, (value: number) => void>>
  /** `user` reads the system setting when the interaction attaches, updates or plays. */
  reducedMotion?: 'user' | 'always' | 'never'
}
export interface NitroInteraction {
  /** The current value of a named value or `input.channel`, read from the native executor. */
  value(name: string): number
  /** Frames the native executor has stepped. */
  readonly frames: number
  /** Events delivered to JavaScript. */
  readonly events: number
  readonly paused: boolean
  readonly disposed: boolean
  /** Resolve the parameters again, keeping each dragged value where it is. */
  update(parameters: Readonly<Record<string, number>>): void
  /** End every contact: drags return to their starting stop without velocity. */
  cancel(): void
  pause(): void
  play(): void
  dispose(): void
}
