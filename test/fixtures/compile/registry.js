export function registerCurveTables(tables) {
  globalThis.registered = (globalThis.registered ?? []).concat(tables)
}
export function animate() {}
