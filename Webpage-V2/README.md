# After Dark — UCL East Bat Twin

The digital twin of **AFTER DARK**, the 202 Group physical bat-data device for
Queen Elizabeth Olympic Park (CASA0019, UCL CASA).

A 3D copy of our 3D-printed park model with ten frosted-acrylic bat markers whose
blue LEDs replay the same 60 historical hours as the Arduino, a live link to the
device over MQTT, sensor data panels, live GPS and AR on printed sensor cards.

## Features

| Feature | What it does | Workshop |
|---|---|---|
| 3D model | The group's 3D-printed base; each bat stands in its LED hole | W3 Babylon.js |
| Historical playback | The device's 60 hourly frames, 2.5 s per frame, 400 ms fade, endless loop | — |
| Home button | Back to the start: view reset, playback from Frame 01 | — |
| Device sync | Read-only MQTT subscription to the device state (Synchronised / Independent); the page never sends commands | W2 MQTT |
| Sensor panel | Total detections, average per night, best night, by hour / by month charts, monthly query, main species | W2 drawer + ECharts |
| Bat sound | Bat-detector style sound (pitch ÷ 10): FM calls, passes, feeding buzzes; busier nodes are louder | — |
| GPS | Your position on the model; within 20 m of a sensor its data opens | W8 geolocation / geofencing |
| AR | Scan a printed sensor card (8th Wall image targets), hold the model, distance to the sensor | W3 8th Wall |

## Use it

- Home page: `index.html` — 3D model and playback
- Camera / AR: add `?ar` to the address (needs https and camera permission)
- Test GPS on a computer: add `?sim`
- Printable sensor cards: `public/cards/cards.pdf` (print at 100 %, about 10 × 13.5 cm each).
  On the website they are at `cards/cards.pdf`.

## Run locally

```
npm install
npm run dev
```

Open the https address it shows (on a phone: the Network address, same Wi-Fi).

## Publish on GitHub Pages

This folder lives in the group repository. The workflow
`.github/workflows/deploy-webpage-v2.yml` (at the repository root) builds this
folder and publishes it whenever something in `Webpage-V2/` is pushed to `main`.
One-time setting: repository → **Settings → Pages → Source: GitHub Actions**.

## Project structure

```
index.html              page layout
src/main.js             map mode and AR mode
src/config.js           settings (model, colours, GPS radius, MQTT topic, playback speed)
src/style.css           styles
src/utils/              modules (bat markers, playback, MQTT, GPS, AR, sound, panels)
public/models/          park_stl.glb – the 3D-printed park model
public/data/            sensors.geojson, bat_summary.json, playback.json
public/targets/         AR image targets of the ten cards
public/cards/           the ten printable sensor cards + cards.pdf
public/img/             logo, app icons, night-sky background
```

## Notes

- Counts are acoustic detection records, not individual bats.
- No MQTT password is stored in this front-end; the page only subscribes.
- Map base: the group's own 3D-printed model. Bat data: QEOP Echo Box bat data.
