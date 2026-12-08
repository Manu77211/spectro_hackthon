# Architecture

## 1. System Topology

StateSync Web is a **local-first, CRDT-backed collaborative web application**. Each client maintains an authoritative `Y.Doc` replica in browser IndexedDB (`y-indexeddb`) and synchronizes incremental binary state deltas over WebSockets (`y-websocket`) through a Node.js relay server backed by optional PostgreSQL persistence (`pg`).

```mermaid
flowchart TB
    subgraph Client["Browser Client (React 19 + TypeScript)"]
        UI["UI Layer (Widgets, Stepper, Notes, Conflict Panels)"]
        Valid["Input Validation (NumberField, Math Parser)"]
        Hook["useWorkspace Hook + Y.UndoManager"]
        YDoc["Y.Doc (workspace-v1 + field-versions-v1)"]
        IDB[("IndexedDB (y-indexeddb)")]
        WSClient["WebsocketProvider (y-websocket)"]

        UI --> Valid --> Hook
        Hook <--> YDoc
        YDoc <--> IDB
        YDoc <--> WSClient
    end

    subgraph Server["Node.js Sync Server (server/index.ts)"]
        HTTP["HTTP Health Endpoint (/health)"]
        WSS["WebSocketServer (ws)"]
        RoomMgr["Room Manager (Y.Doc + Awareness per room)"]
        Debouncer["Debounced Save Scheduler (1000ms)"]

        WSS <--> RoomMgr
        RoomMgr --> Debouncer
    end

    subgraph CloudDB["PostgreSQL (Supabase)"]
        Table[("statesync_rooms (workspace_id, state BYTEA, summary JSONB)")]
    end

    WSClient <-->|"Binary Sync & Awareness Frames"| WSS
    Debouncer <-->|"UPSERT / Hydrate"| Table
```

---

## 2. Document Model & Shared Types (`Y.Doc`)

Each workspace room (`^[a-zA-Z0-9_-]{1,64}$`) maps to a single `Y.Doc` containing two independent top-level `Y.Map` roots:

1. **`workspace-v1`** (`src/model/workspace.ts`):
   - `data`: Nested `Y.Map` / `Y.Array` structure validated against `SCHEMA_VERSION = 2`.
   - `note-version:<id>`: Branching `Y.Map` nodes storing `id`, `parentIds`, `text` (`Y.Text`), `authorLabel`, and `createdAt` for Working Notes.
2. **`field-versions-v1`** (`src/utils/fieldConflicts.ts`):
   - Flat `Y.Map` of `FieldVersion` records keyed by unique version ID, enabling per-field conflict detection without altering `workspace-v1` schema validation.

---

## 3. Lifecycle & Synchronization Flow

```mermaid
sequenceDiagram
    autonumber
    participant UI as React UI
    participant Hook as useWorkspace
    participant IDB as y-indexeddb
    participant WS as y-websocket
    participant S as Node.js Relay
    participant PG as PostgreSQL

    UI->>Hook: Mount workspaceId
    Hook->>IDB: Open statesync:<id>:v1
    Hook->>WS: Connect to VITE_SYNC_URL or ws://host:1234
    IDB-->>Hook: Emit 'synced' (localReady = true)
    alt Document is empty locally
        Hook->>Hook: initializeWorkspace() once
    else Document exists locally
        Hook->>UI: Render restored operational state
    end

    WS->>S: Sync Step 1 (State Vector)
    S->>PG: Load room state (if DATABASE_URL set)
    PG-->>S: Binary Yjs state -> Y.applyUpdate
    S-->>WS: Sync Step 2 (Missing updates)
    WS-->>UI: Re-render converged state
```

### Hydration & Initialization Safety
- **No Premature Overwrite:** `App.tsx` renders a loading screen until `session.localReady === true` (`persistence.synced`). This guarantees default values are never written before IndexedDB finishes hydrating.
- **Idempotent Initialization:** `initializeWorkspace()` checks `doc.getMap('workspace-v1').has('data')` inside a single `Y.Doc` transaction so concurrent first-time clients do not overwrite each other.

---

## 4. Dual-DAG Conflict Detection Engine

### Why Standard `Y.Map` LWW Is Insufficient
In Yjs, concurrent `map.set(key, value)` operations from two offline clients resolve deterministically using `doc.clientID`. While this guarantees replica convergence, it silently discards one device's offline edit without user visibility.

### Layer A: Working Notes DAG (`note-version:*`)
- Every offline edit branch creates a `note-version:<id>` entry referencing its ancestor in `parentIds`.
- `noteLeaves(versions)` computes all nodes not referenced in any other node's `parentIds`.
- When `leaves.length > 1`, `hasConflict` becomes `true`, triggering `ConflictPanel` with LCS word-level diff highlighting (**Keep mine**, **Keep theirs**, **Save combined note**).
- Upon resolution, `resolveNoteConflict()` creates a merge node whose `parentIds` include all active leaves, and `App.tsx` synchronizes `noteBranchId` across all connected clients.

### Layer B: Epoch-Aware Per-Field DAG (`field-versions-v1`)
- `App.tsx` tracks `editEpochRef`, incrementing on every connection state change, offline simulation toggle, workspace switch, and conflict resolution.
- `recordFieldEdit(doc, fieldKey, fieldLabel, value, currentEpoch)` updates an existing leaf in-place **only** when:
  `leaves.length === 1 && leaves[0].deviceId === deviceId && leaves[0].epoch === currentEpoch`.
- Otherwise, a new `FieldVersion` node is created with `parentIds: leaves.map(l => l.id)`.
- On reconnect, `readFieldConflicts(doc)` identifies any `fieldKey` with `> 1` leaves having distinct values and surfaces `FieldConflictBanner` (**Keep mine**, **Keep theirs**, **Apply custom**).

---

## 5. Wire Protocol & Server Persistence (`server/index.ts`)

| Frame Type | ID | Direction | Purpose |
|---|---|---|---|
| `MESSAGE_SYNC` | `0` | Bidirectional | Yjs Sync Step 1, Sync Step 2, and incremental document updates |
| `MESSAGE_AWARENESS` | `1` | Bidirectional | Ephemeral peer presence (`label`, `selectedWidgetId`) |
| `MESSAGE_QUERY_AWARENESS` | `3` | Client → Server | Request current awareness states on join |

### Dual-Mode Persistence
- **Memory-Only Mode (`DATABASE_URL` unset):** Zero external dependencies; rooms live in an in-memory `Map<string, Room>`.
- **PostgreSQL Mode (`DATABASE_URL` set):**
  - On startup, initializes `statesync_rooms` (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS summary JSONB`).
  - Room message handlers `await room.loaded` before reading/writing `room.doc`.
  - Document updates (`origin !== 'db-hydrate'`) trigger a `1000ms` debounced `UPSERT` storing `Y.encodeStateAsUpdate(doc)` (`BYTEA`) and extracted metadata (`title`, `stage`, `widgetCount`, `bytes`) in `summary` (`JSONB`).
  - Graceful shutdown (`SIGINT` / `SIGTERM`) flushes all pending room timers and closes the `pg.Pool`.
