# Public API and TypeScript cost, December 17, 2026

The [archive comparison](../stability/compatibility.mjs) passed against the npm release of `@rafaelaugusto/jolt@0.1.0-rc.30` and a local `0.1.0` candidate. These results apply to the archives below.

| Package   | Archive bytes | SHA-256                                                            |
| --------- | ------------: | ------------------------------------------------------------------ |
| RC.30     |     2,475,497 | `8e5dc1af14d33e37dc564fb6851291d6e6c347782b08b400636cb8a2945a738d` |
| Candidate |     1,529,007 | `9274b07ecbe6472671cdf0e2f4a36507b4dd5660b92c55173c29b83a279a8975` |

## Compatibility

All 76 export paths remain available, including `./package.json`. The other 75 entries preserved all 388 JavaScript exports and all 1,054 declared names. Counts include re-exports at each path. Of these names, 685 expose types and 388 expose values, with 19 exposing both. The comparison counted 1,429 call, construct and Jolt method signatures, including overloads.

| Entry                               | Additions                                               |
| ----------------------------------- | ------------------------------------------------------- |
| `./web/diagnostics`                 | `inspect`, type `WebRuntimeSnapshot`                    |
| `./web/compiled`                    | `compiledHaptic`                                        |
| `./compiler`, `./vite`, `./webpack` | Types `JoltBuildReport` and `JoltFallback` at each path |

An earlier candidate required `compiler.hooks` in `JoltWebpackPlugin.apply()`. The comparison caught the narrower argument in both `./compiler` and `./webpack`. Hooks are now optional, and the consumer compiles with the RC.30 host shape. As negative controls, temporary archive mutations removed an entry, a runtime export and an optional property, changed a generic callback, and required the hooks again. The check rejected all five changes.

esbuild reads the ESM export graph with peer packages external. TypeScript 6.0.3 from the pinned Angular toolchain resolves declaration imports and checks structural assignability. Candidate values must satisfy the old contract. Public types are checked both ways, including generic types with shared caller-supplied parameters. The comparison also checks member presence and rejects narrower parameters on ordinary non-overloaded methods. In memory it omits class-private fields, compares protected members structurally and identifies unique-symbol brands by declaration path and name. This avoids false incompatibilities from loading two package copies. Runtime behavior, overload selection in every possible application, and cross-version object identity require separate validation.

## Consumer cost

The two TypeScript 7.0.2 consumers use the untouched archives in separate temporary installations and the same repository peer dependencies. The Web fixture creates a runtime, animation, gesture and bottom sheet and disposes the resources. The full fixture also imports every RC.30 name from every public entry and calls the Webpack adapter. Both use strict mode, ES2022, bundler resolution, `noEmit` and `skipLibCheck`.

Medians of seven fresh compiler processes per fixture and archive after one warmup, alternating package order on Apple Silicon, macOS 26.6.2 and Node 22.23.3. Compiler time and memory come from `--extendedDiagnostics`. Wall time includes process startup.

| Fixture     | Version   | Files | Types | Instantiations | Check | Compiler total |     Wall | Memory reported |
| ----------- | --------- | ----: | ----: | -------------: | ----: | -------------: | -------: | --------------: |
| Web         | RC.30     |   194 | 1,258 |            708 |  4 ms |          46 ms | 130.6 ms |        33,248 K |
| Web         | Candidate |   196 | 1,258 |            708 |  5 ms |          50 ms | 135.5 ms |        33,311 K |
| All entries | RC.30     |   893 | 2,119 |            709 | 13 ms |         108 ms | 230.5 ms |       100,724 K |
| All entries | Candidate |   898 | 2,125 |            709 | 13 ms |         117 ms | 232.9 ms |       101,204 K |

The Web check increased by 1 ms and the all-entry check was unchanged. Other work was running on this Mac, so small timing differences are inconclusive. This measures command-line consumers. Editor latency, language-server memory and full dependency type checking remain unmeasured.

## Declaration footprint

The package gained five declaration files. Total uncompressed `.d.ts` bytes fell by 18,190, from 751,173 across 563 files to 732,983 across 568. The largest five files were the same on both sides.

| File                            | RC.30 bytes | Candidate bytes |
| ------------------------------- | ----------: | --------------: |
| `src/android-plugin.d.ts`       |      26,692 |          26,692 |
| `src/ios-plugin.d.ts`           |      17,907 |          17,907 |
| `dist/web/runtime.d.ts`         |      16,932 |          16,895 |
| `dist/web/layout.d.ts`          |      14,066 |          14,030 |
| `dist/web/runtime-methods.d.ts` |      11,937 |          11,892 |

## Reproduction

Use the repository's root and Angular tool dependencies. With both trusted npm tarballs already available, the command works offline and prints JSON.

```sh
node benchmarks/stability/compatibility.mjs /path/to/rc.30.tgz /path/to/candidate.tgz
```

To obtain a baseline and build the candidate from this checkout, use a new directory. The local pack runs the project's prepack build.

```sh
archives=$(mktemp -d)
npm pack @rafaelaugusto/jolt@0.1.0-rc.30 --ignore-scripts --pack-destination "$archives"
npm pack --pack-destination "$archives"
node benchmarks/stability/compatibility.mjs \
  "$archives/rafaelaugusto-jolt-0.1.0-rc.30.tgz" \
  "$archives/rafaelaugusto-jolt-0.1.0.tgz"
```
