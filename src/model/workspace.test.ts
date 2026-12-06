import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { addWidget, initializeWorkspace, migrateWorkspaceDocument, readWorkspace, removeWidget, resolveNoteConflict, updateDeviceNoteDraft, updateWorkspaceField } from './workspace';

describe('Yjs workspace model', () => {
  it('initializes once and reads a schema-valid workspace', () => {
    const doc = new Y.Doc();
    initializeWorkspace(doc, 'test-room');
    const before = readWorkspace(doc, 'test-room');
    initializeWorkspace(doc, 'test-room');
    expect(readWorkspace(doc, 'test-room')).toEqual(before);
    expect(before?.dashboard.widgets).toHaveLength(3);
    doc.destroy();
  });

  it('migrates a legacy scalar note into a version branch without losing its text', () => {
    const doc = new Y.Doc();
    const root = doc.getMap<unknown>('workspace-v1');
    const data = new Y.Map<unknown>();
    const dashboard = new Y.Map<unknown>();
    const widgets = new Y.Array<unknown>();
    const ui = new Y.Map<unknown>();
    const filters = new Y.Map<unknown>();
    const draft = new Y.Map<unknown>();
    const workflow = new Y.Map<unknown>();

    doc.transact(() => {
      root.set('data', data);
      data.set('schemaVersion', 1);
      data.set('workspaceId', 'legacy-room');
      data.set('dashboard', dashboard);
      dashboard.set('title', 'Legacy dashboard');
      dashboard.set('widgets', widgets);
      data.set('ui', ui);
      ui.set('selectedWidgetId', null);
      ui.set('openPanel', null);
      ui.set('scrollY', 0);
      data.set('filters', filters);
      filters.set('period', 'Last 30 days');
      filters.set('region', 'All regions');
      data.set('draft', draft);
      draft.set('note', 'Saved before versioned notes');
      draft.set('temporaryCalculation', '');
      data.set('workflow', workflow);
      workflow.set('stage', 'design');
    });

    expect(migrateWorkspaceDocument(doc, 'legacy-room')).toBe(true);
    expect(readWorkspace(doc, 'legacy-room')?.draft.note.versions.map((version) => version.text)).toContain('Saved before versioned notes');
    expect(readWorkspace(doc, 'legacy-room')?.dashboard.title).toBe('Legacy dashboard');
    doc.destroy();
  });

  it('updates shared nested fields and appends/removes a widget', () => {
    const doc = new Y.Doc();
    initializeWorkspace(doc, 'test-room');
    updateDeviceNoteDraft(doc, 'test-room', null, 'initial-note', 'Offline idea');
    const added = addWidget(doc);
    expect(readWorkspace(doc, 'test-room')?.draft.note.versions.some((version) => version.text === 'Offline idea')).toBe(true);
    expect(readWorkspace(doc, 'test-room')?.dashboard.widgets).toHaveLength(4);
    removeWidget(doc, added.id);
    expect(readWorkspace(doc, 'test-room')?.dashboard.widgets).toHaveLength(3);
    doc.destroy();
  });

  it('merges updates between independent Yjs replicas', () => {
    const a = new Y.Doc();
    const b = new Y.Doc();
    initializeWorkspace(a, 'test-room');
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    updateDeviceNoteDraft(a, 'test-room', null, 'initial-note', 'Saved on device A');
    updateWorkspaceField(b, ['filters', 'region'], 'North');
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(readWorkspace(a, 'test-room')).toEqual(readWorkspace(b, 'test-room'));
    expect(readWorkspace(a, 'test-room')?.draft.note.versions.some((version) => version.text === 'Saved on device A')).toBe(true);
    expect(readWorkspace(a, 'test-room')?.filters.region).toBe('North');
    a.destroy();
    b.destroy();
  });

  it('merges simultaneous offline edits and converges after exchanging updates', () => {
    const deviceA = new Y.Doc();
    const deviceB = new Y.Doc();
    initializeWorkspace(deviceA, 'offline-room');
    Y.applyUpdate(deviceB, Y.encodeStateAsUpdate(deviceA));

    updateDeviceNoteDraft(deviceA, 'offline-room', null, 'initial-note', 'Edited while device A was offline');
    updateWorkspaceField(deviceA, ['filters', 'region'], 'North');
    updateWorkspaceField(deviceB, ['draft', 'temporaryCalculation'], '128430 * 1.12');
    updateWorkspaceField(deviceB, ['workflow', 'stage'], 'review');

    const updateA = Y.encodeStateAsUpdate(deviceA, Y.encodeStateVector(deviceB));
    const updateB = Y.encodeStateAsUpdate(deviceB, Y.encodeStateVector(deviceA));
    Y.applyUpdate(deviceA, updateB);
    Y.applyUpdate(deviceB, updateA);

    expect(readWorkspace(deviceA, 'offline-room')).toEqual(readWorkspace(deviceB, 'offline-room'));
    expect(readWorkspace(deviceA, 'offline-room')).toMatchObject({
      draft: { temporaryCalculation: '128430 * 1.12' },
      filters: { region: 'North' },
      workflow: { stage: 'review' },
    });
    expect(readWorkspace(deviceA, 'offline-room')?.draft.note.versions.some((version) => version.text === 'Edited while device A was offline')).toBe(true);
    deviceA.destroy();
    deviceB.destroy();
  });

  it('preserves both same-note offline drafts and resolves only after an explicit user choice', () => {
    const deviceA = new Y.Doc();
    const deviceB = new Y.Doc();
    initializeWorkspace(deviceA, 'note-conflict');
    Y.applyUpdate(deviceB, Y.encodeStateAsUpdate(deviceA));

    const baseId = readWorkspace(deviceA, 'note-conflict')!.draft.note.currentVersionIds[0];
    updateDeviceNoteDraft(deviceA, 'note-conflict', null, baseId, 'Laptop draft: launch checklist');
    updateDeviceNoteDraft(deviceB, 'note-conflict', null, baseId, 'Phone draft: customer interview notes');

    Y.applyUpdate(deviceA, Y.encodeStateAsUpdate(deviceB));
    Y.applyUpdate(deviceB, Y.encodeStateAsUpdate(deviceA));

    const conflictA = readWorkspace(deviceA, 'note-conflict')!.draft.note;
    const conflictB = readWorkspace(deviceB, 'note-conflict')!.draft.note;
    expect(conflictA.hasConflict).toBe(true);
    expect(conflictA.currentVersionIds).toHaveLength(2);
    expect(conflictA.versions.map((version) => version.text)).toContain('Laptop draft: launch checklist');
    expect(conflictA.versions.map((version) => version.text)).toContain('Phone draft: customer interview notes');
    expect(conflictB).toEqual(conflictA);

    resolveNoteConflict(deviceA, 'Combined: launch checklist and interview notes');
    Y.applyUpdate(deviceB, Y.encodeStateAsUpdate(deviceA));
    const resolvedA = readWorkspace(deviceA, 'note-conflict')!.draft.note;
    const resolvedB = readWorkspace(deviceB, 'note-conflict')!.draft.note;
    expect(resolvedA.hasConflict).toBe(false);
    expect(resolvedA.currentVersionIds).toHaveLength(1);
    expect(resolvedA.versions.map((version) => version.text)).toContain('Laptop draft: launch checklist');
    expect(resolvedA.versions.map((version) => version.text)).toContain('Phone draft: customer interview notes');
    expect(resolvedA.versions.find((version) => version.id === resolvedA.currentVersionIds[0])?.text).toBe('Combined: launch checklist and interview notes');
    expect(resolvedB).toEqual(resolvedA);
    deviceA.destroy();
    deviceB.destroy();
  });
});