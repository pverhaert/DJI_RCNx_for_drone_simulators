# AGENTS.md — DJI RC-Nx Joystick Emulator for Drone Simulators

## Architecture Overview

Single-file Node.js backend (`index.js`) with three concurrent responsibilities:

1. **Serial I/O loop** — Reads DJI USB VCOM packets at 921600 baud; sends a fixed ping packet to request the next telemetry frame.
2. **ViGEmBus output** — Maps processed stick values to a virtual Xbox 360 controller via `vigemclient`.
3. **HTTP server on port 9647** — Serves the static web dashboard (`public/`) and exposes a config REST API (`/api/config`).

The frontend dashboard (`public/js/dashboard.js`) uses the **browser Gamepad API** to poll the virtual Xbox controller — it does NOT receive data from the server via WebSocket or SSE; it reads the OS-level gamepad.

## Run & Debug

```bash
npm install       # First-time setup (requires ViGEmBus driver + DJI Assistant 2 VCOM drivers installed)
npm start         # Starts index.js; web UI at http://localhost:9647/
```

Enable verbose telemetry: set `SHOW_DEBUG=1` in `.env`. This activates the in-terminal ASCII stick visualizer and packet-level logs.

## DJI Serial Protocol

- **Port detection**: matched by `friendlyName` / `pnpId` containing `"DJI USB VCOM For Protocol"`, `"DEVICE USB VCOM For Protocol"`, `"DJI RC-N2"`, or `"DJI RC-N3"` (see `DJI_PORT_DESCRIPTIONS` in `index.js`).
- **Ping packet** (fixed, sent to request each frame): `550d04330a06eb344006017424` (hex).
- **Measure packet**: exactly **38 bytes**, header `0x55`. Stick values are `UInt16LE` at fixed offsets:
  - `13` → RX, `16` → RY, `19` → LY, `22` → LX, `25` → camera dial (raw, no expo).
- **Raw input range**: 364 (min) → 1024 (center) → 1684 (max). `parseInput()` maps this to Xbox range `[-32768, 32767]`.
- **Watchdog**: if no packet arrives within 25 ms, a new ping is sent automatically (`resetWatchdog()`).
- Packet size is extracted as `0x03FF & buffer.readUInt16LE(1)`. Valid range: 6–120 bytes; invalid headers are skipped one byte at a time.

## vigemclient Axis Normalization

`vigemclient` expects **float `[-1.0, 1.0]`** — not integers like Python's `vgamepad`. Always normalize before calling `setValue()`:

```js
const val = raw >= 0 ? raw / 32767 : raw / 32768;
gamepad.axis.leftX.setValue(Math.max(-1.0, Math.min(1.0, val)));
```

Use `gamepad.updateMode = 'manual'` and call `gamepad.update()` once per frame to batch all axis/button changes into a single IPC call.

## Config System

All tunable parameters live in `.env` and are loaded at startup. The web UI POSTs to `/api/config`, which **both** updates in-memory variables and rewrites `.env` via `updateEnvFile()`. Key variables (all hot-reloadable at runtime):

| Variable | Default | Effect |
|---|---|---|
| `STICK_MODE` | `2` | `1` = throttle on right stick Y; `2` = throttle on left stick Y |
| `EXPO_LX/LY/RX/RY` | `0.4` | Per-axis cubic expo curve `(1-e)*x + e*x³` |
| `STICK_SMOOTHING` | `0.0` | EMA alpha; `0.0` = off, up to `0.9` |
| `STICK_DEADZONE_RAW` | `15` | Raw units around center 1024 |
| `CAMERA_ROLL_SENSITIVITY` | `0.2` | Dial threshold (×32000) to trigger button A/B |
| `SLOW_MODE_SCALE` | `0.5` | Scale factor when Cine/slow mode is active |
| `SLOW_MODE_TOGGLE_KEY`| `space` | Key to toggle speed mode via in-terminal listener |
| `AUDIO_ALERTS` | `1` | PowerShell `[console]::beep()` on speed mode toggle |

## Web Dashboard Routes

| URL | File served |
|---|---|
| `/` or `/index.html` | `public/index.html` (full dashboard + config panel) |
| `/mini` or `/mini_simulator.html` | `public/mini_simulator.html` (WebGL drone simulator) |
| `GET /api/config` | Returns current runtime config as JSON |
| `POST /api/config` | Updates runtime config + persists to `.env` |

## Windows-Specific Constraints

- **Windows only**: ViGEmBus driver (virtual gamepad), `serialport` native bindings, PowerShell beep.
- **DJI Assistant 2 must be closed** before running — it exclusively locks the VCOM port.
- Audio alerts use `exec('powershell -c "[console]::beep(...)"')` — failure is non-fatal.

## Key Files

| File | Purpose |
|---|---|
| `index.js` | Entire backend: serial I/O, input processing, HTTP server, gamepad output |
| `public/js/dashboard.js` | Frontend: Gamepad API polling, live stick visualizer, config UI |
| `public/js/simulator.js` | WebGL simulator entry point (imports modular simulation classes) |
| `public/js/modules/` | Modular simulator engine (physics, audio, weather, scene, world generation) |
| `SIMULATOR.md` | In-depth breakdown of the 3D WebGL simulator physics, controls, and architecture |
| `NICE_TO_HAVE.md` | Feature backlog with completion status — check before adding new features |
