# PRE-FIX-U03 / V574 — Use the runtime ability reference validator for insight book issuance

- Owner: PRE-FIX-U03, follow-up to the already committed V554/V552 insight-book integration; no duplicate U03 subsystem.
- Reproduction: full CI run `53067053530` reached `test:pre11-real-worldtick-cruise`; a one-calendar-year cruise failed when an NPC completed insight and the book issuance path raised `TECHNIQUE_DEFINITION_REFERENCE_SNAPSHOT_MISMATCH:elementalAffinity`.
- Root cause: `ensureInsightTechniqueBook` passed a runtime `AbilityRecord` to `resolveAndValidateTechniqueDefinitionReference`, the strict validator intended for canonical book snapshots. Runtime AbilityRecords have a distinct effect projection and may omit default-valued metadata such as elemental affinity. The domain already has `resolveAndValidateTechniqueAbilityReference` for this exact runtime record boundary.
- Repair: validate the runtime ability with `resolveAndValidateTechniqueAbilityReference`, then construct the physical book from the exact canonical library definition/version using `buildTechniqueDefinitionBook`. Strict snapshot validation remains in force for actual book snapshots.
- Regression: V552 source guard now ensures the runtime ability path uses the ability-reference validator and never the strict book-snapshot validator. The existing PRE-11 real-worldtick cruise integration test reproduces the NPC insight path.
- Scope: one resolver call + test/report/register. No combat, dual-cultivation, content policy, time advancement or learning progression semantics changed.
- Acceptance: rerun targeted V552 + PRE-11 cruise integration, full npm test, browser E2E and save/load readback.
