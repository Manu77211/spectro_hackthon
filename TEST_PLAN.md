# Test Plan

## Test objective

Verify that StateSync captures the chosen operational state, restores it locally, synchronizes it between separate devices through a reachable WebSocket server, supports offline edits and reconnect, and describes merge/persistence behavior truthfully. Automated tests are planned; no test runner or implementation exists yet.

## Layers

1. **Unit tests:** schema validation/normalization, workspace initialization, field update helpers, and invalid input handling.
2. **Client integration tests:** provider initialization/hydration, editor update-to-document behavior, and document-to-UI updates. Mock providers only for these narrower tests; mocks do not prove cross-device sync.
3. **Real-provider integration/smoke tests:** run the actual Yjs WebSocket server and two clients in a shared room; exchange updates in both directions.
4. **Manual two-device demo:** test on the devices and network intended for judging. This is mandatory because localhost tests cannot establish LAN/deployment reachability.

The project uses Vitest. Schema/Yjs model tests, dashboard control tests, and real local WebSocket server integration tests cover bidirectional sync, offline disconnection/reconnection, and merge of independent edits. The project owner has confirmed the frontend/server network link and an offline-edit merge worked on a phone. Browser IndexedDB hydration/reload and judging-device checks remain manual acceptance tests.

## Acceptance cases

| ID | Scenario | Procedure | Expected result |
|---|---|---|---|
| S1 | Initial workspace | Open a new valid workspace | Schema-v1 defaults initialize once; UI shows initialization status then editor. Two clients must not repeatedly overwrite one another's defaults. |
| S2 | Capture operational state | Change title, widget layout/config, filter, selection, draft note, and workflow stage | Each included field is represented in the shared document and reflected in the UI. |
| S3 | Local reload recovery | Edit fields, reload the same browser profile | After IndexedDB hydration, prior values restore; no blank defaults flash/overwrite them. |
| S4 | Cross-device initial sync | With server reachable, open same workspace ID on Device A and Device B | Device B receives existing room state while it is available from the sync service/peer; UI shows connected separately from local persistence. |
| S5 | Live bidirectional sync | Edit a field on A, then another on B | Both devices observe updates and converge. |
| S6 | Offline local editing | Disconnect A from network, edit draft/filter/stage, reload A if feasible | A remains usable and local edits persist in its own IndexedDB; B does not receive those edits while A is offline. The server integration suite covers the disconnected-client state transition; IndexedDB reload remains a browser/manual check. |
| S7 | Reconnect and merge | Reconnect A to the same server and room | Pending document updates are exchanged; replicas converge. A server integration test now disconnects one provider, edits on both clients, reconnects, and checks convergence. |
| S8 | Concurrent edit | Disconnect two already-synchronized clients; make concurrent edits to shared and separate fields; reconnect | Replicas converge according to Yjs behavior. A model test covers disjoint concurrent edits. UI and explanation do not claim “last writer” attribution or preserved conflict history unless implemented. |
| S9 | Different room isolation | Open a different workspace ID | Edits in one room do not appear in the other. |
| S10 | Invalid schema/data | Supply unsupported version, mismatched room ID, invalid stage, duplicate widget IDs, or invalid dimensions | Validator rejects or safely reports the problem; user data is not silently replaced with blank defaults. |
| S11 | Network/server unavailable | Start client without reachable WebSocket server | Local workspace remains usable after hydration; status clearly says disconnected; no false synced indication. |
| S12 | Server restart | Edit on A, stop/restart server, then reconnect clients | Record whether updates recover from local replicas or are lost. Memory-backed server state must not be described as durable. |
| S13 | Separate-device reachability | Open app on two physical devices on intended network | Both can reach the same server endpoint; `localhost` on Device B is not mistakenly used as Device A's server. |

## Manual demo checklist

- Start the client and sync server; note the endpoint and server durability mode.
- On Device A create/edit a workspace and show local persistence/network indicators.
- Join the same ID on Device B and show an update traveling in both directions.
- Disable network on A, make a visible unfinished edit, and show that B does not yet receive it.
- Restore network; show the edit arriving and the replicas converging.
- Optionally stage controlled concurrent edits; explain only behavior actually observed.
- State limitations plainly: whether central data survives a server restart, whether users are authenticated, and what browser profile storage is used.
- Reset demo state between runs without deleting dependencies or source files.

## Reporting results

Record each case as pass/fail/not run with browser, device, server mode, and network context. A mocked/unit test pass is not evidence that separate-device sync works. Do not mark the cross-device requirement complete until S4, S5, and S13 pass against the actual running server.