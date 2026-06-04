#!/usr/bin/env bash
#
# healthcheck.sh — Pre-flight pipeline validation
#
# Checks everything needed before running the analysis:
#   - Python version (3.8+ required)
#   - All Python dependencies importable
#   - Required directories exist
#   - Disk space sufficient (>100MB free)
#   - CSV files present and readable
#   - Config file valid JSON
#   - Core Python modules importable
#
# Exit codes:
#   0 = all checks pass
#   1 = one or more checks failed
#
# Usage:
#   ./scripts/healthcheck.sh
#   ./scripts/healthcheck.sh --verbose
#

set -uo pipefail

VERBOSE="${1:-}"
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SCRIPT_DIR"

PASS=0
FAIL=0
WARN=0

check_pass() {
    echo "  [PASS] $1"
    PASS=$((PASS + 1))
}

check_fail() {
    echo "  [FAIL] $1"
    FAIL=$((FAIL + 1))
}

check_warn() {
    echo "  [WARN] $1"
    WARN=$((WARN + 1))
}

echo "================================================"
echo "  fieldbox-sensor-eda — Health Check"
echo "================================================"
echo ""

# --- Python version ---
echo "Python:"
if command -v python3 &>/dev/null; then
    PY_VERSION=$(python3 -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
    PY_MAJOR=$(echo "$PY_VERSION" | cut -d. -f1)
    PY_MINOR=$(echo "$PY_VERSION" | cut -d. -f2)

    if [ "$PY_MAJOR" -ge 3 ] && [ "$PY_MINOR" -ge 8 ]; then
        check_pass "Python $PY_VERSION (>=3.8 required)"
    else
        check_fail "Python $PY_VERSION found, but 3.8+ required"
    fi
else
    check_fail "python3 not found in PATH"
fi

# --- Dependencies ---
echo ""
echo "Dependencies:"
for pkg in pandas numpy matplotlib seaborn; do
    if python3 -c "import $pkg" 2>/dev/null; then
        if [ "$VERBOSE" = "--verbose" ]; then
            PKG_VER=$(python3 -c "import $pkg; print($pkg.__version__)" 2>/dev/null || echo "?")
            check_pass "$pkg ($PKG_VER)"
        else
            check_pass "$pkg"
        fi
    else
        check_fail "$pkg not installed (run: pip3 install -r requirements.txt)"
    fi
done

# --- Core modules ---
echo ""
echo "Core modules:"
for mod in eda_template data_formatter report_converter narrator automation_workflow; do
    if [ -f "$mod.py" ]; then
        if python3 -c "import $mod" 2>/dev/null; then
            check_pass "$mod.py importable"
        else
            check_fail "$mod.py exists but has import errors"
        fi
    else
        check_fail "$mod.py not found"
    fi
done

# --- Directories ---
echo ""
echo "Directories:"
for dir in data output logs; do
    if [ -d "$dir" ]; then
        check_pass "$dir/ exists"
    else
        check_warn "$dir/ missing (will be created on first run)"
    fi
done

for dir in incoming archives; do
    if [ -d "$dir" ]; then
        check_pass "$dir/ exists"
    else
        check_warn "$dir/ missing (needed for watcher/archival features)"
    fi
done

# --- Disk space ---
echo ""
echo "Disk space:"
AVAIL_KB=$(df -k "$SCRIPT_DIR" | tail -1 | awk '{print $4}')
AVAIL_MB=$((AVAIL_KB / 1024))
if [ "$AVAIL_MB" -gt 100 ]; then
    check_pass "${AVAIL_MB}MB available (>100MB required)"
else
    check_fail "Only ${AVAIL_MB}MB available — need at least 100MB"
fi

# --- Data files ---
echo ""
echo "Data files:"
CSV_COUNT=$(find data -maxdepth 1 -name "*.csv" 2>/dev/null | wc -l | tr -d ' ')
if [ "$CSV_COUNT" -gt 0 ]; then
    check_pass "$CSV_COUNT CSV files in data/"

    # Check each file is readable and has expected columns
    if [ "$VERBOSE" = "--verbose" ]; then
        for csv in data/*.csv; do
            [ -f "$csv" ] || continue
            HEADER=$(head -1 "$csv" 2>/dev/null | tr -d '\r')
            LINES=$(wc -l < "$csv" | tr -d ' ')
            if echo "$HEADER" | grep -qi "time" && echo "$HEADER" | grep -qi "value"; then
                check_pass "  $(basename "$csv"): $LINES lines, schema valid"
            else
                check_warn "  $(basename "$csv"): unexpected columns: $HEADER"
            fi
        done
    fi
else
    check_warn "No CSV files in data/ — add sensor data before running"
fi

# --- Config file ---
echo ""
echo "Configuration:"
if [ -f "config.json" ]; then
    if python3 -c "import json; json.load(open('config.json'))" 2>/dev/null; then
        check_pass "config.json valid JSON"
    else
        check_fail "config.json exists but is not valid JSON"
    fi
else
    check_warn "config.json not found (defaults will be used)"
fi

# --- Summary ---
echo ""
echo "================================================"
TOTAL=$((PASS + FAIL + WARN))
echo "  Results: $PASS passed, $FAIL failed, $WARN warnings ($TOTAL checks)"

if [ "$FAIL" -eq 0 ]; then
    echo "  Status: READY"
    echo "================================================"
    exit 0
else
    echo "  Status: NOT READY — fix failures above"
    echo "================================================"
    exit 1
fi
