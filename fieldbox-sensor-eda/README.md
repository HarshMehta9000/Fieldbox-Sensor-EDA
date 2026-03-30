# fieldbox-sensor-eda

Automated EDA pipeline for IoT sensor data. Drop CSVs in a folder, run one command, get quality reports, anomaly detection, visualizations, and a plain-English narrative summary — no manual analysis needed.

Built for time series sensor data (accelerometer, temperature, pressure, gas) but works with any CSV that has `time` and `value` columns.

![Time Series](output/01_time_series.png)

---

## What It Does

1. **Formats** raw sensor CSVs — explodes ISO timestamps into separate date, time, hour, weekday columns for easier downstream analysis
2. **Checks data quality** — missing values, duplicate timestamps, data gaps, sampling regularity
3. **Detects anomalies** — IQR or z-score based outlier detection per sensor
4. **Visualizes** — time series with anomaly overlay, box plots, value distributions, sensor correlation matrix
5. **Generates reports** — JSON (machine-readable), Markdown (human-readable), CSV summary tables
6. **Narrates findings** — auto-generates a plain-English paragraph per sensor describing its behavior, stability, quality concerns, and anomalies

---

## Quick Start

```bash
# Setup
./scripts/setup.sh

# Run
./scripts/run_analysis.sh
```

Results land in `output/`. Start with `ANALYSIS_REPORT.md` or `NARRATIVE_SUMMARY.md`.

---

## Pipeline Architecture

```
  incoming/           data/              output/
  (watcher)    →    (raw CSVs)    →    (all results)
                        │
                        ▼
                  ┌─────────────┐
                  │  Formatter  │   Explode timestamps
                  └──────┬──────┘
                         ▼
                  ┌─────────────┐
                  │  Analyzer   │   Quality + anomalies + charts
                  └──────┬──────┘
                         ▼
                  ┌─────────────┐
                  │  Reporter   │   JSON → Markdown + CSVs
                  └──────┬──────┘
                         ▼
                  ┌─────────────┐
                  │  Narrator   │   Plain-English summary
                  └─────────────┘
```

---

## Repo Structure

```
fieldbox-sensor-eda/
├── data/                        # Sensor CSVs go here
│   ├── DNOC V3 0002-accelX.csv
│   ├── DNOC V3 0002-accelY.csv
│   ├── DNOC V3 0002-gas.csv
│   ├── DNOC V3 0002-pressure.csv
│   └── DNOC V3 0002-temperature.csv
├── output/                      # Generated results
│   ├── formatted/               # Enriched CSVs
│   ├── 01_time_series.png       # Time series + anomalies
│   ├── 02_statistics.png        # Box plots + distributions
│   ├── 03_anomalies.png         # Anomaly scatter plots
│   ├── 04_correlations.png      # Sensor correlation matrix
│   ├── ANALYSIS_REPORT.md       # Human-readable report
│   ├── NARRATIVE_SUMMARY.md     # Plain-English sensor narratives
│   ├── analysis_report.json     # Machine-readable report
│   ├── 00_Complete_Summary.csv  # All-sensor overview
│   ├── 01–05_*.csv              # Quality, stats, gaps, anomalies
│   └── workflow_results.json    # Pipeline execution log
├── scripts/
│   ├── run_analysis.sh          # One-command pipeline execution
│   ├── setup.sh                 # First-time environment setup
│   ├── healthcheck.sh           # Pre-flight validation (Python, deps, disk, data)
│   └── watch_incoming.sh        # File watcher daemon (polls incoming/ for new CSVs)
├── logs/                        # Watcher and pipeline logs
├── incoming/                    # Drop zone for file watcher
├── archives/                    # Compressed run archives
├── automation_workflow.py       # Pipeline orchestrator
├── eda_template.py              # Core analysis engine
├── data_formatter.py            # Timestamp enrichment
├── report_converter.py          # JSON → Markdown + CSVs
├── narrator.py                  # Plain-English summary generator
├── config.json                  # Sensor mapping + analysis settings
├── requirements.txt
├── .gitignore
└── README.md
```

---

## Shell Scripts

### `scripts/run_analysis.sh`
One-command pipeline execution. Checks Python, installs deps if missing, validates data directory, runs the full pipeline.
```bash
./scripts/run_analysis.sh              # uses data/ and output/ defaults
./scripts/run_analysis.sh mydata/ results/   # custom paths
```

### `scripts/setup.sh`
First-time setup: installs dependencies, creates all directories, validates module imports.

### `scripts/healthcheck.sh`
Pre-flight validation. Checks Python version, all dependencies, disk space, data files, config validity, and module imports. Returns exit code 0 (ready) or 1 (not ready).
```bash
./scripts/healthcheck.sh              # quick check
./scripts/healthcheck.sh --verbose    # show package versions + per-file schema validation
```

### `scripts/watch_incoming.sh`
File ingestion daemon. Polls `incoming/` for new CSVs, validates each file has `time` and `value` columns, moves valid files to `data/`, rejects malformed files to `incoming/rejected/`, and auto-triggers the pipeline.
```bash
./scripts/watch_incoming.sh           # poll every 10s (default)
./scripts/watch_incoming.sh 30        # poll every 30s
./scripts/watch_incoming.sh 10 --once # single check, no loop
```
Logs to `logs/watcher.log`. Each pipeline run writes to a timestamped `output/run_YYYYMMDD_HHMMSS/` directory.

---

## Python Modules

| Module | Purpose |
|--------|---------|
| `automation_workflow.py` | Orchestrates format → analyze → report → narrate |
| `eda_template.py` | Core `SensorAnalyzer` class: load, quality, anomalies, visualize |
| `data_formatter.py` | Enriches raw CSVs with separated date/time columns |
| `report_converter.py` | Converts JSON report to Markdown + CSV tables |
| `narrator.py` | Generates plain-English sensor summaries from JSON report |

---

## Input Format

Any CSV with two columns:

```csv
time,value
2026-01-18T00:00:04.306242262Z,70.1719970703125
2026-01-18T00:00:14.244681128Z,70.1719970703125
```

The pipeline handles ISO 8601 timestamps with any precision.

---

## Configuration

Edit `config.json` to map filenames to readable sensor names, adjust anomaly thresholds, or change visualization settings:

```json
{
  "sensor_mapping": {
    "your-file.csv": "Friendly_Name"
  },
  "analysis": {
    "anomaly_method": "iqr",
    "anomaly_threshold": 3.0,
    "gap_threshold_seconds": 30
  }
}
```

---

## Sample Output

### Narrative Summary (auto-generated)

> **Temperature** recorded 8,543 data points over 23.7 hours. The signal is extremely stable with near-zero variance, ranging from 70.0625 to 70.3125 (mean 70.1752, std 0.0234). Sampling is highly regular at ~10.0s intervals with negligible jitter. Data quality is excellent (100/100). No anomalies were detected in this sensor.

### Visualizations

| Time Series | Statistics | Anomalies | Correlations |
|:-----------:|:----------:|:---------:|:------------:|
| ![](output/01_time_series.png) | ![](output/02_statistics.png) | ![](output/03_anomalies.png) | ![](output/04_correlations.png) |

---

## Tools

| Tool | Purpose |
|------|---------|
| Python 3.8+ | Analysis engine |
| pandas, numpy | Data manipulation |
| matplotlib, seaborn | Visualization |
| bash | Pipeline orchestration, file watching, health checks |

---

## License

MIT
