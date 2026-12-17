<div align="center">

# AFTER DARK

### Bringing bats back into view.

**CASA0019 Sensor Data Visualisation**  
MSc Connected Environments · Centre for Advanced Spatial Analysis (CASA)  
University College London · 2026–27

**202 Group Found**  
Yifei Gong · Jiahan Xie · Jialing Zhao · Zeyu Cheng

[![Firmware](https://img.shields.io/badge/Firmware-V6.9.3-176b74)](#physical-data-device) [![Platform](https://img.shields.io/badge/Platform-ESP32--S3-17374b)](#hardware-and-fabrication) [![Digital%20twin](https://img.shields.io/badge/Digital%20twin-Babylon.js-176b74)](https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/)

**[Explore the 3D digital twin](https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/) · [Open AR](https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/?ar) · [Repository](https://github.com/MaximeZhao/CASA0019_Data-Sensor-Visualization)**

</div>

<p align="center"><img src="afterdark-assets/after-dark.png" alt="AFTER DARK illuminated physical model of Queen Elizabeth Olympic Park" width="100%"></p>
<p align="center"><em>AFTER DARK — an interactive physical representation of historical bat acoustic detections.</em></p>

## 01 · Project overview

What happens in Queen Elizabeth Olympic Park after dark? Bats are an important but easily overlooked part of urban ecology. AFTER DARK makes their recorded acoustic activity tangible through an illuminated scale model, a servo-driven analogue gauge and an interactive digital twin. Rather than presenting an archive as a static spreadsheet, we translate it into a spatial experience that visitors can explore at their own pace.

The physical device offers an immediate overview of where and when calls were detected. The digital experience extends this with a rotatable 3D park, historical queries, species information, simulated sound and image-tracked augmented reality. Both use the same ten display sites and historical data archive. The project is a retrospective visualisation, not a new live field-monitoring deployment.

<table width="100%">
<tr><th width="50%">Physical data device</th><th width="50%">Digital device</th></tr>
<tr><td><img src="afterdark-assets/enclosure-selected.png" width="100%" alt="Assembled physical prototype"></td><td><img src="afterdark-assets/twinPreview.webp" width="100%" alt="Digital twin interface"></td></tr>
<tr><td>Ten illuminated acrylic bats, a geared gauge, LCD and two physical controls.</td><td>Interactive 3D model, historical exploration, mobile AR and simulated bat calls.</td></tr>
</table>

## 02 · Dataset and processing

The source is the course-supplied archive from the <a href="https://connected-environments.org/projects/shazamforbats/">Shazam for Bats</a> research project. Fifteen Echo Boxes were deployed across the park in 2017 to detect ultrasonic calls and predict species. We selected ten representative source sensors for distinct positions on our physical model; nearby sensors were not combined or duplicated.

<table width="100%">
<tr><th width="33%">Dataset measure</th><th width="25%">Value</th><th width="42%">Interpretation</th></tr>
<tr><td>Observation period</td><td>Feb 2018 – May 2023</td><td>Historical archive; boundary months may be incomplete.</td></tr>
<tr><td>Display sites</td><td>10</td><td>One representative source per site.</td></tr>
<tr><td>Retained detections</td><td>2,078,817</td><td>Acoustic detection events, not individual bats.</td></tr>
<tr><td>Site-hour records</td><td>32,806</td><td>Aggregated records at site and UTC-hour resolution.</td></tr>
<tr><td>Distinct recorded hours</td><td>21,647</td><td>Hours with at least one recorded site.</td></tr>
<tr><td>Predicted species categories</td><td>10</td><td>Highest-scoring prediction; not independently verified species identification.</td></tr>
<tr><td>Monthly coverage</td><td>319 / 640 (49.8%)</td><td>Recorded site-month combinations across 64 months.</td></tr>
<tr><td>Curated playback</td><td>60 hours</td><td>Ten selected historical hours per year, 2018–2023.</td></tr>
</table>

<table width="100%">
<tr><th width="50%">Original acoustic monitoring</th><th width="50%">Ten-site selection</th></tr>
<tr><td><img src="afterdark-assets/echo-box.png" width="100%" alt="Team photograph of an Echo Box in the park"></td><td><img src="afterdark-assets/station-map.webp" width="100%" alt="Source sensors mapped to ten display sites"></td></tr>
<tr><td>Echo Box in Queen Elizabeth Olympic Park (team photograph).</td><td>Representative source locations used for the installation.</td></tr>
</table>

### Processing pipeline

```mermaid
flowchart LR
    A[Course detection records] --> B[Deduplicate per source]
    B --> C[Recover capture timestamps]
    C --> D[Highest-scoring species]
    D --> E[Site-hour aggregation]
    E --> F[Monthly totals]
    E --> G[60 curated hours]
    E --> H[Retained MQTT archive]
    F --> H
```

Object IDs are deduplicated within each source. Internal timestamps recover missing capture times (27,413 recovered in the processing audit). Species labels use the highest-scoring prediction without a minimum confidence threshold. Records are grouped by UTC hour and summed by calendar month; London local time is derived with daylight-saving offsets where displayed.

The processed data retain the distinction between missing observations and zero counts. Missing data cannot establish the absence of bats. Available-site totals must not be interpreted as complete park-wide population estimates.

**Data files:** [Hourly CSV](data/bat_hourly.csv) · [Node mapping](data/node_mapping.csv) · [Processing notes](data/README.txt) · [Data directory](data/)

## 03 · Physical data device

The final firmware, **V6.9.3**, runs on an ESP32-S3-Zero. The printed park sits within a black acrylic enclosure with a wooden top. Ten white laser-cut acrylic bat markers diffuse blue light from individual 5 mm LEDs. A rotary potentiometer and a red momentary push button provide all visitor interaction; the LCD and mechanical dial show numerical and qualitative information together.

### Visitor experience

<table width="100%">
<tr><th width="22%">Interaction</th><th width="39%">Automatic playback</th><th width="39%">Manual exploration</th></tr>
<tr><td>Start</td><td>Rotate the knob by approximately 20° after power is connected; ten LEDs perform a sequential self-test.</td><td>Short-press the button to pause playback and enter the selection menu.</td></tr>
<tr><td>Choose data</td><td>60 recorded UTC hours in chronological order, held for 2.5 seconds each.</td><td>Rotate to select a site (or ALL), year and recorded month; press to confirm each choice.</td></tr>
<tr><td>Read outputs</td><td>LEDs show site-hour activity; gauge and LCD show the sum for available sites.</td><td>LEDs show monthly activity across sites; gauge and LCD show the selected site's count or available-site total.</td></tr>
<tr><td>Continue</td><td>Repeats the historical sequence; cached frames are reused in RAM.</td><td>Hold the button for at least one second to return to playback.</td></tr>
</table>

Automatic playback requires access to the retained MQTT archive on initial loading. The complete monthly cache is built into the firmware, allowing manual monthly exploration without Wi-Fi. No continuously running Python server is required once the archive has been published.

### Visual encoding

<table width="100%">
<tr><th width="25%">Output</th><th width="45%">Encoding</th><th width="30%">Design rationale</th></tr>
<tr><td>10 blue LEDs</td><td>Independent PWM; fixed logarithmic hourly encoding, separate non-linear monthly encoding.</td><td>Keep quieter sites visible without rescaling each frame.</td></tr>
<tr><td>Analogue gauge</td><td>Raw detection count, non-linear nine-point dial, capped at 50,000+.</td><td>Communicate magnitude through a tangible mechanical movement.</td></tr>
<tr><td>LCD1602 RGB</td><td>Exact counts, time, selection and operation prompts.</td><td>Preserve numerical precision beyond the gauge's range.</td></tr>
</table>

The hourly brightness index is `min(100, round(100 × ln(1 + count) / ln(138)))`. It saturates at 137 detections per site-hour and is converted to discrete PWM levels. It is a visual encoding, not an ecological activity threshold. The physical dial uses a different scale, and brightness cannot be compared directly across hourly and monthly modes.

## 04 · Hardware and fabrication

<table width="100%">
<tr><th width="50%">Exploded assembly</th><th width="50%">Inside the installation</th></tr>
<tr><td><a href="blender/physicproject.png"><img src="blender/physicproject.png" width="100%" alt="Blender exploded assembly view"></a></td><td><img src="afterdark-assets/inside-updated.png" width="100%" alt="Internal wiring and geared mechanism"></td></tr>
<tr><td>Blender visualisation of the enclosure, model and mechanism. <a href="blender/Olympic-Park-Viewport-v5.mp4">Watch the assembly animation.</a></td><td>Controller, breadboards and two-gear servo drive.</td></tr>
<tr><th>Laser-cut bat markers</th><th>Physical controls</th></tr>
<tr><td><img src="afterdark-assets/concept-02.png" width="100%" alt="Acrylic bat marker design"></td><td><img src="images/readme/physical-controls.jpg" width="100%" alt="Actual red push button and rotary potentiometer mounted next to the gauge"></td></tr>
<tr><td>White acrylic diffuses the light from each 5 mm LED.</td><td>Prototype detail photograph showing the rotary selector and red button.</td></tr>
</table>

### Electronics

<p align="center"><a href="images/readme/wiring.png"><img src="images/readme/wiring.png" width="100%" alt="Final ESP32-S3-Zero breadboard wiring diagram"></a></p>
<p align="center"><em>Technical wiring illustration based on the V6.9.3 firmware pin assignment; physical breadboard placement may differ.</em></p>

<p align="center"><img src="images/readme/components-illustration.png" width="100%" alt="Illustrated electronic components overview"></p>
<p align="center"><em>Component overview (AI-generated product-style illustration, not a photograph of the assembled hardware). Actual components are documented in the prototype photographs.</em></p>

<table width="100%">
<tr><th width="30%">Component</th><th width="25%">Connection</th><th width="45%">Function</th></tr>
<tr><td>ESP32-S3-Zero</td><td>USB-C power</td><td>Wi-Fi, MQTT, local cache and input/output control.</td></tr>
<tr><td>10 blue LEDs + 10 × 220 Ω resistors</td><td>GPIO 3, 4, 5, 6, 7, 11, 12, 13, 43, 44</td><td>One independent current-limited LED circuit per site, in that order.</td></tr>
<tr><td>LCD1602 RGB (I²C)</td><td>SDA 8, SCL 9, 3.3 V</td><td>Time, counts and menu feedback.</td></tr>
<tr><td>Rotary potentiometer</td><td>GPIO 1 (wiper)</td><td>Analogue selection; outer terminals to 3.3 V and GND.</td></tr>
<tr><td>Red momentary button</td><td>GPIO 2 to GND</td><td>Active-low confirmation with internal pull-up.</td></tr>
<tr><td>SG90 servo and geared dial</td><td>GPIO 10 (signal)</td><td>Calibrated analogue count display; separate regulated 5 V branch.</td></tr>
<tr><td>USB power, breadboard and jumpers</td><td>Common GND</td><td>Separate 3.3 V logic and 5 V servo rails; 470–1000 µF servo supply capacitor recommended.</td></tr>
</table>

### Mechanical gauge

The intended 270° pointer sweep is produced by a servo and two gears. Nine independently calibrated values (0, 100, 250, 500, 1k, 5k, 10k, 20k and 50k+) define piecewise linear interpolation in pulse-width space. The final firmware stores calibration and unfinished drafts in non-volatile memory. It allows explicit resume, revision and confirmation without forcing the device into calibration at startup. PWM is disabled when calibration is invalid or unfinished; the other outputs remain usable.

The software permits 600–2400 µs, but this is **not** a guaranteed safe mechanical range. Calibrate within the measured limits of the actual servo and gearing. The LCD preserves the full count when the dial saturates.

<p align="center"><img src="afterdark-assets/gauge.png" width="55%" alt="Non-linear mechanical detection count dial"></p>

## 05 · Digital twin and AR

The digital device shares the same site IDs and curated playback sequence as the physical installation. Babylon.js renders the same park geometry used for fabrication; visitors can rotate the view, select a bat marker and compare recorded activity. ECharts supports historical data visualisation. The mobile experience uses image tracking (8th Wall), GPS, Web Audio and progressive web app functionality.

<table width="100%">
<tr><th width="28%">Feature</th><th width="72%">Experience</th></tr>
<tr><td>3D historical playback</td><td>Replay the same 60 historical hours and inspect glowing site markers.</td></tr>
<tr><td>Archive exploration</td><td>Inspect site-hour counts, predicted species and historical patterns; missing records are indicated separately.</td></tr>
<tr><td>Audio interaction</td><td>Listen to simulated bat calls; these are not the original field recordings.</td></tr>
<tr><td>Marker-based AR</td><td>Use printed photo cards to bring site-linked content into a mobile camera view.</td></tr>
<tr><td>GPS and PWA</td><td>Find nearby sites in the park (field validation remains future work) and access the installable web experience.</td></tr>
<tr><td>MQTT integration</td><td>Shared archive and device-state interface support mirroring of historical playback, not live measurements from field sensors.</td></tr>
</table>

<p align="center"><a href="https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/"><img src="afterdark-assets/twinPreview.webp" width="100%" alt="AFTER DARK 3D twin showing the illuminated sites"></a></p>
<p align="center"><a href="https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/">Launch the digital twin</a> · <a href="https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/?ar">Open mobile AR</a> · <a href="https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/cards/cards.pdf">Printable AR cards</a> · <a href="Webpage-V2/">Web application source</a></p>

## 06 · Connected system architecture

```mermaid
flowchart TD
    A[Historical detection records] --> B[Python processing]
    B --> C[Hourly and monthly archives]
    C --> D[Retained MQTT broker]
    C --> E[Embedded monthly cache]
    D --> F[ESP32-S3-Zero]
    E --> F
    F --> G[10 LED markers]
    F --> H[Servo gauge and LCD]
    I[Knob and button] --> F
    F <-->|State and selection| D
    D <-->|Shared data and state interface| J[Babylon.js digital twin]
    J --> K[Web charts, audio and AR]
```

The archive comprises 117 hourly and 65 monthly retained MQTT messages in the final firmware package. The device prefetches the relevant hourly chunks, validates their lengths and CRCs, and progressively caches the curated frames. Monthly exploration operates from local memory. CRC checks detect accidental corruption; they are not authentication. Broker retention and connectivity remain external dependencies.

<table width="100%">
<tr><th width="32%">MQTT namespace</th><th width="68%">Purpose</th></tr>
<tr><td><code>archive/v1</code></td><td>Historical hourly archive.</td></tr>
<tr><td><code>monthly/v1</code></td><td>Monthly archive and device control interface.</td></tr>
<tr><td><code>monthly/v1/state</code></td><td>Current displayed state, counts, mode and target LED levels.</td></tr>
<tr><td><code>monthly/v1/select</code> / <code>auto</code></td><td>Remote monthly selection and return to automatic playback.</td></tr>
</table>

Topic prefix: `student/CASA0019/afterdark/jiahan`. Course-authorised broker credentials are required. Never expose Wi-Fi or MQTT passwords in Git or public browser code. A published gauge-position value is a logical representation, not a measured pointer angle.

## 07 · Repository structure and setup

The repository retains earlier iterations as part of the design and development record.

<table width="100%">
<tr><th width="35%">Directory</th><th width="65%">Contents</th></tr>
<tr><td><a href="Arduino/">Arduino/</a></td><td>Physical device firmware and development iterations.</td></tr>
<tr><td><a href="Enclosure%26%26Guage/">Enclosure&amp;&amp;Guage/</a></td><td>Enclosure and gauge design files (original directory spelling).</td></tr>
<tr><td><a href="Webpage-V1/">Webpage-V1/</a></td><td>Earlier web prototype.</td></tr>
<tr><td><a href="Webpage-V2/">Webpage-V2/</a></td><td>Digital twin and mobile application development.</td></tr>
<tr><td><a href="blender/">blender/</a></td><td>Assembly visualisation and animation.</td></tr>
<tr><td><a href="data/">data/</a></td><td>Processed records, source mapping and data documentation.</td></tr>
<tr><td><a href="models/">models/</a></td><td>3D model assets.</td></tr>
<tr><td><a href="images/">images/</a></td><td>Project images and supporting illustrations.</td></tr>
<tr><td><a href="index.html">index.html</a> / <code>afterdark-assets/</code></td><td>Project presentation and its supporting website assets (when included).</td></tr>
</table>

### Run the physical device

1. Locate the V6.9.3 package within `Arduino/` and open `AfterDark_V6/AfterDark_V6.ino` in Arduino IDE.
2. Install the ESP32 Arduino board package and the sketch's dependencies; use the ESP32S3 Dev Module target with native USB CDC enabled. Follow the included hardware and Core 4 migration notes.
3. Copy `secrets.example.h` to `secrets.h` locally and configure authorised Wi-Fi/MQTT credentials. Do not commit secrets.
4. Verify the wiring, upload the firmware and rotate the knob to wake the device.
5. If required, calibrate the gauge using Serial Monitor at 115200 baud with New Line. Start with `GAUGE`, test the centre with `US 1500`, and move in small steps within measured safe limits. Save each of the nine points with `SAVE`, then `CONFIRM` and `AUTO`. On later restarts confirmed calibration is retained. If the servo stalls, rotates continuously or heats, disconnect power immediately.

The firmware package includes detailed `docs/`, `tests/` and `START_HERE_CN.md` instructions. Archive utilities in the package can be run from its root:

```bash
python -m pip install -r requirements.txt
python mqtt_upload_all.py
python mqtt_upload_all.py --verify
```

The first archive command validates local data; the second verifies the broker archive using authorised access. Only publish retained messages if the course broker administrator permits it. Use the existing archive rather than republishing it unnecessarily.

### Run the digital device

Open the [deployed application](https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/) or consult `Webpage-V2/` for the web source. AR requires camera permission and a supported mobile environment; GPS requires location permission. Use the repository's current web build configuration for local development.

## 08 · Development, evaluation and limitations

<table width="100%">
<tr><th width="29%">Development area</th><th width="71%">Outcome</th></tr>
<tr><td>Firmware evolution</td><td>Early MKR-based prototype evolved into an ESP32-S3 implementation, with monthly selection, retained archive playback and persistent nine-point gauge calibration in V6.9.3.</td></tr>
<tr><td>Data validation</td><td>Source-to-aggregate and archive consistency checks; host-side tests cover selection, startup, playback, decoder and calibration behaviour.</td></tr>
<tr><td>Prototype evaluation</td><td>Physical assembly and calibration were developed through iterative testing. Host tests are not a substitute for long-duration hardware, network or end-to-end browser validation.</td></tr>
</table>

<table width="100%">
<tr><th width="28%">Limitation</th><th width="72%">Implication</th></tr>
<tr><td>Uneven spatial activity</td><td>In one recorded hour a single site contributed 446 of 460 detections (97%). Brightness alone cannot communicate exact site proportions.</td></tr>
<tr><td>Incomplete coverage</td><td>Only 319 of 640 site-month combinations contain records. An unlit marker may indicate either a quiet period or a monitoring gap.</td></tr>
<tr><td>Mechanical display range</td><td>Counts above 50,000 share the same pointer position; 68,323 and 380,743 are visually indistinguishable on the physical gauge alone.</td></tr>
<tr><td>Acoustic interpretation</td><td>Repeated calls and classification uncertainty mean detections are not population estimates or verified species observations.</td></tr>
<tr><td>Integration and field use</td><td>Network availability, physical repeatability, mobile compatibility and GPS field accuracy require continued evaluation.</td></tr>
</table>

### Future work — from visualisation to exploration

A shared timeline and multi-site comparison mode could make temporal changes easier to identify. For example, during 10–11 pm London time on 14 May 2020, Site 3 recorded 446 detections and Site 2 recorded 10; a week later, Site 2 recorded 2,120 and Site 3 recorded five. Comparative charts linked to the 3D map could help visitors investigate such reversals without relying solely on playback. Future user testing should evaluate interpretation accuracy and ease of use.

<p align="center"><img src="afterdark-assets/proposed-comparison.png" width="100%" alt="Proposed site comparison interface"></p>
<p align="center"><em>Proposed comparison mode — future work, not a completed feature.</em></p>

## 09 · Team and acknowledgements

<div align="center">

**202 Group Found**

<table width="100%">
<tr><th width="25%">Yifei Gong</th><th width="25%">Jiahan Xie</th><th width="25%">Jialing Zhao</th><th width="25%">Zeyu Cheng</th></tr>
<tr><td align="center">Project member</td><td align="center">Project member</td><td align="center">Project member</td><td align="center">Project member</td></tr>
</table>

CASA0019 Sensor Data Visualisation · UCL CASA · MSc Connected Environments

</div>

We acknowledge the CASA0019 teaching team and the original Shazam for Bats researchers for the course data, research context and technical guidance. The original field sensing and classification were conducted by the research project; AFTER DARK focuses on selection, processing, representation and interaction. Data and third-party assets remain subject to their original permissions. No new software or data licence is asserted by this README.

### References

- Gallacher, S. et al. (2021). Shazam for bats: Internet of Things for continuous real-time biodiversity monitoring. *IET Smart Cities*, 3(3), 171–183. [doi:10.1049/smc2.12016](https://doi.org/10.1049/smc2.12016).
- Jones, G. et al. (2009). Carpe noctem: the importance of bats as bioindicators. *Endangered Species Research*, 8, 93–115. [doi:10.3354/esr00182](https://doi.org/10.3354/esr00182).
- Kunz, T.H. et al. (2011). Ecosystem services provided by bats. *Annals of the New York Academy of Sciences*, 1223(1), 1–38. [doi:10.1111/j.1749-6632.2011.06004.x](https://doi.org/10.1111/j.1749-6632.2011.06004.x).
- Bat Conservation Trust (2025). [National Bat Monitoring Programme Annual Report 2024](https://cdn.bats.org.uk/uploads/pdf/Our%20Work/NBMP/NBMP-annual-report-2024.pdf).
- UCL Connected Environments (2019). [Shazam for Bats](https://connected-environments.org/projects/shazamforbats/).
- Map data attribution: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

---

<div align="center"><strong>AFTER DARK</strong><br>Bringing bats back into view.<br><sub>202 Group Found · CASA0019 · University College London</sub></div>
