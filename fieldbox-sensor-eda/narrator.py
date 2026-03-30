"""
EDA Summary Narrator
Reads the JSON analysis report and generates a plain-English narrative
for each sensor — describing behavior, trends, and concerns.

Output: NARRATIVE_SUMMARY.md
"""

import json
from pathlib import Path
from datetime import datetime
import sys


def narrate_sensor(name, quality, anomaly_info):
    """Generate a natural-language paragraph describing one sensor."""
    stats = quality["value_stats"]
    span = quality["time_span"]
    sampling = quality["sampling_stats"]
    score = quality["quality_score"]
    gaps = quality["data_gaps"]
    missing = quality["missing_values"]
    dupes = quality["duplicate_timestamps"]
    anom_count = anomaly_info.get("count", 0)
    anom_pct = anomaly_info.get("percentage", 0)

    lines = []

    # Opening: what is this sensor doing?
    value_range = stats["max"] - stats["min"]
    cv = (stats["std"] / abs(stats["mean"]) * 100) if stats["mean"] != 0 else 0

    if cv < 1:
        behavior = "extremely stable with near-zero variance"
    elif cv < 5:
        behavior = "relatively stable with minor fluctuations"
    elif cv < 20:
        behavior = "moderately variable"
    else:
        behavior = "highly variable with wide swings"

    lines.append(
        f"**{name}** recorded {quality['total_records']:,} data points over "
        f"{span['duration_hours']:.1f} hours. The signal is {behavior}, "
        f"ranging from {stats['min']:.4f} to {stats['max']:.4f} "
        f"(mean {stats['mean']:.4f}, std {stats['std']:.4f})."
    )

    # Sampling regularity
    if sampling["std_interval_seconds"] is not None:
        jitter = sampling["std_interval_seconds"]
        mean_int = sampling["mean_interval_seconds"]
        if jitter < 1:
            lines.append(
                f"Sampling is highly regular at ~{mean_int:.1f}s intervals with negligible jitter."
            )
        elif jitter < mean_int * 0.1:
            lines.append(
                f"Sampling averages {mean_int:.1f}s with minor jitter ({jitter:.1f}s std)."
            )
        else:
            lines.append(
                f"Sampling is irregular — mean interval {mean_int:.1f}s but jitter is high "
                f"({jitter:.1f}s std), which may indicate connectivity or buffering issues."
            )

    # Quality assessment
    if score >= 95:
        lines.append(f"Data quality is excellent ({score}/100).")
    elif score >= 80:
        concerns = []
        if missing > 0:
            concerns.append(f"{missing} missing values")
        if dupes > 0:
            concerns.append(f"{dupes} duplicate timestamps")
        if gaps:
            concerns.append(f"{len(gaps)} data gap(s)")
        lines.append(
            f"Data quality is good ({score}/100) with minor issues: {', '.join(concerns)}."
        )
    else:
        lines.append(
            f"Data quality needs attention ({score}/100). "
            f"Found {missing} missing values, {dupes} duplicates, and {len(gaps)} gap(s)."
        )

    # Gaps detail
    if gaps:
        longest = max(gaps, key=lambda g: g["duration_seconds"])
        dur_min = longest["duration_seconds"] / 60
        lines.append(
            f"The longest data gap spans {dur_min:.1f} minutes "
            f"(from {longest['start'][:19]} to {longest['end'][:19]})."
        )

    # Anomalies
    if anom_count == 0:
        lines.append("No anomalies were detected in this sensor.")
    elif anom_pct < 1:
        lines.append(
            f"{anom_count} anomalies flagged ({anom_pct:.2f}% of readings) — "
            f"a small number that likely represents isolated spikes rather than a systemic issue."
        )
    else:
        lines.append(
            f"{anom_count} anomalies detected ({anom_pct:.2f}% of readings). "
            f"This is elevated and warrants investigation — check for environmental "
            f"disturbances or sensor calibration drift."
        )

    return " ".join(lines)


def generate_narrative(json_path, output_dir="output"):
    """Read the analysis JSON and produce NARRATIVE_SUMMARY.md."""
    with open(json_path) as f:
        report = json.load(f)

    meta = report["metadata"]
    summ = report["summary"]

    md = []
    md.append("# Sensor Analysis — Plain-English Summary\n\n")
    md.append(f"*Auto-generated {datetime.now().strftime('%Y-%m-%d %H:%M')}*\n\n")
    md.append(
        f"This report covers **{summ['total_sensors']} sensors** "
        f"({summ['total_records']:,} total records) from site `{meta['site_id']}`, "
        f"box `{meta['box_id']}`. "
        f"Overall data quality averages **{summ['data_quality_avg']:.1f}/100** "
        f"with **{summ['total_anomalies']} anomalies** detected across all sensors.\n\n"
    )
    md.append("---\n\n")

    for name in report["data_quality"]:
        q = report["data_quality"][name]
        a = report["anomalies"].get(name, {"count": 0, "percentage": 0})
        paragraph = narrate_sensor(name, q, a)
        md.append(f"{paragraph}\n\n---\n\n")

    # Overall assessment
    md.append("## Overall Assessment\n\n")
    if summ["data_quality_avg"] >= 90 and summ["total_anomalies"] == 0:
        md.append(
            "All sensors are operating within normal parameters. "
            "No immediate action required.\n"
        )
    elif summ["data_quality_avg"] >= 80:
        bad = [n for n, q in report["data_quality"].items() if q["quality_score"] < 80]
        md.append(
            "Most sensors are healthy. "
        )
        if bad:
            md.append(f"Sensors needing attention: **{', '.join(bad)}**. ")
        if summ["total_anomalies"] > 0:
            md.append(
                f"A total of {summ['total_anomalies']} anomalies were flagged — "
                f"review the anomaly plots to determine if intervention is needed.\n"
            )
    else:
        md.append(
            f"Data quality is below acceptable thresholds (avg {summ['data_quality_avg']:.1f}/100). "
            f"Recommend checking sensor connectivity, power supply, and calibration.\n"
        )

    out_path = Path(output_dir) / "NARRATIVE_SUMMARY.md"
    with open(out_path, "w") as f:
        f.write("".join(md))

    print(f"Narrative summary saved to {out_path}")
    return out_path


if __name__ == "__main__":
    jp = sys.argv[1] if len(sys.argv) > 1 else "output/analysis_report.json"
    od = sys.argv[2] if len(sys.argv) > 2 else "output"
    generate_narrative(jp, od)
