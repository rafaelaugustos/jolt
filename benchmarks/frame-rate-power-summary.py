"""Summarize a frame-rate lab power run (`--power-run`) block by block and per policy.

  python3 benchmarks/frame-rate-power-summary.py RUN.json [--trace IOS.trace] [--json OUT]

Android runs carry the app's own samples: once a second the fuel gauge's current and
voltage, the frames the window drew and the display refresh rate. Only measurement
segments on battery count. iOS runs carry each block's wall-clock window; pass the
Instruments trace recorded over the run (Power Profiler and Display, all processes) and
each window is cut out of its tables.

Blocks alternate the policies (ABBA BAAB by default), so each consecutive pair holds one
block of each; the difference is reported per pair as well as overall.
"""

import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime
from pathlib import Path
from statistics import mean, median


def android_blocks(run):
    probe = run["android"]
    columns = probe["columns"]
    samples = [dict(zip(columns, row)) for row in probe["samples"]]
    marks = probe["segments"] + [[samples[-1]["elapsedMs"] + 1, "end"]]
    blocks = []
    for (start, label), (end, _next) in zip(marks, marks[1:]):
        if not label.startswith("measure"):
            continue
        _, index, policy = label.split()
        rows = [s for s in samples if start <= s["elapsedMs"] < end]
        unplugged = [s for s in rows if s["plugged"] == 0]
        if not unplugged:
            blocks.append({"index": int(index), "policy": policy, "samples": 0})
            continue
        power = [abs(s["currentNowMicroA"]) * s["voltageMilliV"] / 1e6 for s in unplugged]
        seconds = (unplugged[-1]["elapsedMs"] - unplugged[0]["elapsedMs"]) / 1000
        charge = unplugged[0]["chargeCounterMicroAh"] - unplugged[-1]["chargeCounterMicroAh"]
        rates = [round(s["refreshHz"]) for s in unplugged]
        blocks.append(
            {
                "index": int(index),
                "policy": policy,
                "samples": len(unplugged),
                "pluggedSamples": len(rows) - len(unplugged),
                "powerMw": round(mean(power), 1),
                "powerMedianMw": round(median(power), 1),
                "currentMa": round(mean(abs(s["currentNowMicroA"]) for s in unplugged) / 1000, 1),
                "currentSignedMa": round(mean(s["currentNowMicroA"] for s in unplugged) / 1000, 1),
                "chargeCounterMa": round(charge / 1000 / (seconds / 3600), 1) if seconds > 0 else None,
                "framesPerSecond": round(mean(s["frames"] for s in unplugged), 1),
                "refreshHz": {str(rate): rates.count(rate) for rate in sorted(set(rates))},
                "temperatureC": [unplugged[0]["temperatureDeciC"] / 10, unplugged[-1]["temperatureDeciC"] / 10],
                "thermalStatusMax": max(s["thermalStatus"] for s in unplugged),
                "capacityPercent": [unplugged[0]["capacityPercent"], unplugged[-1]["capacityPercent"]],
            }
        )
    return blocks


def table(trace, schema):
    xml = subprocess.run(
        ["xcrun", "xctrace", "export", "--input", str(trace), "--xpath",
         f'/trace-toc/run[@number="1"]/data/table[@schema="{schema}"]'],
        capture_output=True, text=True,
    )
    if xml.returncode or not xml.stdout.strip():
        return []
    node = ET.fromstring(xml.stdout).find("node")
    if node is None:
        return []
    columns = [col.findtext("mnemonic") for col in node.find("schema").findall("col")]
    values, rows = {}, []
    for row in node.findall("row"):
        record = {}
        for name, cell in zip(columns, list(row)):
            if "ref" in cell.attrib:
                cell = values[cell.attrib["ref"]]
            elif "id" in cell.attrib:
                values[cell.attrib["id"]] = cell
            record[name] = cell
        rows.append(record)
    return rows


def number(cell):
    if cell is None or cell.tag == "sentinel":
        return None
    text = cell.text if cell.text and cell.text.strip() else cell.attrib.get("fmt", "")
    match = re.search(r"-?\d+(\.\d+)?", text or "")
    return float(match.group()) if match else None


def trace_start(trace):
    toc = subprocess.run(
        ["xcrun", "xctrace", "export", "--input", str(trace), "--toc"],
        capture_output=True, text=True, check=True,
    ).stdout
    text = ET.fromstring(toc).find("run/info/summary/start-date").text
    return datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp() * 1000


def ios_blocks(run, trace, process="demo"):
    start = trace_start(trace)
    at = lambda row, key="start": start + int(row[key].text) / 1e6 if key in row else None
    power = [(at(r), number(r.get("power-usage"))) for r in table(trace, "SystemPowerLevel")]
    vsyncs = sorted(at(r, "timestamp") for r in table(trace, "display-vsyncs-interval") if "timestamp" in r)
    surfaces = [(at(r), number(r.get("count"))) for r in table(trace, "displayed-surfaces-per-second")]
    impact = []
    for row in table(trace, "ProcessSubsystemPowerImpact"):
        name = row.get("process-name")
        if name is not None and process in name.attrib.get("fmt", "") + (name.text or ""):
            impact.append((at(row), row))
    blocks = []
    for block in run["blocks"]:
        if "measureFrom" not in block or "measureTo" not in block:
            continue
        lo, hi = block["measureFrom"], block["measureTo"]
        inside = lambda t: t is not None and lo <= t < hi
        levels = [value for t, value in power if inside(t) and value is not None]
        beats = [t for t in vsyncs if inside(t)]
        shown = [value for t, value in surfaces if inside(t) and value is not None]
        scores = {"cpu": 0.0, "gpu": 0.0, "display": 0.0}
        for t, row in impact:
            if inside(t):
                for key in scores:
                    value = number(row.get(f"{key}-impact"))
                    if value is not None:
                        scores[key] += value
        blocks.append(
            {
                "index": block["index"],
                "policy": block["policy"],
                "systemPercentPerHour": round(mean(levels), 2) if levels else None,
                "powerSamples": len(levels),
                "vsyncHz": round((len(beats) - 1) / ((beats[-1] - beats[0]) / 1000), 1) if len(beats) > 1 else None,
                "displayedPerSecond": round(mean(shown), 1) if shown else None,
                "impact": {key: round(value, 2) for key, value in scores.items()},
                "atStart": block.get("atStart"),
                "atEnd": block.get("atEnd"),
            }
        )
    return blocks


def compare(blocks, key):
    by = {"maximum": [], "motion": []}
    for block in blocks:
        if block.get(key) is not None:
            by[block["policy"]].append(block[key])
    pairs = []
    ordered = sorted(blocks, key=lambda block: block["index"])
    for a, b in zip(ordered[::2], ordered[1::2]):
        values = {a["policy"]: a.get(key), b["policy"]: b.get(key)}
        if None not in values.values() and set(values) == {"maximum", "motion"}:
            pairs.append(round(values["motion"] - values["maximum"], 2))
    result = {
        policy: round(mean(values), 2) if values else None for policy, values in by.items()
    }
    result["motionMinusMaximumPerPair"] = pairs
    if pairs and result["maximum"]:
        result["meanChangePercent"] = round(100 * mean(pairs) / result["maximum"], 1)
    return result


def main(arguments):
    options = {}
    for flag in ("--trace", "--json"):
        if flag in arguments:
            index = arguments.index(flag)
            options[flag] = arguments[index + 1]
            arguments = arguments[:index] + arguments[index + 2 :]
    run = json.loads(Path(arguments[0]).read_text())
    if run.get("android"):
        blocks = android_blocks(run)
        keys = ["powerMw", "currentMa", "chargeCounterMa", "framesPerSecond"]
    else:
        blocks = ios_blocks(run, options["--trace"])
        keys = ["systemPercentPerHour", "vsyncHz", "displayedPerSecond"]
    for block in blocks:
        print(json.dumps(block))
    summary = {key: compare(blocks, key) for key in keys}
    for key, value in summary.items():
        print(key, json.dumps(value))
    if "--json" in options:
        Path(options["--json"]).write_text(
            json.dumps({"device": run["device"], "order": run["order"], "settleSeconds": run["settleSeconds"],
                        "blockSeconds": run["blockSeconds"], "blocks": blocks, "summary": summary}, indent=2) + "\n"
        )


if __name__ == "__main__":
    main(sys.argv[1:])
