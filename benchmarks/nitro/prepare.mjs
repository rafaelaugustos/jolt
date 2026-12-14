import { execFileSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { installLaunchSurface } from '../../examples/kinetic-press/launch/install.mjs'

const [host, directory, archive, example = 'relay'] = process.argv.slice(2)
if (
  !['react', 'vue'].includes(host) ||
  !directory ||
  !archive ||
  !['relay', 'kinetic-press', 'graphs'].includes(example)
)
  throw new Error(
    'Usage: node benchmarks/nitro/prepare.mjs react|vue EMPTY_DIRECTORY PACKAGE.tgz [kinetic-press|graphs]',
  )
const root = resolve(directory)
const tarball = resolve(archive)
if (!existsSync(tarball)) throw new Error('Pack packages/nitro before preparing a host.')
mkdirSync(root, { recursive: true })
if (readdirSync(root).length) throw new Error('Use an empty fixture directory.')
const sdk = host === 'react' ? '0.4.0' : '0.3.0'
const dependencies = Object.fromEntries(
  [
    'nitro-ui-cli',
    'nitro-ui-core',
    'nitro-ui-layout',
    'nitro-ui-renderer',
    'nitro-ui-runtime',
  ].map((name) => [name, sdk]),
)
Object.assign(
  dependencies,
  host === 'react'
    ? { react: '19.3.0' }
    : {
        '@getcortexlabs/nitroui-vue': '0.4.0',
        '@vue/runtime-core': '3.5.46',
      },
)
dependencies['@rafaelaugusto/jolt-nitro'] = 'file:./' + basename(tarball)
copyFileSync(tarball, join(root, basename(tarball)))
const inputs = fileURLToPath(new URL('.', import.meta.url))
if (example === 'kinetic-press') {
  const press = resolve(inputs, '../../examples/kinetic-press')
  copyFileSync(join(press, host + '.ts'), join(root, 'main.ts'))
  for (const file of ['scene.ts', 'press.ts', 'artwork.ts', 'fonts']) {
    cpSync(join(press, file), join(root, file), { recursive: true })
  }
} else if (example === 'graphs') {
  copyFileSync(join(inputs, 'graphs', host + '.ts'), join(root, 'main.ts'))
  copyFileSync(join(inputs, 'graphs', 'scene.ts'), join(root, 'scene.ts'))
  const documents = readFileSync(
    resolve(inputs, '../../demo/src/interaction-graphs.ts'),
    'utf8',
  ).replace(
    "import type { MotionDocument } from '@rafaelaugusto/jolt/interaction'",
    "import type { NitroMotionDocument as MotionDocument } from '@rafaelaugusto/jolt-nitro'",
  )
  if (!documents.includes('@rafaelaugusto/jolt-nitro'))
    throw new Error('The demo graph documents changed their import.')
  writeFileSync(join(root, 'documents.ts'), documents)
} else {
  copyFileSync(join(inputs, host, 'main.ts'), join(root, 'main.ts'))
  copyFileSync(join(inputs, 'scene.ts'), join(root, 'scene.ts'))
}
copyFileSync(join(inputs, 'setup.ts'), join(root, 'setup.ts'))
const name =
  example === 'kinetic-press'
    ? 'KineticPress'
    : example === 'graphs'
      ? host === 'react'
        ? 'JoltGraphsReact'
        : 'JoltGraphsVue'
      : host === 'react'
        ? 'JoltReact'
        : 'JoltVue'
const write = (file, data) =>
  writeFileSync(join(root, file), JSON.stringify(data, null, 2) + '\n')
write('package.json', {
  name: 'jolt-nitro-' + host,
  private: true,
  type: 'module',
  dependencies,
})
write('app.json', { name, entry: 'main.ts', modules: [], reactCompiler: false })
write('tsconfig.json', {
  extends: 'nitro-ui-cli/tsconfig.json',
  compilerOptions: { lib: ['ESNext', 'DOM'] },
  include: ['main.ts', 'scene.ts', ...(example === 'graphs' ? ['documents.ts'] : [])],
})
const run = (...args) => execFileSync('bun', args, { cwd: root, stdio: 'inherit' })
run('install', '--linker', 'hoisted')
run('setup.ts', host, example)
if (example === 'kinetic-press') installLaunchSurface(root)
run('run', 'nitro-ui', 'prepare')
