import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const fixture = '85250a40ad6bbe2fd60da3603060caf46780988d'
const root = fileURLToPath(new URL('../../', import.meta.url))
const packages = ['@rafaelaugusto/jolt', '@rafaelaugusto/jolt-native']
const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const head = (cwd) =>
  execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim()
const digest = (path) => createHash('sha512').update(readFileSync(path)).digest('base64')

export function pack(destination) {
  mkdirSync(destination, { recursive: true })
  const manifest = { source: head(root), fixture, packages: [] }
  for (const [index, cwd] of [root, join(root, 'packages/native')].entries()) {
    const [entry] = JSON.parse(
      execFileSync(
        'npm',
        ['pack', '--silent', '--json', '--pack-destination', destination],
        { cwd, encoding: 'utf8' },
      ),
    )
    assert.equal(entry.name, packages[index])
    const { name, version, filename, integrity } = entry
    manifest.packages.push({ name, version, filename, integrity })
  }
  writeFileSync(
    join(destination, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
  )
  return verify(destination)
}

export function verify(destination) {
  const manifest = json(join(destination, 'manifest.json'))
  assert.equal(
    manifest.source,
    head(root),
    'The candidate belongs to a different Jolt commit',
  )
  assert.equal(
    manifest.fixture,
    fixture,
    'The candidate requires a different Mavis fixture',
  )
  assert.deepEqual(
    manifest.packages.map((p) => p.name),
    packages,
  )
  for (const p of manifest.packages) {
    assert.equal(p.version, json(join(root, 'package.json')).version)
    assert.equal(basename(p.filename), p.filename)
    assert.equal('sha512-' + digest(join(destination, p.filename)), p.integrity)
  }
  return manifest
}

function install(destination, consumer, platform) {
  const manifest = verify(destination)
  assert.equal(
    head(consumer),
    fixture,
    'Use a disposable checkout at the pinned Mavis commit',
  )
  assert(['web', 'ios', 'android'].includes(platform))
  const locations = [consumer]
  if (platform !== 'web') locations.push(join(consumer, 'examples/catalog'))

  // npm resolves even same-version prereleases from these exact archives. Stage outside
  // the workspace so Mavis lockfiles or hoisting cannot substitute a registry copy.
  const stage = mkdtempSync(join(tmpdir(), 'jolt-mavis-packages-'))
  try {
    writeFileSync(join(stage, 'package.json'), '{"private":true}')
    execFileSync(
      'npm',
      [
        'install',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--legacy-peer-deps',
        ...manifest.packages.map((p) => join(destination, p.filename)),
      ],
      { cwd: realpathSync(stage), stdio: 'inherit' },
    )
    for (const p of manifest.packages) {
      assert.equal(
        json(join(stage, 'package-lock.json')).packages['node_modules/' + p.name]
          .integrity,
        p.integrity,
      )
      for (const dir of locations) {
        const path = join(dir, 'node_modules', p.name)
        assert(
          existsSync(join(dir, 'node_modules')),
          'Install the fixture dependencies first',
        )
        rmSync(path, { recursive: true, force: true })
        cpSync(join(stage, 'node_modules', p.name), path, { recursive: true })
        const resolver = createRequire(join(dir, 'package.json'))
        const entry =
          p.name === packages[0]
            ? resolver.resolve(p.name + '/web')
            : resolver.resolve(p.name)
        assert(realpathSync(entry).startsWith(realpathSync(path) + '/'))
        assert.equal(json(join(path, 'package.json')).version, p.version)
      }
    }
    if (platform !== 'web') {
      const path = join(consumer, 'examples/catalog/package.json')
      const app = json(path)
      const lockPath = join(consumer, 'examples/catalog/package-lock.json')
      const lock = json(lockPath)
      for (const p of manifest.packages) {
        app.dependencies[p.name] = p.version
        lock.packages[''].dependencies[p.name] = p.version
        lock.packages['node_modules/' + p.name] = {
          ...json(join(stage, 'package-lock.json')).packages['node_modules/' + p.name],
          resolved: 'file:' + relative(dirname(path), join(destination, p.filename)),
        }
      }
      writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n')
      writeFileSync(path, JSON.stringify(app, null, 2) + '\n')
    }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
  const report = join(consumer, 'artifacts/mavis-consumer', platform + '-packages.json')
  mkdirSync(dirname(report), { recursive: true })
  writeFileSync(report, JSON.stringify(manifest, null, 2) + '\n')
  console.log(JSON.stringify(manifest))
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, directory, consumer, platform] = process.argv.slice(2)
  const destination = resolve(directory)
  if (action === 'pack') pack(destination)
  else if (action === 'install') install(destination, resolve(consumer), platform)
  else
    throw new Error(
      'Usage: candidate.mjs pack DIR | install DIR DISPOSABLE_MAVIS_CHECKOUT web|ios|android',
    )
}
