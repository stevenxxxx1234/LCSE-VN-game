# PRE-12/V548 — Ten-year StoryArchive and SaveBundle scale acceptance

Date: 2026-12-31

## Unit identity and non-duplication

- Requirement: PRE-12, “目标数据流” in the authoritative V20.72.0 pre-stage specification.
- Unit: `PRE-12/V548`.
- Extends the existing real-browser SaveBundle round-trip unit B02 and its existing Chromium workflow.
- Does not create a second archive repository, chunk format, SaveBundle importer/exporter, IndexedDB adapter or browser harness.
- PRE-11/V529 remains the authority for ten-year world simulation. V548 covers only the archive and SaveBundle preservation/recovery layer.

## Production path under test

1. Real Chromium boots the actual Vite/React application and completes its normal startup recovery against IndexedDB.
2. The existing production `storyArchiveRepository.appendStoryArchiveSegments` writes 3,600 daily scene records in ten 360-day game-calendar batches.
3. The production `exportFullSave` obtains the active archive through `getStoryArchiveEmbeddedPayload`, flattens it into fixed-size immutable chunks and creates the standalone SaveBundle download.
4. The production `validateSaveBundle` and `importFullSave` validate, stage and atomically activate the imported archive alongside the game-state replacement.
5. A browser reload rehydrates the active manifest and archive Store from IndexedDB; the final daily scene is read back through the production repository.

## Acceptance invariants

- Exactly 3,600 daily scenes are persisted for ten 360-day game-calendar years.
- The standalone SaveBundle embeds the full archive with cursor 3,600 and 225 flattened chunks at 16 scenes per chunk.
- The last scene ID and body are preserved at export and after import/reload.
- A bundle with a modified final scene body and stale integrity metadata is rejected by the production importer.
- Rejected tampered import does not change the current GameStore world time, active archive generation or cursor.
- Valid import restores the exported world time and complete archive cursor/content after a real browser reload.
- No existing gameplay, NPC behavior, dual-mode, relationship, female-only or content-policy rule is changed.

## Validation

- Existing runner: `tests/browser/prestage-save-bundle-roundtrip.mjs`.
- Existing workflow: `.github/workflows/prestage-browser-acceptance.yml`.
- Triggering source/test commit: `a5ce321ee3bb3e9061fca7619e02dcbbd6a349f5839669c0ffac2966eb8ca44f`.
- The B02 report is extended with the V548 assertions; no new runner or package script is added.
- Real Chromium/IndexedDB execution is required; a Node-only archive mock is not accepted as a substitute.

## Status

**CLOSED / REAL_BROWSER_RUNTIME_VERIFIED.** Chromium Browser Run #70 (`52849643224`, HEAD `4f7ef17064d83782fbd05e50d626d1974675562f18b7def75e3c98f7a9ebdfc1`) passed the actual IndexedDB export/import path. The final log readback reports `archiveScenes: 3600`, `archiveChunks: 225`, `rejectedTamperedArchive: true`, `restoredFinalSceneId: pre12-archive-day-3600`, and `restoredArchiveCursor: 3600`.
