# Portable motion descriptions

The [performance roadmap](https://github.com/rafaelaugustos/jolt/issues/628) moves work to build time when it can and to native code when it can't. Both need motion to be data: a compiler can only resolve what it can read, and native code can only run what crosses the bridge without callbacks. This document defines version 1 of that data, implemented in [`src/core/description.ts`](../src/core/description.ts) ([#630](https://github.com/rafaelaugustos/jolt/issues/630)).

The module is internal for now. The runtimes start consuming it in #631, the curve registry in #632, the compiler in #633 and the native interaction executor in #636. Public exports and guides come with those.

## Shape

A document is JSON with a version and five optional groups:

```json
{
  "version": 1,
  "parameters": { "enterDuration": 220, "height": null },
  "curves": { "enter": { "type": "spring", "duration": 450, "bounce": 0.1 } },
  "motions": {
    "enter": {
      "keyframes": { "opacity": [0, 1], "y": [16, 0] },
      "transition": "enter",
      "stagger": 30
    }
  },
  "sequences": {
    "intro": {
      "steps": [
        { "target": "title", "motion": "enter" },
        { "cue": "ready", "at": "+50" }
      ]
    }
  },
  "interactions": { "sheet": { "inputs": {}, "values": {}, "bindings": [] } }
}
```

`validateDocument(document, { platform })` returns every problem with its path; `assertDocument` throws them together. Targets are never in the data: motions apply to whatever the caller passes, and sequences and interactions name **slots** (`"title"`, `"panel"`) that are bound to views or elements when the description is used.

### Curves

A curve is the serializable form of `Transition`: the same keys (`type`, `duration`, `ease`, `times`, `easeTrack`, `stiffness`, `damping`, `mass`, `bounce`, `velocity`, `acceleration`, `restitution`, and the timing keys), so describing a transition and reading it back is lossless. Two things differ:

- `ease` takes a built-in name, four cubic-bezier control points or `{ samples }`, evenly spaced values from 0 to 1. `cubicBezier()` now remembers its control points and built-in easing functions their names, so both describe exactly. Any other callback is sampled at 65 points.
- An endless repeat is `"infinite"`, because JSON has no `Infinity`.

A curve can be inline, the id of one in `curves`, or a built-in spring name. Ids give a curve an identity separate from the targets that use it, which is what #632 sends to native code once.

### Motions

A motion holds `keyframes` per property, an optional `path`/`orient`, a `transition`, per-property `properties` overrides, `stagger`, `relative`, `layer` and `haptic`. These are the arguments of `animate(target, keyframes, options)` with the per-property transitions moved out of the options object. `describeMotion(keyframes, options)` and `motionArguments(motion)` convert both ways. Named motions in one document (`enter`, `exit`, `pressed`, `released`) are the variants a component chooses between.

Every property is checked against the platforms it plays on. The portable set plays everywhere: `opacity`, `x`, `y`, `scale`, `scaleX`, `scaleY`, `rotate`, `rotateX`, `rotateY`, `backgroundColor`, `borderColor`, `color`, `borderRadius` and `borderWidth`. The four shadow values play on iOS and Web, `elevation` and `translationZ` on Android, and per-side borders, per-corner radii and `shadowColor` on Web. Validation with a `platform` (`ios`, `android` or `web`) rejects the rest, and on iOS and Android a string keyframe must be a color. Units stay those of each platform: points or DIPs on native, CSS pixels on Web, degrees for rotation.

### Parameters

A number anywhere can be `{ "param": "name", "scale", "offset", "min", "max" }`: the parameter times `scale` plus `offset`, then clamped. Every parameter is declared in `parameters` with a default, or `null` when it must be supplied, such as a measured height. `parametersOf` lists what a description still needs; with none it is fully known at build time. `resolveParameters(description, values, defaults)` replaces them. Mavis theme recipes such as `enterDuration * 1.8` or `Math.min(0.2, releaseBounce)` map directly, so a compiler can emit one CSS rule that reads theme custom properties instead of one rule per theme.

### Sequences

Steps play a motion, by name or inline, on a slot at a `SequencePosition` (`300`, `"<"`, `"+50"`, `"-100"`). A `{ "cue": "name" }` step marks a point where the app runs its own code; the callback is attached when the sequence is used, not stored.

### Interactions

An interaction is a small graph:

- **inputs**: `pan` (`x`, `y`, `velocityX`, `velocityY`, `active`, `pointerX`, `pointerY`), `press` (`pressed`), `pinch` (`scale`, `velocity`, `active`), `rotate` (`rotation`, `velocity`, `active`) and `scroll` (`offset`, `velocity`), each on a slot;
- **values**: `drag` follows a pan axis, a pinch scale or a rotation within `bounds` and `rubberband`, optionally starting at the pointer (`start: "pointer"`), and on release projects with decay `friction`, settles on the closest `snap` with a `spring`, or leaves toward `dismiss.to` and emits its event past a distance or speed; `spring` follows another value; `program` computes from other values with the existing `ScalarInstruction` list;
- **bindings**: a value onto a slot's property, through an optional mapping;
- **events**: a value crossing a threshold, a drag value's `release` (with the chosen stop) and `settle`, plus the dismiss events. These are the only things that come back to JavaScript.

References are `input.channel` or a value name. Validation checks every reference, runs each program through `scalarProgram`, and rejects values that depend on themselves. The graphs in [`test/fixtures/descriptions`](../test/fixtures/descriptions) cover drag with snap, press, bottom sheet, swipe-to-dismiss, controlled tabs, a pinch and rotate cropper and a pointer divider.

#636 runs these graphs. `compileInteraction` in `src/core/interaction-graph.ts` packs an interaction into a numeric program that three line-for-line ports of one executor read: `src/core/interaction-core.ts` on the Web, `JoltInteractionCore.h` on iOS and `InteractionCore.java` on Android. The native executors share the live spring clock and its view bindings, so inputs, release rules and bindings run on the display link or Choreographer and only declared events reach JavaScript. `benchmarks/interaction-graph-tests` replays the fixture graphs through all three ports and compares every frame. #671 added program format 2: app-set targets (`to`), release and settle events, pinch, rotate and pointer inputs; [`interaction-program.md`](./interaction-program.md) documents the layout and the executor calls for other ports. The [interaction graphs guide](../docs/guide/interaction-graphs.md) documents `interaction()` from `@rafaelaugusto/jolt/interaction` and `@rafaelaugusto/jolt/web/interaction`.

## What stays imperative

| Callback                                                                                              | Why it stays code                               | What the description carries instead                   |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| `sequence`/`timeline` callback steps, timeline cue `effect`                                           | Arbitrary app work at a point in time           | A named cue step                                       |
| `motionBehaviors` `run`, `when`                                                                       | Async orchestration with checkpoints and guards | Nothing yet; only priority, blocks and equal are data  |
| `animateLayout(target, change)`                                                                       | `change` mutates the view tree that is measured | Nothing; the resulting FLIP motion is a curve          |
| `drag` `onStart`/`onMove`/`onRelease`/`onCancel`, `canBegin` on navigation, modals and shared entries | App decisions during a gesture                  | Thresholds as data (`dismiss`), events back to the app |
| Web `property` `read`/`write`/`encode`/`decode`                                                       | Writes to arbitrary targets each frame          | Nothing; custom renderers keep their callback          |
| `value.subscribe` repainting text, canvas or SVG                                                      | Per-frame consumer outside the view tree        | Nothing; the driving value can still be described      |
| `reorder` `items()`, `listChanges` `key()`                                                            | Read app collections                            | Nothing                                                |
| Easing callbacks                                                                                      | Code, not data                                  | Sampled into `{ samples }`                             |

`canBegin` remains a hook passed when an interaction is bound. A description can't hold it, but most uses in Mavis compare distances or velocities that `dismiss` already expresses.

## Mavis today

A lexical scan of mavis-ui `f1950616` (`packages/*/src`, tests excluded) found 211 calls into Jolt from 94 files: 55 in `packages/nativescript`, 34 in `packages/web`, 5 in `packages/desktop`. Web goes through one shared `createWebRuntime(document)` in `packages/web/src/motion-context.ts`; native imports functions directly.

| API                                                    |   Calls | Literal arguments | Runtime arguments | No arguments |
| ------------------------------------------------------ | ------: | ----------------: | ----------------: | -----------: |
| `animate`                                              |      63 |                 1 |                62 |            0 |
| `set`                                                  |      22 |                 9 |                13 |            0 |
| `stop`                                                 |      12 |                 0 |                 3 |            9 |
| `motionValue`                                          |       8 |                 3 |                 5 |            0 |
| `drag`                                                 |       6 |                 0 |                 5 |            1 |
| `sharedLayout`                                         |       5 |                 2 |                 2 |            1 |
| `animateSize`, `animateLayout`, `onKeyboard`, `haptic` |      17 |                 0 |                17 |            0 |
| 46 other APIs, one to three calls each                 |      78 |                 1 |                63 |           14 |
| **Total**                                              | **211** |            **16** |           **170** |       **25** |

Almost every call counts as runtime because Mavis already writes motion as data in `packages/core/src/*motion.ts`, computed from `MotionTheme` tokens (`componentMotion(theme, kind)`, `motionRecipe(theme, 'enter')`, `pressMotion(theme)`). Those recipes become documents with parameters, and most remaining conditionals (`entering ? A : B`, `state === 'press' ? pressed : released`) become a choice between named motions. What falls outside is the imperative list above: `subscribe` for animated numbers and `ChartPlot`, gesture callbacks in `MDialog`, `MToast` and `shared-entry`, FLIP `animateLayout` on all three platforms, `canBegin` predicates, measured values for tab indicators (parameters), and `reorder`/`listChanges` key callbacks. Defensive copies of recipe arrays in `segmented.ts`, `MTabs.ts` and `selection-indicator.ts` go away once recipes are documents.

## Open questions

- Whether `drag()` on native moves to the `GestureSession` path when it becomes a graph; today it handles each pan event in JavaScript while `gestures()` does not.
- How far state machines go: `motionStates` definitions are already data and could become a sixth group.
- Whether Web-only CSS units (`'50%'`, `'2rem'`) need a portable equivalent or stay Web strings.
