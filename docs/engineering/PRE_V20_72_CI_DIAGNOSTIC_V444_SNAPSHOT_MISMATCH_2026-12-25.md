# PRE-V20.72.0 diagnostic checkpoint — V444 snapshot mismatch

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `197cd6b46eadb0ddc35dda002573d1d8ce93e067c495491d350206f51f3d18de`

## Failure classification

The latest CI run passed full project TypeScript/build and all V387–V443 checks, then executed the V444 service test. The redundant CommonJS service compile root had been removed; the test now successfully transpiles and executes the actual service source through its test-only CommonJS loader. The remaining failure is a real assertion in `assertCharacterMatchesMemberProfile` before the first Character write: `FACTION_MEMBER_COHORT_CHARACTER_VALUE_SNAPSHOT_READBACK_MISMATCH`.

## Diagnostic action

Add temporary test-harness-only instrumentation around the existing snapshot assertion to print the actual vs expected fields (description, preferences, life support, technique loadout, territorial affiliations, location, qualifications, employment contracts). The assertion and failure semantics remain unchanged. Production source is untouched.

## Next decision

Use the exact CI log output to identify whether the discrepancy is a production projection bug or an inconsistent fixture/mock. Fix only the owning field/contract; preserve strict snapshot equivalence and the atomic precondition. Remove temporary diagnostic logging in the next V444 follow-up commit.

## Status

`V444_SNAPSHOT_MISMATCH_DIAGNOSING / CI_PENDING`. No acceptance implied.
