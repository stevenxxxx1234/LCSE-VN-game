# V20.72.7 Test Results

## Focused and regression npm commands — PASS

- `test:v358-faction-organization-repair`
- `test:v359-scene-timeline-retention-commit`
- `test:v360-spirit-progression` (V4: all 48 boundaries, multi-stage compounding, v2 low-start migration, no-method and passive cases)
- `test:v361-v724-followup-root-fixes`
- `test:v362-incremental-text-preservation`
- `test:v363-startup-recovery-safety` (source guards; not browser IndexedDB E2E)
- `test:v210-aptitude-growth`
- `test:v217-contracts`
- `test:v224-faction-identity`
- `test:v225-world-graph-combat`
- `test:v227-world-graph-merge`
- `test:v231-faction-profile`
- `test:v232-character-policy`
- `test:v235-global-content-policy`
- `test:v239-dual-mode-preservation`
- `test:v239-faction-admission`
- `test:v245-regression`
- `test:v247-regression`
- `test:v249-regression`
- `test:v256-event-retry`
- `test:v257-save-manifest-migration`
- `test:v258-save-manager`
- `test:v259-atomic-save-replacement`
- `test:v260-atomic-abort-wait`
- `test:v261-indexeddb-adapter-contract` (deterministic fake transaction, not browser E2E)
- `test:v262-restore-persistence-barrier`
- `test:v265-structure-contract-view`
- `test:v270-cross-object-identity-evidence`
- `test:v305-profession-hire-shadow`
- `test:v306-persisted-provenance-resolver`
- `test:v307-persisted-provenance-policy-registry`
- `test:v308-profession-hire-runtime-isolation` (Zustand API shim, not browser E2E)
- `test:v336-npc-practice`
- `test:v337-npc-practice-worldtick`
- `test:v338-npc-insight-rules`
- `test:v339-npc-insight-worldtick`
- `test:v340-npc-book-study-rules`
- `test:v341-npc-learning-transaction-integration`
- `test:v342-npc-book-study-worldtick`
- `test:v343-npc-work-shift`
- `test:v356-npc-job-search`
- `test:turn-snapshot`
- `test:game-action`

All 43 named npm scripts passed in the recorded candidate test runs. Some were run more than once after final edits.

## Static/build status

- Changed pure-domain modules compiled with `tsc --strict` in their individual test scripts: PASS.
- Repository-wide TypeScript/TSX syntax pass (`noCheck`, temporary config overriding absent Vite ambient types): PASS.
- `npm run typecheck`: BLOCKED — the environment has no `vite/client` type definition (`TS2688`).
- `npm run build`: BLOCKED — the environment has no `vite` executable (`vite: not found`).

## Not performed

- Real browser launch and full manual gameplay E2E.
- Real IndexedDB export/reset/reload and crash-recovery E2E.
- Windows packaged runtime E2E.
- Reproduction using the user's historical IndexedDB record for the reported character ID.

Do not describe this package as a browser/Windows production-certified build or claim the user's existing browser database was actually repaired.
