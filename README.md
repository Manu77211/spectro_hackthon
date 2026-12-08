# StateSync Web (`SNH-WD-01`)

> **Websites That Resume Themselves** — An offline-first, CRDT-powered cross-device workspace platform that captures, persists, synchronizes, and reconstructs a user's complete operational state across devices, browser reloads, crashes, and network outages.

---

## Table of Contents

1. [Problem Statement & Business Impact](#1-problem-statement--business-impact)
2. [Core Capabilities & What It Solves](#2-core-capabilities--what-it-solves)
3. [System Architecture & Data Flow](#3-system-architecture--data-flow)
4. [Conflict Resolution Engine (Dual-DAG Architecture)](#4-conflict-resolution-engine-dual-dag-architecture)
5. [Complete Repository & File Structure](#5-complete-repository--file-structure)
6. [Technology Stack & Libraries](#6-technology-stack--libraries)
7. [Deep-Dive: How Every Subsystem Works](#7-deep-dive-how-every-subsystem-works)
8. [Getting Started (Local & LAN Development)](#8-getting-started-local--lan-development)
9. [Cloud Deployment Guide (Vercel + Render + Supabase)](#9-cloud-deployment-guide-vercel--render--supabase)
10. [Usage & Live Demo Walkthrough](#10-usage--live-demo-walkthrough)
11. [Testing & Verification](#11-testing--verification)
12. [Troubleshooting & Operational Boundaries](#12-troubleshooting--operational-boundaries)

---

## 1. Problem Statement & Business Impact

### The Context Loss Problem
Modern web applications treat persistence as a **save-on-submit** operation. Whenever a user:
- Switches from a laptop to a phone or tablet mid-task,
- Loses Wi-Fi or enters a dead zone while editing,
- Accidentally closes a browser tab or encounters a browser crash, or
- Returns to an unfinished workflow hours or days later,

the application reloads only the last committed database record—discarding **operational state** such as unsaved form inputs, selected components, open filter panels, workflow stage progress, and scratchpad calculations.

### Why Traditional Solutions Fail
| Approach | Limitation |
|---|---|
| `localStorage` / `sessionStorage` only | Trapped in a single browser profile; zero cross-device synchronization. |
| Server-side REST polling / Auto-save | Fails completely while offline; concurrent edits overwrite each other silently via Last-Write-Wins (LWW). |
| Standard CRDT scalar maps (`Y.Map.set`) | Converges deterministically by `clientID`, which silently discards one device's offline edit without notifying the user. |

### Business & Operational Impact
- **Zero Lost Work & Higher Retention:** Eliminates user frustration and drop-off caused by lost drafts or interrupted multi-step workflows.
- **Seamless Multi-Device Continuity:** Users can start designing an analytics workspace on a laptop, scan a QR code on their phone, and continue at the exact workflow stage and selected widget.
- **Trustworthy Offline Collaboration:** Competing offline edits are never silently discarded; users are presented with clear side-by-side diffs and explicit resolution controls.
- **Reduced Support & Reconciliation Overhead:** Field teams, analysts, and operations staff can work in unreliable network environments without manual CSV exports or duplicate data entry.

---

## 2. Core Capabilities & What It Solves

| Challenge Requirement | StateSync Web Implementation |
|---|---|
| **State Capture** | Captures dashboard title, widget layout & config (Metric, Chart, Table), active widget selection (`ui.selectedWidgetId`), open filter drawer (`ui.openPanel`), reporting filters (`filters`), workflow stage (`design \| review \| complete`), working note branches, and live temporary calculations. |
| **Offline-First Persistence** | Persists every incremental binary Yjs update immediately to browser IndexedDB via `y-indexeddb`. UI rendering is gated on `persistence.synced` so defaults never overwrite restored local data. |
| **Live Cross-Device Sync** | Streams binary Yjs deltas (`MESSAGE_SYNC`) and ephemeral device presence (`MESSAGE_AWARENESS`) over WebSockets (`y-websocket`). |
| **Conflict Resolution** | Dual-DAG conflict engine: branching `Y.Text` DAG for Working Notes + epoch-aware per-field DAG (`field-versions-v1`) for all scalar dashboard fields. |
| **Cross-Device Recovery** | Instant QR code handoff (`DeviceShare`) that auto-resolves LAN IP locally and public origin in production, paired with a `ResumeBanner` that scrolls/focuses the exact active context. |
| **Cloud Durability** | Dual-mode Node.js relay server (`server/index.ts`) runs memory-only locally and persists binary Yjs state + readable JSONB `summary` to PostgreSQL (Supabase) when `DATABASE_URL` is configured. |

---

## 3. System Architecture & Data Flow

### High-Level Topology

```mermaid
flowchart TB
    subgraph DeviceA["Device A (Laptop / Desktop)"]
        UI_A["React 19 + TypeScript UI"]
        Hook_A["useWorkspace Hook + Y.UndoManager"]
        YDoc_A["Y.Doc (workspace-v1 + field-versions-v1)"]
        IDB_A[("IndexedDB (y-indexeddb)")]
        WS_A["y-websocket Provider"]
        UI_A <--> Hook_A <--> YDoc_A
        YDoc_A <--> IDB_A
        YDoc_A <--> WS_A
    end

    subgraph DeviceB["Device B (Phone / Tablet)"]
        UI_B["React 19 + TypeScript UI"]
        Hook_B["useWorkspace Hook + Y.UndoManager"]
        YDoc_B["Y.Doc (workspace-v1 + field-versions-v1)"]
        IDB_B[("IndexedDB (y-indexeddb)")]
        WS_B["y-websocket Provider"]
        UI_B <--> Hook_B <--> YDoc_B
        YDoc_B <--> IDB_B
        YDoc_B <--> WS_B
    end

    subgraph Cloud["Sync & Persistence Layer"]
        Server["Node.js WebSocket Relay (server/index.ts)"]
        DB[("PostgreSQL (Supabase: statesync_rooms)")]
        Server <-->|"Debounced Binary State + JSONB Summary"| DB
    end

    WS_A <-->|"WSS / WS (Binary Sync + Awareness)"| Server
    WS_B <-->|"WSS / WS (Binary Sync + Awareness)"| Server
```

### Offline-to-Online Synchronization Sequence

```mermaid
sequenceDiagram
    autonumber
    participant A as Device A (Laptop)
    participant IDB as Device A IndexedDB
    participant S as Node.js Relay (Render)
    participant DB as Postgres (Supabase)
    participant B as Device B (Phone)

    A->>S: Connect WSS (room: my-dashboard)
    S->>DB: SELECT state FROM statesync_rooms
    DB-->>S: Binary Yjs Snapshot (if exists)
    S-->>A: Sync Step 1/2 (Hydrate room state)
    A->>IDB: Persist local replica

    Note over A,B: Both devices go offline (or server restarts)
    A->>IDB: Edit Revenue = "$150,000" (epoch 2, leaf vA)
    B->>B: Edit Revenue = "$140,000" (epoch 2, leaf vB)

    Note over A,B: Connectivity Restored
    A->>S: Reconnect + Exchange State Vectors
    B->>S: Reconnect + Exchange State Vectors
    S-->>A: Broadcast vB + Awareness
    S-->>B: Broadcast vA + Awareness
    S->>DB: Debounced UPSERT (state BYTEA + summary JSONB)

    Note over A,B: Both devices detect 2 competing leaves (vA, vB)
    A->>A: Render FieldConflictBanner (Keep mine / Keep theirs / Custom)
    A->>S: Resolve -> Create merge node vM (parentIds: [vA, vB])
    S-->>B: Broadcast vM -> Both devices converge cleanly
```

---

## 4. Conflict Resolution Engine (Dual-DAG Architecture)

Standard `Y.Map` mutations resolve concurrent writes to the same key by comparing `doc.clientID`, which silently overwrites one device's offline work. StateSync solves this with two complementary Directed Acyclic Graphs (DAGs) inside the same `Y.Doc`:

### A. Working Notes Branching DAG (`note-version:*`)
- Defined in `src/model/workspace.ts` and rendered in `src/components/ConflictPanel.tsx`.
- Each note version is a `Y.Map` containing `id`, `parentIds[]`, `text` (`Y.Text` for character-level live sync while online), `authorLabel`, and `createdAt`.
- When two offline devices diverge from the same parent note, `noteLeaves(versions)` returns `> 1` leaf nodes (`hasConflict = true`).
- `ConflictPanel` displays both drafts side-by-side with **Longest Common Subsequence (LCS) word-level diff highlighting** and lets the user **Keep mine**, **Keep theirs**, or **Save combined note**.
- Resolving creates a merge node whose `parentIds` include all active leaves, and `App.tsx` automatically aligns `noteBranchId` across all connected devices to the newly resolved leaf.

### B. Epoch-Aware Per-Field Version DAG (`field-versions-v1`)
- Implemented in `src/utils/fieldConflicts.ts` and rendered in `src/components/FieldConflictBanner.tsx`.
- Every editable scalar field (`dashboard.title`, `draft.temporaryCalculation`, `workflow.stage`, `filters.*`, widget configs, chart points, table cells) calls `recordFieldEdit(doc, fieldKey, fieldLabel, value, editEpoch)`.
- **Why `editEpoch` Matters:** While typing continuously in one session (`"1"` → `"12"` → `"123"`), `editEpoch` stays constant so the device updates its own leaf in-place without spamming versions. Whenever a device disconnects, reconnects, switches rooms, or resolves a conflict, `editEpoch` increments—ensuring subsequent offline edits **always** create a new branch node instead of mutating a synced ancestor.

```mermaid
flowchart LR
    V0["v0: $128,430 (Synced)"] -->|"Laptop offline (epoch 2)"| VA["vA: $150,000"]
    V0 -->|"Phone offline (epoch 2)"| VB["vB: $140,000"]
    VA -->|"User chooses Keep / Custom"| VM["vM: $145,000 (Resolved)"]
    VB --> VM
```

---

## 5. Complete Repository & File Structure

```text
spectro_hackthon/
├── index.html                        # HTML entry point; loads Inter & JetBrains Mono fonts
├── package.json                      # Dependencies and npm scripts (dev, build, server, test)
├── vite.config.ts                    # Vite config; detects host LAN IPv4 (__LAN_HOST__) for QR handoff
├── vitest.config.ts                  # Vitest configuration (jsdom environment + setup file)
├── tsconfig.json                     # Strict TypeScript compiler configuration
├── vercel.json                       # Vercel SPA rewrite rules for production routing
├── render.yaml                       # Render Web Service blueprint (build, start, /health)
├── .env.example                      # Environment variable template (VITE_SYNC_URL, DATABASE_URL)
├── README.md                         # Comprehensive system documentation (this file)
├── ARCHITECTURE.md                   # Deep technical architecture & protocol specification
├── STATE_SCHEMA.md                   # Schema v2 specification, SQL schema, and validation rules
├── TEST_PLAN.md                      # Automated test coverage & manual acceptance checklist
├── BUILD_PLAN.md                     # Engineering milestones and release summary
│
├── server/
│   ├── index.ts                      # Node.js HTTP + WebSocket Yjs relay + optional Postgres persistence
│   └── index.test.ts                 # Integration tests against real WebSocket server (sync & reconnect)
│
└── src/
    ├── main.tsx                      # React 19 root mount
    ├── App.tsx                       # Main workspace orchestrator, UndoManager, epoch tracking, layout
    ├── App.test.tsx                  # UI integration tests (widgets, filters, workflow, notes, QR copy)
    ├── styles.css                    # Design tokens (light/dark themes), 8px grid, responsive CSS
    │
    ├── hooks/
    │   └── useWorkspace.ts           # Y.Doc lifecycle, y-indexeddb hydration, y-websocket, awareness, offline toggle
    │
    ├── model/
    │   ├── schema.ts                 # TypeScript types, constants, runtime validator, v1->v2 migration
    │   ├── schema.test.ts            # Unit tests for schema validation and migration
    │   ├── workspace.ts              # Canonical Y.Doc read/write/init helpers and note-branching DAG
    │   └── workspace.test.ts         # Unit tests for Yjs document mutations and concurrent merges
    │
    ├── utils/
    │   └── fieldConflicts.ts         # Epoch-aware per-field conflict DAG (field-versions-v1)
    │
    ├── test/
    │   └── setup.ts                  # Vitest + Testing Library setup and DOM cleanup
    │
    └── components/
        ├── TopBar.tsx                # Breadcrumbs, sync status pill, awareness chips, offline sim, theme toggle
        ├── StatusBar.tsx             # Bottom persistence & WebSocket connection status bar
        ├── ResumeBanner.tsx          # Hero "Welcome back" restoration card with highlight-pulse navigation
        ├── WorkflowStepper.tsx       # Horizontal Design -> Review -> Complete stepper with Back/Next
        ├── WidgetGrid.tsx            # Animated responsive 12-column widget grid + empty state
        ├── WidgetCard.tsx            # Widget shell with selection ring, toolbar, and kind router
        ├── MetricWidget.tsx          # KPI metric display + validated NumberField/TextField editor
        ├── ChartWidget.tsx           # Recharts AreaChart + period presets + tabular point editor
        ├── TableWidget.tsx           # Sticky-header zebra-striped table with inline cell editing
        ├── FieldConflictBanner.tsx   # Multi-field offline conflict resolution UI
        ├── ConflictPanel.tsx         # Side-by-side Working Notes diff viewer and merge editor
        ├── NotesCard.tsx             # Autosizing note draft + validated live arithmetic scratchpad
        ├── DeviceShare.tsx           # Scannable QR code, copy-link button, and workspace ID switcher
        ├── ActivityTimeline.tsx      # Session audit feed (edits, reconnects, conflict merges)
        ├── Toast.tsx                 # Accessible Framer Motion toast notification stack
        └── ui/
            ├── index.ts              # Barrel export for UI primitives
            ├── Badge.tsx             # Semantic status badges (ok, warn, err, info, neutral)
            ├── Button.tsx            # Accessible button variants (primary, secondary, ghost, danger)
            ├── Card.tsx              # Elevated surface container
            ├── NumberField.tsx       # Decimal input with min/max, letter rejection, currency/percent blur format
            ├── Select.tsx            # Accessible labeled select dropdown
            └── TextField.tsx         # Labeled text input with required validation & character counter
```

---

## 6. Technology Stack & Libraries

| Category | Library / Tool | Version | Purpose |
|---|---|---|---|
| **UI Framework** | `react`, `react-dom` | `^19.3.1` | Component rendering and hooks |
| **Language** | `typescript` | `^7.0.2` | End-to-end type safety |
| **Bundler** | `vite`, `@vitejs/plugin-react` | `^8.4.1` | Fast HMR dev server, LAN IP injection, production bundling |
| **CRDT Engine** | `yjs` | `^13.6.33` | Conflict-free replicated data types & `Y.UndoManager` |
| **Local Storage** | `y-indexeddb` | `^9.0.12` | Browser IndexedDB persistence provider |
| **Network Sync** | `y-websocket`, `y-protocols`, `lib0` | `^3.1.0` | Binary WebSocket sync & ephemeral awareness protocol |
| **Charts** | `recharts` | Installed | Responsive SVG AreaChart with tooltips and gradients |
| **Animations** | `framer-motion` | Installed | Layout transitions & toasts respecting `prefers-reduced-motion` |
| **Icons & QR** | `lucide-react`, `qrcode.react` | Installed | Crisp vector icons & scannable SVG QR codes |
| **Backend** | `ws`, `pg` | `^8.23.1` | Node.js WebSocket relay & PostgreSQL driver |
| **Testing** | `vitest`, `@testing-library/react`, `jsdom` | `^5.1.2` | Unit, integration, and real-server sync tests |

---

## 7. Deep-Dive: How Every Subsystem Works

### 1. Local Hydration Gate (`src/hooks/useWorkspace.ts`)
A common pitfall in local-first apps is rendering default empty state before IndexedDB finishes loading, then accidentally syncing those defaults over a user's saved work. `useWorkspace` solves this by:
1. Opening `IndexeddbPersistence('statesync:<workspaceId>:v1', doc)`.
2. Keeping `localReady = false` (showing a loading screen) until `persistence.on('synced')` fires.
3. Checking `isUnsupportedDocument(doc, workspaceId)` and running `migrateWorkspaceDocument()` if a legacy v1 document is detected.
4. Initializing default workspace data **only** if `doc.getMap('workspace-v1').has('data')` is still false after local hydration.

### 2. Live Presence & Simulated Offline Mode
- **Awareness (`provider.awareness`):** Each client sets `{ label, selectedWidgetId }` in ephemeral awareness state. Connected peers appear as colored device chips in `TopBar.tsx` without writing presence noise into `Y.Doc`.
- **Simulate Offline Toggle:** Calls `provider.disconnect()` / `provider.connect()`, allowing instant demonstration of offline edits, reload recovery, and reconnect convergence without disabling system Wi-Fi.

### 3. Input Validation & Live Calculator
- **`NumberField` (`src/components/ui/NumberField.tsx`):** Uses `inputMode="decimal"`, rejects alphabetic characters (`/[a-zA-Z]/`), enforces `min`/`max` bounds, and formats currency (`$128,430`) or signed percentages (`+12.8%`) on blur. Invalid values show inline red helper text and **are never committed to `Y.Doc`**.
- **Temporary Calculation (`src/components/NotesCard.tsx`):** Restricts input to `0-9 . , + - * × / ÷ ( ) %` and evaluates expressions live using a safe recursive-descent arithmetic parser (zero `eval()` or `Function()`).

### 4. Local-Scoped Undo / Redo (`Y.UndoManager`)
`App.tsx` attaches a `Y.UndoManager` to `doc.getMap('workspace-v1')` filtered to local transaction origins (`workspace-edit`, `widget-edit`, `chart-point-edit`, `table-cell-edit`, `add-widget`, `remove-widget`, `add-chart-point`, `remove-chart-point`, `add-table-row`). Users can undo/redo their own edits without reverting remote collaborators' work.

### 5. Dual-Mode Cloud Relay (`server/index.ts`)
- **Health Endpoint (`GET /health` or `GET /`):** Returns `{ status: "ok", transport: "websocket", durability: "postgres" | "memory-only", rooms: <count> }`.
- **Room Hydration & Debounced Persistence:** When `DATABASE_URL` is provided, the server auto-creates `statesync_rooms (workspace_id TEXT PRIMARY KEY, state BYTEA NOT NULL, summary JSONB, updated_at TIMESTAMPTZ)`. Incoming frames await `room.loaded` so clients never sync against an unhydrated room. Updates are debounced (`1000ms`) and flushed when the last client disconnects or on `SIGINT`/`SIGTERM`.

---

## 8. Getting Started (Local & LAN Development)

### Prerequisites
- **Node.js** v20+ and **npm**

### Installation
```bash
npm install
```

### Running Locally (Two Terminals)
1. **Terminal 1 — Start the WebSocket Sync Server:**
   ```bash
   npm run server
   ```
   Listens on `http://0.0.0.0:1234` (memory-only unless `DATABASE_URL` is set in `.env`).

2. **Terminal 2 — Start the Frontend Dev Server:**
   ```bash
   npm run dev
   ```
   Opens Vite at `http://localhost:5173` and binds `0.0.0.0`.

### Connecting a Phone on the Same Wi-Fi (LAN)
1. Open `http://localhost:5173` on your laptop.
2. Look at the **Continue on another device** card — `vite.config.ts` automatically replaces `localhost` with your laptop's LAN IPv4 address (e.g., `http://192.168.1.42:5173/?workspace=my-dashboard`).
3. Scan the QR code with your phone's camera.
4. Ensure your OS firewall allows inbound TCP connections on ports `5173` and `1234`.

---

## 9. Cloud Deployment Guide (Vercel + Render + Supabase)

### Step 1: Supabase (Managed PostgreSQL)
1. Create a new Supabase project.
2. Open **Connect → Connection String → Session Pooler** (IPv4-compatible for Render).
3. Copy the URI (`postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`). Encode any `@` in the password as `%40`.
4. No manual SQL migration is required; `server/index.ts` initializes `statesync_rooms` automatically.

### Step 2: Render (WebSocket Sync Server)
1. Create a **Web Service** on Render connected to your GitHub repository (or import `render.yaml`).
2. **Root Directory:** *(leave blank)*
3. **Build Command:** `npm install --include=dev`
4. **Start Command:** `npm run server`
5. **Health Check Path:** `/health`
6. **Environment Variable:** `DATABASE_URL` = *(your Supabase Session Pooler URI)*
7. Verify `https://<your-service>.onrender.com/health` returns `"durability":"postgres"`.

### Step 3: Vercel (Frontend SPA)
1. Import the same GitHub repository on Vercel (`vercel.json` handles SPA routing).
2. **Framework Preset:** `Vite` | **Root Directory:** *(leave blank)*
3. **Environment Variable:** `VITE_SYNC_URL` = `wss://<your-service>.onrender.com`
4. Deploy and open your Vercel URL.

---

## 10. Usage & Live Demo Walkthrough

1. **Workspace Restoration:** Open the app, edit a metric, filter, and workflow stage, then reload the tab — the **ResumeBanner** greets you with the exact restored stage and selected widget; clicking **Continue working** scrolls and pulses the active widget.
2. **Cross-Device Live Sync:** Scan the QR code from a second device. Edit **Dashboard name** or add a **Table row** and observe sub-second live updates + device awareness chips.
3. **Offline Survival:** Click **Simulate offline** in the TopBar, edit widgets/notes, and refresh the page — IndexedDB restores all offline work.
4. **Multi-Field Conflict Resolution:** Put both devices offline (**Simulate offline**), edit the same metric value, dashboard title, and working notes to different values on each device, then click **Go online** on both.
   - `FieldConflictBanner` lists every colliding scalar field with **Keep mine**, **Keep theirs**, and **Apply custom**.
   - `ConflictPanel` shows side-by-side note drafts with highlighted word diffs and **Save combined note**.

---

## 11. Testing & Verification

Run the full automated suite and type/build checks:

```bash
npx tsc --noEmit   # TypeScript strict check
npm test           # Vitest suite (4 files, 17 tests)
npm run build      # Production build (tsc -b && vite build)
```

| Test File | Coverage |
|---|---|
| `src/model/schema.test.ts` | Schema v2 validation, boundary checks, v1→v2 migration, corrupt data rejection |
| `src/model/workspace.test.ts` | Workspace init, widget/chart/table CRUD, disjoint merges, note conflict DAG |
| `server/index.test.ts` | Real WebSocket server sync, disconnect, offline mutations, reconnect convergence |
| `src/App.test.tsx` | UI controls, widget add/edit/remove, filters, workflow stepper, clipboard URL, scroll resume |

---

## 12. Troubleshooting & Operational Boundaries

- **Render Free-Tier Cold Starts:** Render free instances spin down after 15 minutes of inactivity; the first WebSocket connection may show `Syncing…` for 20–30 seconds while the server wakes.
- **`password authentication failed for user "postgres"`:** Ensure your `DATABASE_URL` uses the Supabase **Session Pooler** username (`postgres.<project-ref>`) and URL-encodes special characters like `@` (`%40`).
- **Security Scope:** Workspace IDs are unauthenticated room keys intended for demo/non-sensitive workloads. Production multi-tenant deployments should add JWT authentication on WebSocket upgrade and row-level security.
