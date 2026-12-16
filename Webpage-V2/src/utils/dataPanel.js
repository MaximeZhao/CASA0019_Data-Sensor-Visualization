// BASED ON CASA0019 Workshop 02: the drawer with a header and a data card,
// ECharts for the chart and a status dot that flashes on new data.
// OUR EXTENSION: shows the bat summary of the chosen node:
// average per hour, total, best night, when in the night / year bats are
// active, and the main species. The drawer can be swiped down and up.
import * as echarts from "echarts/core";
import { BarChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { SPECIES } from "./batSummary.js";

// load only the parts of ECharts we use (smaller website)
echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const $ = (id) => document.getElementById(id);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// A bat night runs from evening to morning, so the chart starts at 17:00
const NIGHT_HOURS = [17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7];

let chart;
let current = null;      // { data, colour }
let view = "night";      // "night" or "year"

const fmt = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n.toLocaleString("en-GB");
const monthYear = (iso) => new Date(iso).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
const dayMonthYear = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function drawChart() {
    if (!current) return;
    const { data, colour } = current;
    const night = view === "night";
    const labels = night ? NIGHT_HOURS.map((h) => `${String(h).padStart(2, "0")}`) : MONTHS;
    // numbers of detections (not shares): all nights / all years added up
    const values = night ? NIGHT_HOURS.map((h) => data.hour_counts[h]) : data.month_counts;
    $("chart-label").textContent = night
        ? "Bat detections by hour of the night · UK time"
        : "Bat detections by month";
    for (const b of document.querySelectorAll("[data-view]")) b.classList.toggle("on", b.dataset.view === view);

    if (!chart) chart = echarts.init($("hourly-chart"));
    chart.setOption({
        grid: { left: 34, right: 6, top: 8, bottom: 20 },
        tooltip: { trigger: "axis", valueFormatter: (v) => `${v.toLocaleString("en-GB")} detections` },
        xAxis: { type: "category", data: labels,
                 axisLabel: { color: "rgba(255,255,255,.55)", fontSize: 9, interval: night ? 1 : 0 },
                 axisLine: { lineStyle: { color: "rgba(255,255,255,.25)" } }, axisTick: { show: false } },
        yAxis: { type: "value", splitLine: { lineStyle: { color: "rgba(255,255,255,.08)" } },
                 axisLabel: { color: "rgba(255,255,255,.55)", fontSize: 9, formatter: (v) => (v >= 1000 ? `${v / 1000}k` : v) } },
        series: [{ type: "bar", data: values, barMaxWidth: 12,
                   itemStyle: { color: colour, borderRadius: [3, 3, 0, 0] } }],
    }, true);
    chart.resize();
}

// ---- OUR EXTENSION: bottom sheet you can swipe ----
// Swipe down on the handle / header: the panel shrinks to just the sensor name,
// so the model is not covered. Swipe up or tap: it opens again.
function initSwipe() {
    const panel = $("info-panel");
    const zones = [$("panel-handle"), panel.querySelector(".panel-head")];
    const setPeek = () => {
        const head = panel.querySelector(".panel-head");
        panel.style.setProperty("--peek", `${head.offsetTop + head.offsetHeight + 14}px`);
    };
    let startY = null, startShift = 0, lastY = 0, lastT = 0, speed = 0, moved = false;

    const shiftNow = () => panel.classList.contains("collapsed") ? panel.offsetHeight - parseFloat(getComputedStyle(panel).getPropertyValue("--peek")) : 0;

    function down(e) {
        if (e.target.closest("button")) return;        // the close button still works
        setPeek();
        startY = lastY = e.clientY; lastT = e.timeStamp; speed = 0; moved = false;
        startShift = shiftNow();
        panel.classList.add("dragging");
        e.currentTarget.setPointerCapture(e.pointerId);
    }
    function move(e) {
        if (startY === null) return;
        const dy = e.clientY - startY;
        if (Math.abs(dy) > 6) moved = true;
        speed = (e.clientY - lastY) / Math.max(e.timeStamp - lastT, 1);   // px per ms, + = down
        lastY = e.clientY; lastT = e.timeStamp;
        const max = panel.offsetHeight - parseFloat(getComputedStyle(panel).getPropertyValue("--peek"));
        const shift = Math.min(Math.max(startShift + dy, 0), max);
        panel.style.transform = `translateY(${shift}px)`;
    }
    function up(e) {
        if (startY === null) return;
        const dy = e.clientY - startY;
        startY = null;
        panel.classList.remove("dragging");
        panel.style.transform = "";
        if (!moved) return setCollapsed(!panel.classList.contains("collapsed"));  // a tap toggles
        const max = panel.offsetHeight - parseFloat(getComputedStyle(panel).getPropertyValue("--peek"));
        const end = startShift + dy;
        // a quick flick decides, otherwise whichever side is nearer
        setCollapsed(Math.abs(speed) > 0.4 ? speed > 0 : end > max / 2);
    }
    for (const z of zones) {
        z.addEventListener("pointerdown", down);
        z.addEventListener("pointermove", move);
        z.addEventListener("pointerup", up);
        z.addEventListener("pointercancel", up);
    }
    window.addEventListener("resize", setPeek);
}

export function setCollapsed(on) {
    $("info-panel").classList.toggle("collapsed", on);
    if (!on) requestAnimationFrame(() => chart?.resize());
}

export function initPanel() {
    initSwipe();
    for (const b of document.querySelectorAll("[data-view]")) {
        b.onclick = () => { view = b.dataset.view; drawChart(); };
    }
}

/**
 * @param {Object} feature  GeoJSON feature of the sensor
 * @param {Object} data     this node's entry in bat_summary.json
 * @param {string} colour
 */
export function showPanel(feature, data, colour) {
    const p = feature.properties;
    const panel = $("info-panel");
    panel.style.setProperty("--accent", colour);
    $("sensor-name").textContent = `Node ${p.node_id ?? p.id.replace("node", "")}`;
    $("sensor-meta").textContent = data ? `${monthYear(data.first)} – ${monthYear(data.last)}` : "";

    $("v-pernight").textContent = data ? fmt(data.per_night) : "--";
    $("v-total").textContent = data ? fmt(data.total) : "--";
    $("v-nights").textContent = data ? `on ${data.nights.toLocaleString("en-GB")} nights` : "";
    $("v-best").textContent = data ? fmt(data.best_night.detections) : "--";
    $("v-best-date").textContent = data ? dayMonthYear(data.best_night.date) : "";

    if (data?.species.length) {
        const [latin, count] = data.species[0];
        const pct = Math.round((100 * count) / data.total);
        $("v-species").textContent = `${SPECIES[latin]?.name ?? latin} ${pct}%`;
        $("v-species-count").textContent = `${data.species.length} species recorded`;
    } else {
        $("v-species").textContent = "--";
        $("v-species-count").textContent = "";
    }

    panel.classList.add("open");
    const head = panel.querySelector(".panel-head");
    panel.style.setProperty("--peek", `${head.offsetTop + head.offsetHeight + 14}px`);
    // if the user shrank the panel, it stays small for the next sensor too
    current = data ? { data, colour } : null;
    drawChart();

    // workshop 02: flash the status dot when new data arrives
    const dot = $("status-dot");
    dot.classList.remove("flash");
    requestAnimationFrame(() => dot.classList.add("flash"));
}

export function hidePanel() {
    $("info-panel").classList.remove("open");
}