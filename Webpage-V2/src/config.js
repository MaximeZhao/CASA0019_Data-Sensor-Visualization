// =====================================================================
//  Project settings – edit these.
// =====================================================================

// Park model: the group's 3D-printed AFTER DARK base (1 unit = 1 m)
export const MODEL_URL = "./models/park_stl.glb";
// how bright the model's colours are: 1 = as in the file, smaller = darker (e.g. 0.6)
export const MODEL_BRIGHTNESS = 0.6;

// All data (sensors, bat summary, 60 playback frames, months) is read from MQTT:
// retained messages under BASE on the course broker (read only, no login).
export const DATA = {
    BROKER: "mqtt.cetools.org",
    WSS_PORT: 8081,             // https pages (workshop 02: open WebSocket port)
    WS_PORT: 8080,              // http pages
    BASE: "student/CASA0019/afterdark/yifei/web/v1",
    TIMEOUT_MS: 20000,
};
// mqtt.js, the browser MQTT library of workshop 02
export const MQTT_LIB = "https://cdn.jsdelivr.net/npm/mqtt@5.17.0/dist/mqtt.esm.js";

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
    // camera view only: turn the model half round on the printed card
    // (180 = the other way up; set 0 if the model is upside down on your card)
    AR_SPIN_DEG: 0,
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

// Live GPS on the home page (workshop 08 geofencing):
// a sensor opens when you are within ENTER metres and closes beyond EXIT metres
// (two radii, so GPS jitter at the edge does not make it flicker).
// Readings less accurate than MAX_ACCURACY metres are shown but do not trigger.
export const GPS = { ENTER: 20, EXIT: 25, MAX_ACCURACY: 30 };

// Historical auto playback, the same as the AFTER DARK physical device (V1.1):
// 60 hourly frames (from MQTT, made from the Arduino highlight_playback.h),
// 2.5 s per frame, LEDs fade over 400 ms, endless loop.
export const PLAYBACK = { FRAME_MS: 2500, FADE_MS: 400 };

// Live sync with the physical device (read only). The device publishes its state on
// TOPIC over TCP 1884; the browser reads the same broker over WebSockets (workshop 02).
// If nothing arrives, the page keeps playing the same 60 frames by itself.
export const DEVICE = {
    ENABLED: true,
    BROKER: "mqtt.cetools.org",
    TOPIC: "student/CASA0019/afterdark/jiahan/monthly/v1/state",
    AUTO_SILENCE_MS: 8000,      // no auto frame for 8 s (about 3 frames) = device gone
    MENU_SILENCE_MS: 600000,    // the device's menu / monthly view publishes only on a change
};
