# Web core impacts and composed input

Jolt [#701](https://github.com/rafaelaugustos/jolt/issues/701) and [#702](https://github.com/rafaelaugustos/jolt/issues/702). The candidate includes [#703](https://github.com/rafaelaugustos/jolt/pull/703). Baseline `18a8ecf8` is 0.1.0-rc.29. The candidate comes from a local tarball and has no release tag.

## Production consumer

Values are gzip bytes. Initial includes the entry and recursive static imports. Total adds every remaining JS chunk once, including optional features. In both columns the JS is concatenated before level 9 gzip. A browser can compress and cache chunks separately. These figures measure reachable code. They cannot predict load time.

| Vite 6.4.5 entry             | Before initial | Now initial | Before total | Now total |
| ---------------------------- | -------------: | ----------: | -----------: | --------: |
| Refuse and request an impact |         39,485 |      10,796 |       39,485 |    10,796 |
| Bound pan, pinch and wheel   |         52,508 |      27,760 |       52,508 |    27,760 |
| MTimePicker + haptic         |         89,085 |      62,244 |      130,673 |   131,530 |
| MImageCropper + gestures     |         99,205 |      77,640 |      114,032 |   118,550 |
| MScheduler + gestures        |        101,439 |      79,849 |      116,326 |   120,833 |

Mavis Web and core are the published 0.1.0-rc.26 packages. Without the extra named function the candidate starts at 61,444, 60,300 and 62,537 bytes respectively. The Mavis probes retain the existing component implementations. The additional impact costs 800 initial bytes. Composed input adds about 17.3 kB. Consumers that later load the full engine also ship core value playback and input ownership, which increases total JS. A build retaining every export of `/web/gestures` includes drag and other engine features as well. Its gzip ceiling rises from 52,600 to 58,900 bytes. Shared gesture controller costs raise the gesture sheet, zoom and related entry budgets by 500–600 bytes. Unique contact IDs also add a small shared cost to press, drag and framework builds. The wheel listener is injected only by the public composed input function.

## Vite 8.3.4 cross-check

| Entry                        | Before initial | Now initial | Before total | Now total |
| ---------------------------- | -------------: | ----------: | -----------: | --------: |
| Refuse and request an impact |         39,589 |      10,914 |       39,589 |    10,914 |
| Bound pan, pinch and wheel   |         52,670 |      27,924 |       52,670 |    27,924 |
| MTimePicker + haptic         |         91,831 |      91,563 |      126,786 |   127,393 |
| MImageCropper + gestures     |        102,052 |     103,877 |      117,390 |   120,828 |
| MScheduler + gestures        |        104,287 |     106,126 |      119,632 |   123,100 |

The two small entries exclude `web/engine` and `web/runtime` on both Vite versions. Vite 8 already includes them for all three Mavis controls even without the extra named import. The two gesture probes grow by about 1.8 kB initially in that configuration.

In a separate Vite 8 experiment, resolve the dynamic layout import only from `MButton.js` and `field-size.js` to a local module containing `export { animateSize } from '@rafaelaugusto/jolt/web/layout'`. This keeps the actual function and moves its engine out of all three initial graphs. The three rows then measure 63,488 / 127,493, 79,327 / 120,370 and 81,521 / 122,576 initial / total. Changing only the button leaves MTimePicker at 91,575 initial. The experiment uses a temporary consumer. Mavis [#543](https://github.com/getcortexlabs/mavis-ui/issues/543) tracks the follow-up.

## Reproduction and behavior

1. Use Node 22.23.3. Build both revisions with the same lockfile dependencies. Put the baseline build and then the extracted candidate from `npm pack` at the consumer's `node_modules/@rafaelaugusto/jolt`. Use the package exports without aliases.
2. Build `benchmarks/size/fixtures/web-haptic.js` and `web-composed-gestures.js` separately as the consumer's `light.js`. Use the Vite JS API with no config or plugins, target es2022, esbuild minification, write false, and externalize Vue and @vue/runtime-core. Walk static imports depth first starting at the entry and append unvisited chunks in output order for total. Inspect rendered modules in each static graph.
3. For each Mavis probe use the following entry with the component and matching function from the tables. Omit the function import and assignment to measure the control alone.

```js
import { MImageCropper } from '@getcortexlabs/mavis-web'
import { createMavisServices } from '@getcortexlabs/mavis-web/services'
import { gestures } from '@rafaelaugusto/jolt/web/gestures'

window.component = MImageCropper
window.services = createMavisServices({ motion: [] })
window.feature = gestures
```

4. Run `npm run size:check` for separate esbuild budgets and `npm test` for static import and tree-shaking guards. Run `npm run web:core:test -- cues-gestures` in Chromium, Firefox and WebKit. The two-contact sheet case uses trusted Chromium CDP input. The other cases include a fresh visual with and without reduced motion, activation, missing or blocked vibration, engine adoption during a contact and a spring, interruption, a parent drag on the next mouse press, wheel limits, resize, disabled input, detachment and scope disposal. A hundred idle controllers share a window blur/resize listener pair and register no global pointermove listeners.
5. Open `/cues` on the `npm run web:core` server. The [Chromium recording](https://media.rafaelaugusto.dev/jolt/web-core-gestures.mp4) uses real browser playback with automated input. A browser request cannot verify physical vibration. Native impact and multi-touch APIs are unchanged. Timed animation cues still require the full Web engine. A trackpad must send a matching cancelable wheel event for wheel zoom.
