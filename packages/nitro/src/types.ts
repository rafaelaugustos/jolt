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
