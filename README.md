# StateSync Web

StateSync Web is a small offline-first dashboard editor that restores a user's in-progress workspace across reloads, connectivity loss, and separate devices. Its goal is to demonstrate **operational-state recovery**, not merely loading a saved dashboard: the demo includes layout, filters, selected widget, unfinished notes, and current workflow stage.

> **Scope:** The initial app, sync server, control fixes, offline-first initialization, and tests are implemented. Automated tests cover disjoint Yjs edits and WebSocket disconnect/reconnect merging; the production build passes. Browser IndexedDB reload and the owner's phone/network remain manual checks.

## Planned demo

1. Open a workspace on Device A and edit its dashboard, filters, selected widget, note, and stage.
2. Observe local persistence and the sync connection status.
3. Open the same workspace on Device B using its workspace ID or join link. Verify that remote changes appear.
4. Disconnect Device A, make an edit, and verify it remains usable and locally persisted.
5. Reconnect and verify that the offline edit is synchronized and both replicas converge.
6. Make concurrent edits to demonstrate Yjs merge behavior and display a clear status/notice. The app must not claim to implement field-level history or user attribution unless those features are actually built.

## Planned technology

- **React, TypeScript, Vite:** browser UI and development/build tooling.
- **Yjs:** shared document model and deterministic merging of concurrent updates.
- **y-indexeddb:** per-device offline persistence.
- **y-websocket:** communication with a WebSocket sync server.
- **Node.js sync server:** a small Yjs WebSocket server reachable from both devices.

See [Architecture](ARCHITECTURE.md) for what each layer guarantees and [Build plan](BUILD_PLAN.md) for the original implementation plan.

## Prerequisites and eventual local commands

The app requires Node.js and npm. From this folder, install dependencies with `npm install`. Start the sync server with `npm run server` and the Vite client in a second terminal with `npm run dev`. Open the URL printed by Vite (normally `http://localhost:5173`). For production compilation run `npm run build`; run automated tests with `npm test`.

## Demo network requirements

Cross-device synchronization requires both browsers to reach the same running WebSocket server and to open the same workspace ID. By default, the client connects to the frontend host's hostname on port `1234`. Run `npm run server` on the host computer, allow inbound connections to port `1234` through the firewall, and open the Vite site on Device B using the host's LAN IP (not `localhost`). Alternatively set `VITE_SYNC_URL` in a `.env` file to the server's reachable `ws://` or `wss://` address before starting Vite. The project owner confirmed same-network access from a phone; repeat on the intended judging network if it differs.

IndexedDB provides local recovery on each browser profile; it does **not** synchronize devices. A memory-only server relays live updates but loses its room state when it restarts. Persistent server-side storage is a separate capability and will not be claimed unless implemented and tested.

## Documents

- [Architecture and data flow](ARCHITECTURE.md)
- [State schema and validation](STATE_SCHEMA.md)
- [Two-day build plan](BUILD_PLAN.md)
- [Test and demo plan](TEST_PLAN.md)

## Important limitations

The sync server stores room state in memory only. Connected devices synchronize live, and each browser profile stores its own workspace in IndexedDB. Restarting the server clears server-side room state; a new device cannot fetch old data unless a device with a local copy reconnects. The server has no authentication or room authorization: use non-sensitive demo data only. Remote sync needs network access; offline edits remain on that browser until reconnection.