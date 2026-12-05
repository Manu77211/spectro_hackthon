# Architecture

## Goals and boundaries

Build a demonstrable dashboard workspace whose **operational state** survives browser reloads and connectivity loss, synchronizes between two separate devices, and converges after concurrent edits. Keep the application deliberately small: one workspace/editor, a bounded state model, and visible connection/persistence/sync status.

The implementation has a reachable WebSocket network service, with the limitations below. Browser-local persistence alone is not cross-device sync.

## Components

```text
Device A browser                         Device B browser
React UI                                 React UI
  |                                        |
Y.Doc (shared workspace)                Y.Doc (same workspace ID)
  |                                        |
y-indexeddb (local replica)             y-indexeddb (local replica)
  |                                        |
y-websocket provider <---- WebSocket ----> y-websocket provider
                           |
                 Node.js Yjs WebSocket server
```

### Browser application

- React renders the editor from Yjs state; collaborative operational fields live in the document, not only in transient component state.
- A Yjs document represents one workspace. A validated workspace identifier selects the room/document.
- `y-indexeddb` persists updates separately in each browser profile, enabling local reload recovery and offline edits.
- `y-websocket` exchanges Yjs updates and awareness/status information with the server when connected.
- UI status should distinguish **local persistence available/initializing**, **WebSocket connected/disconnected**, and **local unsynced work if measurable**. Do not equate server connection with durable server storage.

### Sync server

- A small Node.js process hosts a Yjs-compatible WebSocket endpoint; both clients join the same room using the same workspace ID.
- The implemented Node.js server relays Yjs updates and awareness data between connected clients. Room state is held in memory: a server restart may erase server-held room state. Each previously visited device can still have its own IndexedDB copy.
- If time allows and deployment is needed, add server persistence only as a separately tested milestone. Document the selected persistence mechanism and its failure/recovery behavior before claiming durable central storage.
- The baseline demo is not an authenticated, production-secure multi-tenant service. Do not store sensitive data. Random/unpredictable workspace IDs reduce accidental discovery but are not authorization. Avoid exposing the server publicly without appropriate access controls.

## Data flow

1. On load, create/open the Yjs document, initialize the IndexedDB provider and attach observers that render document changes.
2. Once local IndexedDB hydration completes, restore the local workspace. Show an initializing status before calling it ready.
3. Connect the WebSocket provider to the configured sync server and join the workspace room. The provider exchanges document updates with the server and other peers.
4. User edits update shared Yjs types. The local provider persists updates; the network provider sends them when possible.
5. When offline, local editing and persistence continue. Network delivery pauses; reconnection exchanges updates so Yjs replicas converge.
6. Concurrent updates are merged according to Yjs semantics. Render the resulting state and expose connection/sync status. Yjs convergence does not itself provide a human-readable conflict history, causal explanation, or “last writer” attribution.

## Conflict handling

Use Yjs rather than implementing a custom CRDT. Yjs guarantees consistent merged document state when replicas exchange updates; the exact winner for concurrent writes to a shared scalar should not be presented as a meaningful business-level last-writer-wins policy. The demo should demonstrate concurrent edits and convergence, and explain that the final shared value is the CRDT-resolved value. If a visible conflict notice is added, it must only claim what the implementation can detect (for example, an observed concurrent value change), not invent device attribution or a conflict history.

## Offline and persistence guarantees

| Situation | Planned behavior | Limit |
|---|---|---|
| Reload same browser profile | Restore from IndexedDB after provider hydration | Clearing site data or browser storage eviction removes the local copy. |
| Device offline | Continue editing; persist locally | Other devices cannot receive these edits until connectivity returns. |
| Reconnect to same reachable server/room | Exchange updates and converge | Must verify endpoint, room ID, and provider reconnection behavior. |
| Open a new device | Sync from a peer/server that has the workspace updates | If the server is memory-only and no other device with the data is connected, a never-before-used device cannot recover old updates after server restart. |
| Sync server restart | Reconnect; recover from surviving local replicas if they reconnect | Memory-only server state is not durable. Persistent server storage is out of baseline scope unless added and tested. |

## Security and privacy boundaries

The hackathon baseline is for non-sensitive demo data. Workspace IDs are identifiers, not authorization. The current server has no authentication or room authorization and should not be exposed publicly with sensitive data. A production system would need authenticated users, room authorization, transport security, server-side validation/rate limits, data-retention policy, and a reviewed persistence strategy. Do not place permissions in shared client state and treat them as authoritative.

## Risks and mitigations

- **LAN connectivity:** use the server host's reachable address; test firewall/network restrictions early; keep a second-device smoke test on day one.
- **Offline vs cross-device confusion:** show separate local persistence and network connection states; test two physical devices or separate reachable clients.
- **Server durability overclaim:** state clearly whether the server is memory-only or persistent; test restart behavior.
- **Provider initialization race:** avoid rendering an empty default as restored data before IndexedDB has hydrated; expose a loading state.
- **Time pressure:** implement the smallest editor and core sync first; defer visual polish and extra widget types.