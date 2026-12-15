"""Summarise raw/bat_hourly.csv into a small file for the website.

Usage:
    python tools/summarise_bats.py raw/bat_hourly.csv

Writes public/data/bat_summary.json with, for each node:
  total, hours (hours with at least one record), first / last date,
  per_hour      average detections per recorded hour (used for sound volume)
  by_hour       share (%) of the node's detections in each hour of the day (London time)
  by_month      share (%) in each month (Jan..Dec)
  species       detections per species, most first
  best_night    the night with the most detections (night = 12:00 to 12:00 next day)
Counts are acoustic detection records, not individual bats (see the data README).
"""
import csv
import json
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else "public/data/bat_summary.json"

total = Counter()
hours = Counter()
first, last = {}, {}
by_hour = defaultdict(Counter)
by_month = defaultdict(Counter)
species = defaultdict(Counter)
nights = defaultdict(Counter)

with open(src, encoding="utf-8-sig") as f:
    reader = csv.DictReader(f)
    species_cols = reader.fieldnames[6:]          # the ten species columns
    for row in reader:
        node = int(row["node_id"])
        n = int(row["total_detections"])
        t = datetime.fromisoformat(row["hour_london"])   # local UK time
        total[node] += n
        hours[node] += 1
        day = t.date().isoformat()
        first[node] = min(first.get(node, day), day)
        last[node] = max(last.get(node, day), day)
        by_hour[node][t.hour] += n
        by_month[node][t.month] += n
        night = (t - timedelta(hours=12)).date().isoformat()
        nights[node][night] += n
        for s in species_cols:
            species[node][s] += int(row[s])

def share(counter, keys, node):
    return [round(100 * counter[k] / total[node], 2) if total[node] else 0 for k in keys]

nodes = {}
for node in sorted(total):
    best_night, best_count = nights[node].most_common(1)[0]
    nodes[f"node{node}"] = {
        "node_id": node,
        "total": total[node],
        "hours": hours[node],
        "first": first[node],
        "last": last[node],
        "per_hour": round(total[node] / hours[node], 1),
        "by_hour": share(by_hour[node], range(24), node),
        "by_month": share(by_month[node], range(1, 13), node),
        "species": [[s, c] for s, c in species[node].most_common() if c > 0],
        "best_night": {"date": best_night, "detections": best_count},
    }

summary = {
    "source": "QEOP Echo Box bat data, bat_hourly.csv",
    "note": "Counts are acoustic detection records, not individual bats.",
    "max_per_hour": max(v["per_hour"] for v in nodes.values()),
    "nodes": nodes,
}
with open(out, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=1)

print(f"wrote {out}")
print("node  total      hours  per_hour  top species")
for k, v in nodes.items():
    print(f"{k:6} {v['total']:9,} {v['hours']:6} {v['per_hour']:8}  {v['species'][0][0]}")