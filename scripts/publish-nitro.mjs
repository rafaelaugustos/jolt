import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const [mode, tag, tested, releaseAsset] = process.argv.slice(2)
if (!['--check', '--publish'].includes(mode) || !tag || !tested || !releaseAsset)
  throw new Error(
    'Usage: node scripts/publish-nitro.mjs --check|--publish TAG TESTED.tgz RELEASE.tgz',
  )
const pkg = JSON.parse(
  readFileSync(new URL('../packages/nitro/package.json', import.meta.url)),
)
if (
  pkg.name !== '@rafaelaugusto/jolt-nitro' ||
  !/^\d+\.\d+\.\d+-beta\.\d+$/.test(pkg.version) ||
  tag !== 'nitro-v' + pkg.version
)
  throw new Error('Expected the beta tag for packages/nitro/package.json.')
const bytes = readFileSync(tested)
if (!bytes.equals(readFileSync(releaseAsset)))
  throw new Error('The release asset differs from the tested package.')
const packed = JSON.parse(
  execFileSync('tar', ['-xzOf', resolve(tested), 'package/package.json'], {
    encoding: 'utf8',
  }),
)
if (packed.name !== pkg.name || packed.version !== pkg.version)
  throw new Error('Unexpected identity inside the archive.')
const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
const registry = 'https://registry.npmjs.org'
const spec = pkg.name + '@' + pkg.version
console.log(spec, tag, integrity)
if (mode === '--publish') {
  const response = await fetch(
    registry + '/' + encodeURIComponent(pkg.name) + '/' + pkg.version,
  )
  if (response.ok) {
    const existing = await response.json()
    if (existing.dist?.integrity !== integrity)
      throw new Error('Published package has a different integrity.')
    console.log('Registry already contains the reviewed archive.')
  } else if (response.status === 404) {
    execFileSync(
      'npm',
      [
        'publish',
        resolve(releaseAsset),
        '--access',
        'public',
        '--tag',
        'beta',
        '--provenance',
        '--registry',
        registry,
      ],
      { stdio: 'inherit' },
    )
  } else {
    throw new Error('Registry lookup returned HTTP ' + response.status)
  }
}
