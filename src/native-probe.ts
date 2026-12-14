/** Asks the native build whether it has a capability; a build that predates the method answers false. */
export function nativeProbe(probe: () => boolean): boolean {
  try {
    return probe() === true
  } catch {
    return false
  }
}
