import { useCallback, useEffect, useMemo, useState } from 'react';
import * as Y from 'yjs';
import { IndexeddbPersistence } from 'y-indexeddb';
import { WebsocketProvider } from 'y-websocket';
import { initializeWorkspace, isUnsupportedDocument, migrateWorkspaceDocument, readWorkspace, updateDeviceNoteDraft } from '../model/workspace';
import { isValidWorkspaceId, type WorkspaceState } from '../model/schema';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

export interface WorkspaceSession {
  workspaceId: string;
  workspace: WorkspaceState | null;
  localReady: boolean;
  connection: ConnectionState;
  synced: boolean;
  error: string | null;
  doc: Y.Doc;
  resetWorkspace: () => void;
  refresh: () => void;
}

function syncServerUrl(): string {
  const configured = import.meta.env.VITE_SYNC_URL?.trim();
  if (configured) return configured.replace(/\/$/, '');
  if (typeof window === 'undefined') return 'ws://localhost:1234';
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.hostname}:1234`;
}

export function useWorkspace(workspaceId: string): WorkspaceSession {
  const [revision, setRevision] = useState(0);
  const [localReady, setLocalReady] = useState(false);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [synced, setSynced] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);

  const doc = useMemo(() => new Y.Doc(), [workspaceId, revision]);

  const refresh = useCallback(() => {
    setWorkspace(readWorkspace(doc, workspaceId));
  }, [doc, workspaceId]);

  useEffect(() => {
    let active = true;
    setLocalReady(false);
    setConnection('connecting');
    setSynced(false);
    setError(null);
    setWorkspace(null);

    if (!isValidWorkspaceId(workspaceId)) {
      setError('Workspace IDs can use letters, numbers, hyphens, and underscores (up to 64 characters).');
      return () => { active = false; doc.destroy(); };
    }

    let localReadyForEdits = false;
    let workspaceInitialized = false;
    const persistence = new IndexeddbPersistence(`statesync:${workspaceId}:v1`, doc);
    const provider = new WebsocketProvider(syncServerUrl(), workspaceId, doc, { maxBackoffTime: 5000 });
    const onDocumentUpdate = () => {
      if (!active || !persistence.synced) return;
      migrateWorkspaceDocument(doc, workspaceId);
      if (isUnsupportedDocument(doc, workspaceId)) {
        setError('This workspace has an unsupported or invalid saved format. Its contents were not replaced.');
        setWorkspace(null);
        return;
      }
      const current = readWorkspace(doc, workspaceId);
      if (current) setWorkspace(current);
    };
    const onStatus = ({ status }: { status: ConnectionState }) => {
      if (active) setConnection(status);
    };
    const onSync = (isSynced: boolean) => {
      if (active) setSynced(isSynced);
    };
    const onConnectionError = () => {
      if (active) {
        setConnection('disconnected');
        setSynced(false);
      }
    };
    const onPersistenceError = (reason: unknown) => {
      if (active) setError(`Local browser storage could not be opened: ${reason instanceof Error ? reason.message : String(reason)}`);
    };

    doc.on('update', onDocumentUpdate);
    persistence.on('synced', () => {
      if (!active) return;
      localReadyForEdits = true;
      setLocalReady(true);
      migrateWorkspaceDocument(doc, workspaceId);
      if (isUnsupportedDocument(doc, workspaceId)) {
        setError('This workspace has an unsupported or invalid saved format. Its contents were not replaced.');
        return;
      }
      try {
        const note = readWorkspace(doc, workspaceId)?.draft.note;
        const storageKey = `statesync:${workspaceId}:note-branch`;
        const branchId = sessionStorage.getItem(storageKey);
        if (note && !note.versions.some((version) => version.id === branchId) && note.currentVersionIds.length > 0) {
          const currentText = note.versions.find((version) => version.id === note.currentVersionIds[0])?.text ?? '';
          updateDeviceNoteDraft(doc, workspaceId, null, note.currentVersionIds[0], currentText);
        }
      } catch { /* If session storage is disabled, leave the shared note untouched. */ }
      const restored = readWorkspace(doc, workspaceId);
      if (restored) setWorkspace(restored);
      else initializeEmptyWorkspace();
    });
    persistence.on('error', onPersistenceError);
    provider.on('status', onStatus);
    provider.on('sync', onSync);
    provider.on('connection-error', onConnectionError);

    function initializeEmptyWorkspace() {
      if (!active || !localReadyForEdits || workspaceInitialized || doc.getMap('workspace-v1').has('data')) return;
      workspaceInitialized = true;
      initializeWorkspace(doc, workspaceId);
      setWorkspace(readWorkspace(doc, workspaceId));
    }

    return () => {
      active = false;
      doc.off('update', onDocumentUpdate);
      provider.off('status', onStatus);
      provider.off('sync', onSync);
      provider.off('connection-error', onConnectionError);
      provider.destroy();
      void persistence.destroy();
      doc.destroy();
    };
  }, [doc, workspaceId]);

  const resetWorkspace = useCallback(() => {
    setError(null);
    setLocalReady(false);
    setConnection('connecting');
    setSynced(false);
    setRevision((value) => value + 1);
  }, []);

  return { workspaceId, workspace, localReady, connection, synced, error, doc, resetWorkspace, refresh };
}