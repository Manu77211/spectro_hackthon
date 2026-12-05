# Two-Day Build Plan

## Constraints and success criteria

Solo build, two days remaining, no existing application scaffold at the start. The implementation is now in place; unit/server integration tests, the production build, and the server's LAN interface are verified locally. Cross-device sync is **required**, not replaced by same-tab or same-browser synchronization. Access from a second physical device on the competition network still needs a manual check.

### Definition of done

- A user can edit meaningful unfinished workspace state.
- State survives a reload in the same browser profile after local provider hydration.
- Two separate devices can open the same workspace through one reachable WebSocket sync server and observe each other's updates.
- Offline edits remain local, and after reconnect updates converge across replicas.
- A concurrent-edit demonstration is repeatable and its behavior is described accurately.
- UI distinguishes local persistence readiness from network connection status.
- Test plan and demo limitations are documented; no feature is claimed without verification.

## Technology direction

- React + TypeScript + Vite client.
- Yjs document model, y-indexeddb local provider, y-websocket client provider.
- Small Node.js Yjs WebSocket server. First target a same-LAN demonstration; use a reachable deployed endpoint only if hosting is available and verified.

Dependencies are recorded in `package.json`. The implemented server is a memory-backed relay; it does not persist room data across a server restart.

## Day 1 — Prove the critical path

1. **Scaffold and run:** create the smallest client and server projects; verify both start locally.
2. **Server smoke test:** start the Yjs WebSocket server and verify two browser clients can join the same room. Check LAN reachability from the second device as early as possible; investigate firewall/network limits immediately.
3. **Workspace model:** implement schema-v1 shared document initialization and a compact dashboard editor (title, one or more widgets, filters, draft note, stage, selection).
4. **Local persistence:** add IndexedDB provider; gate restored rendering until local hydration completes. Verify edit → reload → restore.
5. **Cross-device minimum:** connect same workspace ID on two separate devices. Make an edit on one and observe it on the other. This is the day-one go/no-go for the core requirement.

**Day-one priority:** a basic editor with actual cross-device updates beats a polished disconnected UI. If network restrictions block LAN access, resolve deployment/host setup before adding features.

## Day 2 — Offline behavior, clarity, and demo hardening

1. Add clear connection, local hydration/persistence, and reconnect status indicators.
2. Test offline editing and reconnect/merge; fix initialization and duplicate-default issues.
3. Create a controlled concurrent-edit demo, verify convergence, and explain Yjs semantics without asserting device attribution.
4. Add schema/runtime validation and visible recovery/error messaging for unsupported or malformed workspace state.
5. Run the full test plan on the intended demo devices/network. Restart the server to establish and document whether room state survives; do not imply durability if it does not.
6. Keep UI polish limited to readability, simple layout, workspace join instructions, and reliable demo controls.

## Cut line if time becomes critical

Keep: same-workspace two-device WebSocket sync, IndexedDB restore, offline edit/reconnect, minimal visible status, truthful documentation.

Cut first: multiple dashboard templates, authentication, complex roles, elaborate animation, rich conflict history, custom CRDT logic, persistent server database, service-worker/PWA installation, and extensive customization. A cut feature must not be suggested as implemented.

## Dependencies and decisions to confirm during implementation

- Node.js/npm and browser availability.
- LAN access or a reachable deployment for the sync server.
- Exact y-websocket server API/configuration for selected installed version.
- Whether server-side persistence is necessary/possible for judging. Baseline plan does not promise it.
- How workspace IDs are generated/shared for the demo. Treat IDs as unprotected identifiers, not security credentials.