// BASED ON CASA0019 Workshop 03: createScene.js gives 8th Wall the BABYLON
// global it expects, makes the Engine, Scene and FreeCamera, and attaches
// XR8.Babylonjs.xrCameraBehavior (which starts the camera and tracking).
// OUR EXTENSION: createMapScene() for the home page, with an ArcRotateCamera,
// the orbit camera that turns around a point when you drag.
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3, Quaternion, Matrix } from "@babylonjs/core/Maths/math.vector";
import { Observable } from "@babylonjs/core/Misc/observable";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import "@babylonjs/core/Culling/ray";   // needed for scene.pick() (tapping on pins, step 5)

/** Home page: the park on a table, an orbit camera you can turn and zoom. */
export function createMapScene(canvas) {
    const engine = new Engine(canvas, true, { stencil: true });   // true = antialias
    const scene = new Scene(engine);
        scene.clearColor = Color4.FromHexString("#110d2bff");

    // ArcRotateCamera(name, alpha, beta, radius, target):
    //  alpha = angle around (-90° = looking north), beta = 0.9 rad from straight down,
    //  radius = 2.2 card heights away, looking at the centre of the card
    const camera = new ArcRotateCamera("map", -Math.PI / 2, 0.9, 2.2, Vector3.Zero(), scene);
    camera.attachControl(canvas, true);        // drag = turn, pinch / wheel = zoom
    camera.minZ = 0.01;                        // the scene is small (about 1 unit)
    camera.lowerRadiusLimit = 0.4;             // how close you can zoom
    camera.upperRadiusLimit = 6;               // how far
    camera.wheelDeltaPercentage = 0.02;
    camera.pinchDeltaPercentage = 0.004;
    camera.panningSensibility = 900;           // two fingers / right mouse = move
    camera.upperBetaLimit = Math.PI / 2.05;    // stay above the ground

    engine.runRenderLoop(() => scene.render());
    window.addEventListener("resize", () => engine.resize());
    return { engine, scene, camera };
}

/** AR (workshop 03): camera image + image tracking from 8th Wall. */
export function createARScene(canvas) {
    // 8th Wall's Babylon behaviour uses these classes from a global BABYLON
    window.BABYLON = { ...(window.BABYLON || {}), Matrix, Observable, Quaternion, Vector3, VertexData };

    const engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: true });
    engine.enableOfflineSupport = false;
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0, 0, 0, 0);     // see-through: the camera image is behind

    // 8th Wall moves this camera; it starts at 0,0,0
    const camera = new FreeCamera("camera", new Vector3(0, 0, 0), scene);
    camera.minZ = 0.01;
    camera.maxZ = 100;

    // Starts XR8 with this canvas, draws the camera feed and adds
    // scene.onXrImageFound/Updated/LostObservable.
    // allowedDevices ANY: also runs on laptops with a webcam (default is phones only)
    camera.addBehavior(XR8.Babylonjs.xrCameraBehavior({ allowedDevices: XR8.XrConfig.device().ANY }), true);

    engine.runRenderLoop(() => scene.render());
    window.addEventListener("resize", () => engine.resize());
    return { engine, scene, camera };
}