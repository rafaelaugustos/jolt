/** One recognized site the build could not replace. */
export interface JoltFallback {
  file: string
  /** One-based source line, when available. */
  line?: number
  operation: string
  reason: string
}

/** Decisions made while compiling source modules, before bundler tree shaking. */
export interface JoltBuildReport {
  /** Framework bindings compiled to CSS, including view and interaction rules. */
  css: number
  /** Static animate calls and individual sequence steps played with element.animate. */
  waapi: number
  /** Static scrollLinked calls, including those with a deferred runtime fallback. */
  timelines: number
  /** Immediate Web haptic requests using the compiled runtime. */
  haptics: number
  /** Calls to interaction replaced with packed programs. */
  graphs: number
  /** Web sequence calls containing the steps already counted under waapi. */
  sequences: number
  /** Web preset definitions removed from the application. */
  presets: number
  /** Repeated Web plans that use an earlier plan in the same module. */
  reusedPlans: number
  /** Distinct tables registered by the NativeScript startup module. */
  nativeTables: number
  /** Web bindings and calls, and interaction graphs left for the runtime. */
  dynamic: JoltFallback[]
}

export interface ReportOptions {
  /** Receive a build summary. No report or logging is enabled by default. */
  report?: (report: JoltBuildReport) => void
}

export function emptyReport(): JoltBuildReport {
  return {
    css: 0,
    waapi: 0,
    timelines: 0,
    haptics: 0,
    graphs: 0,
    sequences: 0,
    presets: 0,
    reusedPlans: 0,
    nativeTables: 0,
    dynamic: [],
  }
}

/** Combine in source order, independent of worker or loader completion order. */
export function summarize(modules: Iterable<JoltBuildReport>): JoltBuildReport {
  const result = emptyReport()
  for (const module of modules) {
    result.css += module.css
    result.waapi += module.waapi
    result.timelines += module.timelines
    result.haptics += module.haptics
    result.graphs += module.graphs
    result.sequences += module.sequences
    result.presets += module.presets
    result.reusedPlans += module.reusedPlans
    result.nativeTables += module.nativeTables
    for (const item of module.dynamic) result.dynamic.push({ ...item })
  }
  result.dynamic.sort(
    (a, b) => a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0),
  )
  return result
}
