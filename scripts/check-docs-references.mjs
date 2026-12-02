import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const PACKAGE = '@rafaelaugusto/jolt'
const LOCALES = ['', 'pt-BR/', 'es/', 'zh-Hans/']
const ENTRY_PAGES = ['install.md', 'api.md']
const VERSION = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?`
const SPECIFIER = /(?<![\w/.-])@rafaelaugusto\/jolt((?:\/[A-Za-z0-9_-]+)+)/g
const HISTORY = /(?:^|\/)release-history\.md$/
const NPM_SPEC = new RegExp(
  String.raw`@rafaelaugusto\/jolt(?:-native)?@(${VERSION})`,
  'g',
)
const SWIFT_REQUIREMENT = new RegExp(
  String.raw`\b(?:exact|from|branch|revision):\s*"v?(${VERSION})"`,
  'g',
)
const SWIFT_TAG = new RegExp('`v(' + VERSION + ')`', 'g')

function identifiers(version) {
  const [core, ...rest] = version.split('-')
  return {
    core: core.split('.').map(Number),
    pre: rest.length ? rest.join('-').split('.') : [],
  }
}

export function compareVersions(a, b) {
  const left = identifiers(a),
    right = identifiers(b)
  for (let i = 0; i < 3; i++)
    if (left.core[i] !== right.core[i]) return left.core[i] < right.core[i] ? -1 : 1
  if (!left.pre.length || !right.pre.length)
    return left.pre.length === right.pre.length ? 0 : left.pre.length ? -1 : 1
  for (let i = 0; i < Math.max(left.pre.length, right.pre.length); i++) {
    const x = left.pre[i],
      y = right.pre[i]
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1
    if (x === y) continue
    const numeric = [x, y].map((part) => /^\d+$/.test(part))
    if (numeric[0] && numeric[1]) return Number(x) < Number(y) ? -1 : 1
    if (numeric[0] !== numeric[1]) return numeric[0] ? -1 : 1
    return x < y ? -1 : 1
  }
  return 0
}

const entryNames = (manifest) =>
  Object.keys(manifest.exports)
    .filter((name) => name !== '.' && name !== './package.json')
    .map((name) => name.slice(1))

export function checkGuide(file, text, manifest) {
  const problems = [],
    exported = new Set(entryNames(manifest))
  text.split('\n').forEach((line, index) => {
    const at = `${file}:${index + 1}`
    for (const [, path] of line.matchAll(SPECIFIER))
      if (!exported.has(path))
        problems.push(
          `${at} names ${PACKAGE}${path}, which package.json does not export.`,
        )
    if (HISTORY.test(file)) return
    const versions = [...line.matchAll(NPM_SPEC)].map((match) => match[1])
    if (line.includes('jolt-swift') || line.includes('rafaelaugustos/jolt.git'))
      for (const pattern of [SWIFT_REQUIREMENT, SWIFT_TAG])
        versions.push(...[...line.matchAll(pattern)].map((match) => match[1]))
    for (const version of versions)
      if (compareVersions(version, manifest.version) < 0)
        problems.push(
          `${at} installs ${version}, older than the package version ${manifest.version}. Name the current release or state "since" without an install command.`,
        )
  })
  return problems
}

export function checkEntryPage(file, text, manifest) {
  const named = new Set([...text.matchAll(SPECIFIER)].map((match) => match[1]))
  return entryNames(manifest)
    .filter((path) => !named.has(path))
    .map((path) => `${file} does not list the public entry ${PACKAGE}${path}.`)
}

function markdown(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory())
      return ['node_modules', '.vitepress', 'public'].includes(entry.name)
        ? []
        : markdown(path)
    return entry.name.endsWith('.md') ? [path] : []
  })
}

export function checkDocs(root) {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const problems = []
  for (const path of [join(root, 'README.md'), ...markdown(join(root, 'docs'))])
    problems.push(
      ...checkGuide(relative(root, path), readFileSync(path, 'utf8'), manifest),
    )
  for (const locale of LOCALES)
    for (const page of ENTRY_PAGES) {
      const file = `docs/${locale}guide/${page}`
      problems.push(
        ...checkEntryPage(file, readFileSync(join(root, file), 'utf8'), manifest),
      )
    }
  return problems
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkDocs(fileURLToPath(new URL('../', import.meta.url)))
  if (problems.length) {
    console.error(problems.join('\n'))
    console.error(`\n${problems.length} stale reference(s) in the guides.`)
    process.exit(1)
  }
  console.log('Guides name exported entries and the current release only.')
}
