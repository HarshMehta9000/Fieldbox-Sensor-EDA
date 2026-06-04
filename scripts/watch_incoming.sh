#!/usr/bin/env bash
#
# watch_incoming.sh — File ingestion watchdog
#
# Polls the incoming/ directory for new CSV files.
# When found: validates schema (must have 'time' and 'value' columns),
# moves valid files to data/, rejects malformed files to incoming/rejected/,
# and triggers the analysis pipeline.
#
# Usage:
#   ./scripts/watch_incoming.sh              # poll every 10s (default)
#   ./scripts/watch_incoming.sh 30           # poll every 30s
#   ./scripts/watch_incoming.sh 10 --once    # single check, no loop
#
# Logs to: logs/watcher.log
#

set -uo pipefail

POLL_INTERVAL="${1:-10}"
MODE="${2:-loop}"   # "loop" or "--once"

SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SCRIPT_DIR"

INCOMING="incoming"
DATA_DIR="data"
REJECTED="incoming/rejected"
LOG_FILE="logs/watcher.log"

mkdir -p "$INCOMING" "$REJECTED" "$DATA_DIR" "logs"

log() {
    local msg="[$(date '+%Y-%m-%d %H:%M:%S')] $1"
    echo "$msg"
    echo "$msg" >> "$LOG_FILE"
}

validate_csv() {
    # Check that file has 'time' and 'value' in the header
    local file="$1"
    local header
    header=$(head -1 "$file" 2>/dev/null | tr -d '\r')

    if echo "$header" | grep -qi "time" && echo "$header" | grep -qi "value"; then
        return 0
    else
        return 1
    fi
}

process_incoming() {
    local found=0

    for csv in "$INCOMING"/*.csv; do
        [ -f "$csv" ] || continue
        found=1
        local basename
        basename=$(basename "$csv")

        log "New file detected: $basename"

        # Validate schema
        if validate_csv "$csv"; then
            # Check file isn't empty (beyond header)
            local line_count
            line_count=$(wc -l < "$csv" | tr -d ' ')
            if [ "$line_count" -le 1 ]; then
                log "REJECTED $basename — file has no data rows"
                mv "$csv" "$REJECTED/$basename"
                continue
            fi

            log "VALID $basename ($line_count lines) — moving to $DATA_DIR/"
            mv "$csv" "$DATA_DIR/$basename"
        else
            log "REJECTED $basename — missing 'time' or 'value' columns"
            mv "$csv" "$REJECTED/$basename"
        fi
    done

    # If we ingested new files, trigger the pipeline
    if [ "$found" -eq 1 ]; then
        local valid_count
        valid_count=$(find "$DATA_DIR" -maxdepth 1 -name "*.csv" -newer "$LOG_FILE" 2>/dev/null | wc -l | tr -d ' ')
        if [ "$valid_count" -gt 0 ]; then
            log "Triggering analysis pipeline..."
            local timestamp
            timestamp=$(date '+%Y%m%d_%H%M%S')
            local run_output="output/run_${timestamp}"

            if python3 automation_workflow.py "$DATA_DIR" --output "$run_output" >> "$LOG_FILE" 2>&1; then
                log "Pipeline completed. Output: $run_output/"
            else
                log "Pipeline FAILED. Check $LOG_FILE for details."
            fi
        fi
    fi
}

# ---------- Main ----------

log "Watcher started (poll=${POLL_INTERVAL}s, mode=${MODE})"
log "Monitoring: $INCOMING/"

if [ "$MODE" = "--once" ]; then
    process_incoming
    log "Single check complete."
    exit 0
fi

# Continuous polling loop
while true; do
    process_incoming
    sleep "$POLL_INTERVAL"
done
