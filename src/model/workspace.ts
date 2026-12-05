import * as Y from 'yjs';
import { createDefaultWorkspace, isRecord, SCHEMA_VERSION, validateWorkspace, type WorkspaceState, type WidgetState } from './schema';

export const ROOT_KEY = 'workspace-v1';

function toPlain(value: unknown): unknown {
  if (value instanceof Y.Map) return Object.fromEntries([...value.entries()].map(([key, item]) => [key, toPlain(item)]));
  if (value instanceof Y.Array) return value.toArray().map(toPlain);
  return value;
}

function toYValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    const list = new Y.Array<unknown>();
    list.insert(0, value.map(toYValue));
    return list;
  }
  if (isRecord(value)) {
    const map = new Y.Map<unknown>();
    for (const [key, item] of Object.entries(value)) map.set(key, toYValue(item));
    return map;
  }
  return value;
}

function setNested(map: Y.Map<unknown>, key: string, value: unknown): void {
  map.set(key, toYValue(value));
}

export function getWorkspaceMap(doc: Y.Doc): Y.Map<unknown> | null {
  const value = doc.getMap<unknown>(ROOT_KEY).get('data');
  return value instanceof Y.Map ? value : null;
}

export function readWorkspace(doc: Y.Doc, workspaceId: string): WorkspaceState | null {
  const map = getWorkspaceMap(doc);
  if (!map) return null;
  const plain = toPlain(map);
  return validateWorkspace(plain, workspaceId) ? plain : null;
}

export function initializeWorkspace(doc: Y.Doc, workspaceId: string): void {
  const root = doc.getMap<unknown>(ROOT_KEY);
  if (root.has('data')) return;
  const initial = createDefaultWorkspace(workspaceId);
  doc.transact(() => root.set('data', toYValue(initial)), 'initialize-workspace');
}

export function updateWorkspaceField(doc: Y.Doc, path: string[], value: unknown): void {
  const root = getWorkspaceMap(doc);
  if (!root || path.length === 0) throw new Error('Workspace document is not initialized');
  let current = root;
  for (const key of path.slice(0, -1)) {
    const next = current.get(key);
    if (!(next instanceof Y.Map)) throw new Error(`Invalid workspace path: ${path.join('.')}`);
    current = next;
  }
  doc.transact(() => setNested(current, path[path.length - 1], value), 'workspace-edit');
}

export function addWidget(doc: Y.Doc): WidgetState {
  const root = getWorkspaceMap(doc);
  const dashboard = root?.get('dashboard');
  const widgets = dashboard instanceof Y.Map ? dashboard.get('widgets') : null;
  if (!(widgets instanceof Y.Array)) throw new Error('Widget list is not initialized');
  const widget: WidgetState = {
    id: `widget-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2, 10)}`,
    kind: 'metric', x: 0, y: widgets.length * 2, width: 4, height: 2,
    config: { label: 'New metric', value: '$0', change: 'Just added' },
  };
  const entry = toYValue(widget);
  if (!(entry instanceof Y.Map)) throw new Error('Could not create widget');
  doc.transact(() => widgets.push([entry]), 'add-widget');
  return widget;
}

export function removeWidget(doc: Y.Doc, widgetId: string): void {
  const root = getWorkspaceMap(doc);
  const dashboard = root?.get('dashboard');
  const widgets = dashboard instanceof Y.Map ? dashboard.get('widgets') : null;
  if (!(widgets instanceof Y.Array)) return;
  const index = widgets.toArray().findIndex((item) => item instanceof Y.Map && item.get('id') === widgetId);
  if (index < 0) return;
  const ui = root?.get('ui');
  doc.transact(() => {
    widgets.delete(index, 1);
    if (ui instanceof Y.Map && ui.get('selectedWidgetId') === widgetId) {
      const next = widgets.toArray()[0];
      const nextId = next instanceof Y.Map ? next.get('id') : null;
      ui.set('selectedWidgetId', typeof nextId === 'string' ? nextId : null);
    }
  }, 'remove-widget');
}

export function updateWidgetConfig(doc: Y.Doc, widgetId: string, key: string, value: string): void {
  const root = getWorkspaceMap(doc);
  const dashboard = root?.get('dashboard');
  const widgets = dashboard instanceof Y.Map ? dashboard.get('widgets') : null;
  if (!(widgets instanceof Y.Array)) return;
  const widget = widgets.toArray().find((item) => item instanceof Y.Map && item.get('id') === widgetId);
  if (!(widget instanceof Y.Map)) return;
  const config = widget.get('config');
  if (config instanceof Y.Map) doc.transact(() => config.set(key, value), 'widget-edit');
}

export function documentHasData(doc: Y.Doc): boolean {
  return doc.getMap(ROOT_KEY).has('data');
}

export function isUnsupportedDocument(doc: Y.Doc, workspaceId: string): boolean {
  const root = doc.getMap<unknown>(ROOT_KEY);
  const data = root.get('data');
  if (data === undefined) return false;
  const plain = toPlain(data);
  return !isRecord(plain) || plain.schemaVersion !== SCHEMA_VERSION || plain.workspaceId !== workspaceId || !validateWorkspace(plain, workspaceId);
}