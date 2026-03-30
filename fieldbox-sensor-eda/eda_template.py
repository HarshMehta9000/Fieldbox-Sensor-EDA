"""
Sensor EDA Analyzer
Core analysis engine: data quality checks, anomaly detection (IQR/z-score),
time series + statistical visualizations, correlation matrix, JSON report generation.
"""

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from pathlib import Path
from datetime import datetime
import json
import warnings
warnings.filterwarnings("ignore")

sns.set_style("whitegrid")
plt.rcParams["figure.figsize"] = (14, 8)


class SensorAnalyzer:
    """Load, analyze, and visualize multi-sensor time series data."""

    def __init__(self, data_dir, site_id="unknown", box_id="unknown"):
        self.data_dir = Path(data_dir)
        self.site_id = site_id
        self.box_id = box_id
        self.data = {}
        self.quality = {}
        self.anomalies = {}

    # ------------------------------------------------------------------
    # Data loading
    # ------------------------------------------------------------------
    def load(self, sensor_mapping=None):
        """Load CSVs from data_dir. Prefer formatted/ subfolder if present."""
        fmt = self.data_dir / "formatted"
        src = fmt if fmt.exists() and list(fmt.glob("*.csv")) else self.data_dir
        csv_files = sorted(src.glob("*.csv"))

        if not csv_files:
            raise FileNotFoundError(f"No CSV files in {src}")

        print(f"Loading {len(csv_files)} sensor files from {src}...")
        for f in csv_files:
            name = (sensor_mapping or {}).get(f.name, f.stem)
            try:
                df = pd.read_csv(f)
                if "time" in df.columns:
                    df["time"] = pd.to_datetime(df["time"])
                elif "date" in df.columns and "time_only" in df.columns:
                    df["time"] = pd.to_datetime(
                        df["date"].astype(str) + " " + df["time_only"].astype(str)
                    )
                df = df.sort_values("time").reset_index(drop=True)
                df["sensor"] = name
                self.data[name] = df
                print(f"  {name}: {len(df):,} records")
            except Exception as e:
                print(f"  ERROR {f.name}: {e}")
        return self

    # ------------------------------------------------------------------
    # Quality checks
    # ------------------------------------------------------------------
    def check_quality(self, gap_threshold_sec=30):
        """Assess each sensor for missing values, duplicates, gaps, and stats."""
        print("\nRunning quality checks...")
        for name, df in self.data.items():
            gaps = self._find_gaps(df, gap_threshold_sec)
            score = 100
            missing = int(df["value"].isna().sum())
            dupes = int(df["time"].duplicated().sum())
            if missing > 0:
                score -= 10
            if dupes > 0:
                score -= 10
            score -= len(gaps) * 5
            score = max(score, 0)

            self.quality[name] = {
                "total_records": len(df),
                "missing_values": missing,
                "duplicate_timestamps": dupes,
                "time_span": {
                    "start": df["time"].min().isoformat(),
                    "end": df["time"].max().isoformat(),
                    "duration_hours": round(
                        (df["time"].max() - df["time"].min()).total_seconds() / 3600, 2
                    ),
                },
                "sampling_stats": {
                    "mean_interval_seconds": round(df["time"].diff().mean().total_seconds(), 2),
                    "median_interval_seconds": round(df["time"].diff().median().total_seconds(), 2),
                    "std_interval_seconds": round(df["time"].diff().std().total_seconds(), 2)
                    if pd.notna(df["time"].diff().std())
                    else None,
                },
                "value_stats": {
                    "mean": round(float(df["value"].mean()), 4),
                    "std": round(float(df["value"].std()), 4),
                    "min": round(float(df["value"].min()), 4),
                    "max": round(float(df["value"].max()), 4),
                    "median": round(float(df["value"].median()), 4),
                },
                "data_gaps": gaps,
                "quality_score": score,
            }
            icon = "OK" if score >= 90 else "WARN" if score >= 70 else "FAIL"
            print(f"  [{icon}] {name}: {score}/100  (missing={missing}, gaps={len(gaps)})")
        return self.quality

    def _find_gaps(self, df, threshold_sec):
        gaps = []
        diffs = df["time"].diff()
        for idx, d in enumerate(diffs):
            if pd.notna(d) and d.total_seconds() > threshold_sec:
                gaps.append({
                    "start": df.iloc[idx - 1]["time"].isoformat(),
                    "end": df.iloc[idx]["time"].isoformat(),
                    "duration_seconds": round(d.total_seconds(), 1),
                })
        return gaps

    # ------------------------------------------------------------------
    # Anomaly detection
    # ------------------------------------------------------------------
    def detect_anomalies(self, method="iqr", threshold=3.0):
        """Flag outliers per sensor using IQR or z-score."""
        print(f"\nDetecting anomalies (method={method}, threshold={threshold})...")
        for name, df in self.data.items():
            vals = df["value"].values
            if method == "iqr":
                q1, q3 = np.percentile(vals, [25, 75])
                iqr = q3 - q1
                mask = (vals < q1 - threshold * iqr) | (vals > q3 + threshold * iqr)
            else:
                mu, sigma = np.mean(vals), np.std(vals)
                mask = np.abs((vals - mu) / sigma) > threshold

            anom = df[mask]
            self.anomalies[name] = {
                "count": len(anom),
                "percentage": round(len(anom) / len(df) * 100, 2),
                "records": anom[["time", "value"]].to_dict("records") if len(anom) > 0 else [],
            }
            if len(anom) > 0:
                print(f"  ALERT {name}: {len(anom)} anomalies ({self.anomalies[name]['percentage']}%)")
            else:
                print(f"  OK    {name}: clean")
        return self.anomalies

    # ------------------------------------------------------------------
    # Visualizations
    # ------------------------------------------------------------------
    def visualize(self, output_dir="output"):
        out = Path(output_dir)
        out.mkdir(exist_ok=True)
        print("\nGenerating visualizations...")
        self._plot_timeseries(out)
        self._plot_stats(out)
        self._plot_anomalies(out)
        if len(self.data) > 1:
            self._plot_correlations(out)
        print(f"  Saved to {out}/")

    def _plot_timeseries(self, out):
        n = len(self.data)
        fig, axes = plt.subplots(n, 1, figsize=(16, 4 * n))
        if n == 1:
            axes = [axes]
        for i, (name, df) in enumerate(self.data.items()):
            ax = axes[i]
            ax.plot(df["time"], df["value"], lw=1, alpha=0.7, label="Values")
            if name in self.anomalies and self.anomalies[name]["count"] > 0:
                adf = pd.DataFrame(self.anomalies[name]["records"])
                adf["time"] = pd.to_datetime(adf["time"])
                ax.scatter(adf["time"], adf["value"], c="red", s=50, alpha=0.6, label="Anomalies", zorder=5)
            mu = df["value"].mean()
            sd = df["value"].std()
            ax.axhline(mu, color="green", ls="--", alpha=0.5, label=f"Mean: {mu:.3f}")
            ax.fill_between(df["time"], mu - sd, mu + sd, alpha=0.15, color="green", label="±1σ")
            ax.set_title(f"{name}", fontsize=12, fontweight="bold")
            ax.set_ylabel("Value")
            ax.legend(loc="best")
            ax.grid(True, alpha=0.3)
        plt.tight_layout()
        plt.savefig(out / "01_time_series.png", dpi=150, bbox_inches="tight")
        plt.close()

    def _plot_stats(self, out):
        sensors = list(self.data.keys())
        fig, axes = plt.subplots(2, 2, figsize=(14, 10))
        axes[0, 0].boxplot([self.data[s]["value"].values for s in sensors], labels=sensors, vert=True)
        axes[0, 0].set_title("Value Distribution", fontweight="bold")
        axes[0, 0].tick_params(axis="x", rotation=45)
        means = [self.data[s]["value"].mean() for s in sensors]
        axes[0, 1].bar(sensors, means, alpha=0.7, color="steelblue")
        axes[0, 1].set_title("Mean Values", fontweight="bold")
        axes[0, 1].tick_params(axis="x", rotation=45)
        ranges = [self.data[s]["value"].max() - self.data[s]["value"].min() for s in sensors]
        axes[1, 0].bar(sensors, ranges, alpha=0.7, color="coral")
        axes[1, 0].set_title("Value Range (Max − Min)", fontweight="bold")
        axes[1, 0].tick_params(axis="x", rotation=45)
        stds = [self.data[s]["value"].std() for s in sensors]
        axes[1, 1].bar(sensors, stds, alpha=0.7, color="mediumseagreen")
        axes[1, 1].set_title("Standard Deviation", fontweight="bold")
        axes[1, 1].tick_params(axis="x", rotation=45)
        plt.tight_layout()
        plt.savefig(out / "02_statistics.png", dpi=150, bbox_inches="tight")
        plt.close()

    def _plot_anomalies(self, out):
        n = len(self.data)
        fig, axes = plt.subplots(n, 1, figsize=(16, 4 * n))
        if n == 1:
            axes = [axes]
        for i, (name, df) in enumerate(self.data.items()):
            ax = axes[i]
            anom_times = set()
            if name in self.anomalies and self.anomalies[name]["count"] > 0:
                anom_times = {pd.to_datetime(r["time"]) for r in self.anomalies[name]["records"]}
            normal = df[~df["time"].isin(anom_times)]
            ax.scatter(normal["time"], normal["value"], s=10, alpha=0.5, c="blue", label="Normal")
            if anom_times:
                adf = pd.DataFrame(self.anomalies[name]["records"])
                adf["time"] = pd.to_datetime(adf["time"])
                ax.scatter(adf["time"], adf["value"], s=100, c="red", alpha=0.8, marker="x", label="Anomalies", zorder=5)
            ax.set_title(f"{name} — Anomaly Detection", fontweight="bold")
            ax.set_ylabel("Value")
            ax.legend()
            ax.grid(True, alpha=0.3)
        plt.tight_layout()
        plt.savefig(out / "03_anomalies.png", dpi=150, bbox_inches="tight")
        plt.close()

    def _plot_correlations(self, out):
        common = sorted(set.union(*(set(df["time"]) for df in self.data.values())))
        corr_data = {}
        for name, df in self.data.items():
            indexed = df.set_index("time")
            corr_data[name] = indexed.reindex(common, method="nearest")["value"].values
        corr_df = pd.DataFrame(corr_data)
        plt.figure(figsize=(10, 8))
        sns.heatmap(corr_df.corr(), annot=True, fmt=".3f", cmap="coolwarm", center=0, square=True, linewidths=1)
        plt.title("Sensor Correlation Matrix", fontsize=14, fontweight="bold")
        plt.tight_layout()
        plt.savefig(out / "04_correlations.png", dpi=150, bbox_inches="tight")
        plt.close()

    # ------------------------------------------------------------------
    # JSON report
    # ------------------------------------------------------------------
    def generate_report(self, output_dir="output"):
        out = Path(output_dir)
        out.mkdir(exist_ok=True)
        total_records = sum(len(df) for df in self.data.values())
        avg_quality = np.mean([q["quality_score"] for q in self.quality.values()])
        total_anomalies = sum(a["count"] for a in self.anomalies.values())

        report = {
            "metadata": {
                "site_id": self.site_id,
                "box_id": self.box_id,
                "analysis_date": datetime.now().isoformat(),
                "total_sensors": len(self.data),
            },
            "data_quality": {
                name: {k: v for k, v in q.items()} for name, q in self.quality.items()
            },
            "anomalies": {
                name: {"count": a["count"], "percentage": a["percentage"]}
                for name, a in self.anomalies.items()
            },
            "summary": {
                "total_sensors": len(self.data),
                "total_records": total_records,
                "data_quality_avg": round(avg_quality, 1),
                "total_anomalies": total_anomalies,
                "sensors_with_anomalies": sum(1 for a in self.anomalies.values() if a["count"] > 0),
            },
        }
        path = out / "analysis_report.json"
        with open(path, "w") as f:
            json.dump(report, f, indent=2, default=str)
        print(f"\nReport saved to {path}")
        self._print_summary(total_records, avg_quality, total_anomalies)
        return report

    def _print_summary(self, total_records, avg_quality, total_anomalies):
        print("\n" + "=" * 60)
        print("ANALYSIS SUMMARY")
        print("=" * 60)
        print(f"Site: {self.site_id}  |  Box: {self.box_id}")
        print(f"Sensors: {len(self.data)}  |  Records: {total_records:,}")
        print(f"Avg Quality: {avg_quality:.1f}/100  |  Anomalies: {total_anomalies}")
        for name in self.data:
            q = self.quality[name]["quality_score"]
            a = self.anomalies[name]["count"]
            print(f"  {name}: {len(self.data[name]):,} records, quality={q}/100, anomalies={a}")
        print("=" * 60)


def run_eda(data_dir, site_id=None, box_id=None, sensor_mapping=None, output_dir="output"):
    """Convenience function: load → quality → anomalies → visualize → report."""
    analyzer = SensorAnalyzer(data_dir, site_id or "unknown", box_id or "unknown")
    analyzer.load(sensor_mapping)
    analyzer.check_quality()
    analyzer.detect_anomalies(method="iqr", threshold=3.0)
    analyzer.visualize(output_dir)
    analyzer.generate_report(output_dir)
    return analyzer


if __name__ == "__main__":
    import sys

    data_directory = sys.argv[1] if len(sys.argv) > 1 else "data"
    if not Path(data_directory).exists():
        data_directory = "."

    sensor_mapping = {
        "DNOC V3 0002-accelX.csv": "Acceleration_X",
        "DNOC V3 0002-accelY.csv": "Acceleration_Y",
        "DNOC V3 0002-gas.csv": "Gas",
        "DNOC V3 0002-pressure.csv": "Pressure",
        "DNOC V3 0002-temperature.csv": "Temperature",
    }

    run_eda(data_dir=data_directory, site_id="field_site_01", box_id="box_0002",
            sensor_mapping=sensor_mapping, output_dir="output")
