import { isIOS, type ListView, type ScrollView, type View } from '@nativescript/core'
import { liveValueInput, type SpringValue } from '../motion-value.js'
import { nativeLiveNode } from '../live-spring-driver.js'
import type { ScrollHeaderGeometry } from './geometry.js'

export interface ScrollHeaderSnapshot {
  offset: number
  minimumOffset: number
  maximumOffset: number
  phase: 'expanded' | 'between' | 'collapsed'
  refresh: 'idle' | 'pulling' | 'armed' | 'refreshing'
  /** Pull distance in DIPs while `refresh` is 'pulling' or 'armed'; zero otherwise. */
  pull: number
  refreshRequests: number
  updates: number
  callbacks: number
  first: number
  visible: number
  total: number
}
export interface ScrollHeaderIndicatorSettings {
  indicator: boolean
  /** ARGB. */
  color?: number
  background?: number
}
export interface ScrollHeaderRefreshSettings extends Partial<ScrollHeaderIndicatorSettings> {
  enabled: boolean
  threshold: number
}
const ringColor = 0xff193d34
const discColor = 0xfff4f0e7
export function announce(view: View, text: string): void {
  if (isIOS)
    UIAccessibilityPostNotification(UIAccessibilityAnnouncementNotification, text)
  else (view.nativeViewProtected as android.view.View)?.announceForAccessibility(text)
}
export interface ScrollHeaderDriver {
  snapshot(): ScrollHeaderSnapshot
  configure(geometry: ScrollHeaderGeometry, reduced: boolean): void
  scroll(offset: number, animated: boolean): void
  enabled(value: boolean): void
  refreshing(value: boolean): void
  indicator(settings: ScrollHeaderIndicatorSettings): void
  rows(views: readonly View[]): void
  dispose(): void
}
export function createScrollHeaderDriver(
  list: ListView | ScrollView,
  value: SpringValue,
  views: {
    header: View
    title: View
    toolbarTitle: View
    toolbar: View
    diagnostic?: View
  },
  geometry: ScrollHeaderGeometry,
  reduced: boolean,
  onState: () => void,
  refresh: ScrollHeaderRefreshSettings = { enabled: false, threshold: 80 },
): ScrollHeaderDriver {
  const input = liveValueInput(value),
    node = nativeLiveNode(input.node)
  const changed = () => {
    input.changed()
    onState()
  }
  const settings = () =>
    JSON.stringify({
      ...geometry,
      reduced,
      refresh: refresh.enabled,
      refreshThreshold: refresh.threshold,
      refreshIndicator: refresh.indicator !== false,
      refreshColor: refresh.color ?? ringColor,
      refreshBackground: refresh.background ?? discColor,
    })
  if (isIOS) {
    if (typeof JoltScrollHeader === 'undefined')
      throw new Error('Rebuild the native app to use scrollHeader().')
    const native =
      JoltScrollHeader.attachNodeHeaderTitleToolbarTitleToolbarDiagnosticOptionsOnState(
        list.ios,
        node as JoltLiveSpring,
        views.header.nativeViewProtected,
        views.title.nativeViewProtected,
        views.toolbarTitle.nativeViewProtected,
        views.toolbar.nativeViewProtected,
        views.diagnostic?.nativeViewProtected ?? null,
        settings(),
        changed,
      )
    return {
      snapshot: () => JSON.parse(native.snapshot()),
      configure: (next, motion) => {
        geometry = next
        reduced = motion
        native.configure(settings())
      },
      scroll: (offset, animated) => native.scrollAnimated(offset, animated),
      enabled: (value) => native.setEnabled(value),
      refreshing: (value) => native.setRefreshing(value),
      indicator: (next) => {
        refresh = { ...refresh, ...next }
        native.setIndicatorVisibleColorBackground(
          refresh.indicator !== false,
          refresh.color ?? ringColor,
          refresh.background ?? discColor,
        )
      },
      rows: (views) =>
        native.setRows(
          NSArray.arrayWithArray(views.map((view) => view.nativeViewProtected)),
        ),
      dispose: () => native.dispose(),
    }
  }
  const Native = org.rafaelaugusto.jolt.ScrollHeader
  if (typeof Native !== 'function')
    throw new Error('Rebuild the native app to use scrollHeader().')
  const native = new Native(
    list.android,
    node as org.rafaelaugusto.jolt.LiveSpring,
    views.header.nativeViewProtected,
    views.title.nativeViewProtected,
    views.toolbarTitle.nativeViewProtected,
    views.toolbar.nativeViewProtected,
    views.diagnostic?.nativeViewProtected ?? null,
    settings(),
    new org.rafaelaugusto.jolt.ScrollHeader.Listener({ changed }),
  )
  return {
    snapshot: () => JSON.parse(native.snapshot()),
    configure: (next, motion) => {
      geometry = next
      reduced = motion
      native.configure(settings())
    },
    scroll: (offset, animated) => native.scroll(offset, animated),
    enabled: (value) => native.setEnabled(value),
    refreshing: (value) => native.setRefreshing(value),
    indicator: (next) => {
      refresh = { ...refresh, ...next }
      native.setIndicator(
        refresh.indicator !== false,
        (refresh.color ?? ringColor) | 0,
        (refresh.background ?? discColor) | 0,
      )
    },
    rows: (views) => {
      const rows = Array.create('android.view.View', views.length)
      views.forEach((view, index) => {
        rows[index] = view.nativeViewProtected
      })
      native.setRows(rows)
    },
    dispose: () => native.dispose(),
  }
}
