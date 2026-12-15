"""Crop a 1:1 OSM GLB (from build_ucl_east_glb.py) to a rectangle around a point,
and move that point to (0,0,0) so the model sits centred on the AR card.

Usage:
    python tools/crop_glb.py source/ucl_east_full.glb public/models/park_ar.glb --centre 51.5427,-0.01275 --size 1200x1600
    python tools/crop_glb.py in.glb out.glb --centre 51.5399,-0.0099 --size 1000
    python tools/crop_glb.py in.glb out.glb --centre 51.5427,-0.01275 --size 1200x1600

--centre lat,lon   centre of the crop (default: centre of the sensors in public/data/sensors.geojson)
--size metres      "1000" = 1000 m square, "1200x1600" = 1200 m west-east by 1600 m
                   south-north (3:4, the shape of a portrait card)

Triangles are kept when their centre lies inside the square, so edges are a
little ragged. The ground is replaced by an exact square. The root node keeps
the lat/lon bounds, so the website still places the sensors automatically.
"""
import argparse
import json
import os
import struct

import numpy as np

COMPONENT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NCOMP = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path):
    b = open(path, "rb").read()
    jlen, _ = struct.unpack("<II", b[12:20])
    gltf = json.loads(b[20:20 + jlen])
    rest = b[20 + jlen:]
    blen, _ = struct.unpack("<II", rest[:8])
    return gltf, rest[8:8 + blen]


def accessor(gltf, binary, i):
    a = gltf["accessors"][i]
    v = gltf["bufferViews"][a["bufferView"]]
    start = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    n = NCOMP[a["type"]]
    arr = np.frombuffer(binary, COMPONENT[a["componentType"]], a["count"] * n, start)
    return arr.reshape(-1, n) if n > 1 else arr


def main():
    p = argparse.ArgumentParser()
    p.add_argument("src")
    p.add_argument("dst")
    p.add_argument("--centre", help="lat,lon")
    p.add_argument("--size", default="1000")
    p.add_argument("--sensors", default="public/data/sensors.geojson")
    a = p.parse_args()

    gltf, binary = read_glb(a.src)
    root = next(n for n in gltf["nodes"] if "extras" in n and "bounds" in n["extras"])
    ex = root["extras"]
    b, m = ex["bounds"], ex["mapBoxInModel"]

    def to_model(lat, lon):
        x = m["xWest"] + (lon - b["west"]) / (b["east"] - b["west"]) * (m["xEast"] - m["xWest"])
        z = m["zNorth"] + (b["north"] - lat) / (b["north"] - b["south"]) * (m["zSouth"] - m["zNorth"])
        return x, z

    def to_latlon(x, z):
        lon = b["west"] + (x - m["xWest"]) / (m["xEast"] - m["xWest"]) * (b["east"] - b["west"])
        lat = b["north"] - (z - m["zNorth"]) / (m["zSouth"] - m["zNorth"]) * (b["north"] - b["south"])
        return lat, lon

    if a.centre:
        clat, clon = (float(v) for v in a.centre.split(","))
    else:
        feats = json.load(open(a.sensors, encoding="utf-8"))["features"]
        clon = sum(f["geometry"]["coordinates"][0] for f in feats) / len(feats)
        clat = sum(f["geometry"]["coordinates"][1] for f in feats) / len(feats)
    cx, cz = to_model(clat, clon)
    w_m, _, d_m = a.size.lower().partition("x")
    w_m = float(w_m)
    d_m = float(d_m or w_m)
    hx, hz = w_m / 2, d_m / 2      # half width (west-east), half depth (south-north)

    # warn if a sensor would fall outside the crop or the source model
    try:
        for f in json.load(open(a.sensors, encoding="utf-8"))["features"]:
            lon, lat = f["geometry"]["coordinates"]
            x, z = to_model(lat, lon)
            if abs(x - cx) > hx or abs(z - cz) > hz:
                print(f"WARNING: {f['properties']['id']} is outside the crop")
    except FileNotFoundError:
        pass
    if cx - hx < m["xWest"] or cx + hx > m["xEast"] or cz - hz < m["zNorth"] or cz + hz > m["zSouth"]:
        print("WARNING: the crop goes beyond the edge of the source model (part of it will be empty)")

    layers = []
    for node in gltf["nodes"]:
        if "mesh" not in node:
            continue
        mesh = gltf["meshes"][node["mesh"]]
        prim = mesh["primitives"][0]
        pos = accessor(gltf, binary, prim["attributes"]["POSITION"]).astype(np.float64)
        nrm = accessor(gltf, binary, prim["attributes"]["NORMAL"]).astype(np.float32)
        idx = accessor(gltf, binary, prim["indices"]).reshape(-1, 3)
        mat = gltf["materials"][prim["material"]]
        if mesh["name"] == "Terrain":
            pos = np.array([[cx - hx, 0, cz + hz], [cx + hx, 0, cz + hz], [cx + hx, 0, cz - hz], [cx - hx, 0, cz - hz]])
            nrm = np.array([[0, 1, 0]] * 4, np.float32)
            idx = np.array([[0, 1, 2], [0, 2, 3]])
        else:
            c = pos[idx].mean(axis=1)
            keep = (np.abs(c[:, 0] - cx) <= hx) & (np.abs(c[:, 2] - cz) <= hz)
            idx = idx[keep]
            used = np.unique(idx)
            remap = np.full(len(pos), -1)
            remap[used] = np.arange(len(used))
            pos, nrm, idx = pos[used], nrm[used], remap[idx]
        pos = pos - [cx, 0, cz]
        if len(idx):
            layers.append((mesh["name"], pos.astype(np.float32), nrm, idx.astype(np.uint32), mat))

    # write
    views, accs, meshes, nodes, mats, chunks, off = [], [], [], [], [], [], 0

    def add(data, target):
        nonlocal off
        pad = (-len(data)) % 4
        chunks.append(data + b"\0" * pad)
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target})
        off += len(data) + pad
        return len(views) - 1

    for name, pos, nrm, idx, mat in layers:
        k = len(accs)
        accs += [
            {"bufferView": add(pos.tobytes(), 34962), "componentType": 5126, "count": len(pos), "type": "VEC3",
             "min": pos.min(0).tolist(), "max": pos.max(0).tolist()},
            {"bufferView": add(nrm.tobytes(), 34962), "componentType": 5126, "count": len(nrm), "type": "VEC3"},
            {"bufferView": add(idx.reshape(-1).tobytes(), 34963), "componentType": 5125, "count": idx.size, "type": "SCALAR"},
        ]
        mats.append(mat)
        meshes.append({"name": name, "primitives": [{"attributes": {"POSITION": k, "NORMAL": k + 1},
                                                    "indices": k + 2, "material": len(mats) - 1}]})
        nodes.append({"name": name, "mesh": len(meshes) - 1})

    north, west = to_latlon(cx - hx, cz - hz)
    south, east = to_latlon(cx + hx, cz + hz)
    extras = dict(ex)
    extras.update({
        "bounds": {"west": west, "east": east, "south": south, "north": north},
        "mapBoxInModel": {"xWest": -hx, "xEast": hx, "zNorth": -hz, "zSouth": hz},
        "centre": {"lat": clat, "lon": clon},
        "croppedTo": f"{w_m:.0f} x {d_m:.0f} m",
    })
    nodes.append({"name": "UCL East AR (OSM 1:1, cropped)", "children": list(range(len(nodes))), "extras": extras})
    out = {"asset": {"version": "2.0", "generator": "crop_glb.py"}, "scene": 0,
           "scenes": [{"nodes": [len(nodes) - 1]}], "nodes": nodes, "meshes": meshes, "materials": mats,
           "accessors": accs, "bufferViews": views}
    binb = b"".join(chunks)
    out["buffers"] = [{"byteLength": len(binb)}]
    js = json.dumps(out, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    os.makedirs(os.path.dirname(a.dst) or ".", exist_ok=True)
    with open(a.dst, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(binb)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(binb), 0x004E4942) + binb)
    print(f"centre {clat:.6f}, {clon:.6f}; {w_m:.0f} x {d_m:.0f} m; "
          + ", ".join(f"{n} {len(i)}" for n, _, _, i, _ in layers) + f" triangles -> {a.dst}")


if __name__ == "__main__":
    main()