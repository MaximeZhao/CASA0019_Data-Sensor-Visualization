// BASED ON CASA0019 Workshop 03: imageTargetPipeline.js uses
// onXrImageFoundObservable / onXrImageUpdatedObservable / onXrImageLostObservable
// to show, move, scale and hide the content for each target name.
// OUR EXTENSION:
//  - every card shows the same park; the card's name says which sensor lights up
//  - three modes:  "scan"  nothing found yet
//                  "track" the model sits on the card and follows it
//                  "hold"  the card has left the camera, the model stays on
//                          screen (modelViewer.js) until "Scan next" is pressed
import { Quaternion } from "@babylonjs/core/Maths/math.vector";

/**
 * @param {Scene} scene
 * @param {Object} content   from createContent()
 * @param {Object} viewer    from createModelViewer()
 * @param {Object} handlers  { onFound(id), onHold(id), onScan() }
 */
export function setupImageTargets(scene, content, viewer, { onFound, onHold, onScan } = {}) {
    const { origin } = content;
    origin.rotationQuaternion = new Quaternion();
    let mode = "scan";
    let current = null;
    const visible = new Map();      // cards the camera sees right now -> last pose

    function place(detail) {
        origin.position.set(detail.position.x, detail.position.y, detail.position.z);
        origin.rotationQuaternion.set(detail.rotation.x, detail.rotation.y, detail.rotation.z, detail.rotation.w);
        origin.scaling.setAll(detail.scale || 1);
    }

    function track(detail) {
        mode = "track";
        current = detail.name;
        viewer.release();
        place(detail);
        origin.setEnabled(true);
        content.showSensor(detail.name);
        onFound?.(detail.name);
    }

    scene.onXrImageFoundObservable.add((detail) => {
        console.log(`[AR] found ${detail.name}`);
        visible.set(detail.name, detail);
        if (mode === "scan") track(detail);        // while holding, new cards wait for "Scan next"
    });

    scene.onXrImageUpdatedObservable.add((detail) => {
        visible.set(detail.name, detail);
        if (mode === "track" && detail.name === current) place(detail);
    });

    scene.onXrImageLostObservable.add((detail) => {
        console.log(`[AR] lost ${detail.name}`);
        visible.delete(detail.name);
        if (mode === "track" && detail.name === current) {
            mode = "hold";
            viewer.hold();                         // keep it in front of the camera
            onHold?.(current);
        }
    });

    return {
        get mode() { return mode; },
        /** Hold the model now, even though the card is still in view */
        hold() {
            if (mode !== "track") return;
            mode = "hold";
            viewer.hold();
            onHold?.(current);
        },
        /** Back to the camera to find the next card */
        scanNext() {
            viewer.release();
            origin.setEnabled(false);
            mode = "scan";
            current = null;
            const next = [...visible.values()][0];   // a card already in view?
            if (next) track(next); else onScan?.();
        },
    };
}