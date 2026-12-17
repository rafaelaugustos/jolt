import { bindOnEngine, rebuildOnEngine } from './engine-bindings.js'
import { checkTarget, type Host } from './context.js'
import type { CoreState } from './core.js'
import type { playScrollBinding } from './scroll-binding.js'
import type { OwnedBinding } from './interaction.js'
import { expand, needsEngine, shorthands, supported } from './interpreter/compile.js'
import {
  keyOf,
  groupOf,
  type Channel,
  type Internals,
  type Surface,
} from './interpreter/player.js'
import type { WebRuntime as Engine } from './runtime.js'
import type { FrameTask } from './scheduler.js'
import type { NativeScrollBinding } from './scroll.js'
import type { NumericValue, WebBindings } from './value.js'
import { shareOf } from './value-host.js'

/** How scroll mappings play, installed by the scroll functions. */
export interface ScrollOps {
  binding(source: NumericValue, property: string): NativeScrollBinding | undefined
  linked(source: object): boolean
  play: typeof playScrollBinding
}

/** A binding on the core or the engine, which follows its channels onto the engine. */
export interface BoundValues extends OwnedBinding {
  /** Whether it still owns any of its channels. */
  some(): boolean
  /** How the target's bound channels play. */
  path(): string | undefined
  /** Measure the target again and prepare its playback from the current values. */
  rebuild(): void
  /** On the core, call `changed` when playback, `stop()` or release takes a channel. */
  watch(changed: () => void): void
}

interface Bound {
  layer?: string
  target: HTMLElement
  surface: Surface
  channels: Map<string, [NumericValue, object]>
  delegate?: BoundValues
  changed?: () => void
}

interface Registry {
  internals: Internals
  all: Map<HTMLElement, Set<Bound>>
  wires: Map<
    Channel,
    { owner: Bound; node: NumericValue; listening?: boolean; cleanup?: () => void }
  >
  timelines: WeakSet<Animation>
  unwire(channel: Channel): void
}

const registries = new WeakMap<CoreState, Registry>()

const onEngine = (
  engine: Engine,
  target: HTMLElement,
  binding: ReturnType<typeof bindOnEngine>,
): BoundValues => ({
  ...binding,
  path: () => engine.surfaces.get(target)?.path,
  rebuild: () => rebuildOnEngine(engine, target),
  watch() {},
})

function registryOf(core: CoreState, host: Host): Registry {
  let registry = registries.get(core)
  if (registry) return registry
  const { player, document } = core
  const view = document.defaultView!
  const share = shareOf(core, host)
  let internals!: Internals
  player.extend((given) => {
    internals = given
    return [(...args) => bound(...args), (surface, channel) => take(surface, channel)]
  })
  const [, , , css, , write, render] = internals
  const all = new Map<HTMLElement, Set<Bound>>()
  const wires: Registry['wires'] = new Map()
  const timelines = new WeakSet<Animation>()
  const dirty = new Map<Surface, Set<string>>()
  const live = (surface: Surface) => player.surfaces.get(surface.element) === surface
  const task: FrameTask = {
    write: () => {
      const batch = [...dirty]
      dirty.clear()
      for (const [surface, groups] of batch) {
        if (!live(surface)) continue
        if (!surface.element.isConnected) core.runtime.release(surface.element)
        else for (const group of groups) render(surface, group)
      }
    },
  }
  const schedule = (surface: Surface, group: string) => {
    dirty.set(surface, (dirty.get(surface) ?? new Set()).add(group))
    share.scheduler.add(task)
  }
  const unwire = (channel: Channel) => {
    wires.get(channel)?.cleanup?.()
    wires.delete(channel)
  }
  const changed = (surface: Surface) => {
    for (const bound of [...(all.get(surface.element) ?? [])]) bound.changed?.()
  }
  const take = (surface: Surface, channel: Channel) => {
    channel.rest = channel.source!.get()
    channel.source = undefined
    unwire(channel)
    if (live(surface)) render(surface, groupOf(channel.property))
    changed(surface)
  }
  const end = (surface: Surface, channel: Channel, node: NumericValue) => {
    if (channel.source === node) take(surface, channel)
  }
  const bound = (surface: Surface, group: string, depth: boolean, moving: boolean) => {
    const channels = [...surface.channels.values()]
    for (const channel of channels)
      if (wires.has(channel) && channel.source !== wires.get(channel)!.node)
        unwire(channel)
    write(surface, group, css(surface, group, player.now(), depth))
    const native = core.scrollOps?.play(
      core,
      internals,
      surface,
      group,
      depth,
      channels,
      timelines,
    )
    for (const channel of channels) {
      const wire = wires.get(channel)
      if (!wire || groupOf(channel.property) !== group || wire.listening === !native)
        continue
      wire.cleanup?.()
      wire.listening = !native
      const ending = () => end(surface, channel, wire.node)
      wire.cleanup = native
        ? wire.node.onDispose(ending)
        : wire.node.listen(() => schedule(surface, group), ending)
    }
    if (!native && moving) schedule(surface, group)
  }
  const forget = (target: HTMLElement) => {
    const entries = all.get(target)
    if (!entries) return
    all.delete(target)
    for (const bound of entries) {
      for (const channel of bound.surface.channels.values()) unwire(channel)
      bound.changed?.()
    }
  }
  const clear = () => {
    for (const channel of [...wires.keys()]) unwire(channel)
    all.clear()
    dirty.clear()
    share.scheduler.remove(task)
  }
  const reduced = core.runtime.onReducedMotion(() => {
    for (const entries of all.values())
      for (const bound of entries)
        if (live(bound.surface))
          for (const group of new Set([...bound.channels.keys()].map(groupOf)))
            render(bound.surface, group)
  })
  const cleanup = () => {
    clear()
    reduced()
  }
  core.cleanups.add(cleanup)
  core.releases.add(forget)
  ;(core.moves ??= new Set()).add((engine) => {
    if (core.scrollOps) engine.scrollOps ??= core.scrollOps as never
    for (const entries of all.values())
      for (const bound of entries) {
        const owned = [...bound.channels].filter(([property]) =>
          holds(wires, bound, property),
        )
        if (!owned.length || !bound.target.isConnected) continue
        try {
          bound.delegate = onEngine(
            engine,
            bound.target,
            bindOnEngine(
              engine,
              bound.target,
              Object.fromEntries(
                owned.map(([property, [, handle]]) => [property, handle]),
              ),
              bound.layer,
            ),
          )
        } catch (error) {
          view.reportError(error)
        }
      }
    cleanup()
    core.cleanups.delete(cleanup)
    core.releases.delete(forget)
  })
  registry = { internals, all, wires, timelines, unwire }
  registries.set(core, registry)
  return registry
}

// The same value may be bound again by a different scope, even on the same layer.
function holds(wires: Registry['wires'], bound: Bound, property: string) {
  const channel = bound.surface.channels.get(keyOf(property, bound.layer))
  return !!channel && wires.get(channel)?.owner === bound
}

function onCore(
  core: CoreState,
  host: Host,
  target: HTMLElement,
  values: WebBindings,
  layer?: string,
): BoundValues {
  const { player } = core
  checkTarget(host, target)
  if (!values || typeof values !== 'object' || !Object.keys(values).length)
    throw new TypeError('bind() requires numeric motion values.')
  const { nodes } = shareOf(core, host)
  const channels = new Map<string, [NumericValue, object]>()
  for (const [name, value] of Object.entries(values) as [string, object][]) {
    if (/^shadow|Radius[XY]$/.test(name)) needsEngine(`Binding "${name}"`)
    if (!supported.test(name) && !shorthands[name])
      throw new TypeError('Unsupported binding property.')
    const source = nodes.get(value)
    if (!source || source.disposed)
      throw new TypeError('Bindings require a live value from this runtime.')
    for (const property of expand(name)) {
      if (name !== property && values[property as keyof WebBindings]) continue
      if (/olor/.test(property) !== (source.kind === 'color'))
        throw new TypeError(
          'Color channels require a color mapping; numeric channels require numeric values.',
        )
      channels.set(property, [source, value])
    }
  }
  const registry = registryOf(core, host)
  const [surfaceOf, channelOf, , , , , render, halt] = registry.internals
  const surface = surfaceOf(target)
  const bound: Bound = { target, surface, channels, layer }
  const held = []
  for (const [property, [node]] of channels) {
    const channel = channelOf(surface, property, layer)
    registry.unwire(channel)
    channel.source = node
    registry.wires.set(channel, { node, owner: bound })
    held.push(...channel.lives)
  }
  const entries = registry.all.get(target) ?? new Set<Bound>()
  registry.all.set(target, entries.add(bound))
  const groups = new Set([...channels.keys()].map(groupOf))
  if (held.length) halt(held)
  for (const group of groups) render(surface, group)
  const owns = (property: string) => holds(registry.wires, bound, property)
  const live = () => player.surfaces.get(target) === surface
  return {
    owns: () =>
      bound.delegate ? bound.delegate.owns() : live() && [...channels.keys()].every(owns),
    some: () =>
      bound.delegate ? bound.delegate.some() : live() && [...channels.keys()].some(owns),
    path: () =>
      bound.delegate
        ? bound.delegate.path()
        : [...groups].some((group) =>
              registry.timelines.has(surface.animations.get(group)!),
            )
          ? 'scroll-timeline'
          : 'scheduler',
    watch(changed) {
      bound.changed = changed
    },
    rebuild() {
      if (bound.delegate) bound.delegate.rebuild()
      else if (player.surfaces.get(target) === surface)
        for (const group of groups) render(surface, group)
    },
    dispose() {
      if (bound.delegate) return bound.delegate.dispose()
      entries.delete(bound)
      if (!entries.size && registry.all.get(target) === entries)
        registry.all.delete(target)
      if (player.surfaces.get(target) !== surface) return
      if (!target.isConnected) return core.runtime.release(target)
      for (const [property, [node]] of channels) {
        const key = keyOf(property, layer)
        const channel = surface.channels.get(key)
        if (!channel || registry.wires.get(channel)?.owner !== bound) continue
        if (layer) surface.channels.delete(key)
        else channel.rest = node.get()
        channel.source = undefined
        registry.unwire(channel)
        if (!surface.channels.size && !surface.leases?.size) player.release(target)
        else render(surface, groupOf(property))
      }
    },
  }
}

/** Bind values to an element's base channels, on the core or on the engine. */
export function bindValues(
  host: Host,
  target: HTMLElement,
  values: WebBindings,
  layer?: string,
): BoundValues {
  const engine = host.engine
  return engine
    ? onEngine(engine, target, bindOnEngine(engine, target, values, layer))
    : onCore(host.core!, host, target, values, layer)
}
