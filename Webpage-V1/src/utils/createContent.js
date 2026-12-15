// BASED ON CASA0019 Workshop 03: createContent.js builds an "origin" node
// (in AR the image-target pipeline moves it onto the card), loads the GLB
// with LoadAssetContainerAsync and adds lights.
// OUR EXTENSION: the park model is scaled to the card size, and a pin is added
// for every sensor (coloured, numbered, the chosen one glows and pulses).
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { LoadAssetContainerAsync } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF";               // teaches Babylon to read .glb files

import { AR } from "../config.js";
import { configureGeoFromScene, latLonToModel } from "./geoUtils.js";
import { COLOURS } from "./batSummary.js";

const deg = (d) => (d * Math.PI) / 180;
const IDLE = Color3.FromHexString("#9ca3af");   // grey: pins of other sensors in AR

// A simple material: colour + how much it glows by itself
function mat(scene, name, color, { alpha = 1, emissive = 0 } = {}) {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = color;
    m.emissiveColor = color.scale(emissive);
    m.specularColor = Color3.Black();
    m.alpha = alpha;
    m.backFaceCulling = false;
    return m;
}

// A round number badge, drawn on a canvas texture, that always faces the viewer
function numberLabel(scene, id, text, colour) {
    const tex = new DynamicTexture(`labelTex-${id}`, { width: 128, height: 128 }, scene, true);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, 128, 128);
    ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fillStyle = colour.toHexString(); ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = "#ffffff"; ctx.stroke();
    ctx.fillStyle = "#140f22"; ctx.font = "bold 64px Inter, Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 64, 68);
    tex.hasAlpha = true;
    tex.update();
    const m = new StandardMaterial(`labelMat-${id}`, scene);
    m.diffuseTexture = tex; m.emissiveTexture = tex; m.useAlphaFromDiffuseTexture = true;
    m.disableLighting = true; m.backFaceCulling = false;
    const plane = MeshBuilder.CreatePlane(`label-${id}`, { size: 70 }, scene);
    plane.material = m;
    plane.billboardMode = Mesh.BILLBOARDMODE_ALL;   // always turn to face the camera
    return plane;
}

/**
 * @param {Scene} scene
 * @param {Object} sensors   GeoJSON FeatureCollection (sensors.geojson)
 * @param {string} modelUrl
 */
export async function createContent(scene, sensors, modelUrl) {
    // ---- lights (workshop 03: without light, the model's materials are black) ----
    const hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);  // soft light from the sky
    hemi.intensity = 0.9;
    const sun = new DirectionalLight("sun", new Vector3(-0.4, -1, 0.3), scene); // shading on walls
    sun.intensity = 0.6;
    // makes the lit pin and beam glow
    const glow = new GlowLayer("glow", scene, { blurKernelSize: 24 });
    glow.intensity = 0.8;

    // ---- the chain of nodes the park hangs from ----
    // origin  = where the card is (moved by AR in step 8, lies on the table on the home page)
    //  └ view   = your own zoom / turn (step 9)
    //     └ spin   = turn north to the top of the card
    //        └ tilt   = lay the model flat on the card
    //           └ park   = scale metres -> card size
    //              └ the GLB
    const origin = new TransformNode("origin", scene);
    origin.setEnabled(false);
    const view = new TransformNode("view", scene);
    view.parent = origin;

    // Card outline (0.75 x 1 card heights), drawn in the card plane: if it lines
    // up with the printed card on the phone, the AR frame is right (step 8)
    const outline = MeshBuilder.CreateLines("cardOutline", {
        points: [[-0.375, -0.5], [0.375, -0.5], [0.375, 0.5], [-0.375, 0.5], [-0.375, -0.5]].map(([x, y]) => new Vector3(x, y, 0)),
    }, scene);
    outline.color = Color3.White();
    outline.parent = view;
    outline.isPickable = false;
    outline.setEnabled(AR.SHOW_CARD_OUTLINE);

    const spin = new TransformNode("cardSpin", scene);
    spin.parent = view;
    spin.rotation.z = deg(AR.CARD_SPIN_DEG);
    const tilt = new TransformNode("cardTilt", scene);
    tilt.parent = spin;
    tilt.rotation.x = deg(AR.CARD_TILT_DEG);
    const park = new TransformNode("park", scene);
    park.parent = tilt;
    park.position.y = AR.LIFT;

    // ---- park model (workshop 03: LoadAssetContainerAsync) ----
    const container = await LoadAssetContainerAsync(modelUrl, scene);
    container.addAllToScene();
    for (const m of container.materials) m.backFaceCulling = false;  // solid from every side
    const gltfRoot = container.meshes.find((m) => m.name === "__root__");
    gltfRoot.parent = park;
    container.meshes.forEach((m) => (m.isPickable = false));

    // 1500 m wide model -> 0.75 card heights wide
    const extras = configureGeoFromScene(scene);
    const widthM = extras.mapBoxInModel.xEast - extras.mapBoxInModel.xWest;
    park.scaling.setAll(AR.MODEL_SIZE / widthM);
    console.log(`[model] ${widthM} m wide, scale ${park.scaling.x.toExponential(2)}`);

    // ---- one pin per sensor, in model metres under the glTF root ----
    // (so the pins scale and turn together with the park)
    const pins = new Map();
    for (const f of sensors.features) {
        const p = f.properties;
        const [lon, lat] = f.geometry.coordinates;
        const { x, z } = latLonToModel(lat, lon);           // lat/lon -> metres in the model
        const colour = Color3.FromHexString(COLOURS[p.id] || "#8b5cf6");

        const node = new TransformNode(`sensor-${p.id}`, scene);
        node.parent = gltfRoot;
        node.position.set(x, 0, z);

        // pin = a cone (70 m tall in the model) with a ball on top
        const pin = MeshBuilder.CreateCylinder(`pin-${p.id}`, { height: 70, diameterTop: 30, diameterBottom: 3, tessellation: 24 }, scene);
        pin.position.y = 35;
        pin.parent = node;
        const head = MeshBuilder.CreateSphere(`head-${p.id}`, { diameter: 34 }, scene);
        head.position.y = 78;
        head.parent = node;
        // ring on the ground and a beam of light, only for the chosen sensor
        const ring = MeshBuilder.CreateTorus(`ring-${p.id}`, { diameter: 90, thickness: 6, tessellation: 48 }, scene);
        ring.position.y = 2;
        ring.parent = node;
        const beam = MeshBuilder.CreateCylinder(`beam-${p.id}`, { height: 260, diameter: 18, tessellation: 16 }, scene);
        beam.position.y = 130;
        beam.parent = node;

        const idle = mat(scene, `idle-${p.id}`, IDLE, { emissive: 0.15 });   // grey
        const soft = mat(scene, `soft-${p.id}`, colour, { emissive: 0.45 }); // own colour
        const lit = mat(scene, `lit-${p.id}`, colour, { emissive: 0.9 });    // chosen: bright
        beam.material = mat(scene, `beamMat-${p.id}`, colour, { alpha: 0.35, emissive: 1 });
        ring.material = mat(scene, `ringMat-${p.id}`, colour, { emissive: 1 });

        // Big invisible cylinder so the pin is easy to tap on a phone
        const hit = MeshBuilder.CreateCylinder(`hit-${p.id}`, { height: 110, diameter: 50 }, scene);
        hit.position.y = 55;
        hit.parent = node;
        hit.visibility = 0;

        // number badge (not parented: billboards misbehave under the mirrored
        // glTF root, so it is moved above the pin every frame, see below)
        const label = numberLabel(scene, p.id, String(p.node_id ?? p.id), colour);

        // metadata tells the tap code which sensor a mesh belongs to
        for (const m of [pin, head, hit, label]) m.metadata = { sensorId: p.id };
        for (const m of [ring, beam]) m.isPickable = false;

        pins.set(p.id, { node, pin, head, ring, beam, hit, idle, soft, lit, label, feature: f });
    }

    let activeId = null;
    let mapMode = false;          // true on the home page: all pins coloured and numbered

    /** Light up one sensor (or none: null) */
    function showSensor(id) {
        activeId = id;
        for (const [sid, s] of pins) {
            const on = sid === id;
            s.pin.material = s.head.material = on ? s.lit : mapMode ? s.soft : s.idle;
            s.label.setEnabled(mapMode);
            s.ring.setEnabled(on);
            s.beam.setEnabled(on);
            s.node.scaling.setAll(on ? 1.5 : 1);
        }
    }
    showSensor(null);

    // every frame: keep each number badge just above its pin, the same size as the pin
    scene.onBeforeRenderObservable.add(() => {
        if (!mapMode) return;
        for (const s of pins.values()) {
            const base = s.node.getAbsolutePosition();
            const top = s.head.getAbsolutePosition();
            const up = top.subtract(base);                    // pin direction, in world units
            const k = s.node.scaling.x > 1 ? 1.9 : 1.75;
            s.label.position.copyFrom(base.add(up.scale(k)));
            s.label.scaling.setAll((up.length() / 78) * 0.9);
        }
    });

    // every frame: pulse the chosen sensor's ring and beam
    let t = 0;
    scene.onBeforeRenderObservable.add(() => {
        t += scene.getEngine().getDeltaTime() / 1000;
        const s = pins.get(activeId);
        if (!s) return;
        const k = (t % 1.2) / 1.2;                          // 0 -> 1 every 1.2 s
        s.ring.scaling.setAll(1 + k * 1.6);                 // ring grows ...
        s.ring.material.alpha = 1 - k;                      // ... and fades
        s.beam.material.alpha = 0.25 + 0.15 * Math.sin(t * 5);
        s.head.position.y = 78 + Math.sin(t * 3) * 4;       // head bobs
    });

    return {
        origin,
        view,
        park,
        gltfRoot,
        extras,
        pins,
        showSensor,
        /** home page: all pins coloured and numbered */
        setMapMode(on) {
            mapMode = on;
            outline.setEnabled(!on && AR.SHOW_CARD_OUTLINE);   // no card frame on the home page
            showSensor(activeId);
        },
        get activeId() { return activeId; },
        sensorAt: (mesh) => mesh?.metadata?.sensorId ?? null,
    };
}