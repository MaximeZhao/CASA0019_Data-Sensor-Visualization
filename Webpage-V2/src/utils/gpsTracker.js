// OUR EXTENSION, built on CASA0019 Workshop 08 (GeoLocationService + Turf.js
// geofencing): live GPS on the home page. The card shows your position and
// the nearest sensor; the blue dot on the 3D map is you; walking within GPS.ENTER metres of a sensor
// opens that sensor (pin lit + data panel), walking away closes it again.
// Indoors, add ?sim to the address to pretend to stand next to any sensor.
import { GeoLocationService } from "./geolocation.js";
import { GeofenceManager } from "./geofenceManager.js";
import { createUserMarker } from "./userMarker.js";
import { GPS } from "../config.js";

const $ = (id) => document.getElementById(id);

/**
 * @param {Object} app        { scene, content, sensors }
 * @param {Object} handlers   { onEnter(id, metres), onExit(id), onPosition(p) }
 */
export function setupGps({ scene, content, sensors }, { onEnter, onExit, onPosition: onFix }) {
    const marker = createUserMarker(scene, content);
    const fence = new GeofenceManager(sensors, {
        enterRadius: GPS.ENTER,
        exitRadius: GPS.EXIT,
        maxAccuracy: GPS.MAX_ACCURACY,
        onEnter: (f, m) => onEnter(f.properties.id, m),
        onExit: (f) => onExit(f.properties.id),
    });

    function onPosition(p) {
        const list = fence.update(p);                      // distances, nearest first
        const onMap = marker.update(p.latitude, p.longitude, p.accuracy);
        const near = list[0];
        $("gps-lat").textContent = p.latitude.toFixed(6);
        $("gps-lon").textContent = p.longitude.toFixed(6);
        // many phones (and all laptops) give no altitude: show a dash then
        $("gps-alt").textContent = p.altitude == null ? "–" : `${p.altitude.toFixed(2)} m`;
        $("gps-near").textContent = near.feature.properties.name;
        $("gps-dist").textContent = `${Math.round(near.meters)} m`;
        $("gps-note").textContent =
            p.accuracy > GPS.MAX_ACCURACY ? `Waiting for a better signal (needs ±${GPS.MAX_ACCURACY} m)`
            : !onMap ? "You are outside the map area"
            : fence.activeFeature ? `You are at ${fence.activeFeature.properties.name}`
            : `Walk within ${GPS.ENTER} m of a sensor${p.simulated ? " · simulated" : ""}`;
        $("gps-time").textContent = new Date(p.timestamp).toLocaleTimeString("en-GB");
        onFix?.(p);
    }

    const gps = new GeoLocationService(onPosition, (msg) => { $("gps-note").textContent = `GPS: ${msg}`; });

    let on = false;
    $("btn-gps").onclick = () => {
        on = !on;
        $("gps-card").classList.toggle("on", on);
        $("btn-gps").textContent = on ? "Stop" : "Start";
        if (on) {
            $("gps-note").textContent = "Finding your position…";
            gps.start();
        } else {
            gps.stop();
            gps.stopSimulating();
            marker.hide();
            if (fence.activeFeature) { onExit(fence.activeFeature.properties.id); fence.activeFeature = null; }
        }
    };

    // ?sim: a list to "stand" next to a sensor (testing indoors)
    if (new URLSearchParams(location.search).has("sim")) {
        const sel = $("gps-sim");
        sel.classList.remove("hidden");
        sel.innerHTML = '<option value="">Simulate position…</option>' +
            sensors.features.map((f) => `<option value="${f.properties.id}">10 m from ${f.properties.name}</option>`).join("") +
            '<option value="far">Far from all sensors</option>';
        sel.onchange = () => {
            if (!sel.value) return gps.stopSimulating();
            if (!on) $("btn-gps").click();
            if (sel.value === "far") return gps.simulate(51.5445, -0.0050, 5);
            const [lon, lat] = sensors.features.find((f) => f.properties.id === sel.value).geometry.coordinates;
            gps.simulate(lat + 10 / 111320, lon, 5);          // 10 m north of the sensor
        };
    }
    return { gps, fence };
}
