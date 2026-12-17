# Web performance lab

The [guide](../../docs/guide/performance-lab.md) has the short version. This directory contains two separate experiments. One samples main-thread work in Chromium. The other inspects pixels while JavaScript is blocked in Chromium, WebKit and Firefox. Neither script runs in the documentation site or ships with the npm package.

## Recorded samples

The measured candidate was a working tree based on `0cbefddb`, after automatic detachment cleanup and geometry tracking and before the final changes to inline style restoration, layer baselines, partial cancellation and cleanup order. The scroll fixture compiled at 17:48 UTC (SHA-256 `464676766a42f36a9e4ea176d75c660e00b845bfa7b2e9b32e93bfc8c1fd3a66`). The Jolt animation entry compiled at 17:59 UTC (`a9c2c6b3b7a3547943680261edacb7d48522967b1bf029e8e82a66918b977cb1`). This intermediate revision has no independent Git tag. The procedure can be repeated on the released checkout, but its hashes and measurements can differ. Rebuilding the later animation entry gave 11,284 bytes gzip. Timings below apply only to the recorded snapshot.

The [December 17 tables](./results.md) come from the [candidate animation trials](./stable-animate.ndjson) and [candidate scroll trials](./stable-scroll.ndjson). The [RC.30 animation trials](./rc30-animate.ndjson) use the same drivers with the tagged package manifest. Each file contains environment metadata, individual trials and a completion record. The scroll file also reports browser versions. The candidate and baseline ran in separate batches on a shared host. The one-minute load average rose from 13.9 to 65.9 during the RC.30 batch. Even the identical WAAPI control took 55.5 ms to first change at 1,000 targets in that batch versus 30.9 ms in the candidate batch. Compare byte counts across versions and keep timing comparisons within a batch.

The candidate adds 548 gzip bytes to the Jolt source fixture relative to RC.30. One change is automatic cleanup of removed targets through [mount observation](../../src/web/mounts.ts). The difference includes every change to the bundled entry. For a separate teardown test see the [lifetime probe](../stability/lifetime.mjs).

Generate the same comparison and baseline tables from a checkout without launching a browser.

```sh
node benchmarks/stable-web/report.mjs benchmarks/stable-web/stable-animate.ndjson benchmarks/stable-web/stable-scroll.ndjson
node benchmarks/stable-web/report.mjs benchmarks/stable-web/rc30-animate.ndjson
```

## Reproduce

Use a checkout with the root development dependencies installed. The December 2026 run used Node 22.23.3, Playwright 1.64.1, esbuild 0.28.2 and FFmpeg 9.1 on macOS (Apple M4 Max, 64 GiB). Install the three matching Playwright browsers and put FFmpeg on PATH. The following shell commands use a fresh temporary directory for the comparison packages and artifacts. Only the benchmark process imports the additional libraries.

```sh
lab=$(mktemp -d)
cp benchmarks/size/references/package*.json "$lab/"
npm ci --prefix "$lab" --ignore-scripts --no-audit --no-fund
npm install --prefix "$lab" --ignore-scripts --no-audit --no-fund --no-save --package-lock=false animejs@4.2.2
export REFERENCES="$lab/node_modules"
node --test benchmarks/stable-web/verify.mjs
node benchmarks/stable-web/animate.mjs "$lab/animate.ndjson"
node benchmarks/stable-web/scroll.mjs "$lab/scroll.ndjson"
node benchmarks/stable-web/report.mjs "$lab/animate.ndjson" "$lab/scroll.ndjson"
```

Run the probes serially with a quiet host and fixed power settings. A new context per trial isolates DOM, timers and library state. A browser process can still reuse code and system caches. Three rounds are the default. Increase `RUNS` for longer experiments and use `BROWSERS=chromium,webkit` to select a scroll subset. Files must be new. A partial file has no end marker and the report rejects an incomplete or duplicate trial matrix.

To compare another revision with the same driver, include its package manifest so the bundler applies its `sideEffects` declarations. After the commands above run the following in the same shell.

```sh
rev=$(git rev-parse v0.1.0-rc.30^{commit})
mkdir "$lab/base"
git archive "$rev" package.json src benchmarks/native-scrolling | tar -x -C "$lab/base"
JOLT_SOURCE="$lab/base" JOLT_REVISION="$rev" node benchmarks/stable-web/animate.mjs "$lab/base.ndjson"
node benchmarks/stable-web/report.mjs "$lab/base.ndjson"
```

Pass `--fingerprint` in place of the output file to either browser driver to rebuild and print hashes without starting a browser. A `+local` suffix records a checkout with changes after the named base commit. Compare its hashes with the first line of the sample file before reusing results.

## Linear translation

Each production-mode ES2022 IIFE exposes a single playback function. esbuild minifies each entry separately from source. SHA-256, minified bytes, gzip level 9 and Brotli default bytes include that function and the libraries it imports. CSS includes the keyframes and their script installer. All entries exclude the harness, transport, polyfills, framework rendering, the npm archive and third-party license files. The published package can transform diagnostics and use other chunk boundaries. Use the repository’s consumer budgets for a shipping bundle.

The browser translates 1, 10, 100, 500 or 1,000 visible 12 px squares by 120 CSS px over 600 ms with linear easing. No explicit layer hints. The final case opens one real dialog, then after a 120 ms timer filters 10,000 records, sorts the matches and replaces 1,000 table rows. That cost includes layout in later tasks. It exercises one contention pattern in a synthetic page. It does not mount a Mavis application. The driver rotates entry and workload order, verifies the first change and checks every final transform within 0.5 px. All methods target plain DOM nodes. React Spring and VueUse Motion need a separate mounted-framework protocol to compare their integration costs.

The Markdown report uses medians across trials except where indicated. Times are in milliseconds.

- **Eval** measures synchronous evaluation of an in-memory bundle including setup. **Dispatch** runs from the Playwright click timestamp to handler entry. **Schedule** covers the synchronous call only. Libraries can defer the rest of setup.
- **First** runs from the click timestamp to the first animation-frame probe that observes at least 0.5 px of translation on the first target. A computed style read can flush work. The value includes sampling delay and cannot establish physical input latency or display presentation.
- **p95 and p99** pool intervals between successive probe callbacks during the first 600 ms and take nearest ranks. The wait for the first callback is stored separately. **Long / all** counts intervals over 1.5 times the page's idle cadence, sampled over 12 frames before importing the driver. Callback gaps cannot count dropped compositor frames. A small number of tail samples can dominate p99.
- **Thread** and **Tasks** are Chromium DevTools Performance deltas for `ThreadTime` and `TaskDuration` from before the click through the endpoint checks. These include the harness, style checks and table work. Neither measures total browser CPU, GPU work or battery use.
- **RAF** counts page animation-frame callbacks from driver evaluation through 200 ms after nominal playback. **Idle RAF** counts a separate 250 ms window immediately afterwards. The probe uses the original API so its own callbacks are excluded. A library may shut its ticker down later.
- **Active KiB** and **Post-GC KiB** are V8 used-heap deltas from the pre-import, post-GC fixture. The first sample is requested 250 ms after the click returns. The second follows the idle window and another forced GC. The runtime, page and elements remain mounted. Neither number measures peak memory or proves a leak.

## Busy main thread

The harness bundles the [native scrolling scenarios](../native-scrolling/page.ts) and loads their [markup](../native-scrolling/index.html) in memory. The sheet expands 160 → 560 px, the carousel moves 300 px and the header contracts 200 → 64 px. Each call gets two animation frames before the page spins synchronously for 50, 100, 300, 500 or 1,000 ms. The experiment measures **programmatic starts**. A direct pointer drag also needs input handlers. See the [separate touch and wheel experiments](../results/2026-12-14-native-scrolling.md).

The sheet requests scroll or gestures explicitly. A scroll sheet can move with scroll snapping even if the backdrop needs script. The header requests automatic execution or the scheduler. On browsers without scroll timelines, both header variants can report the scheduler. The carousel uses native scrolling or a programmed transform after releasing its drag controller. Its gesture control can therefore move while a live drag would wait.

Playwright captures a 440 × 680 viewport at device scale 1. FFmpeg extracts a reference stripe and a scene stripe from each frame. We require valid endpoints within 3 px before and after the task and count unreadable frames separately. Frame timestamps are compared to the page's time origin plus the high-resolution clock. Both edges of the measured block have a 5 ms guard.

A separate WAAPI marker moves across the top edge. Without two interior frames showing at least 2 px of marker progress, the sample is **unknown**. Otherwise a change of at least 3 px between the first and last usable positions counts as **moved**. Smaller differences count as **still** during the sampled span. A stationary result can include a transition already at rest. The raw records include the span and displacement. This protocol demonstrates visible progress only within the sampled window. It cannot measure continuous smoothness or guarantee behavior on another browser, GPU or device.
