#!/usr/bin/env bash
#
# run_analysis.sh — One-command pipeline execution
# Usage: ./scripts/run_analysis.sh [data_dir] [output_dir]
#

set -euo pipefail

DATA_DIR="${1:-data}"
OUTPUT_DIR="${2:-output}"
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "================================================"
echo "  fieldbox-sensor-eda — Run Analysis"
echo "================================================"
echo ""

# Verify Python
if ! command -v python3 &>/dev/null; then
    echo "ERROR: python3 not found. Install Python 3.8+."
    exit 1
fi
echo "[ok] Python: $(python3 --version 2>&1)"

# Verify dependencies
if ! python3 -c "import pandas, numpy, matplotlib, seaborn" 2>/dev/null; then
    echo "[..] Installing dependencies..."
    pip3 install -r "$SCRIPT_DIR/requirements.txt" --quiet
    echo "[ok] Dependencies installed"
else
    echo "[ok] Dependencies available"
fi

# Verify data directory
CSV_COUNT=$(find "$SCRIPT_DIR/$DATA_DIR" -maxdepth 1 -name "*.csv" 2>/dev/null | wc -l | tr -d ' ')
if [ "$CSV_COUNT" -eq 0 ]; then
    echo "ERROR: No CSV files found in $DATA_DIR/"
    exit 1
fi
echo "[ok] Found $CSV_COUNT CSV files in $DATA_DIR/"
echo ""

# Run pipeline
cd "$SCRIPT_DIR"
python3 automation_workflow.py "$DATA_DIR" --output "$OUTPUT_DIR"

echo ""
echo "Done. Results in $OUTPUT_DIR/"
