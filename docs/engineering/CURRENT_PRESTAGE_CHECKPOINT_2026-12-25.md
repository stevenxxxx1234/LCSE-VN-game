# Current pre-stage engineering checkpoint — 2026-12-25

This checkpoint is newer than the earlier V416 status snapshots. For conflict resolution, use the exact branch HEAD, source tree, and matching CI run below; older project-status and audit documents are historical, not current truth.

## Repository control
- Repository: `stevenxxxx1234/LCSE-VN-game`
- Active development branch: `feature/pre-01-02-technique-progression`
- Exact HEAD: `38114d17536a3c61588bd835c2d801d2ff81cbaed804e74cce11ba3e30521430`
- Immutable source branch: `source/r1-v20.73.72.4`
- R1 archive SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`
- `main` remains unchanged. R2/R3 remain comparison-only.

## Current CI evidence
- Workflow run: [#751](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/51704668127)
- Run head: `38114d17536a3c61588bd835c2d801d2ff81cbaed804e74cce11ba3e30521430`
- Status: `failure`
- Job: `verify`
- Last successful steps: Run V433 authorized A/B/C dimension review and approval; Run V434 awaited asynchronous GameCommand transaction boundary; Run V435 A/B/C admission and review UI integration; Run V436 verified B/C professional service contribution; Run V437 territorial governance charter and City delegation; Run V438 independent TerritoryState and political identity separation; Run V439 authorized TerritoryState initialization and claim lifecycle; Run V440 independent political identity handover; Run V441 aggregate member and military cohort models; Run V443 joint-profile cohort individualization selectors; Upload verification record; Complete job
- Failed steps: Run V444 transactional MemberCohort materialization
- This workflow targets the exact active HEAD.

## Engineering checkpoint carried forward
- V441 MemberCohort / UnitTemplate / UnitCohort aggregate models and validators.
- V442 separate TerritoryPopulation projections.
- V443 same-individual joint-profile filtering; never infer intersections from marginal histograms.
- V444 single MemberCohort profile materialization into one authoritative Character with A/B/C references, employment snapshot, schedule, salary cursor, idempotency, transactional rollback and readback. The latest fix makes candidate construction share canonical world-content normalization with readback; the previous false mismatch was a full-width punctuation canonicalization difference.
- V445 read-only UnitCohort joint-profile roster/filter UI, mounted in FactionScreen. It does not recruit, create soldiers, consume supplies, modify military roles or mutate the world.

## V444 repair details
The original failure was reproduced in the exact authoritative service test harness. Only the description predicate differed: the source snapshot contained a full-width comma, while `assertWorldTextAllowed` returned the canonical ASCII comma. The candidate now canonicalizes description/personality/motivation and shares projection helpers for preferences, location, profession qualifications and employment contracts between candidate construction and readback. Temporary diagnostics have been removed. No identity, relationship, salary, permissions, dual-mode, transaction, rollback or content-policy rules were relaxed.

## Remaining pre-stage scope
- V444/V445 are bounded work units, not PRE-07 acceptance.
- PRE-07 still needs the remaining military cohort lifecycle, source-backed equipment/supply accounting, governance/territorial identity edge cases, safe group materialization and full readback tests. Never invent soldiers or infer citizens/members from location/counts.
- PRE-08 organization hierarchy/control/equity/governance remains to be checked against the actual domain and editor/service paths.
- PRE-09 full profession definition/career/qualification-to-contract lifecycles remain.
- PRE-10 player-directed 1–3 interviewer / 1–7 round interview and salary negotiation remains distinct from NPC employer review; final hire must still use the existing authoritative professional service.
- PRE-11 long-duration cruise equivalence, scheduling/payroll/NPC/event synchronization and recovery soak remains.
- PRE-12 archive cross-world references, rollback/cursor consistency and fault-injection acceptance remains.
- PRE-01–PRE-04 still require complete category-wide progression/effect and actual dual-scene settlement audits; provisional coefficients are not final balance.
- PRE-05 generic female-only rules must close every authoritative ingress without changing existing female-only dual method semantics.
- PRE-06 admission/qualification paths need full source/readback audit.
- No V20.72.0 phase is accepted. Do not infer acceptance from numeric code tags.

## Protected invariants
Two-mode routing and scene rules remain immutable; CharacterId and relationship/affinity authority remain shared; global prohibited-content policy remains mandatory at every generation/import/transaction path; authoritative game facts only change through domain rules, authorized commands, transaction/event, readback and projections.

## Resume rule
Continue from the exact HEAD above (or a newer verified branch HEAD). Do not redo completed V441–V445 implementation. First inspect the matching CI result and only repair an actual failing predicate at its owner. Each next work unit must have an explicit V/PRE identifier, focused regression, report and immediate commit. This document is an engineering checkpoint, not a phase release.
