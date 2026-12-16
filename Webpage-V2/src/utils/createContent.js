// BASED ON CASA0019 Workshop 03: createContent.js builds an "origin" node
// (in AR the image-target pipeline moves it onto the card), loads the GLB
// with LoadAssetContainerAsync and adds lights.
// OUR EXTENSION: the park model is scaled to the card size, and every sensor
// gets a bat marker like the physical device (frosted acrylic bat + blue LED,
// batMarker.js). The LEDs follow the bat data with a 400 ms fade (setLevels);
// the chosen sensor gets a ring on the ground and is numbered on the 3D map.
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
import { createBatMarker, LED_BLUE } from "./batMarker.js";
import { PLAYBACK, MODEL_BRIGHTNESS } from "../config.js";

const deg = (d) => (d * Math.PI) / 180;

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
    const glow = new GlowLayer("glow", scene, { blurKernelSize: 32 });
    glow.intensity = 0.6;
    // bat markers glow only with their LED's blue light (an unlit marker does not glow);
    // everything else glows with its own emissive colour as usual
    glow.customEmissiveColorSelector = (mesh, subMesh, material, result) => {
        if (mesh.glowLevel !== undefined) {
            const k = mesh.glowLevel;
            result.set(LED_BLUE.r * k, LED_BLUE.g * k, LED_BLUE.b * k, 1);
        } else if (material?.emissiveColor) {
            const e = material.emissiveColor;
            result.set(e.r, e.g, e.b, 1);
        } else {
            result.set(0, 0, 0, 0);
        }
    };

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
    for (const m of container.materials) {
        m.backFaceCulling = false;                      // solid from every side
        // darker colours (config.js MODEL_BRIGHTNESS: 1 = colours of the file, 0.5 = half as bright)
        if (m.albedoColor) m.albedoColor = m.albedoColor.scale(MODEL_BRIGHTNESS);
    }
    const gltfRoot = container.meshes.find((m) => m.name === "__root__");
    gltfRoot.parent = park;
    container.meshes.forEach((m) => (m.isPickable = false));

    // 1500 m wide model -> 0.75 card heights wide
    const extras = configureGeoFromScene(scene);
    const widthM = extras.mapBoxInModel.xEast - extras.mapBoxInModel.xWest;
    const depthM = extras.mapBoxInModel.zSouth - extras.mapBoxInModel.zNorth;
    // fit the model on the 3:4 card: MODEL_SIZE of the card's width, and never taller than the card
    park.scaling.setAll(Math.min(AR.MODEL_SIZE / widthM, (AR.MODEL_SIZE * 4 / 3) / depthM));
    console.log(`[model] ${widthM} m wide, scale ${park.scaling.x.toExponential(2)}`);

    // ---- one bat marker per sensor, in model metres under the glTF root ----
    // (so the markers scale and turn together with the park)
    const pins = new Map();
    for (const f of sensors.features) {
        const p = f.properties;
        const [lon, lat] = f.geometry.coordinates;
        const { x, z } = latLonToModel(lat, lon);           // lat/lon -> metres in the model
        const colour = Color3.FromHexString(COLOURS[p.id] || "#8b5cf6");

        const node = new TransformNode(`sensor-${p.id}`, scene);
        node.parent = gltfRoot;
        // the printed model has a round LED hole for each node: stand the marker in it
        const slot = extras.sensorSlots?.[p.id];
        if (slot) node.position.set(slot[0], slot[1], slot[2]);
        else node.position.set(x, 0, z);

        const marker = createBatMarker(scene, p.id, node);
        marker.setLevel(0);

        // ring on the ground: only for the sensor you chose (tap, GPS or card)
        const ring = MeshBuilder.CreateTorus(`ring-${p.id}`, { diameter: 110, thickness: 6, tessellation: 48 }, scene);
        ring.position.y = 2;
        ring.parent = node;
        ring.material = mat(scene, `ringMat-${p.id}`, colour, { emissive: 1 });
        ring.isPickable = false;

        // Big invisible cylinder so the marker is easy to tap on a phone
        const hit = MeshBuilder.CreateCylinder(`hit-${p.id}`, { height: 70, diameter: 70 }, scene);
        hit.position.y = 35;
        hit.parent = node;
        hit.visibility = 0;

        // number badge (not parented: billboards misbehave under the mirrored
        // glTF root, so it is moved above the marker every frame, see below)
        const label = numberLabel(scene, p.id, String(p.node_id ?? p.id), colour);
        glow.addExcludedMesh(label);                        // the number does not glow, only the LED

        // metadata tells the tap code which sensor a mesh belongs to
        for (const m of [...marker.meshes, hit, label]) m.metadata = { sensorId: p.id };

        pins.set(p.id, { node, marker, ring, hit, label, feature: f, level: 0, target: 0 });
    }

    let activeId = null;
    let mapMode = false;          // true on the home page: numbered markers

    /** Choose one sensor (ring on the ground), or none: null. Does not change the LEDs. */
    function showSensor(id) {
        activeId = id;
        for (const [sid, s] of pins) {
            const on = sid === id;
            s.label.setEnabled(mapMode);
            s.ring.setEnabled(on);
            s.node.scaling.setAll(on ? 1.25 : 1);
        }
    }
    showSensor(null);

    /** LED targets, like the device: levels[0..9] in 0..100 (null/0 = off), faded over PLAYBACK.FADE_MS */
    function setLevels(levels) {
        sensors.features.forEach((f, i) => {
            const s = pins.get(f.properties.id);
            s.target = Math.max(0, Math.min(100, levels?.[i] ?? 0)) / 100;
        });
    }

    const tmp = new Vector3();
    scene.onBeforeRenderObservable.add(() => {
        const dt = scene.getEngine().getDeltaTime();
        const step = dt / PLAYBACK.FADE_MS;                 // a full 0 -> 100 % fade takes FADE_MS, like the device
        const cam = scene.activeCamera;
        for (const s of pins.values()) {
            // LED fade: move towards the target at a fixed rate (no jumps, no flicker)
            if (s.level !== s.target) {
                const d = s.target - s.level;
                s.level = Math.abs(d) <= step ? s.target : s.level + Math.sign(d) * step;
                s.marker.setLevel(s.level);
            }
            // turn the flat bat around its peg so it faces the viewer (the park stays still)
            if (cam && s.node.isEnabled()) {
                const inv = s.node.parent.getWorldMatrix().clone().invert();
                Vector3.TransformCoordinatesToRef(cam.globalPosition, inv, tmp);
                s.marker.group.rotation.y = Math.atan2(tmp.x - s.node.position.x, tmp.z - s.node.position.z);
            }
            // number badge just above the wings
            if (mapMode) {
                const base = s.node.getAbsolutePosition();
                const top = s.marker.led.getAbsolutePosition();
                const up = top.subtract(base);              // marker direction, in world units
                s.label.position.copyFrom(base.add(up.scale(3.5)));
                s.label.scaling.setAll((up.length() / 28) * 0.5);
            }
        }
    });

    // pulse the chosen sensor's ring
    let t = 0;
    scene.onBeforeRenderObservable.add(() => {
        t += scene.getEngine().getDeltaTime() / 1000;
        const s = pins.get(activeId);
        if (!s) return;
        const k = (t % 1.6) / 1.6;
        s.ring.scaling.setAll(1 + k * 1.2);
        s.ring.material.alpha = 1 - k;
    });

    return {
        origin,
        view,
        park,
        gltfRoot,
        extras,
        pins,
        showSensor,
        setLevels,
        /** home page: numbered markers, no card frame */
        setMapMode(on) {
            mapMode = on;
            outline.setEnabled(!on && AR.SHOW_CARD_OUTLINE);   // no card frame on the home page
            showSensor(activeId);
        },
        get activeId() { return activeId; },
        sensorAt: (mesh) => mesh?.metadata?.sensorId ?? null,
    };
}
