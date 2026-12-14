import { test, expect, type Page } from '@playwright/test'
import type {} from './fixture.js'
import type {} from '../web-shared/features.js'

const errors = new WeakMap<object, string[]>()
test.beforeEach(async ({ page }) => {
  const list: string[] = []
  errors.set(page, list)
  page.on('pageerror', (e) => list.push(String(e)))
  await page.addInitScript(() => {
    const keyboard = new EventTarget() as EventTarget & { boundingRect: DOMRect }
    keyboard.boundingRect = new DOMRect(0, innerHeight, innerWidth, 0)
    Object.defineProperty(navigator, 'virtualKeyboard', {
      configurable: true,
      value: keyboard,
    })
  })
  await page.goto('/')
  await page.evaluate(() => window.ready)
})
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.fixture.runtime.dispose())
  expect(errors.get(page)).toEqual([])
})

type Host = 'dialog' | 'tab'
type Controller = 'keyboard' | 'navigation' | 'physics' | 'zoom' | 'header'

/**
 * Builds the controller inside a full-viewport host, a `<dialog>` opened with
 * `showModal()` or a tab hidden with `display: none`, and keeps it on `window.probe`.
 */
const mount = (page: Page, controller: Controller, host: Host, shown = true) =>
  page.evaluate(
    async ({ controller, host, shown }) => {
      const runtime = window.fixture.runtime
      const frame = () => new Promise(requestAnimationFrame)
      const root = document.createElement(host === 'dialog' ? 'dialog' : 'div')
      root.id = 'host'
      root.style.cssText =
        'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:#123'
      document.body.append(root)
      const show = () => {
        if (root instanceof HTMLDialogElement) root.showModal()
        else root.style.display = 'block'
      }
      const hide = () => {
        if (root instanceof HTMLDialogElement) root.close()
        else root.style.display = 'none'
      }
      const keyboard = (
        navigator as Navigator & {
          virtualKeyboard: EventTarget & { boundingRect: DOMRect }
        }
      ).virtualKeyboard
      if (controller === 'keyboard')
        root.innerHTML =
          '<div id="bar" style="position:absolute;left:0;right:0;bottom:0;height:40px;background:#8de2ce"></div>'
      else if (controller === 'navigation')
        root.innerHTML =
          '<div id="page" style="position:absolute;inset:0;background:#38556a"></div>'
      else if (controller === 'physics')
        root.innerHTML =
          '<div id="world" style="position:relative;width:600px;height:400px"><div id="a" style="width:56px;height:56px;border-radius:50%;background:#8de2ce"></div><div id="b" style="width:56px;height:56px;border-radius:50%;background:#a8a5f8"></div></div>'
      else if (controller === 'zoom') {
        root.innerHTML =
          '<div id="viewport" style="position:absolute;inset:0"><img id="photo" alt="" style="display:block;width:100%;height:100%;object-fit:contain"></div><div id="shade" style="position:absolute;inset:0;pointer-events:none"></div>'
        const canvas = document.createElement('canvas')
        canvas.width = 400
        canvas.height = 300
        canvas.getContext('2d')!.fillRect(0, 0, 200, 150)
        const image = root.querySelector('img')!
        image.src = canvas.toDataURL()
        await image.decode()
      } else
        root.innerHTML =
          '<div id="scroll" style="position:absolute;inset:0;overflow:auto"><div style="height:3000px"></div></div><header id="header" style="position:absolute;top:0;left:0;right:0;height:200px;background:#6050ae"><h2 id="title">Title</h2></header><div id="compact" style="position:absolute;top:16px;left:24px">Title</div>'
      if (shown) show()
      else hide()
      const el = (id: string) => root.querySelector<HTMLElement>(`#${id}`)!
      const made =
        controller === 'keyboard'
          ? jolt.followKeyboard(runtime, el('bar'))
          : controller === 'navigation'
            ? jolt.interactiveNavigation(runtime, el('page'), {
                distance: 300,
                commit: () => {
                  window.probe.commits++
                },
              })
            : controller === 'physics'
              ? jolt.physicsWorld(runtime, el('world'), [
                  { id: 'a', view: el('a'), radius: 28, x: 150, y: 150 },
                  { id: 'b', view: el('b'), radius: 28, x: 400, y: 200 },
                ])
              : controller === 'zoom'
                ? jolt.zoomable(runtime, el('photo') as HTMLImageElement, {
                    backdrop: el('shade'),
                    onDismiss: () => {},
                  })
                : jolt.scrollHeader(runtime, el('scroll'), {
                    header: el('header'),
                    title: el('title'),
                    toolbarTitle: el('compact'),
                    expanded: 200,
                    minimum: 60,
                  })
      window.probe = {
        controller: made,
        root,
        show,
        hide,
        keyboard,
        commits: 0,
        async mutate() {
          const note = document.createElement('p')
          document.body.append(note)
          await frame()
          note.hidden = true
          note.setAttribute('aria-busy', 'true')
          await frame()
          note.remove()
          await frame()
          await frame()
        },
      }
    },
    { controller, host, shown },
  )

declare global {
  interface Window {
    probe: {
      controller: { disposed: boolean }
      root: HTMLElement
      show(): void
      hide(): void
      mutate(): Promise<void>
      keyboard: EventTarget & { boundingRect: DOMRect }
      commits: number
    }
  }
}

/** What the controller still does once its host appears again. */
const works = async (page: Page, controller: Controller) => {
  if (controller === 'keyboard') {
    await page.evaluate(() => {
      const keyboard = window.probe.keyboard
      keyboard.boundingRect = new DOMRect(0, 400, innerWidth, innerHeight - 400)
      keyboard.dispatchEvent(new Event('geometrychange'))
    })
    await expect
      .poll(() =>
        page.evaluate(() =>
          Math.round(document.getElementById('bar')!.getBoundingClientRect().bottom),
        ),
      )
      .toBe(400)
  } else if (controller === 'navigation') {
    await page.evaluate(() =>
      (window.probe.controller as never as { back(): void }).back(),
    )
    await expect
      .poll(() =>
        page.evaluate(() => [
          (window.probe.controller as never as { state: string }).state,
          window.probe.commits,
          Math.round(document.getElementById('page')!.getBoundingClientRect().left),
        ]),
      )
      .toEqual(['completed', 1, 300])
  } else if (controller === 'physics') {
    const before = await page.evaluate(() => {
      const world = window.probe
        .controller as never as import('../../src/web/public.js').WebPhysicsWorld
      world.impulse('a', { x: 600, y: 0 })
      return Math.round(document.getElementById('a')!.getBoundingClientRect().left)
    })
    await expect
      .poll(() =>
        page.evaluate(() =>
          Math.round(document.getElementById('a')!.getBoundingClientRect().left),
        ),
      )
      .toBeGreaterThan(before + 20)
  } else if (controller === 'zoom') {
    await expect
      .poll(() =>
        page.evaluate(
          () => (window.probe.controller as never as { ready: boolean }).ready,
        ),
      )
      .toBe(true)
    await page.evaluate(() =>
      (
        window.probe.controller as never as {
          zoomTo(s: number, f?: unknown, a?: boolean): void
        }
      ).zoomTo(2, undefined, false),
    )
    await expect
      .poll(() =>
        page.evaluate(() => {
          const box = document.getElementById('photo')!.getBoundingClientRect()
          return Math.round(box.width / innerWidth)
        }),
      )
      .toBe(2)
    await page.evaluate(() => {
      const zoom = window.probe.controller as never as {
        reset(animated: boolean): void
        requestDismiss(): void
      }
      zoom.reset(false)
      zoom.requestDismiss()
    })
    await expect
      .poll(() =>
        page.evaluate(() => getComputedStyle(document.getElementById('shade')!).opacity),
      )
      .toBe('0')
  } else {
    await page.evaluate(() => {
      document.getElementById('scroll')!.scrollTop = 50
    })
    await expect
      .poll(() =>
        page.evaluate(() =>
          Math.round(document.getElementById('header')!.getBoundingClientRect().top),
        ),
      )
      .toBe(-50)
  }
}

const controllers: Controller[] = ['keyboard', 'navigation', 'physics', 'zoom', 'header']

for (const controller of controllers)
  for (const host of ['dialog', 'tab'] as const)
    test(`${controller} stays through document changes while its ${host} is hidden`, async ({
      page,
    }) => {
      await mount(page, controller, host)
      await page.evaluate(async () => {
        window.probe.hide()
        await window.probe.mutate()
      })
      expect(await page.evaluate(() => window.probe.controller.disposed)).toBe(false)
      await page.evaluate(async () => {
        window.probe.show()
        await window.probe.mutate()
      })
      await works(page, controller)
      await page.evaluate(async () => {
        window.probe.root.remove()
        await window.probe.mutate()
      })
      expect(await page.evaluate(() => window.probe.controller.disposed)).toBe(true)
    })

for (const controller of ['keyboard', 'navigation', 'zoom', 'header'] as const)
  test(`${controller} made in a closed dialog works once the dialog opens`, async ({
    page,
  }) => {
    await mount(page, controller, 'dialog', false)
    await page.evaluate(() => window.probe.mutate())
    expect(await page.evaluate(() => window.probe.controller.disposed)).toBe(false)
    await page.evaluate(async () => {
      window.probe.show()
      await window.probe.mutate()
    })
    await works(page, controller)
  })

test('physics still needs a host with a size when it is made', async ({ page }) => {
  await expect(mount(page, 'physics', 'dialog', false)).rejects.toThrow(/host width/)
})

test('navigation hidden as it finishes still commits and keeps its exit', async ({
  page,
}) => {
  await mount(page, 'navigation', 'dialog')
  const during = await page.evaluate(async () => {
    const navigation = window.probe.controller as never as { back(): void; state: string }
    navigation.back()
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    const state = navigation.state
    window.probe.hide()
    await window.probe.mutate()
    return [state, navigation.state, window.probe.commits]
  })
  expect(during).toEqual(['finishing', 'completed', 1])
  await page.evaluate(async () => {
    window.probe.show()
    await window.probe.mutate()
  })
  expect(
    await page.evaluate(() =>
      Math.round(document.getElementById('page')!.getBoundingClientRect().left),
    ),
  ).toBe(300)
})
