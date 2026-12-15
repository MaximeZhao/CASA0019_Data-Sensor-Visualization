// OUR EXTENSION: keep the model on screen after the card has left the camera,
// and turn it the same way as the 3D map on the home page (Babylon's
// ArcRotateCamera): like a model on a turntable.
//
//   one finger drag ............ left / right = turn around, up / down = look
//                                from higher or lower (top view ... side view)
//   two fingers ................ drag = move, pinch = zoom
//   mouse: left drag = turn, right drag or Shift+drag = move, wheel = zoom
//
// How: while held, the "origin" node is parented to the camera, so it stays
// in the same place on screen however the phone moves. "tilt" is the angle
// you look from (like the camera's beta on the home page), "view.rotation.z"
// turns the park around its own up axis (like alpha). A little inertia keeps
// it turning after you let go, like the home page.
import { Vector3, Quaternion, Matrix } from "@babylonjs/core/Maths/math.vector";
import { AR } from "../config.js";

const deg = (d) => (d * Math.PI) / 180;

export function createModelViewer(scene, content, canvas) {
    const { origin, view } = content;
    let held = false;
    let start = null;                   // distance and size when the hold began

    const MIN_TILT = 0, MAX_TILT = deg(88);   // top view ... almost side view (stay above the ground)
    let tilt = deg(AR.HOLD_TILT_DEG);
    let spinSpeed = 0, tiltSpeed = 0;          // inertia after the finger lets go

    function applyTilt() {
        tilt = Math.min(Math.max(tilt, MIN_TILT), MAX_TILT);
        origin.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), -tilt);
    }

    /** turn like the home page: dx turns around the park's up axis, dy changes the view angle */
    function turn(dx, dy) {
        view.rotation.z += dx * 0.008;
        tilt -= dy * 0.006;
        applyTilt();
    }

    function resetView() {
        view.rotation.set(0, 0, 0);
        view.scaling.setAll(1);
        spinSpeed = tiltSpeed = 0;
        if (!held) return;
        tilt = deg(AR.HOLD_TILT_DEG);
        applyTilt();
        origin.position.set(0, 0, start.distance);
        origin.scaling.setAll(start.scale);
    }

    function hold() {
        if (held) return;
        const cam = scene.activeCamera;
        // keep the size it had on the card: same distance, same scale
        const distance = Math.max(Vector3.Distance(cam.globalPosition, origin.getAbsolutePosition()), 0.2);
        start = { distance, scale: origin.scaling.x };
        origin.parent = cam;
        held = true;
        resetView();
    }

    function release() {
        if (!held) { resetView(); return; }
        held = false;
        origin.parent = null;
        resetView();
    }

    // ---------- gestures ----------
    const pointers = new Map();
    let last = null;                    // last centroid / spread / angle (two fingers)
    // How far the model must move (in camera units) for 1 screen pixel, at its
    // current depth: project two points 0.1 apart and measure them on screen.
    function unitsPerPixel() {
        const cam = scene.activeCamera;
        const engine = scene.getEngine();
        const vp = cam.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
        const w = cam.getWorldMatrix();
        const z = origin.position;
        const a = Vector3.Project(Vector3.TransformCoordinates(new Vector3(z.x, z.y, z.z), w), Matrix.Identity(), scene.getTransformMatrix(), vp);
        const b = Vector3.Project(Vector3.TransformCoordinates(new Vector3(z.x + 0.1, z.y, z.z), w), Matrix.Identity(), scene.getTransformMatrix(), vp);
        const px = Math.hypot(b.x - a.x, b.y - a.y) * (canvas.clientWidth / engine.getRenderWidth());
        return px > 0 ? 0.1 / px : (z.z * 1.1) / canvas.clientHeight;
    }

    function pair() {
        const [a, b] = [...pointers.values()];
        return {
            x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
            spread: Math.hypot(b.x - a.x, b.y - a.y),
            angle: Math.atan2(b.y - a.y, b.x - a.x),
        };
    }

    function zoom(factor) {
        const s = Math.min(Math.max(view.scaling.x * factor, 0.3), 6);
        view.scaling.setAll(s);
    }

    function move(dx, dy) {
        const k = unitsPerPixel();
        origin.position.x += dx * k;
        origin.position.y -= dy * k;
    }

    // inertia: keep turning a little after the finger lets go, slowing down
    scene.onBeforeRenderObservable.add(() => {
        if (!held || pointers.size > 0) return;
        if (Math.abs(spinSpeed) < 0.05 && Math.abs(tiltSpeed) < 0.05) return;
        turn(spinSpeed, tiltSpeed);
        spinSpeed *= 0.9;
        tiltSpeed *= 0.9;
    });

    canvas.addEventListener("pointerdown", (e) => {
        spinSpeed = tiltSpeed = 0;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, shift: e.shiftKey });
        if (pointers.size === 2) last = pair();
    });
    canvas.addEventListener("pointermove", (e) => {
        const p = pointers.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        p.x = e.clientX; p.y = e.clientY;
        if (!held) return;
        if (pointers.size === 1) {
            if (p.button === 2 || p.shift) return move(dx, dy);   // mouse: right button / Shift
            turn(dx, dy);
            spinSpeed = dx; tiltSpeed = dy;                         // remember for the inertia
            lastMove = e.timeStamp;
        } else if (pointers.size === 2) {
            const now = pair();
            move(now.x - last.x, now.y - last.y);                   // drag together = move
            if (last.spread > 0) zoom(now.spread / last.spread);    // pinch = zoom
            last = now;
        }
    });
    let lastMove = 0;
    const up = (e) => {
        if (e.timeStamp - lastMove > 80) spinSpeed = tiltSpeed = 0;   // finger had stopped: no fling
        pointers.delete(e.pointerId);
        if (pointers.size === 2) last = pair();
    };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", up);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("wheel", (e) => {
        if (!held) return;
        e.preventDefault();
        zoom(Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });

    return {
        hold,
        release,
        reset: resetView,
        get held() { return held; },
    };
}