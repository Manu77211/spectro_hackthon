# StateSync Web (SNH-WD-01)

**Websites That Resume Themselves** — an offline-first, cross-device collaborative dashboard workspace that captures and reconstructs a user's exact operational state across devices, browser reloads, and connectivity drops.

---

## Core Capabilities

- **Operational State Capture:** Captures dashboard title, widget layout & configurations (Metrics, Area Charts, Editable Tables), active selection, open filter panels, workflow stage (`Design → Review → Complete`), working note drafts, and live temporary calculations.
- **Offline-First Local Persistence:** Every edit is immediately persisted to the browser's IndexedDB via `y-indexeddb`, surviving page reloads and full network/server outages.
- **Real-Time Cross-Device Sync:** Connected devices in the same workspace room synchronize live over WebSockets (`y-websocket`) backed by a Yjs CRDT document (`Y.Doc`).
- **Explicit Conflict Detection & Resolution (Never Silently Discarded):**
  - **Working Notes:** Uses a branching version DAG (`note-version:*` with `Y.Text` and `parentIds`). Offline edits on two devices create distinct branches, surfaced side-by-side with word-level diff highlighting (**Keep mine**, **Keep theirs**, or **Save combined note**).
  - **All Dashboard & Form Fields:** Uses a per-field version DAG (`field-versions-v1`) alongside the shared `workspace-v1` state. If two devices edit the exact same field while offline (even if the sync server is stopped and restarted), StateSync detects the diverging edits on reconnect and prompts the user to choose **Keep mine**, **Keep theirs**, or enter a **Custom merged value**.
- **LAN QR Code & Instant Handoff:** Automatically detects the host's LAN IPv4 address in Vite so the generated QR code and share link work directly from phones and tablets on the same network.
- **Input Validation & Live Math:** Numeric fields enforce `inputMode="decimal"`, min/max bounds, and currency/percent formatting without committing invalid input; the **Temporary calculation** scratchpad restricts input to valid math characters and evaluates expressions live.

---

## Technology Stack

| Layer | Technology | Role |
|---|---|---|
| **Frontend** | React 19, TypeScript, Vite | Component UI, strict typing, fast dev/prod builds |
| **CRDT & Sync** | Yjs, `y-indexeddb`, `y-websocket` | Deterministic state convergence, local IndexedDB persistence, WebSocket sync |
| **Sync Relay** | Node.js, `ws`, `y-protocols` | Lightweight in-memory WebSocket relay server per workspace room |
| **Visualization & UI** | Recharts, Framer Motion, Lucide Icons, `qrcode.react` | Interactive area charts, accessible micro-animations, icons, LAN QR codes |
| **Testing** | Vitest, Testing Library, jsdom | Schema validation, Yjs model convergence, server integration, and UI control tests |

---

## Quick Start

### 1. Install dependencies
```bash
npm install
```

### 2. Start the WebSocket sync server (Terminal 1)
```bash
npm run server
```
Starts the Yjs WebSocket relay on `0.0.0.0:1234`.

### 3. Start the frontend dev server (Terminal 2)
```bash
npm run dev
```
Opens Vite on `http://localhost:5173` and binds `0.0.0.0` for LAN access.

### 4. Connect a second device (Phone / Tablet / Second Laptop)
- Scan the **QR code** in the **Continue on another device** card (it automatically uses your machine's LAN IP instead of `localhost`), or open `http://<YOUR_LAN_IP>:5173/?workspace=<WORKSPACE_ID>`.
- Ensure inbound traffic on ports `5173` and `1234` is allowed on your local firewall.
- Optionally set `VITE_SYNC_URL=ws://<host>:1234` in `.env` to target a remote/deployed relay.

### 5. Run tests & production build
```bash
npm test
npm run build
```

---

## Documentation Index

- [Architecture & Sync Mechanics](ARCHITECTURE.md)
- [Workspace State Schema](STATE_SCHEMA.md)
- [UI Changes Summary](CHANGES_UI.md)
- [Build Plan](BUILD_PLAN.md)
- [Test & Demo Plan](TEST_PLAN.md)

---

## Known Boundaries (Hackathon Scope)

- The WebSocket sync server (`server/index.ts`) holds room state in memory only; restarting the server clears server-held room state, though previously connected browsers retain their local IndexedDB replicas and re-seed the room upon reconnection.
- Workspace IDs act as room identifiers rather than authenticated access tokens; use non-sensitive demo data.
