"""Summarize touch prediction traces from the demo's prediction lab.

Each trace holds every real touch sample and the dragged card's translation on every
frame. For each frame the card is compared with where the finger was at the earliest
vsync that can show that frame: the CADisplayLink timestamp on iOS, the Choreographer
frame time plus one refresh period on Android. Touch timestamps stand in for the finger,
so digitizer and panel latency are not included.

Usage: python3 benchmarks/prediction-summary.py TRACE.json [...] [--json OUT]

Traces named prediction-off-N.json and prediction-on-N.json are also pooled per path, in
the order the runners draw them.
"""

import json
import math
import sys
from bisect import bisect_left
from pathlib import Path
from statistics import mean

MOVING = 50  # DIPs per second: frames below this finger speed are holds, not drags.
PATHS = ["slow", "medium", "fast", "zigzag", "circle", "settle"]


def load(path):
    data = json.loads(Path(path).read_text())
    if "density" in data:
        scale = data["density"]
        period = 1000 / data["refreshRate"]
        touches = [(t, x / scale, y / scale, phase) for t, x, y, phase, *_ in data["touches"]]
        frames = [(t + period, x / scale, y / scale) for t, x, y, *_ in data["frames"]]
        platform = "android"
    else:
        touches = [(t * 1000, x, y, phase) for t, x, y, phase, *_ in data["touches"]]
        frames = [(t * 1000, x, y) for t, _target, x, y, *_ in data["frames"]]
        platform = "ios"
    touches.sort(key=lambda sample: sample[0])
    return platform, touches, frames


def contacts(touches):
    current = []
    for sample in touches:
        if sample[3] == 0:
            current = [sample]
        elif current:
            current.append(sample)
            if sample[3] == 2:
                yield current
                current = []


def finger(samples, times, at):
    i = bisect_left(times, at)
    if i <= 0:
        return samples[0][1], samples[0][2]
    if i >= len(samples):
        return samples[-1][1], samples[-1][2]
    a, b = samples[i - 1], samples[i]
    span = b[0] - a[0]
    t = 0 if span <= 0 else (at - a[0]) / span
    return a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t


def speed(samples, times, at):
    ax, ay = finger(samples, times, at - 10)
    bx, by = finger(samples, times, at + 10)
    return math.hypot(bx - ax, by - ay) / 0.02


def turns(samples):
    """Finger reversals along x: (time, x, direction before the turn)."""
    found = []
    previous = 0
    anchor = samples[0]
    for sample in samples[1:]:
        dx = sample[1] - anchor[1]
        if abs(dx) < 2:
            continue
        direction = 1 if dx > 0 else -1
        if previous and direction != previous:
            found.append((anchor[0], anchor[1], previous))
        previous = direction
        anchor = sample
    return found


def analyse(path):
    platform, touches, frames = load(path)
    frame_times = [frame[0] for frame in frames]
    result = []
    for contact in contacts(touches):
        times = [sample[0] for sample in contact]
        down, up = contact[0][0], contact[-1][0]
        before = max(0, bisect_left(frame_times, down) - 1)
        e0 = frames[before][1:] if frames else (0, 0)
        f0 = contact[0][1:3]
        started = False
        lags, positions = [], []
        for t, x, y in frames[before:]:
            if t > up:
                break
            ex, ey = x - e0[0], y - e0[1]
            if not started and math.hypot(ex, ey) <= 0.5:
                continue
            started = True
            fx, fy = finger(contact, times, t)
            positions.append((t, ex, ey, fx - f0[0], fy - f0[1]))
            if speed(contact, times, t) >= MOVING:
                lags.append(math.hypot(ex - (fx - f0[0]), ey - (fy - f0[1])))
        overshoot = 0.0
        for at, x, direction in turns(contact):
            near = [p for p in positions if at - 50 <= p[0] <= at + 150]
            if near:
                extreme = max(p[1] * direction for p in near)
                overshoot = max(overshoot, extreme - (x - f0[0]) * direction)
        rest = contact[-1]
        settle = [p for p in positions if p[0] >= up - 200]
        past = 0
        if settle:
            end = (rest[1] - f0[0], rest[2] - f0[1])
            last_move = (contact[-1][1] - contact[0][1], contact[-1][2] - contact[0][2])
            norm = math.hypot(*last_move) or 1
            ux, uy = last_move[0] / norm, last_move[1] / norm
            beyond = [(p[1] - end[0]) * ux + (p[2] - end[1]) * uy for p in settle]
            overshoot = max(overshoot, max(beyond))
            past = sum(1 for value in beyond if value > 1)
        result.append(
            {
                "durationMs": round(up - down, 1),
                "samples": len(contact),
                "frames": len(positions),
                "movingFrames": len(lags),
                "lag": summary(lags),
                "lags": lags,
                "overshoot": round(max(0.0, overshoot), 2),
                "framesPastStop": past,
            }
        )
    return platform, result


def summary(values):
    if not values:
        return None
    ordered = sorted(values)
    pick = lambda q: ordered[min(len(ordered) - 1, int(q * len(ordered)))]
    return {
        "mean": round(mean(values), 2),
        "p50": round(pick(0.5), 2),
        "p95": round(pick(0.95), 2),
        "max": round(ordered[-1], 2),
    }


def main(arguments):
    output = None
    if "--json" in arguments:
        index = arguments.index("--json")
        output = arguments[index + 1]
        arguments = arguments[:index] + arguments[index + 2 :]
    report, pooled = {}, {}
    for path in arguments:
        platform, contacts_ = analyse(path)
        state = "on" if "-on-" in Path(path).name else "off" if "-off-" in Path(path).name else None
        for name, contact in zip(PATHS, contacts_):
            if state:
                entry = pooled.setdefault(name, {}).setdefault(
                    state, {"lags": [], "overshoot": 0.0, "framesPastStop": 0}
                )
                entry["lags"] += contact["lags"]
                entry["overshoot"] = max(entry["overshoot"], contact["overshoot"])
                entry["framesPastStop"] = max(entry["framesPastStop"], contact["framesPastStop"])
        for contact in contacts_:
            del contact["lags"]
        report[Path(path).name] = {"platform": platform, "contacts": contacts_}
        print(Path(path).name, platform)
        for index, contact in enumerate(contacts_):
            lag = contact["lag"] or {}
            print(
                f"  contact {index}: {contact['durationMs']} ms, {contact['movingFrames']} moving frames,"
                f" lag mean {lag.get('mean')} p95 {lag.get('p95')} max {lag.get('max')} DIP,"
                f" overshoot {contact['overshoot']} DIP"
            )
    if pooled:
        print("path      prediction  frames  mean   p95    overshoot (DIP)  frames past the stop")
        for name in PATHS:
            for state in ("off", "on"):
                entry = pooled.get(name, {}).get(state)
                if not entry:
                    continue
                lag = summary(entry["lags"]) or {}
                entry.update(frames=len(entry.pop("lags")), lag=lag)
                print(
                    f"{name:<9} {state:<11} {entry['frames']:>6}  {lag.get('mean', '-'):>5}  {lag.get('p95', '-'):>5}"
                    f"  {entry['overshoot']:>6}  {entry['framesPastStop']:>6}"
                )
        report["pooled"] = pooled
    if output:
        Path(output).write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])
