// =====================================================================
//  UCL East Bat Twin — the digital twin of AFTER DARK
//  Home page: 3D map of the park. The 10 bat markers play the same 60 historical
//  hours as the physical device, by themselves (no Play button), or follow the
//  device live over MQTT when it is on. Tap a marker to explore that sensor
//  (playback pauses; "Return to Auto Playback" resumes). Live GPS opens the
//  sensor you walk up to (within 20 m).
//  "Use camera" (?ar): point the phone at a sensor card, the park appears on the
//  card (8th Wall image targets, workshop 03), with your distance to that sensor.
// =====================================================================
import "./style.css";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents";

import { MODEL_URL, TARGETS_URL, AR } from "./config.js";
import { createMapScene, createARScene } from "./utils/createScene.js";
import { createContent } from "./utils/createContent.js";
import { batSummaryFrom, COLOURS } from "./utils/batSummary.js";
import { loadDataFromMqtt } from "./utils/mqttData.js";
import { initPanel, showPanel, hidePanel } from "./utils/dataPanel.js";
import { playBats } from "./utils/batSound.js";
import { loadImageTargets } from "./utils/imageTargets.js";
import { setupImageTargets } from "./utils/imageTargetPipeline.js";
import { createModelViewer } from "./utils/modelViewer.js";
import { setupGps } from "./utils/gpsTracker.js";
import { GeoLocationService } from "./utils/geolocation.js";
import { distanceM } from "./utils/geofenceManager.js";
import { createPlayer, gaugePosition, hourLevel } from "./utils/playback.js";
import { initPlaybackPanel, showFrame, showMode, showLink } from "./utils/playbackPanel.js";
import { connectDevice } from "./utils/deviceSync.js";

const $ = (id) => document.getElementById(id);
const show = (id, on) => $(id).classList.toggle("hidden", !on);
const canvas = $("renderCanvas");

// Two ways to open the site:  (no ?) = 3D map home page,  ?ar = camera
const AR_MODE = new URLSearchParams(location.search).has("ar");

// a message that disappears after 2.5 s
let toastTimer;
function toast(text) {
    const el = $("toast");
    el.textContent = text;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2500);
}

// Which sensor did the user tap? (the marker itself first, then the bigger invisible tap area)
function pickSensor(scene, content) {
    const visible = scene.pick(scene.pointerX, scene.pointerY, (m) => m.metadata?.sensorId && m.visibility > 0 && m.isEnabled());
    const pick = visible?.hit ? visible : scene.pick(scene.pointerX, scene.pointerY, (m) => m.metadata?.sensorId);
    return content.sensorAt(pick?.pickedMesh);
}

async function start() {
    // all data comes from MQTT (retained messages, read only)
    const { sensors, summary, playback } = await loadDataFromMqtt((text) => { $("hint").textContent = text; });
    const bats = batSummaryFrom(summary);
    // names without the brackets: "Node 6 (marker 7)" -> "Node 6"
    for (const f of sensors.features) f.properties.name = f.properties.name.replace(/\s*\(.*?\)/g, "").trim();
    const byId = Object.fromEntries(sensors.features.map((f) => [f.properties.id, f]));
    const ids = sensors.features.map((f) => f.properties.id);

    const { scene } = AR_MODE ? createARScene(canvas) : createMapScene(canvas);
    const content = await createContent(scene, sensors, MODEL_URL);

    // ---------- the lights: historical playback, the device, or one sensor ----------
    const lights = createLights({ content, sensors, ids, bats, playback });

    function listen(id) {
        const data = bats.get(id);
        const { calls, volume } = playBats(data?.per_hour ?? 0, bats.maxPerHour, data?.species ?? [], id);
        toast(calls
            ? `${byId[id].properties.name}: ${data.per_hour} detections per hour · volume ${Math.round(volume * 100)}%`
            : `${byId[id].properties.name}: no bat data`);
    }
    function openPanel(id) {
        document.documentElement.style.setProperty("--accent", COLOURS[id]);  // page colour follows the sensor
        showPanel(byId[id], bats.get(id), COLOURS[id]);
        lights.fillMonths(id);
        showDistance(id);
    }
    initPanel();
    $("btn-listen").onclick = () => content.activeId && listen(content.activeId);

    // your distance to the open sensor (when GPS is on)
    let lastFix = null;
    function showDistance(id = content.activeId) {
        const el = $("sensor-distance");
        if (!lastFix || !id) { el.classList.add("hidden"); return; }
        const [lon, lat] = byId[id].geometry.coordinates;
        const m = distanceM(lastFix.latitude, lastFix.longitude, lat, lon);
        el.textContent = `You are ${m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`} from this sensor`;
        el.classList.remove("hidden");
    }
    const setFix = (p) => { lastFix = p; showDistance(); };

    const app = { scene, content, bats, byId, sensors, lights, listen, openPanel, setFix };
    window.batTwin = app;                     // handy for testing in the browser console
    return AR_MODE ? startAR(app) : startMap(app);
}

// ---------------------------------------------------------------------
// Who drives the 10 LEDs: never two at once
//   independent  this page plays the 60 frames (state B)
//   synced       the physical device's MQTT state (state A); the local timer stops
//   paused/month the user explores one sensor; "Return to Auto Playback" resumes
// ---------------------------------------------------------------------
function createLights({ content, sensors, ids, bats, playback }) {
    let paused = false;
    let deviceState = null;              // last state from the device while it is online

    const player = createPlayer(playback, {
        onFrame(f, source) {
            if (paused && source === "local") return;
            content.setLevels(f.levels);
            showFrame(f, playback.frames.length);
        },
        onMode: (m) => showMode(m),
    });
    initPlaybackPanel(sensors, { onReturn: () => api.returnToAuto() });

    function applyDevice(state) {
        if (state.resolution === "month" && state.mode !== "menu") {
            // the device's monthly view (after Year -> Month -> Sensor on the device)
            showMode("deviceMonth");
            content.setLevels(state.levels);
            showFrame({ frame: null, counts: state.counts, levels: state.levels,
                        total: state.selected_count, gauge_position: state.gauge_position },
                      playback.frames.length,
                      { label: state.month_utc, sub: state.node ? `Node ${state.node} on the device` : "All sensors on the device" });
            return;
        }
        player.applyDeviceState(state);   // auto frames, or the dark menu
    }

    const api = {
        player,
        startAuto() { player.start(); },
        /** a device message arrived */
        deviceState(state) {
            deviceState = state;
            if (!paused) applyDevice(state);
        },
        deviceLost() {
            deviceState = null;
            if (!paused) player.deviceLost();
        },
        /** the user explores one sensor: playback pauses, only that LED shows its typical level */
        explore(id) {
            paused = true;
            player.pause();
            showMode("paused");
            const levels = ids.map((sid) => (sid === id ? hourLevel(bats.get(sid)?.per_hour ?? 0) : 0));
            content.setLevels(levels);
        },
        /** Year/Month query for the open sensor: all ten LEDs show that month, like the device */
        showMonth(id, ym) {
            const m = playback.months.find((x) => x.month === ym);
            if (!m) return;
            paused = true;
            player.pause();
            showMode("month");
            content.setLevels(m.levels);
            const i = ids.indexOf(id);
            const n = m.counts[i];
            showFrame({ frame: null, counts: m.counts, levels: m.levels, total: n, gauge_position: gaugePosition(n) },
                      playback.frames.length, { label: ym, sub: `${id.replace("node", "Node ")} · this month` });
            $("q-result").textContent = n == null ? "No record this month"
                : `Recorded Acoustic Detections: ${n.toLocaleString("en-GB")}`;
        },
        /** Home button: the playback starts again from Frame 01, like when the page opened */
        restart() {
            paused = false;
            if (deviceState) applyDevice(deviceState);   // the device is driving: follow it
            else player.replay();
        },
        returnToAuto() {
            paused = false;
            if (deviceState) applyDevice(deviceState);
            else player.resume();
        },
        get paused() { return paused; },
        /** the year and month lists of the panel's query, for one sensor */
        fillMonths(id) {
            const i = ids.indexOf(id);
            const withData = playback.months.filter((m) => m.counts[i] != null).map((m) => m.month);
            const years = [...new Set(withData.map((m) => m.slice(0, 4)))];
            const ySel = $("q-year"), mSel = $("q-month");
            ySel.innerHTML = `<option value="">Year</option>` + years.map((y) => `<option>${y}</option>`).join("");
            mSel.innerHTML = `<option value="">Month</option>`;
            $("q-result").textContent = withData.length ? "" : "No monthly records";
            ySel.onchange = () => {
                const months = withData.filter((m) => m.startsWith(ySel.value));
                mSel.innerHTML = `<option value="">Month</option>` +
                    months.map((m) => `<option value="${m}">${new Date(m + "-01").toLocaleDateString("en-GB", { month: "short" })}</option>`).join("");
            };
            mSel.onchange = () => mSel.value && api.showMonth(id, mSel.value);
        },
    };

    // live sync with the physical device (read only)
    connectDevice({
        onState: (s) => api.deviceState(s),
        onStatus: (text, online) => showLink(text, online),
        onLost: () => api.deviceLost(),
    });
    return api;
}

// ---------------------------------------------------------------------
// Home page: the park lies on a table; it plays by itself
// ---------------------------------------------------------------------
function startMap({ scene, content, sensors, byId, lights, listen, openPanel, setFix }) {
    content.origin.rotationQuaternion = Quaternion.RotationAxis(new Vector3(1, 0, 0), Math.PI / 2);
    content.origin.setEnabled(true);
    content.setMapMode(true);

    $("status").textContent = "10 bat sensors";
    $("hint").textContent = "Tap a bat to explore it";
    show("btn-camera", true);
    show("gps-card", true);
    show("pb-card", true);
    show("btn-home", true);
    lights.startAuto();                     // no Play button: it starts at once

    // Home button: back to how the page opened (view, no sensor chosen, playback from Frame 01)
    const cam = scene.activeCamera;
    const home = { alpha: cam.alpha, beta: cam.beta, radius: cam.radius, target: cam.target.clone() };
    $("btn-home").onclick = () => {
        hidePanel();
        content.showSensor(null);
        openedByGps = null;
        cam.alpha = home.alpha; cam.beta = home.beta; cam.radius = home.radius;
        cam.setTarget(home.target.clone());
        lights.restart();
        $("hint").textContent = "Tap a bat to explore it";
    };

    let openedByGps = null;
    function select(id) {
        content.showSensor(id);
        lights.explore(id);
        openPanel(id);
        $("hint").textContent = "Tap the bat again to hear it";
    }
    function backToAuto() {
        hidePanel();
        content.showSensor(null);
        openedByGps = null;
        lights.returnToAuto();
        $("hint").textContent = "Tap a bat to explore it";
    }

    scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERTAP) return;
        const id = pickSensor(scene, content);
        if (!id) return;
        if (id === content.activeId) return listen(id);   // second tap on the same bat: sound
        openedByGps = null;
        select(id);
    });
    $("panel-close").onclick = backToAuto;
    $("btn-auto").onclick = backToAuto;      // "Return to Auto Playback"

    // Live GPS (workshop 08): walk up to a sensor and it opens by itself
    setupGps({ scene, content, sensors }, {
        onEnter(id, metres) {
            openedByGps = id;
            select(id);
            toast(`You are at ${byId[id].properties.name} · ${Math.round(metres)} m`);
            navigator.vibrate?.([80, 60, 80]);
        },
        onExit(id) {
            if (openedByGps === id && content.activeId === id) backToAuto();   // only close what GPS opened
        },
        onPosition: setFix,
    });
}

// ---------------------------------------------------------------------
// Camera view (workshop 03): the park appears on the sensor card
// ---------------------------------------------------------------------
function startAR({ scene, content, byId, lights, listen, openPanel, setFix }) {
    const scanHint = "Point your camera at a sensor card";
    $("status").textContent = "Camera";
    $("hint").textContent = scanHint;
    show("btn-map", true);
    show("pb-card", false);                 // the playback card is only on the home page
    // turn the model the right way up on the printed card (config.js AR.AR_SPIN_DEG)
    scene.getTransformNodeByName("cardSpin").rotation.z += (AR.AR_SPIN_DEG * Math.PI) / 180;
    lights.startAuto();                     // the bats keep playing on the card too

    // GPS in the background: the panel then says how far you are from the scanned sensor
    const gps = new GeoLocationService(setFix, () => {});
    gps.start();

    // step 9: keep the model on screen and turn / move / zoom it with your fingers
    const viewer = createModelViewer(scene, content, canvas);

    // three modes: scan (looking for a card) -> track (on the card) -> hold (on screen)
    const targets = setupImageTargets(scene, content, viewer, {
        onFound(id) {
            openPanel(id);
            $("hint").textContent = "Move the camera away (or tap Hold) to keep the model";
            show("btn-hold", true);
            show("hold-tools", false);
            navigator.vibrate?.(80);
        },
        onHold() {
            $("hint").textContent = "Drag to turn · two fingers to move & zoom";
            show("btn-hold", false);
            show("hold-tools", true);
        },
        onScan() {
            hidePanel();
            if (lights.paused) lights.returnToAuto();
            $("hint").textContent = scanHint;
            show("btn-hold", false);
            show("hold-tools", false);
        },
    });
    $("btn-hold").onclick = () => targets.hold();
    $("btn-scan").onclick = () => targets.scanNext();
    $("btn-reset").onclick = () => viewer.reset();
    $("btn-auto").onclick = () => lights.returnToAuto();

    scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERTAP) return;
        const id = pickSensor(scene, content);
        if (id) listen(id);
    });
    $("panel-close").onclick = () => { hidePanel(); if (lights.paused) lights.returnToAuto(); };
    window.batTwin.targets = targets;
    window.batTwin.viewer = viewer;
}

function showError(e) {
    console.error(e);
    $("status").textContent = `Error: ${e.message}`;
    $("hint").textContent = e.message;            // e.g. no data from MQTT
}

// ---------------------------------------------------------------------
// Start-up
// ---------------------------------------------------------------------
// load a script file by adding a <script> tag
function loadScript(src, attrs = {}) {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    document.head.appendChild(el);
}

$("btn-camera").onclick = () => { location.href = "?ar"; };   // reload the page in camera mode
$("btn-map").onclick = () => { location.href = "./"; };       // back to the home page

if (!AR_MODE) {
    start().catch(showError);
} else {
    // workshop 03: the 8th Wall engine and XRExtras, copied into external/ by vite.config.js
    loadScript("./external/xr/xr.js", { "data-preload-chunks": "slam" });
    loadScript("./external/xrextras/xrextras.js");

    // wait until both have loaded, then configure the image targets and start
    let started = false;
    const go = async () => {
        if (started || !window.XR8 || !window.XRExtras) return;
        started = true;
        try {
            const targets = await loadImageTargets(TARGETS_URL);
            // disableWorldTracking: we only need the cards, not the room
            XR8.XrController.configure({ imageTargetData: targets, disableWorldTracking: true });
            XR8.addCameraPipelineModules([
                XRExtras.AlmostThere.pipelineModule(),   // "open this on a phone" page
                XRExtras.Loading.pipelineModule(),       // loading screen + camera permission
                XRExtras.RuntimeError.pipelineModule(),  // shows errors
            ]);
            await start();
        } catch (e) { showError(e); }
    };
    window.addEventListener("xrloaded", go);
    window.addEventListener("xrextrasloaded", go);
    go();
}
