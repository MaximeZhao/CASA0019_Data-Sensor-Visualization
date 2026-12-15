// OUR EXTENSION: everything about the bats that the website needs.
// tools/summarise_bats.py turns the 32,807-row bat_hourly.csv into one small
// file, public/data/bat_summary.json, with the typical pattern of each node.
// This file loads it and adds what the panel and the sound need.

// Colour of each node: pin, beam, panel accent and printed card.
export const COLOURS = {
    node1: "#8b5cf6", node2: "#14b8a6", node3: "#f97316", node4: "#ec4899", node5: "#22c55e",
    node6: "#eab308", node7: "#3b82f6", node8: "#ef4444", node9: "#06b6d4", node10: "#a3e635",
};

// Latin name in the data -> English name and approximate peak call frequency (Hz).
// The frequency is used for the bat sound in step 7.
// Frequencies: Bat Conservation Trust species guides (approximate).
export const SPECIES = {
    "Pipistrellus pipistrellus": { name: "Common pipistrelle", hz: 45000 },
    "Pipistrellus pygmaeus": { name: "Soprano pipistrelle", hz: 55000 },
    "Pipistrellus nathusii": { name: "Nathusius' pipistrelle", hz: 39000 },
    "Nyctalus noctula": { name: "Noctule", hz: 20000 },
    "Nyctalus leisleri": { name: "Leisler's bat", hz: 25000 },
    "Myotis daubentonii": { name: "Daubenton's bat", hz: 45000 },
    "Myotis brandtii": { name: "Brandt's bat", hz: 45000 },
    "Myotis nattereri": { name: "Natterer's bat", hz: 45000 },
    "Plecotus auritus": { name: "Brown long-eared bat", hz: 35000 },
    "Plecotus austriacus": { name: "Grey long-eared bat", hz: 30000 },
};

/** Load bat_summary.json; get(id) returns one node's summary */
export async function loadBatSummary(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
    const data = await res.json();
    return {
        source: data.source,
        maxPerHour: data.max_per_hour,
        total: Object.values(data.nodes).reduce((s, n) => s + n.total, 0),
        get: (id) => data.nodes[id] ?? null,
    };
}