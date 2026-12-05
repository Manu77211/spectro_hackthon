export const SCHEMA_VERSION = 1 as const;
export const MAX_TITLE_LENGTH = 80;
export const MAX_NOTE_LENGTH = 2_000;
export const MAX_CALCULATION_LENGTH = 300;
export const MAX_FILTER_LENGTH = 80;
export const MAX_WIDGET_DIMENSION = 12;

export type WidgetKind = 'metric' | 'chart' | 'table';
export type WorkflowStage = 'design' | 'review' | 'complete';
export type PanelName = 'widgets' | 'filters' | 'notes' | null;

export interface WidgetState {
  id: string;
  kind: WidgetKind;
  x: number;
  y: number;
  width: number;
  height: number;
  config: Record<string, string | number | boolean>;
}

export interface WorkspaceState {
  schemaVersion: typeof SCHEMA_VERSION;
  workspaceId: string;
  dashboard: { title: string; widgets: WidgetState[] };
  ui: { selectedWidgetId: string | null; openPanel: PanelName; scrollY: number };
  filters: Record<string, string>;
  draft: { note: string; temporaryCalculation: string };
  workflow: { stage: WorkflowStage };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidWorkspaceId(value: string): boolean {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(value);
}

export function validateWorkspace(value: unknown, expectedId: string): value is WorkspaceState {
  if (!isRecord(value) || value.schemaVersion !== SCHEMA_VERSION || value.workspaceId !== expectedId) return false;
  const dashboard = value.dashboard;
  const ui = value.ui;
  const draft = value.draft;
  const workflow = value.workflow;
  if (!isRecord(dashboard) || !isRecord(ui) || !isRecord(draft) || !isRecord(workflow)) return false;
  if (typeof dashboard.title !== 'string' || dashboard.title.length > MAX_TITLE_LENGTH) return false;
  if (!Array.isArray(dashboard.widgets) || !isRecord(value.filters)) return false;
  const ids = new Set<string>();
  for (const widget of dashboard.widgets) {
    if (!isRecord(widget) || typeof widget.id !== 'string' || widget.id.length === 0 || ids.has(widget.id)) return false;
    ids.add(widget.id);
    if (!['metric', 'chart', 'table'].includes(String(widget.kind))) return false;
    for (const field of ['x', 'y'] as const) {
      if (!Number.isInteger(widget[field]) || Number(widget[field]) < 0) return false;
    }
    for (const field of ['width', 'height'] as const) {
      if (!Number.isInteger(widget[field]) || Number(widget[field]) < 1 || Number(widget[field]) > MAX_WIDGET_DIMENSION) return false;
    }
    if (!isRecord(widget.config)) return false;
    if (Object.values(widget.config).some((item) => !['string', 'number', 'boolean'].includes(typeof item))) return false;
  }
  if (ui.selectedWidgetId !== null && (typeof ui.selectedWidgetId !== 'string' || !ids.has(ui.selectedWidgetId))) return false;
  if (ui.openPanel !== null && !['widgets', 'filters', 'notes'].includes(String(ui.openPanel))) return false;
  if (!Number.isFinite(ui.scrollY) || Number(ui.scrollY) < 0) return false;
  if (typeof draft.note !== 'string' || draft.note.length > MAX_NOTE_LENGTH) return false;
  if (typeof draft.temporaryCalculation !== 'string' || draft.temporaryCalculation.length > MAX_CALCULATION_LENGTH) return false;
  if (!['design', 'review', 'complete'].includes(String(workflow.stage))) return false;
  return Object.entries(value.filters).every(([key, filter]) => key.length <= MAX_FILTER_LENGTH && typeof filter === 'string' && filter.length <= MAX_FILTER_LENGTH);
}

export function createDefaultWorkspace(workspaceId: string): WorkspaceState {
  return {
    schemaVersion: SCHEMA_VERSION,
    workspaceId,
    dashboard: {
      title: 'Quarterly growth overview',
      widgets: [
        { id: 'revenue', kind: 'metric', x: 0, y: 0, width: 4, height: 2, config: { label: 'Revenue', value: '$128,430', change: '+12.8%' } },
        { id: 'conversion', kind: 'chart', x: 4, y: 0, width: 8, height: 4, config: { label: 'Conversion trend', period: 'Last 30 days' } },
        { id: 'channels', kind: 'table', x: 0, y: 2, width: 4, height: 3, config: { label: 'Top channels', rows: 4 } },
      ],
    },
    ui: { selectedWidgetId: 'conversion', openPanel: null, scrollY: 0 },
    filters: { period: 'Last 30 days', region: 'All regions' },
    draft: { note: '', temporaryCalculation: '' },
    workflow: { stage: 'design' },
  };
}