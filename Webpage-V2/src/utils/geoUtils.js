// OUR EXTENSION: lat/lon -> model metres, using the bounds stored in the
// GLB root node.
// Model frame (glTF): +X east, +Y up, -Z north, 1 unit = 1 m.

let box = null;

/** Find the root node extras that hold "bounds" and remember them. */
export function configureGeoFromScene(scene) {
    const node = scene.getNodes().find((n) => n.metadata?.gltf?.extras?.bounds);
    if (!node) throw new Error("The model has no lat/lon bounds");
    const { bounds: b, mapBoxInModel: m } = node.metadata.gltf.extras;
    box = { ...b, ...m, geoAffine: node.metadata.gltf.extras.geoAffine };
    return node.metadata.gltf.extras;
}

/** Straight-line interpolation: fine for a 2 km area (the earth is flat enough here). */
export function latLonToModel(latitude, longitude) {
    // the 3D-printed model is turned ~22° on its board:
    // its lat/lon -> x/z fit is stored as two small formulas
    if (box.geoAffine) {
        const g = box.geoAffine;
        const e = (longitude - g.lon0) * g.kx, n = (latitude - g.lat0) * g.ky;   // metres east / north
        return { x: g.x[0] * e + g.x[1] * n + g.x[2], z: g.z[0] * e + g.z[1] * n + g.z[2] };
    }
    return {
        x: box.xWest + ((longitude - box.west) / (box.east - box.west)) * (box.xEast - box.xWest),
        z: box.zNorth + ((box.north - latitude) / (box.north - box.south)) * (box.zSouth - box.zNorth),
    };
}

/** Is a model point on the model (not past its edges)? */
export function insideModel(x, z) {
    return x >= box.xWest && x <= box.xEast && z >= box.zNorth && z <= box.zSouth;
}
