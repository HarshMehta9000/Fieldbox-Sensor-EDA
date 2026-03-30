"""
Report Converter
Transforms the JSON analysis report into human-readable outputs:
  - Markdown report (ANALYSIS_REPORT.md)
  - CSV summary tables (quality, statistics, gaps, anomalies)
"""

import json
import pandas as pd
from pathlib import Path
from datetime import datetime


class ReportConverter:
    def __init__(self, json_path, output_dir="output"):
        self.json_path = Path(json_path)
        self.out = Path(output_dir)
        self.out.mkdir(exist_ok=True)
        with open(self.json_path) as f:
            self.report = json.load(f)

    def convert_all(self):
        print("Converting report...")
        self._markdown()
        self._csv_quality()
        self._csv_statistics()
        self._csv_sampling()
        self._csv_gaps()
        self._csv_anomalies()
        self._csv_summary()
        print(f"  All reports saved to {self.out}/")

    def _markdown(self):
        md = []
        meta = self.report["metadata"]
        summ = self.report["summary"]

        md.append(f"# Sensor Data Analysis Report\n")
        md.append(f"**Generated:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n")
        md.append(f"**Site:** {meta['site_id']}  |  **Box:** {meta['box_id']}  |  **Sensors:** {meta['total_sensors']}\n\n---\n\n")
        md.append(f"## Summary\n\n")
        md.append(f"- Total records: {summ['total_records']:,}\n")
        md.append(f"- Average quality: {summ['data_quality_avg']:.1f}/100\n")
        md.append(f"- Anomalies detected: {summ['total_anomalies']}\n\n")

        md.append("## Quality Overview\n\n")
        md.append("| Sensor | Records | Quality | Missing | Gaps |\n")
        md.append("|--------|---------|---------|---------|------|\n")
        for name, q in self.report["data_quality"].items():
            md.append(f"| {name} | {q['total_records']:,} | {q['quality_score']}/100 | {q['missing_values']} | {len(q['data_gaps'])} |\n")
        md.append("\n")

        md.append("## Sensor Details\n\n")
        for name, q in self.report["data_quality"].items():
            s = q["value_stats"]
            t = q["time_span"]
            md.append(f"### {name}\n\n")
            md.append(f"Mean: {s['mean']:.4f} | Std: {s['std']:.4f} | Min: {s['min']:.4f} | Max: {s['max']:.4f}\n\n")
            md.append(f"Time: {t['start']} → {t['end']} ({t['duration_hours']:.2f} hrs)\n\n")
            anom = self.report["anomalies"].get(name, {})
            if anom.get("count", 0) > 0:
                md.append(f"**Anomalies:** {anom['count']} ({anom['percentage']:.2f}%)\n\n")
            if q["data_gaps"]:
                md.append(f"**Data gaps:** {len(q['data_gaps'])}\n\n")
            md.append("---\n\n")

        with open(self.out / "ANALYSIS_REPORT.md", "w") as f:
            f.write("".join(md))
        print("  ANALYSIS_REPORT.md")

    def _csv_quality(self):
        rows = []
        for name, q in self.report["data_quality"].items():
            rows.append({
                "Sensor": name, "Records": q["total_records"],
                "Quality": q["quality_score"], "Missing": q["missing_values"],
                "Duplicates": q["duplicate_timestamps"], "Gaps": len(q["data_gaps"]),
                "Start": q["time_span"]["start"], "End": q["time_span"]["end"],
                "Duration_Hours": q["time_span"]["duration_hours"],
            })
        pd.DataFrame(rows).to_csv(self.out / "01_Data_Quality_Summary.csv", index=False)
        print("  01_Data_Quality_Summary.csv")

    def _csv_statistics(self):
        rows = []
        for name, q in self.report["data_quality"].items():
            s = q["value_stats"]
            rows.append({"Sensor": name, **s})
        pd.DataFrame(rows).to_csv(self.out / "02_Sensor_Statistics.csv", index=False)
        print("  02_Sensor_Statistics.csv")

    def _csv_sampling(self):
        rows = []
        for name, q in self.report["data_quality"].items():
            rows.append({"Sensor": name, **q["sampling_stats"]})
        pd.DataFrame(rows).to_csv(self.out / "03_Sampling_Information.csv", index=False)
        print("  03_Sampling_Information.csv")

    def _csv_gaps(self):
        rows = []
        for name, q in self.report["data_quality"].items():
            for g in q["data_gaps"]:
                rows.append({"Sensor": name, "Start": g["start"], "End": g["end"],
                             "Duration_Sec": g["duration_seconds"]})
        if rows:
            pd.DataFrame(rows).to_csv(self.out / "04_Data_Gaps.csv", index=False)
            print("  04_Data_Gaps.csv")

    def _csv_anomalies(self):
        rows = [{"Sensor": n, "Count": a["count"], "Percentage": a["percentage"]}
                for n, a in self.report["anomalies"].items()]
        pd.DataFrame(rows).to_csv(self.out / "05_Anomalies_Summary.csv", index=False)
        print("  05_Anomalies_Summary.csv")

    def _csv_summary(self):
        rows = []
        for name in self.report["data_quality"]:
            q = self.report["data_quality"][name]
            a = self.report["anomalies"].get(name, {})
            rows.append({
                "Sensor": name, "Records": q["total_records"],
                "Quality": q["quality_score"],
                "Anomalies": a.get("count", 0),
                "Mean": q["value_stats"]["mean"],
                "Std": q["value_stats"]["std"],
                "Min": q["value_stats"]["min"],
                "Max": q["value_stats"]["max"],
            })
        pd.DataFrame(rows).to_csv(self.out / "00_Complete_Summary.csv", index=False)
        print("  00_Complete_Summary.csv")


if __name__ == "__main__":
    import sys
    jp = sys.argv[1] if len(sys.argv) > 1 else "output/analysis_report.json"
    od = sys.argv[2] if len(sys.argv) > 2 else "output"
    ReportConverter(jp, od).convert_all()
