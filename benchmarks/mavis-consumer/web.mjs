// Invoke from a disposable Mavis checkout after candidate.mjs install.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fixture } from './candidate.mjs'

const cwd = resolve(process.argv[2] ?? '.')
const source = fileURLToPath(new URL('.', import.meta.url))
const run = (command, args) => execFileSync(command, args, { cwd, stdio: 'inherit' })
assert.equal(
  execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim(),
  fixture,
)
const artifacts = join(cwd, 'artifacts/mavis-consumer')
assert(existsSync(join(artifacts, 'web-packages.json')), 'Install the candidate first')
mkdirSync(artifacts, { recursive: true })
copyFileSync(join(source, 'web.config.mjs'), join(cwd, 'jolt.config.mjs'))
for (const name of ['sheet', 'composition', 'kanban'])
  copyFileSync(
    join(source, name + '.browser.ts'),
    join(cwd, 'test/browser', 'jolt-' + name + '.candidate.ts'),
  )

function suite(name, filters) {
  process.env.MAVIS_GATE_SUITE = name
  const report = join(artifacts, name + '.json')
  run('npm', ['run', 'build', '--workspace', '@getcortexlabs/mavis-web'])
  run('npm', ['run', 'web:build'])
  run('npx', ['--no-install', 'playwright', 'test', '-c', 'jolt.config.mjs', ...filters])
  const result = JSON.parse(readFileSync(report, 'utf8'))
  assert.equal(result.stats.skipped, 0, 'A selected consumer scenario was skipped')
  assert.equal(result.stats.flaky, 0)
  const collect = (suites) =>
    suites.flatMap((s) => [...(s.specs ?? []), ...collect(s.suites ?? [])])
  const specs = collect(result.suites)
  for (const engine of ['chromium', 'firefox', 'webkit']) {
    const cases = specs.filter((s) =>
      s.tests.some((t) => t.projectName === engine && t.status === 'expected'),
    )
    for (const expected of name === 'rc17'
      ? [
          'caught sheet resumes after heading',
          'a drag catches the opening Mavis sheet',
          'caught sheet resumes after child',
          'a swipe that starts',
          'carousel keyboard and nested editor',
          'cached drawing edits',
          'a drawing batch updates',
          'a sample tilt',
          'a manual clock',
          'a synthetic sensor replay stops',
          'leaving the board',
          'a column at capacity',
        ]
      : ['Kanban keeps the moving card']) {
      assert(
        cases.some((s) => s.title.includes(expected)),
        engine + ' missing case: ' + expected,
      )
    }
  }
}
// RC.17 calls Web features as runtime methods. Move it to the feature entries
// (#631) for every suite, then restore the consumer's tracked sources.
const entries = join(source, 'mavis-631.patch')
run('git', ['apply', '--check', entries])
run('git', ['apply', entries])
try {
  suite('rc17', ['--grep-invert', 'Kanban keeps the moving card'])
  // RC.17 cancels parent layout before calling Jolt. Exercise the proposed #425
  // adapter in a separate build.
  const patch = join(source, 'mavis-425.patch')
  run('git', ['apply', '--check', patch])
  run('git', ['apply', patch])
  try {
    suite('kanban-adoption', ['--grep', 'Kanban keeps the moving card'])
  } finally {
    run('git', ['apply', '--reverse', patch])
  }
} finally {
  run('git', ['apply', '--reverse', entries])
}
