import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { View } from 'nitro-ui-renderer/hybrids'
import {
  nitroInteraction,
  nitroInteractionSlots,
  nitroMotion,
  type NitroInteraction,
  type NitroInteractionOptions,
  type NitroMotion,
  type NitroMotionDocument,
  type NitroMotionOptions,
} from '@rafaelaugusto/jolt-nitro'

export function useNitroMotion(options?: NitroMotionOptions) {
  const motion = useRef<NitroMotion | null>(null)
  const reducedMotion = options?.reducedMotion
  const ref = useCallback(
    (view: View | null) => {
      motion.current?.dispose()
      motion.current = view ? nitroMotion(view, { reducedMotion }) : null
    },
    [reducedMotion],
  )
  return { ref, motion }
}

/**
 * Runs interaction `name` once every slot's view is mounted. `ref(slot)` returns a stable
 * callback ref; new `parameters` update the running interaction, and the latest `on` handlers
 * receive its events.
 */
export function useNitroInteraction(
  document: NitroMotionDocument,
  name: string,
  options: NitroInteractionOptions = {},
) {
  const interaction = useRef<NitroInteraction | null>(null)
  const views = useRef<Record<string, View>>({})
  const refs = useRef(new Map<string, (view: View | null) => void>())
  const latest = useRef(options)
  latest.current = options
  const applied = useRef('')
  const slots = useMemo(
    () => nitroInteractionSlots(document, name, options.parameters),
    [document, name],
  )
  const sync = useCallback(() => {
    if (interaction.current) return
    if (!slots.every((slot) => views.current[slot])) return
    const { parameters = {}, on = {}, reducedMotion } = latest.current
    const handlers = Object.fromEntries(
      Object.keys(on).map((event) => [
        event,
        (value: number) => latest.current.on?.[event]?.(value),
      ]),
    )
    interaction.current = nitroInteraction(document, name, views.current, {
      parameters,
      on: handlers,
      reducedMotion,
    })
    applied.current = JSON.stringify(parameters)
  }, [document, name, slots])
  const latestSync = useRef(sync)
  latestSync.current = sync
  const ref = useCallback((slot: string) => {
    let callback = refs.current.get(slot)
    if (!callback) {
      callback = (view: View | null) => {
        if (views.current[slot] === view) return
        interaction.current?.dispose()
        interaction.current = null
        if (view) views.current[slot] = view
        else delete views.current[slot]
        latestSync.current()
      }
      refs.current.set(slot, callback)
    }
    return callback
  }, [])
  const parameters = JSON.stringify(options.parameters ?? {})
  useEffect(() => {
    if (!interaction.current || applied.current === parameters) return
    applied.current = parameters
    interaction.current.update(JSON.parse(parameters))
  }, [parameters])
  useEffect(() => {
    sync()
    return () => {
      interaction.current?.dispose()
      interaction.current = null
    }
  }, [sync])
  return { ref, interaction }
}
