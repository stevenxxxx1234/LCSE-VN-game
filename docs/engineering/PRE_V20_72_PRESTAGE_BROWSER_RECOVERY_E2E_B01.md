# PRE-STAGE/BROWSER-01 — Real Chromium IndexedDB and interrupted-turn recovery

## Why this unit exists

The PRE-04, PRE-10, PRE-11 and PRE-12 acceptance crosswalk still requires a real browser/IndexedDB recovery boundary. Existing Node integration tests exercise production services and transaction contracts, but they do not boot the React application in a browser with a real IndexedDB database. This unit adds one shared browser acceptance harness instead of four overlapping browser test projects.

## Scope

- Starts the actual Vite application and boots `App` under its existing React StrictMode.
- Waits for the production startup barrier to finish and verifies the version-isolated `vn_simulator_persist_v10` IndexedDB database is present.
- Dynamically imports the production Zustand stores, `beginTurnTransaction`, and persistence barrier through the running Vite app.
- Creates a real pending production TurnTransaction, persists a +24-hour GameStore mutation and a StoryArchive append, then reloads the browser without committing or rolling back.
- Verifies startup recovery restores the pre-turn world time, restores the append-only archive cursor, removes the uncommitted scene and removes the interrupted pending snapshot.

## Architectural boundaries preserved

- Reuses `App` startup recovery, `TurnTransaction`, the existing IndexedDB adapter, and StoryArchive generation/cursor rollback. No parallel save manager, transaction engine, archive model, or test-only production hook is introduced.
- The test simulates process/page interruption only after the authoritative rollback point and the deliberately interrupted writes have been persisted.
- No dual-mode, relationship, character identity, game-rule, content-policy, or NPC behavior semantics are changed.
- This is a targeted browser recovery acceptance unit; it does not claim the entire PRE stage or all SaveBundle import/export UX is accepted.

## Reproduction

CI uses Ubuntu 24.04 (supported by the pinned Playwright 1.55.0 browser runtime) and installs the Playwright runtime transiently (without changing the application dependency lock) and runs:

```sh
npm install --no-audit --no-fund --package-lock=false
npm install --no-save --no-audit --no-fund playwright@1.55.0
npx playwright install --with-deps chromium
node tests/browser/prestage-turn-recovery.mjs
```

## Shared PRE-04/V538 committed scene readback assertion

After the V536 interrupted-scene rollback case, B01 now also queues a fresh production TurnTransaction containing the same server-authored scene snapshot and a legacy segment without optional scene metadata. A full browser refresh must preserve the scene ruleset/participant snapshot, the legacy story text and the committed archive cursor. The distinct V538 report tracks this committed-readback slice; it complements rather than repeats V536 rollback.

## Shared PRE-04/V537 dialog browser assertion

The same browser workflow mounts the production `DualCultivationSceneDialog` in an isolated Chromium context and checks eligible female-NPC filtering, male/ordinary-female exclusion, active-main-heart default, auxiliary-ability opt-in, duration rejection and no game-time/world-version/interaction-target mutation. The distinct V537 unit and report are `PRE_V20_72_PRE04_DUAL_CULTIVATION_DIALOG_BROWSER_UI_V537.md`; it does not claim legacy scene migration is closed.

## Shared PRE-04/V536 scene-archive assertion

The interrupted archive segment now contains a real V1 scene snapshot produced by the production `resolveDualCultivationScenePlan` rule, with a male protagonist, one female NPC and the selected female-only dual-cultivation ability. The browser test confirms this snapshot is durably present before reload and removed together with the uncommitted segment when the TurnTransaction cursor is restored. This verifies archive rollback of PRE-04 scene metadata; it does not claim the full dialog UI or legacy-scene migration is closed.

## Shared PRE-07/V535 browser assertion

The same real Chromium/IndexedDB harness also invokes the production `useWorldStore._internal_setCountries` boundary with a malformed Cohort graph and verifies fail-closed rejection without changing the live country graph or WorldStore version. The distinct V535 unit, Node guard and acceptance report are tracked in `PRE_V20_72_PRE07_COHORT_WORLD_WRITE_GATE_V535.md`; this does not expand B01's TurnTransaction/StoryArchive recovery claim.

## Status

**IMPLEMENTED / WORK_BRANCH_BROWSER_CI_PASS** — the dedicated Chromium workflow Run #16 (`52765765193`, HEAD `3d6401c...`) passed B01 recovery, exact V538 committed scene readback, V539 production cruise Tick recovery and B02 SaveBundle round-trip. Active engineering branch integration and its full PRE CI remain pending.
