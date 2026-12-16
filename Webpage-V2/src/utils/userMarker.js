// OUR EXTENSION: shows the phone's GPS position on the 3D model
// (workshop 08 shows the position as text; here it is also drawn in the scene):
// a pulsing blue dot plus a see-through disc as big as the GPS accuracy.
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { latLonToModel, insideModel } from "./geoUtils.js";

const BLUE = Color3.FromHexString("#38bdf8");

export function createUserMarker(scene, content) {
    // under the glTF root = in model metres, like the sensor pins
    const node = new TransformNode("user", scene);
    node.parent = content.gltfRoot;

    const dotMat = new StandardMaterial("userDot", scene);
    dotMat.diffuseColor = BLUE;
    dotMat.emissiveColor = BLUE.scale(0.9);
    const dot = MeshBuilder.CreateSphere("userDot", { diameter: 36 }, scene);   // 36 m: visible on a 1.5 km map
    dot.material = dotMat;
    dot.position.y = 20;
    dot.parent = node;
    dot.isPickable = false;

    // accuracy disc: radius = GPS accuracy in metres
    const accMat = new StandardMaterial("userAcc", scene);
    accMat.diffuseColor = BLUE;
    accMat.emissiveColor = BLUE.scale(0.5);
    accMat.alpha = 0.25;
    accMat.backFaceCulling = false;
    accMat.zOffset = -4;                      // drawn on top of the ground, no flicker
    const acc = MeshBuilder.CreateDisc("userAcc", { radius: 1, tessellation: 64 }, scene);
    acc.rotation.x = Math.PI / 2;
    acc.position.y = 1;
    acc.material = accMat;
    acc.parent = node;
    acc.isPickable = false;

    node.setEnabled(false);

    let t = 0;
    scene.onBeforeRenderObservable.add(() => {
        t += scene.getEngine().getDeltaTime() / 1000;
        dot.scaling.setAll(1 + 0.15 * Math.sin(t * 4));
    });

    return {
        /** move the marker; it hides when you are outside the model */
        update(latitude, longitude, accuracy) {
            const { x, z } = latLonToModel(latitude, longitude);
            const inside = insideModel(x, z);
            node.setEnabled(inside);
            if (!inside) return false;
            node.position.set(x, content.extras.groundY ?? 0, z);
            acc.scaling.setAll(Math.max(accuracy, 3));
            return true;
        },
        hide() { node.setEnabled(false); },
    };
}
