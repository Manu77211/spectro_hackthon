import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { addWidget, initializeWorkspace, readWorkspace, removeWidget, updateWorkspaceField } from './workspace';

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

  it('updates shared nested fields and appends/removes a widget', () => {
    const doc = new Y.Doc();
    initializeWorkspace(doc, 'test-room');
    updateWorkspaceField(doc, ['draft', 'note'], 'Offline idea');
    const added = addWidget(doc);
    expect(readWorkspace(doc, 'test-room')?.draft.note).toBe('Offline idea');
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
    updateWorkspaceField(a, ['draft', 'note'], 'Saved on device A');
    updateWorkspaceField(b, ['filters', 'region'], 'North');
    Y.applyUpdate(a, Y.encodeStateAsUpdate(b));
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(readWorkspace(a, 'test-room')).toEqual(readWorkspace(b, 'test-room'));
    expect(readWorkspace(a, 'test-room')?.draft.note).toBe('Saved on device A');
    expect(readWorkspace(a, 'test-room')?.filters.region).toBe('North');
    a.destroy();
    b.destroy();
  });

  it('merges simultaneous offline edits and converges after exchanging updates', () => {
    const deviceA = new Y.Doc();
    const deviceB = new Y.Doc();
    initializeWorkspace(deviceA, 'offline-room');
    Y.applyUpdate(deviceB, Y.encodeStateAsUpdate(deviceA));

    updateWorkspaceField(deviceA, ['draft', 'note'], 'Edited while device A was offline');
    updateWorkspaceField(deviceA, ['filters', 'region'], 'North');
    updateWorkspaceField(deviceB, ['draft', 'temporaryCalculation'], '128430 * 1.12');
    updateWorkspaceField(deviceB, ['workflow', 'stage'], 'review');

    const updateA = Y.encodeStateAsUpdate(deviceA, Y.encodeStateVector(deviceB));
    const updateB = Y.encodeStateAsUpdate(deviceB, Y.encodeStateVector(deviceA));
    Y.applyUpdate(deviceA, updateB);
    Y.applyUpdate(deviceB, updateA);

    expect(readWorkspace(deviceA, 'offline-room')).toEqual(readWorkspace(deviceB, 'offline-room'));
    expect(readWorkspace(deviceA, 'offline-room')).toMatchObject({
      draft: { note: 'Edited while device A was offline', temporaryCalculation: '128430 * 1.12' },
      filters: { region: 'North' },
      workflow: { stage: 'review' },
    });
    deviceA.destroy();
    deviceB.destroy();
  });
});