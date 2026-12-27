# PRE-09/V519-01 — Profession Catalog TurnTransaction Snapshot Closure

## Unit identity
- Unit: PRE-09/V519-01
- Parent stage: V20.72.0 pre-stage / PRE-09 Profession, Education and Resource foundations
- Branch: feature/pre-01-02-technique-progression
- Verified code checkpoint: 688be02f8bd6bdf690e92eb0ef1db9f847ce8d25669cad7a47b8d949b8b4236e
- Verification: Run #1170 / 52055618481, **154/154 successful steps**

## Problem found
The V516/V517/V518 Profession Definition, Course Definition and Qualification Definition activation commands all write versioned catalogs through the existing commitWorldCommand → executeAuthoritativeMutation → TurnTransaction boundary. A source audit of services/turnTransaction.ts and services/turnSnapshotContract.ts showed that the rollback envelope did not contain the seven PRE-09 catalog states. The catalogs were persisted in WorldStore/SaveBundle, but a failed command could leave a catalog write outside the shared rollback snapshot. This is a transaction-boundary closure, not a new catalog or activation mechanism.

## Delivered
1. GameTurnSnapshot.world now optionally carries one complete seven-catalog bundle:
   - Profession Definition Library
   - Profession Qualification Library
   - Profession Course Library
   - Profession Book Library
   - Profession Tool Library
   - Profession Facility Library
   - Profession Job Profile Library
2. New snapshots capture all seven catalogs in the same rollback envelope. The snapshot contract accepts either all seven fields or none; partial bundles are rejected.
3. Snapshot validation checks each catalog's own immutable version history, exact dependency catalog, and the existing cross-catalog Job Profile reference closure before restore begins.
4. TurnTransaction restore validates and reinstates the catalog states from the snapshot itself, rather than validating against the current live catalog. It then validates the Book binding ledger against the restored Book/Profession catalogs and the existing V514 career/course/offering reference closure against the restored Profession/Course catalogs.
5. All seven restored catalog states are applied together in the same WorldStore restore operation.
6. Legacy snapshots that omit all seven fields remain readable. Their restore preserves the current catalog state instead of clearing it to an empty library, because the historical snapshot contains no catalog history to restore. Null, partial and malformed bundles fail closed.
7. Snapshot capture now treats a null Profession catalog or null Course Offering state as corruption; it no longer silently replaces those values with empty libraries/schedules.

## Tests and verification
- tests/v519-profession-catalog-turn-snapshot.test.mjs:
  - old snapshot compatibility;
  - complete seven-catalog bundle acceptance;
  - partial bundle rejection;
  - malformed state rejection for each of the seven catalogs;
  - null Qualification catalog rejection;
  - null Course Offering state rejection.
- tests/v372-turn-archive-transaction.integration.test.mjs:
  - mutates all seven catalog revisions inside a real TurnTransaction;
  - rolls back and asserts exact pre-transaction catalog revision/history for every library;
  - verifies transaction lock release and no committed Undo entry.
- Run #1170 / 52055618481 passed **154/154** steps at the exact verified HEAD above, with no failed or skipped steps. Full TypeScript check, production build, dedicated V519 contract test, V372 rollback integration, all PRE-01/02 gates and existing technique/NPC/dual-mode/persistence regressions passed.
- The V519 test emitted: PRE-09/V519-01 Profession catalog snapshot contract: legacy compatibility, complete bundle, partial bundle rejection and seven catalog corruption gates — PASS.

## Preserved boundaries
- No Profession/Qualification/Course/Book/Tool/Facility/Job Profile rules or version semantics were changed.
- No new catalog, duplicate credential ledger, or new learning/assessment evidence was introduced.
- Existing V514 Course Offering and RES-06 physical Book binding mechanisms are reused and validated against the restored catalog versions.
- No changes to dual-mode behavior, relationship SSOT, NPC book-study behavior, prohibited-content policy or existing game mechanics.
- This is code/test/CI closure; a manual browser/IndexedDB session and Windows-device acceptance are not claimed.

## Status
**CLOSED / CI_VERIFIED.** Do not recreate this unit. The next distinct PRE-09 gap is V520-01 trusted qualification issuer accreditation. Credential issuance/revocation remains separate until authoritative assessment and Book-study evidence are available; missing evidence must remain UNKNOWN.
