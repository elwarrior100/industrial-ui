# industrial-ui

The industrial platform's own interface (ADR-029 of the `modbus_data_plataform` project): one page with the
**live operations** (state and signals of each asset), the **failure risk** from the ML model and the **management**
view (shift KPIs from the stable gold release), in a light or dark theme.

- `api/`: FastAPI, read-only. Reads the BI Postgres (`gold`, `ml`) and the live database (`live.readings`, TimescaleDB)
  with a read-only role. With no database configured, it serves demo data.
- `web/`: React + Vite + ECharts (imported by module). No component library: the look lives in
  `web/src/styles.css` (colour tokens for both themes).
- One container serves both (57 MiB of RAM measured on Oracle; limit 256 MiB).

## Look

An industrial control room: deep graphite (or warm paper in the light theme), **one** signal colour (sodium amber) for
selection and "look here", numbers in a monospace face so they don't jump as they change, and state never shown by
colour alone (every chip also has words). Running is blue, not green, so it stays apart from red for colour-blind eyes.
The page loads nothing from outside its own server (CSP), so it uses system fonts.

- **Overview:** plant availability in big numbers with one sentence on what is happening now, and Line 1 drawn as a
  live schematic; each asset on it is a button that brings its card forward.
- **Operations:** one card per asset (load, signals with a sparkline of the last minutes), a large chart of any
  signal, and the events since the page opened.
- **Failure risk:** level against the model's alarm threshold (low / medium / high, never a percentage), the last 24 h,
  the next-hour temperature forecast, and whether the model warned before the last fault.
- **Management:** KPIs vs. the week before, pump kWh/m³ by shift, "Can I trust these numbers?", energy by shift,
  model alerts, risk map and availability by asset.

Shortcuts: `1` `2` `3` views, `T` theme, `F` control-room mode (full screen, views rotate every 20 s).

## Run on a Mac (demo, no cluster)

```bash
cd web && npm install && npm run build && cd ..
cd api && UI_DEMO=1 uv run uvicorn app.main:app --port 8765
```
Open http://localhost:8765. To work on the page with live reload: `cd web && npm run dev` (port 5173, proxies
`/api` to the API on port 8000).

## Connect to the real data

`SERVING_DSN` (BI Postgres) and `LIVE_DSN` (ingest database), both with the `ui_reader` role (only `SELECT` on `gold`,
`ml` and `live.readings`). On the platform it is a project of its own (`projects/industrial-ui`), with the DSNs from
the vault.

What it reads (the contract with modbus is copied in `api/app/sources.py` and pinned by `api/tests/test_contract.py`):
- `gold.kpi_asset_shift` (with the sums: ratios over several shifts are the **ratio of the sums**, as in Superset,
  modbus ADR-026 §1.1), `gold.release_status` (the `LATEST_STABLE` release) and `ml.predictions` (T1 and T2: the
  **failure risk** per asset, `api/app/risk.py`: a level against the alarm threshold, never a probability);
- `live.readings`: the last value of each signal and the equipment `state` enum (a fault comes from it, not from a
  power threshold). One query every 2 s, **shared** by every open browser. Faults of the last 24 h come from the same
  enum and tell whether the model warned in the 6 h before.

With the database down the API still starts and answers 503; the live stream sends `{"error": ...}` and the page shows
"Offline" until the database is back.

**Measured on Oracle (ADR-029 DoD):** live latency p95 3.29 s through the page (< 5 s), pod memory 57 MiB.

## Tests

```bash
cd api && uv run pytest -q
```
