# V20.73.0 Test Results

## Passed

- Startup single-flight regression test.
- Startup recovery fail-closed guards.
- IndexedDB connection lifecycle tests.
- Turn snapshot, game action routing and dual-mode preservation tests.
- Scene timeline commit/retention tests.
- Five-round incremental text preservation tests.
- Spirit progression and initial spirit default tests.
- Fish Audio transport, timeout reliability, provider adapter and manual regeneration tests.
- World graph, faction, NPC practice/learning/training/work-shift, save preflight, media transaction, identity, character-policy, UI and launcher regression groups.
- TypeScript/TSX transpile syntax scan: 287 files, zero diagnostics.
- Async-context scan: 288 files, zero violations.

The test groups were executed in batches. The top-level serial `npm test` command exceeded the execution limit before finishing; suites after that point were executed individually/batched. `test:v221-media` was run separately and passed.

## Remaining network limitation

OpenAI-compatible and Gemini narrative generation currently lack an application-level AbortController timeout. A provider connection that stays open without returning can leave a narrative request pending. No new timeout was imposed because that could truncate long story/erotic text and alter established provider behavior. This is not the Fish Audio TTS timeout, which retains its existing independent 300/600-second policy.

## Blocked / unavailable

- `npm run typecheck`: blocked by missing `vite/client` type definitions in the environment.
- `npm run build`: blocked because `vite` is not installed.
- No actual Windows/browser/IndexedDB full-game E2E test.
- No live external TTS provider call.

These are environment/test-surface limitations, not passing results. This package is source-regression checked, not runtime-certified.
