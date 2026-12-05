import { useEffect, useState } from 'react';
import { StatusBar } from './components/StatusBar';
import { WidgetCard } from './components/WidgetCard';
import { useWorkspace } from './hooks/useWorkspace';
import { addWidget, removeWidget, updateWidgetConfig, updateWorkspaceField } from './model/workspace';
import { isValidWorkspaceId, MAX_CALCULATION_LENGTH, MAX_NOTE_LENGTH, MAX_TITLE_LENGTH, type WorkflowStage } from './model/schema';
const DEFAULT_ROOM = 'my-dashboard';

function roomFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('workspace') ?? DEFAULT_ROOM;
}

export default function App() {
  const [workspaceId, setWorkspaceId] = useState(roomFromUrl);
  const [roomInput, setRoomInput] = useState(roomFromUrl);
  const [copyMessage, setCopyMessage] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const session = useWorkspace(workspaceId);
  const { workspace, doc } = session;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set('workspace', workspaceId);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    setRoomInput(workspaceId);
  }, [workspaceId]);

  useEffect(() => {
    if (!copyMessage) return;
    const timeout = window.setTimeout(() => setCopyMessage(''), 2200);
    return () => window.clearTimeout(timeout);
  }, [copyMessage]);

  const update = (path: string[], value: unknown) => {
    try { setLocalError(null); updateWorkspaceField(doc, path, value); }
    catch (error) { setLocalError(error instanceof Error ? error.message : 'Could not update workspace.'); }
  };

  const joinWorkspace = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = roomInput.trim();
    if (!isValidWorkspaceId(next)) { setLocalError('Use 1–64 letters, numbers, hyphens, or underscores for the workspace ID.'); return; }
    setLocalError(null);
    setCopyMessage('');
    setWorkspaceId(next);
  };

  const copyJoinLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyMessage('Workspace link copied');
    } catch {
      setCopyMessage('Clipboard unavailable — copy the link shown here');
    }
  };

  const removeWidgetFromWorkspace = (widgetId: string) => {
    setLocalError(null);
    removeWidget(doc, widgetId);
  };

  const addWidgetToWorkspace = () => {
    try {
      setLocalError(null);
      const widget = addWidget(doc);
      update(['ui', 'selectedWidgetId'], widget.id);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : 'Could not add widget.');
    }
  };

  const moveStage = (stage: WorkflowStage) => update(['workflow', 'stage'], stage);

  if (session.error && !session.localReady) {
    return <main className="loading-screen"><div className="loading-mark">S</div><h1>Workspace needs attention</h1><p>{session.error}</p></main>;
  }

  if (session.error && session.localReady && !workspace) {
    return (
      <main className="loading-screen"><div className="loading-mark">S</div><h1>We kept your workspace safe</h1><p>{session.error}</p><p>Nothing was replaced. Open a different workspace ID or recover the original saved data.</p></main>
    );
  }

  if (!session.localReady || !workspace) {
    return <main className="loading-screen"><div className="loading-mark">S</div><div className="loading-spinner" /><h1>Picking up where you left off</h1><p>Restoring this device’s saved workspace…</p><StatusBar localReady={session.localReady} connection={session.connection} synced={session.synced} /></main>;
  }

  const selectedWidget = workspace.dashboard.widgets.find((item) => item.id === workspace.ui.selectedWidgetId) ?? workspace.dashboard.widgets[0] ?? null;
  const shareUrl = `${window.location.origin}${window.location.pathname}?workspace=${encodeURIComponent(workspaceId)}`;

  return (
    <div className="app-shell">
      <aside className="rail" aria-label="Workspace navigation">
        <a className="brand-mark" href="#home" aria-label="StateSync dashboard">S</a>
        <div className="rail-rule" />
        <a className="rail-button active rail-link" href="#dashboard-editor" aria-label="Dashboard" aria-current="page" title="Dashboard"><span>▦</span></a>
        <button className="rail-button" type="button" aria-label="Focus filters" title="Show dashboard filters" onClick={() => document.getElementById('filters-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><span>☷</span></button>
        <button className="rail-button" type="button" aria-label="Focus working notes" title="Show working notes" onClick={() => document.getElementById('working-notes')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><span>◷</span></button>
        <div className="rail-bottom"><span className="avatar avatar-rail" aria-label="Demo user Manu">M</span><button className="rail-button" type="button" aria-label="Workspace status information" title="Local saves are stored in this browser. Live sync uses the connected WebSocket server; the server currently stores data in memory only." onClick={() => document.getElementById('sync-status')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}><span>ⓘ</span></button></div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>Overview</strong><span className="workspace-badge"><span className="tiny-dot" />{workspaceId}</span></div>
          <div className="topbar-actions"><span className="avatar avatar-small" aria-hidden="true">M</span><span className="user-name">Manu S. <span className="demo-label">DEMO</span></span><span className="topbar-divider" /><a className="icon-button help-button" aria-label="Read project and sync limitations" title="About this demo: device-local IndexedDB plus a memory-only WebSocket sync server." href="#sync-status">?</a></div>
        </header>

        <div className="page-content">
          <section className="welcome-row">
            <div><p className="eyebrow"><span className="eyebrow-mark">✳</span> YOUR WORKSPACE, IN SYNC</p><h1>Good morning, Manu <span className="wave">✳</span></h1><p className="welcome-subtitle">Your work is right where you left it. Pick up whenever you’re ready.</p></div>
            <div className="welcome-date"><span className="date-icon">◷</span><span>Tuesday, 12 December</span></div>
          </section>

          <section className="resume-card" aria-label="Restored working state">
            <div className="resume-icon"><span>↗</span></div>
            <div className="resume-copy"><span className="resume-kicker">PICKING UP WHERE YOU LEFT OFF</span><h2>You were designing this dashboard</h2><p>Your edits are saved and ready whenever you are.</p></div>
            <div className="resume-details"><div><span className="resume-detail-icon">▦</span><span>Stage</span><strong>{workspace.workflow.stage === 'design' ? 'Designing' : workspace.workflow.stage === 'review' ? 'In review' : 'Complete'}</strong></div><div><span className="resume-detail-icon">◉</span><span>Selected</span><strong>{selectedWidget ? String(selectedWidget.config.label ?? selectedWidget.kind) : 'No widget'}</strong></div></div>
            <button className="resume-button" type="button" onClick={() => { document.getElementById('dashboard-editor')?.scrollIntoView({ behavior: 'smooth' }); document.getElementById('dashboard-editor')?.focus(); }}>Continue working <span>→</span></button>
          </section>

          <div className="section-heading"><div><div className="heading-title-line"><h2>Your dashboard</h2><span className="live-badge"><span className="tiny-dot" />Live workspace</span></div><p>Make changes here and they’ll follow you to your next device.</p></div><div className="dashboard-actions"><button className="quiet-button" type="button" aria-expanded={workspace.ui.openPanel === 'filters'} aria-controls="filters-section" onClick={() => update(['ui', 'openPanel'], workspace.ui.openPanel === 'filters' ? null : 'filters')}><span>☷</span> Filters <span className="button-count">{Object.keys(workspace.filters).length}</span></button><button className="primary-button" type="button" onClick={addWidgetToWorkspace}><span>＋</span> Add widget</button></div></div>

          {localError && <p className="inline-error" role="alert">{localError}</p>}

          {workspace.ui.openPanel === 'filters' && <section className="filter-panel" id="filters-section"><div><label htmlFor="period-filter">Reporting period</label><select id="period-filter" value={workspace.filters.period ?? 'Last 30 days'} onChange={(event) => update(['filters', 'period'], event.target.value)}><option>Last 7 days</option><option>Last 30 days</option><option>This quarter</option><option>Year to date</option></select></div><div><label htmlFor="region-filter">Region</label><select id="region-filter" value={workspace.filters.region ?? 'All regions'} onChange={(event) => update(['filters', 'region'], event.target.value)}><option>All regions</option><option>North</option><option>South</option><option>East</option><option>West</option></select></div><span className="filter-sync-note">Filter choices sync with your workspace.</span></section>}

          <section className="widget-grid" id="dashboard-editor" aria-label="Dashboard widgets" tabIndex={-1}>
            {workspace.dashboard.widgets.map((widget) => <WidgetCard key={widget.id} widget={widget} selected={workspace.ui.selectedWidgetId === widget.id} onSelect={() => update(['ui', 'selectedWidgetId'], widget.id)} onRemove={() => removeWidgetFromWorkspace(widget.id)} />)}
            {workspace.dashboard.widgets.length === 0 && <div className="empty-widgets"><div className="empty-icon">▦</div><h3>Your dashboard is ready for ideas</h3><p>Add a widget to start shaping this workspace.</p><button className="primary-button" type="button" onClick={addWidgetToWorkspace}>＋ Add your first widget</button></div>}
          </section>

          {selectedWidget && <section className="selected-widget-settings"><div><h3>Selected widget</h3><p>These settings are part of the shared dashboard state.</p></div><label>Widget title<input value={String(selectedWidget.config.label ?? '')} maxLength={60} onChange={(event) => updateWidgetConfig(doc, selectedWidget.id, 'label', event.target.value)} /></label>{selectedWidget.kind === 'metric' && <label>Metric value<input value={String(selectedWidget.config.value ?? '')} maxLength={40} onChange={(event) => updateWidgetConfig(doc, selectedWidget.id, 'value', event.target.value)} /></label>}</section>}

          <section className="workspace-tools" id="workspace-tools">
            <div className="tool-card share-card"><div className="tool-heading"><span className="tool-icon share-icon">↗</span><div><h3>Continue on another device</h3><p>Join this exact workspace from your phone or another computer.</p></div></div><div className="share-row"><code>{shareUrl}</code><button className="quiet-button copy-button" type="button" onClick={() => void copyJoinLink()}>{copyMessage.startsWith('Workspace link copied') ? 'Copied!' : 'Copy link'}</button></div>{copyMessage && <p className="copy-feedback" role="status">{copyMessage}</p>}<div className="join-divider"><span>OR JOIN WITH A WORKSPACE ID</span></div><form className="join-form" onSubmit={joinWorkspace}><label className="sr-only" htmlFor="workspace-id">Workspace ID</label><input id="workspace-id" value={roomInput} onChange={(event) => setRoomInput(event.target.value)} maxLength={64} placeholder="e.g. my-dashboard" /><button className="quiet-button" type="submit">Open workspace</button></form></div>
            <div className="tool-card progress-card"><div className="tool-heading"><span className="tool-icon progress-icon">◷</span><div><h3>Your workflow</h3><p>Progress is shared with this workspace.</p></div></div><div className="workflow-steps">{(['design', 'review', 'complete'] as WorkflowStage[]).map((stage, index) => { const stages: WorkflowStage[] = ['design', 'review', 'complete']; const currentIndex = stages.indexOf(workspace.workflow.stage); return <button type="button" key={stage} aria-current={workspace.workflow.stage === stage ? 'step' : undefined} aria-label={`Set workflow stage to ${stage}`} className={`workflow-step ${workspace.workflow.stage === stage ? 'current' : index < currentIndex ? 'done' : ''}`} onClick={() => moveStage(stage)}><span className="step-marker">{index < currentIndex ? '✓' : index + 1}</span><span>{stage === 'design' ? 'Design' : stage === 'review' ? 'Review' : 'Complete'}</span></button>; })}</div></div>
          </section>

          <section className="notes-section" id="working-notes"><div className="notes-heading"><div><h2>Your working notes</h2><p>Unfinished thoughts are part of your workspace, too.</p></div><button className="quiet-button notes-toggle" type="button" onClick={() => document.getElementById('notes-input')?.focus()}>{workspace.ui.openPanel === 'notes' ? 'Close notes' : 'Edit notes'}</button></div><textarea id="notes-input" className="notes-input" aria-label="Unfinished working notes" maxLength={MAX_NOTE_LENGTH} value={workspace.draft.note} onChange={(event) => update(['draft', 'note'], event.target.value)} placeholder="Jot down an idea, a reminder, or the next thing you want to try…" /><div className="notes-footer"><span><span className="tiny-dot" /> Saved with your workspace</span><span>{workspace.draft.note.length}/{MAX_NOTE_LENGTH}</span></div><div className="calculation-row"><label htmlFor="calculation-input">Temporary calculation</label><input id="calculation-input" maxLength={MAX_CALCULATION_LENGTH} value={workspace.draft.temporaryCalculation} onChange={(event) => update(['draft', 'temporaryCalculation'], event.target.value)} placeholder="e.g. 24,300 × 1.18" /><span>Also syncs as you work</span></div></section>

          <section className="settings-row"><label htmlFor="dashboard-title">Dashboard name</label><input id="dashboard-title" value={workspace.dashboard.title} maxLength={MAX_TITLE_LENGTH} onChange={(event) => update(['dashboard', 'title'], event.target.value)} /></section>
          <footer className="page-footer" id="sync-status"><span>StateSync <span className="footer-separator">·</span> Work, uninterrupted.</span><span>Device-local save · Live WebSocket relay · No server backup</span></footer>
        </div>
        <div className="bottom-status"><StatusBar localReady={session.localReady} connection={session.connection} synced={session.synced} /><a className="bottom-help" aria-label="Read sync limitations" href="#sync-status" title="Read local storage and sync-server limitations">ⓘ</a></div>
      </main>
    </div>
  );
}