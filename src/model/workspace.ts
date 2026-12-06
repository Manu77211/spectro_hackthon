import * as Y from 'yjs';
import { createDefaultWorkspace, createWidget, isRecord, migrateLegacyWorkspace, SCHEMA_VERSION, validateWorkspace, type ChartPoint, type NoteVersion, type TableRow, type WidgetKind, type WorkspaceState, type WidgetState } from './schema';

export const ROOT_KEY = 'workspace-v1';
const DATA_KEY = 'data';
const NOTE_BRANCH_PREFIX = 'note-version:';

function toPlain(value: unknown): unknown {
  if (value instanceof Y.Text) return value.toString();
  if (value instanceof Y.Map) return Object.fromEntries([...value.entries()].map(([key, item]) => [key, toPlain(item)]));
  if (value instanceof Y.Array) return value.toArray().map(toPlain);
  return value;
}

function asMap(value: unknown): Y.Map<unknown> | null {
  return value instanceof Y.Map ? value : null;
}

function setMapValue(map: Y.Map<unknown>, key: string, value: unknown): void {
  if (Array.isArray(value)) {
    const array = new Y.Array<unknown>();
    map.set(key, array);
    for (const item of value) pushArrayValue(array, item);
    return;
  }
  if (isRecord(value)) {
    const child = new Y.Map<unknown>();
    map.set(key, child);
    for (const [childKey, childValue] of Object.entries(value)) setMapValue(child, childKey, childValue);
    return;
  }
  map.set(key, value);
}

function pushArrayValue(array: Y.Array<unknown>, value: unknown): void {
  if (Array.isArray(value)) {
    const child = new Y.Array<unknown>();
    array.push([child]);
    for (const item of value) pushArrayValue(child, item);
    return;
  }
  if (isRecord(value)) {
    const child = new Y.Map<unknown>();
    array.push([child]);
    for (const [key, childValue] of Object.entries(value)) setMapValue(child, key, childValue);
    return;
  }
  array.push([value]);
}

function workspaceMap(doc: Y.Doc): Y.Map<unknown> | null {
  return asMap(doc.getMap<unknown>(ROOT_KEY).get(DATA_KEY));
}

function readNoteBranches(doc: Y.Doc): NoteVersion[] {
  const found = [...doc.getMap<unknown>(ROOT_KEY).entries()]
    .filter(([key, value]) => key.startsWith(NOTE_BRANCH_PREFIX) && value instanceof Y.Map)
    .map(([, value]) => toPlain(value))
    .filter((value): value is NoteVersion => isRecord(value)
      && typeof value.id === 'string'
      && Array.isArray(value.parentIds)
      && typeof value.text === 'string'
      && typeof value.authorLabel === 'string'
      && typeof value.createdAt === 'number');
  return [...new Map(found.map((version) => [version.id, version])).values()]
    .sort((left, right) => left.id.localeCompare(right.id));
}

function noteLeaves(versions: NoteVersion[]): NoteVersion[] {
  const parentIds = new Set(versions.flatMap((version) => version.parentIds));
  return versions.filter((version) => !parentIds.has(version.id));
}

function insertNoteBranch(doc: Y.Doc, version: NoteVersion): void {
  const root = doc.getMap<unknown>(ROOT_KEY);
  const key = `${NOTE_BRANCH_PREFIX}${version.id}`;
  if (root.has(key)) return;
  const branch = new Y.Map<unknown>();
  const parentIds = new Y.Array<string>();
  const text = new Y.Text();
  doc.transact(() => {
    root.set(key, branch);
    branch.set('id', version.id);
    branch.set('parentIds', parentIds);
    parentIds.insert(0, version.parentIds);
    branch.set('text', text);
    if (version.text) text.insert(0, version.text);
    branch.set('authorLabel', version.authorLabel);
    branch.set('createdAt', version.createdAt);
  }, 'note-branch-created');
}

export function readWorkspace(doc: Y.Doc, workspaceId: string): WorkspaceState | null {
  const map = workspaceMap(doc);
  if (!map) return null;
  const plain = toPlain(map);
  if (!isRecord(plain) || plain.schemaVersion !== SCHEMA_VERSION || plain.workspaceId !== workspaceId || !isRecord(plain.draft)) return null;
  const versions = readNoteBranches(doc);
  const leaves = noteLeaves(versions);
  const note = isRecord(plain.draft.note)
    ? { ...plain.draft.note, versions, currentVersionIds: leaves.map((version) => version.id), hasConflict: leaves.length > 1 }
    : plain.draft.note;
  const workspace = { ...plain, draft: { ...plain.draft, note } };
  return validateWorkspace(workspace, workspaceId) ? workspace : null;
}

export function initializeWorkspace(doc: Y.Doc, workspaceId: string): void {
  const root = doc.getMap<unknown>(ROOT_KEY);
  if (root.has(DATA_KEY)) return;
  const initial = createDefaultWorkspace(workspaceId);
  const initialNote = initial.draft.note.versions[0];
  const data = new Y.Map<unknown>();
  doc.transact(() => {
    root.set(DATA_KEY, data);
    setMapValue(data, 'schemaVersion', initial.schemaVersion);
    setMapValue(data, 'workspaceId', initial.workspaceId);
    setMapValue(data, 'dashboard', initial.dashboard);
    setMapValue(data, 'ui', initial.ui);
    setMapValue(data, 'filters', initial.filters);
    setMapValue(data, 'draft', { note: { versions: [], currentVersionIds: [initialNote.id], hasConflict: false }, temporaryCalculation: initial.draft.temporaryCalculation });
    setMapValue(data, 'workflow', initial.workflow);
  }, 'initialize-workspace');
  insertNoteBranch(doc, initialNote);
}

export function updateWorkspaceField(doc: Y.Doc, path: string[], value: unknown): void {
  const root = workspaceMap(doc);
  if (!root || path.length === 0) throw new Error('Workspace document is not initialized');
  let current = root;
  for (const key of path.slice(0, -1)) {
    const next = current.get(key);
    if (!(next instanceof Y.Map)) throw new Error(`Invalid workspace path: ${path.join('.')}`);
    current = next;
  }
  doc.transact(() => setMapValue(current, path[path.length - 1], value), 'workspace-edit');
}

function widgetsArray(doc: Y.Doc): Y.Array<unknown> | null {
  const dashboard = asMap(workspaceMap(doc)?.get('dashboard'));
  const widgets = dashboard?.get('widgets');
  return widgets instanceof Y.Array ? widgets : null;
}

function findWidget(doc: Y.Doc, widgetId: string): Y.Map<unknown> | null {
  const entry = widgetsArray(doc)?.toArray().find((item) => asMap(item)?.get('id') === widgetId);
  return asMap(entry);
}

function listIn(widget: Y.Map<unknown>, parentName: string, listName: string): Y.Array<unknown> | null {
  const parent = asMap(widget.get(parentName));
  const list = parent?.get(listName);
  return list instanceof Y.Array ? list : null;
}

export function addWidget(doc: Y.Doc, kind: WidgetKind = 'metric', label?: string): WidgetState {
  const widgets = widgetsArray(doc);
  if (!widgets) throw new Error('Widget list is not initialized');
  const widget = createWidget(kind, label);
  const entry = new Y.Map<unknown>();
  doc.transact(() => {
    widgets.push([entry]);
    for (const [key, value] of Object.entries(widget)) setMapValue(entry, key, value);
  }, 'add-widget');
  return widget;
}

export function removeWidget(doc: Y.Doc, widgetId: string): void {
  const widgets = widgetsArray(doc);
  const root = workspaceMap(doc);
  if (!widgets || !root) return;
  const index = widgets.toArray().findIndex((entry) => asMap(entry)?.get('id') === widgetId);
  if (index < 0) return;
  const ui = asMap(root.get('ui'));
  doc.transact(() => {
    widgets.delete(index, 1);
    if (ui?.get('selectedWidgetId') === widgetId) {
      const next = asMap(widgets.toArray()[0])?.get('id');
      ui.set('selectedWidgetId', typeof next === 'string' ? next : null);
    }
  }, 'remove-widget');
}

export function updateWidgetConfig(doc: Y.Doc, widgetId: string, key: string, value: string | number | boolean): void {
  const config = asMap(findWidget(doc, widgetId)?.get('config'));
  if (config) doc.transact(() => config.set(key, value), 'widget-edit');
}

export function updateChartPoint(doc: Y.Doc, widgetId: string, pointId: string, patch: Partial<Pick<ChartPoint, 'label' | 'value'>>): void {
  const points = findWidget(doc, widgetId) && listIn(findWidget(doc, widgetId)!, 'data', 'chartPoints');
  const point = points?.toArray().find((entry) => asMap(entry)?.get('id') === pointId);
  const map = asMap(point);
  if (!map) return;
  doc.transact(() => {
    if (patch.label !== undefined) map.set('label', patch.label.slice(0, 20));
    if (patch.value !== undefined && Number.isFinite(patch.value)) map.set('value', patch.value);
  }, 'chart-point-edit');
}

export function addChartPoint(doc: Y.Doc, widgetId: string): void {
  const widget = findWidget(doc, widgetId);
  const points = widget ? listIn(widget, 'data', 'chartPoints') : null;
  if (!points || points.length >= 24) return;
  const id = `point-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`;
  const point = new Y.Map<unknown>();
  doc.transact(() => {
    points.push([point]);
    point.set('id', id);
    point.set('label', `P${points.length}`);
    point.set('value', 0);
  }, 'add-chart-point');
}

export function removeChartPoint(doc: Y.Doc, widgetId: string, pointId: string): void {
  const widget = findWidget(doc, widgetId);
  const points = widget ? listIn(widget, 'data', 'chartPoints') : null;
  if (!points || points.length <= 2) return;
  const index = points.toArray().findIndex((entry) => asMap(entry)?.get('id') === pointId);
  if (index >= 0) doc.transact(() => points.delete(index, 1), 'remove-chart-point');
}

export function addTableRow(doc: Y.Doc, widgetId: string): void {
  const widget = findWidget(doc, widgetId);
  const rows = widget ? listIn(widget, 'data', 'tableRows') : null;
  const columns = widget ? listIn(widget, 'data', 'tableColumns') : null;
  if (!rows || !columns || rows.length >= 50) return;
  const cells: Record<string, string> = {};
  for (const entry of columns.toArray()) {
    const id = asMap(entry)?.get('id');
    if (typeof id === 'string') cells[id] = '';
  }
  const row: TableRow = { id: `row-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`, cells };
  const newRow = new Y.Map<unknown>();
  doc.transact(() => {
    rows.push([newRow]);
    newRow.set('id', row.id);
    setMapValue(newRow, 'cells', row.cells);
  }, 'add-table-row');
}

export function updateTableCell(doc: Y.Doc, widgetId: string, rowId: string, columnId: string, value: string): void {
  const widget = findWidget(doc, widgetId);
  const rows = widget ? listIn(widget, 'data', 'tableRows') : null;
  const row = rows?.toArray().find((entry) => asMap(entry)?.get('id') === rowId);
  const cells = asMap(asMap(row)?.get('cells'));
  if (cells) doc.transact(() => cells.set(columnId, value.slice(0, 120)), 'table-cell-edit');
}

function authorLabel(): string {
  try {
    let value = localStorage.getItem('statesync:device-label');
    if (!value) {
      value = `Device ${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      localStorage.setItem('statesync:device-label', value);
    }
    return value;
  } catch { return 'This device'; }
}

function newNoteId(doc: Y.Doc): string {
  return `${doc.clientID.toString(36)}-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 12)}`;
}

export function createNoteVersion(doc: Y.Doc, text: string, parentIds: string[]): NoteVersion {
  if (text.length > 2_000) throw new Error('Note is too long');
  const version: NoteVersion = { id: newNoteId(doc), parentIds: [...parentIds], text, authorLabel: authorLabel(), createdAt: Date.now() };
  const root = doc.getMap<unknown>(ROOT_KEY);
  const key = `${NOTE_BRANCH_PREFIX}${version.id}`;
  if (!root.has(key)) insertNoteBranch(doc, version);
  return version;
}

export function updateDeviceNoteDraft(doc: Y.Doc, workspaceId: string, branchId: string | null, baseVersionId: string | null, text: string): string {
  if (text.length > 2_000) throw new Error('Note is too long');
  const root = doc.getMap<unknown>(ROOT_KEY);
  const branches = readNoteBranches(doc);
  const leaves = noteLeaves(branches);
  if (leaves.length > 1) throw new Error('Resolve the note conflict before editing the shared draft.');
  const key = `statesync:${workspaceId}:note-branch`;
  let tabBranchId = branchId;
  if (!tabBranchId) {
    try { tabBranchId = sessionStorage.getItem(key); } catch { /* A new branch will be created if session storage is disabled. */ }
  }
  const branch = tabBranchId ? asMap(root.get(`${NOTE_BRANCH_PREFIX}${tabBranchId}`)) : null;
  const textType = branch?.get('text');
  if (branch && textType instanceof Y.Text && leaves.some((leaf) => leaf.id === tabBranchId)) {
    doc.transact(() => {
      const existing = textType.toString();
      let prefix = 0;
      while (prefix < existing.length && prefix < text.length && existing[prefix] === text[prefix]) prefix += 1;
      let suffix = 0;
      while (suffix < existing.length - prefix && suffix < text.length - prefix && existing[existing.length - 1 - suffix] === text[text.length - 1 - suffix]) suffix += 1;
      const removed = existing.length - prefix - suffix;
      if (removed > 0) textType.delete(prefix, removed);
      const inserted = text.slice(prefix, text.length - suffix);
      if (inserted) textType.insert(prefix, inserted);
      branch.set('authorLabel', authorLabel());
    }, 'note-text-edit');
    return tabBranchId!;
  }
  if (leaves.length === 0) throw new Error('No current note version exists');
  const base = branches.find((version) => version.id === (baseVersionId ?? tabBranchId));
  const version = createNoteVersion(doc, text, base ? [base.id] : leaves.map((leaf) => leaf.id));
  try { sessionStorage.setItem(key, version.id); } catch { /* The Yjs update remains in this document and IndexedDB. */ }
  return version.id;
}

export function resolveNoteConflict(doc: Y.Doc, text: string): string {
  const leaves = noteLeaves(readNoteBranches(doc));
  if (leaves.length < 2) throw new Error('There is no note conflict to resolve');
  return createNoteVersion(doc, text, leaves.map((leaf) => leaf.id)).id;
}

export function documentHasData(doc: Y.Doc): boolean {
  return doc.getMap(ROOT_KEY).has(DATA_KEY);
}

export function isUnsupportedDocument(doc: Y.Doc, workspaceId: string): boolean {
  const data = doc.getMap<unknown>(ROOT_KEY).get(DATA_KEY);
  if (data === undefined) return false;
  const plain = toPlain(data);
  if (!isRecord(plain) || plain.workspaceId !== workspaceId) return true;
  return plain.schemaVersion !== SCHEMA_VERSION && migrateLegacyWorkspace(plain, workspaceId) === null;
}

export function migrateWorkspaceDocument(doc: Y.Doc, workspaceId: string): boolean {
  const root = doc.getMap<unknown>(ROOT_KEY);
  const data = asMap(root.get(DATA_KEY));
  const plain = data ? toPlain(data) : null;
  if (!data || !isRecord(plain) || plain.schemaVersion !== 1) return false;
  const migrated = migrateLegacyWorkspace(plain, workspaceId);
  if (!migrated) return false;
  const dashboard = asMap(data.get('dashboard'));
  const oldWidgets = dashboard?.get('widgets');
  const widgetById = new Map(migrated.dashboard.widgets.map((widget) => [widget.id, widget]));
  const draft = asMap(data.get('draft'));
  const version = migrated.draft.note.versions[0];
  if (!draft) return false;
  doc.transact(() => {
    if (oldWidgets instanceof Y.Array) for (const entry of oldWidgets.toArray()) {
      const widget = asMap(entry);
      const id = widget?.get('id');
      const migratedWidget = typeof id === 'string' ? widgetById.get(id) : undefined;
      if (!widget || !migratedWidget) continue;
      if (!widget.has('data')) setMapValue(widget, 'data', migratedWidget.data);
      const config = asMap(widget.get('config'));
      if (config) for (const [key, value] of Object.entries(migratedWidget.config)) if (!config.has(key)) config.set(key, value);
    }
    setMapValue(draft, 'note', { versions: [], currentVersionIds: [version.id], hasConflict: false });
    data.set('schemaVersion', SCHEMA_VERSION);
  }, 'migrate-workspace-v1-to-v2');
  insertNoteBranch(doc, version);
  return true;
}