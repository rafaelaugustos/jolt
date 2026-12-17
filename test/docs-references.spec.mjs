import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import {
  checkDocs,
  checkEntryPage,
  checkGuide,
  compareVersions,
} from '../scripts/check-docs-references.mjs'

const manifest = {
  version: '0.1.0-rc.18.4',
  exports: {
    '.': {},
    './package.json': './package.json',
    './web': {},
    './web/react': {},
    './testing/native': {},
  },
}
const guide = (text, file = 'docs/guide/sample.md') => checkGuide(file, text, manifest)

it('orders release candidates, betas and stable versions', () => {
  const ordered = [
    '0.1.0-beta.17',
    '0.1.0-rc.2',
    '0.1.0-rc.16',
    '0.1.0-rc.18',
    '0.1.0-rc.18.3',
    '0.1.0-rc.18.4',
    '0.1.0-rc.19',
    '0.1.0',
    '0.2.0-rc.1',
  ]
  for (let i = 0; i < ordered.length; i++)
    for (let j = 0; j < ordered.length; j++)
      expect(compareVersions(ordered[i], ordered[j])).toBe(Math.sign(i - j))
})

it('rejects an entry that package.json does not export', () => {
  expect(guide("import { x } from '@rafaelaugusto/jolt/web/react'")).toEqual([])
  expect(guide('**@rafaelaugusto/jolt/testing/native** adds a driver.')).toEqual([])
  expect(guide('The package `@rafaelaugusto/jolt-native` is optional.')).toEqual([])
  expect(
    guide('<img src="https://img.shields.io/npm/v/@rafaelaugusto/jolt/next">'),
  ).toEqual([])
  const problems = guide(
    "first line\nimport { dropHits } from '@rafaelaugusto/jolt/core'\n**@rafaelaugusto/jolt/testing/nativo**",
  )
  expect(problems).toHaveLength(2)
  expect(problems[0]).toContain('docs/guide/sample.md:2')
  expect(problems[0]).toContain('@rafaelaugusto/jolt/core')
  expect(problems[1]).toContain('@rafaelaugusto/jolt/testing/nativo')
})

it('rejects an install command older than the package version', () => {
  const swift = 'https://github.com/rafaelaugustos/jolt-swift'
  expect(guide('npm install @rafaelaugusto/jolt@next')).toEqual([])
  expect(
    guide(
      'npm install @rafaelaugusto/jolt@0.1.0-rc.18.4 @rafaelaugusto/jolt-native@0.1.0-rc.18.4',
    ),
  ).toEqual([])
  expect(guide(`.package(url: "${swift}.git", exact: "0.1.0-rc.18.4")`)).toEqual([])
  expect(guide(`Install from [jolt-swift](${swift}), tag \`v0.1.0-rc.18.4\`.`)).toEqual(
    [],
  )
  expect(guide('Available since **0.1.0-rc.13**, in the core package.')).toEqual([])
  expect(
    guide('[Release](https://github.com/rafaelaugustos/jolt/releases/tag/v0.1.0-rc.14)'),
  ).toEqual([])
  expect(guide('Install `@rafaelaugusto/jolt@0.1.0-rc.2` and rebuild.')).toHaveLength(1)
  expect(
    guide(
      'npm install @rafaelaugusto/jolt@0.1.0-rc.18.4 @rafaelaugusto/jolt-native@0.1.0-rc.2',
    ),
  ).toHaveLength(1)
  expect(guide(`.package(url: "${swift}.git", exact: "0.1.0-rc.16")`)).toHaveLength(1)
  expect(
    guide(
      `Available in **0.1.0-rc.16**. Install [jolt-swift](${swift}), tag \`v0.1.0-rc.16\`.`,
    ),
  ).toHaveLength(1)
  expect(
    guide(`标签 \`v0.1.0-rc.14\`（[jolt-swift](${swift})）`, 'docs/zh-Hans/guide/x.md'),
  ).toHaveLength(1)
})

it('leaves the versions named by the release history alone', () => {
  const line =
    'Use tag `v0.1.0-rc.14` of [jolt-swift](https://github.com/rafaelaugustos/jolt-swift).'
  expect(guide(line, 'docs/pt-BR/guide/release-history.md')).toEqual([])
  expect(guide(line, 'docs/guide/not-there-yet.md')).toHaveLength(1)
  expect(
    guide("from '@rafaelaugusto/jolt/core'", 'docs/guide/release-history.md'),
  ).toHaveLength(1)
})

it('requires the install table and the API page to list every entry', () => {
  const page = '`@rafaelaugusto/jolt/web` and `@rafaelaugusto/jolt/web/react`'
  expect(checkEntryPage('docs/guide/api.md', page, manifest)).toEqual([
    'docs/guide/api.md does not list the public entry @rafaelaugusto/jolt/testing/native.',
  ])
  expect(
    checkEntryPage(
      'docs/guide/api.md',
      page + ' `@rafaelaugusto/jolt/testing/native`',
      manifest,
    ),
  ).toEqual([])
})

it('passes on the guides of this repository in every language', () => {
  expect(checkDocs(fileURLToPath(new URL('../', import.meta.url)))).toEqual([])
})

// The entry list alone cannot catch a missing export in one translation.
// Reuse the runtime inventory verified by parity:check, including default exports.
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const { inventory } = JSON.parse(read('benchmarks/capability-matrix.json'))

it.each(['', 'pt-BR/', 'es/', 'zh-Hans/'])(
  'documents the runtime exports under their own imports in docs/%sguide/api.md',
  (locale) => {
    const page = read(`docs/${locale}guide/api.md`)
    const entries = page.split('{#entries}')[1].split('\n## ')[0]
    const rows = entries.split(/^- /m)
    const missing = []
    for (const { entry, exports } of inventory.modules) {
      const specifier = '@rafaelaugusto/jolt' + entry.slice(1)
      const row = rows.find((text) => text.includes('`' + specifier + '`')) ?? ''
      const names = new Set([...row.matchAll(/`(\w+)`/g)].map((match) => match[1]))
      for (const name of exports) {
        if (!names.has(name)) missing.push(specifier + ' → ' + name)
      }
    }
    expect(missing).toEqual([])
  },
)
