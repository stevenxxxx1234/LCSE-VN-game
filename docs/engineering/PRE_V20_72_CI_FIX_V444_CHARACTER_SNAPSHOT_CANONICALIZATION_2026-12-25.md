# PRE-V20.72.0 / PRE-07 V444 — Character snapshot canonicalization

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent: `8bff0968635add62ae439532b4d10a9d384999fab3abb91aeaba8994109f7170`

## Root cause
Run `51704039067` passed TypeScript, production build and V387–V443, then failed the first V444 snapshot readback. Test-only exact-predicate diagnostics showed only `description` mismatched: the snapshot had `在北境边境长大的组织成员，长期参与城防与行政工作。`, while `assertWorldTextAllowed` projected `在北境边境长大的组织成员,长期参与城防与行政工作。`. All other snapshot predicates matched.

## Correction
Candidate construction and readback now share normalization functions for preferences, location, profession qualifications and employment contracts. Description, personality and motivation are canonicalized before constructing the Character. The test-only diagnostic logging was removed and the fixture now expects the canonical stored description.

Employment-contract fields (employer refs, status, salary settlement cursor/fractional remainder, schedule and schedule locations), identity, B/C authority, lifespan derivation, transaction, readback, rollback and idempotency are retained.

## Verification gate
The exact new HEAD must pass full TypeScript, production build, V441–V445 and protected regressions. `V444 / PRE-07 = CI_PENDING`.

