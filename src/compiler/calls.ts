export interface CallSiteOptions {
  /** The module compiled calls import their player from. */
  compiledModule?: string
}

export interface CallSiteResult {
  code: string
  compiled: number
  warnings: string[]
}

export function compileCallSites(
  _source: string,
  _filename: string,
  _options: CallSiteOptions = {},
): CallSiteResult | undefined {
  return undefined
}
