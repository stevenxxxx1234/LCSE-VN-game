# PRE-V20.72.0 / PRE-10 — V452 A/B/C dimension-scoped admission validation

## Root cause

`buildFactionAdmissionPlan` historically exposed one aggregate `errors` list. Its entries came from three distinct authorities: A-layer territorial affiliation references and issuer graph; B-layer membership policy; and C-layer job opening/position policy. `validateFactionAdmissionSelection` copied the entire aggregate list, while `FactionAdmissionPanel` disabled all three controls and Submit whenever any one error existed. This contradicted the established A/B/C independence contract and meant an A/B configuration defect could prevent an unrelated, valid C job application or interview.

## Implementation

- Adds optional `dimensionErrors: { A, B, C }` to `FactionAdmissionPlan`; the old aggregate `errors` list is retained as a compatibility/read-only summary.
- The plan builder assigns territorial-reference and issuer-graph failures to A; membership configuration failures to B; invalid openings and position-grade failures to C. An unresolved/ambiguous faction target fails all three dimensions.
- Exports `getFactionAdmissionDimensionErrors` with a fail-closed fallback for older hand-built plan objects that lack the new field.
- `validateFactionAdmissionSelection` now imports only errors for dimensions actually requested. C-only and B/C applications are no longer blocked by unrelated A errors; selected A/B/C dimensions still fail on their own authoritative domain errors.
- `validateFactionAdmissionCSelection` imports C-layer errors from the same dimension map and continues to ignore A/B errors.
- The UI shows aggregate errors grouped by layer; A, B and C controls and Submit are disabled only by errors in the selected layer(s).

## Regression

Extends the existing V429 contract suite with C-only under unrelated A/B errors, B/C under A errors, A-selection blocked by A errors and C-selection blocked by C errors. Existing territorial issuer, membership policy, job skill, old-save and military-discharge tests remain in place.

## Compatibility and scope

The existing A/B/C data model, application transaction, approval rules, old memberships and NPC job pathways are not rewritten. `errors` remains present for existing consumers. This change only establishes dimension-local validity and user-facing gating.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; this is a necessary domain correction, not the completion of PRE-10 interview workflow.