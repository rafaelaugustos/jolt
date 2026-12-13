import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

export const site = 'https://jolt.rafaelaugusto.dev/guide/errors'

const literal = String.raw`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\x60(?:[^\x60\\]|\\.)*\x60`
export const pattern = new RegExp(
  String.raw`\bnew (Error|TypeError|RangeError|SyntaxError)\((\s*)(${literal})(?=\s*[,)])`,
  'g',
)

export function errorCode(source) {
  const text = source.slice(1, -1).replace(/\$\{[^}]*\}/g, '…')
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return 'J' + hash.toString(36).padStart(7, '0').slice(-6).toUpperCase()
}

export function productionMessage(code) {
  return `Jolt ${code}: ${site}#${code.toLowerCase()}`
}

export function readableMessage(source) {
  const quote = source[0]
  const body = source.slice(1, -1).replace(/\$\{[^}]*\}/g, '…')
  if (quote === '`') return body.replace(/\\`/g, '`').replace(/\\\$/g, '$')
  return body.replace(new RegExp(`\\\\${quote}`, 'g'), quote).replace(/\\\\/g, '\\')
}

function files(directory, extension) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    if (statSync(path).isDirectory()) return files(path, extension)
    return path.endsWith(extension) && !path.endsWith('.d.ts') ? [path] : []
  })
}

// The build plugins run in Node during the build, where messages stay readable.
const buildTime = (file, root) =>
  relative(root, file).split('\\').join('/').startsWith('compiler/')

export function collect(root) {
  const codes = new Map()
  for (const file of files(join(root, 'src'), '.ts').filter(
    (file) => !buildTime(file, join(root, 'src')),
  ))
    for (const match of readFileSync(file, 'utf8').matchAll(pattern)) {
      const code = errorCode(match[3])
      const message = readableMessage(match[3])
      const known = codes.get(code)
      if (known && known.message !== message)
        throw new Error(`${code} names two messages: ${known.message} / ${message}`)
      if (!known) codes.set(code, { message, files: new Set() })
      codes.get(code).files.add(relative(root, file))
    }
  return new Map([...codes].sort(([a], [b]) => a.localeCompare(b)))
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function decode(segment) {
  const values = []
  let value = 0,
    shift = 0
  for (const char of segment) {
    const digit = alphabet.indexOf(char)
    value += (digit & 31) << shift
    if (digit & 32) shift += 5
    else {
      values.push(value & 1 ? -(value >>> 1) : value >>> 1)
      value = shift = 0
    }
  }
  return values
}

function encode(values) {
  return values
    .map((number) => {
      let value = number < 0 ? (-number << 1) | 1 : number << 1,
        out = ''
      do {
        let digit = value & 31
        value >>>= 5
        if (value) digit |= 32
        out += alphabet[digit]
      } while (value)
      return out
    })
    .join('')
}

function shiftMappings(mappings, shifts) {
  return mappings
    .split(';')
    .map((line, index) => {
      const moves = shifts.get(index)
      if (!moves || !line) return line
      let previous = 0,
        written = 0
      return line
        .split(',')
        .map((segment) => {
          const [column, ...rest] = decode(segment)
          const absolute = previous + column
          previous = absolute
          let moved = absolute
          for (const move of moves) if (absolute >= move.at) moved += move.by
          const relativeColumn = moved - written
          written = moved
          return encode([relativeColumn, ...rest])
        })
        .join(',')
    })
    .join(';')
}

export function transform(code, helper) {
  const shifts = new Map()
  let lineStarts = null
  const lineOf = (offset) => {
    lineStarts ??= [0, ...[...code.matchAll(/\n/g)].map((m) => m.index + 1)]
    let low = 0,
      high = lineStarts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (lineStarts[middle] <= offset) low = middle
      else high = middle - 1
    }
    return [low, offset - lineStarts[low]]
  }
  let count = 0
  const out = code.replace(pattern, (all, type, space, source, offset) => {
    if (source.includes('\n')) return all
    count++
    const start = offset + all.length - source.length
    const before = "process.env.NODE_ENV !== 'production' ? "
    const after = helper
      ? ` : joltErrorCode(${JSON.stringify(errorCode(source))})`
      : ` : ${JSON.stringify(productionMessage(errorCode(source)))}`
    const [line, column] = lineOf(start)
    const list = shifts.get(line) ?? []
    list.push(
      { at: column, by: before.length },
      { at: column + source.length, by: after.length },
    )
    shifts.set(line, list)
    return `new ${type}(${space}${before}${source}${after}`
  })
  if (!helper || !count) return { code: out, shifts, count }
  const line = `import { errorCode as joltErrorCode } from '${helper}'\n`
  const map = out.lastIndexOf('\n//# sourceMappingURL=')
  const imported =
    map < 0 ? `${out}\n${line}` : `${out.slice(0, map + 1)}${line}${out.slice(map + 1)}`
  return { code: imported, shifts, count }
}

export function transformDirectory(directory) {
  let total = 0
  for (const file of files(directory, '.js')) {
    if (buildTime(file, directory)) continue
    const original = readFileSync(file, 'utf8')
    let helper = relative(dirname(file), join(directory, 'core/error-code.js'))
      .split('\\')
      .join('/')
    if (!helper.startsWith('.')) helper = './' + helper
    const { code, shifts, count } = transform(original, helper)
    if (!count) continue
    total += count
    writeFileSync(file, code)
    const mapFile = file + '.map'
    if (!existsSync(mapFile)) continue
    const map = JSON.parse(readFileSync(mapFile, 'utf8'))
    for (const moves of shifts.values()) moves.sort((a, b) => a.at - b.at)
    map.mappings = shiftMappings(map.mappings, shifts)
    writeFileSync(mapFile, JSON.stringify(map))
  }
  return total
}

const intro = {
  '': [
    'Error codes',
    'Development builds throw the full message below. Production builds drop the text and throw `Jolt <code>` with a link to this page, when the bundler defines `process.env.NODE_ENV` as `"production"`, as Vite, webpack, NativeScript and esbuild with minification do. `…` marks a value inserted when the error is thrown.',
    'Code',
    'Message',
  ],
  'pt-BR/': [
    'Códigos de erro',
    'Builds de desenvolvimento lançam a mensagem completa abaixo. Builds de produção removem o texto e lançam `Jolt <código>` com um link para esta página, quando o bundler define `process.env.NODE_ENV` como `"production"`, como fazem Vite, webpack, NativeScript e esbuild com minificação. `…` marca um valor inserido quando o erro é lançado.',
    'Código',
    'Mensagem',
  ],
  'es/': [
    'Códigos de error',
    'Las compilaciones de desarrollo lanzan el mensaje completo de abajo. Las de producción eliminan el texto y lanzan `Jolt <código>` con un enlace a esta página, cuando el bundler define `process.env.NODE_ENV` como `"production"`, como hacen Vite, webpack, NativeScript y esbuild con minificación. `…` marca un valor insertado al lanzar el error.',
    'Código',
    'Mensaje',
  ],
  'zh-Hans/': [
    '错误代码',
    '开发构建会抛出下面的完整消息。当打包工具把 `process.env.NODE_ENV` 定义为 `"production"` 时（Vite、webpack、NativeScript 和开启压缩的 esbuild 都会这样做），生产构建会去掉文本，只抛出 `Jolt <代码>` 和指向本页的链接。`…` 表示抛出错误时插入的值。',
    '代码',
    '消息',
  ],
}

export function page(codes, language = '') {
  const [title, text, code, message] = intro[language]
  const cell = (value) =>
    value.replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\{\{/g, '{&#123;')
  const rows = [...codes].map(
    ([id, entry]) =>
      `| <span id="${id.toLowerCase()}">${id}</span> | ${cell(entry.message)} |`,
  )
  return [
    `# ${title}`,
    '',
    text,
    '',
    `| ${code} | ${message} |`,
    '| --- | --- |',
    ...rows,
    '',
  ].join('\n')
}

export const languages = Object.keys(intro)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const command = process.argv[2]
  if (command === 'dist') {
    const count = transformDirectory(join(root, 'dist'))
    console.error(`Production error codes: ${count} messages guarded in dist/.`)
  } else {
    const codes = collect(root)
    const stale = []
    for (const language of languages) {
      const file = join(root, 'docs', language, 'guide/errors.md')
      const expected = page(codes, language)
      if (command === 'docs') writeFileSync(file, expected)
      else if (!existsSync(file) || readFileSync(file, 'utf8') !== expected)
        stale.push(relative(root, file))
    }
    if (stale.length) {
      console.error(`${stale.join(', ')} out of date. Run npm run errors:docs.`)
      process.exit(1)
    }
    console.log(`${codes.size} error codes documented.`)
  }
}
