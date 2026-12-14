# Mavis candidate acceptance

Jolt tests both npm archives with Mavis RC.17 at commit
`85250a40ad6bbe2fd60da3603060caf46780988d`. The release workflow packs
once, sends those archives to the three consumer jobs, then publishes the
same files. The manifest records the Jolt commit, Mavis revision, versions
and SHA-512 digests. The installer checks npm's lockfile integrity and
the actual resolved entry points. Each job retains its package manifest
and test results. A failed job prevents npm publication.

## Run the browser acceptance locally

Use a clean Jolt checkout with Node 22, plus a disposable Mavis clone.
The fixture installer replaces packages inside that clone and adjusts its
native catalog lockfile for native builds.

```sh
npm ci
npm ci --prefix benchmarks/angular-tools
gate_root=$(mktemp -d)
git clone --quiet https://github.com/getcortexlabs/mavis-ui.git "$gate_root/mavis"
git -C "$gate_root/mavis" checkout --detach 85250a40ad6bbe2fd60da3603060caf46780988d
npm ci --prefix "$gate_root/mavis"
node benchmarks/mavis-consumer/candidate.mjs pack "$gate_root/candidate"
node benchmarks/mavis-consumer/candidate.mjs install "$gate_root/candidate" "$gate_root/mavis" web
(cd "$gate_root/mavis" && npm run build --workspace @getcortexlabs/mavis-core && npx playwright install chromium firefox webkit)
node benchmarks/mavis-consumer/web.mjs "$gate_root/mavis"
```

Chromium, Firefox and WebKit run the sheet, carousel, retained drawing, sensor
and Kanban scenarios on the production catalog bundle. The sheet tests grab
the moving panel and check the offset during contact and after release.
RC.17 calls Web features as runtime methods, so the runner first applies
`mavis-631.patch`, which imports them from the feature entries instead, calls
`sequence()` and `timeline()` as functions and attaches the full engine for its
press layers (getcortexlabs/mavis-ui#506). The responsive Kanban scenario runs in a second
build with `mavis-425.patch` on top, which removes the RC.17 adapter's eager
layout cancellation. The runner restores the tracked source in a finally
block. Review the fixture revision and both patches when adopting a newer
Mavis version; drop `mavis-631.patch` once that version uses the entries.

The iOS and Android jobs build the catalog with `mavis-647.patch`, which
calls `fullEngine()` from `@rafaelaugusto/jolt/engine` when the Mavis
services or native components are created: RC.17 plays press layers, the
`haptic` option and shadows, which the native core leaves to the full
engine (getcortexlabs/mavis-ui#507). Drop it once Mavis installs the engine
itself.

On a self-hosted Mac the iOS job also applies `mavis-reserved-simulator.patch`,
which makes the pinned probe use the iPad in `MAVIS_IOS_SIMULATOR` instead of
the first iPad on the Mac. Newer Mavis revisions read that variable themselves,
so the job skips the patch for them.

To replay a single case from the disposable checkout, build the applicable
catalog and run, for example,
`npx playwright test -c jolt.config.mjs --project=chromium -g 'caught sheet resumes after heading'`.
Failures retain the trace and video in `artifacts/mavis-consumer/`. Apply
`mavis-631.patch` before building any case, and `mavis-425.patch` after it to
replay the responsive Kanban case, then rebuild the Mavis Web package and
catalog.

The English WebKit recording of the moving grip uses the same adoption catalog.
Run its Vite preview and pass the local origin to the recorder from the Jolt root:

```sh
node benchmarks/mavis-consumer/record-kanban-grip.mjs http://127.0.0.1:4731
```

The dot follows trusted pointer events. The readout compares the grip center during
capture and bubbling of the same pointerdown. The recorder also checks the next
frame and verifies the controlled drop in Published.

## Native acceptance

The iOS simulator and Android emulator run Mavis's recorded Dashboard
journey in English and Portuguese using the same package archives. The
Mavis controller drives NativeScript events and samples native geometry,
drop outcomes and cleanup. The native job archives its recorded output
alongside the resolved versions. The workflow contains the build, simulator
and emulator commands used for independent reproduction.

To update the fixture, review the exact revision, the selected tests and
the remaining need for the consumer adapter patch. A skipped or missing
required browser case fails the gate.
