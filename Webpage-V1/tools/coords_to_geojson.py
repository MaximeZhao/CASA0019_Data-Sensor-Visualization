"""Turn raw/node_coordinates.csv into public/data/sensors.geojson.

Usage:
    python tools/coords_to_geojson.py raw/node_coordinates.csv
"""
import csv
import json
import os
import sys

src = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else "public/data/sensors.geojson"
os.makedirs(os.path.dirname(out), exist_ok=True)

features = []
with open(src, encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        lat, lon = float(row["latitude"]), float(row["longitude"])
        # rough check: inside Queen Elizabeth Olympic Park
        if not (51.530 < lat < 51.556 and -0.025 < lon < 0.000):
            print(f"WARNING node {row['node_id']}: {lat}, {lon} is outside the park")
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [round(lon, 6), round(lat, 6)]},  # GeoJSON: [lon, lat]
            "properties": {
                "id": f"node{row['node_id']}",
                "node_id": int(row["node_id"]),
                "name": row["name"] or f"Node {row['node_id']}",
                "map_marker": row["map_marker"],
                "habitat": row.get("habitat", ""),
                "device": "Echo Box",
                "coord_status": row.get("coord_status", ""),
            },
        })

with open(out, "w", encoding="utf-8") as f:
    json.dump({"type": "FeatureCollection", "features": features}, f, indent=2)
print(f"wrote {len(features)} sensors to {out}")