# Workspace State Schema & Data Contract

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    WORKSPACE_STATE ||--o{ WIDGET_STATE : contains
    WORKSPACE_STATE ||--|| NOTE_STATE : has
    NOTE_STATE ||--|{ NOTE_VERSION : tracks
    WIDGET_STATE ||--o{ CHART_POINT : "chartPoints (if chart)"
    WIDGET_STATE ||--o{ TABLE_COLUMN : "tableColumns (if table)"
    WIDGET_STATE ||--o{ TABLE_ROW : "tableRows (if table)"
    FIELD_VERSIONS_MAP ||--o{ FIELD_VERSION : "per-field DAG"
    STATESYNC_ROOMS ||--|| WORKSPACE_STATE : "persists binary state"
```

---

## 2. Logical Schema (`SCHEMA_VERSION = 2`)

Defined in `src/model/schema.ts`:

```ts
export interface WorkspaceState {
  schemaVersion: 2;
  workspaceId: string;
  dashboard: {
    title: string;
    widgets: WidgetState[];
  };
  ui: {
    selectedWidgetId: string | null;
    openPanel: 'widgets' | 'filters' | 'notes' | null;
    scrollY: number;
  };
  filters: Record<string, string>;
  draft: {
    note: NoteState;
    temporaryCalculation: string;
  };
  workflow: {
    stage: 'design' | 'review' | 'complete';
  };
}
```

### Widget Structure
- **`metric`**: Stores `config.label`, `config.value`, `config.change`.
- **`chart`**: Stores `config.label`, `config.period`, and `data.chartPoints` (`{ id, label, value }[]`).
- **`table`**: Stores `config.label`, `data.tableColumns` (`{ id, label }[]`), and `data.tableRows` (`{ id, cells: Record<string, string> }[]`).

---

## 3. Auxiliary Schemas

### Per-Field Conflict Version (`field-versions-v1`)
```ts
export interface FieldVersion {
  id: string;
  parentIds: string[];
  fieldKey: string;      // e.g. "path:dashboard.title", "widget-config:revenue:value"
  fieldLabel: string;    // Human-readable label shown in FieldConflictBanner
  value: string;
  authorLabel: string;
  deviceId: string;
  createdAt: number;
  epoch?: number;
}
```

### PostgreSQL Table (`statesync_rooms`)
```sql
CREATE TABLE IF NOT EXISTS statesync_rooms (
  workspace_id TEXT PRIMARY KEY,
  state        BYTEA NOT NULL,
  summary      JSONB,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 4. Runtime Validation Rules & Bounds

`validateWorkspace(value, expectedId)` enforces all constraints at read/write boundaries:

| Field | Constraint |
|---|---|
| `workspaceId` | `^[a-zA-Z0-9_-]{1,64}$`, must match active room |
| `schemaVersion` | Must equal `2` (v1 documents auto-migrate via `migrateLegacyWorkspace`) |
| `dashboard.title` | String, max `80` chars |
| `dashboard.widgets` | Max `24` widgets; unique IDs; `x, y >= 0`; `1 <= width, height <= 12` |
| `chartPoints` | `2–24` points; label max `20` chars; finite `value` |
| `tableColumns` / `tableRows` | `1–8` columns (label max `40`); `0–50` rows; cell value max `120` chars |
| `draft.note.versions` | Text max `2,000` chars; `hasConflict === (currentVersionIds.length > 1)` |
| `draft.temporaryCalculation` | Max `300` chars; UI restricts to `0-9 . , + - * × / ÷ ( ) %` |
| `filters` | Key and value max `80` chars each |
| `ui.selectedWidgetId` | `null` or must reference an existing widget ID |
