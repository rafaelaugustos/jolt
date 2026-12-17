import { expect, test } from '@playwright/test'

for (const engine of ['none', 'before', 'during'] as const)
  test(
    'a graph releases its nodes and styles with the engine loaded ' + engine,
    async ({ page }) => {
      await page.goto('/')
      await page.waitForFunction(() => !!window.core)
      const state = await page.evaluate(async (engine) => {
        const { createWebRuntime, interaction, fullEngine, targets, read, frame } =
          window.core
        const motion = createWebRuntime(document, { reducedMotion: 'never' })
        if (engine === 'before') fullEngine(motion)
        const [target] = targets()
        const spec = {
          version: 1,
          interactions: {
            slide: {
              inputs: { pan: { kind: 'pan', axis: 'x', target: 'card' } },
              values: {
                x: {
                  kind: 'drag',
                  axis: 'x',
                  input: 'pan',
                  bounds: [0, 180],
                  release: { snap: [0, 180] },
                },
              },
              bindings: [{ target: 'card', property: 'x', value: 'x' }],
              events: { done: { value: 'x', on: 'settle' } },
            },
          },
        } as const
        const events: number[] = []
        const scope = motion.scope()
        const graph = interaction(
          scope,
          spec,
          'slide',
          { card: target! },
          { on: { done: (n) => events.push(n) } },
        )
        graph.to('x', 180)
        await frame()
        await frame()
        if (engine === 'during') fullEngine(motion)
        for (let count = 0; !events.length && count < 200; count++) await frame()
        await frame()
        const end = read(target!).x
        scope.dispose()
        const again = () => interaction(motion, spec, 'slide', { card: target! })
        const second = again()
        target!.remove()
        await frame()
        document.body.append(target!)
        const third = again()
        motion.release(target!)
        const last = again()
        motion.dispose()
        return {
          end,
          events,
          disposed: [graph, second, third, last].map((g) => g.disposed),
          style: target!.style.touchAction,
        }
      }, engine)
      expect(state).toEqual({
        end: 180,
        events: [180],
        disposed: [true, true, true, true],
        style: '',
      })
    },
  )
