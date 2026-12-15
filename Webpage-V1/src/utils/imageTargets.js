// FROM CASA0019 Workshop 03: load the image targets made with the 8th Wall
// image-target CLI and hand them to the engine in its format.
export async function loadImageTargets(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Image targets not found: ${url}`);
    const list = await res.json();
    // Paths are relative to the page, so they also work on GitHub Pages
    return list.map((t) => ({
        imagePath: new URL(t.imagePath, document.baseURI).href,
        metadata: t.metadata,
        name: t.name,
        type: t.type,
        properties: t.properties,
    }));
}