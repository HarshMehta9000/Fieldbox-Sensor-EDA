"""
Data Formatter
Enriches raw sensor CSVs with separated date/time columns.
Run before analysis for structured downstream queries.
"""

import pandas as pd
from pathlib import Path
import sys


def format_sensor_data(input_dir, output_dir=None):
    """
    Read raw CSVs (time, value), explode timestamp into
    date, time_only, year, month, day, weekday, hour, minute, second.
    Write enriched CSVs to output_dir.
    """
    input_path = Path(input_dir)
    output_path = Path(output_dir) if output_dir else input_path / "formatted"
    output_path.mkdir(exist_ok=True, parents=True)

    csv_files = sorted(input_path.glob("*.csv"))
    if not csv_files:
        print(f"No CSV files found in {input_path}")
        return None

    print(f"Formatting {len(csv_files)} sensor files...")

    for f in csv_files:
        try:
            df = pd.read_csv(f)
            df["time"] = pd.to_datetime(df["time"])
            df["date"] = df["time"].dt.date
            df["time_only"] = df["time"].dt.time
            df["year"] = df["time"].dt.year
            df["month"] = df["time"].dt.month
            df["day_of_month"] = df["time"].dt.day
            df["day_of_week"] = df["time"].dt.day_name()
            df["hour"] = df["time"].dt.hour
            df["minute"] = df["time"].dt.minute
            df["second"] = df["time"].dt.second

            col_order = [
                "time", "date", "time_only", "year", "month",
                "day_of_month", "day_of_week", "hour", "minute", "second", "value"
            ]
            df = df[col_order]
            df.to_csv(output_path / f.name, index=False)
            print(f"  {f.name}: {len(df)} records")
        except Exception as e:
            print(f"  ERROR {f.name}: {e}")

    print(f"Formatted files saved to {output_path}/")
    return output_path


if __name__ == "__main__":
    in_dir = sys.argv[1] if len(sys.argv) > 1 else "data"
    out_dir = sys.argv[2] if len(sys.argv) > 2 else None
    format_sensor_data(in_dir, out_dir)
