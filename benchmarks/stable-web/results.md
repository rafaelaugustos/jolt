# Web animation cost · 2026-12-17

0cbefddbb2db8b139abaab2d1765d2075bc370c1+local · Apple M4 Max · darwin 25.6.0 arm64

## Chromium 156.0.8078.4 · trials per cell 3

Motion 15.0.2 · GSAP 3.15.1 · Anime.js 4.2.2

Times in ms. Medians across trials, except for nearest-rank percentiles and long gaps pooled across intervals. [Column definitions](./README.md#linear-translation)

| Driver | Minified B | gzip B | Brotli B |
| ------ | ---------- | ------ | -------- |
| css    | 247        | 198    | 144      |
| waapi  | 154        | 145    | 116      |
| jolt   | 28789      | 11193  | 10197    |
| motion | 79932      | 30431  | 27735    |
| gsap   | 70645      | 27643  | 25046    |
| anime  | 26686      | 11106  | 10138    |

### Targets × 1

| Driver | Eval | Dispatch | Schedule | First | p95  | p99  | Long / all | Thread | Tasks | RAF | Idle RAF | Active KiB | Post-GC KiB |
| ------ | ---- | -------- | -------- | ----- | ---- | ---- | ---------- | ------ | ----- | --- | -------- | ---------- | ----------- |
| css    | 0.1  | 0.6      | 0.0      | 28.7  | 17.4 | 17.6 | 0 / 108    | 10.2   | 17.1  | 0   | 0        | 59         | 61          |
| waapi  | 0.1  | 0.5      | 0.1      | 29.4  | 17.3 | 17.5 | 0 / 108    | 10.0   | 18.9  | 0   | 0        | 65         | 65          |
| jolt   | 0.9  | 0.5      | 1.2      | 19.9  | 17.1 | 17.5 | 0 / 108    | 11.6   | 17.6  | 0   | 0        | 273        | 200         |
| motion | 2.1  | 0.5      | 1.4      | 18.1  | 17.2 | 17.3 | 0 / 108    | 11.7   | 19.1  | 3   | 0        | 536        | 370         |
| gsap   | 2.4  | 0.5      | 0.1      | 10.1  | 16.9 | 25.4 | 3 / 108    | 14.5   | 22.3  | 48  | 15       | 558        | 366         |
| anime  | 0.9  | 0.5      | 1.2      | 28.2  | 17.3 | 17.6 | 0 / 108    | 12.3   | 18.7  | 38  | 0        | 363        | 255         |

### Targets × 10

| Driver | Eval | Dispatch | Schedule | First | p95  | p99  | Long / all | Thread | Tasks | RAF | Idle RAF | Active KiB | Post-GC KiB |
| ------ | ---- | -------- | -------- | ----- | ---- | ---- | ---------- | ------ | ----- | --- | -------- | ---------- | ----------- |
| css    | 0.1  | 0.6      | 0.1      | 29.4  | 17.5 | 17.6 | 0 / 108    | 11.6   | 18.7  | 0   | 0        | 59         | 61          |
| waapi  | 0.0  | 0.6      | 0.2      | 29.3  | 17.2 | 17.5 | 0 / 108    | 11.6   | 18.4  | 0   | 0        | 67         | 65          |
| jolt   | 1.0  | 0.5      | 1.6      | 18.8  | 17.2 | 17.5 | 0 / 108    | 12.9   | 20.6  | 0   | 0        | 384        | 268         |
| motion | 2.0  | 0.8      | 1.6      | 20.5  | 17.5 | 17.8 | 0 / 108    | 13.8   | 24.8  | 3   | 0        | 640        | 478         |
| gsap   | 2.5  | 0.6      | 0.0      | 9.8   | 17.5 | 26.2 | 3 / 108    | 16.9   | 24.7  | 48  | 15       | 646        | 422         |
| anime  | 1.0  | 0.5      | 1.4      | 28.4  | 17.0 | 17.2 | 0 / 108    | 13.2   | 22.4  | 38  | 0        | 468        | 330         |

### Targets × 100

| Driver | Eval | Dispatch | Schedule | First | p95  | p99  | Long / all | Thread | Tasks | RAF | Idle RAF | Active KiB | Post-GC KiB |
| ------ | ---- | -------- | -------- | ----- | ---- | ---- | ---------- | ------ | ----- | --- | -------- | ---------- | ----------- |
| css    | 0.1  | 0.5      | 0.1      | 29.5  | 17.0 | 17.2 | 0 / 108    | 26.4   | 37.2  | 0   | 0        | 61         | 62          |
| waapi  | 0.0  | 0.6      | 0.4      | 28.7  | 17.0 | 17.4 | 0 / 108    | 19.1   | 25.5  | 0   | 0        | 95         | 68          |
| jolt   | 0.9  | 0.6      | 2.8      | 23.3  | 17.2 | 17.4 | 0 / 108    | 25.6   | 36.9  | 0   | 0        | 1039       | 314         |
| motion | 2.0  | 0.6      | 2.3      | 18.0  | 16.9 | 17.3 | 0 / 108    | 21.5   | 29.8  | 3   | 0        | 866        | 546         |
| gsap   | 2.4  | 0.5      | 0.1      | 10.8  | 17.6 | 22.7 | 0 / 108    | 21.2   | 26.9  | 48  | 15       | 1010       | 466         |
| anime  | 0.9  | 0.6      | 2.0      | 28.2  | 17.1 | 17.4 | 0 / 108    | 24.1   | 33.9  | 38  | 0        | 902        | 352         |

### Targets × 500

| Driver | Eval | Dispatch | Schedule | First | p95  | p99  | Long / all | Thread | Tasks | RAF | Idle RAF | Active KiB | Post-GC KiB |
| ------ | ---- | -------- | -------- | ----- | ---- | ---- | ---------- | ------ | ----- | --- | -------- | ---------- | ----------- |
| css    | 0.1  | 0.5      | 0.4      | 31.0  | 17.5 | 17.8 | 0 / 108    | 79.4   | 86.7  | 0   | 0        | 39         | 62          |
| waapi  | 0.0  | 0.6      | 1.3      | 29.9  | 17.6 | 17.8 | 0 / 108    | 58.8   | 68.3  | 0   | 0        | 217        | 74          |
| jolt   | 0.9  | 0.5      | 7.6      | 22.2  | 16.8 | 16.8 | 0 / 108    | 72.2   | 80.7  | 0   | 0        | 734        | 482         |
| motion | 2.0  | 0.6      | 5.4      | 18.9  | 17.4 | 18.4 | 0 / 108    | 60.7   | 67.6  | 3   | 0        | 1026       | 799         |
| gsap   | 2.4  | 0.6      | 0.2      | 13.3  | 17.5 | 23.4 | 0 / 108    | 51.8   | 57.9  | 48  | 15       | 997        | 594         |
| anime  | 0.8  | 0.5      | 4.7      | 28.2  | 17.1 | 17.3 | 0 / 108    | 46.6   | 55.6  | 38  | 0        | 1043       | 420         |

### Targets × 1000

| Driver | Eval | Dispatch | Schedule | First | p95  | p99  | Long / all | Thread | Tasks | RAF | Idle RAF | Active KiB | Post-GC KiB |
| ------ | ---- | -------- | -------- | ----- | ---- | ---- | ---------- | ------ | ----- | --- | -------- | ---------- | ----------- |
| css    | 0.2  | 0.6      | 0.8      | 30.9  | 17.5 | 17.7 | 0 / 108    | 134.1  | 141.2 | 0   | 0        | 40         | 63          |
| waapi  | 0.0  | 0.5      | 2.5      | 30.9  | 17.0 | 17.3 | 0 / 108    | 102.8  | 111.0 | 0   | 0        | 60         | 84          |
| jolt   | 0.9  | 0.4      | 13.9     | 30.7  | 17.3 | 17.6 | 0 / 107    | 128.8  | 138.0 | 0   | 0        | 1194       | 680         |
| motion | 2.0  | 0.5      | 8.2      | 26.7  | 17.4 | 19.3 | 0 / 108    | 109.7  | 122.9 | 3   | 0        | 1543       | 1114        |
| gsap   | 2.3  | 0.5      | 0.3      | 17.5  | 17.3 | 20.2 | 0 / 108    | 74.2   | 81.7  | 48  | 15       | 2585       | 712         |
| anime  | 0.9  | 0.5      | 6.4      | 24.1  | 17.2 | 17.3 | 0 / 108    | 68.0   | 77.3  | 39  | 0        | 962        | 424         |

### Dialog and filter

| Driver | Eval | Dispatch | Schedule | First | p95  | p99  | Long / all | Thread | Tasks | RAF | Idle RAF | Active KiB | Post-GC KiB |
| ------ | ---- | -------- | -------- | ----- | ---- | ---- | ---------- | ------ | ----- | --- | -------- | ---------- | ----------- |
| css    | 0.1  | 0.8      | 0.1      | 27.1  | 17.2 | 17.3 | 0 / 108    | 23.3   | 33.5  | 0   | 0        | 41         | 63          |
| waapi  | 0.0  | 0.5      | 0.1      | 26.1  | 16.9 | 17.5 | 0 / 108    | 21.4   | 29.2  | 0   | 0        | 45         | 67          |
| jolt   | 0.9  | 0.6      | 1.2      | 16.5  | 17.2 | 17.5 | 0 / 108    | 23.5   | 29.2  | 0   | 0        | 218        | 207         |
| motion | 2.0  | 0.5      | 1.4      | 14.7  | 17.3 | 17.4 | 0 / 108    | 23.7   | 28.9  | 3   | 0        | 453        | 373         |
| gsap   | 2.4  | 0.5      | 0.1      | 21.5  | 17.4 | 17.8 | 0 / 108    | 28.7   | 40.2  | 48  | 15       | 452        | 373         |
| anime  | 0.9  | 0.5      | 1.1      | 25.7  | 16.9 | 17.0 | 0 / 108    | 26.4   | 32.9  | 38  | 0        | 280        | 257         |

# Motion during main-thread blocks · 2026-12-17

0cbefddbb2db8b139abaab2d1765d2075bc370c1+local · Apple M4 Max · darwin 25.6.0 arm64

See the [capture protocol](./README.md#busy-main-thread) and the distinction between programmatic calls and live drag input.

## chromium 156.0.8078.4 · trials per cell 3

Cells count movement / stationary / insufficient evidence.

| Scene    | Variant       | Selected path   | 50 ms     | 100 ms    | 300 ms    | 500 ms    | 1000 ms   |
| -------- | ------------- | --------------- | --------- | --------- | --------- | --------- | --------- |
| sheet    | jolt-scroll   | scroll          | 2 / 0 / 1 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| sheet    | jolt-gestures | gestures        | 0 / 2 / 1 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |
| carousel | jolt-scroll   | jolt-scroll     | 2 / 0 / 1 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| carousel | jolt-gestures | jolt-gestures   | 1 / 0 / 2 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| header   | jolt-scroll   | scroll-timeline | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| header   | jolt-gestures | scheduler       | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |

## webkit 27.2 · trials per cell 3

Cells count movement / stationary / insufficient evidence.

| Scene    | Variant       | Selected path   | 50 ms     | 100 ms    | 300 ms    | 500 ms    | 1000 ms   |
| -------- | ------------- | --------------- | --------- | --------- | --------- | --------- | --------- |
| sheet    | jolt-scroll   | scroll          | 0 / 0 / 3 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| sheet    | jolt-gestures | gestures        | 0 / 0 / 3 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |
| carousel | jolt-scroll   | jolt-scroll     | 0 / 0 / 3 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| carousel | jolt-gestures | jolt-gestures   | 0 / 0 / 3 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| header   | jolt-scroll   | scroll-timeline | 0 / 0 / 3 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| header   | jolt-gestures | scheduler       | 0 / 0 / 3 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |

## firefox 157.0 · trials per cell 3

Cells count movement / stationary / insufficient evidence.

| Scene    | Variant       | Selected path | 50 ms     | 100 ms    | 300 ms    | 500 ms    | 1000 ms   |
| -------- | ------------- | ------------- | --------- | --------- | --------- | --------- | --------- |
| sheet    | jolt-scroll   | scroll        | 0 / 0 / 3 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 |
| sheet    | jolt-gestures | gestures      | 0 / 0 / 3 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |
| carousel | jolt-scroll   | jolt-scroll   | 0 / 0 / 3 | 3 / 0 / 0 | 3 / 0 / 0 | 3 / 0 / 0 | 2 / 0 / 1 |
| carousel | jolt-gestures | jolt-gestures | 0 / 0 / 3 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |
| header   | jolt-scroll   | scheduler     | 0 / 0 / 3 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |
| header   | jolt-gestures | scheduler     | 0 / 0 / 3 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 | 0 / 3 / 0 |
