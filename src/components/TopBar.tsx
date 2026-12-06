import { AlertTriangle, CheckCircle2, Moon, RefreshCw, Sun, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionState } from '../hooks/useWorkspace';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

interface TopBarProps {
  workspaceId: string;
  dashboardTitle: string;
  localReady: boolean;
  connection: ConnectionState;
  synced: boolean;
  hasConflict: boolean;
  browserOnline: boolean;
  simulatedOffline?: boolean;
  onToggleSimulatedOffline?: () => void;
  deviceLabels: string[];
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onConflictClick: () => void;
}

const DEVICE_COLORS = ['#3d6b4c', '#2563eb', '#d97706', '#9333ea'];

export function TopBar({
  workspaceId,
  dashboardTitle,
  localReady,
  connection,
  synced,
  hasConflict,
  browserOnline,
  simulatedOffline = false,
  onToggleSimulatedOffline,
  deviceLabels,
  theme,
  onToggleTheme,
  onConflictClick,
}: TopBarProps) {
  const effectiveOnline = browserOnline && !simulatedOffline && connection === 'connected';

  let statusTone: 'ok' | 'warn' | 'err' | 'info' = 'info';
  let statusText = 'Syncing…';
  let StatusIcon = RefreshCw;

  if (hasConflict) {
    statusTone = 'warn';
    statusText = 'Conflict needs review';
    StatusIcon = AlertTriangle;
  } else if (simulatedOffline || !browserOnline || connection === 'disconnected') {
    statusTone = 'warn';
    statusText = localReady ? 'Offline – saved on this device' : 'Offline';
    StatusIcon = WifiOff;
  } else if (connection === 'connected' && synced) {
    statusTone = 'ok';
    statusText = 'Online & synced';
    StatusIcon = CheckCircle2;
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="breadcrumbs" aria-label="Breadcrumb">
          <span>Workspace</span>
          <span aria-hidden="true">/</span>
          <strong>{dashboardTitle || 'Overview'}</strong>
        </div>
        <span className="workspace-pill" title={`Workspace ID: ${workspaceId}`}>
          <span
            className="device-dot"
            style={{ background: effectiveOnline ? 'var(--status-ok)' : 'var(--status-warn)' }}
          />
          {workspaceId}
        </span>
      </div>

      <div className="topbar-right">
        <div className="device-avatars" aria-label="Observed devices">
          {deviceLabels.slice(0, 3).map((label, index) => (
            <span key={label} className="device-avatar-chip" title={`Active or recent: ${label}`}>
              <span
                className="device-dot"
                style={{ background: DEVICE_COLORS[index % DEVICE_COLORS.length] }}
              />
              <span>{label}</span>
            </span>
          ))}
        </div>

        <div aria-live="polite">
          {hasConflict ? (
            <button
              type="button"
              onClick={onConflictClick}
              style={{ border: 0, background: 'transparent', padding: 0 }}
            >
              <Badge tone={statusTone}>
                <StatusIcon size={13} />
                {statusText}
              </Badge>
            </button>
          ) : (
            <Badge tone={statusTone}>
              <StatusIcon size={13} />
              {statusText}
            </Badge>
          )}
        </div>

        {onToggleSimulatedOffline ? (
          <Button
            variant={simulatedOffline ? 'danger' : 'secondary'}
            size="sm"
            onClick={onToggleSimulatedOffline}
            title="Disconnect or reconnect WebSocket sync to demo offline edits"
          >
            {simulatedOffline ? <WifiOff size={13} /> : <Wifi size={13} />}
            {simulatedOffline ? 'Go online' : 'Simulate offline'}
          </Button>
        ) : (
          <Badge tone={browserOnline ? 'neutral' : 'warn'} className="network-badge">
            {browserOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
            {browserOnline ? 'Browser online' : 'Browser offline'}
          </Badge>
        )}

        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </Button>
      </div>
    </header>
  );
}
