"""Build a 1:1 (metres) GLB of UCL East from OpenStreetMap with osm2threejs.

osm2threejs's own GLB export contains buildings only. This script uses
osm2threejs to fetch and build the city, keeps its buildings exactly, and adds
the layers it already computed but does not export: ground, water, parks and
roads. The root node stores the lat/lon bounds, so the website places GPS
positions automatically (no MODEL_ORIGIN needed).

Usage:
    pip install osm2threejs numpy
    python tools/build_ucl_east_glb.py --json raw/overpass.json --out source/ucl_east_full.glb
    (raw/overpass.json = "Export -> raw OSM data" from overpass-turbo.eu)
    python tools/build_ucl_east_glb.py --bbox -0.0225,51.534,-0.003,51.551   # download directly

Frame: 1 unit = 1 m, +X east, +Y up, -Z north, origin at the data centre.
Map data (c) OpenStreetMap contributors (ODbL).
"""
import argparse
import json
import math
import os
import struct

import numpy as np
import osm2threejs as o
from osm2threejs.exporters import _city_building_parts, _local_projector
from osm2threejs.triangulation import orient_ring, signed_area, triangulate_polygon

# min_lon, min_lat, max_lon, max_lat: UCL East (One Pool Street, Marshgate),
# the Waterworks / City Mill rivers, Aquatics Centre and London Stadium
DEFAULT_BBOX = "-0.0200,51.5345,-0.0040,51.5445"

# layer: (colour, height above ground in m)
STYLE = {
    "Terrain":   ("#33362f", 0.00),
    "Water":     ("#3f7fb5", 0.05),
    "Parks":     ("#4f7a45", 0.10),
    "Roads":     ("#6e6c73", 0.20),
    "Buildings": ("#d9d6e3", None),
    "Roofs":     ("#b8b2c8", None),
}


def hex_rgba(h):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return lin + [1.0]


class Part:
    def __init__(self):
        self.pos, self.nrm, self.tri = [], [], []

    def add(self, p, n):
        self.pos.append(p)
        self.nrm.append(n)
        return len(self.pos) - 1


def flat_polygons(polys, project, y):
    part = Part()
    for poly in polys:
        ring = orient_ring([project(lon, lat) for lon, lat in poly], ccw=True)
        if len(ring) < 3 or signed_area(ring) <= 0:
            continue
        pts, tris = triangulate_polygon(ring)
        idx = [part.add((e, y, -n), (0.0, 1.0, 0.0)) for e, n in pts]
        for a, b, c in tris:
            part.tri.append((idx[a], idx[b], idx[c]))
    return part


def road_ribbons(roads, project, y):
    part = Part()
    for r in roads:
        if r.is_tunnel or len(r.centerline) < 2:
            continue
        half = max(r.width_m, 1.5) / 2
        pts = [project(lon, lat) for lon, lat in r.centerline]
        for (e0, n0), (e1, n1) in zip(pts, pts[1:]):
            de, dn = e1 - e0, n1 - n0
            length = math.hypot(de, dn)
            if length == 0:
                continue
            oe, on = -dn / length * half, de / length * half   # left of travel
            a = part.add((e0 + oe, y, -(n0 + on)), (0.0, 1.0, 0.0))
            b = part.add((e0 - oe, y, -(n0 - on)), (0.0, 1.0, 0.0))
            c = part.add((e1 - oe, y, -(n1 - on)), (0.0, 1.0, 0.0))
            d = part.add((e1 + oe, y, -(n1 + on)), (0.0, 1.0, 0.0))
            part.tri += [(a, b, c), (a, c, d)]
    return part


def from_mesh_part(mp):
    part = Part()
    part.pos, part.nrm, part.tri = list(mp.positions), list(mp.normals), list(mp.triangles)
    return part


def write_glb(path, layers, root_name, root_extras):
    """layers: list of (name, Part). Writes one node + mesh + material per layer."""
    bin_chunks, buffer_views, accessors, meshes, nodes, materials = [], [], [], [], [], []
    offset = 0

    def add_view(data, target):
        nonlocal offset
        pad = (-len(data)) % 4
        bin_chunks.append(data + b"\x00" * pad)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(data), "target": target})
        offset += len(data) + pad
        return len(buffer_views) - 1

    for name, part in layers:
        if not part.tri:
            continue
        pos = np.asarray(part.pos, dtype=np.float32)
        nrm = np.asarray(part.nrm, dtype=np.float32)
        idx = np.asarray(part.tri, dtype=np.uint32).reshape(-1)
        pv = add_view(pos.tobytes(), 34962)
        nv = add_view(nrm.tobytes(), 34962)
        iv = add_view(idx.tobytes(), 34963)
        accessors += [
            {"bufferView": pv, "componentType": 5126, "count": len(pos), "type": "VEC3",
             "min": pos.min(0).tolist(), "max": pos.max(0).tolist()},
            {"bufferView": nv, "componentType": 5126, "count": len(nrm), "type": "VEC3"},
            {"bufferView": iv, "componentType": 5125, "count": len(idx), "type": "SCALAR"},
        ]
        a = len(accessors) - 3
        flat = STYLE[name][1] is not None
        materials.append({
            "name": name,
            "pbrMetallicRoughness": {"baseColorFactor": hex_rgba(STYLE[name][0]),
                                     "metallicFactor": 0.0, "roughnessFactor": 0.9},
            "doubleSided": flat,
        })
        meshes.append({"name": name, "primitives": [{
            "attributes": {"POSITION": a, "NORMAL": a + 1}, "indices": a + 2,
            "material": len(materials) - 1}]})
        nodes.append({"name": name, "mesh": len(meshes) - 1})

    root = len(nodes)
    nodes.append({"name": root_name, "children": list(range(root)), "extras": root_extras})
    gltf = {
        "asset": {"version": "2.0", "generator": "osm2threejs + build_ucl_east_glb.py"},
        "scene": 0, "scenes": [{"name": root_name, "nodes": [root]}],
        "nodes": nodes, "meshes": meshes, "materials": materials,
        "accessors": accessors, "bufferViews": buffer_views,
        "buffers": [{"byteLength": offset}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    binary = b"".join(bin_chunks)
    total = 12 + 8 + len(js) + 8 + len(binary)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(binary), 0x004E4942) + binary)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--bbox", default=DEFAULT_BBOX, help="min_lon,min_lat,max_lon,max_lat")
    p.add_argument("--json", help="saved Overpass JSON instead of downloading")
    p.add_argument("--out", default="ucl_east.glb")
    p.add_argument("--levels", type=int, default=3, help="building levels when OSM has none")
    a = p.parse_args()

    if a.json:
        with open(a.json, encoding="utf-8") as f:
            city = o.from_geojson(json.load(f), default_building_levels=a.levels)
    else:
        bbox = tuple(float(v) for v in a.bbox.split(","))
        city = o.from_bbox(bbox, default_building_levels=a.levels)

    project = _local_projector(city)
    bb = city.bbox
    xw, _ = project(bb.min_lon, bb.min_lat)
    xe, _ = project(bb.max_lon, bb.min_lat)
    _, ns = project(bb.min_lon, bb.min_lat)
    _, nn = project(bb.min_lon, bb.max_lat)

    ground = Part()
    for e, n in [(xw, ns), (xe, ns), (xe, nn), (xw, nn)]:
        ground.add((e, 0.0, -n), (0.0, 1.0, 0.0))
    ground.tri = [(0, 1, 2), (0, 2, 3)]

    walls, roofs = _city_building_parts(city)
    layers = [
        ("Terrain", ground),
        ("Water", flat_polygons([w.polygon for w in city.waterbodies], project, STYLE["Water"][1])),
        ("Parks", flat_polygons([pk.polygon for pk in city.parks], project, STYLE["Parks"][1])),
        ("Roads", road_ribbons(city.roads, project, STYLE["Roads"][1])),
        ("Buildings", from_mesh_part(walls)),
        ("Roofs", from_mesh_part(roofs)),
    ]

    extras = {
        "source": "OpenStreetMap via osm2threejs",
        "attribution": "Map data (c) OpenStreetMap contributors (ODbL)",
        # Same keys as TerraPrinter models, so the website reads them the same way.
        "groundMetresPerUnit": 1.0,
        "verticalExaggeration": 1.0,
        "bounds": {"west": bb.min_lon, "east": bb.max_lon, "south": bb.min_lat, "north": bb.max_lat},
        "mapBoxInModel": {"xWest": xw, "xEast": xe, "zNorth": -nn, "zSouth": -ns},
        "centre": {"lon": bb.center[0], "lat": bb.center[1]},
    }
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    write_glb(a.out, layers, "UCL East (OSM 1:1)", extras)

    print(f"buildings {len(city.buildings)}, roads {len(city.roads)}, "
          f"water {len(city.waterbodies)}, parks {len(city.parks)}")
    print(f"size {xe - xw:.0f} x {nn - ns:.0f} m, centre {bb.center[1]:.6f}, {bb.center[0]:.6f}")
    print("wrote", a.out)


if __name__ == "__main__":
    main()