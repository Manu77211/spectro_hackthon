# Test & Verification Plan

## 1. Automated Test Architecture

All automated tests run via **Vitest** (`npm test`) across four layers:

```mermaid
flowchart LR
    Unit["Unit Tests: schema.test.ts (4) & workspace.test.ts (6)"] --> Server["Server Integration: server/index.test.ts (3)"]
    Server --> UI["UI Control Tests: src/App.test.tsx (4)"]
    UI --> Build["Typecheck & Bundle: tsc --noEmit & vite build"]
```

| Test Suite | Target | Verified Behaviors |
|---|---|---|
| `src/model/schema.test.ts` | Schema validator & migration | Rejects invalid IDs/bounds/versions; validates schema v2; migrates legacy v1 workspaces safely |
| `src/model/workspace.test.ts` | Yjs document operations | Idempotent init; widget/chart/table CRUD; disjoint concurrent merges; note branching & conflict resolution |
| `server/index.test.ts` | Real Node.js WebSocket server | Live bidirectional room sync; client disconnect + offline mutations + reconnect convergence |
| `src/App.test.tsx` | React UI & accessibility | Widget add/edit/remove without invalid selection; filter/workflow/note persistence; clipboard URL; resume scroll |

### Running Verification
```bash
npx tsc --noEmit   # Strict TypeScript check (0 errors)
npm test           # Run all 4 Vitest suites (17 tests)
npm run build      # Compile TypeScript and build production Vite bundle
```

---

## 2. End-to-End Manual Acceptance Matrix

| ID | Scenario | Procedure | Expected Result |
|---|---|---|---|
| **S1** | Local Reload Recovery | Edit metric, filter, and workflow stage; reload browser | State restores from IndexedDB after `localReady` without flashing defaults |
| **S2** | Cross-Device QR Handoff | Scan QR code on phone from desktop session | Phone opens workspace URL; TopBar shows both device awareness chips |
| **S3** | Live Bidirectional Sync | Edit Dashboard Title on laptop; change Workflow Stage on phone | Updates appear live on both devices |
| **S4** | Offline Continuity | Click **Simulate offline** on laptop, edit fields, refresh tab | Edits persist locally in IndexedDB; phone does not receive them until reconnect |
| **S5** | Multi-Field Offline Conflict | Put both devices offline; edit same 2+ fields and Working Notes on both; click **Go online** | `FieldConflictBanner` shows all colliding fields; `ConflictPanel` shows note diff; resolving converges both devices |
| **S6** | Input Validation | Type letters into Metric Value or Temporary Calculation | Inline red error prevents invalid commit to `Y.Doc` |
| **S7** | Cloud DB Durability | Verify `GET /health` reports `"durability":"postgres"`, restart Render, open room in incognito | Room state hydrates intact from Supabase `statesync_rooms` |
