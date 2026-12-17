import { expect, test, type Page } from '@playwright/test'

type Boot = Parameters<Window['fixture']['boot']>
const load = async (page: Page, mode?: Boot[0]) => {
  await page.goto(mode ? `/?mode=${mode}` : '/')
  await page.evaluate(() => window.ready)
}
const boot = async (page: Page, mode: Boot[0], settings: Boot[1] = {}) => {
  await load(page)
  await page.evaluate(
    ([mode, settings]) => window.fixture.boot(mode, settings as Boot[1]),
    [mode, settings as Record<string, unknown>] as const,
  )
}
const height = (page: Page) =>
  page.evaluate(() => Math.round(window.fixture.sheet.visibleHeight))
const changes = (page: Page) => page.evaluate(() => window.fixture.changes as unknown[][])
const scrollTimelines = (name: string) => name !== 'firefox'
const frames = (page: Page, count: number) =>
  page.evaluate(
    (count) =>
      new Promise<void>((done) => {
        const next = (left: number) =>
          left ? requestAnimationFrame(() => next(left - 1)) : done()
        next(count)
      }),
    count,
  )
const scrollEnds = (page: Page) =>
  page.evaluate(() => Number(document.getElementById('stage')!.dataset.ends ?? 0))
const countScrollEnds = (page: Page) =>
  page.evaluate(() => {
    const stage = document.getElementById('stage')!
    stage.dataset.ends = '0'
    stage.addEventListener('scrollend', () => {
      stage.dataset.ends = String(Number(stage.dataset.ends) + 1)
    })
  })

test('an auto sheet runs on native scrolling where scroll timelines exist', async ({
  page,
  browserName,
}) => {
  await boot(page, 'sheet')
  expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe(
    scrollTimelines(browserName) ? 'scroll' : 'gestures',
  )
  await boot(page, 'sheet', { sheet: { execution: 'gestures' } })
  expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe('gestures')
  await boot(page, 'sheet', { defaultExecution: true })
  expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe('gestures')
  await boot(page, 'sheet', { extra: true })
  expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe('gestures')
  await expect(
    page.evaluate(() =>
      window.fixture.boot('sheet', { extra: true, sheet: { execution: 'scroll' } }),
    ),
  ).rejects.toThrow(/only|children|backdrop/)
  await expect(
    page.evaluate(() =>
      window.fixture.boot('sheet', { sheet: { execution: 'fast' as never } }),
    ),
  ).rejects.toThrow(/execution/)
})

test('an open sheet with a backdrop takes touches on its host', async ({
  page,
  browserName,
}) => {
  test.skip(!scrollTimelines(browserName), 'The sheet runs on gestures here')
  const host = () =>
    page.evaluate(() => getComputedStyle(document.getElementById('stage')!).pointerEvents)
  await boot(page, 'sheet')
  expect(await host()).toBe('none')
  await page.evaluate(() => window.fixture.sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
  expect(await host()).toBe('auto')
  await page.mouse.click(300, (await page.locator('#stage').boundingBox())!.y + 40)
  await expect.poll(() => height(page)).toBe(0)
  expect(await host()).toBe('none')
  expect(await changes(page)).toContainEqual(['dismiss', 'backdrop'])
  await page.evaluate(() => window.fixture.sheet.open(160))
  await expect.poll(() => host()).toBe('auto')
  await page.evaluate(() => window.fixture.sheet.dispose())
  expect(
    await page.evaluate(() => document.getElementById('stage')!.style.pointerEvents),
  ).toBe('')
})

test('touch WebKit keeps a sheet without a backdrop on gestures', async ({
  page,
  browserName,
}) => {
  test.skip(!scrollTimelines(browserName), 'The sheet runs on gestures here')
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 })
    Object.assign(window, { ongesturestart: null })
  })
  await boot(page, 'sheet')
  expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe('scroll')
  await boot(page, 'sheet', { modal: 'content' })
  expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe('gestures')
  await boot(page, 'sheet', { modal: 'content', sheet: { execution: 'scroll' } })
  expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe('scroll')
})

for (const execution of ['auto', 'gestures'] as const)
  test(`${execution} sheet snaps by keyboard, dismisses once and returns focus`, async ({
    page,
  }) => {
    await boot(page, 'sheet', { sheet: { execution } })
    await page.locator('#action').focus()
    await page.locator('#action').click()
    await expect.poll(() => height(page)).toBe(160)
    await page.locator('#handle').focus()
    await page.keyboard.press('End')
    // Read the visual and accessible positions on the same frame. The
    // spring can pass through 315 before its final overshoot has settled.
    await expect
      .poll(() =>
        page.evaluate(() => [
          Math.round(window.fixture.sheet.visibleHeight),
          getComputedStyle(document.getElementById('backdrop')!).opacity,
          document.getElementById('handle')!.getAttribute('aria-valuenow'),
        ]),
      )
      .toEqual([315, '0.4', '315'])
    await page.keyboard.press('ArrowDown')
    await expect.poll(() => height(page)).toBe(160)
    await page.keyboard.press('Escape')
    await expect.poll(() => height(page)).toBe(0)
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.id))
      .toBe('action')
    expect(await changes(page)).toEqual([
      ['change', 160, 'program'],
      ['change', '75%', 'accessibility'],
      ['change', 160, 'accessibility'],
      ['change', null, 'back'],
      ['dismiss', 'back'],
    ])
    expect(
      await page.evaluate(
        () => getComputedStyle(document.getElementById('sheet')!).visibility,
      ),
    ).toBe('hidden')
  })

test('scroll sheet follows wheels and leaves the list its own scrolling', async ({
  page,
  browserName,
}) => {
  test.skip(!scrollTimelines(browserName), 'Firefox keeps the gesture sheet')
  await boot(page, 'sheet')
  await page.evaluate(() => window.fixture.sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
  const handle = (await page.locator('#handle').boundingBox())!
  await page.mouse.move(handle.x + 60, handle.y + 10)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => height(page)).toBe(315)
  await expect
    .poll(async () => (await changes(page)).at(-1))
    .toEqual(['change', '75%', 'drag'])
  const list = (await page.locator('#list').boundingBox())!
  await page.mouse.move(list.x + 60, list.y + 60)
  await page.mouse.wheel(0, 120)
  await expect
    .poll(() => page.evaluate(() => document.getElementById('list')!.scrollTop))
    .toBeGreaterThan(60)
  expect(await height(page)).toBe(315)
  await page.mouse.move(handle.x + 60, handle.y - 140)
  await page.mouse.wheel(0, -600)
  await expect.poll(() => height(page)).toBe(0)
  await expect
    .poll(async () => (await changes(page)).filter(([kind]) => kind === 'dismiss'))
    .toEqual([['dismiss', 'drag']])
})

test('touch drags chain from the list to the sheet', async ({
  page,
  browserName,
  context,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Touch scrolling is driven through the DevTools protocol',
  )
  test.skip(
    process.platform === 'linux',
    'Headless Chromium on Linux ignores synthesized touch scroll gestures, even on a plain scroller',
  )
  await boot(page, 'sheet')
  const cdp = await context.newCDPSession(page)
  const swipe = (x: number, y: number, yDistance: number) =>
    cdp.send('Input.synthesizeScrollGesture', {
      x,
      y,
      yDistance,
      speed: 800,
      gestureSourceType: 'touch',
      preventFling: true,
    })
  await page.evaluate(() => window.fixture.sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
  const list = (await page.locator('#list').boundingBox())!
  await swipe(list.x + 80, list.y + 40, -100)
  await expect
    .poll(() => page.evaluate(() => document.getElementById('list')!.scrollTop))
    .toBeGreaterThan(80)
  expect(await height(page)).toBe(160)
  await swipe(list.x + 80, list.y + 40, 200)
  await expect
    .poll(() => page.evaluate(() => document.getElementById('list')!.scrollTop))
    .toBe(0)
  await swipe(list.x + 80, list.y + 40, 150)
  await expect.poll(() => height(page)).toBe(0)
  await page.evaluate(() => window.fixture.sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
  const handle = (await page.locator('#handle').boundingBox())!
  await swipe(handle.x + 80, handle.y + 10, -200)
  await expect.poll(() => height(page)).toBe(315)
})

for (const execution of ['auto', 'gestures'] as const)
  test(`${execution} sheet settles program moves at once under reduced motion`, async ({
    page,
  }) => {
    await boot(page, 'sheet', { reducedMotion: 'always', sheet: { execution } })
    expect(
      await page.evaluate(async () => {
        window.fixture.sheet.open('75%')
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        return Math.round(window.fixture.sheet.visibleHeight)
      }),
    ).toBe(315)
    await expect
      .poll(() =>
        page.evaluate(
          () => getComputedStyle(document.getElementById('backdrop')!).opacity,
        ),
      )
      .toBe('0.4')
  })

test('mouse drags move the sheet without selecting its text', async ({ page }) => {
  await boot(page, 'sheet')
  await page.evaluate(() => window.fixture.sheet.open())
  await expect.poll(() => height(page)).toBe(160)
  await page.evaluate(() => window.fixture.sheet.expand())
  await expect.poll(() => height(page)).toBeGreaterThan(160)
  const expanded = await height(page)
  const handle = (await page.locator('#handle').boundingBox())!
  const x = handle.x + handle.width / 2,
    y = handle.y + Math.min(handle.height / 2, 24)
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 24; step++) {
    await page.mouse.move(x, y + step * 6)
    await page.waitForTimeout(12)
  }
  await page.mouse.up()
  await expect.poll(() => height(page)).toBeLessThan(expanded)
  expect(await page.evaluate(() => String(getSelection()))).toBe('')
})

test('a backdrop drag cannot steal an active sheet pull', async ({ page }) => {
  await boot(page, 'sheet', { reducedMotion: 'always', sheet: { execution: 'scroll' } })
  await page.evaluate(() => window.fixture.sheet.open(160))
  const dragAllowed = (id: string) =>
    page
      .locator(id)
      .evaluate((el) =>
        el.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true })),
      )
  expect(await dragAllowed('#backdrop')).toBe(true)
  const box = (await page.locator('#handle').boundingBox())!
  await page.mouse.move(box.x + 72, box.y + 15)
  await page.mouse.down()
  await page.mouse.move(box.x + 72, box.y + 46)
  expect(await height(page)).toBe(129)
  expect(await dragAllowed('#backdrop')).toBe(false)
  await page.mouse.up()
  expect(await dragAllowed('#backdrop')).toBe(true)
  expect(await dragAllowed('#handle')).toBe(false)
  await page.evaluate(() => window.fixture.sheet.dispose())
  expect(await dragAllowed('#handle')).toBe(true)
})

test('a sheet that cannot close opens on the stop it was given', async ({ page }) => {
  await boot(page, 'sheet', { sheet: { dismissible: false, snap: [120, 360] } })
  await page.evaluate(() => window.fixture.sheet.open(120))
  await expect.poll(() => height(page)).toBe(120)
  await page.waitForTimeout(400)
  expect(await height(page)).toBe(120)
  expect(await page.evaluate(() => window.fixture.sheet.snapPoint)).toBe(120)
  await page.evaluate(() => window.fixture.sheet.expand())
  await expect.poll(() => height(page)).toBe(360)
  await page.evaluate(() => window.fixture.sheet.collapse())
  await expect.poll(() => height(page)).toBe(120)
})

for (const reducedMotion of ['always', 'never'] as const)
  test(`a sheet opened as it is created stays open${reducedMotion === 'always' ? ' under reduced motion' : ''}`, async ({
    page,
  }) => {
    await load(page, 'swipe')
    await page.evaluate((reducedMotion) => {
      window.fixture.boot('sheet', { reducedMotion })
      window.fixture.sheet.open()
    }, reducedMotion)
    await expect.poll(() => height(page)).toBe(160)
    await frames(page, 30)
    expect(await height(page)).toBe(160)
    expect(await changes(page)).toEqual([['change', 160, 'program']])
  })

for (const dismissible of [true, false])
  test(`input right after an open lets it finish${dismissible ? '' : ' on a sheet that cannot close'}`, async ({
    page,
  }) => {
    await boot(page, 'sheet', { sheet: { dismissible } })
    const scrolling = await page.evaluate(
      () => window.fixture.sheet.execution === 'scroll',
    )
    for (const type of ['keydown', 'wheel', ...(scrolling ? ['pointerdown'] : [])]) {
      await boot(page, 'sheet', { sheet: { dismissible } })
      await page.evaluate((type) => {
        window.fixture.sheet.open()
        const handle = document.getElementById('handle')!
        if (type === 'keydown')
          handle.dispatchEvent(new KeyboardEvent(type, { key: 'Shift', bubbles: true }))
        else if (type === 'wheel')
          handle.dispatchEvent(new WheelEvent(type, { bubbles: true }))
        else
          for (const kind of ['pointerdown', 'pointerup'])
            handle.dispatchEvent(
              new PointerEvent(kind, {
                bubbles: true,
                pointerType: 'mouse',
                isPrimary: true,
              }),
            )
      }, type)
      await expect.poll(() => height(page), { message: type }).toBe(160)
      await frames(page, 30)
      expect(await height(page), type).toBe(160)
      expect(await changes(page), type).toEqual([['change', 160, 'program']])
    }
  })

test('a short wheel settles on the stop nearest to where it went', async ({
  page,
  browserName,
}) => {
  test.skip(!scrollTimelines(browserName), 'Firefox keeps the gesture sheet')
  await boot(page, 'sheet')
  for (const stop of [160, '75%'] as const) {
    await page.evaluate((stop) => window.fixture.sheet.snapTo(stop), stop)
    const opened = stop === 160 ? 160 : 315
    await expect.poll(() => height(page)).toBe(opened)
    await countScrollEnds(page)
    const handle = (await page.locator('#handle').boundingBox())!
    await page.mouse.move(handle.x + 60, handle.y + 10)
    await page.mouse.wheel(0, -12)
    await expect.poll(() => scrollEnds(page)).toBeGreaterThan(0)
    await expect.poll(() => height(page)).toBe(opened)
    await frames(page, 30)
    expect(await height(page)).toBe(opened)
  }
  expect(await changes(page)).toEqual([
    ['change', 160, 'program'],
    ['change', '75%', 'program'],
  ])
})

test('a sheet enters with motion when focus moves into it as it opens', async ({
  page,
}) => {
  await boot(page, 'sheet')
  const heights = await page.evaluate(
    () =>
      new Promise<number[]>((done) =>
        requestAnimationFrame(() => {
          window.fixture.sheet.open()
          document.getElementById('field')!.focus()
          const seen: number[] = []
          const sample = () => {
            seen.push(Math.round(window.fixture.sheet.visibleHeight))
            if (seen.length < 40) requestAnimationFrame(sample)
            else done(seen)
          }
          requestAnimationFrame(sample)
        }),
      ),
  )
  expect(heights[0], String(heights)).toBeLessThan(40)
  expect(
    heights.filter((value) => value > 40 && value < 120).length,
    String(heights),
  ).toBeGreaterThan(0)
  await expect.poll(() => height(page)).toBe(160)
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('field')
  expect(await changes(page)).toEqual([['change', 160, 'program']])
})

type Sample = [height: number, shown: number, visible: boolean, frame: boolean]
const appear = (page: Page, host: 'stage' | 'dialog', open = true) =>
  page.evaluate(
    ([host, open]) =>
      new Promise<Sample[]>((done) => {
        const stage = document.getElementById('stage')!,
          panel = document.getElementById('sheet')!
        const samples: Sample[] = []
        const sample = (frame: boolean) =>
          samples.push([
            Math.round(window.fixture.sheet.visibleHeight),
            Math.round(
              stage.getBoundingClientRect().bottom - panel.getBoundingClientRect().top,
            ),
            getComputedStyle(panel).visibility === 'visible',
            frame,
          ])
        const observer = new ResizeObserver(() => sample(false))
        observer.observe(stage)
        if (host === 'dialog')
          (document.getElementById('dialog') as HTMLDialogElement).showModal()
        else stage.style.display = ''
        if (open) window.fixture.sheet.open()
        let left = 40
        const next = () => {
          sample(true)
          if (--left) requestAnimationFrame(next)
          else {
            observer.disconnect()
            done(samples)
          }
        }
        requestAnimationFrame(next)
      }),
    [host, open] as const,
  )
const painted = (samples: Sample[]) =>
  samples.filter(([, , , frame], i) => !frame || samples[i + 1]?.[3] !== false)
const expectEntrance = async (page: Page, samples: Sample[]) => {
  const heights = samples.filter(([, , , frame]) => frame).map(([height]) => height)
  if ((await page.evaluate(() => window.fixture.sheet.execution)) === 'scroll') {
    expect(heights[0], String(heights)).toBeLessThan(40)
    expect(
      heights.filter((value) => value > 40 && value < 200).length,
      String(heights),
    ).toBeGreaterThan(0)
  } else {
    // The spring advances with elapsed time, so a late frame lands further along.
    const shown = painted(samples).filter(([, , visible]) => visible)
    expect(
      shown.filter(
        ([height, at], i) => at > height + 2 || (i > 0 && at < shown[i - 1]![1] - 2),
      ),
      JSON.stringify(samples),
    ).toEqual([])
    expect(
      shown.some(([, at]) => at > 2 && at < 238),
      JSON.stringify(samples),
    ).toBe(true)
  }
  await expect.poll(() => height(page)).toBe(240)
  expect(await changes(page)).toEqual([['change', 'content', 'program']])
}
const reported = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(String(error)))
  return errors
}
const mutate = (page: Page) =>
  page.evaluate(async () => {
    const frame = () => new Promise(requestAnimationFrame)
    const note = document.createElement('p')
    document.body.append(note)
    await frame()
    note.hidden = true
    note.setAttribute('aria-busy', 'true')
    await frame()
    note.remove()
    await frame()
    await frame()
  })

test('a sheet made in a hidden host enters with motion as the host appears', async ({
  page,
  browserName,
}) => {
  test.skip(!scrollTimelines(browserName), 'Firefox keeps the gesture sheet')
  await boot(page, 'sheet', { hidden: true, fitted: true })
  await expectEntrance(page, await appear(page, 'stage'))
})

test('a gesture sheet made in a hidden host stays through document changes and enters as the host appears', async ({
  page,
}) => {
  const errors = reported(page)
  await boot(page, 'sheet', {
    hidden: true,
    fitted: true,
    sheet: { execution: 'gestures' },
  })
  expect(
    await page.evaluate(() => {
      const field = document.getElementById('field')!
      window.fixture.runtime.set(field, { x: 4 })
      return field.style.transform
    }),
  ).toContain('translate(4px')
  await mutate(page)
  expect(
    await page.evaluate(() => [
      window.fixture.sheet.execution,
      window.fixture.sheet.disposed,
      document.getElementById('handle')!.getAttribute('role'),
      document.getElementById('field')!.style.transform,
    ]),
  ).toEqual(['gestures', false, 'slider', ''])
  await expectEntrance(page, await appear(page, 'stage'))
  expect(errors).toEqual([])
})

for (const execution of ['gestures', 'auto'] as const)
  test(`a closed dialog keeps its ${execution} sheet through document changes and enters it as it opens`, async ({
    page,
  }) => {
    const errors = reported(page)
    await boot(page, 'sheet', { dialog: true, fitted: true, sheet: { execution } })
    await mutate(page)
    expect(await page.evaluate(() => window.fixture.sheet.disposed)).toBe(false)
    await expectEntrance(page, await appear(page, 'dialog'))
    expect(errors).toEqual([])
  })

test('a gesture sheet opened in a hidden host enters as the host appears', async ({
  page,
}) => {
  const errors = reported(page)
  await boot(page, 'sheet', {
    hidden: true,
    fitted: true,
    sheet: { execution: 'gestures' },
  })
  expect(
    await page.evaluate(() => {
      window.fixture.sheet.open()
      return [window.fixture.sheet.snapPoint, window.fixture.sheet.visibleHeight]
    }),
  ).toEqual(['content', 0])
  await mutate(page)
  await expectEntrance(page, await appear(page, 'stage', false))
  expect(errors).toEqual([])
})

test('a gesture sheet keeps its stop while its dialog closes and reopens', async ({
  page,
}) => {
  const errors = reported(page)
  await boot(page, 'sheet', {
    dialog: true,
    fitted: true,
    sheet: { execution: 'gestures' },
  })
  const interrupted = await page.evaluate(async () => {
    const dialog = document.getElementById('dialog') as HTMLDialogElement
    dialog.showModal()
    window.fixture.sheet.open()
    for (let frame = 0; frame < 60 && !window.fixture.sheet.visibleHeight; frame++)
      await new Promise(requestAnimationFrame)
    dialog.close()
    return window.fixture.sheet.visibleHeight
  })
  expect(interrupted).toBeGreaterThan(0)
  expect(interrupted).toBeLessThan(240)
  await mutate(page)
  expect(
    await page.evaluate(() => [
      window.fixture.sheet.disposed,
      window.fixture.sheet.snapPoint,
      Math.round(window.fixture.sheet.visibleHeight),
    ]),
  ).toEqual([false, 'content', 240])
  const samples = await appear(page, 'dialog', false)
  expect(
    samples.filter(
      ([height, shown, visible]) =>
        height !== 240 || !visible || Math.abs(shown - 240) > 2,
    ),
    JSON.stringify(samples),
  ).toEqual([])
  expect(
    await page.evaluate(() => {
      ;(document.getElementById('dialog') as HTMLDialogElement).close()
      window.fixture.sheet.dismiss()
      return [
        window.fixture.sheet.visibleHeight,
        getComputedStyle(document.getElementById('sheet')!).visibility,
      ]
    }),
  ).toEqual([0, 'hidden'])
  expect(await changes(page)).toEqual([
    ['change', 'content', 'program'],
    ['change', null, 'program'],
    ['dismiss', 'program'],
  ])
  expect(errors).toEqual([])
})

/**
 * What each frame paints: an intersection observation runs after layout and resize
 * observations, just before paint, so it sees the offset the browser shows.
 */
type Painted = [shown: number, visible: boolean]
const paints = (
  page: Page,
  steps: { host: 'stage' | 'dialog'; dismiss?: 'task' | 'frame'; open?: boolean },
) =>
  page.evaluate(async ({ host, dismiss, open }) => {
    const frame = () => new Promise(requestAnimationFrame)
    const stage = document.getElementById('stage')!,
      panel = document.getElementById('sheet')!,
      dialog = document.getElementById('dialog') as HTMLDialogElement | null
    const show = () => (dialog ? dialog.showModal() : (stage.style.display = ''))
    const hide = () => (dialog ? dialog.close() : (stage.style.display = 'none'))
    const samples: Painted[] = []
    const record = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.rootBounds)
            samples.push([
              Math.round(entry.rootBounds.bottom - entry.boundingClientRect.top),
              getComputedStyle(panel).visibility === 'visible',
            ])
      },
      { root: stage, threshold: Array.from({ length: 101 }, (_, i) => i / 100) },
    )
    if (dismiss) {
      show()
      window.fixture.sheet.open()
      for (let i = 0; i < 90 && Math.round(window.fixture.sheet.visibleHeight) < 240; i++)
        await frame()
      await frame()
      hide()
      if (dismiss === 'frame') await frame()
      window.fixture.sheet.dismiss()
      if (dismiss === 'frame') await frame()
    }
    record.observe(panel)
    if (host === 'dialog') show()
    else stage.style.display = ''
    if (open) window.fixture.sheet.open()
    for (let i = 0; i < 45; i++) await frame()
    record.disconnect()
    return samples
  }, steps)

for (const host of ['dialog', 'stage'] as const)
  test(`a native-scrolling sheet entering from a hidden ${host} first paints its closed position`, async ({
    page,
  }) => {
    const errors = reported(page)
    await boot(page, 'sheet', {
      ...(host === 'dialog' ? { dialog: true } : { hidden: true }),
      fitted: true,
      sheet: { execution: 'scroll' },
    })
    await mutate(page)
    const samples = await paints(page, { host, open: true })
    const shown = samples.filter(([, visible]) => visible).map(([at]) => at)
    expect(shown[0], JSON.stringify(samples)).toBeLessThan(120)
    expect(
      shown.filter((at, i) => i > 0 && at < shown[i - 1]! - 2),
      JSON.stringify(samples),
    ).toEqual([])
    await expect.poll(() => height(page)).toBe(240)
    expect(await changes(page)).toEqual([['change', 'content', 'program']])
    expect(errors).toEqual([])
  })

for (const host of ['dialog', 'stage'] as const)
  for (const dismiss of ['task', 'frame'] as const)
    test(`a native-scrolling sheet dismissed while its ${host} is hidden stays closed when it appears${dismiss === 'task' ? ' in the same task' : ''}`, async ({
      page,
    }) => {
      const errors = reported(page)
      await boot(page, 'sheet', {
        ...(host === 'dialog' ? { dialog: true } : { hidden: true }),
        fitted: true,
        sheet: { execution: 'scroll' },
      })
      const samples = await paints(page, { host, dismiss })
      expect(
        samples.filter(([at, visible]) => visible && at > 2),
        JSON.stringify(samples),
      ).toEqual([])
      await frames(page, 30)
      expect(
        await page.evaluate(() => [
          window.fixture.sheet.snapPoint,
          window.fixture.sheet.visibleHeight,
          getComputedStyle(document.getElementById('sheet')!).visibility,
        ]),
      ).toEqual([null, 0, 'hidden'])
      expect(await changes(page)).toEqual([
        ['change', 'content', 'program'],
        ['change', null, 'program'],
        ['dismiss', 'program'],
      ])
      expect(errors).toEqual([])
    })

test('a native-scrolling sheet keeps its stop while its dialog closes and reopens', async ({
  page,
}) => {
  const errors = reported(page)
  await boot(page, 'sheet', {
    dialog: true,
    fitted: true,
    sheet: { execution: 'scroll' },
  })
  const interrupted = await page.evaluate(async () => {
    const dialog = document.getElementById('dialog') as HTMLDialogElement
    dialog.showModal()
    window.fixture.sheet.open()
    let height = 0
    for (let frame = 0; frame < 60 && !height; frame++) {
      await new Promise(requestAnimationFrame)
      height = window.fixture.sheet.visibleHeight
    }
    dialog.close()
    return height
  })
  expect(interrupted).toBeGreaterThan(0)
  expect(interrupted).toBeLessThan(240)
  await mutate(page)
  expect(
    await page.evaluate(() => [
      window.fixture.sheet.disposed,
      window.fixture.sheet.snapPoint,
      Math.round(window.fixture.sheet.visibleHeight),
    ]),
  ).toEqual([false, 'content', 240])
  const samples = await paints(page, { host: 'dialog' })
  expect(
    samples.filter(([at, visible]) => !visible || Math.abs(at - 240) > 2),
    JSON.stringify(samples),
  ).toEqual([])
  expect(await changes(page)).toEqual([['change', 'content', 'program']])
  expect(errors).toEqual([])
})

for (const [change, title] of [
  ['panel', 'its panel leaves the document'],
  ['host', 'its host leaves the document'],
  ['parent', 'its panel moves to another parent'],
  ['own', 'its panel itself is hidden'],
  ['style', "another writer takes its panel's position"],
  ['runtime', 'its runtime is disposed'],
] as const)
  test(`a gesture sheet in a hidden host still ends when ${title}`, async ({ page }) => {
    const errors = reported(page)
    await boot(page, 'sheet', {
      hidden: true,
      fitted: true,
      sheet: { execution: 'gestures' },
    })
    expect(
      await page.evaluate(async (change) => {
        const fixture = window.fixture,
          panel = fixture.el('sheet'),
          handle = fixture.el('handle')
        if (change === 'panel') panel.remove()
        else if (change === 'host') fixture.el('stage').remove()
        else if (change === 'parent') {
          const other = document.createElement('div')
          other.hidden = true
          document.body.append(other)
          other.append(panel)
        } else if (change === 'own') panel.style.display = 'none'
        else if (change === 'style') panel.style.position = 'relative'
        else fixture.runtime.dispose()
        for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame)
        return [
          fixture.sheet.disposed,
          handle.getAttribute('role'),
          panel.style.visibility,
        ]
      }, change),
    ).toEqual([true, null, ''])
    expect(errors).toEqual([])
  })

for (const snap of ['content', '75%'] as const)
  for (const hidden of [false, true])
    test(`a ${snap} sheet bounds a scrolling body to its height${hidden ? ' after a hidden host appears' : ''}`, async ({
      page,
      browserName,
    }) => {
      test.skip(!scrollTimelines(browserName), 'Firefox keeps the gesture sheet')
      await boot(page, 'sheet', { bounded: true, hidden, sheet: { snap: [snap] } })
      expect(await page.evaluate(() => window.fixture.sheet.execution)).toBe('scroll')
      await page.evaluate(() => {
        document.getElementById('stage')!.style.display = ''
        window.fixture.sheet.open()
      })
      await expect.poll(() => height(page)).toBe(snap === 'content' ? 420 : 315)
      const body = await page.evaluate(() => {
        const entries = document.getElementById('entries')!
        entries.scrollTop = 50
        const scrolled = entries.scrollTop
        entries.scrollTop = entries.scrollHeight
        return {
          scrolled,
          end: entries.scrollTop,
          bottom: Math.round(entries.lastElementChild!.getBoundingClientRect().bottom),
          visible: Math.round(
            document.getElementById('stage')!.getBoundingClientRect().bottom,
          ),
        }
      })
      expect(body.scrolled, JSON.stringify(body)).toBe(50)
      expect(body.end, JSON.stringify(body)).toBeGreaterThan(50)
      expect(body.bottom, JSON.stringify(body)).toBeLessThanOrEqual(body.visible)
    })

for (const moment of [
  'during a mouse drag',
  'just before a mouse drag releases',
  'as a drag settles',
] as const)
  test(`a resize ${moment} keeps the sheet on its open stop`, async ({
    page,
    browserName,
  }) => {
    test.skip(!scrollTimelines(browserName), 'Firefox keeps the gesture sheet')
    await page.setViewportSize({ width: 920, height: 740 })
    await boot(page, 'sheet', {
      stageHeight: 'calc(100vh - 220px)',
      sheet: { snap: ['75%'] },
    })
    await page.evaluate(() => window.fixture.sheet.open())
    await expect.poll(() => height(page)).toBe(390)
    const handle = (await page.locator('#handle').boundingBox())!
    const x = handle.x + handle.width / 2,
      y = handle.y + 10
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let step = 1; step <= 10; step++) {
      await page.mouse.move(x, y + step * 10)
      await page.waitForTimeout(12)
    }
    const measured = () =>
      page.evaluate(() =>
        document.getElementById('handle')!.getAttribute('aria-valuemax'),
      )
    const before = await measured()
    if (moment === 'during a mouse drag') {
      await page.setViewportSize({ width: 920, height: 1400 })
      await expect.poll(measured).not.toBe(before)
      await page.mouse.move(x, y + 104)
      await page.waitForTimeout(150)
      await page.mouse.up()
    } else if (moment === 'just before a mouse drag releases') {
      await page.setViewportSize({ width: 920, height: 1400 })
      await page.mouse.up()
    } else {
      await page.waitForTimeout(150)
      await page.mouse.up()
      await page.setViewportSize({ width: 920, height: 1400 })
    }
    await expect.poll(() => height(page)).toBe(885)
    await frames(page, 30)
    expect(await height(page)).toBe(885)
    expect(await page.evaluate(() => window.fixture.sheet.snapPoint)).toBe('75%')
    expect((await changes(page)).filter(([kind]) => kind === 'dismiss')).toEqual([])
  })

const modalState = (page: Page) =>
  page.evaluate(() => {
    const content = document.getElementById('content')!.getBoundingClientRect()
    const row = document
      .getElementById('entries')!
      .lastElementChild!.getBoundingClientRect()
    return {
      height: Math.round(window.fixture.sheet.visibleHeight),
      content: Math.round(content.height),
      bottom: Math.round(content.bottom),
      lastRow: row.top >= 0 && row.bottom <= innerHeight,
      errors: window.fixture.errors,
    }
  })

test('a content sheet follows shrinking content without a resize observer loop', async ({
  page,
}) => {
  const errors = reported(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await boot(page, 'sheet', { modal: 'content' })
  await page.evaluate(() => window.fixture.sheet.open())
  await expect.poll(() => height(page)).toBe(820)
  for (const rows of [12, 5, 3]) {
    await page.evaluate((rows) => {
      const entries = document.getElementById('entries')!
      entries.replaceChildren(...[...entries.children].slice(0, rows))
    }, rows)
    await expect
      .poll(async () => {
        const state = await modalState(page)
        return state.height === state.content && state.bottom === 844
      })
      .toBe(true)
  }
  await frames(page, 10)
  expect((await modalState(page)).errors).toEqual([])
  expect(errors).toEqual([])
})

test('a quick mouse release right after a resize keeps a full-screen sheet open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 480 })
  await boot(page, 'sheet', { modal: 'full' })
  await page.evaluate(() => window.fixture.sheet.open())
  await expect.poll(() => height(page)).toBe(480)
  await page.locator('#entries').hover()
  await page.mouse.wheel(0, 800)
  await expect
    .poll(() => page.evaluate(() => document.getElementById('entries')!.scrollTop))
    .toBeGreaterThan(0)
  const handle = (await page.locator('#handle').boundingBox())!
  const x = handle.x + handle.width / 2,
    y = handle.y + handle.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 70, { steps: 6 })
  await page.setViewportSize({ width: 520, height: 680 })
  await page.mouse.up()
  await expect.poll(async () => (await modalState(page)).bottom).toBe(680)
  await frames(page, 30)
  expect(await modalState(page)).toMatchObject({ height: 680, bottom: 680 })
  expect(await page.evaluate(() => window.fixture.sheet.snapPoint)).toBe('100%')
  expect((await changes(page)).filter(([kind]) => kind === 'dismiss')).toEqual([])
})

test('a body revealed as its sheet opens keeps its scroll through a remeasure', async ({
  page,
}) => {
  const errors = reported(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await load(page)
  await page.evaluate(() => {
    window.fixture.boot('sheet', { modal: 'content' })
    window.fixture.sheet.open()
    queueMicrotask(() =>
      document
        .getElementById('entries')!
        .lastElementChild!.scrollIntoView({ block: 'nearest' }),
    )
  })
  await expect.poll(() => changes(page)).toEqual([['change', 'content', 'program']])
  await frames(page, 60)
  await expect.poll(() => modalState(page)).toMatchObject({ height: 820, lastRow: true })
  const scrolled = await page.evaluate(() => {
    const entries = document.getElementById('entries')!
    window.fixture.sheet.remeasure()
    return [entries.scrollTop, entries.scrollHeight - entries.clientHeight]
  })
  expect(scrolled[0]).toBeGreaterThan(0)
  expect(Math.abs(scrolled[0]! - scrolled[1]!)).toBeLessThanOrEqual(1)
  expect(await modalState(page)).toMatchObject({ height: 820, lastRow: true })
  expect(errors).toEqual([])
})

test('scroll sheet pauses in place and dispose restores the host', async ({
  page,
  browserName,
}) => {
  test.skip(!scrollTimelines(browserName), 'Firefox keeps the gesture sheet')
  await boot(page, 'sheet')
  await page.evaluate(() => window.fixture.sheet.open(160))
  await expect.poll(() => height(page)).toBe(160)
  await page.evaluate(() => {
    window.fixture.sheet.expand()
    window.fixture.sheet.pause()
  })
  const held = await height(page)
  await page.waitForTimeout(400)
  expect(await height(page)).toBe(held)
  await page.evaluate(() => window.fixture.sheet.play())
  await expect.poll(() => height(page)).toBe(315)
  await expect(
    page.evaluate(() =>
      window.fixture.gestureRelations([
        { gesture: window.fixture.sheet, other: {}, relation: 'block' },
      ]),
    ),
  ).rejects.toThrow(/execution: 'gestures'/)
  await page.evaluate(() => window.fixture.sheet.dispose())
  expect(
    await page.evaluate(() => [
      ...['stage', 'sheet', 'backdrop', 'list'].map(
        (id) => document.getElementById(id)!.getAttribute('style') ?? '',
      ),
      document.querySelectorAll('[data-jolt-snap]').length,
      document.getElementById('stage')!.scrollTop,
      document.getElementById('sheet')!.getAttribute('role'),
    ]),
  ).toEqual(['', '', '', '', 0, 0, null])
})

const slideState = (page: Page) =>
  page.evaluate(() => {
    const track = document.getElementById('track')!
    const slides = [...track.querySelectorAll<HTMLElement>('.slide')]
    const centre = (element: HTMLElement) => {
      const box = element.getBoundingClientRect()
      return box.left + box.width / 2
    }
    return {
      index: window.fixture.carousel.index,
      offset: Math.round(centre(slides[window.fixture.carousel.index]!) - centre(track)),
      transforms: slides.map((slide) => getComputedStyle(slide).transform),
      opacity: slides.map((slide) => Number(getComputedStyle(slide).opacity).toFixed(2)),
    }
  })

for (const mode of ['sheet', 'carousel'] as const)
  test(`the native ${mode} moves without a JavaScript frame loop`, async ({
    page,
    browserName,
  }) => {
    test.skip(!scrollTimelines(browserName), 'Needs scroll timelines')
    await boot(page, mode)
    await page.waitForTimeout(350)
    const before = await page.evaluate(() => window.fixture.requests)
    if (mode === 'sheet') {
      await page.evaluate(() => window.fixture.sheet.open(160))
      await expect.poll(() => height(page)).toBe(160)
      await page.evaluate(() => window.fixture.sheet.expand())
      await expect.poll(() => height(page)).toBeGreaterThan(200)
    } else {
      await page.evaluate(() => window.fixture.carousel.goTo(4))
      await expect.poll(async () => (await slideState(page)).index).toBe(4)
    }
    await page.waitForTimeout(400)
    const requests = await page.evaluate(() => window.fixture.requests)
    // A setup or settle frame is fine. A scheduler running throughout the
    // movement would request a frame on every refresh.
    expect(requests - before).toBeLessThanOrEqual(4)
  })

test('carousel snaps by keys and calls, in either direction', async ({ page }) => {
  for (const rtl of [false, true]) {
    await boot(page, 'carousel', { rtl })
    await page.locator('#track').focus()
    await page.keyboard.press(rtl ? 'ArrowLeft' : 'ArrowRight')
    await expect.poll(async () => (await slideState(page)).index).toBe(1)
    await expect
      .poll(async () => Math.abs((await slideState(page)).offset))
      .toBeLessThan(2)
    await page.keyboard.press('End')
    await expect.poll(async () => (await slideState(page)).index).toBe(6)
    await page.keyboard.press('Home')
    await page.evaluate(() => window.fixture.carousel.next())
    await expect.poll(async () => (await slideState(page)).index).toBe(1)
    await expect
      .poll(async () => Math.abs((await slideState(page)).offset))
      .toBeLessThan(2)
    expect(await changes(page)).toEqual([
      ['change', 1, 'accessibility'],
      ['change', 6, 'accessibility'],
      ['change', 0, 'accessibility'],
      ['change', 1, 'program'],
    ])
    expect(
      await page.evaluate(() => [
        document.getElementById('track')!.getAttribute('aria-roledescription'),
        document.getElementById('track')!.getAttribute('aria-label'),
      ]),
    ).toEqual(['carousel', 'Colors'])
  }
})

test('carousel effects follow the scroll position', async ({ page, browserName }) => {
  await boot(page, 'carousel')
  expect(await page.evaluate(() => window.fixture.carousel.execution)).toBe(
    scrollTimelines(browserName) ? 'scroll-timeline' : 'scheduler',
  )
  await expect
    .poll(async () => (await slideState(page)).opacity.slice(0, 3))
    .toEqual(['1.00', '0.55', '0.55'])
  const step = await page.evaluate(() => {
    const slides = document.querySelectorAll<HTMLElement>('.slide')
    return slides[1]!.offsetLeft - slides[0]!.offsetLeft
  })
  await page.evaluate((step) => {
    window.fixture.carousel.pause()
    document.getElementById('track')!.scrollLeft = step / 2
  }, step)
  await expect
    .poll(async () => (await slideState(page)).opacity.slice(0, 2))
    .toEqual(['0.78', '0.78'])
  expect((await slideState(page)).transforms[0]).toMatch(/^matrix\(0\.91/)
  await page.evaluate(() => window.fixture.carousel.play())
  await expect.poll(async () => (await slideState(page)).opacity[0]).toBe('1.00')
})

test('carousel settles mouse drags and wheels on a slide', async ({ page }) => {
  await boot(page, 'carousel')
  const box = (await page.locator('#track').boundingBox())!
  await page.mouse.move(box.x + 500, box.y + 200)
  await page.mouse.down()
  await page.mouse.move(box.x + 400, box.y + 200, { steps: 4 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect.poll(async () => (await slideState(page)).index).toBe(0)
  await page.mouse.move(box.x + 500, box.y + 200)
  await page.mouse.down()
  await page.mouse.move(box.x + 300, box.y + 200, { steps: 4 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect.poll(async () => (await slideState(page)).index).toBe(1)
  await expect.poll(async () => Math.abs((await slideState(page)).offset)).toBeLessThan(2)
  await expect
    .poll(() =>
      page.evaluate(() => document.getElementById('track')!.style.scrollSnapType),
    )
    .toBe('x mandatory')
  await page.mouse.wheel(260, 0)
  await expect.poll(async () => (await slideState(page)).index).toBeGreaterThan(1)
  await expect.poll(async () => Math.abs((await slideState(page)).offset)).toBeLessThan(2)
  expect((await changes(page)).every(([, , cause]) => cause === 'drag')).toBe(true)
})

test('a wheel right after a mouse release keeps its scroll', async ({ page }) => {
  await boot(page, 'carousel')
  await page.evaluate(() =>
    document.getElementById('track')!.addEventListener('wheel', () => {}),
  )
  const box = (await page.locator('#track').boundingBox())!
  await page.mouse.move(box.x + 500, box.y + 200)
  await page.mouse.down()
  await page.mouse.move(box.x + 300, box.y + 200, { steps: 4 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        const track = document.getElementById('track')!
        const slide = track.querySelectorAll<HTMLElement>('.slide')[1]!
        const centre = (box: DOMRect) => (box.left + box.right) / 2
        const check = () =>
          Math.abs(
            centre(slide.getBoundingClientRect()) - centre(track.getBoundingClientRect()),
          ) < 2
            ? done()
            : requestAnimationFrame(check)
        check()
      }),
  )
  await page.mouse.wheel(260, 0)
  await expect.poll(async () => (await slideState(page)).index).toBeGreaterThan(1)
  await expect.poll(async () => Math.abs((await slideState(page)).offset)).toBeLessThan(2)
})

test('carousel keeps opacity and jumps under reduced motion', async ({ page }) => {
  await boot(page, 'carousel', { reducedMotion: 'always' })
  const state = await page.evaluate(async () => {
    window.fixture.carousel.goTo(3)
    const offset = document.getElementById('track')!.scrollLeft
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return offset
  })
  expect(state).toBeGreaterThan(0)
  const slides = await slideState(page)
  expect(slides.index).toBe(3)
  expect(slides.transforms.every((transform) => transform === 'none')).toBe(true)
  expect(slides.opacity[3]).toBe('1.00')
  expect(slides.opacity[2]).toBe('0.55')
})

test('carousel dispose restores the scroller and slides', async ({ page }) => {
  await boot(page, 'carousel')
  await page.evaluate(() => window.fixture.carousel.goTo(2, { behavior: 'instant' }))
  await page.evaluate(() => window.fixture.carousel.dispose())
  expect(
    await page.evaluate(() => {
      const track = document.getElementById('track')!
      return [
        track.getAttribute('style') ?? '',
        track.getAttribute('tabindex'),
        track.getAttribute('aria-roledescription'),
        [...track.children].map((slide) => [
          (slide as HTMLElement).style.scrollSnapAlign,
          getComputedStyle(slide).transform,
          getComputedStyle(slide).opacity,
        ]),
      ]
    }),
  ).toEqual(['', null, null, Array.from({ length: 7 }, () => ['', 'none', '1'])])
})

const rowState = (page: Page, index = 0) =>
  page.evaluate((index) => {
    const row = document.getElementById(`row${index}`)!
    const cell = row.parentElement!.getBoundingClientRect()
    return {
      dismissed: window.fixture.rows[index]!.dismissed,
      left: Math.round(row.getBoundingClientRect().left - cell.left),
      opacity: Number(getComputedStyle(row).opacity).toFixed(2),
    }
  }, index)

test('swipe leaves by mouse, wheel and call, and resets', async ({ page }) => {
  await boot(page, 'swipe')
  expect(await rowState(page)).toEqual({ dismissed: null, left: 0, opacity: '1.00' })
  const row = (await page.locator('#row0').boundingBox())!
  await page.mouse.move(row.x + row.width - 20, row.y + 20)
  await page.mouse.down()
  await page.mouse.move(row.x + 20, row.y + 20, { steps: 10 })
  await page.mouse.up()
  await expect.poll(async () => (await rowState(page)).dismissed).toBe('left')
  await expect.poll(async () => (await rowState(page)).opacity).toBe('0.00')
  expect((await rowState(page)).left).toBe(-Math.round(row.width))
  await page.evaluate(() => window.fixture.rows[1]!.dismiss('right'))
  await expect.poll(async () => (await rowState(page, 1)).dismissed).toBe('right')
  const third = (await page.locator('#row2').boundingBox())!
  await page.mouse.move(third.x + 200, third.y + 20)
  await page.mouse.wheel(-third.width, 0)
  await expect.poll(async () => (await rowState(page, 2)).dismissed).toBe('right')
  await page.mouse.move(row.x + 200, row.y + 120)
  const fourth = (await page.locator('#row3').boundingBox())!
  await page.mouse.move(fourth.x + 200, fourth.y + 20)
  await page.mouse.down()
  await page.mouse.move(fourth.x + 160, fourth.y + 20, { steps: 4 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect.poll(async () => (await rowState(page, 3)).left).toBe(0)
  expect(await changes(page)).toEqual([
    ['dismiss', 0, 'left'],
    ['dismiss', 1, 'right'],
    ['dismiss', 2, 'right'],
  ])
  await page.evaluate(() => window.fixture.rows.forEach((row) => row.reset()))
  for (const index of [0, 1, 2])
    await expect
      .poll(() => rowState(page, index))
      .toEqual({
        dismissed: null,
        left: 0,
        opacity: '1.00',
      })
})

test('swipe direction limits where a row can leave', async ({ page }) => {
  await boot(page, 'swipe', { swipe: { direction: 'left', fade: false } })
  await expect(
    page.evaluate(() => window.fixture.rows[0]!.dismiss('right')),
  ).rejects.toThrow(/cannot leave/)
  const row = (await page.locator('#row0').boundingBox())!
  await page.mouse.move(row.x + 200, row.y + 20)
  await page.mouse.wheel(-row.width, 0)
  await page.waitForTimeout(600)
  expect(await rowState(page)).toEqual({ dismissed: null, left: 0, opacity: '1.00' })
  await page.evaluate(() => window.fixture.rows[0]!.dismiss())
  await expect.poll(async () => (await rowState(page)).dismissed).toBe('left')
  expect((await rowState(page)).opacity).toBe('1.00')
})

test('swipe dispose restores the row and its parent', async ({ page }) => {
  await boot(page, 'swipe')
  await page.evaluate(() => window.fixture.rows[0]!.dismiss('left'))
  await expect.poll(async () => (await rowState(page)).dismissed).toBe('left')
  await page.evaluate(() => window.fixture.rows[0]!.dispose())
  expect(
    await page.evaluate(() => [
      document.getElementById('row0')!.getAttribute('style') ?? '',
      document.getElementById('row0')!.parentElement!.getAttribute('style') ?? '',
      document.getElementById('row0')!.parentElement!.children.length,
      getComputedStyle(document.getElementById('row0')!).opacity,
    ]),
  ).toEqual(['', '', 1, '1'])
})

const headerState = (page: Page, host = '#one') =>
  page.evaluate((host) => {
    const root = document.querySelector(host)!
    const y = (name: string) =>
      new DOMMatrix(getComputedStyle(root.querySelector(name)!).transform).f
    const opacity = (name: string) =>
      Number(getComputedStyle(root.querySelector(name)!).opacity)
    return {
      offset: root.querySelector('.feed')!.scrollTop,
      cover: y('.cover'),
      tabs: y('.tabs'),
      art: y('.art'),
      big: opacity('.big'),
      small: opacity('.small'),
    }
  }, host)
const expectedHeader = (offset: number, reduced = false) => {
  const range = 136,
    progress = Math.min(1, Math.max(0, offset / range)),
    fade = (p: number, [a, b]: [number, number]) =>
      Math.min(1, Math.max(0, (p - a) / (b - a)))
  return {
    cover: -Math.min(range, offset),
    art: reduced ? 0 : progress * range * 0.3,
    big: 1 - fade(progress, [0, 0.7]),
    small: fade(progress, [0.55, 0.95]),
  }
}
const scrollFeed = async (page: Page, top: number, host = '#one') => {
  await page.evaluate(
    ([top, host]) => {
      document.querySelector<HTMLElement>(`${host} .feed`)!.scrollTop = top as number
    },
    [top, host] as const,
  )
  await frames(page, 3)
}

test('a header plays on a scroll timeline where the browser has one', async ({
  page,
  browserName,
}) => {
  await boot(page, 'header')
  expect(await page.evaluate(() => window.fixture.header.execution)).toBe(
    scrollTimelines(browserName) ? 'scroll-timeline' : 'scheduler',
  )
  expect(
    await page.evaluate(() => document.querySelector('.cover')!.getAnimations().length),
  ).toBe(scrollTimelines(browserName) ? 1 : 0)
  await boot(page, 'header', { header: { execution: 'scheduler' } })
  expect(await page.evaluate(() => window.fixture.header.execution)).toBe('scheduler')
  await expect(
    page.evaluate(() =>
      window.fixture.boot('header', { header: { execution: 'compositor' as never } }),
    ),
  ).rejects.toThrow(/execution/)
})

for (const execution of ['auto', 'scheduler'] as const)
  test(`a ${execution} header places every surface by its offset`, async ({ page }) => {
    await boot(page, 'header', { header: { execution } })
    for (const offset of [0, 30, 68, 100, 136, 400, 12, 0]) {
      await scrollFeed(page, offset)
      const state = await headerState(page)
      const expected = expectedHeader(state.offset)
      expect(state.cover).toBeCloseTo(expected.cover, 0)
      expect(state.tabs).toBeCloseTo(expected.cover, 0)
      expect(state.art).toBeCloseTo(expected.art, 0)
      expect(state.big).toBeCloseTo(expected.big, 2)
      expect(state.small).toBeCloseTo(expected.small, 2)
    }
  })

test('a timeline header runs no script per frame while it scrolls', async ({
  page,
  browserName,
}) => {
  test.skip(!scrollTimelines(browserName), 'Firefox has no scroll timelines')
  for (const execution of ['auto', 'scheduler'] as const) {
    await boot(page, 'header', { header: { execution } })
    await page.waitForTimeout(300)
    const frameCount = () => page.evaluate(() => window.fixture.requests)
    const before = await frameCount()
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          const feed = document.querySelector<HTMLElement>('.feed')!
          let step = 0
          const next = () => {
            feed.scrollTop = (++step * 7) % 300
            if (step < 40) setTimeout(next, 16)
            else done()
          }
          setTimeout(next, 16)
        }),
    )
    await page.waitForTimeout(100)
    const ran = (await frameCount()) - before
    if (execution === 'auto') expect(ran).toBe(0)
    else expect(ran).toBeGreaterThan(20)
  }
})

for (const execution of ['auto', 'scheduler'] as const)
  test(`a ${execution} header follows keyboard scrolling and hands focus to the visible title`, async ({
    page,
  }) => {
    await boot(page, 'header', { header: { execution } })
    await page.locator('.entry >> nth=2').click()
    await page.keyboard.press('End')
    const end = await page.evaluate(() => {
      const feed = document.querySelector('.feed')!
      return feed.scrollHeight - feed.clientHeight
    })
    await expect
      .poll(async () => (await headerState(page)).offset)
      .toBeGreaterThan(end - 1)
    expect((await headerState(page)).cover).toBeCloseTo(-136, 0)
    await expect(page.locator('.small')).toHaveAttribute('aria-hidden', 'false')
    await expect(page.locator('.big')).toHaveAttribute('inert', '')
    await page.keyboard.press('Home')
    await expect.poll(async () => (await headerState(page)).offset).toBe(0)
    await expect.poll(async () => (await headerState(page)).cover).toBeCloseTo(0, 0)
    await expect(page.locator('.big')).toHaveAttribute('aria-hidden', 'false')
    await expect(page.locator('.small')).toHaveAttribute('inert', '')
    await page.locator('.big').focus()
    await page.evaluate(() => window.fixture.header.scrollToItem('12'))
    await expect(page.locator('.small')).toBeFocused()
    await expect(page.locator('.big')).toHaveAttribute('aria-hidden', 'true')
    await page.evaluate(() => window.fixture.header.scrollToTop())
    await expect(page.locator('.big')).toBeFocused()
    await page.evaluate(() => window.fixture.header.dispose())
    await expect(page.locator('.big')).not.toHaveAttribute('aria-hidden')
    await expect(page.locator('.small')).not.toHaveAttribute('inert')
  })

for (const execution of ['auto', 'scheduler'] as const)
  test(`a ${execution} header holds its artwork under reduced motion and keeps the collapse`, async ({
    page,
  }) => {
    await boot(page, 'header', { header: { execution }, reducedMotion: 'always' })
    await scrollFeed(page, 136)
    let state = await headerState(page)
    expect(state.cover).toBeCloseTo(-136, 0)
    expect(state.art).toBeCloseTo(0, 0)
    expect(state.small).toBeCloseTo(1, 2)
    await page.evaluate(() =>
      window.fixture.runtime.configure({ reducedMotion: 'never' }),
    )
    await expect.poll(async () => (await headerState(page)).art).toBeCloseTo(40.8, 0)
    await page.evaluate(() =>
      window.fixture.runtime.configure({ reducedMotion: 'always' }),
    )
    await expect.poll(async () => (await headerState(page)).art).toBeCloseTo(0, 0)
    await page.evaluate(() => window.fixture.header.scrollToTop({ behavior: 'smooth' }))
    state = await headerState(page)
    expect(state.offset).toBe(0)
  })

for (const execution of ['auto', 'scheduler'] as const)
  test(`a ${execution} header leaves wheel chaining to the page unless it refreshes`, async ({
    page,
  }) => {
    await boot(page, 'header', { header: { execution }, page: true })
    const feed = (await page.locator('.feed').boundingBox())!
    await page.mouse.move(feed.x + 100, feed.y + 200)
    await scrollFeed(page, 10_000)
    await page.mouse.wheel(0, 400)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
    await page.evaluate(() => scrollTo(0, 0))
    await boot(page, 'header', { header: { execution }, page: true, refresh: true })
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector('.feed')!).overscrollBehaviorY,
      ),
    ).toBe(execution === 'auto' ? 'none' : 'auto')
    await page.evaluate(() => window.fixture.header.dispose())
    expect(
      await page.evaluate(
        () => document.querySelector('.feed')!.getAttribute('style') ?? '',
      ),
    ).toBe('')
  })

for (const execution of ['auto', 'scheduler'] as const)
  test(`a ${execution} header pulls to refresh by mouse and settles after the refresh`, async ({
    page,
    browserName,
  }) => {
    await boot(page, 'header', { header: { execution }, refresh: true })
    const feed = (await page.locator('.feed').boundingBox())!
    const x = feed.x + 120,
      y = feed.y + 300
    await page.mouse.move(x, y)
    await page.mouse.down()
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(x, y + i * 8)
      await page.waitForTimeout(16)
    }
    await expect.poll(async () => (await headerState(page)).cover).toBeGreaterThan(30)
    for (let i = 1; i <= 8; i++) {
      await page.mouse.move(x, y + 64 + i * 8)
      await page.waitForTimeout(16)
    }
    await page.mouse.up()
    await expect.poll(() => changes(page)).toEqual([['refresh']])
    await expect.poll(async () => (await headerState(page)).cover).toBeCloseTo(80, 0)
    expect(await page.evaluate(() => window.fixture.header.state.refreshing)).toBe(true)
    await page.evaluate(() => window.fixture.refreshed())
    await expect
      .poll(() => page.evaluate(() => Math.abs(window.fixture.header.state.pull)))
      .toBeLessThan(0.05)
    await expect.poll(async () => (await headerState(page)).cover).toBeCloseTo(0, 0)
    await expect
      .poll(() => page.evaluate(() => window.fixture.header.execution))
      .toBe(
        execution === 'auto' && scrollTimelines(browserName)
          ? 'scroll-timeline'
          : 'scheduler',
      )
    await scrollFeed(page, 100)
    expect((await headerState(page)).cover).toBeCloseTo(-100, 0)
  })

test('touch scrolls a refreshing header natively and pulls at the top', async ({
  page,
  browserName,
  context,
}) => {
  test.skip(browserName !== 'chromium', 'Touch is driven through the DevTools protocol')
  test.skip(
    process.platform === 'linux',
    'Headless Chromium on Linux ignores synthesized touch scroll gestures, even on a plain scroller',
  )
  await boot(page, 'header', { refresh: true })
  expect(
    await page.evaluate(
      () => getComputedStyle(document.querySelector('.feed')!).touchAction,
    ),
  ).toBe('auto')
  const cdp = await context.newCDPSession(page)
  const feed = (await page.locator('.feed').boundingBox())!
  const swipe = (yDistance: number, speed = 800) =>
    cdp.send('Input.synthesizeScrollGesture', {
      x: feed.x + 120,
      y: feed.y + (yDistance < 0 ? 330 : 260),
      yDistance,
      speed,
      gestureSourceType: 'touch',
      preventFling: true,
    })
  await swipe(-200)
  await expect.poll(async () => (await headerState(page)).offset).toBeGreaterThan(150)
  const state = await headerState(page)
  expect(state.cover).toBeCloseTo(-136, 0)
  expect(await changes(page)).toEqual([])
  await swipe(400)
  await expect.poll(async () => (await headerState(page)).offset).toBe(0)
  await expect.poll(() => changes(page)).toEqual([['refresh']])
  await page.evaluate(() => window.fixture.refreshed())
  await expect.poll(async () => (await headerState(page)).cover).toBeCloseTo(0, 0)
  await swipe(40)
  await page.waitForTimeout(500)
  expect(await changes(page)).toEqual([['refresh']])
  expect((await headerState(page)).cover).toBeCloseTo(0, 0)
})

test('a paused header holds its surfaces and dispose restores them', async ({ page }) => {
  await boot(page, 'header', { refresh: true })
  await scrollFeed(page, 60)
  const held = await headerState(page)
  await page.evaluate(() => window.fixture.header.pause())
  await scrollFeed(page, 130)
  const paused = await headerState(page)
  expect(paused.cover).toBeCloseTo(held.cover, 0)
  expect(paused.big).toBeCloseTo(held.big, 2)
  await page.evaluate(() => window.fixture.header.play())
  await expect.poll(async () => (await headerState(page)).cover).toBeCloseTo(-130, 0)
  await page.evaluate(() => window.fixture.header.dispose())
  await scrollFeed(page, 100)
  expect(
    await page.evaluate(() => [
      document.querySelector('.feed')!.getAttribute('style') ?? '',
      ...['.cover', '.tabs', '.art', '.big', '.small'].flatMap((name) => {
        const element = document.querySelector(name)!
        return [
          new DOMMatrix(getComputedStyle(element).transform).isIdentity,
          getComputedStyle(element).opacity,
          element.getAnimations().length,
        ]
      }),
      document.querySelectorAll('[data-jolt-header-spacer]').length,
    ]),
  ).toEqual(['', ...Array.from({ length: 5 }, () => [true, '1', 0]).flat(), 0])
})

test('a hidden header keeps its titles and follows its list again when shown', async ({
  page,
}) => {
  await boot(page, 'header')
  const titles = () =>
    page.evaluate(() => [
      document.querySelector('.big')!.getAttribute('aria-hidden'),
      document.querySelector('.small')!.getAttribute('aria-hidden'),
    ])
  const expanded = await titles()
  const host = page.locator('#one')
  await host.evaluate((node) => ((node as HTMLElement).style.display = 'none'))
  await frames(page, 6)
  expect(await titles()).toEqual(expanded)
  await host.evaluate((node) => ((node as HTMLElement).style.display = ''))
  await frames(page, 3)
  expect(await titles()).toEqual(expanded)
  await scrollFeed(page, 300)
  await expect
    .poll(async () => (await headerState(page)).cover)
    .toBeCloseTo(expectedHeader(300).cover, 0)
  const compact = await titles()
  expect(compact).not.toEqual(expanded)
  await host.evaluate((node) => ((node as HTMLElement).style.display = 'none'))
  await frames(page, 6)
  await host.evaluate((node) => ((node as HTMLElement).style.display = ''))
  await frames(page, 3)
  expect(await titles()).toEqual(compact)
  expect((await headerState(page)).offset).toBe(300)
  await scrollFeed(page, 40)
  await expect
    .poll(async () => (await headerState(page)).cover)
    .toBeCloseTo(expectedHeader(40).cover, 0)
  expect(await titles()).toEqual(expanded)
})
const pullDown = async (page: Page, distance: number) => {
  // A reduced-motion call updates the value synchronously. Its transform
  // reaches the bound element in the next write phase.
  await frames(page, 2)
  const box = (await page.locator('#handle').boundingBox())!
  const x = box.x + 72,
    y = box.y + 15
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + distance, { steps: 5 })
  await page.mouse.up()
}

for (const execution of ['gestures', 'scroll'] as const) {
  test(`${execution}: lowest drag dismissal needs a second contact after a fast pull`, async ({
    page,
  }) => {
    await boot(page, 'sheet', {
      sheet: { execution, snap: ['75%', 160], dragDismiss: 'lowest' },
    })
    await page.evaluate(() => window.fixture.sheet.open('75%'))
    await expect.poll(() => height(page)).toBe(315)
    await pullDown(page, 300)
    await expect.poll(() => height(page)).toBe(160)
    await expect
      .poll(() => changes(page))
      .toEqual([
        ['change', '75%', 'program'],
        ['change', 160, 'drag'],
      ])
    await pullDown(page, 154)
    await expect
      .poll(() => changes(page))
      .toEqual([
        ['change', '75%', 'program'],
        ['change', 160, 'drag'],
        ['change', null, 'drag'],
        ['dismiss', 'drag'],
      ])
    await expect.poll(() => height(page)).toBe(0)
  })

  test(`${execution}: lowest drag dismissal follows content order and ties under reduced motion`, async ({
    page,
  }) => {
    await boot(page, 'sheet', {
      fitted: true,
      reducedMotion: 'always',
      sheet: { execution, snap: [200, 'content'], dragDismiss: 'lowest' },
    })
    const resize = async (h: number) =>
      page.evaluate((h) => {
        document.getElementById('body')!.style.height = h + 'px'
        window.fixture.sheet.remeasure()
        window.fixture.sheet.open(200)
      }, h)
    await resize(140)
    await expect.poll(() => height(page)).toBe(200)
    await pullDown(page, 198)
    await expect.poll(() => height(page)).toBe(140)
    for (const next of [250, 200]) {
      await resize(next)
      await expect.poll(() => height(page)).toBe(200)
      await pullDown(page, 198)
      await expect.poll(() => height(page)).toBe(0)
    }
  })

  test(`${execution}: lowest drag dismissal leaves Escape, backdrop and explicit close independent`, async ({
    page,
  }) => {
    await boot(page, 'sheet', {
      reducedMotion: 'always',
      sheet: { execution, dragDismiss: 'lowest' },
    })
    for (const cause of ['back', 'backdrop', 'program']) {
      await page.evaluate(() => window.fixture.sheet.open('75%'))
      await expect.poll(() => height(page)).toBe(315)
      if (cause === 'back') await page.locator('#handle').press('Escape')
      else if (cause === 'backdrop')
        await page.locator('#backdrop').click({ position: { x: 40, y: 32 } })
      else await page.evaluate(() => window.fixture.sheet.dismiss())
      await expect.poll(() => height(page)).toBe(0)
      await expect
        .poll(async () =>
          (await changes(page)).filter(
            ([name, reason]) => name === 'dismiss' && reason === cause,
          ),
        )
        .toEqual([['dismiss', cause]])
    }
  })

  test(`${execution}: lowest drag dismissal respects dismissible false and preserves default flings`, async ({
    page,
  }) => {
    await boot(page, 'sheet', {
      reducedMotion: 'always',
      sheet: { execution, dragDismiss: 'lowest', dismissible: false },
    })
    await page.evaluate(() => window.fixture.sheet.open('75%'))
    await expect.poll(() => height(page)).toBe(315)
    for (const distance of [304, 155]) {
      await pullDown(page, distance)
      await expect.poll(() => height(page)).toBe(160)
    }
    expect(await changes(page)).toEqual([
      ['change', '75%', 'program'],
      ['change', 160, 'drag'],
    ])
    await boot(page, 'sheet', { reducedMotion: 'always', sheet: { execution } })
    await page.evaluate(() => window.fixture.sheet.open('75%'))
    await expect.poll(() => height(page)).toBe(315)
    await pullDown(page, 304)
    await expect.poll(() => height(page)).toBe(0)
    await expect(
      page.evaluate(
        (execution) =>
          window.fixture.boot('sheet', {
            sheet: { execution, dragDismiss: 'first' as never },
          }),
        execution,
      ),
    ).rejects.toThrow(/dragDismiss/)
  })
}

test('lowest drag dismissal protects a wheel fling after nested scrolling', async ({
  page,
}) => {
  await boot(page, 'sheet', { sheet: { execution: 'scroll', dragDismiss: 'lowest' } })
  await page.evaluate(() => window.fixture.sheet.open('75%'))
  await expect.poll(() => height(page)).toBe(315)
  const list = page.locator('#list')
  await list.hover({ position: { x: 30, y: 32 } })
  await page.mouse.wheel(0, 140)
  await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeGreaterThan(70)
  await page.mouse.wheel(0, -80)
  await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeLessThan(90)
  expect(await height(page)).toBe(315)
  await page.locator('#handle').hover()
  await page.mouse.wheel(0, -630)
  await expect
    .poll(async () => (await changes(page)).at(-1))
    .toEqual(['change', 160, 'drag'])
  await expect.poll(() => height(page)).toBe(160)
  await page.locator('#handle').hover()
  await page.mouse.wheel(0, -470)
  await expect.poll(async () => (await changes(page)).at(-1)).toEqual(['dismiss', 'drag'])
})

for (const execution of ['scroll', 'gestures'] as const)
  test(`${execution}: lowest drag dismissal keeps the first nested touch fling open`, async ({
    page,
    browserName,
    context,
  }) => {
    test.skip(browserName !== 'chromium', 'Uses trusted CDP touch input')
    await boot(page, 'sheet', { sheet: { execution, dragDismiss: 'lowest' } })
    await page.evaluate(() => window.fixture.sheet.open('75%'))
    await expect.poll(() => height(page)).toBe(315)
    await frames(page, 4)
    const cdp = await context.newCDPSession(page)
    const swipe = async (selector: string, distance: number) => {
      const b = (await page.locator(selector).boundingBox())!
      const touch = (step: number) => [
        { x: b.x + 80, y: b.y + 14 + (distance * step) / 6, id: 0 },
      ]
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: touch(0),
      })
      for (let step = 1; step <= 6; step++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: touch(step),
        })
        await frames(page, 1)
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await swipe('#list', 240)
    await expect
      .poll(async () => (await changes(page)).at(-1))
      .toEqual(['change', 160, 'drag'])
    await expect.poll(() => height(page)).toBe(160)
    await frames(page, 4)
    await swipe('#handle', 155)
    await expect
      .poll(async () => (await changes(page)).at(-1))
      .toEqual(['dismiss', 'drag'])
    const touchAction = await page.evaluate(() => {
      window.fixture.sheet.dispose()
      return document.getElementById('list')!.style.touchAction
    })
    expect(touchAction).toBe('')
  })
