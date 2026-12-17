# Bottom sheet

`bottomSheet()` combines native dragging, scroll handoff, springs, a backdrop and keyboard following in an optional in-page recipe. Import it from `@rafaelaugusto/jolt/bottom-sheet`; it does not add a sheet to the core entry point.

Available since **0.1.0-beta.17**, in the core package. After [installing or upgrading](./install), rebuild the native app to include the native contact callbacks. No optional native-property plugin is needed.

Place a `GestureSurface` directly inside a full-size, single-cell `GridLayout`. Put a separate handle and a vertical NativeScript `ScrollView` inside the panel. The backdrop is a sibling behind it. The application owns these views and their appearance.

```ts
import { bottomSheet } from '@rafaelaugusto/jolt/bottom-sheet'
import { motionScope } from '@rafaelaugusto/jolt'

const scope = motionScope()
const sheet = scope.add(
  bottomSheet(panel, {
    handle,
    scrollView: results,
    snap: ['content', '50%', '90%'],
    backdrop,
    returnFocus: openButton,
    keyboard: 'follow',
  }),
)

sheet.open('50%')
sheet.expand() // Next larger resolved stop
sheet.collapse() // Next smaller stop, then dismiss
sheet.dismiss()
// On component destruction:
scope.dispose()
```

The handle is a separate accessible view, so making it actionable does not collapse the sheet's children into one screen-reader element. `GestureSurface` is also exported from the bottom-sheet entry point.

## Drag, scroll and moving stops

Snap points are positive DIP heights, percentages up to `100%`, or `content`. Percentages use the host's usable height after safe areas and keyboard overlap. `content` measures `scrollView.content` plus the panel's non-scroll area. Without a ScrollView, supply an intrinsically sized `content` view containing the desired sheet content.

Layout changes remeasure the stops. Growing content, resizing the host or rotating the window retargets the selected logical stop without restarting the native spring from a new position. The viewport is sized for the largest stop, so the last rows remain reachable when fully expanded. `sheet.remeasure()` is also available for application-driven changes.

Dragging upward inside the list first expands the panel, then scrolls its contents in the same contact. Dragging downward first returns the list to its top, then moves the panel. A touch interrupts a fling immediately; releasing that touch without a pan still selects a stop. The native gesture coordinator handles movement and scroll consumption. The panel and backdrop use native motion-value bindings. JavaScript handles layout/keyboard events and observes closing briefly to hide the views after settling.

<Clip name="bottom-sheet-ios" caption="Real XCTest input on an iOS 26 simulator: content growth, drag-to-scroll handoff, a focused field following the software keyboard, and dismissal. This is a simulator recording, not physical-device or screen-reader performance evidence." />

<Clip name="bottom-sheet-android" caption="Real OS input on an Android emulator: expanding before scrolling, returning the list to its top before moving the panel, content growth, keyboard following and back dismissal." />

## Closing from the lowest stop {#drag-dismiss}

With `snap: ['90%', '35%']` and `dragDismiss: 'lowest'`, a fast pull from 90% can collapse the panel to 35%. Only a new drag starting there can close it. The default, `'any'`, lets a drag close from any stop.

Jolt compares the selected stop with the smallest measured height when contact starts. A DIP height, a percentage and `'content'` can change order after a resize. Equal minimum heights all qualify. A new measurement updates the destinations and the next contact gets a fresh decision. A collapse reports the new point with cause `'drag'` and never requests a close.

This option leaves back, the backdrop, accessibility actions and explicit calls unchanged. `dismissible: false` still prevents user dismissal and allows movement between stops. Reduced motion, interruption, pause and disposal follow the normal sheet lifecycle. [Web sheets](./web-native-scrolling#sheet) use CSS pixels in place of DIPs.

<Clip name="sheet-lowest-ios" caption="iOS 27 simulator with XCTest. The first pull collapses the panel, the second closes it. After reopening, the Close button works at 90%." />

<Clip name="sheet-lowest-android" caption="Android 16 emulator with automated touch input. Two pulls collapse and close the panel. Android Back then closes it from 90%." />

## Keyboard and dismissal

`keyboard: 'follow'` is the default. While the keyboard is visible, the sheet temporarily fills the usable space above it, keeps the focused field visible and retains the chosen snap. When the keyboard hides, the selected snap is restored. If Android has already resized the host, its keyboard space is not subtracted again. Use `'none'` when the application manages this itself.

The backdrop, a downward release, Android back and the native Dismiss accessibility action can close the sheet. Set `dismissible: false` to disable those user dismissal paths; an explicit `sheet.dismiss()` still works. An interrupted close does not call `onDismiss` or restore focus prematurely.

Since **0.1.0-rc.4**, safe-area insets come from the host, in DIPs. Core already lays the host's children out inside those insets, so the panel starts at the host's inset top and the usable height excludes both insets. Under a home indicator the panel extends to the window edge while its content stays above the indicator; while the keyboard covers that edge, the panel ends at the keyboard instead. `safeArea: { top, bottom }` overrides the measured insets when the surrounding layout already accounts for them; a top override can only add to the host's placement. Keep the overlay host in the same window as the panel and keyboard.

<Clip name="bottom-sheet-safe-area-ios" caption="Real XCTest input on an iPhone 17 Pro simulator (iOS 26.0) with a full-window host: the content snap ends at the window edge with its rows above the home indicator, the full snap starts below the status bar, and the panel follows the keyboard. Simulator recording, not physical-device evidence." />

## Android predictive back {#android-predictive-back}

**Since 0.1.0-rc.19.** On Android 14 (API 34) and later, a dismissible sheet follows the system back gesture before it commits. The app opts in to predictive back in its manifest and must be rebuilt with this version's native code:

```xml
<application android:enableOnBackInvokedCallback="true">
```

The preview is on by default wherever the manifest opts in: `predictiveBack` needs no value, and `false` keeps back as a single dismissal.

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  predictiveBack: { distance: 72 }, // DIPs. The default, `true`, uses 56.
})
```

<Clip name="bottom-sheet-predictive-back-android" caption="Android 16 (API 36) emulator: a back swipe moves the sheet toward dismissal and the backdrop follows, cancelling springs the panel back to the 50% snap, and a second swipe commits. Injected system gestures, original speed." />

Back progress moves the panel toward its dismissed position by at most `distance`, and never past the travel left to the closed position. The backdrop fades by the same share of that travel. Each back event is applied natively, without a JavaScript call per sample. Cancelling the gesture springs the panel back to the snap point it was on, with the sheet's spring. Committing continues the normal dismissal from the previewed position: `onChange(null)`, then a single `onDismiss()` once the panel settles, both with the cause `'back'`. `onBack` can still [refuse the back](#change-cause).

Back dismisses the sheet in one step, as before, when there is nothing to preview:

- below API 34, without the manifest opt-in or without this version's native code;
- under Reduce Motion, including an animator duration scale of zero;
- when the system reports no progress, such as a back key press;
- when the gesture starts while the panel is being dragged or is still settling;
- with `predictiveBack: false`.

`dismissible: false` installs no back callback: there is no preview, the sheet is not dismissed and back is handled by the page, as before. While the keyboard is visible the callback is disabled, so the first back closes the keyboard. A paused sheet shows no preview either.

On API 34 and later the open sheet answers back through the activity's `OnBackPressedDispatcher`, ahead of callbacks registered before it opened. One back dismisses only the most recently opened sheet. A back that showed a preview is committed by the sheet, and `activityBackPressedEvent` listeners are not notified for it. A back with nothing to preview is passed on to the previous handler, so those listeners run as before.

The Web [`bottomSheet`](./web-platforms#sheet) has no equivalent. Browsers report a back navigation after it has happened and do not expose the progress of the system gesture to the page. [`predictiveBack()`](./predictive-back) remains the API for surfaces the application owns.

## Change causes and refusing back {#change-cause}

**Since 0.1.0-rc.20.** `onChange(point, cause)` and `onDismiss(cause)` receive what moved or closed the sheet, so a previewed back can be told from a drag:

| `cause`           | Native                                                                     |
| ----------------- | -------------------------------------------------------------------------- |
| `'drag'`          | Releasing a drag, or a touch that catches a closing panel                  |
| `'backdrop'`      | Tapping the backdrop                                                       |
| `'back'`          | Android back: a committed preview, the back key or three-button navigation |
| `'accessibility'` | The handle's Expand, Collapse and Dismiss actions                          |
| `'program'`       | `open`, `snapTo`, `expand`, `collapse` or `dismiss`                        |

`onDismiss` receives the cause that started the close it completes; a `dismiss()` call during that close does not replace it. The cause is an extra trailing argument, so callbacks without parameters or with `point` alone keep working in TypeScript and JavaScript. `SheetChangeCause` is exported from `@rafaelaugusto/jolt/bottom-sheet`.

`onBack` runs before back dismisses an open, dismissible sheet. Return `false` to keep it open, for example while a form or the application's router claims back:

```ts
const sheet = bottomSheet(panel, {
  backdrop,
  onBack: () => !draft.hasChanges, // false keeps the sheet open
  onDismiss: (cause) => console.log('closed by', cause),
})
```

- With a preview, `onBack` runs once, as the gesture commits. If it returns `false`, the panel springs back from the previewed position to its snap with the sheet's spring, the backdrop follows, and neither `onChange` nor `onDismiss` runs. A cancelled gesture does not call it.
- Without a preview (the back key, three-button navigation, below API 34, Reduce Motion or `predictiveBack: false`), `onBack` runs when back arrives. If it returns `false`, the sheet consumes that back and stays where it is: `activityBackPressedEvent` listeners and earlier handlers are not notified, so a refused back does not also leave the page.
- Any other return value, including `undefined`, dismisses with the cause `'back'`. If `onBack` throws, the error is written to `Trace` and the sheet dismisses, so back is never stuck.

`onBack` is not called for a closed or nondismissible sheet, nor for the back that hides the keyboard. iOS has no system back, so it never runs there.

<Clip name="bottom-sheet-back-reason-android" caption="Android 16 (API 36) emulator: with Hold back on, onBack returns false and the previewed panel springs back to the 50% snap; with it off, the same back commits and reports 'back'; a drag down then reports 'drag'. Injected system back gestures and adb touch input, original speed. Not a physical device." />

The Web [`bottomSheet`](./web-platforms#sheet) reports the same causes. Escape on the handle reports `'back'`, and ArrowUp, ArrowDown, Home and End on the handle report `'accessibility'`. It has no `onBack`: a browser does not let a page refuse a back navigation before it happens, and there is no system gesture to preview. To keep the sheet open on Escape, call `preventDefault()` from a capturing `keydown` listener on an ancestor of the handle; the sheet ignores a key whose default was prevented.

The SwiftUI [`JoltSheetModel`](./swiftui-geometry#in-app-snap-panels) takes `onChange: { point, cause in }` with `JoltSheetCause` and the same five cases. Its handle button, accessibility actions and macOS arrow commands report `.accessibility`, and macOS Escape reports `.back`. The one-parameter `onChange` still compiles. It has no `onDismiss`, and no `onBack` because iOS has no system back.

## Accessibility and ownership

Since **0.1.0-rc.4** the handle receives native custom actions: Expand where a larger stop exists, Collapse where a smaller one exists, and Dismiss when the sheet is dismissible, so a single-snap sheet offers only Dismiss and the set follows the selected stop. Existing custom actions are preserved. Localize them with `accessibility: { label, expand, collapse, dismiss, value }`, where `value(point)` formats the spoken value for each stop and for `null` when closed ([accessibility text](./accessibility-text) lists the defaults on every platform); without it the stop name is spoken, and nothing for a single stop; native back is only intercepted while the sheet is open and loaded. `returnFocus` identifies the opener to focus after a completed dismissal. Without it, the recipe captures the current native focus. Reduced Motion follows Jolt's configuration and the platform preference.

The controller provides `isOpen`, `snapPoint`, `visibleHeight`, `paused` and `disposed`, plus `open`, `snapTo`, `expand`, `collapse`, `dismiss`, `remeasure`, `pause`, `play` and `dispose`. `onChange(point, cause)` reports the selected snap, or `null` on a close request, with [its cause](#change-cause); `onDismiss(cause)` waits for completion.

Unloading releases the native gesture session, bindings and keyboard subscription; reloading reattaches to the same views. For a content snap, the measured content is aligned to the top so a short list retains its intrinsic height. Disposal restores that alignment and the other layout/accessibility properties the recipe owns. Do not simultaneously animate its panel Y or backdrop opacity with another owner.

The first version supports an in-page panel and the core vertical `ScrollView`. Native modal presentation, virtualized list plugins and scroll handoff across windows need separate adapters. Native checks exercise custom actions and focus handling; a full VoiceOver/TalkBack navigation audit on physical devices is separate from these simulator recordings.

[Complete native recipes](recipes.md)
