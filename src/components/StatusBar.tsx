import type { ConnectionState } from '../hooks/useWorkspace';

interface StatusBarProps {
  localReady: boolean;
  connection: ConnectionState;
  synced: boolean;
}

export function StatusBar({ localReady, connection, synced }: StatusBarProps) {
  const connectionText =
    connection === 'connected'
      ? synced
        ? 'Live sync connected'
        : 'Connected · syncing'
      : connection === 'connecting'
        ? 'Connecting to sync server'
        : 'Offline · edits stay on this device';

  return (
    <div className="status-bar" aria-label="Workspace status">
      <span
        className={`status-item ${localReady ? 'is-ready' : ''}`}
        title="This copy is stored in this browser profile's IndexedDB. It is not a cloud backup."
      >
        <span className={`status-dot ${localReady ? 'local-dot' : ''}`} />
        {localReady ? 'Saved on this device' : 'Restoring local work…'}
      </span>
      <span
        className={`status-item ${connection === 'connected' ? 'is-ready' : ''}`}
        title={
          connection === 'connected'
            ? 'The WebSocket connection is available. “Synced” means this client completed a sync exchange; the server currently keeps room data in memory only.'
            : 'Local edits remain in this browser profile and will be exchanged when the sync server is reachable.'
        }
      >
        <span className={`status-dot ${connection === 'connected' ? 'online-dot' : ''}`} />
        {connectionText}
      </span>
      <span className="server-note">Relay only · IndexedDB local persistence</span>
    </div>
  );
}
