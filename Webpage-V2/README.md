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

1. Create a new GitHub repository and upload everything in this folder
   (GitHub Desktop: *Add existing repository* → *Publish*). `node_modules` and `dist` are not uploaded.
2. Repository → **Settings → Pages → Source: GitHub Actions**.
3. Every push to `main` builds and publishes the site
   (`.github/workflows/deploy.yml`). The address is shown under Settings → Pages,
   e.g. `https://<user>.github.io/<repo>/`.

## Project structure

```
index.html              page layout
src/main.js             map mode and AR mode
src/config.js           settings (model, colours, GPS radius, MQTT topic, playback speed)
src/style.css           styles
src/utils/              modules (bat markers, playback, MQTT data + device sync, GPS, AR, sound, panels)
public/models/          park_stl.glb – the 3D-printed park model
public/targets/         AR image targets of the ten cards
public/cards/           the ten printable sensor cards + cards.pdf
public/img/             logo, app icons, night-sky background
```

## Data (from MQTT)

The website has no local data files. When it opens it subscribes (read only,
no login, wss port 8081) to retained messages on `mqtt.cetools.org`:

| Topic | Content |
|---|---|
| `student/CASA0019/afterdark/yifei/web/v1/sensors` | the 10 sensors (GeoJSON) |
| `student/CASA0019/afterdark/yifei/web/v1/summary` | per-node totals, charts, species |
| `student/CASA0019/afterdark/yifei/web/v1/playback/frames` | the 60 historical hourly frames |
| `student/CASA0019/afterdark/yifei/web/v1/playback/months` | monthly counts for the Year / Month query |

The live device state is read from `student/CASA0019/afterdark/jiahan/monthly/v1/state`.
The group's verified hourly archive (`.../jiahan/archive/v1`) is not changed.

## Notes

- Counts are acoustic detection records, not individual bats.
- No MQTT password is stored in this front-end; the page only subscribes.
- Map base: the group's own 3D-printed model. Bat data: QEOP Echo Box bat data.
