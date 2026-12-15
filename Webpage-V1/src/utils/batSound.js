// OUR EXTENSION: bat call sonification with the Web Audio API.
// Each call becomes a short downward "chirp", like the frequency-modulated
// echolocation calls of bats, with the real call frequency divided by 10 so
// people can hear it (the same idea as a bat detector's time-expansion mode).
// The busier a node is (average detections per hour), the louder and denser
// the chirps. The species mix of the node sets how often each pitch is heard.
import { SOUND } from "../config.js";
import { SPECIES } from "./batSummary.js";

const DEFAULT_HZ = 45000;
const EXPANSION = 10;

let ctx = null;
let master = null;

/** Must be called from a tap / click (browsers block sound until then). */
function audio() {
    if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
}

function chirp(peakHz, when, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = (peakHz * 1.6) / EXPANSION;
    const end = (peakHz * 0.9) / EXPANSION;
    osc.type = "sine";
    osc.frequency.setValueAtTime(start, when);
    osc.frequency.exponentialRampToValueAtTime(end, when + 0.05);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
    osc.connect(gain).connect(master);
    osc.start(when);
    osc.stop(when + 0.08);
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
    const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < calls; i++) {
        // calls come in little bursts, like a bat passing the detector
        const when = t0 + (i / Math.max(calls, 1)) * SOUND.SECONDS + Math.random() * 0.08;
        const hz = SPECIES[pickSpecies(species)]?.hz || DEFAULT_HZ;
        chirp(hz, when, volume * (0.7 + Math.random() * 0.3));
    }
    return { volume, calls };
}