# V20.72.6 Test Results

## New and directly affected test coverage

PASS:

- `test:v359-scene-timeline-retention-commit`
- `test:v360-spirit-progression`
- `test:v356-npc-job-search`
- `test:v358-faction-organization-repair`
- `test:v361-v724-followup-root-fixes`
- `test:v362-incremental-text-preservation`
- `test:v363-startup-recovery-safety`
- `test:v224-faction-identity`
- `test:v232-character-policy`
- `test:v254-identity-contract`
- `test:v254-identity-drift-audit`
- `test:v254-identity-drift-snapshot`
- `test:v254-identity-drift-comparison`
- `test:v265-structure-contract-view`
- `test:v270-cross-object-identity-evidence`
- `test:v239-dual-mode-preservation`
- `test:turn-snapshot`
- `test:game-action`

## NPC, LCSE and transaction regression coverage

PASS:

- `test:v305-profession-hire-shadow`
- `test:v306-persisted-provenance-resolver`
- `test:v307-persisted-provenance-policy-registry`
- `test:v308-profession-hire-runtime-isolation`
- `test:v336-npc-practice`
- `test:v337-npc-practice-worldtick`
- `test:v338-npc-insight-rules`
- `test:v339-npc-insight-worldtick`
- `test:v340-npc-book-study-rules`
- `test:v341-npc-learning-transaction-integration`
- `test:v342-npc-book-study-worldtick`
- `test:v343-npc-work-shift`

## Earlier regression chain

The remaining earlier commands in the 83-command `npm test` chain also completed successfully through segmented execution. The original one-process `npm test` invocation hit the 300-second tool execution limit while running `test:v221-await-context`; this was an execution timeout, not an assertion failure. The interrupted test was rerun independently and passed. Subsequent historical batches covering V20.22–V20.56 passed individually.

## Static validation

- 20 changed TS/TSX files: syntax transpilation PASS, 0 diagnostics.
- Repository-wide `tsc --noEmit --noCheck`: PASS, 0 diagnostics.
- `npm run typecheck`: BLOCKED — `vite/client` type definition is unavailable (`TS2688`).
- `npm run build`: BLOCKED — `vite` executable is not installed (`vite: not found`).

## Runtime validation not performed

- Real browser startup and gameplay E2E: NOT RUN.
- Real IndexedDB startup/recovery and crash-recovery tests: NOT RUN.
- Windows packaged runtime: NOT RUN.
- Historical save containing `char_53134af2-4daa-4de4-828c-2664c0fb70ca`: NOT AVAILABLE for reproduction.

The package must not be described as production-certified or as proving that a specific user's historical locked IndexedDB database has been repaired.
