import { describe, expect, it } from 'vitest';
import { createDefaultWorkspace, validateWorkspace } from './schema';

describe('workspace schema', () => {
  it('accepts a valid default workspace for its room', () => {
    const state = createDefaultWorkspace('demo-room');
    expect(validateWorkspace(state, 'demo-room')).toBe(true);
    expect(validateWorkspace({ ...state, schemaVersion: 3 }, 'demo-room')).toBe(false);
  });

  it('rejects a workspace id mismatch and an unsupported schema version', () => {
    const state = createDefaultWorkspace('demo-room');
    expect(validateWorkspace(state, 'other-room')).toBe(false);
    expect(validateWorkspace({ ...state, schemaVersion: 1 }, 'demo-room')).toBe(false);
  });

  it('rejects duplicate widgets and invalid dimensions', () => {
    const duplicate = createDefaultWorkspace('demo-room');
    duplicate.dashboard.widgets.push({ ...duplicate.dashboard.widgets[0] });
    expect(validateWorkspace(duplicate, 'demo-room')).toBe(false);

    const dimensions = createDefaultWorkspace('demo-room');
    dimensions.dashboard.widgets[0].width = 13;
    expect(validateWorkspace(dimensions, 'demo-room')).toBe(false);
  });

  it('rejects a selection for a missing widget and oversized draft text', () => {
    const selection = createDefaultWorkspace('demo-room');
    selection.ui.selectedWidgetId = 'missing';
    expect(validateWorkspace(selection, 'demo-room')).toBe(false);

    const draft = createDefaultWorkspace('demo-room');
    draft.draft.note.versions[0].text = 'x'.repeat(2_001);
    expect(validateWorkspace(draft, 'demo-room')).toBe(false);
  });
});