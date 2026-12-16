// OUR EXTENSION: the historical auto playback of the AFTER DARK physical device,
// in the browser. Same 60 hourly frames (public/data/playback.json, built from
// the Arduino's highlight_playback.h), same order, 2.5 s per frame, endless loop.
//
// Two sources can drive the lights, never both at once:
//   "independent"  the browser's own timer plays the local frames (state B)
//   "synced"       the physical device's MQTT state drives them (state A, later:
//                  call applyDeviceState() from the MQTT client; the timer stops)
// "paused" = the user is exploring one sensor; "Return to Auto Playback" resumes.
import { PLAYBACK } from "../config.js";

export async function loadPlayback(url = PLAYBACK.URL) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Playback data not found: ${url}`);
    return res.json();
}

/**
 * @param {Object} data       playback.json
 * @param {Function} onFrame  ({ frame, utc, counts, levels, total, gauge_position }, source) => void
 * @param {Function} onMode   (mode) => void   "independent" | "synced" | "paused" | "selecting"
 */
export function createPlayer(data, { onFrame, onMode }) {
    const frames = data.frames;
    let index = -1;
    let timer = null;
    let mode = "independent";

    function setMode(m) { mode = m; onMode?.(m); }
    function show(i) {
        index = (i + frames.length) % frames.length;
        onFrame(frames[index], "local");
    }
    function startTimer() {
        clearInterval(timer);
        timer = setInterval(() => show(index + 1), PLAYBACK.FRAME_MS);   // 60 -> 01: endless loop
    }

    return {
        get mode() { return mode; },
        get frameCount() { return frames.length; },
        /** start (or restart) independent playback from the current frame */
        start() {
            setMode("independent");
            show(index < 0 ? 0 : index);
            startTimer();
        },
        /** stop the lights for exploring one sensor */
        pause() {
            clearInterval(timer);
            timer = null;
            setMode("paused");
        },
        /** "Return to Auto Playback": go on from where it stopped */
        resume() {
            if (mode === "synced") return;
            setMode("independent");
            show(index < 0 ? 0 : index + 1);
            startTimer();
        },
        /**
         * State A (for the MQTT step): the device's published state drives the lights.
         * `state` is the device's JSON: { mode, frame, hour_utc, counts, levels, ... }.
         * Call deviceLost() when MQTT drops so the local timer takes over again.
         */
        applyDeviceState(state) {
            clearInterval(timer);
            timer = null;
            if (state.mode === "menu" || state.status === "selecting") {
                setMode("selecting");
                onFrame({ frame: null, utc: null, counts: Array(10).fill(null), levels: Array(10).fill(0), total: null, gauge_position: 0 }, "device");
                return;
            }
            setMode("synced");
            if (state.frame) index = state.frame - 1;       // so local playback can continue from here
            onFrame({
                frame: state.frame ?? null,
                utc: state.hour_utc ?? state.month_utc ?? null,
                counts: state.counts, levels: state.levels,
                total: state.available_node_total ?? null,
                gauge_position: state.gauge_position ?? 0,
            }, "device");
        },
        /** play the 60 frames again from frame 01 */
        replay() {
            index = -1;
            this.start();
        },
        deviceLost() {
            if (mode === "synced" || mode === "selecting") this.start();
        },
    };
}

// ---- the device's mappings (AfterDark_V1/model.h), for views made in the browser ----
const TICKS = [0, 50, 100, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000];
/** gauge position 0..1000, piecewise linear between the non-linear ticks */
export function gaugePosition(n) {
    if (n == null || n <= 0) return 0;
    if (n >= 50000) return 1000;
    for (let i = 0; i < 10; i++) {
        if (n < TICKS[i + 1]) {
            const span = TICKS[i + 1] - TICKS[i];
            return 100 * i + Math.floor((100 * (n - TICKS[i]) + Math.floor(span / 2)) / span);
        }
    }
    return 1000;
}
/** LED level 0..100 for an hourly count, as the device publishes it (hourDuty -> levels) */
export function hourLevel(n) {
    if (n == null || n <= 0) return 0;
    const level = n >= 137 ? 100 : Math.floor((100 * Math.log1p(n)) / Math.log1p(137) + 0.5);
    const duty = Math.max(Math.floor((level * 32 + 50) / 100), 1);
    return Math.floor((duty * 100 + 16) / 32);
}
