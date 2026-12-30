# PRE-12/V549 — Pre-import backup restoration in real Chromium/IndexedDB

Date: 2026-12-31

## Unit identity and non-duplication

- Requirement: PRE-12, “目标数据流” in the authoritative V20.72.0 pre-stage specification.
- Unit: `PRE-12/V549`.
- Extends the existing B02/V548 SaveBundle browser test and its existing Chromium workflow.
- Does not add a new backup format, recovery service, SaveBundle implementation, archive repository or browser runner.

## Production path under test

1. The browser creates the ten-year archive fixture through the production StoryArchive repository and exports a full embedded SaveBundle.
2. It changes the persisted GameStore world time by 48 hours and flushes the actual IndexedDB writes.
3. It imports the original valid SaveBundle through production `importFullSave`, which validates the file, creates the checksum/manifest-bound `visualNovelPreImportBackup_v2`, stages the archive and atomically publishes the replacement.
4. After reload, the browser verifies the imported world time and 3,600-scene archive.
5. It calls production `restoreLatestPreImportBackup`, reloads again and verifies that the pre-import world time (+48 hours), archive cursor (3,600) and final scene ID/body are restored.

## Acceptance invariants

- Backup creation occurs before the import replacement and is part of the production atomic write.
- The imported SaveBundle is independently read back before backup restoration.
- Backup restoration uses the production checksum, SaveBundle and manifest validators; no test-only data rewrite is used.
- The previous archive generation remains reachable and is activated as a new branch; no historical scene is lost.
- GameStore time returns to the exact pre-import value, not the imported value.
- Archive cursor and final daily scene remain exactly the same after restore.
- No gameplay, NPC behavior, dual-mode, relationship, female-only or content-policy rule changes.

## Validation

- Existing runner: `tests/browser/prestage-save-bundle-roundtrip.mjs`.
- Existing workflow: `.github/workflows/prestage-browser-acceptance.yml`.
- Triggering code/test commit: `6515c7b5c46203bcfe214fcd730d483b0375fdc097d0fc455bd3b88708d10fab`.
- B02 is extended in place; no new package script or duplicate browser harness.

## Status

**CLOSED / REAL_BROWSER_RUNTIME_VERIFIED.** Chromium Browser Run #73 (`52850282025`, HEAD `9e26bd210a02520b0e6db73dc97fc2d48d6cee287ade785a4f8ea386fb4585fd`) passed. Its log confirms the imported state at time 0/cursor 3,600, then successful backup restoration to the exact pre-import time 48/cursor 3,600 with final scene `pre12-archive-day-3600` restored.
