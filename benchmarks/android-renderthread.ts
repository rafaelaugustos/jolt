import {
  Application,
  Color,
  GridLayout,
  Label,
  Page,
  Placeholder,
  StackLayout,
  isAndroid,
  type View,
} from '@nativescript/core'
import { animate, type Animation } from '../dist/index.js'
import { busyWork, WORK_MS } from '../demo/src/busy-work'

declare const __BENCHMARK_BUILD__: Record<string, unknown>
declare global {
  namespace org.rafaelaugusto.jolt.fixture {
    interface RenderThreadRunner {
      start(): void
      stop(): void
      frames(): number
      thread(): number
    }
    class RenderThreadLab {
      static hiddenApi(context: android.content.Context): string
      static renderNodeRotation(
        target: android.view.View,
        duration: number,
      ): android.animation.Animator
      static vector(context: android.content.Context): android.view.View
      static animatedImage(context: android.content.Context): android.view.View
      static shaderView(context: android.content.Context): android.view.View
      static startDrawable(view: android.view.View): string
      static stopDrawable(view: android.view.View): void
    }
    namespace RenderThreadLab {
      class Producer implements RenderThreadRunner {
        constructor(context: android.content.Context, texture: boolean, shaded: boolean)
        view(): android.view.View
        start(): void
        stop(): void
        frames(): number
        thread(): number
        dispose(): void
      }
    }
  }
}

const ACTION = 'org.nativescript.jolt.RENDER_THREAD_BENCHMARK'
const TRIAL_MS = 1800
const WORK_DELAY = 400
const Lab = () => org.rafaelaugusto.jolt.fixture.RenderThreadLab
const now = () => android.os.SystemClock.uptimeMillis()
const sdk = () => android.os.Build.VERSION.SDK_INT
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const report: Record<string, unknown> = { build: __BENCHMARK_BUILD__, phase: 'loading' }
const session = Date.now()
let saves = 0
/** Logcat carries the report: shell cannot read app storage on every API level. */
function save(phase: string, details: Record<string, unknown> = {}) {
  Object.assign(report, { phase, ...details })
  const text = JSON.stringify(report)
  const id = ++saves
  const parts = Math.ceil(text.length / 3000)
  for (let index = 0; index < parts; index++)
    android.util.Log.i(
      'JoltRenderThread',
      `${session}:${id} ${index + 1}/${parts} ${text.slice(index * 3000, (index + 1) * 3000)}`,
    )
}
const message = (error: unknown) =>
  String((error as { message?: string })?.message ?? error)

type PathName =
  | 'jolt'
  | 'reveal'
  | 'renderNode'
  | 'vector'
  | 'texture'
  | 'surface'
  | 'shaderView'
  | 'shaderSurface'
  | 'animatedImage'

interface Path {
  name: PathName
  title: string
  stage: View
  available: boolean
  reason?: string
  start(): void
  stop(): void
  details?(): Record<string, unknown>
}

Application.run({
  create: () => {
    if (!isAndroid) throw Error('Android only.')
    const page = new Page()
    page.actionBarHidden = true
    page.backgroundColor = new Color('#18181b')
    const root = new StackLayout()
    root.padding = 16
    page.content = root
    const title = new Label()
    title.text = 'RenderThread paths'
    title.fontSize = 22
    title.color = new Color('white')
    root.addChild(title)
    const status = new Label()
    status.text = 'Checking…'
    status.color = new Color('#a1a1aa')
    status.marginBottom = 8
    root.addChild(status)
    const grid = new GridLayout()
    grid.columns = '*, *'
    grid.rows = 'auto, auto, auto, auto, auto'
    root.addChild(grid)
    const context = () => Application.android.context as android.content.Context
    let cell = 0
    function tile(text: string, content: View) {
      const box = new StackLayout()
      box.margin = 4
      GridLayout.setColumn(box, cell % 2)
      GridLayout.setRow(box, Math.floor(cell / 2))
      cell++
      const heading = new Label()
      heading.text = text
      heading.fontSize = 11
      heading.color = new Color('white')
      box.addChild(heading)
      const stage = new GridLayout()
      stage.height = 96
      stage.backgroundColor = '#27272a'
      box.addChild(stage)
      stage.addChild(content)
      grid.addChild(box)
      return { box, heading, stage }
    }
    function square(color: string) {
      const view = new GridLayout()
      view.width = view.height = 60
      view.backgroundColor = color
      return view
    }
    function native(create: () => android.view.View) {
      const holder = new Placeholder()
      holder.on('creatingView', (args: { view?: unknown }) => {
        args.view = create()
      })
      return holder
    }
    const paths: Path[] = []
    const unavailable = (name: PathName, text: string, reason: string) => {
      const { heading, stage } = tile(text, new GridLayout())
      heading.text = `${text} · unavailable`
      paths.push({
        name,
        title: text,
        stage,
        available: false,
        reason,
        start() {},
        stop() {},
      })
    }

    const joltView = square('#f59e0b')
    let joltAnimation: Animation | undefined
    paths.push({
      name: 'jolt',
      title: 'Jolt spin · main thread',
      stage: tile('Jolt spin · main thread', joltView).stage,
      available: true,
      start() {
        joltView.rotate = 0
        joltAnimation = animate(joltView, 'spin', { duration: TRIAL_MS, ease: 'linear' })
      },
      stop() {
        joltAnimation?.stop()
        joltView.rotate = 0
      },
    })

    const revealView = new GridLayout()
    revealView.backgroundColor = '#22c55e'
    let reveal: android.animation.Animator | undefined
    paths.push({
      name: 'reveal',
      title: 'Circular reveal · public control',
      stage: tile('Circular reveal · public control', revealView).stage,
      available: true,
      start() {
        const target = revealView.nativeViewProtected as android.view.View
        const width = target.getWidth(),
          height = target.getHeight()
        reveal = android.view.ViewAnimationUtils.createCircularReveal(
          target,
          Math.round(width / 2),
          Math.round(height / 2),
          0,
          Math.hypot(width, height) / 2,
        )
        reveal.setDuration(TRIAL_MS)
        reveal.setInterpolator(new android.view.animation.LinearInterpolator())
        reveal.start()
      },
      stop() {
        reveal?.cancel()
      },
      details: () => ({ animator: reveal?.getClass().getName() }),
    })

    const renderNodeView = square('#8b5cf6')
    let renderNode: android.animation.Animator | undefined
    let renderNodeError: string | undefined
    let renderNodeAfter: Record<string, number> | undefined
    paths.push({
      name: 'renderNode',
      title: 'RenderNodeAnimator · reflection',
      stage: tile('RenderNodeAnimator · reflection', renderNodeView).stage,
      available: true,
      start() {
        const target = renderNodeView.nativeViewProtected as android.view.View
        target.setRotation(0)
        renderNodeError = undefined
        renderNodeAfter = undefined
        try {
          renderNode = Lab().renderNodeRotation(target, TRIAL_MS)
        } catch (error) {
          renderNode = undefined
          renderNodeError = message(error)
        }
      },
      stop() {
        const target = renderNodeView.nativeViewProtected as android.view.View
        renderNodeAfter = { viewRotationAtEnd: target.getRotation() }
        renderNode?.cancel()
        target.setRotation(0)
      },
      details: () => ({
        animator: renderNode?.getClass().getName(),
        error: renderNodeError,
        ...renderNodeAfter,
      }),
    })

    let vector: android.view.View | undefined
    let vectorClass: string | undefined
    const vectorHolder = native(() => (vector = Lab().vector(context())))
    paths.push({
      name: 'vector',
      title: 'AnimatedVectorDrawable',
      stage: tile('AnimatedVectorDrawable', vectorHolder).stage,
      available: true,
      start() {
        vectorClass = Lab().startDrawable(vector!)
      },
      stop() {
        Lab().stopDrawable(vector!)
      },
      details: () => ({ drawable: vectorClass }),
    })

    const producers: org.rafaelaugusto.jolt.fixture.RenderThreadLab.Producer[] = []
    for (const [name, text, texture] of [
      ['texture', 'TextureView · producer thread', true],
      ['surface', 'SurfaceView · producer thread', false],
    ] as const) {
      const producer = new org.rafaelaugusto.jolt.fixture.RenderThreadLab.Producer(
        context(),
        texture,
        false,
      )
      producers.push(producer)
      paths.push({
        name,
        title: text,
        stage: tile(
          text,
          native(() => producer.view()),
        ).stage,
        available: true,
        start: () => producer.start(),
        stop: () => producer.stop(),
        details: () => ({
          producerFrames: producer.frames(),
          producerThread: producer.thread(),
        }),
      })
    }

    if (sdk() >= 33) {
      let shader: android.view.View | undefined
      const runner = () =>
        shader as unknown as org.rafaelaugusto.jolt.fixture.RenderThreadRunner
      paths.push({
        name: 'shaderView',
        title: 'RuntimeShader · View',
        stage: tile(
          'RuntimeShader · View',
          native(() => (shader = Lab().shaderView(context()))),
        ).stage,
        available: true,
        start: () => runner().start(),
        stop: () => runner().stop(),
        details: () => ({ draws: runner().frames(), drawThread: runner().thread() }),
      })
      const producer = new org.rafaelaugusto.jolt.fixture.RenderThreadLab.Producer(
        context(),
        false,
        true,
      )
      producers.push(producer)
      paths.push({
        name: 'shaderSurface',
        title: 'RuntimeShader · SurfaceView thread',
        stage: tile(
          'RuntimeShader · SurfaceView thread',
          native(() => producer.view()),
        ).stage,
        available: true,
        start: () => producer.start(),
        stop: () => producer.stop(),
        details: () => ({
          producerFrames: producer.frames(),
          producerThread: producer.thread(),
        }),
      })
    } else {
      unavailable('shaderView', 'RuntimeShader · View', 'RuntimeShader requires API 33.')
      unavailable(
        'shaderSurface',
        'RuntimeShader · SurfaceView thread',
        'RuntimeShader requires API 33.',
      )
    }

    if (sdk() >= 28) {
      let image: android.view.View | undefined
      let imageClass: string | undefined
      paths.push({
        name: 'animatedImage',
        title: 'AnimatedImageDrawable',
        stage: tile(
          'AnimatedImageDrawable',
          native(() => (image = Lab().animatedImage(context()))),
        ).stage,
        available: true,
        start() {
          imageClass = Lab().startDrawable(image!)
        },
        stop() {
          Lab().stopDrawable(image!)
        },
        details: () => ({ drawable: imageClass }),
      })
    } else {
      unavailable(
        'animatedImage',
        'AnimatedImageDrawable',
        'AnimatedImageDrawable requires API 28.',
      )
    }

    let busy = true
    let trials = 0
    async function run(mode: string | null) {
      if (busy || (mode !== 'idle' && mode !== 'main')) return
      busy = true
      const id = ++trials
      try {
        if (!joltView.android.hasWindowFocus())
          throw Error('Keep the benchmark in the foreground.')
        if (android.animation.ValueAnimator.getDurationScale() !== 1)
          throw Error('Use Animator duration scale 1x.')
        status.text = `${id} · ${mode}`
        save('playing', { trial: { id, mode } })
        await wait(300)
        const startedAt = now()
        const failures: Record<string, string> = {}
        for (const path of paths) {
          if (!path.available) continue
          try {
            path.start()
          } catch (error) {
            failures[path.name] = message(error)
          }
        }
        await wait(WORK_DELAY)
        const workStartedAt = now()
        const work = mode === 'main' ? busyWork() : (await wait(WORK_MS), undefined)
        const workReturnedAt = now()
        await wait(TRIAL_MS - WORK_DELAY - WORK_MS + 200)
        const details: Record<string, unknown> = {}
        for (const path of paths) {
          if (!path.available) continue
          try {
            path.stop()
          } catch (error) {
            failures[`${path.name}.stop`] = message(error)
          }
          details[path.name] = path.details?.() ?? {}
        }
        await wait(400)
        status.text = `${id} · ${mode} · done`
        save('done', {
          trial: {
            id,
            mode,
            startedAt,
            workStartedAt,
            workReturnedAt,
            work,
            completedAt: now(),
            mainThreadId: android.os.Process.myTid(),
            failures,
            details,
          },
        })
      } catch (error) {
        status.text = message(error)
        save('error', { error: message(error) })
      } finally {
        busy = false
      }
    }

    let loaded = false
    page.on('loaded', () => {
      if (loaded) return
      loaded = true
      void (async () => {
        await wait(1200)
        const metrics = new android.util.DisplayMetrics()
        ;(Application.android.foregroundActivity as android.app.Activity)
          .getWindowManager()
          .getDefaultDisplay()
          .getRealMetrics(metrics)
        const bounds = Object.fromEntries(
          paths.map((path) => {
            const view = path.stage.nativeViewProtected as android.view.View
            const location = Array.create('int', 2)
            view.getLocationOnScreen(location)
            return [
              path.name,
              {
                x: location[0],
                y: location[1],
                width: view.getWidth(),
                height: view.getHeight(),
              },
            ]
          }),
        )
        save('ready', {
          sdk: sdk(),
          release: android.os.Build.VERSION.RELEASE,
          device: android.os.Build.MODEL,
          fingerprint: android.os.Build.FINGERPRINT,
          debuggable: !!(
            Application.android.context.getApplicationInfo().flags &
            android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE
          ),
          hardwareAccelerated: joltView.android.isHardwareAccelerated(),
          screen: {
            width: metrics.widthPixels,
            height: metrics.heightPixels,
            density: metrics.density,
          },
          refreshRate: (Application.android.foregroundActivity as android.app.Activity)
            .getWindowManager()
            .getDefaultDisplay()
            .getRefreshRate(),
          hiddenApi: JSON.parse(Lab().hiddenApi(context())),
          paths: paths.map(({ name, title, available, reason }) => ({
            name,
            title,
            available,
            reason,
          })),
          bounds,
          trialMs: TRIAL_MS,
          workDelayMs: WORK_DELAY,
          workMs: WORK_MS,
        })
        status.text = 'Ready'
        busy = false
        Application.android.registerBroadcastReceiver(
          ACTION,
          (_context, intent) => void run(intent.getStringExtra('mode')),
        )
      })().catch((error) => {
        status.text = message(error)
        save('error', { error: message(error) })
      })
    })
    return page
  },
})
