import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const swiftui = 'packages/swiftui/Sources/JoltGraphExecutor'
const circles = 'packages/swiftui/Sources/JoltCircleKernel'
const nitroApple = 'packages/nitro/graph'
const nitroJava = 'packages/nitro/android/src/main/java/org/rafaelaugusto/jolt'
const java = 'platforms/android/java/org/rafaelaugusto/jolt'

/** One source per executor and physics kernel; the packages ship byte-identical copies. */
export const copies = [
  ['platforms/ios/src/JoltInteractionCore.h', `${swiftui}/JoltInteractionCore.h`],
  ['platforms/ios/src/JoltSpringState.h', `${swiftui}/JoltSpringState.h`],
  ['platforms/ios/src/JoltInteractionCore.h', `${nitroApple}/JoltInteractionCore.h`],
  ['platforms/ios/src/JoltSpringState.h', `${nitroApple}/JoltSpringState.h`],
  [`${swiftui}/JoltGraphExecutor.c`, `${nitroApple}/JoltGraphExecutor.c`],
  [`${swiftui}/include/JoltGraphExecutor.h`, `${nitroApple}/include/JoltGraphExecutor.h`],
  [`${java}/InteractionCore.java`, `${nitroJava}/InteractionCore.java`],
  [`${java}/SpringState.java`, `${nitroJava}/SpringState.java`],
  ['platforms/ios/src/JoltCircleMath.h', `${circles}/JoltCircleMath.h`],
]

export function staleCopies() {
  return copies.filter(([from, to]) => {
    try {
      return (
        readFileSync(resolve(root, from), 'utf8') !==
        readFileSync(resolve(root, to), 'utf8')
      )
    } catch {
      return true
    }
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--check')) {
    const stale = staleCopies()
    if (stale.length) {
      console.error(
        `Executor copies differ from their sources; run npm run interaction:sync:\n${stale
          .map(([from, to]) => `  ${to} (from ${from})`)
          .join('\n')}`,
      )
      process.exit(1)
    }
    console.log(`${copies.length} executor copies match their sources.`)
  } else
    for (const [from, to] of copies) {
      mkdirSync(dirname(resolve(root, to)), { recursive: true })
      writeFileSync(resolve(root, to), readFileSync(resolve(root, from)))
    }
}
