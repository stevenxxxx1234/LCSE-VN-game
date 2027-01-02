# PRE-FIX-REGRESSION-07 — V584 stale multi-template provenance source guard

- Date: 2027-01-02
- Parent: PRE72-025 / PRE-G15 profession proposal provenance
- Scope: test source-guard correction only; no production code changed.

## Reproduction

Expanded PRE-G15 Linux run `53274567457` passed V203, V247, V394, V507, V510, V555, V474, V516, V563 and V564, then failed in `tests/v584-profession-ai-uniqueness-provenance.test.mjs:27`.

The test expected the panel to contain `sourceId: template.id`. That implementation detail belonged to an earlier UI implementation. The current panel maps each selected template to a proposal seed using `sourceDefinitionId: template.id`, passes the exact `selectedMultiTemplates` to the domain proposal builder, and snapshots source ID/version/lifecycle for import-time revalidation. The domain builder writes provenance, and V584 already asserts `proposal.provenance.sourceId === repeatable.id`.

## Repair

- Replaced the stale panel source guard with an assertion that each multi-template seed passes `sourceDefinitionId: template.id`.
- Retained the domain-level provenance assertion, uniqueness policy preservation, fail-closed unique-template and reference-template guards.
- No profession source IDs, provenance rules, lifecycle, AI proposal or import behavior changed.

## Acceptance

- Test commit: `6b623ada722376e2b5a253bd54c92d68a029cf2deb30766d1013b7717663d59e`.
- Status: FIX COMMITTED; fresh Linux/Windows candidate-lifecycle preflight pending.
