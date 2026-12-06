# Architecture

## System Overview

StateSync Web is an **offline-first, CRDT-backed workspace platform** designed to capture and restore complete operational state across devices, reloads, and network interruptions.

```text
Device A (Laptop)                          Device B (Phone / Tablet)
  React UI                                   React UI
     │                                          │
     ├──► Y.Doc (workspace-v1 + field-versions-v1)
     │       ├── y-indexeddb (local persistence)
     │       └── y-websocket provider ◄─────── WebSocket (port 1234) ───────► y-websocket provider
                                                      │
                                         Node.js Yjs Relay Server
```

---

## Data & Synchronization Layers

### 1. Shared Yjs Document (`Y.Doc`)
Each workspace room maps to a single `Y.Doc` containing two top-level shared maps:
- **`workspace-v1`**: Holds the validated schema-v2 workspace state (`dashboard`, `ui`, `filters`, `draft.temporaryCalculation`, `workflow.stage`) plus branching `note-version:<id>` entries for **Working notes**.
- **`field-versions-v1`**: Holds a per-field version DAG (`FieldVersion` entries keyed by version ID with `parentIds`, `fieldKey`, `fieldLabel`, `value`, `authorLabel`, `deviceId`, and `createdAt`).

### 2. Local Persistence (`y-indexeddb`)
- Every browser profile persists its `Y.Doc` updates under `statesync:<workspaceId>:v1`.
- On page load, rendering of the editor is gated until `persistence.synced` fires, preventing blank defaults from overwriting restored local state.

### 3. Live Network Relay (`y-websocket` + `server/index.ts`)
- When connected, `WebsocketProvider` exchanges incremental Yjs state vectors and updates with peers in the same room.
- Disjoint edits (e.g., editing a widget on Device A while changing workflow stage on Device B) converge automatically without conflict.

---

## Conflict Detection & Resolution Mechanics

Standard Yjs `Y.Map.set()` operations resolve concurrent writes to the same scalar key deterministically (by `doc.clientID`), which would silently discard one device's offline edit. StateSync solves this in two layers:

1. **Working Notes Branching DAG (`src/model/workspace.ts`):**
   - Each device edits its own `note-version:<id>` branch (`Y.Text`) referencing `parentIds`.
   - When two devices edit notes offline and reconnect, `noteLeaves()` detects `> 1` leaf versions (`hasConflict = true`).
   - `ConflictPanel` displays both drafts side-by-side with word-level diff highlighting and offers **Keep mine**, **Keep theirs**, or **Save combined note** (which creates a merge node whose `parentIds` point to both leaves, converging both devices onto the single resolved branch).

2. **Per-Field Version DAG (`src/utils/fieldConflicts.ts`):**
   - Every edit to a shared scalar field (`dashboard.title`, `draft.temporaryCalculation`, `workflow.stage`, filters, widget configs, chart points, table cells) calls `recordFieldEdit()`.
   - While online or editing sequentially, a device's edits update or extend the single leaf cleanly.
   - If **both devices go offline** (or the server is stopped) and both edit the **same field** to different values, each device creates a competing leaf with the same `parentIds`.
   - On reconnect, `readFieldConflicts(doc)` detects `> 1` leaves with distinct values and renders `FieldConflictBanner`, letting the user choose **Keep mine**, **Keep theirs**, or **Apply custom**. Resolving creates a merge version referencing all competing leaves and writes the chosen value into `workspace-v1`.

---

## Input Validation & UI Architecture

- **Validated Primitives (`src/components/ui/`):** `NumberField` and the `Temporary calculation` input validate characters before committing to `Y.Doc`, preventing invalid strings (such as letters in numeric/math fields) from entering shared state.
- **LAN QR Handoff (`vite.config.ts`, `DeviceShare.tsx`):** At build/dev startup, Vite injects `__LAN_HOST__` from `os.networkInterfaces()`. When accessed via `localhost`, the share URL and QR code automatically rewrite `localhost` to the host's LAN IPv4 address so mobile devices can join immediately.

---

## Operational Boundaries

- **Server durability:** `server/index.ts` is a memory-only relay; restarting the server clears in-memory room state, though connected clients re-sync from their local IndexedDB replicas.
- **Authorization:** Workspace IDs are unauthenticated room identifiers intended for non-sensitive demo workloads.
