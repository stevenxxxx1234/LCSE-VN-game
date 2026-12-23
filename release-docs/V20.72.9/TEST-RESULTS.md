# V20.72.9 Test Results

## Passed

- `test:v360-spirit-progression`
- `test:template-spirit-default`
- `test:indexeddb-connection-lifecycle`
- `test:v361-v724-followup-root-fixes`
- `test:v362-incremental-text-preservation`
- `test:v363-startup-recovery-safety`
- `test:speech-config` (provider adapter, config preferences, generation status, Fish proxy transport, timeout reliability, manual regeneration)
- `test:v224-faction-identity`
- `test:v221-await-context` (287 TS/TSX; 0 violations)
- 275 TS/TSX `transpileModule` syntax scan (0 errors)

The broader regression test scripts were also run individually during the audit; the detailed source-level regression groups cover turn snapshots, action routing, save contracts, transaction/recovery, NPC schedules/practice, faction identity, world graph, character policies, scene retention, dual-mode preservation, event retry, and UI source guards.

## Not fully verified

- One-shot `npm test` chain timed out during `test:v224-faction-identity`; that test was then run alone and passed, and the core suites listed above were rerun individually. Do not interpret the timed-out one-shot chain as a completed pass.
- `npm run typecheck`: blocked because `vite/client` type definitions are absent in the supplied environment (`TS2688`).
- `npm run build`: blocked because Vite is not installed in the supplied environment (`vite: not found`).
- No real browser/Windows/IndexedDB end-to-end, no real LLM/TTS provider request.
