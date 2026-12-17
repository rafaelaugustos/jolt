# Jolt 0.1.0 Web stability checks

December 17, 2026 · Apple M4 Max · macOS 26.6.2 · Node 22.23.3 · esbuild 0.28.2

The stable candidate is a local npm archive. Its SHA-256 is `9274b07ecbe6472671cdf0e2f4a36507b4dd5660b92c55173c29b83a279a8975`. The reference is the published RC.30. See the [API and type checks](2026-12-17-api-compatibility.md) for archive identities and compatibility limits.

## Cost to install and load

The Jolt archive went from 2,475,497 to 1,529,007 bytes compressed (38.2% smaller). It includes NativeScript sources, native helper files and public declarations. Web and compiler implementation sources and source maps stay in the repository. The tradeoff is that a debugger stepping into the npm build shows distributed JavaScript. No recordings ship in this package. Native dependencies installed separately and the contents of an application's bundle have their own costs.

The [complete measurements](2026-12-17-sizes.json) cover 72 runtime entries, 57 applications and three split chunk closures. The three build-tool exports and package metadata are excluded from the runtime count. Sizes below are bytes after minification and gzip. Each row beginning with `./` exports the entry alone. Application rows include the runtime and the named imports the application actually uses. The crop example combines an automatic sheet, pan, pinch, wheel, bindings and haptics.

| Entry or application             |  RC.30 |  0.1.0 | Change |
| -------------------------------- | -----: | -----: | -----: |
| `./web/scroll-sheet`             | 13,631 | 11,093 | -18.6% |
| `./web/gesture-sheet`            | 48,774 | 26,401 | -45.9% |
| `./web/bottom-sheet`             | 57,197 | 32,852 | -42.6% |
| `web-sheet-scroll`               | 23,400 | 21,162 |  -9.6% |
| `web-sheet-gestures`             | 55,385 | 32,763 | -40.8% |
| `web-sheet`                      | 63,771 | 38,949 | -38.9% |
| `web-sheet-crop`                 | 69,647 | 39,875 | -42.7% |
| `web-animate`                    | 10,388 | 11,031 |  +6.2% |
| `web-haptic`                     | 10,862 | 11,377 |  +4.7% |
| `web-compiled-haptic`            | 10,862 |  1,929 | -82.2% |
| `web-composed-gestures`          | 27,821 | 27,767 |  -0.2% |
| `web-compiled-interaction-graph` | 29,441 | 29,495 |  +0.2% |

The compiled haptic row uses the RC.30 dynamic application as its reference. Both use the same immediate cue and static animation. Only the optimized application requires the build plugin. Dynamic calls keep their runtime. The [compiler study](compiler-0.1.0.md) isolates the plugin changes.

The sheet entry goals of 12,000, 35,000 and 42,000 bytes were met. Shared gesture input and value bindings still cost more than the proposed 22,000 bytes for composed gestures and packed graphs. The dynamic animation and haptic paths also grew. The added core code observes removed elements, preserves inline styles on release and carries interrupted playback across engine attachment. Bundles for consumers of these shared paths include that cost. The budgets in this checkout enforce measured sizes rounded up to 100 bytes. They are separate from experimental goals.

### Application builds

Initial gzip bytes on the same sources, RC.30 → candidate. Each build also ran with reporting disabled on the candidate, checking identical JavaScript. No deferred files were emitted for these five cases.

| Application         |      Vite 6.4.6 |      Vite 8.3.4 | webpack 5.112.0 |
| ------------------- | --------------: | --------------: | --------------: |
| `sheet`             | 63,441 → 38,995 | 60,808 → 37,156 | 60,787 → 37,082 |
| `sheet-gestures`    | 55,391 → 32,779 | 52,826 → 31,193 | 52,627 → 31,025 |
| `sheet-scroll`      | 23,018 → 21,139 | 22,297 → 20,191 | 21,998 → 20,102 |
| `sheet-crop`        | 69,298 → 39,911 | 66,179 → 38,002 | 65,860 → 37,956 |
| `composed-gestures` | 27,760 → 27,741 | 26,423 → 26,408 | 26,331 → 26,266 |

## Idle work and removal

In Chromium 156.0.8078.4, [the same probe](../stability/lifetime.mjs) mounted 1,000 elements in one runtime. Each had pan and pinch input, a geometry observation, a bound translation and a 60 ms opacity animation. After settlement, neither package requested frame callbacks during the 300 ms observation window. The probe then removed the nodes together, let observers run and forced garbage collection with the Chrome DevTools Protocol. It left the runtime open and made no further animation calls.

| One batch | Disposed inputs | Core surfaces | Live values | Targets still reachable after final GC |
| --------- | --------------: | ------------: | ----------: | -------------------------------------: |
| RC.30     |           1,000 |         1,000 |           0 |                                  1,000 |
| 0.1.0     |           1,000 |             0 |           0 |                                      0 |

The reference failed the zero-retention assertion. This demonstrates retention in an idle, still-open runtime. It does not establish permanent retention after another animation or explicit disposal. The extended run uses the same runtime for an hour, mounting 50 elements every ten seconds and 1,000 every sixtieth round. It checks observer cleanup, idle frames and surviving weak references. Browser caches, detached elements held by application code and native device memory are outside this test.

The [Web performance lab](../stable-web/README.md) covers frame intervals, CPU samples and pixel movement during a busy thread on a development snapshot. Its timing results cannot be transferred to a different browser or used to infer battery usage. See also [Android evidence and open limitations](2026-12-17-stability-android.md).

## Reproduce

Use the locked dependencies and Playwright Chromium. Set `RC30` and `CANDIDATE` to unpacked npm package roots with their own manifest and `dist` folder. Keep them under the project so build-tool plugins can resolve the same dependencies.

```sh
npm run build
JOLT_SIZE_REPORT=/tmp/jolt-sizes.json npm run size:check
node benchmarks/web-compile/report.mjs "$RC30" --sheets --reference
node benchmarks/web-compile/report.mjs "$CANDIDATE" --sheets
JOLT_SOAK_ROOT="$RC30/dist" npm run stability:check
JOLT_SOAK_ROOT="$CANDIDATE/dist" npm run stability:check
JOLT_SOAK_ROOT="$CANDIDATE/dist" JOLT_SOAK_SECONDS=3600 npm run stability:check
```

For the raw RC.30 budgets, put its original `scripts/check-size.mjs`, the size fixtures and split inputs beside the unpacked reference. Add the crop fixture from this revision. Write the existing `results` object to JSON before the budget comparison. The new compiled haptic fixture has no separate measurement in that version.
