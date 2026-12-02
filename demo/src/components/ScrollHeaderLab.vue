<script setup lang="ts">
import {
  Application,
  File,
  ImageSource,
  getCurrentFontScale,
  isIOS,
  knownFolders,
  type EventData,
  type ItemEventData,
  type LayoutBase,
  type ListView,
  type Label,
} from '@nativescript/core'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onUnmounted,
  ref,
  shallowRef,
} from 'nativescript-vue'
import { configure, scrollHeader, type ScrollHeader } from '@rafaelaugusto/jolt'
import { usePreviewI18n } from '../showcase/i18n'
import { loadAlbumCell, type AlbumTrack } from '../showcase/scroll-header-cells'
import { refreshAndroidText } from '../showcase/text-scale'
import { launchArgument } from '../launch'
const { t } = usePreviewI18n()
defineProps<{ embedded?: boolean }>()
defineEmits(['back'])
const root = ref(),
  header = ref(),
  artwork = ref(),
  title = ref(),
  toolbar = ref(),
  toolbarTitle = ref(),
  section = ref(),
  diagnostic = ref()
const names = [
  'First light',
  'Slow tides',
  'Salt in the air',
  'A softer place',
  'Blue hour',
  'Where we belong',
  'Far from the noise',
  'Stay a little longer',
]
const original = (): AlbumTrack[] =>
  Array.from({ length: 80 }, (_, i) => ({
    key: 'song-' + (i + 1),
    title: names[i % names.length]!,
    duration: `${3 + (i % 3)}:${String(10 + (i % 49)).padStart(2, '0')}`,
  }))
const tracks = shallowRef(original()),
  space = ref(376),
  rows = computed(() => [
    { key: 'header', title: '', duration: '', spacer: true },
    ...tracks.value,
  ])
const cover = shallowRef<string | ImageSource>('~/assets/studio/cove.png'),
  bigger = ref(false),
  coverHeight = ref(136),
  album = ref('Slow tides.'),
  status = ref('A little room to drift.'),
  debug = ref(false),
  reduced = ref(false),
  refreshStatus = ref('Pull down for fresh tracks.'),
  indicator = ref(0),
  ownMark = ref('')
const indicators = [
  { label: 'Ring: classic', ring: { color: '#193D34', backgroundColor: '#F4F0E7' } },
  { label: 'Ring: night', ring: { color: '#D7EDA8', backgroundColor: '#10261F' } },
  { label: 'Ring: yours', ring: false },
] as const
function nextIndicator() {
  indicator.value = (indicator.value + 1) % indicators.length
  ownMark.value = ''
  owner?.setRefreshIndicator(indicators[indicator.value]!.ring)
}
const auditEnabled = launchArgument('scroll-header-audit') !== undefined
let list: ListView | undefined,
  owner: ScrollHeader | undefined,
  disposed = false,
  additions = 0,
  rowTaps = 0,
  refreshRequests = 0,
  refreshCommits = 0,
  failRefresh = false,
  slowRefresh = false
let fontRefresh: ReturnType<typeof setTimeout> | undefined
let readerFocus: ReturnType<typeof setTimeout> | undefined
const events: object[] = []
function audit(name: string, extra?: unknown) {
  if (!auditEnabled) return
  const state = owner?.state,
    g = owner?.geometry
  const pose = (ref: any) => {
    const view = ref.value?.nativeView?.nativeViewProtected
    if (!view) return undefined
    return isIOS
      ? {
          y: view.layer.transform.m42,
          scale: view.layer.transform.m22,
          opacity: view.layer.opacity,
          frame: {
            x: view.frame.origin.x,
            y: view.frame.origin.y,
            width: view.frame.size.width,
            height: view.frame.size.height,
          },
          bounds: {
            x: view.bounds.origin.x,
            y: view.bounds.origin.y,
            width: view.bounds.size.width,
            height: view.bounds.size.height,
          },
        }
      : {
          y:
            view.getTranslationY() /
            Application.android.context.getResources().getDisplayMetrics().density,
          scale: view.getScaleY(),
          opacity: view.getAlpha(),
        }
  }
  const nativeRows: { key: string; top: number; height: number }[] = []
  const textLayout = (ref: any) => {
    const label = ref.value?.nativeView as Label | undefined
    if (!label?.nativeViewProtected) return undefined
    const size = label.getActualSize()
    if (isIOS) {
      const view = label.ios as UILabel
      return {
        text: label.text,
        ...size,
        requiredHeight: view.sizeThatFits(CGSizeMake(size.width, 10000)).height,
        font: view.font.pointSize,
      }
    }
    const view = label.android as android.widget.TextView,
      density = view.getResources().getDisplayMetrics().density,
      layout = view.getLayout()
    return {
      text: label.text,
      ...size,
      requiredHeight: layout
        ? (layout.getHeight() +
            view.getCompoundPaddingTop() +
            view.getCompoundPaddingBottom()) /
          density
        : 0,
      font: view.getTextSize() / density,
      ellipsized: layout
        ? Array.from({ length: layout.getLineCount() }, (_, i) =>
            layout.getEllipsisCount(i),
          ).some(Boolean)
        : false,
    }
  }
  if (list?.nativeViewProtected && state && g) {
    if (isIOS) {
      const table = list.ios as UITableView
      const paths = table.indexPathsForVisibleRows
      for (let i = 0; paths && i < paths.count; i++) {
        const path = paths.objectAtIndex(i),
          rect = table.rectForRowAtIndexPath(path)
        nativeRows.push({
          key: path.row === 0 ? 'header' : (tracks.value[path.row - 1]?.key ?? '?'),
          top: rect.origin.y - table.contentOffset.y,
          height: rect.size.height,
        })
      }
    } else {
      const table = list.android as android.widget.ListView,
        density = Application.android.context.getResources().getDisplayMetrics().density
      for (let i = 0; i < table.getChildCount(); i++) {
        const index = table.getFirstVisiblePosition() + i,
          view = table.getChildAt(i)
        nativeRows.push({
          key: index === 0 ? 'header' : (tracks.value[index - 1]?.key ?? '?'),
          top: view.getTop() / density,
          height: view.getHeight() / density,
        })
      }
    }
  }
  events.push({
    name,
    time: Date.now(),
    state,
    geometry: g,
    ready: owner?.ready ?? false,
    viewport: list?.getActualSize(),
    nativeList:
      isIOS && list?.ios
        ? {
            frame: [
              list.ios.frame.origin.x,
              list.ios.frame.origin.y,
              list.ios.frame.size.width,
              list.ios.frame.size.height,
            ],
            bounds: [
              list.ios.bounds.origin.x,
              list.ios.bounds.origin.y,
              list.ios.bounds.size.width,
              list.ios.bounds.size.height,
            ],
            accessibilityFrame: [
              list.ios.accessibilityFrame.origin.x,
              list.ios.accessibilityFrame.origin.y,
              list.ios.accessibilityFrame.size.width,
              list.ios.accessibilityFrame.size.height,
            ],
            transform: [
              list.ios.transform.a,
              list.ios.transform.b,
              list.ios.transform.c,
              list.ios.transform.d,
              list.ios.transform.tx,
              list.ios.transform.ty,
            ],
          }
        : undefined,
    host:
      isIOS && list?.parent?.ios ? { clips: list.parent.ios.clipsToBounds } : undefined,
    typography: {
      systemScale: isIOS
        ? UIApplication.sharedApplication.preferredContentSizeCategory
        : Application.android.context.getResources().getConfiguration().fontScale,
      title: textLayout(title),
      compactTitle: textLayout(toolbarTitle),
    },
    accessibility: [title, toolbarTitle, toolbar, header].map((target) => {
      const view = target.value?.nativeView?.nativeViewProtected
      return !view
        ? null
        : isIOS
          ? {
              id: view.accessibilityIdentifier,
              hidden: view.accessibilityElementsHidden,
              element: view.isAccessibilityElement,
              focused: view.accessibilityElementIsFocused(),
            }
          : {
              important: view.getImportantForAccessibility(),
              focused: view.isAccessibilityFocused(),
            }
    }),
    headerHeight: header.value?.nativeView?.getActualSize().height,
    decelerating: isIOS
      ? (list?.ios as UITableView | undefined)?.decelerating
      : undefined,
    rowTaps,
    refreshRequests,
    refreshCommits,
    extra,
    rows: nativeRows,
    poses: {
      header: pose(header),
      artwork: pose(artwork),
      section: pose(section),
      toolbar: pose(toolbar),
    },
  })
  const directory = isIOS
    ? knownFolders.documents().path
    : Application.android.context.getExternalFilesDir(null)!.getAbsolutePath()
  const native = isIOS ? undefined : (org.rafaelaugusto.jolt as any)
  const report = JSON.stringify({
    events,
    resources: {
      sources: isIOS ? JoltScrollHeader.activeCount() : native.ScrollHeader.activeCount(),
      nodes: isIOS ? JoltLiveSpring.nodeCount() : native.LiveSpring.nodeCount(),
    },
  })
  File.fromPath(directory + '/jolt-scroll-header.json').writeTextSync(report)
  if (name === 'disposed')
    File.fromPath(directory + '/jolt-scroll-header-disposed.json').writeTextSync(report)
}
function loaded(event: EventData) {
  list = event.object as ListView
  list.itemTemplateSelector = (item: AlbumTrack) => (item.spacer ? 'spacer' : 'track')
  list.itemTemplates = [
    { key: 'spacer', createView: () => undefined },
    { key: 'track', createView: () => undefined },
  ]
  void nextTick(setup)
}
function setup() {
  if (disposed || !list?.isLoaded || owner) return
  if (!isIOS) {
    getCurrentFontScale()
    Application.on(Application.fontScaleChangedEvent, refreshText)
  }
  owner = scrollHeader(list, {
    header: header.value.nativeView,
    artwork: artwork.value.nativeView,
    title: title.value.nativeView,
    toolbar: toolbar.value.nativeView,
    toolbarTitle: toolbarTitle.value.nativeView,
    section: section.value.nativeView,
    rowHeight: 76,
    originalSpacerHeight: space.value,
    diagnostic: diagnostic.value.nativeView,
    setSpacerHeight(height) {
      space.value = height
      list?.refresh()
    },
    keys: () => tracks.value.map((item) => item.key),
    refreshAnnouncements: {
      started: t('Refreshing…'),
      succeeded: t('Fresh tracks. Your place stays.'),
      failed: t('Could not refresh. Pull to try again.'),
    },
    onState(state) {
      audit('phase', state.phase)
      ownMark.value =
        indicators[indicator.value]!.ring !== false || state.refresh === 'idle'
          ? ''
          : state.refresh === 'refreshing'
            ? 'Refreshing…'
            : state.refresh === 'armed'
              ? 'Release to refresh'
              : `Pull ${Math.round(Math.min(1, state.pull / 80) * 100)}%`
    },
    async onRefresh(context) {
      const request = ++refreshRequests,
        fail = failRefresh
      failRefresh = false
      refreshStatus.value = 'Refreshing…'
      audit('refresh-start', request)
      // The sample loads bundled data after a visible async delay. Applications
      // fetch here, then commit at the current anchor rather than the old one.
      await new Promise((resolve) => setTimeout(resolve, slowRefresh ? 5000 : 1400))
      if (context.cancelled) {
        if (!disposed && request === refreshRequests)
          refreshStatus.value = 'Refresh cancelled.'
        audit('refresh-cancelled', request)
        return
      }
      if (fail) throw new Error('Sample refresh failed')
      audit('refresh-before-commit', request)
      const committed = await context.commit(async () => {
        tracks.value = [
          { key: 'fresh-' + request, title: 'A new beginning', duration: '4:08' },
          ...tracks.value,
        ]
        await nextTick()
      })
      if (committed) {
        refreshCommits++
        refreshStatus.value = 'Fresh tracks. Your place stays.'
        audit('refresh-complete', request)
      }
    },
    onRefreshError(error) {
      refreshStatus.value = 'Could not refresh. Pull to try again.'
      audit('refresh-error', String(error))
    },
  })
  if (isIOS) {
    ;(list.parent as LayoutBase & { scrollTarget: WeakRef<ListView> }).scrollTarget =
      new WeakRef(list)
    // The retained overlays are drawn above the table. Give VoiceOver the same
    // reading order without changing the native stacking or scroll hit testing.
    list.parent!.ios.accessibilityElements = [
      header.value.nativeView.ios,
      toolbar.value.nativeView.ios,
      section.value.nativeView.ios,
      list.ios,
    ]
  }
  void owner
    .remeasure()
    .then(() => audit('ready'))
    .catch((error) => {
      if (!disposed) audit('error', String(error))
    })
}
function refreshText() {
  clearTimeout(fontRefresh)
  // Application callbacks precede the Activity's resource update. Reapply SP
  // on the next turn so TextView uses the new configuration, not the old one.
  fontRefresh = setTimeout(() => {
    fontRefresh = undefined
    if (!disposed && root.value?.nativeView) refreshAndroidText(root.value.nativeView)
  }, 0)
}
function cell(event: ItemEventData) {
  loadAlbumCell(event, space.value, t)
}
function selectTrack(event: ItemEventData) {
  const track = rows.value[event.index]
  if (!track || track.spacer) return
  rowTaps++
  status.value = t('Playing {0}').replace('{0}', t(track.title))
  audit('tap', track.key)
}
async function changeCover() {
  const next = !bigger.value
  status.value = 'Finding another horizon…'
  const image = await ImageSource.fromFile(
    knownFolders.currentApp().path +
      '/assets/studio/' +
      (next ? 'dunes.png' : 'cove.png'),
  )
  if (disposed) return
  cover.value = image
  bigger.value = next
  coverHeight.value = next ? 204 : 136
  album.value = next ? 'Wide open\nhorizons.' : 'Slow tides.'
  await nextTick()
  await owner?.remeasure()
  status.value = 'Same place. A new perspective.'
  audit('cover')
}
async function addTrack() {
  await owner?.preserveAnchor(async () => {
    tracks.value = [
      { key: 'new-' + ++additions, title: 'A new beginning', duration: '4:08' },
      ...tracks.value,
    ]
    await nextTick()
  })
  status.value = 'A new track. Your place stays.'
  audit('insert')
}
function top() {
  owner?.scrollToTop(true)
  audit('top-request')
}
function jump() {
  if (isIOS && UIAccessibilityIsVoiceOverRunning() && list) {
    // This explicit navigation command takes the reader to its destination.
    // Entering UITableView from an overlay otherwise starts at its first row.
    owner?.scrollToItem(35, false)
    const table = list.ios as UITableView
    // VoiceOver completes activation asynchronously. Let that announcement
    // settle before requesting the destination, and never override a new focus.
    clearTimeout(readerFocus)
    readerFocus = setTimeout(() => {
      readerFocus = undefined
      if (disposed || !list?.isLoaded) return
      const focused = UIAccessibilityFocusedElement(
        UIAccessibilityNotificationVoiceOverIdentifier,
      ) as UIView | null
      if (focused?.accessibilityIdentifier !== 'scroll-header-jump') return
      table.layoutIfNeeded()
      const destination = table.cellForRowAtIndexPath(
        NSIndexPath.indexPathForRowInSection(36, 0),
      )
      if (destination)
        UIAccessibilityPostNotification(
          UIAccessibilityLayoutChangedNotification,
          destination,
        )
      audit(
        'jump-destination',
        destination
          ? {
              label: destination.accessibilityLabel,
              element: destination.isAccessibilityElement,
              hidden: destination.accessibilityElementsHidden,
            }
          : null,
      )
    }, 200)
  } else owner?.scrollToItem(35, true)
  audit('jump-request')
}
function toggleMotion() {
  reduced.value = !reduced.value
  configure({ reducedMotion: reduced.value ? 'always' : 'user' })
  audit('reduced')
}
async function resetRows(empty = false) {
  await owner?.preserveAnchor(async () => {
    tracks.value = empty ? [] : original().slice(0, 2)
    await nextTick()
  })
  audit(empty ? 'empty' : 'short')
}
function snapshot() {
  audit('snapshot')
}
async function reloadList() {
  if (!auditEnabled || !list || !owner?.ready) return
  audit('reload-before')
  const view = list,
    parent = view.parent as LayoutBase,
    index = parent.getChildIndex(view)
  // Real native unload/load while a public layout request is outstanding.
  const pending = owner.remeasure().catch((error) => String(error))
  parent.removeChild(view)
  parent.insertChild(view, index)
  await pending
  const deadline = Date.now() + 2000
  while (!disposed && !owner?.ready && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 20))
  if (!disposed) audit('reload-after')
}
onBeforeUnmount(() => audit('leaving'))
onUnmounted(() => {
  disposed = true
  clearTimeout(fontRefresh)
  clearTimeout(readerFocus)
  if (!isIOS) Application.off(Application.fontScaleChangedEvent, refreshText)
  owner?.dispose()
  audit('disposed')
  owner = undefined
  configure({ reducedMotion: 'user' })
})
</script>
<template>
  <GridLayout
    ref="root"
    rows="*,auto,auto,auto,auto"
    backgroundColor="#F4F0E7"
    iosAccessibilityAdjustsFontSize="true"
  >
    <ScrollHeaderViewport
      row="0"
      clipToBounds="true"
      @accessibilityScroll="audit('reader-scroll')"
    >
      <ScrollHeaderList
        :items="rows"
        @loaded="loaded"
        @itemLoading="cell"
        @itemTap="selectTrack"
        separatorColor="transparent"
        backgroundColor="#F4F0E7"
        iosEstimatedRowHeight="76"
        automationText="scroll-header-list"
      />
      <ScrollHeaderHero
        ref="header"
        iosIgnoreSafeArea="true"
        verticalAlignment="top"
        isUserInteractionEnabled="false"
        isPassThroughParentEnabled="true"
        automationText="scroll-header-hero"
        accessibilityHidden="false"
        backgroundColor="#193D34"
      >
        <GridLayout
          :height="coverHeight"
          iosIgnoreSafeArea="true"
          :clipToBounds="!isIOS"
          isPassThroughParentEnabled="true"
        >
          <Image
            ref="artwork"
            iosIgnoreSafeArea="true"
            isUserInteractionEnabled="false"
            :src="cover"
            stretch="aspectFill"
            accessibilityHidden="true"
          />
        </GridLayout>
        <StackLayout
          padding="18 26 24"
          iosIgnoreSafeArea="true"
          backgroundColor="#193D34"
          isPassThroughParentEnabled="true"
        >
          <Label
            isUserInteractionEnabled="false"
            :text="t('NOVA / A STUDIO ORIGINAL')"
            iosIgnoreSafeArea="true"
            color="#D7EDA8"
            fontSize="10"
            textWrap="true"
            letterSpacing="0.16"
          />
          <Label
            isUserInteractionEnabled="false"
            ref="title"
            automationText="scroll-header-title"
            accessibilityHidden="false"
            @accessibilityFocus="audit('focus-title')"
            iosIgnoreSafeArea="true"
            :text="t(album)"
            color="#FFFBEF"
            fontSize="45"
            fontWeight="700"
            textWrap="true"
            marginTop="10"
            accessibilityRole="header"
            accessible="true"
          />
          <Label
            isUserInteractionEnabled="false"
            :text="t('A soundtrack for taking your time.')"
            iosIgnoreSafeArea="true"
            color="#E9EFDF"
            fontSize="13"
            textWrap="true"
            marginTop="10"
          />
        </StackLayout>
      </ScrollHeaderHero>
      <GridLayout
        ref="section"
        isPassThroughParentEnabled="true"
        minHeight="56"
        columns="*,auto"
        padding="12 24"
        backgroundColor="#F4F0E7"
        verticalAlignment="top"
        translateY="320"
        automationText="scroll-header-section"
      >
        <Label
          isUserInteractionEnabled="false"
          :text="t('THE TRACKLIST')"
          color="#193D34"
          fontSize="11"
          textWrap="true"
          marginRight="12"
          letterSpacing="0.12"
          verticalAlignment="middle"
          accessibilityRole="header"
          accessible="true"
        />
        <Label
          col="1"
          text="↓"
          color="#193D34"
          width="44"
          minHeight="44"
          fontSize="20"
          verticalAlignment="middle"
          textAlignment="right"
          accessibilityRole="button"
          accessible="true"
          :accessibilityLabel="t('Jump to a later track')"
          automationText="scroll-header-jump"
          @tap="jump"
        />
      </GridLayout>
      <GridLayout
        ref="toolbar"
        isPassThroughParentEnabled="true"
        minHeight="58"
        columns="*,auto"
        padding="10 24"
        verticalAlignment="top"
        backgroundColor="#193D34"
        automationText="scroll-header-toolbar"
        accessibilityHidden="false"
      >
        <Label
          ref="toolbarTitle"
          isUserInteractionEnabled="false"
          :text="t(album).replace('\n', ' ')"
          color="#FFFBEF"
          fontSize="20"
          textWrap="true"
          marginRight="12"
          automationText="scroll-header-compact-title"
          accessibilityHidden="false"
          @accessibilityFocus="audit('focus-compact-title')"
          accessibilityRole="header"
          accessible="true"
          fontWeight="700"
          verticalAlignment="middle"
        />
        <Label
          col="1"
          text="↑"
          color="#D7EDA8"
          width="44"
          minHeight="44"
          fontSize="20"
          textAlignment="right"
          verticalAlignment="middle"
          accessibilityRole="button"
          accessible="true"
          :accessibilityLabel="t('Back to the cover')"
          automationText="scroll-header-top"
          @tap="top"
        />
      </GridLayout>
      <Label
        v-if="ownMark"
        :text="t(ownMark)"
        horizontalAlignment="center"
        verticalAlignment="top"
        marginTop="64"
        padding="8 16"
        borderRadius="18"
        fontSize="12"
        fontWeight="700"
        color="#10261F"
        backgroundColor="#D7EDA8"
        isUserInteractionEnabled="false"
        automationText="scroll-header-own-mark"
      />
    </ScrollHeaderViewport>
    <Label
      row="1"
      :text="t(refreshStatus)"
      textWrap="true"
      fontSize="11"
      color="#536952"
      padding="6 18"
      automationText="scroll-header-refresh-status"
    />
    <GridLayout row="2" columns="*,*,*,*,auto" padding="8 16" backgroundColor="#E7E8D9">
      <Label
        :text="t('New cover')"
        automationText="scroll-header-cover"
        color="#193D34"
        fontSize="12"
        textWrap="true"
        fontWeight="600"
        padding="10"
        accessibilityRole="button"
        accessible="true"
        textAlignment="center"
        @tap="changeCover"
      />
      <Label
        col="1"
        :text="t('Add a track')"
        automationText="scroll-header-add"
        color="#193D34"
        fontSize="12"
        textWrap="true"
        fontWeight="600"
        padding="10"
        accessibilityRole="button"
        accessible="true"
        textAlignment="center"
        @tap="addTrack"
      />
      <Label
        col="2"
        :text="t('Refresh')"
        automationText="scroll-header-refresh"
        color="#193D34"
        fontSize="12"
        textWrap="true"
        fontWeight="600"
        padding="10"
        accessibilityRole="button"
        accessible="true"
        textAlignment="center"
        @tap="owner?.refresh()"
      />
      <Label
        col="3"
        :text="t(indicators[indicator]!.label)"
        automationText="scroll-header-indicator"
        color="#193D34"
        fontSize="12"
        textWrap="true"
        fontWeight="600"
        padding="10"
        accessibilityRole="button"
        accessible="true"
        textAlignment="center"
        @tap="nextIndicator"
      />
      <Label
        col="4"
        text="ⓘ"
        fontSize="22"
        color="#193D34"
        width="42"
        textAlignment="center"
        accessibilityRole="button"
        accessible="true"
        :accessibilityLabel="t('Show motion details')"
        automationText="scroll-header-details"
        @tap="debug = !debug"
      />
    </GridLayout>
    <StackLayout
      row="3"
      :visibility="debug ? 'visible' : 'collapse'"
      backgroundColor="#E7E8D9"
      padding="0 18 10"
    >
      <Label
        ref="diagnostic"
        accessibilityHidden="true"
        text=""
        color="#536952"
        fontSize="10"
        automationText="scroll-header-diagnostic"
      />
      <Label
        :text="t(status)"
        color="#193D34"
        fontSize="11"
        marginTop="4"
        automationText="scroll-header-status"
      />
    </StackLayout>
    <GridLayout v-if="auditEnabled" row="4" columns="*,*,*,*,*,*,*" minHeight="40">
      <Label
        text="Snapshot"
        fontSize="10"
        textWrap="true"
        padding="4"
        automationText="scroll-header-snapshot"
        @tap="snapshot"
      />
      <Label
        col="1"
        text="Reduce"
        fontSize="10"
        textWrap="true"
        padding="4"
        automationText="scroll-header-reduce"
        @tap="toggleMotion"
      />
      <Label
        col="2"
        text="Short"
        fontSize="10"
        textWrap="true"
        padding="4"
        automationText="scroll-header-short"
        @tap="resetRows(false)"
      />
      <Label
        col="3"
        text="Empty"
        fontSize="10"
        textWrap="true"
        padding="4"
        automationText="scroll-header-empty"
        @tap="resetRows(true)"
      />
      <Label
        col="4"
        text="Reload"
        fontSize="10"
        textWrap="true"
        padding="4"
        automationText="scroll-header-reload"
        @tap="reloadList"
      />
      <Label
        col="5"
        text="Fail next"
        fontSize="10"
        textWrap="true"
        padding="4"
        automationText="scroll-header-fail-refresh"
        @tap="failRefresh = true"
      />
      <Label
        col="6"
        :text="slowRefresh ? 'Fast' : 'Slow'"
        fontSize="10"
        textWrap="true"
        padding="4"
        automationText="scroll-header-slow-refresh"
        @tap="slowRefresh = !slowRefresh"
      />
    </GridLayout>
  </GridLayout>
</template>
