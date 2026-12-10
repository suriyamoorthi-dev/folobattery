# FoloCharge DMS + Battery Digital Twin (Flask)

Pure Flask rebuild of Folonite-DMS (no React, no Node). Python does the real work: fault classification,
health scoring, cost, alert chains, analytics, what-if and the battery SOH API.

    pip install -r requirements.txt
    python app.py        # http://localhost:5000

Pages: Dashboard, Fault Diagnosis, Cost Analysis, Predictive Failure, What-If, Alert Engine,
Performance Analytics, Battery Twin, Help. Upload your own CSVs (formats on the Help page).
Battery API: /api/battery/health, /model/info, /predict, /predict/batch, /predict/trajectory.
Data is held in memory per server process.

## Engineering labs (physics run in Python)
- **Charging Curve Lab** `/api/auto/charging`: CC-CV charging with taper above 80% SOC, time, grid energy, cost, range added.
- **Thermal Lab** `/api/auto/thermal`: lumped I²R heating vs cooling, hysteresis derating at 60 °C, latched trip at 85 °C.
- **Drive Cycle & Regen Lab** `/api/auto/drive`: road-load model (inertia, drag, rolling), regen capped at 60 kW, range with and without regen.
All three have a Play button that animates the simulation over the charts.

## v4 "Control Room" UI
- Glass dark-first UI with light theme, 4 accent colours (amber / cyan / violet / green), saved in the browser.
- **3D (Three.js, bundled in `static/vendor`, works offline):** animated energy-grid background, draggable 3D battery pack on the dashboard,
  pack that fills with SOC in the Charging Lab, heat-coloured pack in the Thermal Lab, spinning wheel with regen glow in the Drive Lab, CSS 3D card tilt.
  Turn off with the **3D** button or key `D` (auto-off when the OS asks for reduced motion).
- **New features:** command palette (`Ctrl+K`), sortable + paginated fault table with detail drawer, severity filter chips, `?q=CHG-ID` deep links,
  fleet health tiles, fault timeline (`/api/timeline`), severity donut, acknowledge-able alerts, lab presets, playback speed + scrubber, print report.
- Shortcuts: `Ctrl+K` palette, `T` theme, `D` 3D on/off, `/` search, `Esc` close.

## v5: SQLite + Battery Fleet
- **SQLite** (`data/folocharge.db`, created automatically, standard library only): uploaded log/session CSVs, cost settings, acknowledged alerts,
  battery packs and readings now survive restarts. Set `FOLO_DB=/path/file.db` to move it. Delete the file to start fresh.
- **Battery Fleet** page `/battery-fleet`: add/edit/delete packs, log readings (or import CSV: `pack,cycle,voltage,temperature,ir[,day,soh,chemistry,capacity_kwh]`),
  SOH history + forecast, cycles/years to 80%, fade rate, resistance growth, grade A-E, alerts, second-life advice, fleet comparison,
  and a 3D cell map (voltage / temperature, hover a cell). The per-cell values are *estimated* from pack data; plug in real BMS cell data later.
- API: `/api/packs`, `/api/packs/<id>`, `/api/packs/<id>/readings`, `/api/packs/<id>/cells`, `/api/packs/import`, `/api/battery/fleet`, `/api/ack`, `/api/db/info`.
