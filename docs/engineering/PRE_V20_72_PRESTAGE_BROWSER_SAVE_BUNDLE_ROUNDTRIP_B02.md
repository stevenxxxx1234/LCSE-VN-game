# PRE-STAGE/BROWSER-02 — Real Chromium SaveBundle export/import round-trip

## Why this unit exists

The PRE-stage release gates require real-browser verification of standalone SaveBundle export and import, including the complete append-only StoryArchive payload. B01 verifies interrupted TurnTransaction recovery against real IndexedDB; this is the distinct file round-trip boundary and reuses the same Chromium workflow rather than creating another browser infrastructure project.

## Scope

- Boots the actual React/Vite application with real Chromium and the production IndexedDB database.
- Calls the production `exportFullSave` path and captures its real browser download.
- Validates the downloaded current-format SaveBundle with the production `validateSaveBundle` implementation and confirms standalone export embeds the immutable StoryArchive payload.
- Mutates and flushes a deliberately different GameStore world time to IndexedDB.
- Imports the downloaded bytes as a browser `File` through production `importFullSave`, exercising SaveBundle validation, pre-import backup, atomic key replacement and archive hydration.
- Reloads the browser and verifies GameStore time and StoryArchive cursor return to the exported values.

## Architectural boundaries preserved

- Reuses the existing SaveBundle contract, IndexedDB adapter, atomic save-replacement transaction, persistent-storage service and StoryArchive repository.
- Does not add a parallel import/export implementation or modify gameplay, dual-mode, identity, relationship or content-policy rules.
- The test verifies current-format browser export/import; legacy migration, corrupt-file fail-closed behavior and all Windows/browser-provider combinations remain separately tracked where applicable.

## Reproduction

On Ubuntu 24.04 with the pinned Playwright 1.55.0 runtime:

```sh
npm install --no-audit --no-fund --package-lock=false
npm install --no-save --no-audit --no-fund playwright@1.55.0
npx playwright install --with-deps chromium
node tests/browser/prestage-save-bundle-roundtrip.mjs
```

## Status

**IMPLEMENTED / CI_PENDING** — requires the combined dedicated Chromium workflow to pass on this work branch and after integration into the active engineering branch.


## PRE-12/V548 — Ten-year archive scale and tamper-rejection extension (2026-12-31)

The existing B02 Chromium workflow now seeds 3,600 daily scene records through the production `storyArchiveRepository.appendStoryArchiveSegments` path, in ten 360-day game-calendar batches. It then exports the real SaveBundle from IndexedDB and requires the embedded archive to contain cursor 3,600 and exactly 225 flattened 16-scene chunks.

Before the valid import, the browser attempts to import a bundle whose final scene body has been changed without updating its integrity metadata. Production `importFullSave` must reject it, and a readback must show that both GameStore time and the active StoryArchive manifest/cursor remain unchanged. The original valid bundle is then imported through the existing production path; after a full browser reload, the Store cursor, active manifest cursor and final scene ID/body must all match the exported ten-year archive.

This extends the existing B02 browser harness; it creates no second archive model, import/export path or browser runner. It does not claim ten years of world simulation itself (that is PRE-11/V529); it proves that the archive/SaveBundle layer can preserve, validate, import and recover a ten-year daily-history payload in real Chromium/IndexedDB.

- Test: `tests/browser/prestage-save-bundle-roundtrip.mjs`.
- Triggering code/test commit: `a5ce321`.
- **Status: IMPLEMENTED / REAL_BROWSER_CI_PENDING.** Close only after the new browser workflow passes on the exact triggering SHA.


### V548 runtime acceptance result

- Chromium Browser Run #70: `52849643224`, conclusion `success`, triggering HEAD `4f7ef17064d83782fbd05e50d626d1974675562f18b7def75e3c98f7a9ebdfc1`.
- Actual browser log: `archiveScenes: 3600`, `archiveChunks: 225`, `rejectedTamperedArchive: true`, `restoredFinalSceneId: pre12-archive-day-3600`, `restoredArchiveCursor: 3600`.
- B01 interrupted-turn recovery and B02 ten-year SaveBundle export/import both passed in the same workflow run.
- **V548: CLOSED / REAL_BROWSER_RUNTIME_VERIFIED.** PRE-12 as a whole remains open pending its remaining archive/backup/migration matrix and the full PRE release gate.


## PRE-12/V549 — Pre-import backup restoration (2026-12-31)

The same B02 browser test now verifies the other side of the import transaction. Before a valid import it durably changes GameStore time by 48 hours while keeping the ten-year archive. The production `importFullSave` captures the previous state in `visualNovelPreImportBackup_v2`; after the imported SaveBundle has been read back, the test invokes the production `restoreLatestPreImportBackup` path, reloads Chromium and verifies that the exact pre-import GameStore time (+48 hours), archive cursor (3,600) and final daily scene are restored.

This extends the existing browser harness and uses the production backup, SaveBundle validator, archive activation, IndexedDB and startup hydration paths. It does not add a backup implementation or another runner.

- Test: `tests/browser/prestage-save-bundle-roundtrip.mjs`.
- Triggering test commit: `6515c7b`.
- **Status: IMPLEMENTED / REAL_BROWSER_CI_PENDING.** Requires a new Chromium workflow pass on the exact code/test commit.


### V549 runtime acceptance result

- Chromium Browser Run #73: `52850282025`, conclusion `success`, triggering HEAD `9e26bd210a02520b0e6db73dc97fc2d48d6cee287ade785a4f8ea386fb4585fd`.
- Actual browser log: imported state `restoredGameTime: 0`, `restoredArchiveCursor: 3600`; backup state `restoredPreImportBackupGameTime: 48`, `restoredPreImportBackupCursor: 3600`, `restoredPreImportBackupFinalSceneId: pre12-archive-day-3600`.
- B01 interrupted-turn recovery and B02 ten-year archive export/import plus V549 pre-import backup restore all passed in the same workflow run.
- **V549: CLOSED / REAL_BROWSER_RUNTIME_VERIFIED.** PRE-12 overall remains open until the Full PRE workflow and remaining legacy migration/restore gates pass.


### Combined browser re-verification — Run #81

- Browser Run #81: `52855502406`, conclusion `success`, HEAD `095dfab1c822af8be77c32ec87b696683408a2c7039fbe6760800c9977d45a7b`.
- The same Chromium/IndexedDB workflow re-passed B01 interrupted-turn recovery, V550 opening-world technique bootstrap, B02 ten-year SaveBundle export/import, tampered archive rejection, and V549 pre-import backup restore.
- Readback: `archiveScenes: 3600`, `archiveChunks: 225`, `rejectedTamperedArchive: true`, `restoredPreImportBackupGameTime: 48`, `restoredPreImportBackupCursor: 3600`, `restoredPreImportBackupFinalSceneId: pre12-archive-day-3600`.


### Latest combined re-verification — Browser Run #85

- Browser Run #85: `52857442224`, conclusion `success`, HEAD `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4`.
- Same run passed V545 build preflight, B01 interrupted-turn recovery, V550 initial protagonist technique bootstrap, B02 SaveBundle export/import and V549 pre-import backup restore.
- Readback: `archiveScenes: 3600`, `archiveChunks: 225`, `rejectedTamperedArchive: true`, `restoredPreImportBackupGameTime: 48`, `restoredPreImportBackupCursor: 3600`, `restoredPreImportBackupFinalSceneId: pre12-archive-day-3600`; opening protagonist has one canonical `source: world` definition with tier 1/potential 4/proficiency 0.
