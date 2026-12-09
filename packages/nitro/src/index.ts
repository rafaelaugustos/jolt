import { NitroModules } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import { presets } from '../../../src/core/presets.js'
import { finiteMotion, type NativeChannel } from '../../../src/desktop/finite.js'
import type { JoltChannel } from '../native/JoltChannel.nitro'
import type {
  NitroAnimation,
  NitroMotion,
  NitroMotionOptions,
  NitroPreset,
  NitroProperty,
  NitroTransition,
} from './types'

export function nitroMotion(view: View, options?: NitroMotionOptions): NitroMotion {
  const Channel = NitroModules.getHybridClass<new () => JoltChannel>(
    'joltmotion.JoltChannel',
  )
  const channels = new Map<NitroProperty, JoltChannel>()
  function native(property: NitroProperty) {
    let channel = channels.get(property)
    if (!channel) {
      channel = new Channel()
      channel.attach(view, property)
      channels.set(property, channel)
    }
    return channel
  }

  function port(property: NitroProperty): NativeChannel {
    const channel = native(property)
    return {
      read: () => channel.read(),
      write: (value) => channel.write(value),
      elapsed: () => channel.elapsedMs(),
      play(track, done) {
        channel.play(
          [...track.times],
          [...track.values],
          track.duration,
          !!track.loop,
          done,
        )
        return () => channel.stop()
      },
    }
  }

  const owner = finiteMotion(view, port, () => native('opacity').reducedMotion(), options)
  function preset(name: NitroPreset, delay = 0): NitroAnimation {
    if (!['fadeIn', 'fadeInUp', 'popIn', 'fadeOut', 'fadeOutDown'].includes(name))
      throw new TypeError('Unsupported NitroUI preset: ' + name)
    if (!Number.isFinite(delay) || delay < 0)
      throw new RangeError('Expected a finite nonnegative delay.')
    const recipe = presets[name]
    const { opacity, ...base } = recipe.transition as Exclude<NitroTransition, string> & {
      opacity?: Exclude<NitroTransition, string>
    }
    const parts: NitroAnimation[] = []
    try {
      for (const [property, frames] of Object.entries(recipe.keyframes)) {
        const timing = property === 'opacity' && opacity ? opacity : base
        parts.push(owner.animate({ [property]: frames }, { ...timing, delay }))
      }
    } catch (error) {
      for (const part of parts) part.cancel()
      throw error
    }
    const cancel = () => {
      for (const part of parts) part.cancel()
    }
    return {
      finished: Promise.all(parts.map((part) => part.finished)).then((results) =>
        results.every(Boolean),
      ),
      get paused() {
        return parts.some((part) => part.paused)
      },
      pause() {
        for (const part of parts) part.pause()
      },
      play() {
        for (const part of parts) part.play()
      },
      stop: cancel,
      cancel,
    }
  }
  return {
    animate: (values, transition) => owner.animate(values, transition),
    preset,
    read: owner.read,
    stop: owner.stop,
    suspend: owner.suspend,
    resume: owner.resume,
    dispose() {
      owner.dispose()
      channels.clear()
    },
  }
}
