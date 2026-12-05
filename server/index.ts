import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

const host = process.env.HOST ?? '0.0.0.0';
const port = Number(process.env.PORT ?? 1234);
const MAX_MESSAGE_BYTES = 1_000_000;
const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_QUERY_AWARENESS = 3;

type Client = WebSocket & { roomName?: string; awarenessIds?: Set<number> };
interface Room { doc: Y.Doc; awareness: awarenessProtocol.Awareness; clients: Set<Client> }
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

function getRoom(name: string): Room {
  let room = rooms.get(name);
  if (!room) {
    const doc = new Y.Doc();
    const awareness = new awarenessProtocol.Awareness(doc);
    awareness.setLocalState(null);
    room = { doc, awareness, clients: new Set() };
    doc.on('update', (update: Uint8Array, origin: Client | null) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      const message = encoding.toUint8Array(encoder);
      for (const client of room!.clients) if (client !== origin) send(client, message);
    });
    awareness.on('update', ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: Client | null) => {
      const changed = added.concat(updated, removed);
      if (changed.length === 0) return;
      const message = awarenessMessage(room!, changed);
      for (const client of room!.clients) if (client !== origin) send(client, message);
    });
    rooms.set(name, room);
  }
  return room;
}

const server = http.createServer((request, response) => {
  if (request.url === '/health' || request.url === '/') {
    response.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
    response.end(JSON.stringify({ status: 'ok', transport: 'websocket', durability: 'memory-only', rooms: rooms.size }));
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
    try {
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
        encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(room.awareness, [...room.awareness.getStates().keys()]));
        send(socket, encoding.toUint8Array(encoder));
      }
    } catch (error) {
      console.warn('Ignoring malformed sync frame:', error instanceof Error ? error.message : error);
    }
  });

  socket.on('close', () => {
    room.clients.delete(socket);
    const ids = [...(socket.awarenessIds ?? [])];
    if (ids.length > 0) awarenessProtocol.removeAwarenessStates(room.awareness, ids, null);
    if (room.clients.size === 0) {
      awarenessProtocol.removeAwarenessStates(room.awareness, [...room.awareness.getStates().keys()], null);
    }
  });
});

server.listen(port, host, () => {
  console.log(`StateSync Yjs WebSocket server listening on http://${host}:${port}`);
  console.log('Room documents are memory-only; restarting this server clears server-side room state.');
});

function shutdown(): void {
  websocketServer.close();
  server.close(() => {
    for (const room of rooms.values()) {
      room.awareness.destroy();
      room.doc.destroy();
    }
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);