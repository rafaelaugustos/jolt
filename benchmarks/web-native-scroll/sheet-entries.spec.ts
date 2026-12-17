import { expect, test, type Page } from '@playwright/test'

const rows = Array.from({ length: 30 }, (_, i) => `<div>Row ${i + 1}</div>`).join('')
/** A runtime on the core alone, with the sheet markup of the native-scrolling fixture. */
const start = async (page: Page, engine = false) => {
  await page.goto('/?mode=swipe')
  await page.evaluate(() => window.ready)
  await page.evaluate(
    ([rows, engine]) => {
      const fixture = window.fixture
      for (const row of fixture.rows) row.dispose()
      if (engine) fixture.attachEngine()
      fixture.el('stage').innerHTML =
        '<div id="backdrop"></div><section id="sheet"><div id="handle">Drag</div><div id="list">' +
        rows +
        '</div></section>'
    },
    [rows, engine] as const,
  )
}
const create = (page: Page, entry: 'scroll' | 'gestures', scoped = false) =>
  page.evaluate(
    ([entry, scoped]) => {
      const fixture = window.fixture
      const scope = scoped ? fixture.runtime.scope() : undefined
      const create = entry === 'scroll' ? fixture.scrollSheet : fixture.gestureSheet
      const changes: unknown[] = []
      const sheet = create(scope ?? fixture.runtime, fixture.el('sheet'), {
        host: fixture.el('stage'),
        handle: fixture.el('handle'),
        backdrop: fixture.el('backdrop'),
        scrollView: fixture.el('list'),
        snap: [160, '75%'],
        onChange: (point, cause) => changes.push(['change', point, cause]),
        onDismiss: (cause) => changes.push(['dismiss', cause]),
      })
      Object.assign(window, { sheet, scope, sheetChanges: changes })
      return [sheet.execution, fixture.engineAttached()]
    },
    [entry, scoped] as const,
  )
type Probe = Window & {
  sheet: import('../../src/web/public.js').WebBottomSheet
  scope?: import('../../src/web/public.js').WebMotionScope
  sheetChanges: unknown[]
}
const height = (page: Page) =>
  page.evaluate(() => Math.round((window as unknown as Probe).sheet.visibleHeight))
const restored = (page: Page) =>
  page.evaluate(() =>
    ['stage', 'sheet', 'backdrop', 'list'].map(
      (id) => document.getElementById(id)?.getAttribute('style') ?? '',
    ),
  )

test('the scroll-sheet entry moves a sheet on native scrolling without the engine', async ({
  page,
}) => {
  await start(page)
  expect(await create(page, 'scroll')).toEqual(['scroll', false])
  await page.evaluate(() => (window as unknown as Probe).sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
  await page.locator('#handle').focus()
  await page.keyboard.press('End')
  await expect.poll(() => height(page)).toBe(315)
  await expect
    .poll(() =>
      page.evaluate(() => getComputedStyle(document.getElementById('backdrop')!).opacity),
    )
    .toBe('0.4')
  await page.keyboard.press('Escape')
  await expect.poll(() => height(page)).toBe(0)
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Probe).sheetChanges))
    .toEqual([
      ['change', 160, 'program'],
      ['change', '75%', 'accessibility'],
      ['change', null, 'back'],
      ['dismiss', 'back'],
    ])
  await expect(
    page.evaluate(() =>
      window.fixture.gestureRelations([
        { gesture: (window as unknown as Probe).sheet, other: {}, relation: 'block' },
      ]),
    ),
  ).rejects.toThrow(/execution: 'gestures'/)
  expect(await page.evaluate(() => window.fixture.engineAttached())).toBe(false)
})

for (const entry of ['scroll', 'gestures'] as const)
  for (const engine of [false, true])
    test(`a ${entry} entry sheet ends with release, removal, its scope and the runtime${engine ? ' on the engine' : ''}`, async ({
      page,
    }) => {
      await start(page, engine)
      const disposed = () =>
        page.evaluate(() => (window as unknown as Probe).sheet.disposed)
      await create(page, entry)
      await page.evaluate(() => (window as unknown as Probe).sheet.open(160))
      await expect.poll(() => height(page)).toBe(160)
      await page.evaluate(() =>
        window.fixture.runtime.release(window.fixture.el('sheet')),
      )
      expect(await disposed()).toBe(true)
      expect(await restored(page)).toEqual(['', '', '', ''])

      await create(page, entry)
      await page.evaluate(() => window.fixture.el('sheet').remove())
      await expect.poll(disposed).toBe(true)
      await page.evaluate(
        (rows) =>
          window.fixture
            .el('stage')
            .insertAdjacentHTML(
              'beforeend',
              '<section id="sheet"><div id="handle">Drag</div><div id="list">' +
                rows +
                '</div></section>',
            ),
        rows,
      )

      await create(page, entry, true)
      await page.evaluate(() => (window as unknown as Probe).scope!.dispose())
      expect(await disposed()).toBe(true)

      await create(page, entry)
      await page.evaluate(() => window.fixture.runtime.dispose())
      expect(await disposed()).toBe(true)
      expect(await restored(page)).toEqual(['', '', '', ''])
      expect(await page.evaluate(() => window.fixture.engineAttached())).toBe(engine)
    })

test('each single-execution entry rejects the other executions', async ({ page }) => {
  await start(page)
  for (const [entry, execution, message] of [
    ['scroll', 'gestures', /native scrolling/],
    ['scroll', 'auto', /native scrolling/],
    ['scroll', 'fast', /Unknown sheet execution/],
    ['gestures', 'scroll', /pointer gestures/],
    ['gestures', 'auto', /pointer gestures/],
    ['gestures', 'fast', /Unknown sheet execution/],
  ] as const)
    await expect(
      page.evaluate(
        ([entry, execution]) => {
          const fixture = window.fixture
          const create = (
            entry === 'scroll' ? fixture.scrollSheet : fixture.gestureSheet
          ) as typeof fixture.fullSheet
          create(fixture.runtime, fixture.el('sheet'), {
            host: fixture.el('stage'),
            handle: fixture.el('handle'),
            snap: [160],
            execution: execution as never,
          })
        },
        [entry, execution] as const,
      ),
    ).rejects.toThrow(message)
  expect(await restored(page)).toEqual(['', '', '', ''])
  expect(await create(page, 'gestures')).toEqual(['gestures', false])
  await page.evaluate(() => (window as unknown as Probe).sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
})

test('the fixture takes its sheets from the entries this run asks for', async ({
  page,
  browserName,
}) => {
  const split = process.env.JOLT_SHEET_ENTRIES === 'split'
  await page.goto('/')
  await page.evaluate(() => window.ready)
  expect(await page.evaluate(() => window.fixture.entries)).toBe(split ? 'split' : 'full')
  expect(
    await page.evaluate(() => [
      window.fixture.sheet.execution,
      window.fixture.engineAttached(),
    ]),
  ).toEqual(browserName === 'firefox' ? ['gestures', false] : ['scroll', false])
})

test('a gesture sheet keeps its own layer across handoff and restores unrelated motion', async ({
  page,
}) => {
  await start(page)
  await page.evaluate(() => {
    const { runtime, el } = window.fixture
    runtime.set(el('sheet'), { x: 17, y: 3 })
  })
  expect(await create(page, 'gestures', true)).toEqual(['gestures', false])
  await page.evaluate(() => (window as unknown as Probe).sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
  const pose = () =>
    page.evaluate(() => {
      const style = getComputedStyle(window.fixture.el('sheet'))
      const matrix = new DOMMatrix(style.transform)
      return [matrix.m41, matrix.m42].map(Math.round)
    })
  await expect.poll(async () => (await pose())[0]).toBe(17)
  const startPose = await pose()
  expect(startPose[1]).not.toBe(3)
  await page.evaluate(() => window.fixture.attachEngine())
  await expect.poll(pose).toEqual(startPose)
  await page.evaluate(() => (window as unknown as Probe).sheet.expand())
  await expect.poll(() => height(page)).toBeGreaterThan(160)
  await page.evaluate(() => (window as unknown as Probe).scope!.dispose())
  await expect.poll(pose).toEqual([17, 3])
})

for (const action of ['release', 'remove', 'dispose', 'runtime'] as const)
  test(`gesture sheets preserve an external transform on ${action}`, async ({ page }) => {
    await start(page)
    await create(page, 'gestures')
    const result = await page.evaluate(async (action) => {
      const sheet = (window as unknown as Probe).sheet
      sheet.open()
      await new Promise(requestAnimationFrame)
      const { fixture } = window
      const panel = fixture.el('sheet')
      panel.style.setProperty('transform', 'translateX(54px)', 'important')
      if (action === 'release') fixture.runtime.release(panel)
      else if (action === 'remove') panel.remove()
      else if (action === 'dispose') sheet.dispose()
      else fixture.runtime.dispose()
      await new Promise(requestAnimationFrame)
      return [
        sheet.disposed,
        panel.style.transform,
        panel.style.getPropertyPriority('transform'),
      ]
    }, action)
    expect(result).toEqual([true, 'translateX(54px)', 'important'])
  })
