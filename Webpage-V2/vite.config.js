// BASED ON CASA0019 Workshop 03: vite.config.js turns on HTTPS (phones only
// allow the camera on https pages) and copies the 8th Wall engine and XRExtras
// from node_modules into the website.
import { defineConfig } from "vite";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { viteStaticCopy } from "vite-plugin-static-copy";

export default defineConfig({
    // "./" = files are found relative to the page, so the site works in any
    // folder, e.g. https://<user>.github.io/<repo>/ (GitHub Pages)
    base: "./",
    build: { target: "esnext" },
    server: { host: true },    // also open it on your phone (the Network address)
    preview: { host: true },
    devtools: false,           // hide the Vite DevTools bar
    plugins: [
        basicSsl(),            // a self-made HTTPS certificate for testing
        // copy the 8th Wall engine and XRExtras into the site (workshop 03)
        viteStaticCopy({
            targets: [
                { src: "node_modules/@8thwall/engine-binary/dist/**/*", dest: "external/xr", rename: { stripBase: 4 } },
                { src: "node_modules/@8thwall/xrextras/dist/**/*", dest: "external/xrextras", rename: { stripBase: 4 } },
            ],
        }),
    ],
});