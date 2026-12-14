"""Pool passes of `android-renderthread.mjs` into one table, JSON and CSV.

  python3 benchmarks/android-renderthread-summary.py PASS_DIR [...] [--json OUT] [--csv OUT]

For each tile it reports, over the blocked trials, the median longest span without a
visible change inside the blocked window and how many trials kept changing (a still span
of at most half the window); idle trials are reported the same way over their scheduled
window.
"""

import csv
import json
import sys
from pathlib import Path
from statistics import median

TILES = [
    "jolt", "reveal", "renderNode", "vector", "texture", "surface",
    "shaderView", "shaderSurface", "animatedImage",
]


def main(arguments):
    options = {}
    for flag in ("--json", "--csv"):
        if flag in arguments:
            index = arguments.index(flag)
            options[flag] = arguments[index + 1]
            arguments = arguments[:index] + arguments[index + 2 :]
    passes = []
    rows = []
    for number, directory in enumerate(arguments, 1):
        directory = Path(directory)
        summary = json.loads((directory / "summary.json").read_text())
        passes.append({"pass": number, "summary": summary})
        for result in summary["results"]:
            frames = json.loads(
                (directory / f"{result['id']}-{result['mode']}-frames.json").read_text()
            )
            for index, at in enumerate(frames["times"][1:]):
                rows.append(
                    [number, result["id"], result["mode"], index + 1, round(at, 1)]
                    + [frames["changes"][tile][index] for tile in TILES]
                )
    first = passes[0]["summary"]
    table = {}
    for mode in ("main", "idle"):
        trials = [
            result
            for entry in passes
            for result in entry["summary"]["results"]
            if result["mode"] == mode
        ]
        windows = [result["summary"]["window"]["durationMs"] for result in trials]
        table[mode] = {
            "trials": len(trials),
            "windowMedianMs": round(median(windows), 1),
            "windowRangeMs": [round(min(windows), 1), round(max(windows), 1)],
            "tiles": {},
        }
        for tile in TILES:
            spans = [result["summary"]["duringWork"][tile] for result in trials]
            table[mode]["tiles"][tile] = {
                "longestStillMedianMs": round(median(span["longestStillMs"] for span in spans), 1),
                "updating": sum(1 for span in spans if span["updating"]),
                "longestStillMaxMs": round(max(span["longestStillMs"] for span in spans), 1),
            }
    print(first["ready"]["device"], first["ready"]["fingerprint"])
    for mode, entry in table.items():
        print(f"{mode}: {entry['trials']} trials, window median {entry['windowMedianMs']} ms {entry['windowRangeMs']}")
        for tile, value in entry["tiles"].items():
            print(
                f"  {tile:<14} {value['longestStillMedianMs']:>6} ms median still,"
                f" {value['updating']}/{entry['trials']} kept changing, max still {value['longestStillMaxMs']} ms"
            )
    if "--json" in options:
        Path(options["--json"]).write_text(
            json.dumps(
                {
                    "generatedFrom": "benchmarks/android-renderthread-summary.py over android-renderthread.mjs passes",
                    "device": first["device"],
                    "ready": first["ready"],
                    "passes": [
                        {
                            "pass": entry["pass"],
                            "results": [
                                {key: result[key] for key in ("id", "mode", "hostLoad", "app", "video", "summary")}
                                for result in entry["summary"]["results"]
                            ],
                        }
                        for entry in passes
                    ],
                    "table": table,
                },
                indent=1,
            )
            + "\n"
        )
    if "--csv" in options:
        with open(options["--csv"], "w", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(["pass", "trial", "mode", "frame", "timeMs", *TILES])
            writer.writerows(rows)


if __name__ == "__main__":
    main(sys.argv[1:])
