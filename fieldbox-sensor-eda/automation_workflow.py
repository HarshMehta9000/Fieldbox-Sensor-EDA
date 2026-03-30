"""
Automation Workflow
Orchestrates the full pipeline: Format → Analyze → Convert Reports → Narrate
Designed to be called from shell scripts or automation platforms.
"""

import sys
import json
import argparse
from pathlib import Path
from data_formatter import format_sensor_data
from eda_template import run_eda
from report_converter import ReportConverter
from narrator import generate_narrative


def run_pipeline(data_dir, site_id=None, box_id=None, output_dir="output"):
    """
    Full pipeline:
      1. Format raw CSVs (explode timestamps)
      2. Run EDA (quality checks, anomaly detection, visualizations)
      3. Convert JSON report → Markdown + CSV tables
      4. Generate plain-English narrative summary
    """
    print("=" * 60)
    print("SENSOR DATA ANALYSIS PIPELINE")
    print("=" * 60)

    results = {"status": "running", "steps": {}, "output_dir": output_dir}

    # Load config if available
    config_path = Path("config.json")
    config = {}
    if config_path.exists():
        with open(config_path) as f:
            config = json.load(f)

    sensor_mapping = config.get("sensor_mapping", {})
    site = site_id or config.get("site_id", "unknown")
    box = box_id or config.get("box_id", "unknown")

    # Step 1: Format
    print("\n[1/4] Formatting sensor data...")
    try:
        formatted_dir = format_sensor_data(data_dir, output_dir + "/formatted")
        results["steps"]["format"] = "ok"
    except Exception as e:
        results["steps"]["format"] = f"error: {e}"
        print(f"  FAILED: {e}")
        results["status"] = "error"
        return results

    # Step 2: EDA
    print("\n[2/4] Running analysis...")
    try:
        run_eda(
            data_dir=str(formatted_dir),
            site_id=site, box_id=box,
            sensor_mapping=sensor_mapping,
            output_dir=output_dir,
        )
        results["steps"]["analysis"] = "ok"
    except Exception as e:
        results["steps"]["analysis"] = f"error: {e}"
        print(f"  FAILED: {e}")
        results["status"] = "error"
        return results

    # Step 3: Convert reports
    print("\n[3/4] Converting reports...")
    json_report = Path(output_dir) / "analysis_report.json"
    try:
        if json_report.exists():
            ReportConverter(json_report, output_dir).convert_all()
            results["steps"]["reports"] = "ok"
        else:
            results["steps"]["reports"] = "skipped: no JSON report"
    except Exception as e:
        results["steps"]["reports"] = f"error: {e}"

    # Step 4: Narrative summary
    print("\n[4/4] Generating narrative summary...")
    try:
        if json_report.exists():
            generate_narrative(json_report, output_dir)
            results["steps"]["narrative"] = "ok"
        else:
            results["steps"]["narrative"] = "skipped"
    except Exception as e:
        results["steps"]["narrative"] = f"error: {e}"

    # Save workflow results
    results["status"] = "completed"
    results["all_ok"] = all("error" not in str(v) for v in results["steps"].values())
    with open(Path(output_dir) / "workflow_results.json", "w") as f:
        json.dump(results, f, indent=2)

    print("\n" + "=" * 60)
    print("PIPELINE COMPLETE")
    print(f"All outputs in: {output_dir}/")
    print("=" * 60)
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Sensor Data Analysis Pipeline")
    parser.add_argument("data_dir", nargs="?", default=None, help="CSV directory (default: data/)")
    parser.add_argument("--site-id", help="Site identifier")
    parser.add_argument("--box-id", help="Box identifier")
    parser.add_argument("--output", default="output", help="Output directory")
    args = parser.parse_args()

    data = args.data_dir
    if data is None:
        data = "data" if Path("data").exists() and list(Path("data").glob("*.csv")) else "."

    result = run_pipeline(data, args.site_id, args.box_id, args.output)
    sys.exit(0 if result["status"] == "completed" else 1)
