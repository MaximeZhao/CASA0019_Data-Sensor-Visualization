// OUR EXTENSION: the playback card next to the 3D park. It shows what the lights
// show: the historical hour, the frame (04 / 60), the Recorded Acoustic Detections
// of that hour, every node's count, a gauge with the physical device's
// non-linear scale, and who is driving the lights (this page or the device).
const $ = (id) => document.getElementById(id);
const TICK_LABELS = ["0", "50", "100", "250", "500", "1k", "2k", "5k", "10k", "20k", "50k+"];
const SWEEP = 240;                       // degrees of the dial

const MODE_TEXT = {
    independent: ["Historical playback", "Independent Historical Playback"],
    synced: ["Historical playback", "Synchronised with Physical Device"],
    paused: ["Paused", "Exploring a sensor"],
    month: ["Monthly query", "Exploring a sensor"],
    selecting: ["Device menu", "Physical device: selecting data"],
    deviceMonth: ["Monthly view", "Synchronised with Physical Device"],
};

function buildGauge() {
    const r = 46, cx = 60, cy = 58;
    const pt = (deg, rr) => {
        const a = ((deg - 90) * Math.PI) / 180;
        return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
    };
    const start = -SWEEP / 2, end = SWEEP / 2;
    const [x1, y1] = pt(start, r), [x2, y2] = pt(end, r);
    let ticks = "";
    TICK_LABELS.forEach((t, i) => {
        const d = start + (SWEEP * i) / 10;
        const [a, b] = pt(d, r - 2), [c, e] = pt(d, r + 3), [lx, ly] = pt(d, r + 11);
        ticks += `<line x1="${a}" y1="${b}" x2="${c}" y2="${e}"/>` +
            `<text x="${lx}" y="${ly + 2}">${t}</text>`;
    });
    $("pb-gauge").innerHTML = `
        <svg viewBox="-8 0 136 104" aria-hidden="true">
            <path class="g-arc" d="M${x1},${y1} A${r},${r} 0 1 1 ${x2},${y2}"/>
            <g class="g-ticks">${ticks}</g>
            <g id="pb-needle" style="transform-origin:${cx}px ${cy}px"><line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - r + 8}"/></g>
            <circle cx="${cx}" cy="${cy}" r="3.5" class="g-hub"/>
        </svg>`;
}

export function initPlaybackPanel(sensors, { onReturn }) {
    buildGauge();
    $("pb-nodes").innerHTML = sensors.features.map((f, i) =>
        `<div class="pb-node"><span>${f.properties.node_id ?? i + 1}</span><i><b id="pb-bar-${i}"></b></i><em id="pb-n-${i}">–</em></div>`).join("");
    $("pb-toggle").onclick = () => $("pb-card").classList.toggle("open");
    $("btn-auto").onclick = onReturn;
    if (window.matchMedia("(min-width: 760px)").matches) $("pb-card").classList.add("open");
}

const fmt = (n) => (n == null ? "–" : n.toLocaleString("en-GB"));

/** show one hour frame (or a month) */
export function showFrame(f, total, { label, sub } = {}) {
    $("pb-date").textContent = label ?? (f.utc ? `${f.utc.slice(0, 10)} ${f.utc.slice(11, 16)} UTC` : "–");
    $("pb-sub").textContent = sub ?? (f.frame ? `${f.utc.slice(0, 4)} · Frame ${String(f.frame).padStart(2, "0")} / ${total}` : "");
    $("pb-total").textContent = fmt(f.total);
    $("pb-progress").style.width = f.frame ? `${(100 * f.frame) / total}%` : "0%";
    f.counts.forEach((n, i) => {
        $(`pb-n-${i}`).textContent = fmt(n);
        $(`pb-bar-${i}`).style.width = `${f.levels[i] ?? 0}%`;
    });
    $("pb-needle").style.transform = `rotate(${-SWEEP / 2 + (SWEEP * (f.gauge_position ?? 0)) / 1000}deg)`;
}

export function showMode(mode) {
    const [title, status] = MODE_TEXT[mode] ?? MODE_TEXT.independent;
    $("pb-title").textContent = title;
    $("pb-status").textContent = status;
    $("pb-card").dataset.mode = mode;
    $("btn-auto").classList.toggle("hidden", !(mode === "paused" || mode === "month"));
}

export function showLink(text, online) {
    $("pb-mqtt").textContent = text;
    $("pb-mqtt").classList.toggle("online", online);
}
