# fieldbox-sensor-eda

Automated EDA pipeline for IoT sensor data. Drop CSVs in a folder, run one command, get quality reports, anomaly detection, visualizations, and a plain-English narrative summary, with no manual analysis needed.

## [Open the live interactive analysis](https://fieldbox-sensor-eda.vercel.app)

**https://fieldbox-sensor-eda.vercel.app**

The whole pipeline, ported to the browser and running on this repo's real dataset: 5 sensors, 42,712 readings, 24 hours from site `field_site_01`, box `box_0002`. No backend, no API keys, every number recomputed client side.

---

## Interactive walkthrough

### Anomaly lab: drag the threshold, watch the fences move

![Anomaly lab](docs/landing/01_anomaly_lab.gif)

A live port of `detect_anomalies()`. Sweeping `k` from 3.0 down to 0.8 closes the IQR fences and the flagged count climbs across all 42,712 readings. Temperature's 13 anomalies are all the identical value 21.50, which is a stuck reading rather than a real excursion.

### Quality scorer: the 85/100 is a threshold, not a verdict

![Quality scorer](docs/landing/02_quality_scorer.gif)

A live port of `check_quality()` plus the `quality_weights` block in `config.json`. This dataset has zero missing values and zero duplicate timestamps, so the entire deduction comes from data gaps. Push `gap_threshold_seconds` past the longest outage and all five sensors read 100/100. The signal never changed, only the definition did.

### Blackout timeline: three outages, all five sensors, same second

![Blackout timeline](docs/landing/03_blackout_timeline.gif)

A live port of `_find_gaps()`, read at fleet scale. The gaps land in identical windows on every sensor: 88s at 06:19:27, 169s at 15:13:05, and 251s at 18:03:59. Zooming in shows each individual reading, and the hole appears in all five rows at once, which is the signature of the box dropping off rather than five sensors independently misbehaving. 507s dark out of 24 hours, so 99.41% uptime.

### Narrator: prose that regenerates itself

![Narrator](docs/landing/04_narrator.gif)

A branch for branch port of `narrator.py`. Coefficient of variation picks the stability wording, jitter picks the sampling wording, the score picks the quality wording, and anomaly percentage picks the closing sentence. Change any control anywhere on the page and these paragraphs rewrite themselves, because that is exactly what the next pipeline run would produce.

### The full page

![Hero](docs/landing/hero.png)

### Correlation matrix

![Correlations](docs/landing/correlations.png)

Pearson correlation over 12,349 aligned timestamps. The sensors do not share a clock, so each series is reindexed onto the union of every timestamp by nearest neighbour before correlating, matching what `_plot_correlations()` does. Pressure against Acceleration Y at -0.768 is the strongest coupling in the box.

---

## The landing page

Live at **https://fieldbox-sensor-eda.vercel.app**, source in [`web/`](web).

It is a port, not a mock. The browser runs the analytical stages of the Python pipeline against the same committed CSVs:

| Interactive element | Ports |
|---|---|
| Anomaly lab | `SensorAnalyzer.detect_anomalies` (IQR and z-score) |
| Quality scorer | `SensorAnalyzer.check_quality` and `config.json` weights |
| Blackout timeline | `SensorAnalyzer._find_gaps` |
| Correlation matrix | `SensorAnalyzer._plot_correlations` |
| Narrator | `narrator.py` threshold cascade |

**How the data ships.** The five raw CSVs are 2.1MB, too much to embed as text. Across all 42,712 readings there are only 558 distinct values, because the hardware quantises heavily: Acceleration X resolves to just 16 discrete levels over the whole day. So each sensor ships a dictionary of its unique values at full float precision plus a compact index string. That is about 99KB gzipped for the entire dataset, and keeping full precision in the dictionary costs almost nothing while making every recomputed statistic bit identical to the pipeline's pandas output.

**Numeric fidelity.** The port reproduces conventions that differ between the repo's own calls: pandas `.std()` is sample standard deviation with ddof 1 for value stats and jitter, numpy `np.std()` is population standard deviation with ddof 0 inside the z-score branch, and `np.percentile` uses linear interpolation. A verification harness checks the TypeScript output against the Python pipeline across 157 assertions covering every statistic, all 25 correlation cells, and the z-score fence. Timestamps are carried at 1ms precision, which is the coarsest that preserves the 12,349 timestamp union the correlation reindex depends on.

**Stack.** Next.js 16 app router, TypeScript, Tailwind 4, framer-motion, lucide. Statically prerendered, no server, no API keys. The media above was generated headlessly with `@napi-rs/canvas` and `gifenc` driven by the same compiled analysis engine, so the figures in the GIFs are recomputed rather than transcribed.

**One correction this surfaced.** The sample narrative further down once claimed Temperature ranges 70.0625 to 70.3125 with no anomalies and a perfect score. Recomputed from the data actually committed here, Temperature dips to 21.50 thirteen times, has a mean of 69.4483, and scores 85/100. That sample predated the current dataset and has been regenerated below. The live page reports what the data says.

---

## The pipeline

Built for time series sensor data (accelerometer, temperature, pressure, gas) but works with any CSV that has `time` and `value` columns.

![Time Series](output/01_time_series.png)

### What It Does

1. **Formats** raw sensor CSVs: explodes ISO timestamps into separate date, time, hour, weekday columns for easier downstream analysis
2. **Checks data quality**: missing values, duplicate timestamps, data gaps, sampling regularity
3. **Detects anomalies**: IQR or z-score based outlier detection per sensor
4. **Visualizes**: time series with anomaly overlay, box plots, value distributions, sensor correlation matrix
5. **Generates reports**: JSON (machine-readable), Markdown (human-readable), CSV summary tables
6. **Narrates findings**: auto-generates a plain-English paragraph per sensor describing its behavior, stability, quality concerns, and anomalies

### Quick Start

```bash
# Setup
./scripts/setup.sh

# Run
./scripts/run_analysis.sh
```

Results land in `output/`. Start with `ANALYSIS_REPORT.md` or `NARRATIVE_SUMMARY.md`.

To work on the landing page instead:

```bash
cd web
npm install
npm run dev
```

### Pipeline Architecture

```
  incoming/           data/              output/
  (watcher)    ->    (raw CSVs)    ->    (all results)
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
                  │  Reporter   │   JSON to Markdown + CSVs
                  └──────┬──────┘
                         ▼
                  ┌─────────────┐
                  │  Narrator   │   Plain-English summary
                  └─────────────┘
```

### Repo Structure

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
│   ├── 01-05_*.csv              # Quality, stats, gaps, anomalies
│   └── workflow_results.json    # Pipeline execution log
├── docs/landing/                # GIFs and screenshots used in this README
├── web/                         # The live interactive landing page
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
├── report_converter.py          # JSON to Markdown + CSVs
├── narrator.py                  # Plain-English summary generator
├── config.json                  # Sensor mapping + analysis settings
├── requirements.txt
└── README.md
```

### Shell Scripts

#### `scripts/run_analysis.sh`
One-command pipeline execution. Checks Python, installs deps if missing, validates data directory, runs the full pipeline.
```bash
./scripts/run_analysis.sh              # uses data/ and output/ defaults
./scripts/run_analysis.sh mydata/ results/   # custom paths
```

#### `scripts/setup.sh`
First-time setup: installs dependencies, creates all directories, validates module imports.

#### `scripts/healthcheck.sh`
Pre-flight validation. Checks Python version, all dependencies, disk space, data files, config validity, and module imports. Returns exit code 0 (ready) or 1 (not ready).
```bash
./scripts/healthcheck.sh              # quick check
./scripts/healthcheck.sh --verbose    # show package versions + per-file schema validation
```

#### `scripts/watch_incoming.sh`
File ingestion daemon. Polls `incoming/` for new CSVs, validates each file has `time` and `value` columns, moves valid files to `data/`, rejects malformed files to `incoming/rejected/`, and auto-triggers the pipeline.
```bash
./scripts/watch_incoming.sh           # poll every 10s (default)
./scripts/watch_incoming.sh 30        # poll every 30s
./scripts/watch_incoming.sh 10 --once # single check, no loop
```
Logs to `logs/watcher.log`. Each pipeline run writes to a timestamped `output/run_YYYYMMDD_HHMMSS/` directory.

### Python Modules

| Module | Purpose |
|--------|---------|
| `automation_workflow.py` | Orchestrates format, analyze, report, narrate |
| `eda_template.py` | Core `SensorAnalyzer` class: load, quality, anomalies, visualize |
| `data_formatter.py` | Enriches raw CSVs with separated date/time columns |
| `report_converter.py` | Converts JSON report to Markdown + CSV tables |
| `narrator.py` | Generates plain-English sensor summaries from JSON report |

### Input Format

Any CSV with two columns:

```csv
time,value
2026-01-18T00:00:04.306242262Z,70.1719970703125
2026-01-18T00:00:14.244681128Z,70.1719970703125
```

The pipeline handles ISO 8601 timestamps with any precision.

### Configuration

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

### Sample Output

#### Narrative Summary (auto-generated)

> **Temperature** recorded 8,543 data points over 24.0 hours. The signal is relatively stable with minor fluctuations, ranging from 21.5000 to 70.4600 (mean 69.4483, std 1.9905). Sampling is irregular, mean interval 10.1s but jitter is high (3.3s std), which may indicate connectivity or buffering issues. Data quality is good (85/100) with minor issues: 3 data gap(s). The longest data gap spans 4.2 minutes (from 2026-01-18T18:03:59 to 2026-01-18T18:08:10). 13 anomalies flagged (0.15% of readings), a small number that likely represents isolated spikes rather than a systemic issue.

#### Visualizations

| Time Series | Statistics | Anomalies | Correlations |
|:-----------:|:----------:|:---------:|:------------:|
| ![](output/01_time_series.png) | ![](output/02_statistics.png) | ![](output/03_anomalies.png) | ![](output/04_correlations.png) |

### Tools

| Tool | Purpose |
|------|---------|
| Python 3.8+ | Analysis engine |
| pandas, numpy | Data manipulation |
| matplotlib, seaborn | Visualization |
| bash | Pipeline orchestration, file watching, health checks |
| Next.js, TypeScript, Tailwind | Interactive landing page |

## License

MIT
