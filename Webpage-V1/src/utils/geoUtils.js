// OUR EXTENSION: lat/lon -> model metres, using the bounds stored in the
// GLB root node (written by build_ucl_east_glb.py / crop_glb.py).
// Model frame (glTF): +X east, +Y up, -Z north, 1 unit = 1 m.

let box = null;

/** Find the root node extras that hold "bounds" and remember them. */
export function configureGeoFromScene(scene) {
    const node = scene.getNodes().find((n) => n.metadata?.gltf?.extras?.bounds);
    if (!node) throw new Error("The model has no lat/lon bounds (make it with tools/build_ucl_east_glb.py)");
    const { bounds: b, mapBoxInModel: m } = node.metadata.gltf.extras;
    box = { ...b, ...m };
    return node.metadata.gltf.extras;
}

/** Straight-line interpolation: fine for a 2 km area (the earth is flat enough here). */
export function latLonToModel(latitude, longitude) {
    return {
        x: box.xWest + ((longitude - box.west) / (box.east - box.west)) * (box.xEast - box.xWest),
        z: box.zNorth + ((box.north - latitude) / (box.north - box.south)) * (box.zSouth - box.zNorth),
    };
}