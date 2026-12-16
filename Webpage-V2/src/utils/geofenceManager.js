// BASED ON CASA0019 Workshop 08 (Other Realities): geofencing
// (distance to every sensor, nearest first, enter / exit events).
// Changes (our extension):
//  - the distance is the same great-circle (haversine) formula Turf's
//    distance() uses, written out here so no extra package is needed
//  - one consistent `activeFeature` property (the workshop code mixes
//    `activeFeatures` and `activeFeature`)
//  - two radii (enter / exit) so GPS noise around the edge does not flicker
//  - readings with poor accuracy are ignored for triggering
// great-circle distance in metres (haversine; same as turf.distance(..., {units:"meters"}))
export function distanceM(lat1, lon1, lat2, lon2) {
    const R = 6371008.8, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
}

export class GeofenceManager {
    /**
     * @param {Object} geojson  FeatureCollection of Point features (the sensors)
     * @param {Object} options  { enterRadius, exitRadius, maxAccuracy, onEnter, onExit }
     */
    constructor(geojson, { enterRadius = 10, exitRadius = 15, maxAccuracy = 25, onEnter, onExit } = {}) {
        this.features = geojson.features;
        this.enterRadius = enterRadius;
        this.exitRadius = exitRadius;
        this.maxAccuracy = maxAccuracy;
        this.onEnter = onEnter;
        this.onExit = onExit;
        this.activeFeature = null;
    }

    /** Distance (metres) from the user to every feature, nearest first. */
    distances(latitude, longitude) {
        return this.features
            .map((feature) => {
                const [lon, lat] = feature.geometry.coordinates;
                return { feature, meters: distanceM(latitude, longitude, lat, lon) };
            })
            .sort((a, b) => a.meters - b.meters);
    }

    update({ latitude, longitude, accuracy }) {
        const list = this.distances(latitude, longitude);
        if (accuracy > this.maxAccuracy) return list; // too noisy to trigger

        // exit
        if (this.activeFeature) {
            const current = list.find((d) => d.feature === this.activeFeature);
            if (current.meters > this.exitRadius) {
                const left = this.activeFeature;
                this.activeFeature = null;
                console.log(`[Geofence] exit ${left.properties.name}`);
                this.onExit?.(left);
            }
        }
        // enter
        const nearest = list[0];
        if (!this.activeFeature && nearest && nearest.meters <= this.enterRadius) {
            this.activeFeature = nearest.feature;
            console.log(`[Geofence] enter ${nearest.feature.properties.name} (${nearest.meters.toFixed(1)} m)`);
            this.onEnter?.(nearest.feature, nearest.meters);
        }
        return list;
    }
}
