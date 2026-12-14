import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const build = args.includes('--build')
const requested = args.filter((arg) => arg === 'android' || arg === 'ios')
const platforms = requested.length
  ? requested
  : process.platform === 'darwin'
    ? ['android', 'ios']
    : ['android']
const directory =
  process.env.JOLT_NS_COMPILED_REUSE || mkdtempSync(join(tmpdir(), 'jolt-ns-compiled-'))
console.log(`Compiled consumer workspace: ${directory}`)
const run = (command, commandArgs, cwd = directory) =>
  execFileSync(command, commandArgs, { cwd, stdio: 'inherit' })

if (!process.env.JOLT_NS_COMPILED_REUSE) {
  cpSync(join(root, 'test/fixtures/package-consumers/ns-compiled'), directory, {
    recursive: true,
  })
  const [packed] = JSON.parse(
    execFileSync(
      'npm',
      ['pack', '--ignore-scripts', '--json', '--pack-destination', directory],
      { cwd: root, encoding: 'utf8' },
    ),
  )
  const file = join(directory, 'package.json')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  manifest.dependencies['@rafaelaugusto/jolt'] =
    `file:${join(directory, packed.filename)}`
  writeFileSync(file, JSON.stringify(manifest, null, 2))
  run('npm', ['install', '--no-audit', '--no-fund'])
}
if (!existsSync(join(directory, 'App_Resources')))
  cpSync(
    join(directory, 'node_modules/@nativescript/template-blank/App_Resources'),
    join(directory, 'App_Resources'),
    { recursive: true },
  )

const failures = []
for (const platform of platforms) {
  console.log(`\nns-compiled --platform ${platform}${build ? ' --build' : ''}`)
  const result = spawnSync(
    join(directory, 'node_modules/.bin/ns-compiled'),
    ['.', '--platform', platform, '--all-errors', ...(build ? ['--build'] : [])],
    { cwd: directory, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  )
  const output = `${result.stdout}${result.stderr}`
  const log = join(directory, `ns-compiled-${platform}.log`)
  writeFileSync(log, output)
  const lines = [...new Set(output.split('\n'))]
  const refusals = lines.filter((line) =>
    / is not supported in a release build yet: /.test(line),
  )
  const jolt = refusals.filter((line) => line.includes('@rafaelaugusto/jolt/'))
  const native = lines.filter((line) =>
    /^(e: @rafaelaugusto\/jolt\/|@rafaelaugusto\/jolt\/\S+: error: )/.test(line),
  )
  if (result.status === 0)
    console.log(`${platform}: compiled without refusals${build ? ' and built' : ''}`)
  else {
    console.log(output.split('\n').slice(-80).join('\n'))
    failures.push(
      `${platform}: exit ${result.status}, ${jolt.length} refusal(s) inside @rafaelaugusto/jolt` +
        (refusals.length > jolt.length
          ? `, ${refusals.length - jolt.length} elsewhere`
          : '') +
        (native.length
          ? `, ${native.length} native compiler error(s) in Jolt files`
          : '') +
        `. Full output: ${log}`,
    )
  }
}
if (failures.length) {
  console.error(`\n${failures.join('\n')}`)
  process.exit(1)
}
