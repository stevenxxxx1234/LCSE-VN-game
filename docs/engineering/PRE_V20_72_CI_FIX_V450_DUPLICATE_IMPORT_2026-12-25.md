# PRE-V20.72.0 CI repair — V450 duplicate preview import

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `fbf49f166e50abd1f2eb99cc3b99bc6c19f77f3676f47eb2b7adb205555a1912`
CI run: #766 `51711958318`; source split commit #767 introduced this duplication while moving the V448 preview routine.

## Root cause

The V450 persistence service header already imported `preparePlayerJobInterviewerCharacterDrafts`, but the extraction of the old merged module also retained the second import that originally sat immediately before the persistence helper. The source-split patch therefore contained the same import declaration twice.

## Repair

Remove the second duplicate import only. The persistence service continues to use the V448 read-only preview builder from the separate preview module; no behavior, transaction, data contract or authority rule changes.

## Verification

The new exact HEAD reruns the full PRE-01/02 blocking workflow. The full TypeScript check and V448/V450 gates must pass.

## Status

`DUPLICATE_PREVIEW_IMPORT_REMOVED / CI_PENDING`.