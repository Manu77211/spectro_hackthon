/* @vitest-environment node */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import * as encoding from 'lib0/encoding';
import * as syncProtocol from 'y-protocols/sync';
import { initializeWorkspace, readWorkspace, updateDeviceNoteDraft, updateWorkspaceField } from '../src/model/workspace';

const port = 13_400 + Math.floor(Math.random() * 500);
let serverProcess: ChildProcess;

async function waitForHealth(): Promise<void> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      if (response.ok) return;
    } catch { /* Wait for the child process to start. */ }
    await delay(100);
  }
  throw new Error('Sync server did not start');
}

function waitFor<T>(check: () => T | false, timeout = 5_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const value = check();
      if (value) { clearInterval(timer); resolve(value); }
      else if (Date.now() - started > timeout) { clearInterval(timer); reject(new Error('Timed out waiting for Yjs sync')); }
    }, 25);
  });
}

describe('Yjs WebSocket sync server', () => {
  beforeAll(async () => {
    serverProcess = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
      cwd: process.cwd(), env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
      stdio: 'ignore',
    });
    await waitForHealth();
  });

  afterAll(async () => {
    if (!serverProcess || serverProcess.killed) return;
    serverProcess.kill();
    await Promise.race([new Promise<void>((resolve) => serverProcess.once('exit', () => resolve())), delay(2_000)]);
  });

  it('synchronizes workspace updates bidirectionally between independent clients', async () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    initializeWorkspace(docA, 'server-test');
    const providerA = new WebsocketProvider(`ws://127.0.0.1:${port}`, 'server-test', docA, { disableBc: true, WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket });
    const providerB = new WebsocketProvider(`ws://127.0.0.1:${port}`, 'server-test', docB, { disableBc: true, WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket });
    try {
      await waitFor(() => providerA.wsconnected && providerB.wsconnected, 12_000);
      for (const provider of [providerA, providerB]) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, 0);
        syncProtocol.writeSyncStep1(encoder, provider.doc);
        provider.ws?.send(encoding.toUint8Array(encoder));
      }
      await waitFor(() => Boolean(readWorkspace(docB, 'server-test')), 12_000);
      const baseNoteId = readWorkspace(docA, 'server-test')!.draft.note.currentVersionIds[0];
      updateDeviceNoteDraft(docA, 'server-test', null, baseNoteId, 'Edited from client A');
      await waitFor(() => readWorkspace(docB, 'server-test')?.draft.note.versions.some((version) => version.text === 'Edited from client A'), 12_000);
      updateWorkspaceField(docB, ['filters', 'region'], 'North');
      await waitFor(() => readWorkspace(docA, 'server-test')?.filters.region === 'North', 12_000);
      expect(readWorkspace(docA, 'server-test')).toEqual(readWorkspace(docB, 'server-test'));
    } finally {
      providerA.destroy();
      providerB.destroy();
      docA.destroy();
      docB.destroy();
    }
  }, 15_000);

  it('reconnects an offline client and merges edits from both devices', async () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    initializeWorkspace(docA, 'reconnect-test');
    const providerA = new WebsocketProvider(`ws://127.0.0.1:${port}`, 'reconnect-test', docA, { disableBc: true, WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket });
    const providerB = new WebsocketProvider(`ws://127.0.0.1:${port}`, 'reconnect-test', docB, { disableBc: true, WebSocketPolyfill: WebSocket as unknown as typeof globalThis.WebSocket });
    try {
      await waitFor(() => providerA.wsconnected && providerB.wsconnected, 12_000);
      await waitFor(() => Boolean(readWorkspace(docB, 'reconnect-test')), 12_000);

      providerA.disconnect();
      await waitFor(() => !providerA.wsconnected);
      const baseNoteId = readWorkspace(docA, 'reconnect-test')!.draft.note.currentVersionIds[0];
      updateDeviceNoteDraft(docA, 'reconnect-test', null, baseNoteId, 'Changed while disconnected');
      updateWorkspaceField(docB, ['filters', 'region'], 'South');
      expect(readWorkspace(docB, 'reconnect-test')?.draft.note.versions.some((version) => version.text === 'Changed while disconnected')).toBe(false);

      providerA.connect();
      await waitFor(() => providerA.wsconnected && readWorkspace(docB, 'reconnect-test')?.draft.note.versions.some((version) => version.text === 'Changed while disconnected'), 12_000);
      await waitFor(() => readWorkspace(docA, 'reconnect-test')?.filters.region === 'South', 12_000);
      expect(readWorkspace(docA, 'reconnect-test')).toEqual(readWorkspace(docB, 'reconnect-test'));
    } finally {
      providerA.destroy();
      providerB.destroy();
      docA.destroy();
      docB.destroy();
    }
  }, 20_000);

  it('reports server durability accurately', async () => {
    const response = await fetch(`http://127.0.0.1:${port}/health`);
    expect(await response.json()).toMatchObject({ status: 'ok', durability: 'memory-only' });
  });
});