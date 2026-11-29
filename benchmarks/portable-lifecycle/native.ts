import {
  Application,
  Button,
  Color,
  File,
  GridLayout,
  Label,
  Page,
  Screen,
  StackLayout,
  isIOS,
  knownFolders,
} from '@nativescript/core'
import { animateLayout, bind } from '@rafaelaugusto/jolt'
import { sensor, type Sensor } from '@rafaelaugusto/jolt/sensors'
import { replaySensor, type SensorReplay } from '@rafaelaugusto/jolt/testing'

/** Real native views and the production native sensor clock. Inputs are explicitly synthetic. */
export function runPortableLifecycle() {
  Application.run({
    create: () => {
      const page = new Page(),
        root = new StackLayout()
      page.actionBarHidden = true
      page.backgroundColor = new Color('#10111c')
      root.padding = 24
      page.content = root
      function label(text: string, size = 16) {
        const view = new Label()
        view.text = text
        view.fontSize = size
        view.color = new Color('#edf0ff')
        view.textWrap = true
        view.marginBottom = 10
        root.addChild(view)
        return view
      }
      label('JOLT / PORTABLE CONTROLS', 12)
      label('Keep your place', 30)
      const instruction = label(
        'Resize at the leading edge, then control a synthetic sensor replay.',
      )
      const slot = new GridLayout(),
        tile = new GridLayout(),
        caption = new Label()
      slot.height = 150
      slot.backgroundColor = new Color('#23283c')
      slot.marginBottom = 12
      tile.width = 150
      tile.height = 50
      tile.horizontalAlignment = 'left'
      tile.verticalAlignment = 'top'
      tile.backgroundColor = new Color('#63e3c2')
      caption.text = 'Leading edge'
      caption.color = new Color('#10111c')
      caption.horizontalAlignment = 'center'
      caption.verticalAlignment = 'middle'
      tile.addChild(caption)
      slot.addChild(tile)
      root.addChild(slot)
      label('SYNTHETIC SENSOR INPUT', 12)
      const track = new GridLayout(),
        dot = new GridLayout()
      track.height = 72
      track.backgroundColor = new Color('#23283c')
      track.marginBottom = 12
      dot.width = dot.height = 42
      dot.borderRadius = 21
      dot.backgroundColor = new Color('#a7a4ff')
      dot.horizontalAlignment = 'left'
      dot.verticalAlignment = 'middle'
      track.addChild(dot)
      root.addChild(track)
      const status = label('Ready', 16)
      status.automationText = 'Contract status'
      const next = new Button()
      next.text = next.automationText = 'Next'
      next.height = 48
      next.backgroundColor = new Color('#404b73')
      next.color = new Color('#ffffff')
      root.addChild(next)
      label(
        'Native demo · synthetic samples\nNo physical sensor accuracy is claimed.',
        12,
      )
      const events: object[] = []
      const delay = (ms: number) =>
        new Promise<void>((resolve) => setTimeout(resolve, ms))
      function check(value: unknown, message: string): asserts value {
        if (!value) throw Error(message)
      }
      function report(event: string, data: object = {}) {
        events.push({ event, ...data })
        File.fromPath(
          knownFolders.documents().path + '/portable-lifecycle.json',
        ).writeTextSync(JSON.stringify(events, null, 2))
      }
      function direction(rtl: boolean) {
        tile.horizontalAlignment = rtl ? 'right' : 'left'
        if (isIOS) tile.nativeViewProtected.semanticContentAttribute = rtl ? 4 : 3
        else tile.nativeViewProtected.setLayoutDirection(rtl ? 1 : 0)
      }
      function position(rtl: boolean) {
        const view = tile.nativeViewProtected
        if (isIOS) {
          const frame = (view.layer.presentationLayer() || view.layer).frame
          return { x: frame.origin.x + (rtl ? frame.size.width : 0), y: frame.origin.y }
        }
        return {
          x: (view.getX() + (rtl ? view.getWidth() : 0)) / Screen.mainScreen.scale,
          y: view.getY() / Screen.mainScreen.scale,
        }
      }
      async function layout(rtl: boolean, move = false) {
        tile.width = 150
        tile.height = 50
        tile.marginTop = 0
        direction(rtl)
        await delay(120)
        const before = position(rtl),
          frames: { x: number; y: number }[] = []
        const animation = animateLayout(
          slot,
          () => {
            if (move) tile.marginTop = 32
            else {
              tile.width = 220
              tile.height = 100
            }
          },
          { size: false, enter: false, type: 'tween', duration: 650, ease: 'linear' },
        )
        const sampler = setInterval(() => frames.push(position(rtl)), 8)
        const [completed] = await Promise.all([animation.finished, delay(750)])
        clearInterval(sampler)
        const after = position(rtl)
        check(completed, 'Layout did not finish')
        check(frames.length > 3, 'Layout observation had no frames')
        const drift = Math.max(
          0,
          ...frames.map((p) => Math.abs(p.x - before.x)),
          ...(!move ? frames.map((p) => Math.abs(p.y - before.y)) : [0]),
        )
        check(
          drift * Screen.mainScreen.scale <= 1.05,
          `Leading edge drifted ${drift} DIP`,
        )
        if (move) {
          check(
            Math.abs(after.y - before.y - 32) < 0.5,
            'Move-only layout did not travel',
          )
          check(
            frames.some((p) => p.y > before.y + 2 && p.y < after.y - 2),
            'Move was not animated',
          )
        }
        report(`layout-${rtl ? 'rtl' : 'ltr'}${move ? '-move' : ''}`, {
          before,
          after,
          drift,
          frames,
        })
      }
      const samples = [0, 600, 1200, 1800].map((time) => ({
        time,
        values: [time / 10, 0, 0],
      }))
      let source: Sensor | undefined,
        other: Sensor | undefined,
        playback: SensorReplay | undefined
      let unbind: (() => void) | undefined, unbindOther: (() => void) | undefined
      const otherView = new GridLayout()
      otherView.width = otherView.height = 1
      track.addChild(otherView)
      const counts = () =>
        isIOS
          ? JoltSensorSource.sourceCount()
          : org.rafaelaugusto.jolt.SensorSource.sourceCount()
      const steps: [string, () => Promise<void> | void][] = [
        ['LTR · resize stays at the top-left', () => layout(false)],
        ['RTL · resize stays at the top-right', () => layout(true)],
        ['Move-only · the tile still travels', () => layout(true, true)],
        [
          'Manual replay · start at 0 ms',
          () => {
            source = sensor('acceleration', {
              coordinates: 'device',
              reducedMotion: 'continue',
            })
            other = sensor('acceleration', {
              coordinates: 'device',
              reducedMotion: 'continue',
            })
            unbind = bind(dot, { x: source.x })
            unbindOther = bind(otherView, { x: other.x })
            playback = replaySensor(source, samples, { manual: true })
            check(
              playback.duration === 1800 && playback.paused === false,
              'Native handle missing or not active',
            )
            playback.advanceTo(0)
            check(
              source.snapshot().sampleSource === 'replay',
              'Synthetic source not identified',
            )
          },
        ],
        [
          'Manual replay · advance to 600 ms',
          () => {
            playback!.advanceTo(600)
            check(source!.snapshot().values[0] === 60, 'Manual sample not delivered')
            check(playback!.time === 600, 'Manual time mismatch')
          },
        ],
        [
          'Pause · position and time stay still',
          async () => {
            playback!.pause()
            const value = source!.snapshot().values[0]
            let rejected = false
            try {
              playback!.advanceTo(1200)
            } catch {
              rejected = true
            }
            await delay(300)
            check(
              rejected &&
                playback!.paused &&
                playback!.time === 600 &&
                source!.snapshot().values[0] === value,
              'Replay pause did not hold',
            )
            playback!.play()
            source!.pause()
            rejected = false
            try {
              playback!.advanceTo(1200)
            } catch {
              rejected = true
            }
            check(rejected && playback!.paused, 'Source pause did not hold replay')
            source!.play()
            playback!.pause()
          },
        ],
        [
          'Resume · advance to 1200 ms',
          () => {
            playback!.play()
            playback!.advanceTo(1200)
            check(
              source!.snapshot().values[0] === 120 && playback!.time === 1200,
              'Manual resume failed',
            )
          },
        ],
        [
          'Finished · true after the last sample',
          async () => {
            playback!.advanceTo(1800)
            check((await playback!.finished) === true, 'Manual completion was not true')
            const snapshot = source!.snapshot()
            check(
              snapshot.sampleSource === 'replay' &&
                snapshot.values[0] === 180 &&
                playback!.disposed,
              'Completed replay provenance lost',
            )
            report('retained-replay', snapshot)
          },
        ],
        [
          'Automatic replay · pause the native clock',
          async () => {
            playback = replaySensor(source!, samples)
            await delay(750)
            playback.pause()
            const time = playback.time,
              snapshot = source!.snapshot()
            await delay(300)
            check(
              time > 500 &&
                time < 1200 &&
                playback.time === time &&
                source!.snapshot().frames === snapshot.frames,
              'Automatic native clock did not freeze',
            )
            report('automatic-paused', { time, snapshot })
          },
        ],
        [
          'Automatic replay · resume to completion',
          async () => {
            playback!.play()
            playback!.play()
            check(
              (await playback!.finished) === true,
              'Automatic replay did not complete',
            )
            check(playback!.time === 1800, 'Automatic duration changed on resume')
          },
        ],
        [
          'Stop · return to device input',
          async () => {
            const first = replaySensor(source!, samples, { manual: true })
            first.advanceTo(600)
            const second = replaySensor(source!, samples, { manual: true })
            check(
              (await first.finished) === false,
              'Replacement did not cancel old replay',
            )
            first.stop()
            check(!second.disposed, 'Old handle stopped replacement')
            second.advanceTo(1200)
            second.stop()
            check(
              (await second.finished) === false && !source!.paused && !other!.paused,
              'Stop paused a sensor consumer',
            )
            check(
              source!.snapshot().sampleSource === 'replay',
              'Stop relabeled retained values',
            )
            const previous = other!.snapshot().frames
            await delay(150)
            const device = source!.snapshot(),
              independent = other!.snapshot()
            if (independent.available)
              check(
                independent.frames > previous && device.sampleSource === 'device-event',
                'Shared hardware did not continue after stop',
              )
            report('hardware-return', { device, independent })
          },
        ],
        [
          'Disposed · all sensor resources released',
          async () => {
            const pending = replaySensor(source!, samples)
            source!.dispose()
            check(
              (await pending.finished) === false,
              'Source disposal did not cancel replay',
            )
            unbind?.()
            unbindOther?.()
            other!.dispose()
            check(counts() === 0, 'Native sensor leaked')
            report('disposed', { sources: counts() })
          },
        ],
      ]
      let index = 0,
        busy = false
      next.on('tap', async () => {
        if (busy || index >= steps.length) return
        busy = true
        const [text, action] = steps[index]!
        instruction.text = text
        try {
          await action()
          index++
          status.text = `Passed ${index}/${steps.length}\n${text}`
          report(`step-${index}`, {
            text,
            replay: playback && {
              time: playback.time,
              duration: playback.duration,
              paused: playback.paused,
              disposed: playback.disposed,
            },
            snapshot: source?.snapshot(),
          })
          if (index === steps.length) next.text = 'All checks passed'
        } catch (error) {
          status.text = 'FAILED: ' + String(error)
          report('error', { error: String(error) })
        } finally {
          busy = false
        }
      })
      page.on('loaded', () => report('ready'))
      return page
    },
  })
}
