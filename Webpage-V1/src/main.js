// =====================================================================
//  UCL East Bat Twin
//  Home page: 3D map of the park with the 10 bat sensors; tap one to see
//  its data, tap again to hear it.
//  "Use camera" (?ar): point the phone at a sensor card, the park appears
//  on the card with that sensor lit up (8th Wall image targets, workshop 03).
// =====================================================================
import "./style.css";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents";

import { MODEL_URL, SENSORS_URL, SUMMARY_URL, TARGETS_URL } from "./config.js";
import { createMapScene, createARScene } from "./utils/createScene.js";
import { createContent } from "./utils/createContent.js";
import { loadBatSummary, COLOURS } from "./utils/batSummary.js";
import { initPanel, showPanel, hidePanel } from "./utils/dataPanel.js";
import { playBats } from "./utils/batSound.js";
import { loadImageTargets } from "./utils/imageTargets.js";
import { setupImageTargets } from "./utils/imageTargetPipeline.js";
import { createModelViewer } from "./utils/modelViewer.js";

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

// Which sensor did the user tap? (the pin itself first, then the bigger invisible tap area)
function pickSensor(scene, content) {
    const visible = scene.pick(scene.pointerX, scene.pointerY, (m) => m.metadata?.sensorId && m.visibility > 0 && m.isEnabled());
    const pick = visible?.hit ? visible : scene.pick(scene.pointerX, scene.pointerY, (m) => m.metadata?.sensorId);
    return content.sensorAt(pick?.pickedMesh);
}

async function start() {
    // load both data files at the same time
    const [sensors, bats] = await Promise.all([
        fetch(SENSORS_URL).then((r) => r.json()),
        loadBatSummary(SUMMARY_URL),
    ]);
    const byId = Object.fromEntries(sensors.features.map((f) => [f.properties.id, f]));

    const { scene } = AR_MODE ? createARScene(canvas) : createMapScene(canvas);
    const content = await createContent(scene, sensors, MODEL_URL);

    function listen(id) {
        const data = bats.get(id);
        const { calls, volume } = playBats(data?.per_hour ?? 0, bats.maxPerHour, data?.species ?? []);
        toast(calls
            ? `${byId[id].properties.name}: ${data.per_hour} detections per hour · volume ${Math.round(volume * 100)}%`
            : `${byId[id].properties.name}: no bat data`);
    }
    function openPanel(id) {
        document.documentElement.style.setProperty("--accent", COLOURS[id]);  // page colour follows the sensor
        showPanel(byId[id], bats.get(id), COLOURS[id]);
    }
    initPanel();
    $("btn-listen").onclick = () => content.activeId && listen(content.activeId);

    const app = { scene, content, bats, byId, listen, openPanel };
    window.batTwin = app;                     // handy for testing in the browser console
    return AR_MODE ? startAR(app) : startMap(app);
}

// ---------------------------------------------------------------------
// Home page: the park lies on a table, tap a sensor
// ---------------------------------------------------------------------
function startMap({ scene, content, listen, openPanel }) {
    content.origin.rotationQuaternion = Quaternion.RotationAxis(new Vector3(1, 0, 0), Math.PI / 2);
    content.origin.setEnabled(true);
    content.setMapMode(true);

    $("status").textContent = "10 bat sensors";
    $("hint").textContent = "Tap a point to see its bats";
    show("btn-camera", true);

    scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERTAP) return;
        const id = pickSensor(scene, content);
        if (!id) return;
        if (id === content.activeId) return listen(id);   // second tap on the same point: sound
        content.showSensor(id);
        openPanel(id);
        $("hint").textContent = "Tap the point again to hear its bats";
    });
    $("panel-close").onclick = () => {
        hidePanel();
        content.showSensor(null);
        $("hint").textContent = "Tap a point to see its bats";
    };
}

// ---------------------------------------------------------------------
// Camera view (workshop 03): the park appears on the sensor card
// ---------------------------------------------------------------------
function startAR({ scene, content, listen, openPanel }) {
    const scanHint = "Point your camera at a sensor card";
    $("status").textContent = "Camera";
    $("hint").textContent = scanHint;
    show("btn-map", true);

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
            $("hint").textContent = scanHint;
            show("btn-hold", false);
            show("hold-tools", false);
        },
    });
    $("btn-hold").onclick = () => targets.hold();
    $("btn-scan").onclick = () => targets.scanNext();
    $("btn-reset").onclick = () => viewer.reset();

    scene.onPointerObservable.add((info) => {
        if (info.type !== PointerEventTypes.POINTERTAP) return;
        const id = pickSensor(scene, content);
        if (id) listen(id);
    });
    $("panel-close").onclick = () => hidePanel();
    window.batTwin.targets = targets;
    window.batTwin.viewer = viewer;
}

function showError(e) {
    console.error(e);
    $("status").textContent = `Error: ${e.message}`;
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