# Synova Digital Twin Lab

An interactive, browser-based EnerSys Synova charger simulator. Tools on the left,
a rotatable 3D cabinet in the middle, and a state-aware assistant on the right.
The cabinet uses the supplied Synova photos as visual references. This is an
educational model with illustrative battery and thermal coefficients, not an
EnerSys-validated engineering twin or device firmware.

![Synova Lab with a module fault, open service panel, touchscreen and assistant](docs/screenshot.jpg)

## Run locally

Git Bash, both servers:

```bash
bash start.sh
```

Open **http://127.0.0.1:5174/**. Local configuration uses backend port 8000 and
Modbus TCP on 127.0.0.1:5020. Override the API port with
`SYNOVA_API_PORT=8010 bash start.sh`; the script configures Vite's proxy to match.
Don't run two backend processes on the same Modbus port.

Or run separately, matching the supplied architecture:

```bash
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
.venv/Scripts/python -m uvicorn main:app --reload
```

```bash
cd frontend
npm ci
npm run dev
```

Requires Python 3.11+ and Node 20+. For an alternate API port when starting Vite
manually, set `SYNOVA_API_TARGET=http://127.0.0.1:8010`. Authentication and WebSockets
go through Vite's `/api` proxy; credentials do not appear in WebSocket URLs.

## Framework inherited from HVAC-Sim

- React 19, strict TypeScript, Vite 6, Three.js, React Three Fiber, drei, Zustand;
  Tailwind 4 is integrated alongside the existing CSS theme token approach.
- HVAC's Segoe UI typography, charcoal/amber dark palette, light palette,
  persistent sun/moon theme toggle, line-style icons, bordered panels.
- FastAPI, SQLite accounts, scrypt password hashing, hashed opaque bearer
  sessions, 12-hour expiry, logout revocation, origin checks and login throttling.
- HVAC's login/register fields and password policy. Only the email is remembered;
  browser passwords and bearer sessions are not persisted. Local existing-account
  sign-in allows a blank password on localhost/the original trusted home subnet.
- `YY.MM.DD` plus release letter version stamps in the footer and sign-in screen.
- HVAC's OpenAI/DeepSeek model environment variables, provider fallback client,
  Markdown replies, prompt recall, dictation, spoken replies, response copy,
  feedback, event log, and owner-controlled model settings.

The local HVAC accounts have been imported into a **separate** Synova database.
Existing HVAC passwords work; sessions and data are independent. New operators
can also register. Deploy imports existing server HVAC accounts idempotently.

## Using the simulator

1. Choose nominal voltage (24/36/48/80/96 V), chemistry, starting SoC, Ah capacity,
   module count, and DC current rating. Apply the setup while stopped.
   Workbench sections start collapsed; click their headings to expand them.
   Drag the divider between the scene and assistant to resize the shared area.
   The chosen assistant width is remembered; double-click the divider to reset it.
2. Start charging using the session bar or the virtual touchscreen. Choose
   1×, 10× or 60× simulation speed. All modes run the same 0.1-second substeps;
   telemetry publishes at 10 Hz in wall time.
3. Expand **Power bank** or open the service panel and click a module.
   **Stop** leaves the module installed with output and fan off (`OFFLINE`).
   **Remove** slides a stopped or faulted module out, leaving an empty bay
   (`REMOVED`). **Insert** seats a stopped replacement. **Start** brings it online.
   You can also ask the assistant to perform these steps for a numbered module.
   Hot swapping is a simulation feature, not a service procedure for energized hardware.
   Fans animate from the reported RPM. The HMI can dock over the scene or render
   on the cabinet display. Start, stop, profile selection and alarm acknowledgement
   work in both modes.
4. Inject a module fault. With three installed modules, the DC current ceiling
   immediately drops from 300 A to 200 A and the light bar becomes amber. The
   active session continues with fewer modules. Actual current also respects the
   kW envelope, battery acceptance, and AC limits.
5. Inject anti-arc, reverse polarity, overtemperature, or loss of every module to
   trip output. Clear the cause and explicitly start again. Alarm acknowledgement
   marks events as read; it does not repair faults. Overtemperature must cool
   below 70 °C before clearing a thermal trip.
6. Set a facility AC budget and add other facility load to observe Sync peak
   shaving. The charger receives the remaining budget, also bounded by a PLC limit.
7. Open **Inspection tools → Properties** to explore the live JSON tree.
   Expand individual objects or arrays, search keys, values and descriptions,
   or click **Key** or **Value** to sort within each parent. Array indices
   stay fixed, so `modules[1]` is module 2 and `registers[0]` is register 40001.
   **Freeze values** holds one tick while charging continues. **Export to JSON**
   downloads the full live or frozen snapshot, including hidden branches.

The three simulated bays follow the 480 V Sync configurations in Exhibit A
of the EnerSys promotion terms in `docs/`. The 5, 10 and 15 kW entries use
the same `3B` designation. The bay layout and cabinet dimensions are visual
approximations based on the reference images, not a measured service drawing.

Li-Ion and TPPL use CC bulk then CV absorption. Flooded Lead-Acid uses bulk CC,
gassing CV, and finish CC (IUIa). OCV, resistance, coulombic acceptance, and module
thermal response are explicit approximations in `backend/physics.py`.
Efficiency peaks at 97% from 40–80% module load, falls to 93.5% below 15%, and
tapers at full load. `P_AC = P_DC / η`; heat is the difference, with
`BTU/hr = heat_W × 3.412`. Energy integrates the actual pre-step power.

## Assistant

Provider keys from the authorized HVAC environment are copied into the ignored
`backend/.env`. No keys are sent to the frontend, published in static assets,
or included in source packages. Use `.env.example` for a fresh installation.
The client sends simulation state and conversation context to the selected LLM
provider, just as the HVAC tutor does. Only password/session hashes are stored.

Try:

- “Set up an 80V TPPL battery at 35% SoC.”
- “Start charging, fail module 1, and explain the readings.”
- “Limit the charger to 8 kW, then add 4 kW of other facility load.”
- “Open the service panel and show part labels.”

The assistant returns structured actions. The backend validates each action
against the same schema and state guards as the workbench. Applied actions and
failures appear below the reply. A configuration change resets the battery and
session energy; if necessary the assistant stops charging first.

Slash commands work without an LLM: `/`, `/l`, `/panel`, `/status`, `/start`,
`/stop`, `/reset`, `/speed 1`, `/speed 10`, `/speed 60`.
Enter sends, Shift+Enter adds a line, Ctrl+Up/Down recalls prompts. Dictation
uses the browser when supported, with the HVAC operating-system fallback hints.
Read-aloud uses browser speech synthesis. The gear opens model settings and
snapshot export. The owner account and trusted local clients can change the
system model; the configured provider fallback order is retained.

## Protocol contract

One **shared virtual charger** exists per backend process. Signed-in browser
operators and the local PLC bridge all inspect/control this same charger.
Run one Uvicorn worker. The Modbus server is unauthenticated and loopback-only;
use an SSH port forward for a remote engineering client.

Unit ID **1**, zero-based wire addresses. Holding registers are uint16:

| Register | Wire address | Meaning |
|---|---:|---|
| 40001 | 0 | 0 idle/complete, 1 charging, 2 charging with redundancy derating, 3 critical fault |
| 40002 | 1 | DC output V × 10 |
| 40003 | 2 | DC output A × 10 |
| 40004 | 3 | AC input W |
| 40005 | 4 | Battery SoC rounded to % |
| 40006 | 5 | Fault bitmask |
| 40007–40009 | 6–8 | Reserved, zero |
| 40010 | 9 | Read/write PLC AC input ceiling W |

Fault bits: 0 anti-arc, 1 reverse polarity, 2 module 1, 3 overtemperature,
4 module 2, 5 module 3. Only 40010 is writable (functions 06/16). Writes to
telemetry registers or ranges crossing read-only registers are rejected.
**0 W is a valid zero-power hold. 65535 releases the PLC override.**
The PLC ceiling and remaining grid budget both constrain AC draw.

The WebSocket also carries synthetic CAN status frames `0x18FF50E5`, eight bytes:
state, faults, DC voltage uint16 little endian ×10, DC current uint16 little
endian ×10, SoC %, rolling tick counter. These are simulator frames, not a
claim about the manufacturer's actual register/CAN protocol.

## Layout

```text
backend/
  main.py                 FastAPI lifecycle, fixed-step scheduler, authenticated WebSocket
  physics.py              battery, conversion, power modules, faults, thermal model
  modbus_bridge.py        asynchronous live Modbus TCP device
  chat.py / llm.py         validated assistant actions + HVAC provider client
  auth.py / auth_store.py  adapted HVAC authentication
  tests/                  physics, real TCP bridge, API, auth and chat action tests
frontend/src/
  components/
    ChargerModel.tsx       cabinet, modules, fans, light bar, cable and battery
    TouchscreenHMI.tsx     cabinet / docked touchscreen
    ControlDeck.tsx        battery, modules, grid controls, faults
    ProtocolPanel.tsx      register and CAN inspector
    ChatPanel.tsx          assistant, dictation, feedback, event log
  store/useSimStore.ts     shared telemetry and scene state
  App.tsx                 responsive three-column application
deploy/                   isolated service, nginx route, deployment and account import
```

## Verify

```bash
cd backend
.venv/Scripts/python -m pytest -q
cd ../frontend
npm run build
```

Tests exercise deterministic replay, all battery voltage/chemistry combinations,
CC/CV/IUIa stage behavior, heat/energy conservation, module fault continuity,
critical protections, AC limits, real TCP register writes, WebSocket authentication,
logout revocation, and validated chat actions. Browser review also covers the
three-column layout and real configured-provider setup changes. Actual frame
rate depends on the GPU and browser; the scene uses instanced grille geometry,
bounded pixel density, and GPU fan animation to keep rendering light.

## Commit and push

From Git Bash at the project root, run `./gpush.sh "Your commit message"`.
This stages all changes, checks for secrets, commits, and pushes the current
branch to origin. Frontend or backend changes bump the shared version once
unless it has already been updated. Documentation-only changes keep the version.

## Deployment

See [deploy/README.md](deploy/README.md). Synova uses the existing HVAC servers
and SSH keys, with its own service `synova`, API port `8033`, data directory,
release backups, and `/synova/` frontend/API route. Neither the HVAC nor AirSim
service or database is replaced.
