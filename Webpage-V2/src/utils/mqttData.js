// OUR EXTENSION, BASED ON CASA0019 Workshop 02 (MQTT in the browser):
// all the website's data comes from MQTT, not from local files.
// The data was uploaded once as RETAINED messages (tools/publish_web_data.py in
// the project's working copy), so the broker hands it over as soon as we subscribe:
//   <BASE>/sensors           the 10 sensors (GeoJSON)
//   <BASE>/summary           per-node totals, charts, species
//   <BASE>/playback/frames   the 60 historical hourly frames
//   <BASE>/playback/months   the monthly counts for the Year / Month query
// Read only, no login: the browser uses the open WebSocket port (wss 8081).
import { DATA, MQTT_LIB } from "../config.js";

const PARTS = ["sensors", "summary", "playback/frames", "playback/months"];

/**
 * @param {Function} onStatus  (text) => void, for the loading message
 * @returns {Promise<{sensors, summary, playback}>}
 */
export async function loadDataFromMqtt(onStatus = () => {}) {
    onStatus("Connecting to MQTT…");
    let mqtt;
    try {
        mqtt = (await import(/* @vite-ignore */ MQTT_LIB)).default;
    } catch {
        throw new Error("Could not load the MQTT library (check the internet connection)");
    }
    const wss = location.protocol === "https:";
    const url = `${wss ? "wss" : "ws"}://${DATA.BROKER}:${wss ? DATA.WSS_PORT : DATA.WS_PORT}`;

    return new Promise((resolve, reject) => {
        const got = {};
        const client = mqtt.connect(url, { connectTimeout: 15000, reconnectPeriod: 2000, clean: true });
        const timer = setTimeout(() => {
            client.end(true);
            const missing = PARTS.filter((k) => !got[k]).join(", ");
            reject(new Error(`No data from MQTT after ${DATA.TIMEOUT_MS / 1000} s (missing: ${missing})`));
        }, DATA.TIMEOUT_MS);

        client.on("connect", () => {
            onStatus("Loading data from MQTT…");
            client.subscribe(PARTS.map((k) => `${DATA.BASE}/${k}`), { qos: 1 });
        });
        client.on("message", (topic, payload) => {
            const key = topic.slice(DATA.BASE.length + 1);
            if (!PARTS.includes(key) || !payload.length) return;
            try { got[key] = JSON.parse(payload.toString()); } catch { return; }
            onStatus(`Loading data from MQTT… ${Object.keys(got).length}/${PARTS.length}`);
            if (PARTS.every((k) => got[k])) {
                clearTimeout(timer);
                client.end();
                resolve({
                    sensors: got.sensors,
                    summary: got.summary,
                    playback: { ...got["playback/frames"], months: got["playback/months"].months },
                });
            }
        });
    });
}
