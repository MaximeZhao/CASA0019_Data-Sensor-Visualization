# AFTER DARK
### The Hidden Ecology of Queen Elizabeth Olympic Park

**CASA0019 · MSc Connected Environments · University College London**

*Group Members: Yifei Gong, Jiahan Xie, Jialing Zhao, Zeyu Cheng*

What happens in the park after people leave? AFTER DARK explores the acoustic activity of bats through historical monitoring data, a physical model of Queen Elizabeth Olympic Park (QEOP), and a digital replica. Rather than asking visitors to interpret a dense table of numbers, we use light and a mechanical gauge to make changes in ecological activity visible and tangible.

> Project status: in development. This repository brings together the processed dataset, physical-device firmware, MQTT data services and the planned digital replica. Hardware and end-to-end integration are still being tested.

## How the device fits together

[![Exploded view of the Olympic Park model, enclosure, dial, gears and servo](blender/physicproject.png)](https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/DataDeviceTemplate/#assembly-video)

**[Watch the 13-second Blender animation](https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/DataDeviceTemplate/#assembly-video)** · [Open MP4 directly](https://maximezhao.github.io/CASA0019_Data-Sensor-Visualization/DataDeviceTemplate/blender/Olympic-Park-Viewport-v5.mp4) · [Full-size diagram](blender/physicproject.png)

## The experience

The physical model uses ten illuminated nodes to represent the spatial distribution of recorded bat activity. Each LED represents the total number of acoustic detections across all species at one node during a selected UTC hour. A rotary knob and push button let visitors select a date, hour and node. The LCD provides numerical detail, while a mechanical gauge translates activity into a relative index from 0 to 100.

The V4.1 firmware is designed to begin with a two-second LED self-test, followed by a loop of 60 sampled historical hours in chronological order from 2018 to 2023. Pressing the button enters manual exploration. The planned digital replica complements this physical overview with species-level breakdowns, historical trends and interactive spatial visualisation.

## Dataset

The project uses the team's processed QEOP acoustic monitoring dataset supplied for CASA0019. The processed CSV contains all ten predicted species, not only the common pipistrelle.

| Attribute | Value |
| --- | --- |
| First recorded UTC hour | 2018-02-01 09:00 |
| Last recorded UTC hour | 2023-05-23 09:00 |
| Project nodes | 10 |
| Observed UTC hours | 21,647 |
| Node-hour records | 32,806 |
| Retained acoustic detection records | 2,078,817 |
| Predicted species | 10 |

- [`data/bat_hourly.csv`](data/bat_hourly.csv): one row per observed node and UTC hour; includes total detections, species richness, ten species counts, original sensor ID and London local time.
- [`data/node_mapping.csv`](data/node_mapping.csv): mapping between the ten project nodes and original monitoring sources, including processing audit statistics.
- [`data/README.txt`](data/README.txt): original team data-processing notes.

The full merged detection-level file (`bat_all_merged.csv`, approximately 1 GB) is kept separately and is not required to run the hourly explorer. Duplicate object IDs within a source node are excluded from the hourly aggregation. Species labels use the highest-probability prediction, without a confidence threshold. UTC is used for queries; London local time includes the daylight-saving offset. Grouped nodes use representative source sensors rather than synthetic or duplicated observations. Source coordinates are not included in the supplied data.

**Detection counts are not counts of individual bats.** Missing node-hours indicate no recorded detection and cannot distinguish inactivity from monitoring outages. The available-node sum is not necessarily a complete park-wide total. Differences in monitoring coverage and prediction quality limit direct ecological comparisons.

## Physical representation

| Output | Meaning |
| --- | --- |
| Ten blue LEDs | Relative activity at each project node |
| Mechanical gauge | Selected node or available-node aggregate activity index (0–100) |
| LCD1602 | Selected time, node and detection count / missing-data indication |
| Potentiometer and button | Date, hour and node selection |

The firmware uses a capped logarithmic mapping, rather than mapping the maximum raw count directly to brightness:

`index = min(100, round(100 * ln(1 + count) / ln(1 + cap)))`

The node cap is 137 detections and the available-node aggregate cap is 320, based on the 95th percentiles of the processed records. Values above the cap saturate; exact counts remain available on the LCD and in the dataset. The index is a project-specific visual encoding, not an ecological standard. Missing data are not treated as confirmed absence, even when the LED is off or gauge is parked.

## System architecture

```mermaid
flowchart LR
    CSV[Processed historical CSV] --> PY[Python data server]
    PY <-->|MQTT query and response| B[MQTT broker]
    B <-->|Wi-Fi| MKR[MKR WiFi 1010]
    MKR --> LED[10 LED nodes]
    MKR --> LCD[LCD1602]
    MKR --> G[Servo gauge]
    UI[Knob and button] --> MKR
    B -. planned web integration .-> WEB[Babylon.js digital replica]
    WEB -. selection .-> B
```

The V4.1 design uses one Arduino MKR WiFi 1010. The cached historical playback can run without a PC; arbitrary historical queries require the Python server (or the USB fallback). For brighter LEDs, independent 5 V low-side MOSFET channels controlled by the MKR's 3.3 V signals are proposed. The servo uses a separate 5 V supply branch with common ground. Do not connect 5 V signals to MKR GPIO.

<!-- Add hardware and wiring images after uploading them to the repository.
![Wiring diagram](wiring/mosfet_5V_schematic.png)
![Gauge assembly](images/gauge-assembly.jpg)
-->

## Repository layout

The following is the intended layout using the current V4.1 filenames. Firmware, services and design assets can be added as development progresses; the website is not yet part of the V4.1 package.

```text
.
├── data/
│   ├── bat_hourly.csv
│   ├── node_mapping.csv
│   └── README.txt
├── AfterDark_V41_MKR/
│   ├── AfterDark_V41_MKR.ino
│   └── secrets.example.h
├── diagnostics/
├── wiring/
├── data_server.py
├── mqtt_data_server.py
├── mqtt_upload_all.py
├── playback_manifest.csv
├── requirements.txt
├── web/                       # planned digital replica
├── README.md
└── .gitignore
```

## Getting started

Once the V4.1 firmware and Python files are added, run these commands from the repository root (Windows PowerShell):

```powershell
py -m pip install -r requirements.txt
py mqtt_data_server.py --query 2019-06-04T21:00:00Z
```

The reference hour returns 10,879 detections across the available nodes, with 6,703 at Node 6. The offline query does not publish to MQTT.

Install **Arduino SAMD Boards**, **WiFiNINA**, **PubSubClient** and **Servo** in Arduino IDE. Select Arduino MKR WiFi 1010. Copy `AfterDark_V41_MKR/secrets.example.h` to `AfterDark_V41_MKR/secrets.h` locally and enter authorised Wi-Fi and course MQTT credentials. Never commit that file. Upload the sketch and use the Serial Monitor at 19200 baud for debugging.

For MQTT communication, start the server and enter the course password when prompted:

```powershell
py mqtt_data_server.py
```

Keep the server running for manual historical queries. To test publication independently of the physical device:

```powershell
py mqtt_data_server.py --test
py mqtt_data_server.py --publish-hour 2019-06-04T21:00:00Z
```

To select a historical hour on the connected device from a second terminal:

```powershell
py mqtt_data_server.py --select 2019-06-04T21:00:00Z --node 6
```

## MQTT interface

Course broker: `mqtt.cetools.org:1884` (authorised coursework credentials required; plain MQTT TCP, not TLS). Topic prefix: `student/CASA0019/afterdark/jiahan`.

| Suffix | Role |
| --- | --- |
| `/query` | Device requests a UTC hour |
| `/data` | Python returns detection counts, brightness levels and park index |
| `/state` | Device publishes its actual displayed state |
| `/ui` | Current menu and input diagnostics |
| `/select` | Remote selection, e.g. `2019,6,4,21,6` (raw text) |
| `/preview` | Python publishes a sample historical hour independently of hardware |
| `/test` | Connectivity test |
| `/archive/v1/...` | Monthly JSON chunks of the processed CSV; separate from live control |

The archive helper can prepare all processed rows without network traffic:

```powershell
py mqtt_upload_all.py
```

Use `--publish` only with authorised broker access. Use `--publish --retain` only if retained bulk storage has been approved for the shared broker; `--verify` compares the retained messages against the local CSV. Do not publish to other teams' topics. The physical device queries the Python service rather than downloading the entire archive. A browser-based replica will require an authorised MQTT-over-WebSocket connection or a backend relay; credentials must not be embedded in public JavaScript.

## Development and evaluation

- [x] Processed hourly dataset and ten-node mapping
- [x] Offline Python query and 60-frame cache consistency checks
- [x] V4.1 single-MKR firmware and MQTT service implementation
- [ ] Verify SAMD compilation and all ten PWM channels on the actual hardware
- [ ] Calibrate LCD, gauge travel and power stability
- [ ] Verify end-to-end MQTT query/response and complete archive read-back
- [ ] Integrate and test the Babylon.js digital replica
- [ ] Document final prototype photographs and evaluation

## Acknowledgements and data use

Developed as a group project for CASA0019, UCL Centre for Advanced Spatial Analysis (CASA). We acknowledge the course team and the original QEOP bat monitoring project for the monitoring data and technical guidance. Formal dataset attribution and public redistribution permission should be confirmed with the data provider. No open-data or software licence is asserted here.
