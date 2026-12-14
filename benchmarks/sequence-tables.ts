import {
  Application,
  Color,
  Device,
  GridLayout,
  Label,
  Page,
  StackLayout,
  View,
} from '@nativescript/core'
import { createPreset, definePreset, sequence } from '../dist/index.js'
import { getDriver, setDriver } from '../dist/driver/index.js'
import { curveTableUse, forgetCurveTables } from '../dist/core/curve-tables.js'
import { forgetSharedMotions } from '../dist/core/track.js'
import type { Track } from '../dist/track.js'

declare module '../dist/presets.js' {
  interface Presets {
    heroRise: true
    badgeGlow: true
  }
}

definePreset('heroRise', createPreset('fadeInUp', { distance: 48, duration: 350 }))
definePreset('badgeGlow', {
  keyframes: { opacity: [0.4, 1], scaleX: [0.85, 1], scaleY: [0.85, 1] },
  transition: { type: 'spring', stiffness: 260, damping: 20 },
})

interface Views {
  logo: View
  title: View
  rows: View[]
  badge: View
  button: View
}

/** The steps a webpack build with the Jolt plugin samples into curve tables. */
function intro(views: Views) {
  return sequence([
    [views.logo, 'popIn'],
    [views.title, 'heroRise', { at: '-150' }],
    [views.rows, 'fadeInUp', { stagger: 60, at: '+0' }],
    [views.badge, 'badgeGlow', { at: '<' }],
    [views.button, { x: [-40, 0], opacity: [0, 1] }, { duration: 300, at: 1400 }],
  ])
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function label(text: string, size: number, background?: string) {
  const view = new Label()
  view.text = text
  view.fontSize = size
  view.color = new Color('#ffffff')
  view.textWrap = true
  view.marginBottom = 10
  if (background) {
    view.backgroundColor = new Color(background)
    view.padding = 12
    view.borderRadius = 10
  }
  return view
}

async function record(views: Views) {
  const tracks: Track[] = []
  const native = getDriver()
  setDriver({
    ...native,
    play(view, track, startedAt, onEnd) {
      tracks.push(track)
      return native.play(view, track, startedAt, onEnd)
    },
  })
  const hits = curveTableUse.hits
  try {
    const completed = await intro(views).finished
    return { completed, tracks, hits: curveTableUse.hits - hits }
  } finally {
    setDriver(native)
  }
}

function createPage() {
  const page = new Page()
  page.actionBarHidden = true
  page.backgroundColor = new Color('#101827')
  const layout = new GridLayout()
  layout.rows = 'auto, *, auto'
  layout.padding = 24
  const content = new StackLayout()
  const logo = label('◆ Jolt', 30, '#2563eb')
  logo.horizontalAlignment = 'left'
  const title = label('Sequences sampled at build time', 26)
  const rows = ['Presets', 'Custom presets', 'Staggered steps'].map((text) =>
    label(text, 17, '#243349'),
  )
  const badge = label('Curve tables', 15, '#16a34a')
  badge.horizontalAlignment = 'left'
  const button = label('Get started', 18, '#f59e0b')
  for (const view of [logo, title, ...rows, badge, button]) content.addChild(view)
  GridLayout.setRow(content, 1)
  const status = label('', 14)
  status.color = new Color('#cbd5e1')
  GridLayout.setRow(status, 2)
  layout.addChild(content)
  layout.addChild(status)
  page.content = layout
  const views = { logo, title, rows, badge, button }

  page.once('loaded', () =>
    setTimeout(async () => {
      try {
        forgetSharedMotions()
        const tabled = await record(views)
        status.text = `${tabled.tracks.length} tracks from curve tables, ${tabled.tracks.filter((track) => track.sampling !== undefined).length} sampled in the app`
        for (let pass = 0; pass < 3; pass++) {
          await pause(1200)
          await intro(views).finished
        }
        await pause(600)
        forgetCurveTables()
        forgetSharedMotions()
        const sampled = await record(views)
        let gap = 0
        tabled.tracks.forEach((track, index) => {
          const other = sampled.tracks[index]
          if (!other || other.property !== track.property)
            throw new Error(`Track ${index} differs between the two runs.`)
          track.values.forEach((value, i) => {
            gap = Math.max(gap, Math.abs(value - (other.values[i] ?? NaN)))
          })
        })
        const report = {
          platform: Device.os,
          os: Device.osVersion,
          model: Device.model,
          completed: tabled.completed && sampled.completed,
          tracks: tabled.tracks.length,
          tabledSampled: tabled.tracks.filter((track) => track.sampling !== undefined)
            .length,
          tableHits: tabled.hits,
          runtimeSampled: sampled.tracks.filter((track) => track.sampling !== undefined)
            .length,
          maxValueGap: gap,
        }
        console.log(`JOLT_SEQUENCE_TABLES ${JSON.stringify(report)}`)
        status.text = `${report.tracks} tracks from curve tables, ${report.tabledSampled} sampled in the app · ${report.tableHits} table lookups\nWithout tables: ${report.runtimeSampled} sampled · largest value gap ${gap}`
      } catch (error) {
        status.text = `Failed: ${error}`
        console.log(`JOLT_SEQUENCE_TABLES ${JSON.stringify({ error: String(error) })}`)
      }
    }, 1500),
  )
  return page
}

Application.run({ create: createPage })
