// BASED ON CASA0019 Workshop 01 (PWA): a service worker makes the site
// installable (the install icon in the address bar / "Add to home screen")
// and keeps a copy of the files so the app opens fast and works offline.
// Network first: you always get the newest version when online; the saved
// copy is only used when there is no connection.
const CACHE = "after-dark-v4";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
    const req = e.request;
    // only this site's own files (not MQTT, CDNs or camera streams)
    if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
    e.respondWith(
        fetch(req)
            .then((res) => {
                if (res.ok && res.type === "basic") {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put(req, copy));
                }
                return res;
            })
            .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match("./")))
    );
});
