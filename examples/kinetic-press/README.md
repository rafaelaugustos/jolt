# Kinetic Press

Kinetic Press is a pocket gallery of three moving prints for the official NitroUI React renderer and NitroUI Vue. On launch, three pieces assemble the press mark with Jolt and the wordmark appears. In the gallery, pause a print in flight, resume it, open its notes, turn on reduced motion or advance to the next edition. The notes also let you replay the intro.

## Run either edition

From the Jolt checkout, install Bun 1.4.5 and the native NitroUI build tools, then run the following commands. Replace `react` with `vue` and use a separate empty output directory for the Vue app.

```sh
npm ci
npm pack ./packages/nitro --pack-destination /tmp
node benchmarks/nitro/prepare.mjs react /tmp/kinetic-react /tmp/rafaelaugusto-jolt-nitro-0.1.0-beta.1.tgz kinetic-press
cd /tmp/kinetic-react
bun run nitro-ui ios --release --device <simulator-id>
# Android
bun run nitro-ui android --release --device <adb-serial>
```

The two apps create their own native views. They share the print compositions, typography and playback score. The React entry binds native callback refs and the Vue entry binds template handles. The first animated screen runs once the native renderer has mounted. Each OS controls the static launch surface before that point.

| Interaction                  | Jolt capability                                                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------- |
| Opening mark and wordmark    | Translation, rotation, scale, delay, springs, sampled keyframes, fadeIn and fadeInUp          |
| Opening and changing a print | popIn, fadeOut, fadeOutDown, interruption from the displayed angle                            |
| Sunsplice                    | Independent translation on eight clipped ink bands                                            |
| Undertow                     | Staggered keyframes on Y and the two scale axes                                               |
| Night Bloom                  | Individually rotating petals, uniform scale and per-axis pulses                               |
| Transport and notes          | Pause, play, replay, per-property stop, cancellation, finished, owner suspension and resume   |
| Reduced motion and lifecycle | System preference by default, optional reduced movement, disposal when the target is replaced |

Archivo Black and Space Mono are bundled under their accompanying SIL Open Font Licenses in `fonts/`.
