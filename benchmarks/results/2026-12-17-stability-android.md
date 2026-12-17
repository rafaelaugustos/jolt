# Android stability checks, December 17, 2026

## Shared navigation

Both reports predate the stable candidate. In an isolated copy of `v0.1.0-rc.30` (`0cbefddb`), all 64 existing cases in `test/shared-navigation.spec.ts` and `test/shared-navigation-entry.spec.ts` passed with Vitest 5.0.4. Applying only the test changes from the two PRs yielded 63 passes and five failures in 68 cases. These tests use a mock Frame and flight. They establish event ordering. They cannot measure the duration or frequency of a visible flash.

- [#657](https://github.com/rafaelaugustos/jolt/issues/657) · Three cases from [#663 at dc2a4dd7](https://github.com/rafaelaugustos/jolt/pull/663) failed. The destination can paint before the overlay hides it. Check first paint, late mounting, recycled targets and restoration on cancellation or fallback in a real Android app.
- [#658](https://github.com/rafaelaugustos/jolt/issues/658) · Two cases from [#664 at b5fab3a8](https://github.com/rafaelaugustos/jolt/pull/664) failed. A synchronous back callback can release the shared cover before `navigatedTo`. On Android API 34+, also check the departing view detaching before the return page paints. Exercise commit, cancellation, timeout and disposal.

Both remain open. Neither proposed fix was applied here. Frame-by-frame Android recordings are still needed. On the Web, [shared navigation](../../docs/guide/web-platforms.md#navigation) waits for the router callback and destination attachment. [Interactive navigation](../../src/web/interactive-navigation.ts) uses an application-owned gesture and commit callback. Browser pages receive no Android system predictive-back progress.

## Busy loaders

For [#679](https://github.com/rafaelaugustos/jolt/issues/679) the [repository decoder](../loader-busy-android.mjs) reproduced the [December 16 baseline](./2026-12-16-graphs-loaders.md#busy-loaders) from the original Android 16 API 36 emulator recording (540 × 1200, 768 frames). Dots, bars and ring each changed in all six 300–301 ms JavaScript blocks. They changed in 40, 44 and 17 of the 45 sampled intervals respectively. The three UI-thread controls changed in zero intervals. The earlier Chromium, Firefox and WebKit runs also showed progress in all six blocks.

This confirms movement during the sampled windows. Frame pacing, API 24 playback and physical Android performance remain unverified. The [guide clip](../../docs/guide/loaders.md) is emulator footage. The issue remains open for measurement and a recording on a physical phone.
