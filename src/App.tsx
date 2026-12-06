import { MotionConfig } from 'framer-motion';
import {
  BarChart3,
  Filter,
  Info,
  LayoutDashboard,
  Plus,
  Redo2,
  StickyNote,
  Table2,
  TrendingUp,
  Undo2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { ActivityTimeline, type ActivityEvent } from './components/ActivityTimeline';
import { DeviceShare } from './components/DeviceShare';
import { FieldConflictBanner } from './components/FieldConflictBanner';
import { NotesCard } from './components/NotesCard';
import { ResumeBanner } from './components/ResumeBanner';
import { StatusBar } from './components/StatusBar';
import { ToastStack, type ToastMessage } from './components/Toast';
import { TopBar } from './components/TopBar';
import { Button } from './components/ui/Button';
import { Card } from './components/ui/Card';
import { Select } from './components/ui/Select';
import { TextField } from './components/ui/TextField';
import { WidgetGrid } from './components/WidgetGrid';
import { WorkflowStepper } from './components/WorkflowStepper';
import { useWorkspace } from './hooks/useWorkspace';
import {
  isValidWorkspaceId,
  MAX_TITLE_LENGTH,
  type WidgetKind,
  type WorkflowStage,
} from './model/schema';
import {
  addChartPoint,
  addTableRow,
  addWidget,
  removeChartPoint,
  removeWidget,
  resolveNoteConflict,
  updateChartPoint,
  updateDeviceNoteDraft,
  updateTableCell,
  updateWidgetConfig,
  updateWorkspaceField,
} from './model/workspace';
import {
  readFieldConflicts,
  recordFieldEdit,
  resolveFieldConflict,
  type FieldConflict,
} from './utils/fieldConflicts';

const DEFAULT_ROOM = 'my-dashboard';
declare const __LAN_HOST__: string;

function roomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('workspace') ?? DEFAULT_ROOM;
}

export default function App() {
  const [workspaceId, setWorkspaceId] = useState(roomFromUrl);
  const [roomInput, setRoomInput] = useState(roomFromUrl);
  const [copyMessage, setCopyMessage] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [widgetChooserOpen, setWidgetChooserOpen] = useState(false);
  const [noteBranchId, setNoteBranchId] = useState<string | null>(null);
  const [noteBaseVersionId, setNoteBaseVersionId] = useState<string | null>(null);
  const [mergeDraft, setMergeDraft] = useState('');
  const [pulsingWidgetId, setPulsingWidgetId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('statesync:theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [fieldConflicts, setFieldConflicts] = useState<FieldConflict[]>([]);

  const session = useWorkspace(workspaceId);
  const { workspace, doc } = session;
  const prevConnectionRef = useRef(session.connection);
  const editEpochRef = useRef(0);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const undoManager = useMemo(() => {
    const scope = doc.getMap('workspace-v1');
    return new Y.UndoManager(scope, {
      trackedOrigins: new Set([
        'workspace-edit',
        'widget-edit',
        'chart-point-edit',
        'table-cell-edit',
        'add-widget',
        'remove-widget',
        'add-chart-point',
        'remove-chart-point',
        'add-table-row',
      ]),
    });
  }, [doc]);

  useEffect(() => {
    const syncUndoState = () => {
      setCanUndo(undoManager.undoStack.length > 0);
      setCanRedo(undoManager.redoStack.length > 0);
    };
    syncUndoState();
    undoManager.on('stack-item-added', syncUndoState);
    undoManager.on('stack-item-popped', syncUndoState);
    return () => {
      undoManager.off('stack-item-added', syncUndoState);
      undoManager.off('stack-item-popped', syncUndoState);
      undoManager.destroy();
    };
  }, [undoManager]);

  useEffect(() => {
    const syncConflicts = () => {
      const next = readFieldConflicts(doc);
      setFieldConflicts((prev) => (prev.length === 0 && next.length === 0 ? prev : next));
    };
    syncConflicts();
    doc.on('update', syncConflicts);
    return () => {
      doc.off('update', syncConflicts);
    };
  }, [doc]);

  const pushToast = useCallback((tone: ToastMessage['tone'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  const logEvent = useCallback((label: string, detail?: string) => {
    setEvents((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, label, detail, timestamp: Date.now() },
      ...prev.slice(0, 19),
    ]);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('statesync:theme', theme);
    } catch {
      /* ignore storage errors */
    }
  }, [theme]);

  useEffect(() => {
    const onOnline = () => {
      setBrowserOnline(true);
      logEvent('Network restored', 'Exchanging queued updates');
      pushToast('info', 'Back online — syncing local changes');
    };
    const onOffline = () => {
      setBrowserOnline(false);
      logEvent('Went offline', 'Edits continue locally in IndexedDB');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [logEvent, pushToast]);

  useEffect(() => {
    editEpochRef.current += 1;
  }, [workspaceId, session.connection, session.simulatedOffline, browserOnline]);

  useEffect(() => {
    if (prevConnectionRef.current === 'disconnected' && session.connection === 'connected') {
      logEvent('Reconnected to sync server');
      pushToast('ok', 'Reconnected & synced');
    }
    prevConnectionRef.current = session.connection;
  }, [session.connection, logEvent, pushToast]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set('workspace', workspaceId);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    setRoomInput(workspaceId);
  }, [workspaceId]);

  useEffect(() => {
    setNoteBranchId(null);
    setNoteBaseVersionId(null);
    setMergeDraft('');
    setEvents([]);
  }, [workspaceId]);

  useEffect(() => {
    if (!copyMessage) return;
    const timeout = window.setTimeout(() => setCopyMessage(''), 2400);
    return () => window.clearTimeout(timeout);
  }, [copyMessage]);

  // Keep noteBranchId & noteBaseVersionId aligned with the single active leaf when no conflict exists,
  // so resolving a conflict on Device A immediately updates the active branch on Device B.
  useEffect(() => {
    if (!workspace) return;
    const { hasConflict, currentVersionIds } = workspace.draft.note;
    if (!hasConflict && currentVersionIds.length === 1) {
      const activeId = currentVersionIds[0];
      if (noteBranchId !== activeId || noteBaseVersionId !== activeId) {
        setNoteBranchId(activeId);
        setNoteBaseVersionId(activeId);
        try {
          sessionStorage.setItem(`statesync:${workspaceId}:note-branch`, activeId);
        } catch {
          /* ignore */
        }
      }
    }
  }, [workspace, workspaceId, noteBranchId, noteBaseVersionId]);

  useEffect(() => {
    if (!workspace?.draft.note.hasConflict) return;
    const text = workspace.draft.note.versions
      .filter((version) => workspace.draft.note.currentVersionIds.includes(version.id))
      .map((version) => version.text)
      .join('\n\n');
    setMergeDraft(text);
  }, [workspace?.draft.note.currentVersionIds.join('|'), workspace?.draft.note.hasConflict]);

  const update = (path: string[], value: unknown, fieldLabel?: string) => {
    try {
      setLocalError(null);
      updateWorkspaceField(doc, path, value);
      if (fieldLabel && (typeof value === 'string' || typeof value === 'number')) {
        recordFieldEdit(doc, `path:${path.join('.')}`, fieldLabel, String(value), editEpochRef.current);
      }
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Could not update workspace.');
    }
  };

  const handleResolveFieldConflict = (fieldKey: string, fieldLabel: string, chosenValue: string) => {
    try {
      setLocalError(null);
      if (fieldKey.startsWith('path:')) {
        const path = fieldKey.slice('path:'.length).split('.');
        updateWorkspaceField(doc, path, chosenValue);
      } else if (fieldKey.startsWith('widget-config:')) {
        const [, widgetId, key] = fieldKey.split(':');
        updateWidgetConfig(doc, widgetId, key, chosenValue);
      } else if (fieldKey.startsWith('chart-point:')) {
        const [, widgetId, pointId, prop] = fieldKey.split(':');
        if (prop === 'value') {
          const num = Number(chosenValue);
          if (Number.isFinite(num)) updateChartPoint(doc, widgetId, pointId, { value: num });
        } else {
          updateChartPoint(doc, widgetId, pointId, { label: chosenValue });
        }
      } else if (fieldKey.startsWith('table-cell:')) {
        const [, widgetId, rowId, columnId] = fieldKey.split(':');
        updateTableCell(doc, widgetId, rowId, columnId, chosenValue);
      }
      resolveFieldConflict(doc, fieldKey, fieldLabel, chosenValue);
      editEpochRef.current += 1;
      logEvent(`Resolved conflict on ${fieldLabel}`, chosenValue);
      pushToast('ok', `Resolved ${fieldLabel}`);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Could not resolve field conflict.');
    }
  };

  const joinWorkspace = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = roomInput.trim();
    if (!isValidWorkspaceId(next)) {
      setLocalError('Use 1–64 letters, numbers, hyphens, or underscores for the workspace ID.');
      return;
    }
    setLocalError(null);
    setCopyMessage('');
    setWorkspaceId(next);
  };

  const shareOrigin = (() => {
    const isLocal =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (isLocal && typeof __LAN_HOST__ === 'string' && __LAN_HOST__.length > 0) {
      const port = window.location.port ? `:${window.location.port}` : '';
      return `${window.location.protocol}//${__LAN_HOST__}${port}`;
    }
    return window.location.origin;
  })();
  const shareUrl = `${shareOrigin}${window.location.pathname}?workspace=${encodeURIComponent(workspaceId)}`;

  const copyJoinLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyMessage('Workspace link copied');
      pushToast('ok', 'Workspace link copied');
    } catch {
      setCopyMessage('Clipboard unavailable — copy the link shown here');
    }
  };

  const removeWidgetFromWorkspace = (widgetId: string) => {
    setLocalError(null);
    removeWidget(doc, widgetId);
    logEvent('Removed widget');
  };

  const addWidgetToWorkspace = (kind: WidgetKind) => {
    try {
      setLocalError(null);
      const widget = addWidget(doc, kind);
      update(['ui', 'selectedWidgetId'], widget.id);
      setWidgetChooserOpen(false);
      logEvent(`Added ${kind} widget`);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Could not add widget.');
    }
  };

  const moveStage = (stage: WorkflowStage) => {
    update(['workflow', 'stage'], stage, 'Workflow stage');
    logEvent(`Moved workflow to ${stage}`);
  };

  const noteText = useMemo(() => {
    const note = workspace?.draft.note;
    if (!note) return '';
    if (!note.hasConflict && note.currentVersionIds.length === 1) {
      return note.versions.find((v) => v.id === note.currentVersionIds[0])?.text ?? '';
    }
    return (
      note.versions.find((version) => version.id === noteBranchId)?.text ??
      note.versions.find((version) => version.id === note.currentVersionIds[0])?.text ??
      ''
    );
  }, [workspace?.draft.note.versions, workspace?.draft.note.currentVersionIds, workspace?.draft.note.hasConflict, noteBranchId]);

  const editNote = (text: string) => {
    try {
      const id = updateDeviceNoteDraft(doc, workspaceId, noteBranchId, noteBaseVersionId, text);
      setNoteBranchId(id);
      try {
        sessionStorage.setItem(`statesync:${workspaceId}:note-branch`, id);
      } catch {
        /* ignore */
      }
      setLocalError(null);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Could not save this note draft.');
    }
  };

  const resolveConflict = (text: string) => {
    try {
      const id = resolveNoteConflict(doc, text);
      setNoteBranchId(id);
      setNoteBaseVersionId(id);
      try {
        sessionStorage.setItem(`statesync:${workspaceId}:note-branch`, id);
      } catch {
        /* ignore */
      }
      setMergeDraft('');
      setLocalError(null);
      logEvent('Merged competing note drafts');
      pushToast('ok', 'Note conflict resolved across devices');
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Could not resolve note versions.');
    }
  };

  const chooseNoteBranch = (branchId: string) => {
    setNoteBranchId(branchId);
    setNoteBaseVersionId(branchId);
    const branch = workspace?.draft.note.versions.find((version) => version.id === branchId);
    setMergeDraft(branch?.text ?? '');
  };

  const keepNoteBranch = (branchId: string) => {
    try {
      const branch = workspace?.draft.note.versions.find((version) => version.id === branchId);
      if (!branch) return;
      const id = resolveNoteConflict(doc, branch.text);
      setNoteBranchId(id);
      setNoteBaseVersionId(id);
      try {
        sessionStorage.setItem(`statesync:${workspaceId}:note-branch`, id);
      } catch {
        /* ignore */
      }
      setMergeDraft('');
      setLocalError(null);
      logEvent('Kept selected note draft', branch.authorLabel);
      pushToast('ok', `Kept ${branch.authorLabel}’s draft`);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Could not keep this draft.');
    }
  };

  const deviceLabels = useMemo(() => {
    const labels = new Set<string>();
    try {
      const local = localStorage.getItem('statesync:device-label');
      if (local) labels.add(local);
    } catch {
      /* ignore */
    }
    for (const peer of session.awarenessPeers ?? []) {
      labels.add(peer.label);
    }
    if (workspace) {
      for (const version of workspace.draft.note.versions) {
        if (version.authorLabel && version.authorLabel !== 'Starting note') {
          labels.add(version.authorLabel);
        }
      }
    }
    if (labels.size === 0) labels.add('This device');
    return [...labels];
  }, [workspace, session.awarenessPeers]);

  if (session.error && !session.localReady) {
    return (
      <main className="loading-screen">
        <div className="loading-mark">S</div>
        <h1>Workspace needs attention</h1>
        <p>{session.error}</p>
      </main>
    );
  }

  if (session.error && session.localReady && !workspace) {
    return (
      <main className="loading-screen">
        <div className="loading-mark">S</div>
        <h1>We kept your workspace safe</h1>
        <p>{session.error}</p>
        <p>Nothing was replaced. Open a different workspace ID or recover the original saved data.</p>
      </main>
    );
  }

  if (!session.localReady || !workspace) {
    return (
      <main className="loading-screen">
        <div className="loading-mark">S</div>
        <div className="loading-spinner" />
        <h1>Picking up where you left off</h1>
        <p>Restoring this device’s saved workspace…</p>
        <StatusBar localReady={session.localReady} connection={session.connection} synced={session.synced} />
      </main>
    );
  }

  const selectedWidget =
    workspace.dashboard.widgets.find((item) => item.id === workspace.ui.selectedWidgetId) ??
    workspace.dashboard.widgets[0] ??
    null;

  const lastDeviceLabel =
    workspace.draft.note.versions[workspace.draft.note.versions.length - 1]?.authorLabel ||
    deviceLabels[0] ||
    'This device';

  const unsavedSummary = `${workspace.dashboard.widgets.length} widgets${
    workspace.draft.temporaryCalculation ? ' · active calculation' : ''
  }`;

  const hasAnyConflict = workspace.draft.note.hasConflict || fieldConflicts.length > 0;

  const handleContinue = () => {
    const targetId = workspace.draft.note.hasConflict
      ? 'note-conflict'
      : fieldConflicts.length > 0
        ? 'field-conflicts'
        : 'dashboard-editor';
    const target = document.getElementById(targetId);
    target?.scrollIntoView({ behavior: 'smooth' });
    target?.focus();
    if (!hasAnyConflict && selectedWidget) {
      setPulsingWidgetId(selectedWidget.id);
      window.setTimeout(() => setPulsingWidgetId(null), 1500);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell">
        <aside className="rail" aria-label="Workspace navigation">
          <a className="brand-mark" href="#dashboard-editor" aria-label="StateSync dashboard">
            S
          </a>
          <div className="rail-divider" />
          <nav className="rail-nav">
            <a className="rail-button active" href="#dashboard-editor" aria-label="Dashboard" aria-current="page" title="Dashboard">
              <LayoutDashboard size={18} />
            </a>
            <button
              className="rail-button"
              type="button"
              aria-label="Focus filters"
              title="Toggle filters"
              onClick={() => update(['ui', 'openPanel'], workspace.ui.openPanel === 'filters' ? null : 'filters')}
            >
              <Filter size={18} />
            </button>
            <button
              className="rail-button"
              type="button"
              aria-label="Focus working notes"
              title="Working notes"
              onClick={() => document.getElementById('working-notes')?.scrollIntoView({ behavior: 'smooth' })}
            >
              <StickyNote size={18} />
            </button>
          </nav>
          <div className="rail-bottom">
            <button
              className="rail-button"
              type="button"
              aria-label="Workspace status information"
              title="Sync info"
              onClick={() => document.getElementById('sync-status')?.scrollIntoView({ behavior: 'smooth' })}
            >
              <Info size={18} />
            </button>
          </div>
        </aside>

        <main className="main-area">
          <TopBar
            workspaceId={workspaceId}
            dashboardTitle={workspace.dashboard.title}
            localReady={session.localReady}
            connection={session.connection}
            synced={session.synced}
            hasConflict={hasAnyConflict}
            browserOnline={browserOnline}
            simulatedOffline={session.simulatedOffline}
            onToggleSimulatedOffline={session.toggleSimulatedOffline}
            deviceLabels={deviceLabels}
            theme={theme}
            onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            onConflictClick={() =>
              document
                .getElementById(fieldConflicts.length > 0 ? 'field-conflicts' : 'note-conflict')
                ?.scrollIntoView({ behavior: 'smooth' })
            }
          />

          <div className="page-content">
            <ResumeBanner
              dashboardTitle={workspace.dashboard.title}
              stage={workspace.workflow.stage}
              selectedWidget={selectedWidget}
              hasConflict={hasAnyConflict}
              unsavedSummary={unsavedSummary}
              lastDeviceLabel={lastDeviceLabel}
              onContinue={handleContinue}
            />

            <WorkflowStepper stage={workspace.workflow.stage} onChangeStage={moveStage} />

            <FieldConflictBanner conflicts={fieldConflicts} onResolve={handleResolveFieldConflict} />

            {localError && (
              <p
                role="alert"
                style={{
                  margin: 0,
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--status-err-bg)',
                  border: '1px solid var(--status-err-border)',
                  color: 'var(--status-err)',
                  fontSize: 13,
                }}
              >
                {localError}
              </p>
            )}

            <div className="workspace-layout">
              <div className="workspace-main-col">
                <div className="section-header">
                  <div>
                    <h2>Your dashboard</h2>
                    <p>All widget edits, filters, and selections sync across connected devices.</p>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!canUndo}
                      aria-label="Undo last local change"
                      title="Undo"
                      onClick={() => undoManager.undo()}
                    >
                      <Undo2 size={14} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!canRedo}
                      aria-label="Redo local change"
                      title="Redo"
                      onClick={() => undoManager.redo()}
                    >
                      <Redo2 size={14} />
                    </Button>
                    <Button
                      variant="secondary"
                      aria-expanded={workspace.ui.openPanel === 'filters'}
                      aria-controls="filters-section"
                      onClick={() =>
                        update(['ui', 'openPanel'], workspace.ui.openPanel === 'filters' ? null : 'filters')
                      }
                    >
                      <Filter size={14} />
                      Filters {Object.keys(workspace.filters).length}
                    </Button>
                    <Button
                      variant="primary"
                      aria-expanded={widgetChooserOpen}
                      onClick={() => setWidgetChooserOpen((open) => !open)}
                    >
                      <Plus size={15} />
                      Add widget
                    </Button>
                  </div>
                </div>

                {workspace.ui.openPanel === 'filters' && (
                  <section className="filter-bar" id="filters-section">
                    <div style={{ minWidth: 180, flex: 1 }}>
                      <Select
                        id="period-filter"
                        label="Reporting period"
                        value={workspace.filters.period ?? 'Last 30 days'}
                        options={['Last 7 days', 'Last 30 days', 'This quarter', 'Year to date']}
                        onChange={(val) => update(['filters', 'period'], val, 'Reporting period filter')}
                      />
                    </div>
                    <div style={{ minWidth: 180, flex: 1 }}>
                      <Select
                        id="region-filter"
                        label="Region"
                        value={workspace.filters.region ?? 'All regions'}
                        options={['All regions', 'North', 'South', 'East', 'West']}
                        onChange={(val) => update(['filters', 'region'], val, 'Region filter')}
                      />
                    </div>
                  </section>
                )}

                <WidgetGrid
                  widgets={workspace.dashboard.widgets}
                  selectedWidgetId={workspace.ui.selectedWidgetId}
                  pulsingWidgetId={pulsingWidgetId}
                  onSelect={(id) => {
                    update(['ui', 'selectedWidgetId'], id);
                    session.setLocalAwareness?.(id);
                  }}
                  onRemove={removeWidgetFromWorkspace}
                  onOpenChooser={() => setWidgetChooserOpen(true)}
                  onUpdateConfig={(widgetId, key, val) => {
                    updateWidgetConfig(doc, widgetId, key, val);
                    const w = workspace.dashboard.widgets.find((item) => item.id === widgetId);
                    const wName = String(w?.config.label ?? widgetId);
                    recordFieldEdit(doc, `widget-config:${widgetId}:${key}`, `${wName} (${key})`, String(val), editEpochRef.current);
                  }}
                  onUpdateChartPoint={(widgetId, pointId, patch) => {
                    updateChartPoint(doc, widgetId, pointId, patch);
                    const w = workspace.dashboard.widgets.find((item) => item.id === widgetId);
                    const wName = String(w?.config.label ?? widgetId);
                    if (patch.label !== undefined) {
                      recordFieldEdit(doc, `chart-point:${widgetId}:${pointId}:label`, `${wName} point label`, patch.label, editEpochRef.current);
                    }
                    if (patch.value !== undefined) {
                      recordFieldEdit(doc, `chart-point:${widgetId}:${pointId}:value`, `${wName} point value`, String(patch.value), editEpochRef.current);
                    }
                  }}
                  onAddChartPoint={(widgetId) => addChartPoint(doc, widgetId)}
                  onRemoveChartPoint={(widgetId, pointId) => removeChartPoint(doc, widgetId, pointId)}
                  onUpdateTableCell={(widgetId, rowId, columnId, val) => {
                    updateTableCell(doc, widgetId, rowId, columnId, val);
                    const w = workspace.dashboard.widgets.find((item) => item.id === widgetId);
                    const wName = String(w?.config.label ?? widgetId);
                    recordFieldEdit(doc, `table-cell:${widgetId}:${rowId}:${columnId}`, `${wName} (${columnId})`, val, editEpochRef.current);
                  }}
                  onAddTableRow={(widgetId) => addTableRow(doc, widgetId)}
                />

                <NotesCard
                  note={workspace.draft.note}
                  noteText={noteText}
                  noteBranchId={noteBranchId}
                  mergeDraft={mergeDraft}
                  temporaryCalculation={workspace.draft.temporaryCalculation}
                  synced={session.synced}
                  isOnline={browserOnline && session.connection === 'connected'}
                  onEditNote={editNote}
                  onChangeMergeDraft={setMergeDraft}
                  onChooseBranch={chooseNoteBranch}
                  onKeepBranch={keepNoteBranch}
                  onResolveCombined={resolveConflict}
                  onChangeCalculation={(val) => update(['draft', 'temporaryCalculation'], val, 'Temporary calculation')}
                />

                <Card>
                  <TextField
                    id="dashboard-title"
                    label="Dashboard name"
                    value={workspace.dashboard.title}
                    maxLength={MAX_TITLE_LENGTH}
                    required
                    onChange={(val) => update(['dashboard', 'title'], val, 'Dashboard name')}
                  />
                </Card>
              </div>

              <aside className="workspace-side-col">
                <DeviceShare
                  shareUrl={shareUrl}
                  roomInput={roomInput}
                  copied={copyMessage.startsWith('Workspace link copied')}
                  copyMessage={copyMessage}
                  onChangeRoomInput={setRoomInput}
                  onCopyLink={() => void copyJoinLink()}
                  onJoinWorkspace={joinWorkspace}
                />

                <ActivityTimeline events={events} />
              </aside>
            </div>

            <footer
              id="sync-status"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                fontSize: 12,
                color: 'var(--text-muted)',
                borderTop: '1px solid var(--border-subtle)',
                paddingTop: 16,
              }}
            >
              <span>StateSync · Work, uninterrupted.</span>
              <span>Device-local IndexedDB · Live Yjs WebSocket relay · Memory-only server</span>
            </footer>
          </div>

          <div className="bottom-status">
            <StatusBar localReady={session.localReady} connection={session.connection} synced={session.synced} />
          </div>
        </main>

        {widgetChooserOpen && (
          <div
            className="modal-backdrop"
            role="presentation"
            onClick={(event) => {
              if (event.target === event.currentTarget) setWidgetChooserOpen(false);
            }}
          >
            <section className="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="widget-chooser-title">
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div className="resume-kicker">Build your dashboard</div>
                  <h2 id="widget-chooser-title" style={{ margin: 0, fontSize: 18 }}>
                    Choose a widget
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                    Every widget is editable and included in workspace sync.
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Close widget chooser"
                  onClick={() => setWidgetChooserOpen(false)}
                >
                  <X size={16} />
                </Button>
              </div>

              <div className="chooser-options">
                <button type="button" className="chooser-option" onClick={() => addWidgetToWorkspace('metric')}>
                  <TrendingUp size={18} style={{ color: 'var(--accent)' }} />
                  <strong>Metric</strong>
                  <small style={{ color: 'var(--text-muted)' }}>Track a number and its change</small>
                </button>
                <button type="button" className="chooser-option" onClick={() => addWidgetToWorkspace('chart')}>
                  <BarChart3 size={18} style={{ color: 'var(--accent)' }} />
                  <strong>Chart</strong>
                  <small style={{ color: 'var(--text-muted)' }}>Edit labels and data points</small>
                </button>
                <button type="button" className="chooser-option" onClick={() => addWidgetToWorkspace('table')}>
                  <Table2 size={18} style={{ color: 'var(--accent)' }} />
                  <strong>Table</strong>
                  <small style={{ color: 'var(--text-muted)' }}>Build a small editable dataset</small>
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button variant="secondary" onClick={() => setWidgetChooserOpen(false)}>
                  Cancel
                </Button>
              </div>
            </section>
          </div>
        )}

        <ToastStack
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
        />
      </div>
    </MotionConfig>
  );
}
