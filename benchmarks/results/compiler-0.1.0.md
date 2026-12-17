# Compiler measurements for Jolt 0.1.0

Measured on macOS with Node 22.23.3 on 2026-12-17. The same application sources went through Vite 6.4.6, Vite 8.3.4 and webpack 5.112.0 in production mode. Each build ran with reporting enabled and disabled. The script checks that the generated JavaScript is byte-for-byte identical in both runs.

## What changed

The reference is the published RC.30 package. The comparison replaces only the compiler, the compiled Web player and the Web haptic request implementation on that reference. This isolates the compiler changes while the rest of the runtime evolves. Both builds use the same package entry points. The candidate runs from `dist` and `package.json` alone.

Sizes are bytes with gzip level 9, measured separately per emitted file. Each cell shows **reference → candidate**. Deferred chunks are emitted files. A browser may never fetch them.

| Application                            |          Vite 6 |          Vite 8 |       webpack 5 |
| -------------------------------------- | --------------: | --------------: | --------------: |
| Static animation plus immediate haptic |  10,796 → 1,915 |  10,344 → 1,890 |  10,253 → 1,882 |
| Six identical sequence steps           |   2,327 → 2,256 |   2,249 → 2,180 |   3,445 → 2,165 |
| Additional chunk for that sequence     |           0 → 0 |           0 → 0 |      18,395 → 0 |
| Separate static and dynamic runtimes   | 11,796 → 11,796 | 11,221 → 11,221 | 12,506 → 10,985 |
| Additional chunk for those runtimes    |           0 → 0 |           0 → 0 |       9,316 → 0 |
| Packed drag graph                      | 29,393 → 29,387 | 27,887 → 27,879 | 27,906 → 27,897 |
| Two compiled scroll links              |   1,516 → 1,519 |   1,640 → 1,642 |   2,179 → 2,179 |
| Deferred scroll fallback               | 19,140 → 19,140 | 18,282 → 18,282 | 18,394 → 18,395 |

Identical steps share one plan in their module. In Vite 8 the six-step script shrank from 9,661 to 5,071 uncompressed bytes. Gzip already compresses repetition efficiently. Separating the timeline module also lets webpack drop the scroll fallback and its chunk loader when there are no scroll links. Scroll still needs a deferred fallback. Its entry and deferred files kept the same uncompressed byte counts in all three tools.

An immediate cue uses the same browser request path, inside the original click handler. The test mocks `navigator.vibrate` in Chromium, Firefox and WebKit. It verifies the request ordering, the three duration hints and the responses for reduced motion, hidden documents, missing activation, missing APIs and declined requests. It cannot establish physical vibration.

Fixed graphs discard literal parameters already encoded in the program and single-document declarations whose references all compiled. The drag graph shed 23 minified bytes in each bundler. It still uses the interaction executor, input handling, value bindings and the shared Web runtime. The measured graph remains above the proposed 22,000-byte gzip target.

## What the report counted

| Source                                                   | Decisions checked in each bundler                                          |
| -------------------------------------------------------- | -------------------------------------------------------------------------- |
| `benchmarks/web-compile/repeated.js`                     | Six WAAPI steps in one sequence, one preset resolved and five plans reused |
| `benchmarks/size/fixtures/web-compiled-mixed.js`         | One WAAPI call and one runtime animation with dynamic keyframes at line 9  |
| `benchmarks/size/fixtures/web-haptic.js`                 | One WAAPI call and one immediate haptic                                    |
| `benchmarks/size/fixtures/web-interaction-graph.js`      | One packed graph                                                           |
| `benchmarks/size/fixtures/web-compiled-scroll-linked.js` | Two timeline calls                                                         |

The Vue landing tests check twelve CSS bindings in each client and SSR build. The webpack tests check component block deduplication, static Web and NativeScript graphs, and table counts against the curves registered at startup. Reports count recognized source sites before bundler tree shaking. They cannot predict downloaded bytes.

## Reproduce

Install the locked project dependencies and build Jolt. Run the following from the repository root in Bash or zsh. The temporary directory is under the project so the optional graph parser resolves from the same dependency tree.

```sh
npm run build
work=$(mktemp -d "$PWD/.compiler-XXXXXX")
mkdir "$work/rc30" "$work/candidate"
npm pack @rafaelaugusto/jolt@0.1.0-rc.30 --ignore-scripts --pack-destination "$work"
tar -xzf "$work/rafaelaugusto-jolt-0.1.0-rc.30.tgz" -C "$work/rc30" --strip-components=1
cp -R "$work/rc30/dist" "$work/candidate/"
cp package.json "$work/candidate/"
cp -R dist/compiler/. "$work/candidate/dist/compiler/"
cp dist/web/{compiled,compiled-timeline,haptics}.{js,d.ts} "$work/candidate/dist/web/"
node benchmarks/web-compile/report.mjs "$work/rc30" --reference
node benchmarks/web-compile/report.mjs "$work/candidate"
```

Run against the entire current package separately. Changes elsewhere in the Web runtime can affect these totals.

```sh
node benchmarks/web-compile/report.mjs
npm run web:compile:typecheck
npm run web:compile:test
npx vitest run test/compiler-*
```
