# PRE-06/V527-01 — Admission / Employment SaveBundle round-trip separation

## Status

**Closed as a bounded persistence-compatibility unit.** This does not close PRE-06 as a whole.

## Scope

Verify that faction admission and professional employment remain independent facts when serialized and restored through the existing SaveBundle contract:

- Membership-only Character state remains in the faction membership roster without manufacturing an employment contract.
- Employment-only Character state remains in the Profession contract projection without manufacturing faction membership.
- The modern SaveBundle round-trip preserves the explicit faction admission application ledger and the separate employment contract.
- A legacy SaveBundle whose Faction record predates `factionAdmissionApplications` remains importable. The restored Faction does not receive fabricated application records, while its existing `members` roster and the Character's employment contract remain intact.
- Test fixtures use canonical stable CharacterIds (`char_pre06_member01`, `char_pre06_employee01`) so the test exercises the production identity contract rather than synthetic invalid IDs.

## Engineering unit boundary

This unit is a SaveBundle round-trip and legacy compatibility acceptance test. It does not create another admission model, employment model, or cross-domain transaction service.

It does not close:
- the full A/B/C admission and hiring workflow;
- PRE-10 interview, review, offer acceptance and formal employment consistency;
- payroll, position quota, employer funds, Character/relationship readback and interruption recovery;
- browser/IndexedDB end-to-end restore.

Those remain assigned to their existing PRE-06/PRE-10/PRE-11 units and must not be duplicated here.

## Code and test

- `tests/v527-pre06-admission-employment-save-roundtrip.test.mjs`
- Existing production contract: `domain/saveBundleContract.ts`, `domain/saveBundlePreflight.ts`, Faction membership/application state and Character Profession contract state.

## Verification

- GitHub Actions Run **#1351** / run ID `52384351076`: **success**, 171/171 workflow steps, 0 failures.
- The V527-01 test is included in the same full-workflow run that also verified the PRE-09/V528 instructor-authority changes.

## Closure rule

Mark **PRE-06/V527-01 CLOSED** and do not rebuild this SaveBundle test or a parallel admission/employment ledger. PRE-06 overall remains open until its distinct cross-system admission and hiring requirements are proven.
