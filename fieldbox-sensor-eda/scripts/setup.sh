#!/usr/bin/env bash
#
# setup.sh — First-time environment setup
# Creates directories, installs deps, runs a validation test.
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SCRIPT_DIR"

echo "================================================"
echo "  fieldbox-sensor-eda — Setup"
echo "================================================"
echo ""

# Check Python
if ! command -v python3 &>/dev/null; then
    echo "FAIL: python3 not found."
    echo "      Install Python 3.8+ from https://python.org"
    exit 1
fi
echo "[ok] Python: $(python3 --version 2>&1)"

# Install dependencies
echo "[..] Installing Python dependencies..."
pip3 install -r requirements.txt --quiet
echo "[ok] Dependencies installed"

# Create directories
for dir in output output/formatted logs archives incoming; do
    mkdir -p "$dir"
done
echo "[ok] Directories created: output/ logs/ archives/ incoming/"

# Validate by checking import
if python3 -c "from eda_template import SensorAnalyzer; print('[ok] Core modules importable')" 2>/dev/null; then
    :
else
    echo "WARN: Module import failed. Check Python path."
fi

# Check for sample data
CSV_COUNT=$(find data -maxdepth 1 -name "*.csv" 2>/dev/null | wc -l | tr -d ' ')
if [ "$CSV_COUNT" -gt 0 ]; then
    echo "[ok] Sample data found: $CSV_COUNT CSV files in data/"
else
    echo "[--] No CSV files in data/ yet. Add sensor CSVs before running."
fi

echo ""
echo "Setup complete. Next steps:"
echo "  1. Place CSV files in data/"
echo "  2. Run:  ./scripts/run_analysis.sh"
echo ""
