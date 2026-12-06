import http from 'node:http';
import { Pool } from 'pg';
import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const host = process.env.HOST ?? '0.0.0.0';
const port = Number(process.env.PORT ?? 1234);
const databaseUrl = process.env.DATABASE_URL?.trim();
const MAX_MESSAGE_BYTES = 1_000_000;
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_QUERY_AWARENESS = 3;

const pool = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      ssl:
        databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
          ? undefined
          : { rejectUnauthorized: false },
    })
  : null;

const dbReady: Promise<void> = pool
  ? pool
      .query(
        `CREATE TABLE IF NOT EXISTS statesync_rooms (
          workspace_id TEXT PRIMARY KEY,
          state BYTEA NOT NULL,
          summary JSONB,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE statesync_rooms ADD COLUMN IF NOT EXISTS summary JSONB;`,
      )
      .then(() => {
        console.log('Postgres persistence enabled (statesync_rooms table ready).');
      })
      .catch((error) => {
        console.error('Failed to initialize Postgres table; continuing in memory:', error);
      })
  : Promise.resolve();

type Client = WebSocket & { roomName?: string; awarenessIds?: Set<number> };
interface Room {
  doc: Y.Doc;
  awareness: awarenessProtocol.Awareness;
  clients: Set<Client>;
  loaded: Promise<void>;
  saveTimer?: ReturnType<typeof setTimeout>;
}
const rooms = new Map<string, Room>();

function send(socket: WebSocket, message: Uint8Array): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(message);
}

function awarenessMessage(room: Room, clients = [...room.awareness.getStates().keys()]): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(room.awareness, clients));
  return encoding.toUint8Array(encoder);
}

function extractRoomSummary(doc: Y.Doc, bytes: number): Record<string, unknown> {
  try {
    const data = doc.getMap('workspace-v1').get('data');
    if (data instanceof Y.Map) {
      const dashboard = data.get('dashboard');
      const workflow = data.get('workflow');
      const title = dashboard instanceof Y.Map ? dashboard.get('title') : undefined;
      const widgets = dashboard instanceof Y.Map ? dashboard.get('widgets') : undefined;
      const stage = workflow instanceof Y.Map ? workflow.get('stage') : undefined;
      return {
        title: typeof title === 'string' ? title : null,
        stage: typeof stage === 'string' ? stage : null,
        widgetCount: widgets instanceof Y.Array ? widgets.length : 0,
        bytes,
      };
    }
  } catch {
    /* ignore summary extraction errors */
  }
  return { bytes };
}

async function saveRoomToDb(name: string, doc: Y.Doc): Promise<void> {
  if (!pool) return;
  try {
    await dbReady;
    const state = Buffer.from(Y.encodeStateAsUpdate(doc));
    const summary = JSON.stringify(extractRoomSummary(doc, state.length));
    await pool.query(
      `INSERT INTO statesync_rooms (workspace_id, state, summary, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (workspace_id)
       DO UPDATE SET state = EXCLUDED.state, summary = EXCLUDED.summary, updated_at = NOW()`,
      [name, state, summary],
    );
  } catch (error) {
    console.warn(`Failed to persist room "${name}":`, error instanceof Error ? error.message : error);
  }
}

function scheduleRoomSave(name: string, room: Room): void {
  if (!pool) return;
  if (room.saveTimer) clearTimeout(room.saveTimer);
  room.saveTimer = setTimeout(() => {
    room.saveTimer = undefined;
    void saveRoomToDb(name, room.doc);
  }, 1000);
}

function getRoom(name: string): Room {
  let room = rooms.get(name);
  if (!room) {
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    awareness.setLocalState(null);

    const loaded = pool
      ? dbReady
          .then(() =>
            pool.query<{ state: Buffer }>('SELECT state FROM statesync_rooms WHERE workspace_id = $1', [name]),
          )
          .then((result) => {
            const saved = result.rows[0]?.state;
            if (saved && saved.length > 0) {
              Y.applyUpdate(doc, new Uint8Array(saved), 'db-hydrate');
            }
          })
          .catch((error) => {
            console.warn(`Failed to load room "${name}" from DB:`, error instanceof Error ? error.message : error);
          })
      : Promise.resolve();

    room = { doc, awareness, clients: new Set(), loaded };

    doc.on('update', (update: Uint8Array, origin: unknown) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      const message = encoding.toUint8Array(encoder);
      for (const client of room!.clients) {
        if (client !== origin) send(client, message);
      }
      if (origin !== 'db-hydrate') {
        scheduleRoomSave(name, room!);
      }
    });

    awareness.on(
      'update',
      (
        { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
        origin: Client | null,
      ) => {
        const changed = added.concat(updated, removed);
        if (changed.length === 0) return;
        const message = awarenessMessage(room!, changed);
        for (const client of room!.clients) if (client !== origin) send(client, message);
      },
    );

    rooms.set(name, room);
  }
  return room;
}

const server = http.createServer((request, response) => {
  if (request.url === '/health' || request.url === '/') {
    response.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    response.end(
      JSON.stringify({
        status: 'ok',
        transport: 'websocket',
        durability: pool ? 'postgres' : 'memory-only',
        rooms: rooms.size,
      }),
    );
    return;
  }
  response.writeHead(404);
  response.end('Not found');
});

const websocketServer = new WebSocketServer({ server, maxPayload: MAX_MESSAGE_BYTES });

websocketServer.on('connection', (rawSocket, request) => {
  const roomName = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname.slice(1));
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(roomName)) {
    rawSocket.close(1008, 'Invalid workspace ID');
    return;
  }
  const socket = rawSocket as Client;
  const room = getRoom(roomName);
  socket.roomName = roomName;
  socket.awarenessIds = new Set();
  room.clients.add(socket);

  socket.on('message', (rawData) => {
    void (async () => {
      try {
        await room.loaded;
        const data = new Uint8Array(rawData as Buffer);
        const decoder = decoding.createDecoder(data);
        const messageType = decoding.readVarUint(decoder);

        if (messageType === MESSAGE_SYNC) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MESSAGE_SYNC);
          const syncMessageType = syncProtocol.readSyncMessage(decoder, encoder, room.doc, socket);
          if (encoding.length(encoder) > 1) send(socket, encoding.toUint8Array(encoder));
          if (syncMessageType === syncProtocol.messageYjsSyncStep1) {
            const response = encoding.createEncoder();
            encoding.writeVarUint(response, MESSAGE_SYNC);
            syncProtocol.writeSyncStep1(response, room.doc);
            send(socket, encoding.toUint8Array(response));
          }
        } else if (messageType === MESSAGE_AWARENESS) {
          const update = decoding.readVarUint8Array(decoder);
          const awarenessDecoder = decoding.createDecoder(update);
          const clientCount = decoding.readVarUint(awarenessDecoder);
          for (let index = 0; index < clientCount; index += 1) {
            socket.awarenessIds?.add(decoding.readVarUint(awarenessDecoder));
            decoding.readVarUint(awarenessDecoder);
            decoding.readVarString(awarenessDecoder);
          }
          awarenessProtocol.applyAwarenessUpdate(room.awareness, update, socket);
        } else if (messageType === MESSAGE_QUERY_AWARENESS) {
          const encoder = encoding.createEncoder();
          encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
          encoding.writeVarUint8Array(
            encoder,
            awarenessProtocol.encodeAwarenessUpdate(room.awareness, [...room.awareness.getStates().keys()]),
          );
          send(socket, encoding.toUint8Array(encoder));
        }
      } catch (error) {
        console.warn('Ignoring malformed sync frame:', error instanceof Error ? error.message : error);
      }
    })();
  });

  socket.on('close', () => {
    room.clients.delete(socket);
    const ids = [...(socket.awarenessIds ?? [])];
    if (ids.length > 0) awarenessProtocol.removeAwarenessStates(room.awareness, ids, null);
    if (room.clients.size === 0) {
      awarenessProtocol.removeAwarenessStates(room.awareness, [...room.awareness.getStates().keys()], null);
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = undefined;
        void saveRoomToDb(roomName, room.doc);
      }
    }
  });
});

server.listen(port, host, () => {
  console.log(`StateSync Yjs WebSocket server listening on http://${host}:${port}`);
  console.log(
    pool
      ? 'Room documents persist to Postgres via DATABASE_URL.'
      : 'Room documents are memory-only; set DATABASE_URL for persistent storage.',
  );
});

async function shutdown(): Promise<void> {
  websocketServer.close();
  await Promise.all(
    [...rooms.entries()].map(async ([name, room]) => {
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = undefined;
      }
      await saveRoomToDb(name, room.doc);
      room.awareness.destroy();
      room.doc.destroy();
    }),
  );
  if (pool) await pool.end();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
