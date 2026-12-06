export const SCHEMA_VERSION = 2 as const;
export const LEGACY_SCHEMA_VERSION = 1 as const;
export const MAX_TITLE_LENGTH = 80;
export const MAX_NOTE_LENGTH = 2_000;
export const MAX_CALCULATION_LENGTH = 300;
export const MAX_FILTER_LENGTH = 80;
export const MAX_WIDGET_DIMENSION = 12;
export const MAX_WIDGETS = 24;
export const MAX_CHART_POINTS = 24;
export const MAX_TABLE_ROWS = 50;
export const MAX_TABLE_COLUMNS = 8;

export type WidgetKind = 'metric' | 'chart' | 'table';
export type WorkflowStage = 'design' | 'review' | 'complete';
export type PanelName = 'widgets' | 'filters' | 'notes' | null;

export interface NoteVersion {
  id: string;
  parentIds: string[];
  text: string;
  authorLabel: string;
  createdAt: number;
}

export interface NoteState {
  versions: NoteVersion[];
  currentVersionIds: string[];
  hasConflict: boolean;
}

export interface ChartPoint {
  id: string;
  label: string;
  value: number;
}

export interface TableColumn {
  id: string;
  label: string;
}

export interface TableRow {
  id: string;
  cells: Record<string, string>;
}

export interface WidgetState {
  id: string;
  kind: WidgetKind;
  x: number;
  y: number;
  width: number;
  height: number;
  config: Record<string, string | number | boolean>;
  data: {
    chartPoints?: ChartPoint[];
    tableColumns?: TableColumn[];
    tableRows?: TableRow[];
  };
}

export interface WorkspaceState {
  schemaVersion: typeof SCHEMA_VERSION;
  workspaceId: string;
  dashboard: { title: string; widgets: WidgetState[] };
  ui: { selectedWidgetId: string | null; openPanel: PanelName; scrollY: number };
  filters: Record<string, string>;
  draft: { note: NoteState; temporaryCalculation: string };
  workflow: { stage: WorkflowStage };
}

export interface LegacyWorkspaceStateV1 {
  schemaVersion: typeof LEGACY_SCHEMA_VERSION;
  workspaceId: string;
  dashboard: { title: string; widgets: Array<Omit<WidgetState, 'data'>> };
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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function validNoteState(value: unknown): value is NoteState {
  if (!isRecord(value) || !Array.isArray(value.versions) || !Array.isArray(value.currentVersionIds) || typeof value.hasConflict !== 'boolean') return false;
  const ids = new Set<string>();
  for (const version of value.versions) {
    if (!isRecord(version) || !isNonEmptyString(version.id) || ids.has(version.id)) return false;
    ids.add(version.id);
    if (!Array.isArray(version.parentIds) || !version.parentIds.every(isNonEmptyString)) return false;
    if (typeof version.text !== 'string' || version.text.length > MAX_NOTE_LENGTH) return false;
    if (typeof version.authorLabel !== 'string' || version.authorLabel.length > 40) return false;
    if (!Number.isFinite(version.createdAt) || Number(version.createdAt) < 0) return false;
  }
  if (!value.currentVersionIds.every(isNonEmptyString)) return false;
  if (new Set(value.currentVersionIds).size !== value.currentVersionIds.length) return false;
  if (value.currentVersionIds.some((id) => !ids.has(id))) return false;
  return true;
}

function validWidget(value: unknown, ids: Set<string>): value is WidgetState {
  if (!isRecord(value) || !isNonEmptyString(value.id) || ids.has(value.id)) return false;
  ids.add(value.id);
  if (!['metric', 'chart', 'table'].includes(String(value.kind))) return false;
  for (const field of ['x', 'y'] as const) if (!Number.isInteger(value[field]) || Number(value[field]) < 0) return false;
  for (const field of ['width', 'height'] as const) {
    if (!Number.isInteger(value[field]) || Number(value[field]) < 1 || Number(value[field]) > MAX_WIDGET_DIMENSION) return false;
  }
  if (!isRecord(value.config) || Object.values(value.config).some((item) => !['string', 'number', 'boolean'].includes(typeof item))) return false;
  if (!isRecord(value.data)) return false;

  if (value.kind === 'chart') {
    if (!Array.isArray(value.data.chartPoints) || value.data.chartPoints.length < 2 || value.data.chartPoints.length > MAX_CHART_POINTS) return false;
    const pointIds = new Set<string>();
    for (const point of value.data.chartPoints) {
      if (!isRecord(point) || !isNonEmptyString(point.id) || pointIds.has(point.id) || typeof point.label !== 'string' || point.label.length > 20 || !Number.isFinite(point.value)) return false;
      pointIds.add(point.id);
    }
  }
  if (value.kind === 'table') {
    if (!Array.isArray(value.data.tableColumns) || value.data.tableColumns.length < 1 || value.data.tableColumns.length > MAX_TABLE_COLUMNS) return false;
    if (!Array.isArray(value.data.tableRows) || value.data.tableRows.length > MAX_TABLE_ROWS) return false;
    const columnIds = new Set<string>();
    for (const column of value.data.tableColumns) {
      if (!isRecord(column) || !isNonEmptyString(column.id) || columnIds.has(column.id) || typeof column.label !== 'string' || column.label.length > 40) return false;
      columnIds.add(column.id);
    }
    const rowIds = new Set<string>();
    for (const row of value.data.tableRows) {
      if (!isRecord(row) || !isNonEmptyString(row.id) || rowIds.has(row.id) || !isRecord(row.cells)) return false;
      rowIds.add(row.id);
      if (Object.entries(row.cells).some(([key, cell]) => !columnIds.has(key) || typeof cell !== 'string' || cell.length > 120)) return false;
    }
  }
  return true;
}

export function validateWorkspace(value: unknown, expectedId: string): value is WorkspaceState {
  if (!isRecord(value) || value.schemaVersion !== SCHEMA_VERSION || value.workspaceId !== expectedId || !isValidWorkspaceId(expectedId)) return false;
  const dashboard = value.dashboard;
  const ui = value.ui;
  const draft = value.draft;
  const workflow = value.workflow;
  if (!isRecord(dashboard) || !isRecord(ui) || !isRecord(draft) || !isRecord(workflow)) return false;
  if (typeof dashboard.title !== 'string' || dashboard.title.length > MAX_TITLE_LENGTH) return false;
  if (!Array.isArray(dashboard.widgets) || dashboard.widgets.length > MAX_WIDGETS || !isRecord(value.filters)) return false;
  const widgetIds = new Set<string>();
  if (!dashboard.widgets.every((widget) => validWidget(widget, widgetIds))) return false;
  if (ui.selectedWidgetId !== null && (typeof ui.selectedWidgetId !== 'string' || !widgetIds.has(ui.selectedWidgetId))) return false;
  if (ui.openPanel !== null && !['widgets', 'filters', 'notes'].includes(String(ui.openPanel))) return false;
  if (!Number.isFinite(ui.scrollY) || Number(ui.scrollY) < 0) return false;
  if (!validNoteState(draft.note)) return false;
  if (draft.note.hasConflict !== (draft.note.currentVersionIds.length > 1)) return false;
  if (typeof draft.temporaryCalculation !== 'string' || draft.temporaryCalculation.length > MAX_CALCULATION_LENGTH) return false;
  if (!['design', 'review', 'complete'].includes(String(workflow.stage))) return false;
  return Object.entries(value.filters).every(([key, filter]) => key.length <= MAX_FILTER_LENGTH && typeof filter === 'string' && filter.length <= MAX_FILTER_LENGTH);
}

export function migrateLegacyWorkspace(value: unknown, expectedId: string): WorkspaceState | null {
  if (!isRecord(value) || value.schemaVersion !== LEGACY_SCHEMA_VERSION || value.workspaceId !== expectedId) return null;
  if (!isRecord(value.draft) || typeof value.draft.note !== 'string' || !isRecord(value.dashboard) || !Array.isArray(value.dashboard.widgets)) return null;

  const defaults = createDefaultWorkspace(expectedId);
  const legacyWidgets = value.dashboard.widgets;
  const widgets: WidgetState[] = [];
  for (const oldWidget of legacyWidgets) {
    if (!isRecord(oldWidget) || !isNonEmptyString(oldWidget.id) || !['metric', 'chart', 'table'].includes(String(oldWidget.kind))) return null;
    const base = {
      id: oldWidget.id,
      kind: oldWidget.kind as WidgetKind,
      x: Number(oldWidget.x), y: Number(oldWidget.y), width: Number(oldWidget.width), height: Number(oldWidget.height),
      config: isRecord(oldWidget.config) ? oldWidget.config as Record<string, string | number | boolean> : {},
      data: { ...(oldWidget.kind === 'chart' ? { chartPoints: defaults.dashboard.widgets.find((item) => item.id === 'conversion')!.data.chartPoints } : {}), ...(oldWidget.kind === 'table' ? { tableColumns: defaults.dashboard.widgets.find((item) => item.id === 'channels')!.data.tableColumns, tableRows: defaults.dashboard.widgets.find((item) => item.id === 'channels')!.data.tableRows } : {}) },
    } satisfies WidgetState;
    widgets.push(base);
  }

  const legacyNote = value.draft.note;
  const noteId = `legacy-${expectedId}`;
  const migrated: WorkspaceState = {
    schemaVersion: SCHEMA_VERSION,
    workspaceId: expectedId,
    dashboard: {
      title: typeof value.dashboard.title === 'string' ? value.dashboard.title : defaults.dashboard.title,
      widgets,
    },
    ui: isRecord(value.ui) ? {
      selectedWidgetId: typeof value.ui.selectedWidgetId === 'string' ? value.ui.selectedWidgetId : null,
      openPanel: value.ui.openPanel === 'filters' || value.ui.openPanel === 'widgets' || value.ui.openPanel === 'notes' ? value.ui.openPanel : null,
      scrollY: Number.isFinite(value.ui.scrollY) ? Number(value.ui.scrollY) : 0,
    } : defaults.ui,
    filters: isRecord(value.filters) ? Object.fromEntries(Object.entries(value.filters).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : defaults.filters,
    draft: {
      note: { versions: [{ id: noteId, parentIds: [], text: legacyNote, authorLabel: 'Migrated local draft', createdAt: Date.now() }], currentVersionIds: [noteId], hasConflict: false },
      temporaryCalculation: typeof value.draft.temporaryCalculation === 'string' ? value.draft.temporaryCalculation : '',
    },
    workflow: isRecord(value.workflow) && ['design', 'review', 'complete'].includes(String(value.workflow.stage)) ? { stage: value.workflow.stage as WorkflowStage } : defaults.workflow,
  };
  return validateWorkspace(migrated, expectedId) ? migrated : null;
}

function defaultChartPoints(): ChartPoint[] {
  return [
    { id: 'jan', label: 'Jan', value: 5200 }, { id: 'feb', label: 'Feb', value: 6800 },
    { id: 'mar', label: 'Mar', value: 6400 }, { id: 'apr', label: 'Apr', value: 9200 },
    { id: 'may', label: 'May', value: 10400 }, { id: 'jun', label: 'Jun', value: 12800 },
  ];
}

function defaultTableData(): { tableColumns: TableColumn[]; tableRows: TableRow[] } {
  const tableColumns = [{ id: 'channel', label: 'Channel' }, { id: 'visitors', label: 'Visitors' }, { id: 'conversion', label: 'Conversion' }];
  return { tableColumns, tableRows: [
    { id: 'search', cells: { channel: 'Search', visitors: '12,420', conversion: '4.8%' } },
    { id: 'direct', cells: { channel: 'Direct', visitors: '8,230', conversion: '3.2%' } },
    { id: 'referral', cells: { channel: 'Referral', visitors: '5,120', conversion: '2.7%' } },
    { id: 'social', cells: { channel: 'Social', visitors: '3,840', conversion: '1.9%' } },
  ] };
}

export function createDefaultWorkspace(workspaceId: string): WorkspaceState {
  const tableData = defaultTableData();
  return {
    schemaVersion: SCHEMA_VERSION,
    workspaceId,
    dashboard: {
      title: 'Quarterly growth overview',
      widgets: [
        { id: 'revenue', kind: 'metric', x: 0, y: 0, width: 4, height: 2, config: { label: 'Revenue', value: '$128,430', change: '+12.8%' }, data: {} },
        { id: 'conversion', kind: 'chart', x: 4, y: 0, width: 8, height: 4, config: { label: 'Monthly revenue', period: 'Sample data · Jan–Jun' }, data: { chartPoints: defaultChartPoints() } },
        { id: 'channels', kind: 'table', x: 0, y: 2, width: 4, height: 3, config: { label: 'Top channels', rows: 4 }, data: tableData },
      ],
    },
    ui: { selectedWidgetId: 'conversion', openPanel: null, scrollY: 0 },
    filters: { period: 'Last 30 days', region: 'All regions' },
    draft: { note: { versions: [{ id: 'initial-note', parentIds: [], text: '', authorLabel: 'Starting note', createdAt: 0 }], currentVersionIds: ['initial-note'], hasConflict: false }, temporaryCalculation: '' },
    workflow: { stage: 'design' },
  };
}

export function createWidget(kind: WidgetKind, label?: string): WidgetState {
  const id = `widget-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`;
  const cleanLabel = label?.trim().slice(0, 60) || `New ${kind}`;
  if (kind === 'chart') return { id, kind, x: 0, y: 0, width: 8, height: 4, config: { label: cleanLabel, period: 'Add your data points' }, data: { chartPoints: [{ id: `${id}-point-1`, label: 'A', value: 10 }, { id: `${id}-point-2`, label: 'B', value: 20 }] } };
  if (kind === 'table') {
    const columns = [{ id: `${id}-name`, label: 'Name' }, { id: `${id}-value`, label: 'Value' }];
    return { id, kind, x: 0, y: 0, width: 8, height: 3, config: { label: cleanLabel }, data: { tableColumns: columns, tableRows: [{ id: `${id}-row-1`, cells: { [columns[0].id]: 'Example', [columns[1].id]: 'Edit me' } }] } };
  }
  return { id, kind, x: 0, y: 0, width: 4, height: 2, config: { label: cleanLabel, value: '0', change: 'Edit value' }, data: {} };
}