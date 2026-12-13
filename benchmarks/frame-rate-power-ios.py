"""Summarize Instruments traces of the demo's frame-rate lab; pass TRACE [...] [--json OUT].

Record each trace on a physical iPhone with the lab open under one policy:

    xcrun devicectl device process launch --device UDID --terminate-existing \\
      org.nativescript.jolt.benchmark --frame-rate-lab --frame-rate=motion
    xcrun xctrace record --instrument 'Power Profiler' --instrument 'Display' \\
      --instrument 'Thermal State' --device UDID --all-processes --time-limit 60s \\
      --output motion-1.trace

Reports the display's vsync rate, the displayed surfaces per second, the demo process's
power impact scores and the system power level. Power Profiler reports system power only on battery, so a charging
iPhone shows 0 %/hr there.
"""

import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from statistics import mean

PROCESS = "demo"


def table(trace, schema):
    xml = subprocess.run(
        [
            "xcrun", "xctrace", "export", "--input", str(trace), "--xpath",
            f'/trace-toc/run[@number="1"]/data/table[@schema="{schema}"]',
        ],
        capture_output=True, text=True,
    )
    if xml.returncode:
        return []
    root = ET.fromstring(xml.stdout)
    node = root.find("node")
    if node is None:
        return []
    columns = [col.findtext("mnemonic") for col in node.find("schema").findall("col")]
    values = {}
    rows = []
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


def summarize(trace):
    swaps = [number(row.get("count")) for row in table(trace, "displayed-surfaces-per-second")]
    swaps = [value for value in swaps if value is not None]
    impact = {"cpu": 0.0, "gpu": 0.0, "display": 0.0}
    for row in table(trace, "ProcessSubsystemPowerImpact"):
        name = row.get("process-name")
        if name is None or PROCESS not in (name.attrib.get("fmt", "") + (name.text or "")):
            continue
        for key in impact:
            value = number(row.get(f"{key}-impact"))
            if value is not None:
                impact[key] += value
    vsyncs = sorted(
        int(row["timestamp"].text)
        for row in table(trace, "display-vsyncs-interval")
        if "timestamp" in row
    )
    span = (vsyncs[-1] - vsyncs[0]) / 1e9 if len(vsyncs) > 1 else 0
    power = [number(row.get("power-usage")) for row in table(trace, "SystemPowerLevel")]
    power = [value for value in power if value is not None]
    thermal = sorted(
        {
            row["thermal-state"].attrib.get("fmt", "")
            for schema in ("SystemThermalState", "device-thermal-state-intervals")
            for row in table(trace, schema)
            if "thermal-state" in row
        }
    )
    return {
        "vsyncHz": round((len(vsyncs) - 1) / span, 1) if span else None,
        "displayedPerSecond": round(mean(swaps), 1) if swaps else None,
        "seconds": len(swaps),
        "impact": {key: round(value, 2) for key, value in impact.items()},
        "systemPercentPerHour": round(mean(power), 2) if power else None,
        "charging": bool(table(trace, "DeviceChargingState")),
        "thermal": thermal,
    }


def main(arguments):
    output = None
    if "--json" in arguments:
        index = arguments.index("--json")
        output = arguments[index + 1]
        arguments = arguments[:index] + arguments[index + 2 :]
    report = {}
    for trace in arguments:
        report[Path(trace).name] = result = summarize(trace)
        print(Path(trace).name, json.dumps(result))
    if output:
        Path(output).write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])
