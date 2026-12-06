import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { WorkspaceState } from './model/schema';
import { initializeWorkspace, readWorkspace } from './model/workspace';

const session = vi.hoisted(() => ({ doc: null as InstanceType<typeof Y.Doc> | null }));

vi.mock('./hooks/useWorkspace', async () => {
  const React = await import('react');
  const model = await import('./model/workspace');
  return {
    useWorkspace: (workspaceId: string) => {
      const doc = session.doc!;
      const [, rerender] = React.useReducer((value: number) => value + 1, 0);
      React.useEffect(() => {
        const update = () => rerender();
        doc.on('update', update);
        return () => { doc.off('update', update); };
      }, [doc]);
      return {
        workspaceId,
        workspace: model.readWorkspace(doc, workspaceId),
        localReady: true,
        connection: 'connected' as const,
        synced: true,
        error: null,
        doc,
        refresh: rerender,
        resetWorkspace: vi.fn(),
      };
    },
  };
});

import App from './App';

describe('StateSync dashboard controls', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/?workspace=control-test');
    session.doc = new Y.Doc();
    initializeWorkspace(session.doc, 'control-test');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    session.doc?.destroy();
    session.doc = null;
  });

  function state(): WorkspaceState {
    return readWorkspace(session.doc!, 'control-test')!;
  }

  it('adds, selects, edits, and removes widgets without leaving an invalid selection', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /add widget/i }));
    fireEvent.click(screen.getByRole('button', { name: /Metric.*Track a number/ }));
    await waitFor(() => expect(state().dashboard.widgets).toHaveLength(4));
    const added = state().dashboard.widgets.find((widget) => widget.config.label === 'New metric')!;
    expect(state().ui.selectedWidgetId).toBe(added.id);

    fireEvent.change(screen.getByLabelText('New metric metric name'), { target: { value: 'Demo metric' } });
    expect(state().dashboard.widgets.find((widget) => widget.id === added.id)?.config.label).toBe('Demo metric');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Demo metric' }));
    await waitFor(() => expect(state().dashboard.widgets).toHaveLength(3));
    expect(state().ui.selectedWidgetId).not.toBe(added.id);
    expect(state().ui.selectedWidgetId).toBe(state().dashboard.widgets[0].id);
  });

  it('opens filters and persists filter, workflow, and note edits', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /filters 2/i }));
    fireEvent.change(screen.getByLabelText('Region'), { target: { value: 'North' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set workflow stage to review' }));
    fireEvent.change(screen.getByLabelText('Your note draft'), { target: { value: 'Review the mobile layout' } });

    expect(state().filters.region).toBe('North');
    expect(state().workflow.stage).toBe('review');
    expect(state().draft.note.versions.some((version) => version.text === 'Review the mobile layout')).toBe(true);
  });

  it('copies the current workspace join URL, not a stale address', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /copy link/i }));

    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining('workspace=control-test')));
    expect(screen.getByRole('status')).toHaveTextContent('Workspace link copied');
  });

  it('makes the resume action scroll to the editor', () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /continue working/i }));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
  });
});