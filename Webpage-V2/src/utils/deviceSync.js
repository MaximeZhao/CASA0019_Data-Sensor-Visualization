// BASED ON CASA0019 Workshop 02 (Real time data and Charts): createMQTTManager
// connects the browser to the course broker over WebSockets (browsers cannot
// open the device's plain MQTT TCP port 1884). Ports as in the workshop:
// 8080 ws / 8081 wss without a login, 8090 / 8091 with one.
// OUR EXTENSION: subscribe (read only) to the AFTER DARK device's state topic and
// tell the page when the device is online, what it shows, and when it has gone quiet.
// No password is kept in this front-end code, and nothing is ever published.
import { DEVICE } from "../config.js";

// mqtt.js (the same library as workshop 02), loaded from a CDN only when needed
const MQTT_URL = "https://cdn.jsdelivr.net/npm/mqtt@5.17.0/dist/mqtt.esm.js";

/**
 * @param {Object} h  { onState(state), onStatus(text, online:boolean), onLost() }
 */
export async function connectDevice({ onState, onStatus, onLost }) {
    if (!DEVICE.ENABLED) { onStatus("MQTT off · local data", false); return null; }
    onStatus("MQTT connecting…", false);
    let mqtt;
    try {
        mqtt = (await import(/* @vite-ignore */ MQTT_URL)).default;
    } catch (e) {
        onStatus("MQTT library not loaded · local data", false);
        return null;
    }
    const wss = location.protocol === "https:";
    const url = `${wss ? "wss" : "ws"}://${DEVICE.BROKER}:${wss ? 8081 : 8080}`;
    const client = mqtt.connect(url, { keepalive: 60, reconnectPeriod: 5000, connectTimeout: 15000, clean: true });

    let lastAt = 0, lastMode = null, online = false;
    client.on("connect", () => {
        onStatus("MQTT connected · waiting for the device", false);
        client.subscribe(DEVICE.TOPIC, { qos: 0 }, (err) => err && onStatus(`MQTT subscribe failed (local data)`, false));
    });
    client.on("close", () => {
        if (online) { online = false; onLost(); }
        onStatus("MQTT not connected · local data", false);
    });
    client.on("error", () => onStatus("MQTT error (local data)", false));
    client.on("message", (topic, payload) => {
        let state;
        try { state = JSON.parse(payload.toString()); } catch { return; }
        if (state.status === "waiting_archive") {       // the device is still loading its 60 frames
            onStatus("Device online · loading its frames", false);
            return;
        }
        lastAt = Date.now();
        lastMode = state.mode;
        online = true;
        onStatus("Device online", true);
        onState(state);
    });

    // the device publishes every frame (2.5 s) in auto mode, but only once per choice
    // in its menu / monthly view, so "quiet" means different things in the two
    setInterval(() => {
        if (!online) return;
        const limit = lastMode === "auto" ? DEVICE.AUTO_SILENCE_MS : DEVICE.MENU_SILENCE_MS;
        if (Date.now() - lastAt > limit) {
            online = false;
            onStatus("Device quiet · local data", false);
            onLost();
        }
    }, 1000);
    return client;
}
