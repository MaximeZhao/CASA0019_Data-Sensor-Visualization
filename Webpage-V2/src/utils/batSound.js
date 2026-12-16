// OUR EXTENSION: bat call sonification with the Web Audio API.
// It sounds like listening with a bat detector in "frequency division" mode:
// every echolocation call keeps its real, very short length and rhythm, and
// its pitch is divided by 10 so people can hear it.
//
// What makes it sound like bats:
//   - each call is a "hockey stick": a fast downward sweep that ends in a short
//     flat tail at the species' peak frequency (pipistrelles), or an almost flat
//     longer call (noctules), or a soft, steep sweep (long-eared bats)
//   - calls come in "passes": a bat flies past the detector, calling ~10 times a
//     second; the sound swells and fades, moves left -> right and drops a little in
//     pitch (Doppler)
//   - sometimes a pass ends with a "feeding buzz": the bat closes in on an insect
//     and the calls speed up to a rapid buzz
// The busier a node is (average detections per hour), the louder and the more
// passes you hear. The node's species mix decides which bats fly past.
import { SOUND } from "../config.js";
import { SPECIES } from "./batSummary.js";

const DEFAULT_HZ = 45000;
const DIVISION = 10;            // 45 kHz -> 4.5 kHz

let ctx = null;
let master = null;

/** Must be called from a tap / click (browsers block sound until then). */
function audio() {
    if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        // limiter, so many calls at once never clip
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.ratio.value = 8;
        // a little space: a short echo, like calls bouncing off trees and walls
        const echo = ctx.createDelay(0.5);
        echo.delayTime.value = 0.07;
        const echoGain = ctx.createGain();
        echoGain.gain.value = 0.18;
        master = ctx.createGain();
        master.gain.value = 0.6;
        master.connect(limiter);
        master.connect(echo);
        echo.connect(echoGain).connect(limiter);
        limiter.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
}

// How each kind of bat calls (real values; pitch is divided later)
function callShape(hz) {
    if (hz <= 28000) return { sweep: 1.35, len: 0.016, rate: 5, level: 1.0 };   // noctule / Leisler's: long, almost flat, slow
    if (hz <= 36000) return { sweep: 2.6, len: 0.004, rate: 12, level: 0.45 };  // long-eared: soft, steep, quiet
    return { sweep: 2.0, len: 0.008, rate: 11, level: 0.85 };                    // pipistrelles / Myotis: hockey stick
}

// a tiny burst of noise at the start of a call: the "tick" a detector makes
let noiseBuf = null;
function noise() {
    if (!noiseBuf) {
        noiseBuf = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.004), ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    }
    return noiseBuf;
}

/** one echolocation call: sweep down to `hz` (already divided), then a short flat tail */
function call(hz, shape, when, volume, out) {
    const { sweep, len } = shape;
    const dur = Math.max(len * 1.6, 0.006);          // a little longer than real, so the pitch is heard
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(volume, when + dur * 0.12);
    env.gain.exponentialRampToValueAtTime(volume * 0.6, when + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    env.connect(out);

    // the call and its 2nd harmonic (quieter)
    for (const [mult, amp] of [[1, 1], [2, 0.22]]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        g.gain.value = amp;
        osc.type = "sine";
        osc.frequency.setValueAtTime(hz * sweep * mult, when);
        osc.frequency.exponentialRampToValueAtTime(hz * mult, when + dur * 0.6);   // the sweep
        osc.frequency.setValueAtTime(hz * mult, when + dur);                       // the flat tail
        osc.connect(g).connect(env);
        osc.start(when);
        osc.stop(when + dur + 0.01);
    }
    // the tick
    const src = ctx.createBufferSource();
    src.buffer = noise();
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3000;
    const g = ctx.createGain();
    g.gain.value = volume * 0.25;
    src.connect(hp).connect(g).connect(out);
    src.start(when);
}

/** one bat flying past: a train of calls, louder in the middle, left -> right */
function pass(peakHz, start, length, volume, nCalls) {
    const shape = callShape(peakHz);
    const hz = peakHz / DIVISION;
    const out = ctx.createGain();
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const dir = Math.random() < 0.5 ? -1 : 1;
    if (pan) {
        pan.pan.setValueAtTime(-0.8 * dir, start);
        pan.pan.linearRampToValueAtTime(0.8 * dir, start + length);
        out.connect(pan).connect(master);
    } else out.connect(master);

    const gap = 1 / shape.rate;
    const count = Math.max(2, Math.min(nCalls, Math.floor(length / gap)));
    for (let i = 0; i < count; i++) {
        const x = i / Math.max(count - 1, 1);                     // 0 -> 1 along the pass
        const swell = Math.sin(Math.PI * (0.15 + 0.7 * x));        // quiet -> loud -> quiet
        const doppler = 1.03 - 0.06 * x;                           // a little higher coming, lower going
        const when = start + i * gap * (0.9 + Math.random() * 0.2);
        call(hz * doppler, shape, when, volume * shape.level * swell, out);
    }
    // feeding buzz at the end of some passes (fast bats only)
    if (shape.rate >= 10 && Math.random() < 0.4) {
        let t = start + count * gap;
        for (let i = 0; i < 22; i++) {
            const k = i / 21;
            call(hz * 0.92, { sweep: 1.5, len: 0.003 }, t, volume * shape.level * (0.8 - 0.4 * k), out);
            t += 0.012 - 0.005 * k;                               // speeds up: 80 -> 140 calls a second
        }
    }
}

// Pick a species at random, weighted by its number of detections
function pickSpecies(species) {
    const sum = species.reduce((s, [, c]) => s + c, 0);
    let r = Math.random() * sum;
    for (const [name, c] of species) if ((r -= c) <= 0) return name;
    return species[0]?.[0];
}

/** 0..1: how busy this node is compared with the busiest, on a log scale */
export function activityShare(perHour, maxPerHour) {
    if (!perHour || !maxPerHour) return 0;
    return Math.min(Math.log10(1 + perHour) / Math.log10(1 + maxPerHour), 1);
}

/**
 * Play one node's bats.
 * @param {number} perHour     average detections per recorded hour at this node
 * @param {number} maxPerHour  highest value of all nodes
 * @param {Array}  species     [[latinName, detections], ...] of this node
 * @returns {{volume:number, calls:number}}
 */
export function playBats(perHour, maxPerHour, species = []) {
    audio();
    const share = activityShare(perHour, maxPerHour);
    const volume = share === 0 ? 0 : SOUND.MIN_VOLUME + share * (SOUND.MAX_VOLUME - SOUND.MIN_VOLUME);
    const calls = share === 0 ? 0 : Math.round(SOUND.MIN_CALLS + share * (SOUND.MAX_CALLS - SOUND.MIN_CALLS));
    if (!calls) return { volume, calls };

    // a quiet node: one bat passes; a busy node: up to four, some overlapping
    const passes = Math.max(1, Math.round(calls / 8));
    const t0 = ctx.currentTime + 0.05;
    for (let p = 0; p < passes; p++) {
        const hz = SPECIES[pickSpecies(species)]?.hz || DEFAULT_HZ;
        const length = 0.8 + Math.random() * 0.7;                         // 0.8 - 1.5 s past the detector
        const start = t0 + (p / passes) * Math.max(SOUND.SECONDS - length, 0.5) + Math.random() * 0.2;
        pass(hz, start, length, volume, Math.ceil(calls / passes) + 6);
    }
    return { volume, calls };
}
