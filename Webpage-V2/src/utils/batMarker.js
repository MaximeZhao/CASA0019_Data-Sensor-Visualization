// OUR EXTENSION: the sensor markers look like the physical device's markers:
// a frosted acrylic bat (about 34 x 15 mm) with a 5 mm blue LED in the cavity
// under its body, standing on a peg. The LED brightness follows the bat data
// (setLevel 0..1); the frosted acrylic picks up a little of the blue light.
// Every marker has its OWN materials, so one node's brightness never changes another's.
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Constants } from "@babylonjs/core/Engines/constants";

export const LED_BLUE = Color3.FromHexString("#3d7bff");   // a blue 5 mm LED
const FROST = Color3.FromHexString("#e8ecf4");
const LED_OFF = Color3.FromHexString("#55607a");

// Size in model metres (the park model is 1500 m wide), 34 : 15 like the acrylic marker,
// made big enough to read on a phone
export const BAT_W = 130, BAT_H = 57, PEG_H = 18;

// The bat outline, drawn once on a canvas and shared as a texture (shape only;
// colours and brightness live in each marker's own material).
let batTexture = null;
function getBatTexture(scene) {
    if (batTexture) return batTexture;
    const W = 512, H = 224;
    const tex = new DynamicTexture("batShape", { width: W, height: H }, scene, true);
    const c = tex.getContext();
    c.clearRect(0, 0, W, H);
    const cx = W / 2;
    // one wing (right side), mirrored for the left: top edge sweeps up to the tip,
    // the lower edge has three scallops, like the acrylic marker
    const wing = [
        ["M", 0, 70], ["C", 40, 40, 120, 20, 236, 14],          // top edge to the wing tip
        ["C", 220, 60, 214, 92, 206, 120],                      // outer edge down
        ["C", 186, 104, 160, 104, 150, 122],                    // scallop 1
        ["C", 130, 104, 104, 106, 96, 128],                     // scallop 2
        ["C", 78, 112, 54, 116, 44, 140],                       // scallop 3
        ["L", 0, 150],
    ];
    function path(side) {
        for (const [op, ...v] of wing) {
            const p = v.map((n, i) => (i % 2 === 0 ? cx + side * n : n + 30));
            if (op === "M") c.moveTo(p[0], p[1]);
            else if (op === "L") c.lineTo(p[0], p[1]);
            else c.bezierCurveTo(...p);
        }
    }
    c.beginPath();
    path(1);
    c.lineTo(cx, 180);
    path(-1);
    c.closePath();
    // head with two ears, on top of the body
    c.moveTo(cx - 34, 104); c.lineTo(cx - 34, 52); c.lineTo(cx - 22, 70); c.lineTo(cx, 64);
    c.lineTo(cx + 22, 70); c.lineTo(cx + 34, 52); c.lineTo(cx + 34, 104); c.closePath();
    const g = c.createLinearGradient(0, 30, 0, 200);       // frosted: lighter at the top
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0.75)");
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 5; c.strokeStyle = "rgba(255,255,255,1)"; c.stroke();
    // the arch-shaped cavity for the LED dome
    c.globalCompositeOperation = "destination-out";
    c.beginPath(); c.moveTo(cx - 22, 200); c.lineTo(cx - 22, 150); c.arc(cx, 150, 22, Math.PI, 0); c.lineTo(cx + 22, 200); c.closePath();
    c.fillStyle = "rgba(0,0,0,0.55)"; c.fill();
    c.globalCompositeOperation = "source-over";
    tex.hasAlpha = true;
    tex.update();
    batTexture = tex;
    return tex;
}

// Soft round light (white centre fading out), shared by the halo and the light pool
let lightTexture = null;
function getLightTexture(scene) {
    if (lightTexture) return lightTexture;
    const S = 256;
    const tex = new DynamicTexture("batLight", { width: S, height: S }, scene, true);
    const c = tex.getContext();
    const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.55)");
    g.addColorStop(0.6, "rgba(255,255,255,0.15)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    tex.hasAlpha = true;
    tex.update();
    lightTexture = tex;
    return tex;
}
function lightMaterial(scene, name) {
    const m = new StandardMaterial(name, scene);
    m.diffuseTexture = getLightTexture(scene);
    m.opacityTexture = getLightTexture(scene);
    m.emissiveColor = LED_BLUE;
    m.disableLighting = true;
    m.backFaceCulling = false;
    m.alphaMode = Constants.ALPHA_ADD;          // light adds up, it never darkens the map
    m.alpha = 0;
    return m;
}

/**
 * @param {Scene} scene
 * @param {string} id      sensor id (node1 ...)
 * @param {TransformNode} parent  the sensor's node (in model metres)
 * @returns {{group, meshes, setLevel(level:number), top:number}}
 */
export function createBatMarker(scene, id, parent) {
    const group = new TransformNode(`bat-${id}`, scene);   // turned to face the camera every frame
    group.parent = parent;

    // frosted acrylic bat (a flat shape, seen from both sides)
    const acrylic = new StandardMaterial(`acrylic-${id}`, scene);
    acrylic.diffuseTexture = getBatTexture(scene);
    acrylic.useAlphaFromDiffuseTexture = true;
    acrylic.diffuseColor = FROST;
    acrylic.specularColor = Color3.Black();
    acrylic.backFaceCulling = false;
    const bat = MeshBuilder.CreatePlane(`batBody-${id}`, { width: BAT_W, height: BAT_W * 224 / 512 }, scene);
    bat.material = acrylic;
    bat.parent = group;
    bat.position.y = PEG_H + (BAT_W * 224 / 512) / 2;

    // peg into the base
    const pegMat = new StandardMaterial(`peg-${id}`, scene);
    pegMat.diffuseColor = FROST; pegMat.alpha = 0.8; pegMat.specularColor = Color3.Black();
    const peg = MeshBuilder.CreateCylinder(`batPeg-${id}`, { height: PEG_H, diameter: 12, tessellation: 16 }, scene);
    peg.material = pegMat;
    peg.parent = group;
    peg.position.y = PEG_H / 2;

    // 5 mm LED: a dome in the cavity under the body
    const ledMat = new StandardMaterial(`led-${id}`, scene);
    ledMat.diffuseColor = LED_OFF;
    ledMat.specularColor = Color3.Black();
    const led = MeshBuilder.CreateSphere(`batLed-${id}`, { diameter: 15, segments: 12 }, scene);
    led.scaling.y = 1.3;
    led.material = ledMat;
    led.parent = group;
    led.position.y = PEG_H + 10;

    // halo: a soft blue glow behind the bat (the group faces the camera, so this does too)
    const haloMat = lightMaterial(scene, `halo-${id}`);
    const halo = MeshBuilder.CreatePlane(`batHalo-${id}`, { size: BAT_W * 1.9 }, scene);
    halo.material = haloMat;
    halo.parent = group;
    halo.position.set(0, PEG_H + 14, -2);
    halo.isPickable = false;
    halo.glowLevel = 0;

    // light pool: the LED lighting up the ground around the marker
    const poolMat = lightMaterial(scene, `pool-${id}`);
    const pool = MeshBuilder.CreateGround(`batPool-${id}`, { width: BAT_W * 2.2, height: BAT_W * 2.2 }, scene);
    pool.material = poolMat;
    pool.parent = parent;                       // stays flat on the ground, does not turn
    pool.position.y = 1.5;
    pool.isPickable = false;
    pool.glowLevel = 0;

    const meshes = [bat, peg, led];
    return {
        group,
        meshes,
        led,
        top: bat.position.y + (BAT_W * 224 / 512) / 2,      // height of the wing tips
        /** LED brightness 0..1 (0 = off) */
        setLevel(level) {
            // what the glow layer may use: only the LED light, never the white acrylic
            bat.glowLevel = level * 0.5;
            led.glowLevel = level * 0.8;
            haloMat.alpha = 0.5 * level;
            poolMat.alpha = 0.35 * level;
            halo.setEnabled(level > 0.01);
            pool.setEnabled(level > 0.01);
            ledMat.emissiveColor = LED_BLUE.scale(level);
            ledMat.diffuseColor = level > 0 ? LED_BLUE.scale(0.4 + 0.6 * level) : LED_OFF;
            // the acrylic glows faintly blue when its LED is on, white-grey when off
            // lit: the whole frosted bat shines blue-white; off: a dim grey shape
            acrylic.emissiveColor = level > 0.01
                ? Color3.Lerp(LED_BLUE.scale(0.55), Color3.Lerp(LED_BLUE, FROST, 0.35).scale(0.85), level)
                : FROST.scale(0.12);
            acrylic.diffuseColor = level > 0.01 ? FROST : FROST.scale(0.45);
            led.scaling.x = led.scaling.z = 1 + level * 0.4;
            led.scaling.y = 1.3 + level * 0.4;
        },
    };
}
