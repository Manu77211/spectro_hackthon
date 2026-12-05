# Workspace State Schema

## Purpose

This document defines the planned bounded state for the StateSync dashboard-editor demo and how it should be checked. It is a design contract, not an implemented schema. The Yjs document is the collaborative source of truth; application boundaries should validate and normalize inputs before writing them.

## Planned logical model

```ts
type WorkspaceState = {
  schemaVersion: 1;
  workspaceId: string;
  dashboard: {
    title: string;
    widgets: Array<{
      id: string;
      kind: "metric" | "chart" | "table";
      x: number;
      y: number;
      width: number;
      height: number;
      config: Record<string, string | number | boolean>;
    }>;
  };
  ui: {
    selectedWidgetId: string | null;
    openPanel: "widgets" | "filters" | "notes" | null;
    scrollY: number;
  };
  filters: Record<string, string>;
  draft: {
    note: string;
    temporaryCalculation: string;
  };
  workflow: {
    stage: "design" | "review" | "complete";
  };
};
```

The final Yjs representation may use a `Y.Map` for maps and a `Y.Array` for widgets. Implementation must consistently initialize and update those shared types; blindly inserting a plain nested object and later treating it as a Yjs shared type is invalid. The initial implementation should define one canonical initialization function and typed read/write helpers.

## Field intent and scope

- `schemaVersion`: document shape version. Start with `1`; unknown versions must fail safely with a visible error instead of silently overwriting data.
- `workspaceId`: room/workspace identity; verify it matches the room being opened.
- `dashboard`: small editable dashboard model. Widget kinds/config are intentionally constrained.
- `ui`: representative navigation/selection state to prove restoration. Browser-specific ephemeral state (focus, open menus, viewport dimensions) is not promised.
- `filters`: string key/value filter selections.
- `draft`: unsaved user work; keep this in the shared document so it survives reload and can sync.
- `workflow.stage`: unfinished workflow progress.
- **Not in scope:** authentication or authoritative permissions, arbitrary application databases, action queues, arbitrary code, or a full audit/history log.

## Validation and normalization rules

At input/write boundaries and when reading restored state:

1. Require `schemaVersion === 1` and a workspace ID matching the requested room.
2. Enforce maximum title, note, calculation, and filter string lengths to avoid unbounded demo data.
3. Require widget IDs to be non-empty and unique; accept only the listed widget kinds.
4. Require coordinates to be finite non-negative integers; constrain width/height to positive integers and a documented maximum.
5. Ensure `selectedWidgetId` is null or refers to an existing widget.
6. Accept only the enumerated panel and workflow-stage values; constrain `scrollY` to a finite non-negative number.
7. Treat malformed/unsupported persisted data as a recoverable error. Do not automatically replace it with a blank workspace without warning or user confirmation.

The implementation should use TypeScript types plus a runtime validator (a small explicit validator or an already-installed schema library). No validation dependency is assumed at planning time. Avoid claiming compile-time types validate untrusted persisted/network data.

## Yjs mapping and merge notes

Use stable widget IDs. Keep document initialization deterministic and idempotent so two clients do not continually rewrite different defaults. Shared fields that users can edit independently should be updated narrowly rather than replacing the entire document. Yjs resolves concurrent changes to shared types; the UI must not claim attribution or semantic conflict resolution that the schema does not record.

## Evolution

Increment `schemaVersion` when changing the persisted logical shape. Define an explicit migration or a safe incompatibility message before loading older documents. Do not rely on TypeScript types to migrate IndexedDB or server-held data automatically. For the hackathon, schema version 1 is the target; migration tooling is out of scope unless the shape changes during development.