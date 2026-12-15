// =====================================================================
//  Project settings – edit these.
// =====================================================================

// Park model (OSM, 1 unit = 1 m, cropped to 1500 x 2000 m by tools/crop_glb.py)
export const MODEL_URL = "./models/park_ar.glb";

// Sensor positions and info (made by tools/coords_to_geojson.py)
export const SENSORS_URL = "./data/sensors.geojson";

// Bat data per node (made by tools/summarise_bats.py)
export const SUMMARY_URL = "./data/bat_summary.json";

// Image targets made with the 8th Wall image-target CLI (workshop 03, step 8).
// Each target's "name" (node1 ... node10) must match a sensor id.
export const TARGETS_URL = "./targets/image-targets.json";

// The park always sits on a "card" 0.75 wide x 1 high (3:4, like the printed
// cards in step 8). On the home page the card lies on a table; in AR it is
// the real card the camera sees.
export const AR = {
    // Width of the park model in card heights (0.75 = exactly the card width)
    MODEL_SIZE: 0.75,
    // Lay the model flat on the card and turn north to the top of the card
    CARD_TILT_DEG: -90,
    CARD_SPIN_DEG: 180,
    // Lift the model a little above the card so it does not flicker
    LIFT: 0.01,
    // White frame drawn where the app thinks the card is (for checking in AR)
    SHOW_CARD_OUTLINE: true,
        // When the card leaves the camera, the model stays on screen ("hold", step 9):
    // it lies back by this angle (0 = upright facing you, 90 = flat)
    HOLD_TILT_DEG: 55,
};


// Bat sound (step 7): volume follows the average detections per hour of the node.
// Log scale, because nodes differ 75x (node 4: 10/h, node 6: 765/h).
export const SOUND = {
    SECONDS: 3,        // length of one playback
    MIN_VOLUME: 0.08,  // quietest sensor (0..1)
    MAX_VOLUME: 0.9,   // busiest sensor (0..1)
    MIN_CALLS: 3,      // chirps in the playback for the quietest sensor
    MAX_CALLS: 30,     // chirps for the busiest sensor
};