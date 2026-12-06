# UI Redesign Summary (`CHANGES_UI.md`)

## Overview
Redesigned the presentation layer of **StateSync** into a responsive, accessible SaaS workspace UI while keeping the Yjs sync layer, data model, server, and `useWorkspace` hook API intact.

## Files Added / Modified
- `index.html` — Added `Inter` and `JetBrains Mono` Google Fonts.
- `src/styles.css` — Added design tokens (light + dark theme CSS variables, 8px spacing scale, shadows, radii), responsive layout rules (1440px, 768px, 390px), and `prefers-reduced-motion` support.
- `src/components/ui/` — Added reusable accessible primitives: `Button.tsx`, `Badge.tsx`, `Card.tsx`, `TextField.tsx`, `NumberField.tsx` (with `inputMode="decimal"`, min/max, currency/percent formatting, and letter rejection), `Select.tsx`, `index.ts`.
- `src/components/TopBar.tsx` — Workspace breadcrumbs, live sync status pill (`Online & synced`, `Offline – saved on this device`, `Syncing…`, `Conflict needs review`), observed device chips, browser online indicator, and light/dark theme toggle.
- `src/components/StatusBar.tsx` — Updated status indicators for local IndexedDB readiness and WebSocket sync state.
- `src/components/Toast.tsx` — Animated toast stack (`framer-motion`) for reconnect, copy link, and conflict merge notifications.
- `src/components/ResumeBanner.tsx` — Hero restoration card with workflow stage, selected widget, conflict badge, and highlight-pulse "Continue working" action.
- `src/components/WorkflowStepper.tsx` — Horizontal `Design → Review → Complete` stepper with Back/Next controls.
- `src/components/MetricWidget.tsx` — Large KPI display with trend badge and expandable validated editor.
- `src/components/ChartWidget.tsx` — Recharts `AreaChart` with segmented period selector (`7D`, `30D`, `90D`, `YTD`) and tabular point editor.
- `src/components/TableWidget.tsx` — Aligned, sticky-header zebra table with inline cell editing and row addition.
- `src/components/WidgetCard.tsx` & `src/components/WidgetGrid.tsx` — Selection ring, toolbar, animated grid, and empty state.
- `src/components/ConflictPanel.tsx` — Side-by-side "This device" vs "Other device" comparison with word-level diff highlighting, `Keep mine`, `Keep theirs`, and `Save combined note`.
- `src/components/NotesCard.tsx` — Autosizing working notes editor, character counter, sync badge, and live arithmetic preview for `Temporary calculation`.
- `src/components/ActivityTimeline.tsx` — Session activity feed for edits, reconnects, and merges.
- `src/components/DeviceShare.tsx` — Scannable QR code (`qrcode.react`), copy link button, and workspace ID switcher.
- `src/App.tsx` — Integrated all components and fixed note-branch state synchronization so resolving a note conflict on one device immediately updates the active branch on other connected devices.

## Untouched Core Files
- `server/index.ts`, `src/model/schema.ts`, `src/model/workspace.ts`, `src/hooks/useWorkspace.ts`, and all `*.test.ts(x)` files were not modified.
