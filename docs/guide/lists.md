# List rows

Available in **0.1.0-rc.16**. See [motion contracts](./motion-contracts) for gesture/velocity and SwiftUI additions, and [collections and scroll](./collections-scroll) for continuous handoff, CollectionView and horizontal/RTL reorder.

RC.15 (Beta): see [combined values, native scroll, layout exits and keyed lists](./values-scroll-lists) for the additions and platform limits.

Play an entrance on each row of a `ListView` as it scrolls into view:

<Clip name="lists-android" caption="Rows fading in as the list scrolls, on Android." />

```ts
import { animateItems } from '@rafaelaugusto/jolt'

const unlink = animateItems(listView, 'fadeInUp')
```

Every row that the list hands out plays the animation, with the same keyframes, presets and transitions as [`animate()`](./animating). A row that is not on screen yet takes its first keyframe right away and plays once the list lays it out, so nothing flashes at full opacity first.

```ts
animateItems(listView, { opacity: [0, 1], x: [-16, 0] }, { duration: 250 })
animateItems(listView, 'popIn', 'bouncy')
```

Each row animates by itself when it appears, so `stagger` has nothing to space out and is rejected.

## Recycled rows

Lists reuse a handful of row views while you scroll. When a row is reused for another item, Jolt stops whatever it was still playing and starts the entrance again from the first keyframe. The rest of the row's animations, started by your own code, are left alone.

With `once`, each data item animates only the first time it shows up. A row reused for an item that was already shown settles at the end values instead:

```ts
animateItems(listView, 'fadeInUp', { once: true })
```

Items are tracked by identity: an object counts as the same item while you keep the same reference, and a primitive item is remembered by its index. Replacing the items with new objects animates them again.

## Which lists

The target is the core `ListView`, or anything that notifies `itemLoading` with the row's `index` and `view` and lists its realized rows through `eachChildView`, which is the contract of the community CollectionView as well. Sectioned lists report the section with the index. Wrapped targets such as a NativeScript-Vue template ref work the same way as with `animate()`.

## Cleanup

The return value is an idempotent cleanup function:

```ts
unlink() // stop listening and settle every row at its end values
```

Unloading the list removes the effect too, so a cached page needs a new call when it comes back. Rows are stopped at the values they are showing, then moved to the end values the animation would have reached, so no row stays half-faded. End values that depend on the view, such as `null` keyframes, relative animations and motion paths, are left where they stopped.

[Complete native recipes](recipes.md)

Individual rows also release their entrance owner on unload and settle its properties. The binding does not retain off-screen native cells until the whole list unloads.

## Views entering a ScrollView {#viewport-enter}

Cards, sections and timeline entries inside a plain `ScrollView` are not list rows. `viewportEnter()` plays an entrance when each one scrolls into sight:

```ts
import { viewportEnter } from '@rafaelaugusto/jolt'

const entrance = viewportEnter(cards, 'fadeInUp', {
  amount: 0.3,
  transition: { type: 'spring', duration: 620, stagger: 70 },
})
```

<Clip name="viewport-enter-ios" caption="iPhone 17 Pro simulator, iOS 26.2: cards enter as the demo scrolls the ScrollView programmatically and replay on the way back with once: false. No finger is involved." />

<Clip name="viewport-enter-android" caption="Android 16 (API 36) emulator: the same cards entering under real ADB swipes and replaying on the way back with once: false. Original speed." />

The targets are views or refs. The animation is keyframes or a preset, `fadeInUp` when omitted.

`stagger` spaces the targets that enter in the same pass, in their order in the list you passed. A target that scrolls in alone starts at once, however far down the list it is, and `from` counts within the pass. The targets already visible when the entrance starts form the first pass and stagger among themselves. Since 0.1.0-rc.20, the Web `viewportEnter()` follows the same rule, with each `IntersectionObserver` callback as a pass.

<Clip name="web-viewport-arrival-chromium" caption="Chromium 156 on macOS arm64, real mouse-wheel scrolling in the Web lifecycle lab: the two cards visible at start stagger, cards that scroll in alone start at once, and three tiles that arrive together follow one another by 160 ms. Original speed; wheel input, not touch." />

| Option       | Default                       | Meaning                                                                                                  |
| ------------ | ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| `root`       | nearest `ScrollView` ancestor | the scrolling ancestor to observe                                                                        |
| `once`       | `true`                        | play only the first time; `false` replays after the target has left completely and returns               |
| `amount`     | `'some'`                      | share of the target that must be inside: 0 to 1, `'some'` or `'all'`                                     |
| `margin`     | `0`                           | DIPs added to the root's box, as one number or `{ top, right, bottom, left }`; negative values shrink it |
| `transition` | none                          | the options or spring name `animate()` takes                                                             |
| `disabled`   | `false`                       | start without observing                                                                                  |

Both axes count, so a horizontal `ScrollView` works the same way. A target larger than the root is measured against the root's area.

Visibility comes from the root's scroll events and from layout changes of the target and its ancestors. Positions are measured once after a layout change and compared with the scroll offset from then on, so there is no timer and no per-frame work while nothing moves. A target that leaves in the middle of its entrance settles at the end values.

Unloading a target releases its listeners, and loading it again observes it again. Call `refresh()` after moving a target to another parent, or after a transform changed its position without a layout. The handle also reports and controls the observer:

```ts
entrance.pending
entrance.completed
entrance.update({ disabled: true })
entrance.refresh()
entrance.dispose()
```

`pending` counts the entrances playing now and `completed` the targets that finished theirs. Disabling settles what is playing and counts the visible targets as entered.

With reduced motion the transforms jump to their final values, so nothing travels; opacity keeps its timing, as in `animate()`.

A motion scope owns it like its other helpers. Suspension stops observing and settles what is playing, resume measures again, and disposing the scope disposes the entrance:

```ts
const scope = motionScope()
scope.viewportEnter(cards, 'fadeInUp', { once: false })
```

Recycled `ListView` rows keep using `animateItems()`. Units are DIPs; the Web `viewportEnter()` takes CSS margins and observes elements with `IntersectionObserver`.
