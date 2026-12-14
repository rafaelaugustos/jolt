"""Summarize a hand-drawn touch prediction session from the demo's guided lab.

The session (`--prediction-session`) asks for four exercises, 12 passes each, in blocks of
three with prediction off and on in ABBA order. Each block is one trace of every real touch
sample and the dragged card's translation on every frame (`prediction-summary.py` reads
the same format). This script pools the passes per exercise and prediction state.

Each frame is compared with where the finger was at the earliest vsync that can show it:
the CADisplayLink target timestamp on iOS, the Choreographer frame time plus one frame
interval on Android. Touch timestamps stand in for the finger, so digitizer and panel
latency are not included; both states carry them equally.

- distance: card-to-finger distance in DIPs on frames where the finger moves faster than
  100 DIP/s;
- delay: how many milliseconds earlier the finger was where the card is drawn, on frames
  faster than 300 DIP/s (smaller is closer to the finger; negative is ahead of it);
- ahead: share of those frames where the card was drawn away from the last real touch
  the app had received, which only prediction does;
- turn overshoot: how far the card went past the finger's furthest point at each reversal;
- stop overshoot: how far past a finger that stopped dead the card went, and for how many
  frames it stayed more than 1 DIP past it;
- start offset: on iOS a drag starts from where UIKit recognized the pan, so the card
  trails the finger by the distance moved before recognition in both states. It is
  measured per pass (from frames drawn at the last real touch: every frame with prediction
  off, frames whose last touch carried no prediction with it on) and removed from the
  other metrics, which then show only the lag that prediction can change. Passes without
  such frames use the touch at which the finger first left a 10 pt radius.

Usage: python3 benchmarks/prediction-session-summary.py SESSION_DIR [--json OUT]
"""

import importlib.util
import json
import math
import sys
from bisect import bisect_left, bisect_right
from pathlib import Path
from statistics import mean, median

spec = importlib.util.spec_from_file_location(
    "prediction_summary", Path(__file__).with_name("prediction-summary.py")
)
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

MOVING = 100
DELAY_SPEED = 300
STOPPED = 20


def load(path):
    data = json.loads(Path(path).read_text())
    if "density" in data:
        scale = data["density"]
        times = [frame[0] for frame in data["frames"]]
        gaps = sorted(b - a for a, b in zip(times, times[1:]) if b > a)
        period = gaps[len(gaps) // 2] if gaps else 1000 / data["refreshRate"]
        touches = [
            (t, x / scale, y / scale, phase, arrived, False)
            for t, x, y, phase, arrived in data["touches"]
        ]
        frames = [(t + period, ran, x / scale, y / scale) for t, x, y, ran in data["frames"]]
        platform = "android"
    else:
        touches = [
            (t * 1000, x, y, phase, arrived * 1000, px is not None)
            for t, x, y, phase, px, py, arrived in data["touches"]
        ]
        frames = [(target * 1000, ran * 1000, x, y) for _t, target, x, y, ran in data["frames"]]
        platform = "ios"
    touches.sort(key=lambda sample: sample[0])
    return platform, touches, frames


def travel(contact):
    return sum(
        math.hypot(b[1] - a[1], b[2] - a[2]) for a, b in zip(contact, contact[1:])
    )


SLOP = 10


def start_offset(contact, frames, before, e0, f0, arrival_times, arrivals, predict):
    up = contact[-1][0]
    gaps = []
    for at, callback, x, y in frames[before:]:
        if at > up:
            break
        ex, ey = x - e0[0], y - e0[1]
        if math.hypot(ex, ey) <= 0.5:
            continue
        known = bisect_right(arrival_times, callback) - 1
        last = arrivals[known][1] if known >= 0 else None
        if last is None or not contact[0][0] <= last[0] <= up or (predict and last[5]):
            continue
        gaps.append((last[1] - f0[0] - ex, last[2] - f0[1] - ey))
    if len(gaps) >= 5:
        return (median(g[0] for g in gaps), median(g[1] for g in gaps)), "observed"
    for sample in contact:
        if math.hypot(sample[1] - f0[0], sample[2] - f0[1]) >= SLOP:
            return (sample[1] - f0[0], sample[2] - f0[1]), "slop"
    return (0.0, 0.0), "none"


def analyse(path, exercise, minimum_ms, minimum_travel, predict):
    platform, touches, frames = load(path)
    shown = [frame[0] for frame in frames]
    arrivals = sorted((sample[4], sample) for sample in touches)
    arrival_times = [entry[0] for entry in arrivals]
    passes = []
    for contact in base.contacts(touches):
        down, up = contact[0][0], contact[-1][0]
        if up - down < minimum_ms or travel(contact) < minimum_travel:
            continue
        times = [sample[0] for sample in contact]
        before = max(0, bisect_left(shown, down) - 1)
        e0 = frames[before][2:] if frames else (0, 0)
        f0 = contact[0][1:3]
        offset, method = (0.0, 0.0), "none"
        if platform == "ios":
            offset, method = start_offset(
                contact, frames, before, e0, f0, arrival_times, arrivals, predict
            )
            f0 = (f0[0] + offset[0], f0[1] + offset[1])
        started = False
        rows = []
        for at, callback, x, y in frames[before:]:
            if at > up:
                break
            ex, ey = x - e0[0], y - e0[1]
            if not started and math.hypot(ex, ey) <= 0.5:
                continue
            started = True
            fx, fy = base.finger(contact, times, at)
            known = bisect_right(arrival_times, callback) - 1
            last = arrivals[known][1] if known >= 0 else contact[0]
            rows.append(
                {
                    "at": at,
                    "card": (ex, ey),
                    "finger": (fx - f0[0], fy - f0[1]),
                    "speed": base.speed(contact, times, at),
                    "ahead": math.hypot(
                        ex - (last[1] - f0[0]), ey - (last[2] - f0[1])
                    )
                    if down <= last[0] <= up
                    else 0.0,
                }
            )
        distances, delays, ahead = [], [], 0
        for row in rows:
            if row["speed"] < MOVING:
                continue
            ex, ey = row["card"]
            distances.append(math.hypot(ex - row["finger"][0], ey - row["finger"][1]))
            if row["ahead"] > 0.5:
                ahead += 1
            if row["speed"] >= DELAY_SPEED:
                best, delay = math.inf, None
                for tau in range(-60, 151):
                    fx, fy = base.finger(contact, times, row["at"] - tau)
                    gap = math.hypot(ex - (fx - f0[0]), ey - (fy - f0[1]))
                    if gap < best:
                        best, delay = gap, tau
                delays.append(delay)
        turns = []
        axes = [0, 1] if exercise == "circle" else [0]
        for axis in axes:
            samples = [(s[0], s[1 + axis], s[2 - axis], s[3]) for s in contact]
            for at, value, direction in base.turns(samples):
                near = [r for r in rows if at - 50 <= r["at"] <= at + 150]
                if near:
                    extreme = max(r["card"][axis] * direction for r in near)
                    turns.append(max(0.0, extreme - (value - f0[axis]) * direction))
        stop = stop_overshoot(contact, times, rows, f0) if exercise == "stop" else None
        passes.append(
            {
                "durationMs": round(up - down),
                "travel": round(travel(contact)),
                "frames": len(rows),
                "distances": distances,
                "delays": delays,
                "ahead": ahead,
                "turns": turns,
                "stop": stop,
                "startOffset": round(math.hypot(*offset), 2),
                "startOffsetFrom": method,
            }
        )
    return platform, passes


def stop_overshoot(contact, times, rows, f0):
    """Where a fast move ends in a hold: the card past the resting finger, along the move."""
    speeds = [(t, base.speed(contact, times, t)) for t in times]
    peak = max(range(len(speeds)), key=lambda i: speeds[i][1])
    stopped = None
    for i in range(peak, len(speeds)):
        t = speeds[i][0]
        window = [s for s in speeds if t <= s[0] <= t + 150]
        if window and all(s[1] < STOPPED for s in window) and window[-1][0] >= t + 120:
            stopped = t
            break
    if stopped is None:
        return None
    hold = [s for s in contact if stopped <= s[0] <= stopped + 150]
    rest = (mean(s[1] for s in hold), mean(s[2] for s in hold))
    ax, ay = base.finger(contact, times, stopped - 100)
    dx, dy = rest[0] - ax, rest[1] - ay
    norm = math.hypot(dx, dy) or 1
    ux, uy = dx / norm, dy / norm
    beyond = [
        ((r["card"][0] - (rest[0] - f0[0])) * ux + (r["card"][1] - (rest[1] - f0[1])) * uy)
        for r in rows
        if stopped - 30 <= r["at"] <= stopped + 300
    ]
    after = [
        ((r["card"][0] - (rest[0] - f0[0])) * ux + (r["card"][1] - (rest[1] - f0[1])) * uy)
        for r in rows
        if stopped <= r["at"] <= stopped + 300
    ]
    return {
        "peakSpeed": round(speeds[peak][1]),
        "overshoot": round(max([0.0, *beyond]), 2),
        "framesPast": sum(1 for value in after if value > 1),
    }


def stats(values):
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
    directory = Path(arguments[0])
    session = json.loads((directory / "session.json").read_text())
    limits = {item["name"]: item for item in session["exercises"]}
    pooled = {}
    platform = None
    for block in session["blocks"]:
        rule = limits[block["path"]]
        platform, passes = analyse(
            directory / block["file"], block["path"], rule["minimumMs"], rule["minimumTravel"],
            block["predict"],
        )
        state = "on" if block["predict"] else "off"
        entry = pooled.setdefault(block["path"], {}).setdefault(
            state,
            {"passes": 0, "frames": 0, "distances": [], "delays": [], "ahead": 0, "turns": [],
             "stops": [], "offsets": [], "offsetFrom": {}},
        )
        for item in passes:
            entry["passes"] += 1
            entry["frames"] += len(item["distances"])
            entry["distances"] += item["distances"]
            entry["delays"] += item["delays"]
            entry["ahead"] += item["ahead"]
            entry["turns"] += item["turns"]
            entry["offsets"].append(item["startOffset"])
            method = item["startOffsetFrom"]
            entry["offsetFrom"][method] = entry["offsetFrom"].get(method, 0) + 1
            if item["stop"]:
                entry["stops"].append(item["stop"])
    report = {"device": session["device"], "platform": platform, "exercises": {}}
    print(f"{platform}: {json.dumps(session['device'])}")
    print(
        "exercise prediction passes frames | distance mean  p95 | delay p50 ms | ahead"
        " | turns  overshoot p95  max | start offset | stop overshoot max  frames past max"
    )
    for name in limits:
        for state in ("off", "on"):
            entry = pooled.get(name, {}).get(state)
            if not entry:
                continue
            distance = stats(entry["distances"]) or {}
            delay = round(float(median(entry["delays"])), 1) if entry["delays"] else None
            turn = stats(entry["turns"]) or {}
            stops = entry["stops"]
            summary = {
                "passes": entry["passes"],
                "frames": entry["frames"],
                "distance": distance,
                "delayMs": {"p50": delay, "frames": len(entry["delays"])},
                "aheadShare": round(entry["ahead"] / entry["frames"], 3) if entry["frames"] else None,
                "startOffset": {
                    "median": round(median(entry["offsets"]), 2) if entry["offsets"] else None,
                    "from": entry["offsetFrom"],
                },
                "turns": {"count": len(entry["turns"]), **turn},
                "stops": {
                    "count": len(stops),
                    "overshootMax": max((s["overshoot"] for s in stops), default=None),
                    "overshootMean": round(mean(s["overshoot"] for s in stops), 2) if stops else None,
                    "framesPastMax": max((s["framesPast"] for s in stops), default=None),
                }
                if name == "stop"
                else None,
            }
            report["exercises"].setdefault(name, {})[state] = summary
            print(
                f"{name:<8} {state:<10} {entry['passes']:>6} {entry['frames']:>6} |"
                f" {distance.get('mean', '-'):>13} {distance.get('p95', '-'):>4} |"
                f" {delay if delay is not None else '-':>12} | {summary['aheadShare']:>5} |"
                f" {len(entry['turns']):>5} {turn.get('p95', '-'):>14} {turn.get('max', '-'):>4} |"
                f" {summary['startOffset']['median'] if summary['startOffset']['median'] is not None else '-':>12} |"
                + (
                    f" {summary['stops']['overshootMax']:>18} {summary['stops']['framesPastMax']:>16}"
                    if summary["stops"] and stops
                    else ""
                )
            )
    if output:
        Path(output).write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])
