// Use only captured interior frames. Changes on the boundaries of a long task
// can have been committed before the block began or just after it ended.
export function assess(scene, frames, { from, to }) {
  const decoded = frames.filter((f) => Number.isFinite(f.position))
  const initial = decoded.find((f) => f.timestamp < from)?.position,
    final = decoded.findLast((f) => f.timestamp > to)?.position
  const [start, end] = { sheet: [160, 560], carousel: [0, 300], header: [200, 64] }[scene]
  if (!(Math.abs(initial - start) <= 3 && Math.abs(final - end) <= 3))
    throw new Error('Unexpected ' + scene + ' endpoints ' + initial + ' -> ' + final)
  const inside = decoded.filter(
    (f) => f.timestamp > from + 5 && f.timestamp < to - 5 && f.marker >= 0,
  )
  const span = inside.length
    ? Math.round(inside.at(-1).timestamp - inside[0].timestamp)
    : 0
  const fresh = inside.length >= 2 && inside.at(-1).marker - inside[0].marker >= 2
  const travel = fresh ? Math.abs(inside.at(-1).position - inside[0].position) : null
  return {
    initial,
    final,
    block: Math.round(to - from),
    undecoded: frames.length - decoded.length,
    samples: inside.length,
    span,
    travel,
    coverage: fresh ? (travel >= 3 ? 'moved' : 'still') : 'unknown',
  }
}

function ordered(values) {
  if (!values.length || values.some((v) => !Number.isFinite(v)))
    throw new Error('Invalid sample')
  return [...values].sort((a, b) => a - b)
}

export function median(values) {
  const sorted = ordered(values)
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] +
      sorted[Math.floor(sorted.length / 2)]) /
    2
  )
}

export function animationStats(rows) {
  const result = {}
  for (const key of [
    'startup',
    'dispatch',
    'schedule',
    'first',
    'threadMs',
    'taskMs',
    'callbacks',
    'idleCallbacks',
    'activeBytes',
    'retainedBytes',
    'sampleMs',
  ])
    result[key] = median(rows.map((r) => r[key]))
  const gaps = ordered(rows.flatMap((r) => r.gaps))
  const rank = (p) => gaps[Math.ceil(gaps.length * p) - 1]
  return {
    ...result,
    p95: rank(0.95),
    p99: rank(0.99),
    long: rows.reduce((n, r) => n + r.gaps.filter((g) => g > 1.5 * r.cadence).length, 0),
    intervals: gaps.length,
  }
}

export function readRun(content) {
  const [meta, ...all] = content
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  if (!all.pop()?.end) throw new Error('Incomplete run')
  const rows = all.filter((row) => row.version === undefined)
  const versions = all.filter((row) => row.version)
  const expected = new Set()
  if (meta.kind === 'animate') {
    for (const name of Object.keys(meta.fixtures))
      for (const size of meta.sizes)
        for (let i = 0; i < meta.rounds; i++) expected.add([name, size, i].join('/'))
  } else if (meta.kind === 'scroll') {
    if (
      meta.browsers.length !== versions.length ||
      meta.browsers.some((browser) => !versions.some((v) => v.browser === browser))
    )
      throw new Error('Missing browser versions')
    for (const browser of meta.browsers)
      for (const scene of meta.scenes)
        for (const variant of meta.variants)
          for (const delay of meta.delays)
            for (let i = 0; i < meta.rounds; i++)
              expected.add([browser, scene, variant, delay, i].join('/'))
  } else throw new Error('Unknown benchmark')
  for (const row of rows) {
    const key =
      meta.kind === 'animate'
        ? [row.name, row.size, row.round]
        : [row.browser, row.scene, row.variant, row.delay, row.round]
    if (!expected.delete(key.join('/')))
      throw new Error('Unexpected or repeated row ' + key)
    if (meta.kind === 'scroll') {
      const coverage =
        row.travel === null ? 'unknown' : row.travel >= 3 ? 'moved' : 'still'
      if (
        row.coverage !== coverage ||
        !(row.block >= row.delay) ||
        (row.travel !== null && !(row.samples >= 2 && row.span > 0 && row.travel >= 0))
      )
        throw new Error('Invalid block')
    } else if (!row.gaps.length || !(row.cadence > 0) || !(row.idleMs >= 249))
      throw new Error('Invalid sampling window')
  }
  if (expected.size || !rows.length) throw new Error('Missing trials')
  return { meta, rows, versions }
}
